// Builds the extension for Chrome, Firefox and Safari from one source, like declutter.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { validate } from './extension/lib/validate.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(root, ...p);
const pkg = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));

export function readServices(dir = at('data/services'), opts) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), e = validate(s, opts);
    if (`${s.id}.json` !== f) e.push('id differs from the file name');
    if (e.length) throw new Error(`${f}: ${e.join('; ')}`);
    return s;
  });
}
export function readLetters() {
  const out = {}; let cur;
  for (const line of fs.readFileSync(at('data/letters/letters.txt'), 'utf8').split('\n')) {
    if (line.startsWith('@')) { const [, k, lang] = /^@(\w+) (.+)$/.exec(line); cur = out[k] = { lang }; continue; }
    if (!line) continue;
    if (line.startsWith('hi=')) for (const kv of line.split('|')) cur[kv.slice(0, kv.indexOf('='))] = kv.slice(kv.indexOf('=') + 1);
    else { const i = line.indexOf('='); cur[line.slice(0, i)] = line.slice(i + 1).split('|'); }
  }
  return out;
}
export const plugins = [{ name: 'letters', setup(b) {
  b.onResolve({ filter: /^virtual:letters$/ }, (a) => ({ path: a.path, namespace: 'letters' }));
  b.onLoad({ filter: /.*/, namespace: 'letters' }, () => ({ contents: JSON.stringify(readLetters()), loader: 'json' }));
} }];

// The icon: a door frame with an arrow going out, in declutter's rose. Drawn here, so there is no image to keep.
function icon(size) {
  const inside = (x, y) => (x > 2 && x < 9 && y > 2 && y < 14 && !(x > 4 && y > 4 && y < 12 && x < 9)) || (y > 7 && y < 9 && x > 6 && x < 12) || (x >= 10.5 && x < 14.5 && Math.abs(y - 8) < 14.5 - x);
  const ss = 6, px = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let n = 0;
    for (let a = 0; a < ss; a++) for (let b = 0; b < ss; b++) if (inside((x + (a + .5) / ss) * 16 / size, (y + (b + .5) / ss) * 16 / size)) n++;
    px.set([201, 101, 117, Math.round(255 * n / ss / ss)], y * (size * 4 + 1) + 1 + x * 4);
  }
  const chunk = (t, d) => { const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]); len.writeUInt32BE(d.length); crc.writeUInt32BE(zlib.crc32(td)); return Buffer.concat([len, td, crc]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(size, 0); h.writeUInt32BE(size, 4); h.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
}

const TARGETS = {
  chrome: { js: 'chrome120', manifest: (m) => ({ ...m, minimum_chrome_version: '120', background: { service_worker: 'background.js' } }) },
  firefox: { js: 'firefox128', manifest: (m) => ({ ...m, background: { scripts: ['background.js'] }, browser_specific_settings: { gecko: { id: 'leave@theanhgen', strict_min_version: '142.0', data_collection_permissions: { required: ['none'] } } } }) },
  safari: { js: 'safari17', manifest: (m) => ({ ...m, background: { scripts: ['background.js'], persistent: false } }) },
};

export async function build(name, { test = false, services = readServices(), out = at('build', name) } = {}) {
  const t = TARGETS[name];
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  await esbuild.build({
    entryPoints: Object.fromEntries(['background', 'page/page', 'popup/popup', 'run/run', 'list/list', 'settings/settings'].map((f) => [f, `extension/${f}.js`])),
    absWorkingDir: root, outdir: out, bundle: true, format: 'iife', target: t.js, charset: 'utf8', legalComments: 'none', logLevel: 'warning', plugins,
    define: { __TEST__: String(test), __VERSION__: JSON.stringify(pkg.version) },
  });
  const put = (to, data) => { fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.writeFileSync(path.join(out, to), data); };
  for (const f of ['ui.css', 'tokens.css', 'popup/popup.html', 'run/run.html', 'list/list.html', 'settings/settings.html', 'fonts/martian-mono-latin.woff2', 'fonts/martian-mono-latin-ext.woff2', 'fonts/OFL.txt']) put(f, fs.readFileSync(at('extension', f)));
  put('LICENSE', fs.readFileSync(at('LICENSE')));
  put('services.json', JSON.stringify(services));
  for (const s of [16, 32, 48, 128]) put(`icons/${s}.png`, icon(s));
  const m = t.manifest({ ...JSON.parse(fs.readFileSync(at('extension/manifest.base.json'), 'utf8')), version: pkg.version });
  // The test build may read its own local servers without a permission question; no other build can.
  if (test) m.host_permissions = ['<all_urls>'];
  put('manifest.json', JSON.stringify(m, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  for (const n of only.length ? only : Object.keys(TARGETS)) await build(n);
  if (process.argv.includes('--test')) {
    const { fakeFiles } = await import('./test/fake/services.mjs');
    await build('chrome', { test: true, services: fakeFiles(), out: at('build/test') });
  }
  console.log(`built ${only.length ? only.join(', ') : 'chrome, firefox, safari'}; ${readServices().length} services, ${Object.keys(readLetters()).length} letter languages`);
}

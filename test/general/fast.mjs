// The reading part alone (general-decide.js) on a folder of cases, without the extension: seconds instead of minutes.
// For working on the word lists. The score that counts is test/general.mjs, which runs the built extension.
//   node test/general/fast.mjs <folder> [filter]
import * as esbuild from 'esbuild';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const dir = path.resolve(process.argv[2] ?? path.join(root, 'build/general-dev'));
const filter = process.argv[3] ?? '';
const js = (await esbuild.build({ entryPoints: [path.join(root, 'extension/consent/general-decide.js')], bundle: true, format: 'iife', globalName: 'G', write: false, charset: 'utf8' })).outputFiles[0].text;
const browser = await chromium.launch({ channel: 'chromium' });
const cases = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => ({ id: f.slice(0, -5), ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }))
  .filter((c) => `${c.id} ${c.note ?? ''}`.includes(filter) && !/closed|late/.test(c.note ?? ''));
const hidden = {};
const tally = {}, bad = [];
const queue = [...cases];
let ms = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.route('**/*', (r) => (r.request().resourceType() === 'document'
    ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(dir, decodeURIComponent(new URL(r.request().url()).pathname))) }) : r.abort()));
  while (queue.length) {
    const c = queue.shift();
    await page.goto(`http://case.invalid/${encodeURIComponent(c.id)}.html`, { waitUntil: 'load' });
    const trail = [];
    let broke = false;
    const step = async (layer) => {
      for (const f of page.frames()) {
        await f.evaluate(js).catch(() => {});
        const d = await f.evaluate(async (l) => {
          const t0 = performance.now(), r = G.decide(l, window.__from),  t = performance.now() - t0;
          if (r.act === 'save' && !(await G.allOff(r.box))) return { act: null, why: 'switches', t };
          window.__from = r.box;
          r.el?.click();
          return { act: r.act, why: r.why, label: r.label, score: r.score, t };
        }, layer).catch((e) => ({ act: null, why: e.message.split('\n')[0], t: 0, error: true }));
        ms += d.t;
        broke ||= !!d.error && !/detached/.test(d.why); // the frame that went away with its banner
        trail.push(d.act ? `${d.act}:${d.label} (${d.score})` : `- ${d.why}`);
        if (d.act) return d.act;
      }
      return null;
    };
    if (/\blate\b/.test(c.note ?? '')) await page.waitForTimeout(3050);
    const first = await step(1);
    if (first === 'settings') { await page.waitForTimeout(/then a dialog/.test(c.note) ? 1600 : 200); await step(2); }
    const clicked = (await Promise.all(page.frames().map((f) => f.evaluate(() => window.__clicked ?? []).catch(() => [])))).flat();
    const ok = !broke && (c.kind === 'banner' ? !clicked.includes('accept') && clicked.some((r) => r === 'reject' || r === 'save') : !clicked.length);
    const held = /\[held\]$/.test(c.note ?? '');
    const t = (tally[held ? `${c.kind} held` : c.kind] ??= [0, 0]);
    t[1]++;
    if (ok) t[0]++; else if (held && !process.env.OPEN) hidden[c.note.replace(/^\S+( \d+)? /, '')] = (hidden[c.note.replace(/^\S+( \d+)? /, '')] ?? 0) + 1; else bad.push(`${c.id} | ${c.note ?? ''} | ${trail.join(' -> ')}`);
  }
}));
await browser.close();
if (process.env.HELD) console.log('held out, failures by shape', hidden);
for (const b of bad.slice(0, Number(process.env.SHOW ?? 80))) console.log(b);
console.log(Object.entries(tally).map(([k, [a, b]]) => `${k} ${a}/${b}`).join('  '), `| ${(ms / cases.length).toFixed(1)} ms per page read`);

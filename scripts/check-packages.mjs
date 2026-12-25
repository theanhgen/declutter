// Checks the store packages without a store account: what Chrome, Edge and Opera refuse at upload, and Mozilla's own
// addons-linter for Firefox (fetched by npx, not a dependency).
//   npm run build && npm run check:packages            the unpacked build/chrome and build/firefox
//   npm run store && npm run check:packages -- --zips  also the zips in dist/ (same files, manifest at the root)
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The locale folders the Chrome Web Store knows; Edge and Opera follow it. An unknown one fails the upload.
const LOCALES = 'ar am bg bn ca cs da de el en en_AU en_GB en_US es es_419 et fa fi fil fr gu he hi hr hu id it ja kn ko lt lv ml mr ms nl no pl pt_BR pt_PT ro ru sk sl sr sv sw ta te th tr uk vi zh_CN zh_TW'.split(' ');
const STORES = { chrome: { name: 75 }, edge: { name: 45 }, opera: { name: 45 } };
const KNOWN_PERMISSIONS = ['alarms', 'declarativeNetRequest', 'declarativeNetRequestWithHostAccess', 'scripting', 'storage', 'activeTab', 'tabs', 'webNavigation'];
const size = (s) => [...s].length;

export function chromiumProblems(dir, store) {
  const bad = [];
  const at = (p) => path.join(dir, p);
  const m = JSON.parse(fs.readFileSync(at('manifest.json'), 'utf8'));
  if (m.manifest_version !== 3) bad.push('manifest_version is not 3');
  if (!/^\d{1,5}(\.\d{1,5}){0,3}$/.test(m.version)) bad.push(`version ${m.version}`);
  for (const k of ['update_url', 'key', 'browser_specific_settings', 'applications', 'theme', 'differential_fingerprint']) if (k in m) bad.push(`"${k}" is not for this store`);
  if (m.background?.scripts || !m.background?.service_worker) bad.push('needs background.service_worker, without scripts');
  for (const p of [...(m.permissions ?? []), ...(m.optional_permissions ?? [])]) if (!KNOWN_PERMISSIONS.includes(p)) bad.push(`permission ${p}: add its reason to store/LISTING.md, then here`);
  if (/unsafe-eval|https?:/.test(JSON.stringify(m.content_security_policy ?? ''))) bad.push('content_security_policy allows remote or evaluated code');
  // Every file the manifest names is in the package.
  const files = [m.background?.service_worker, m.action?.default_popup, m.options_page, m.options_ui?.page, ...Object.values(m.icons ?? {}), ...Object.values(m.action?.default_icon ?? {}),
    ...(m.content_scripts ?? []).flatMap((c) => [...(c.js ?? []), ...(c.css ?? [])]), ...(m.declarative_net_request?.rule_resources ?? []).map((r) => r.path),
    ...(m.web_accessible_resources ?? []).flatMap((w) => w.resources).filter((r) => !r.includes('*'))].filter(Boolean);
  for (const f of files) if (!fs.existsSync(at(f))) bad.push(`missing file: ${f}`);
  if (!m.icons?.[128]) bad.push('no 128px icon');
  // Remote scripts in the package's own pages.
  for (const f of fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.html'))) {
    if (/<script[^>]+src="https?:|<script>|\son\w+="/.test(fs.readFileSync(at(f), 'utf8'))) bad.push(`${f}: remote or inline script`);
  }
  // Names and texts in every language.
  const dirs = fs.existsSync(at('_locales')) ? fs.readdirSync(at('_locales')) : [];
  if (dirs.length && !dirs.includes(m.default_locale)) bad.push('_locales without its default_locale');
  for (const d of dirs) if (!LOCALES.includes(d)) bad.push(`_locales/${d}: the store has no such language`);
  for (const d of dirs) {
    const messages = JSON.parse(fs.readFileSync(at(`_locales/${d}/messages.json`), 'utf8'));
    const text = (s) => s.replace(/__MSG_(\w+)__/g, (_, k) => messages[k]?.message ?? (bad.push(`${d}: no message ${k}`), ''));
    const name = text(m.name), description = text(m.description), short = text(m.short_name ?? '');
    if (!name || size(name) > STORES[store].name) bad.push(`${d}: name is ${size(name)} characters, allowed ${STORES[store].name}`);
    if (size(short) > 12) bad.push(`${d}: short_name is ${size(short)} characters, allowed 12`);
    if (!description || size(description) > 132) bad.push(`${d}: description is ${size(description)} characters, allowed 132`);
    if (store === 'opera' && /opera/i.test(name)) bad.push(`${d}: Opera refuses its own name in a title`);
    if (store === 'edge' && /microsoft|\bedge\b/i.test(name)) bad.push(`${d}: Microsoft's name in the title`);
  }
  return bad;
}

const listFiles = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).filter((f) => !f.startsWith('.')).sort();

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = 0;
  const say = (what, bad) => { failed += bad.length; console.log(`${bad.length ? 'FAIL' : 'OK  '}  ${what}`); for (const b of bad) console.log(`      ${b}`); };
  for (const store of Object.keys(STORES)) say(`${store}: build/chrome`, chromiumProblems(path.join(root, 'build/chrome'), store));
  const lint = spawnSync('npx', ['--yes', 'addons-linter@10', '--output', 'json', path.join(root, 'build/firefox')], { encoding: 'utf8' });
  let report;
  try { report = JSON.parse(lint.stdout); } catch { report = null; }
  say('firefox: build/firefox (addons-linter)', !report ? [`addons-linter did not run: ${(lint.stderr || lint.error?.message || '').slice(0, 300)}`]
    : [...report.errors, ...report.warnings].map((e) => `${e._type} ${e.code} ${e.file ?? ''}: ${e.message}`));
  if (process.argv.includes('--zips')) {
    const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    for (const store of [...Object.keys(STORES), 'firefox']) {
      const zip = path.join(root, 'dist', `declutter-${store}-${version}.zip`);
      if (!fs.existsSync(zip)) { say(path.basename(zip), ['not built: npm run store']); continue; }
      const inZip = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter((f) => f && !f.endsWith('/')).sort();
      const inBuild = listFiles(path.join(root, 'build', store === 'firefox' ? 'firefox' : 'chrome'));
      say(`${path.basename(zip)}: ${inZip.length} files, ${(fs.statSync(zip).size / 1024).toFixed(0)} KB`, JSON.stringify(inZip) === JSON.stringify(inBuild) ? [] : ['its files are not those of the build']);
    }
  }
  process.exit(failed ? 1 : 0);
}

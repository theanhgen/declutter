// Scores the general refuser (extension/consent/general.js) on a folder of cases, in the built Chrome extension.
//   node test/general.mjs --dir <folder> [--list] [--json <file>] [--tabs 8] [--mobile] [--no-build] [--limit n] [--only text]
// A case is <name>.html with <name>.json { kind: 'banner' | 'acceptonly' | 'wall' | 'lookalike', lang }. The page puts the
// data-role ('reject', 'accept', 'settings', 'save', 'other') of every pressed control in window.__clicked (in its
// frames too) and takes the banner away on a correct refusal. A banner passes when it was refused, nothing was accepted
// and it is gone; everything else passes when nothing was pressed. Prints totals only; --list names the failures.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch, root, setSettings, tabState } from './lib.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, or) => (flag(name) ? args[args.indexOf(`--${name}`) + 1] : or);
const dir = opt('dir') && path.resolve(opt('dir'));
if (!dir || !fs.existsSync(dir)) { console.error('usage: node test/general.mjs --dir <folder of cases> [--list] [--json <file>] [--tabs 8]'); process.exit(2); }
if (!flag('no-build')) execFileSync(process.execPath, ['build.mjs', 'chrome'], { cwd: root, stdio: 'inherit' });

const cases = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && fs.existsSync(path.join(dir, `${f.slice(0, -5)}.html`))).sort()
  .map((f) => ({ id: f.slice(0, -5), ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }))
  .filter((c) => `${c.id} ${c.note ?? ''}`.includes(opt('only', ''))).slice(0, Number(opt('limit', Infinity)));
const server = http.createServer((req, res) => {
  const file = path.join(dir, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  const type = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(file)];
  if (type) res.setHeader('Content-Type', type);
  res.end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
// Every case has a host of its own: what the refuser remembers of a site (settings without an answer, a wall) stays with it.
const siteOf = (id) => `http://c${id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40)}.localhost:${server.address().port}`;

const { ctx, sw, close } = await launch({ mobile: flag('mobile') });
await setSettings(sw, { chip: false, general: true });
await ctx.route((u) => !u.hostname.endsWith('.localhost') && /^http/.test(u.protocol), (r) => r.abort());
const clickedIn = async (page) => (await Promise.all(page.frames().map((f) => f.evaluate(() => {
  const w = window;
  // A frame that also tells its parent is counted once.
  return { own: w.__clicked ?? [], top: w === w.top };
}).catch(() => ({ own: [], top: false })))));
const controlsLeft = async (page) => (await Promise.all(page.frames().map((f) => f.evaluate(() => {
  const all = (r) => [...r.querySelectorAll('*')].flatMap((e) => [e, ...(e.shadowRoot ? all(e.shadowRoot) : [])]);
  return all(document).some((e) => /^(reject|accept|save)$/.test(e.dataset?.role ?? '') && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
}).catch(() => false)))).some(Boolean);

const results = [];
const queue = [...cases];
async function worker() {
  while (queue.length) {
    const c = queue.shift();
    const page = await ctx.newPage();
    const url = `${siteOf(c.id)}/${encodeURIComponent(c.id)}.html`;
    let clicked = [], gone = false, error = '';
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      const began = Date.now(), limit = c.kind === 'banner' ? 20000 : Number(opt('wait', 6500));
      while (Date.now() - began < limit) {
        await page.waitForTimeout(400);
        clicked = (await clickedIn(page)).sort((a, b) => b.own.length - a.own.length)[0].own;
        gone = !(await controlsLeft(page));
        if (c.kind === 'banner' && clicked.length && gone) {
          await page.waitForTimeout(1300); // drawn again?
          gone = !(await controlsLeft(page));
          if (gone) break;
        }
      }
      clicked = (await clickedIn(page)).sort((a, b) => b.own.length - a.own.length)[0].own;
    } catch (e) { error = e.message.split('\n')[0]; }
    const state = await tabState(sw, url).catch(() => null);
    const refused = clicked.some((r) => r === 'reject' || r === 'save') && !clicked.includes('accept');
    const ok = !error && (c.kind === 'banner' ? refused && gone : !clicked.length);
    const why = ok ? '' : error ? 'page error' : c.kind !== 'banner' ? `clicked ${clicked.join(',')}` : clicked.includes('accept') ? 'ACCEPTED'
      : refused ? 'still there' : clicked.length ? `opened, not refused (${clicked.join(',')})` : 'not touched';
    results.push({ id: c.id, kind: c.kind, lang: c.lang, note: c.note, ok, why, clicked, state: state?.consent ?? 'none', by: state?.cmp ?? '' });
    await page.close();
  }
}
const began = Date.now();
await Promise.all(Array.from({ length: Number(opt('tabs', 8)) }, worker));
await close();
server.close();

const kinds = [...new Set(results.map((r) => r.kind))].sort();
for (const k of kinds) {
  const of = results.filter((r) => r.kind === k), ok = of.filter((r) => r.ok).length;
  console.log(`${k.padEnd(11)} ${ok}/${of.length}  ${(100 * ok / of.length).toFixed(1)}%`);
  const whys = {};
  for (const r of of.filter((x) => !x.ok)) whys[r.why] = (whys[r.why] ?? 0) + 1;
  for (const [w, n] of Object.entries(whys)) console.log(`   ${n} x ${w}`);
}
// Made-up pages that borrow a known tool's id or class: autoconsent's rule for that tool takes them, and the general
// refuser leaves them to it by design.
const own = results.filter((r) => r.kind === 'banner' && (!r.by || r.by === 'general'));
if (own.length) console.log(`banners no rule claimed: ${own.filter((r) => r.ok).length}/${own.length}  ${(100 * own.filter((r) => r.ok).length / own.length).toFixed(1)}%`);
const wrong = results.filter((r) => r.clicked.includes('accept')).length, touched = results.filter((r) => r.kind !== 'banner' && r.clicked.length).length;
console.log(`accept pressed: ${wrong}; pressed on something that is not a banner: ${touched}; ${results.length} cases in ${Math.round((Date.now() - began) / 1000)} s`);
// What declutter says it did against what happened on the page.
const lied = results.filter((r) => r.kind === 'banner' && r.state === 'done' && r.by === 'general' && !r.ok).length;
console.log(`general refuser said "refused" when it was not: ${lied}; refused by a rule rather than the general refuser: ${results.filter((r) => r.by && r.by !== 'general').length}`);
if (flag('list')) for (const r of results.filter((x) => !x.ok)) console.log(`${r.id} | ${r.note ?? ''} | ${r.why} | ${r.state} ${r.by}`);
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(results, null, 1));
process.exit(results.every((r) => r.ok) ? 0 : 1);

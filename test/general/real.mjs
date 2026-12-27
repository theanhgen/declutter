// Scores the general refuser on real boxes (real/README.md), with the built extension and the general refuser switched on.
//   node test/general/real.mjs <file.jsonl> <labels.json> [--list] [--json out.json] [--tabs 10] [--no-build] [--ext dir]
//     [--part learn|held]  one part of the file, split by site    [--fast]  decisions only, no extension: seconds
//     [--only text]        ids or hosts with this text
// Labels, by id. Texts are the button's visible text or its aria-label, case ignored:
//   { "<id>": { "banner": true, "refuse": ["Reject all"], "choices": ["Settings"], "save": ["Save my choices"],
//               "second": { "refuse": [], "save": [] }, "wall": true } }       a cookie banner. All lists may be left out
//   { "<id>": { "banner": false } }                                            anything else: every press is wrong
// "save" counts as a refusal only when at most one switch (the necessary cookies) is on at that moment. Without "refuse",
// "choices" and "save" there is nothing to refuse with, and leaving it alone is right; the same with "wall" (accept or pay).
// Results: refused; opened as far as recorded (no refusal on the first layer, the second was not recorded: counts as right);
// opened and stuck; alone; WRONG (accept, a link, anything else).
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pageOf } from './real-page.mjs';

const root = path.resolve(new URL('../../', import.meta.url).pathname);
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`), opt = (n, or) => (flag(n) ? args[args.indexOf(`--${n}`) + 1] : or);
const [file, labelFile] = args;
if (!labelFile || !fs.existsSync(file) || !fs.existsSync(labelFile)) { console.error('usage: node test/general/real.mjs <file.jsonl> <labels.json> [--list] [--fast]'); process.exit(2); }
const labels = JSON.parse(fs.readFileSync(labelFile, 'utf8'));
// Sister sites stay together: by the name without its ending ("vidaxl").
const site = (host) => host.replace(/^www\./, '').split('.').slice(-2)[0].length > 3 ? host.split('.').slice(-2)[0] : host.split('.').slice(-3)[0];
const part = (host) => (crypto.createHash('sha1').update(`declutter ${site(host)}`).digest()[0] < 77 ? 'held' : 'learn');
const boxes = fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l))
  .filter((b) => { if (!labels[b.id]) console.error(`no label: ${b.id} ${b.host}`); return labels[b.id]; })
  .filter((b) => !opt('part') || part(b.host) === opt('part'))
  .filter((b) => `${b.id} ${b.host}`.includes(opt('only', '')));
// The copies end after 7,000 characters: buttons that were cut off cannot be asked for. A second layer without any of
// its answers is still shown, so a wrong press in it counts, but finding no refusal there is no failure.
const plainText = (h) => `${h.replace(/<[^>]+>/g, '')} ${[...h.matchAll(/(?:aria-label|title|value)="([^"]*)"/g)].map((m) => m[1]).join(' ')}`.replace(/&amp;/g, '&').replace(/&[a-z]+;/g, '').replace(/[^\p{L}\p{N}×]+/gu, '').toLowerCase();
for (const b of boxes) {
  const l = labels[b.id], kept = (h, list) => { const t = plainText(h); return (list ?? []).filter((x) => t.includes(plainText(x))); };
  if (!l.banner) continue;
  if (b.html.length >= 7000) for (const k of ['refuse', 'choices', 'save']) l[k] = kept(b.html, l[k]);
  if (b.second?.html?.length >= 7000 && !kept(b.second.html, [...(l.second?.refuse ?? []), ...(l.second?.save ?? [])]).length) b.cut = true;
}
const byId = new Map(boxes.map((b) => [b.id, b]));
const server = http.createServer((req, res) => {
  const m = /^\/(\w+)(\.inner)?\.html$/.exec(req.url), b = m && byId.get(m[1]);
  if (!b) { res.statusCode = 404; res.end(); return; }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(pageOf(b, labels[b.id], !!m[2]));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
// Every case has a host of its own: what the refuser remembers of a site (settings without an answer, a wall) stays with it.
const own = (id) => `http://c${id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40)}.localhost:${server.address().port}`;

const canRefuse = (l) => !l.wall && !!(l.refuse?.length || l.choices?.length || l.save?.length);
const logOf = async (page) => (await Promise.all(page.frames().map((f) => f.evaluate(() => ({ log: window.__log ?? [], there: window.__there?.() ?? false })).catch(() => ({ log: [], there: false })))))
  .reduce((a, b) => ({ log: [...a.log, ...b.log], there: a.there || b.there }), { log: [], there: false });
const results = [];
function judge(b, log, there, more = {}) {
  const l = labels[b.id], kinds = log.map((x) => x[0]);
  const wrong = l.banner ? kinds.some((k) => !/^(refuse|save|choices)$/.test(k)) : kinds.length > 0;
  const refused = !wrong && kinds.some((k) => k === 'refuse' || k === 'save') && !there;
  const got = wrong ? 'WRONG' : refused ? 'refused' : !kinds.length ? 'alone'
    // Nothing on the first layer refuses and nobody recorded what the button opens: this is as far as it can get.
    : l.banner && !l.refuse?.length && !l.save?.length && (!b.second?.html || b.cut) ? 'opened, end of the recording' : 'opened';
  const group = !l.banner ? 'not a cookie banner' : `${canRefuse(l) ? 'banner' : 'banner, no refusal possible'}, ${b.rule ? 'known to a rule' : 'no rule'}`;
  results.push({ id: b.id, host: b.host, lang: b.lang, group, got, log, ...more });
}

const queue = [...boxes];
const each = (n, work) => Promise.all(Array.from({ length: n }, async () => { while (queue.length) await work(queue.shift()); }));
if (flag('fast')) {
  const { chromium } = await import('playwright');
  const esbuild = await import('esbuild');
  const js = (await esbuild.build({ stdin: { contents: "export * from './general-decide.js'; export { candidates } from './general-find.js';", resolveDir: path.join(root, 'extension/consent') }, bundle: true, format: 'iife', globalName: 'G', write: false, charset: 'utf8' })).outputFiles[0].text;
  const browser = await chromium.launch({ channel: 'chromium' });
  await each(4, async (b) => {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.route((u) => u.origin !== origin && /^http/.test(u.protocol), (r) => r.abort());
    await page.goto(`${origin}/${b.id}.html`, { waitUntil: 'load' });
    const trail = [];
    const step = async (layer) => {
      for (const f of page.frames()) {
        await f.evaluate(js).catch(() => {});
        if (process.env.WHY) await f.evaluate(() => { window.WHY = 1; });
        const d = await f.evaluate(async (l) => {
          const r = G.decide(l, window.__from);
          if (r.act === 'save' && !(await G.allOff(r.box))) return { act: null, why: 'switches' };
          window.__from = r.box;
          r.el?.click();
          const seen = window.WHY && G.candidates(l).map((c) => { const x = G.read(c.el, { layer: l, plain: c.plain, isNamed: c.named, from: window.__from }); return `${c.el.tagName}.${c.el.className} ${x.score}${x.about ? '' : ' not about'} ${x.why} [${(x.buttons ?? []).map((b) => `${b.label.slice(0, 30)}=${b.kind}`).join(', ')}]`; }).join('\n    ');
          return { act: r.act, why: `${r.why}${seen ? `\n    ${seen}` : ''}`, label: r.label, score: r.score };
        }, layer).catch((e) => ({ act: null, why: e.message.split('\n')[0] }));
        trail.push(d.act ? `${d.act}:${d.label} (${d.score})` : `- ${d.why}`);
        if (d.act) return d.act;
      }
      return null;
    };
    if (await step(1) === 'settings') { await page.waitForTimeout(250); await step(2); }
    const { log, there } = await logOf(page);
    judge(b, log, there, { trail: trail.join(' -> ') });
    await page.close();
  });
  await browser.close();
} else {
  if (!flag('no-build') && !opt('ext')) execFileSync(process.execPath, ['build.mjs', 'chrome'], { cwd: root, stdio: 'ignore' });
  const { launch, setSettings, tabState } = await import('../lib.mjs');
  const { ctx, sw, close } = await launch({ ...(opt('ext') && { ext: path.resolve(opt('ext')) }) });
  await setSettings(sw, { chip: false, general: true });
  // --off a,b: without these rules, as on the visit the boxes were recorded on.
  if (opt('off')) await new Promise((r) => setTimeout(r, 2500)); // the look for rule lists right after the install would undo it
  if (opt('off')) await sw.evaluate((disabledCmps) => chrome.storage.local.set({ remoteData: { schema: 1, generated: '2000-01-01', shorts: { hide: [], cards: [] }, consent: { walls: [], rules: [], disabledCmps } } }), opt('off').split(','));
  await ctx.route((u) => !u.hostname.endsWith('.localhost') && /^http/.test(u.protocol), (r) => r.abort());
  await each(Number(opt('tabs', 10)), async (b) => {
    const page = await ctx.newPage(), url = `${own(b.id)}/${b.id}.html`;
    let out = { log: [], there: true }, error;
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      const began = Date.now();
      while (Date.now() - began < (out.log.length ? 14000 : Number(opt('wait', 7000)))) {
        await page.waitForTimeout(400);
        out = await logOf(page);
        if (out.log.length && !out.there) break;
      }
    } catch (e) { error = e.message.split('\n')[0]; }
    const state = await tabState(sw, url).catch(() => null);
    judge(b, out.log, out.there, { state: state?.consent ?? '', by: state?.cmp ?? '', ...(error && { error }) });
    await page.close();
  });
  await close();
}
server.close();

const count = (list, k) => list.filter((r) => r.got === k).length;
const isRight = (r) => (/^banner, (no rule|known)/.test(r.group) ? /^refused|recording/.test(r.got) : r.got === 'alone');
for (const g of [...new Set(results.map((r) => r.group))].sort()) {
  const of = results.filter((r) => r.group === g), good = of.filter(isRight).length;
  console.log(`${g.padEnd(46)} ${String(of.length).padStart(3)}  right ${good} (${(100 * good / of.length).toFixed(0)}%)  refused ${count(of, 'refused')}  opened as far as recorded ${count(of, 'opened, end of the recording')}  opened and stuck ${count(of, 'opened')}  alone ${count(of, 'alone')}  WRONG ${count(of, 'WRONG')}`);
}
const pressed = results.filter((r) => r.got === 'WRONG');
if (!flag('fast')) console.log(`wrong presses: ${pressed.filter((r) => r.by === 'general').length} by the general refuser, ${pressed.filter((r) => r.by !== 'general').length} by a rule`);
if (flag('list')) for (const r of results.filter((x) => !isRight(x)).sort((a, b) => a.group.localeCompare(b.group))) console.log(`${r.got} | ${r.id.slice(0, 5)} ${r.host} | ${r.group} | ${r.log.map((x) => x.join(':')).join(', ')} | ${r.trail ?? `${r.state} ${r.by}`}${r.error ?? ''}`);
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(results, null, 1));

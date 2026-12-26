// Per-site accept, driven through every autoconsent rule that has accept steps, on made-up pages (no live sites).
//   npm run test:accept                      -> all rules (about 5 minutes; an older version takes longer)
//   node test/accept-rules.mjs cookieconsent3 klaro …   -> only these
//   DECLUTTER_EXT=<dir> …                    -> another build, e.g. an older version
//   REFUSE=1 OUT=a.json …                    -> refuse on the same pages instead, only noting what happened
//   REFUSE=1 COMPARE=a.json …                -> … and fail where it differs from that run (an older version's)
// Each page has the rule's banner with an accept button, the rule's own refuse button and a decoy reject button. The
// page decides which button accepts (accept-pages.mjs roleByName) and reports every press; the banner closes only when
// one is pressed. A rule passes when the page saw its accept button pressed and no reject button, the banner is gone,
// and declutter says "cookies accepted".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, root, setSettings } from './lib.mjs';
import { allRules, acceptRules, APIS, bannerFor, HIDE_ONLY, urlFor } from './accept-pages.mjs';
import { statusKey } from '../extension/lib.js';

const WORKERS = Number(process.env.WORKERS ?? 2), TABS = Number(process.env.TABS ?? 3);
const EXT = process.env.DECLUTTER_EXT || path.join(root, 'build/chrome');
const REFUSE = !!process.env.REFUSE;
// NOTICE=1: the decoy says "Read more", so the banner offers no refusal and a rule that only hides must hide it.
const words = (html) => (process.env.NOTICE ? html.replaceAll('Reject everything', 'Read more') : html);
const only = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(path.join(root, 'build/data.json'), 'utf8')).consent;
const walls = (u) => data.walls.some((w) => u.hostname === w || u.hostname.endsWith(`.${w}`));
const builder = fs.readFileSync(path.join(root, 'test/accept-page.js'), 'utf8');

const cases = acceptRules().map((rule, i) => {
  const { spec, guessed } = bannerFor(rule, i);
  const own = urlFor(rule, walls);
  const framed = rule.runContext?.main === false;
  return { rule, name: rule.name, spec, guessed, framed, url: !framed && own ? own : `https://r${i}.accept.test/`, frameUrl: framed ? own ?? `https://f${i}.accept-frame.test/` : null };
}).filter((c) => !only.length || only.includes(c.name));

const inline = (s) => s.replace(/<\/(script)/gi, '<\\/$1');
const bannerHtml = (c) => words(`<!doctype html><link rel=icon href="data:,"><title>${c.name.replace(/[<&]/g, '')}</title><script>${inline(builder)}</script><body><p>page</p><script>
if (!/(^|; )choice=accept/.test(document.cookie)) { const p = buildBanner(${inline(JSON.stringify(c.spec))}); for (const x of p) record({ problem: x }); ${APIS[c.name] ?? ''} }</script>`);
const topHtml = (c) => `<!doctype html><link rel=icon href="data:,"><title>top</title><body><p>page</p><script>
if (!/(^|; )choice=accept/.test(document.cookie)) {
  document.body.insertAdjacentHTML('beforeend', '<div id="wrap" style="position:fixed;left:0;bottom:0"><iframe id="f" width="600" height="200" src="${c.frameUrl}"></iframe></div>');
  window.bannerOpen = () => !!document.getElementById('f')?.getClientRects().length;
  addEventListener('message', (e) => { if (e.data === 'answered') { document.cookie = 'choice=accept; path=/'; ${c.spec.remove ? "document.getElementById('wrap').remove()" : "document.getElementById('wrap').style.display = 'none'"}; } });
}</script>`;
// Sourcepoint: the top-frame rule only recognises the banner; its companion in the frame presses the button.
const SP_FRAME = 'https://cdn.privacy-mgmt.com/index.html?message_id=1';
const sourcepoint = {
  top: `<!doctype html><link rel=icon href="data:,"><title>sp</title><body><p>page</p><script>if (!/(^|; )choice=accept/.test(document.cookie)) {
    document.body.insertAdjacentHTML('beforeend', '<div id="sp_message_container_1" style="position:fixed;left:0;bottom:0"><iframe width="600" height="200" src="${SP_FRAME}"></iframe></div>');
    window.bannerOpen = () => !!document.querySelector('#sp_message_container_1');
    addEventListener('message', (e) => { if (e.data !== 'answered') return; document.cookie = 'choice=accept; path=/'; document.querySelector('#sp_message_container_1').remove(); }); }</script>`,
  frame: `<!doctype html><body><button class="message-component sp_choice_type_13">Reject all</button><button class="message-component sp_choice_type_11">Accept all</button><script>
    for (const b of document.querySelectorAll('button')) b.onclick = () => { record({ role: b.matches('.sp_choice_type_11') ? 'accept' : 'reject', how: b.className }); parent.postMessage('answered', '*'); };</script>`,
};

async function worker(ext) {
  const { ctx, sw, close } = await launch({ ext });
  await setSettings(sw, { acceptSites: REFUSE ? [] : [...new Set(cases.map((c) => new URL(c.url).hostname))], chip: false });
  await new Promise((r) => setTimeout(r, 1000)); // the background hears of it (storage.onChanged) first
  const now = new Map(); // page -> { c, log }
  await ctx.exposeBinding('record', ({ page }, x) => { now.get(page)?.log.push(x); });
  await ctx.route('**/*', async (route) => {
    const req = route.request();
    if (!/^https?:/.test(req.url())) return route.continue();
    const page = req.frame()?.page(), c = now.get(page)?.c;
    const html = (body) => route.fulfill({ contentType: 'text/html; charset=utf-8', body });
    if (!req.isNavigationRequest() || !c) return html('<!doctype html><link rel=icon href="data:,"><title>blank</title>');
    const top = req.frame() === page.mainFrame();
    if (c.name === 'sourcepoint-top') return html(top ? sourcepoint.top : sourcepoint.frame);
    if (top) return html(c.framed ? topHtml(c) : bannerHtml(c));
    return html(c.framed && req.url() === c.frameUrl ? bannerHtml(c) : '<!doctype html><link rel=icon href="data:,"><title>blank</title>');
  });
  const newTab = async () => {
    const page = await ctx.newPage();
    const url = `https://tab${Math.random().toString(36).slice(2)}.test/`;
    await page.goto(url);
    const id = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
    return { page, id };
  };
  const stateOf = (id) => sw.evaluate(async (k) => (await chrome.storage.session.get(k))[k] ?? {}, `tab-${id}`);

  async function drive({ page, id }, c) {
    const log = [];
    now.set(page, { c, log });
    const { hostname } = new URL(c.url);
    await ctx.clearCookies({ domain: hostname });
    if (c.frameUrl) await ctx.clearCookies({ domain: new URL(c.frameUrl).hostname });
    // The last rule's record must not be read as this one's.
    await page.goto('about:blank');
    await sw.evaluate((k) => chrome.storage.session.remove(k), `tab-${id}`);
    const began = Date.now();
    await page.goto(c.url, { waitUntil: 'domcontentloaded' });
    let state = {};
    const pressed = () => log.some((x) => x.role === 'accept' || x.role === 'reject');
    for (const end = Date.now() + 40000; Date.now() < end;) {
      state = await stateOf(id);
      if (['acceptedSite', 'done', 'failed', 'choice', 'paused'].includes(state.consent)) break;
      if (!state.consent && Date.now() - began > 14000) break; // not recognised at all
      await page.waitForTimeout(100);
    }
    const ms = Date.now() - began;
    if (!pressed()) await page.waitForTimeout(300); // a press that was reported late
    state = await stateOf(id);
    const open = await page.evaluate(() => window.bannerOpen?.() ?? false).catch(() => null);
    const roles = log.filter((x) => x.role).map((x) => x.role);
    const why = [];
    const hideOnly = HIDE_ONLY.includes(c.name);
    if (hideOnly ? roles.length : !roles.includes('accept')) why.push(hideOnly ? `pressed ${roles}` : 'accept button not pressed');
    if (roles.includes('reject')) why.push(`REJECT pressed: ${log.find((x) => x.role === 'reject').how}`);
    if (open) why.push('banner still open');
    const key = statusKey(state);
    if (key !== (hideOnly ? 'hidden' : 'acceptedSite')) why.push(`status says ${key}`);
    if (c.name !== state.cmp && !(c.name === 'sourcepoint-top' && state.cmp === 'Sourcepoint-frame')) why.push(`answered by ${state.cmp}`);
    return { name: c.name, ok: !why.length, why, state, open, log, ms, clicks: state.clicks };
  }
  return { sw, newTab, drive, close };
}

async function pool(list, ext, tabs, before = async () => {}) {
  const todo = [...list], out = [];
  await Promise.all(Array.from({ length: Math.min(WORKERS, Math.ceil(list.length / tabs)) }, async () => {
    const w = await worker(ext);
    await Promise.all(Array.from({ length: tabs }, async () => {
      const tab = await w.newTab();
      for (let c; (c = todo.shift());) {
        try { await before(w, c); out.push(await w.drive(tab, c)); } catch (e) { out.push({ name: c.name, ok: false, why: [`test error: ${e.message.split('\n')[0]}`], log: [], state: {} }); }
        if (!only.length && out.length % 100 === 0) console.log(`… ${out.length}/${list.length}`);
      }
    }));
    await w.close();
  }));
  return out;
}

// 1. Every rule on the extension as built, as a visitor would meet it.
const started = Date.now();
const off = new Set(data.disabledCmps);
if (REFUSE) {
  const outcome = (r) => JSON.stringify([r.state.consent, r.state.cmp, !!r.state.cosmetic, r.state.clicks, r.open, r.log.filter((x) => x.role).map((x) => x.role + x.how)]);
  const run = (await pool(cases, EXT, TABS)).sort((a, b) => a.name.localeCompare(b.name));
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(run, null, 1));
  const count = {};
  for (const r of run) count[r.state.consent ?? 'nothing found'] = (count[r.state.consent ?? 'nothing found'] ?? 0) + 1;
  console.log(`refuse, ${run.length} rules: ${JSON.stringify(count)}`);
  if (!process.env.COMPARE) process.exit(0);
  const before = Object.fromEntries(JSON.parse(fs.readFileSync(process.env.COMPARE, 'utf8')).map((r) => [r.name, r]));
  const differ = run.filter((r) => before[r.name] && outcome(before[r.name]) !== outcome(r));
  for (const r of differ) console.log(`DIFFERS  ${r.name}\n  before ${outcome(before[r.name])}\n  now    ${outcome(r)}`);
  console.log(`${run.length - differ.length}/${run.length} the same as before`);
  process.exit(differ.length ? 1 : 0);
}
const first = await pool(cases.filter((c) => !off.has(c.name)), EXT, TABS);
const byName = Object.fromEntries(first.map((r) => [r.name, r]));
// 2. Rules whose made-up banner another rule also recognises (and answered first), and the ones data/consent.json
// switches off because declutter has its own rule: alone, with every other rule switched off, on a copy of the
// build whose switched-off list is empty.
const alone = cases.filter((c) => off.has(c.name) || byName[c.name]?.why.some((w) => /^answered by/.test(w)));
if (alone.length) {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'declutter-ext-'));
  fs.cpSync(EXT, copy, { recursive: true });
  const bg = path.join(copy, 'background.js'), src = fs.readFileSync(bg, 'utf8');
  const emptied = src.replace(/(\\?"disabledCmps\\?":)\[[^\]]*\]/, '$1[]');
  if (emptied === src) throw new Error('could not empty disabledCmps in the build copy');
  fs.writeFileSync(bg, emptied);
  const builtin = JSON.parse(fs.readFileSync(path.join(root, 'extension/background.js'), 'utf8').match(/BUILTIN_CMPS = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  const names = [...allRules().map((r) => r.name), ...data.rules.map((r) => r.name), ...builtin];
  const second = await pool(alone, copy, 1, (w, c) => w.sw.evaluate((disabledCmps) => chrome.storage.local.set({ remoteData: { schema: 1, generated: '2000-01-01',
    shorts: { hide: [], cards: [] }, consent: { walls: [], rules: [], disabledCmps } } }), names.filter((n) => n !== c.name && !(c.name === 'sourcepoint-top' && n === 'Sourcepoint-frame'))));
  for (const r of second) byName[r.name] = { ...r, alone: true, together: byName[r.name]?.why };
  fs.rmSync(copy, { recursive: true, force: true });
}

const results = cases.map((c) => byName[c.name]);
const bad = results.filter((r) => !r.ok);
for (const r of bad) console.log(`FAIL  ${r.name}: ${r.why.join('; ')}${r.log.filter((x) => x.problem).map((x) => `\n        page: ${x.problem}`).join('')}`);
if (only.length) for (const r of results) console.log(r.ok ? 'PASS' : 'FAIL', r.name, JSON.stringify({ clicks: r.log.map((x) => x.role), state: r.state, ms: r.ms }));
const guessed = cases.filter((c) => c.guessed.length && byName[c.name].ok && !HIDE_ONLY.includes(c.name));
console.log(`\n${results.length - bad.length}/${results.length} rules: accept pressed, nothing refused, banner gone, declutter says so`);
console.log(`  ${results.filter((r) => r.ok && r.alone).length} of them alone (another rule knows the same banner, or data/consent.json switches the rule off)`);
console.log(`  ${results.filter((r) => r.ok && HIDE_ONLY.includes(r.name)).length} have nothing to press: declutter says "banner hidden", not "accepted" (${HIDE_ONLY.join(', ')})`);
console.log(`  ${guessed.length} have an accept button whose name says nothing: which one accepts is the rule's word there, the reject buttons beside it are the check`);
const t = results.filter((r) => r.ok && r.ms).map((r) => r.ms).sort((a, b) => a - b);
if (t.length) console.log(`  page load to answer: median ${t[t.length >> 1]} ms, 95% under ${t[Math.floor(t.length * 0.95)]} ms; ${Math.round((Date.now() - started) / 1000)} s in all`);
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(results, null, 1));
process.exit(bad.length ? 1 : 0);

// The general refuser on live websites. Ready to run where the web is reachable; never presses accept itself.
//   node build.mjs chrome && node test/general-live.mjs <sites.txt | sites.json> [--out <folder>] [--workers 2]
// sites.txt: one host per line (# starts a comment). sites.json: ["host"] or { sites: [{ host }] }.
// Each site is opened twice in profiles of their own: "off" (general refuser switched off) shows whether there is a
// banner no rule answers, "on" shows what the general refuser does with it. "on" is then loaded again: a refusal that
// was stored brings no banner back. Writes <out>/results.jsonl and a screenshot of every site it touched, before and
// after, for a person to look at: the verdict on a look-alike click needs eyes.
import fs from 'node:fs';
import path from 'node:path';
import { consentCheck, launch, setSettings, tabState } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name, or) => { const i = args.indexOf(`--${name}`); return i < 0 ? or : args.splice(i, 2)[1]; };
const out = path.resolve(opt('out', `build/general-live-${new Date().toISOString().slice(0, 10)}`));
const workers = Math.min(4, Number(opt('workers', 2)));
if (!args[0]) { console.error('usage: node test/general-live.mjs <sites.txt | sites.json> [--out <folder>] [--workers 2]'); process.exit(2); }
const text = fs.readFileSync(args[0], 'utf8');
const list = args[0].endsWith('.json') ? ((j) => (j.sites ?? j).map((s) => s.host ?? s))(JSON.parse(text)) : text.split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
const hosts = [...new Set(list.map((h) => h.replace(/^https?:\/\//, '').replace(/\/.*$/, '')))];
fs.mkdirSync(path.join(out, 'shots'), { recursive: true });
const file = path.join(out, 'results.jsonl');
fs.writeFileSync(file, '');

// Purposes a TCF consent tool says were consented to: must be empty after a refusal.
const consented = (page) => page.evaluate(() => new Promise((res) => {
  if (typeof window.__tcfapi !== 'function') return res(null);
  setTimeout(() => res('timeout'), 3000);
  window.__tcfapi('getTCData', 2, (d, ok) => res(ok && d ? Object.entries(d.purpose?.consents ?? {}).filter(([, v]) => v).map(([k]) => k).join(',') : null));
})).catch(() => null);

async function visit(host, general) {
  const { ctx, sw, close } = await launch();
  try {
    await setSettings(sw, { general, chip: false });
    const page = await ctx.newPage();
    const first = await consentCheck(page, sw, { host, expect: 'done' }, 15000);
    const r = { state: first.state?.consent ?? 'none', by: first.state?.cmp ?? '', pressed: first.state?.pressed ?? '', banner: first.bannerVisible, error: first.err };
    if (general && r.by === 'general') {
      await page.screenshot({ path: path.join(out, 'shots', `${host}-after.png`) }).catch(() => {});
      r.consented = await consented(page);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(8000);
      const again = await tabState(sw, page.url());
      r.askedAgain = again?.general && again.since !== first.state.since && !again.kept;
    } else if (!general && first.bannerVisible) {
      await page.screenshot({ path: path.join(out, 'shots', `${host}-before.png`) }).catch(() => {});
    }
    return r;
  } finally { await close().catch(() => {}); }
}

const rows = [];
const queue = [...hosts];
await Promise.all(Array.from({ length: workers }, async () => {
  while (queue.length) {
    const host = queue.shift();
    const row = { host };
    for (const [name, general] of [['off', false], ['on', true]]) row[name] = await visit(host, general).catch((e) => ({ state: 'crash', error: e.message.split('\n')[0] }));
    const { off, on } = row;
    row.verdict = off.error && on.error ? 'not loaded'
      : on.by === 'general' ? (on.state !== 'done' ? 'tried, failed' : on.consented ? 'CONSENT GIVEN' : on.banner ? 'says refused, banner visible' : on.askedAgain ? 'refused, not remembered' : 'refused')
      : on.state === 'wall' ? 'wall, left alone' : off.state === 'done' ? 'a rule has it' : off.banner ? 'banner, not touched' : 'no banner';
    rows.push(row);
    fs.appendFileSync(file, `${JSON.stringify(row)}\n`);
    console.log(`${rows.length}/${hosts.length} ${host}: ${row.verdict}${on.pressed ? ` (“${on.pressed}”)` : ''}`);
  }
}));
const by = {};
for (const r of rows) by[r.verdict] = (by[r.verdict] ?? 0) + 1;
console.log('\n' + Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}  ${k}`).join('\n'));
const mine = rows.filter((r) => r.on.by === 'general').length, open = rows.filter((r) => r.verdict === 'banner, not touched').length;
if (mine + open) console.log(`banners no rule answered: ${mine + open}, refused by the general refuser: ${by.refused ?? 0}`);
console.log(`look at ${path.join(out, 'shots')}: every press on something that was not a cookie banner is a bug`);

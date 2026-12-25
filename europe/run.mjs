// How declutter does on one country's sites, in a browser with that country's languages and time zone.
//   npm run build && node europe/run.mjs <cc> [host …] [--limit=50] [--workers=2] [--wait=12000] [--try-drafts]
// Reads europe/sites/<cc>.json (fetch-sites.mjs) unless hosts are given. Writes europe/out/<cc>/: results.json, a
// drafts/ folder with one candidate rule per miss, shots/ of everything that was not refused.
// --try-drafts opens each missed site again with its draft loaded, and says whether that refused it.
// The general refuser is off: it would answer the very banners this looks for, those without a rule.
// Run it from the country itself (or an exit there): many sites pick the banner by IP address, not by language.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, setSettings, tabState } from '../test/lib.mjs';
import { COUNTRIES } from './countries.mjs';
import { draftRule, judge } from './judge.mjs';
import { probe } from './probe.js';
import { WORDS } from './words.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const FINAL = ['done', 'failed', 'wall', 'choice', 'accepted', 'acceptedSite'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function probeAll(page) {
  const out = [];
  for (const frame of page.frames()) {
    // A frame that is not on screen (a 1px tracker) has no banner to show.
    if (frame !== page.mainFrame()) { const box = await frame.frameElement().then((e) => e.boundingBox()).catch(() => null); if (!box || box.width < 100 || box.height < 60) continue; }
    const p = await Promise.race([frame.evaluate(probe, WORDS).catch(() => null), sleep(8000)]);
    if (p) out.push(p);
  }
  return out;
}

// Opens one site and judges it. sw = declutter's service worker, or null for a browser without it.
export async function visit(ctx, sw, host, { wait = 12000, scheme = 'https', shot } = {}) {
  const page = await ctx.newPage();
  try {
    let error = null, status = null;
    await page.goto(`${scheme}://${host}/`, { waitUntil: 'domcontentloaded', timeout: 30000 }).then((r) => { status = r?.status() ?? null; }, (e) => { error = e.message.split('\n')[0]; });
    if (error) return { host, ...judge({ error }) };
    await sleep(wait);
    let state = sw ? await tabState(sw, page.url()).catch(() => null) : null;
    if (state?.consent && !FINAL.includes(state.consent)) { await sleep(5000); state = await tabState(sw, page.url()).catch(() => state); }
    const probes = await probeAll(page);
    const verdict = judge({ status, state, probes });
    if (shot && !['refused', 'none'].includes(verdict.result)) await page.screenshot({ path: shot }).catch(() => {});
    return { host, url: page.url().slice(0, 120), ...verdict, state: state?.consent ?? null, cmp: state?.cmp ?? null, cmps: probes.find((p) => !p.framed)?.cmps ?? [] };
  } finally { await page.close().catch(() => {}); }
}

export async function runCountry(cc, hosts, { workers = 2, wait, scheme = 'https', out = path.join(here, 'out', cc), tryDrafts = false, log = console.log } = {}) {
  const [accept, timezone] = COUNTRIES[cc];
  fs.rmSync(out, { recursive: true, force: true });
  for (const d of ['drafts', 'shots']) fs.mkdirSync(path.join(out, d), { recursive: true });
  const results = [];
  const { ctx, sw, close } = await launch({ accept, timezone });
  try {
    await setSettings(sw, { general: false });
    const queue = [...hosts];
    await Promise.all(Array.from({ length: Math.min(workers, 2) }, async () => {
      while (queue.length) {
        const host = queue.shift(), file = host.replace(/[^\w.-]/g, '_');
        const r = await Promise.race([visit(ctx, sw, host, { wait, scheme, shot: path.join(out, 'shots', `${file}.png`) }), sleep(120000).then(() => ({ host, result: 'unreachable', why: 'took over 2 minutes' }))])
          .catch((e) => ({ host, result: 'unreachable', why: e.message.split('\n')[0] }));
        const { rule, reason } = draftRule(host, r, { scheme });
        if (rule) { fs.writeFileSync(path.join(out, 'drafts', `${file}.json`), `${JSON.stringify(rule, null, 2)}\n`); r.draft = `${file}.json`; } else if (r.result === 'missed') r.noDraft = reason;
        results.push(r);
        log(`${results.length}/${hosts.length} ${r.result.padEnd(11)} ${host}  ${r.why ?? ''}`);
      }
    }));
    // One site at a time, each with only its own draft.
    if (tryDrafts) for (const r of results.filter((x) => x.draft)) {
      const rule = JSON.parse(fs.readFileSync(path.join(out, 'drafts', r.draft), 'utf8'));
      await sw.evaluate((rules) => chrome.storage.local.set({ remoteData: { schema: 1, generated: new Date(Date.now() + 864e5).toISOString(), shorts: { hide: [], cards: [] }, consent: { walls: [], disabledCmps: [], rules } } }), [rule]);
      await ctx.clearCookies();
      r.withDraft = (await visit(ctx, sw, r.host, { wait, scheme })).result;
      log(`draft ${r.draft}: ${r.withDraft}`);
    }
  } finally { await close(); }
  results.sort((a, b) => hosts.indexOf(a.host) - hosts.indexOf(b.host));
  const counts = {};
  for (const r of results) counts[r.result] = (counts[r.result] ?? 0) + 1;
  const summary = { country: cc, accept, timezone, at: new Date().toISOString(), sites: hosts.length, counts, results };
  fs.writeFileSync(path.join(out, 'results.json'), `${JSON.stringify(summary, null, 1)}\n`);
  return summary;
}

export const options = (argv) => {
  const flag = (name, fallback) => { const a = argv.find((x) => x.startsWith(`--${name}=`)); return a ? Number(a.split('=')[1]) : fallback; };
  return { rest: argv.filter((a) => !a.startsWith('--')), flag, has: (name) => argv.includes(`--${name}`) };
};
export const sitesOf = (cc) => {
  const file = path.join(here, 'sites', `${cc}.json`);
  if (!fs.existsSync(file)) throw new Error(`no ${file}: node europe/fetch-sites.mjs ${cc}`);
  return JSON.parse(fs.readFileSync(file, 'utf8')).sites;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { rest: [cc, ...hosts], flag, has } = options(process.argv.slice(2));
  if (!COUNTRIES[cc]) { console.error(`usage: node europe/run.mjs <${Object.keys(COUNTRIES).join('|')}> [host …]`); process.exit(2); }
  const s = await runCountry(cc, (hosts.length ? hosts : sitesOf(cc)).slice(0, flag('limit', Infinity)), { workers: flag('workers', 2), wait: flag('wait', undefined), tryDrafts: has('try-drafts') });
  console.log(JSON.stringify(s.counts));
  // Nothing loaded: that is this network, not the sites.
  if ((s.counts.unreachable ?? 0) + (s.counts.blocked ?? 0) > s.sites / 2) { console.error('over half the sites could not be opened: these numbers say nothing about declutter'); process.exitCode = 1; }
}

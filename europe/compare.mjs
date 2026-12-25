// The same sites, the same browser, one cookie-banner extension at a time. Each is judged only by what the page shows
// and by the site's own consent record, never by what the extension says about itself.
//   node europe/compare.mjs <cc> --rival=<name>=<folder> … [--limit=40] [--rounds=3]
// <folder> is an unpacked Chrome build the tester made or downloaded. Nothing is bundled or fetched here. Which
// extensions may be tested and how: europe/README.md. Writes europe/out/compare-<cc>.json. No number from here is published until
// the run was on live sites, from that country, and someone has looked at the screenshots of every difference.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, root } from '../test/lib.mjs';
import { COUNTRIES } from './countries.mjs';
import { probeAll, sitesOf } from './run.mjs';
import { tcf } from './probe.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Measured alike for everyone. "gone" means: a banner shows without any extension and not with this one.
// refused    gone, and the site's consent record has an answer with no purpose allowed
// accepted   gone, and the record allows at least one purpose
// unanswered gone, but the site is still waiting for an answer: hidden, not refused
// gone       gone, on a site that keeps no readable record: what it was told is unknown
// visible    still there        broken   the page has lost most of its text        unreachable
export function outcome(base, run) {
  if (run.error) return 'unreachable';
  if (run.banner) return 'visible';
  if (base.textLength > 1000 && run.textLength < base.textLength * 0.2) return 'broken';
  if (!run.tcf || ['none', 'timeout', 'error'].includes(run.tcf.status)) return 'gone';
  if (run.tcf.status === 'cmpuishown') return 'unanswered';
  return run.tcf.purposes > 0 ? 'accepted' : 'refused';
}
// The answer most rounds agree on; "unsteady" when there is none, rather than the kindest.
export function majority(list) {
  const n = {};
  for (const x of list) n[x] = (n[x] ?? 0) + 1;
  const [best, second] = Object.entries(n).sort((a, b) => b[1] - a[1]);
  return !best || (second && second[1] === best[1]) ? 'unsteady' : best[0];
}
// A different order each round, so no one always goes first (or last, when a site starts to block).
export const rotate = (list, by) => list.map((_, i) => list[(i + by) % list.length]);

async function look(ctx, host, wait, scheme) {
  const page = await ctx.newPage();
  try {
    let error = null;
    await page.goto(`${scheme}://${host}/`, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => { error = e.message.split('\n')[0]; });
    if (error) return { error };
    await sleep(wait);
    const probes = await probeAll(page);
    return { banner: probes.some((p) => p.box?.buttons.some((b) => b.kind !== 'other')), textLength: probes.find((p) => !p.framed)?.textLength ?? 0, tcf: await page.evaluate(tcf).catch(() => null) };
  } finally { await page.close().catch(() => {}); }
}

// contestants: [{ name, ext }]; a fresh profile for every contestant and round, defaults as installed.
export async function compare(cc, hosts, contestants, { rounds = 3, wait = 12000, scheme = 'https', log = console.log } = {}) {
  const [accept, timezone] = COUNTRIES[cc];
  const everyone = [{ name: 'none', ext: null }, ...contestants];
  const raw = Object.fromEntries(everyone.map((c) => [c.name, Object.fromEntries(hosts.map((h) => [h, []]))]));
  for (let round = 0; round < rounds; round++) for (const c of rotate(everyone, round)) {
    const { ctx, close } = await launch({ extension: !!c.ext, ...(c.ext && { ext: c.ext }), walls: null, accept, timezone });
    try {
      // Some open a welcome tab or fetch their lists first; everyone gets the same time for it.
      await sleep(Math.min(wait, 10000));
      for (const host of hosts) {
        await ctx.clearCookies();
        raw[c.name][host].push(await look(ctx, host, wait, scheme));
      }
    } finally { await close(); }
    log(`round ${round + 1}/${rounds}: ${c.name}`);
  }
  // Only sites that showed a banner to the plain browser in every round count.
  const counted = hosts.filter((h) => raw.none[h].every((r) => r.banner));
  const table = {}, sites = {};
  for (const c of contestants) {
    table[c.name] = {};
    for (const h of counted) {
      const o = majority(raw[c.name][h].map((r, i) => outcome(raw.none[h][i], r)));
      table[c.name][o] = (table[c.name][o] ?? 0) + 1;
      (sites[h] ??= {})[c.name] = o;
    }
  }
  return { country: cc, at: new Date().toISOString(), rounds, wait, tested: hosts.length, counted: counted.length, table, sites, raw };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const cc = argv.find((a) => !a.startsWith('--'));
  const num = (name, fallback) => Number(argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback);
  const rivals = argv.filter((a) => a.startsWith('--rival=')).map((a) => { const [, name, ...dir] = a.split('='); return { name, ext: path.resolve(dir.join('=')) }; });
  if (!COUNTRIES[cc] || !rivals.length) { console.error('usage: node europe/compare.mjs <cc> --rival=<name>=<unpacked folder> … [--limit=40] [--rounds=3]'); process.exit(2); }
  for (const r of rivals) if (!fs.existsSync(path.join(r.ext, 'manifest.json'))) { console.error(`${r.name}: no manifest.json in ${r.ext}`); process.exit(2); }
  const contestants = [{ name: 'declutter', ext: path.join(root, 'build/chrome') }, ...rivals];
  const version = ({ name, ext }) => [name, JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8')).version];
  const result = { versions: Object.fromEntries(contestants.map(version)), ...await compare(cc, sitesOf(cc).slice(0, num('limit', 40)), contestants, { rounds: num('rounds', 3) }) };
  fs.mkdirSync(path.join(here, 'out'), { recursive: true });
  fs.writeFileSync(path.join(here, 'out', `compare-${cc}.json`), `${JSON.stringify(result, null, 1)}\n`);
  console.log(`${result.counted} of ${result.tested} sites showed a banner every time`);
  console.table(result.table);
  if (result.counted < 20) { console.error('fewer than 20 sites counted: too few to say anything'); process.exitCode = 1; }
}

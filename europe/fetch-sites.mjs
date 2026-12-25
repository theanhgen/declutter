// europe/sites/<cc>.json: 200 sites of each EU country's 1000 most visited.
//   node europe/fetch-sites.mjs [cc …]
// Source: Google's Chrome UX Report (CC BY 4.0), as cached per country at
// https://github.com/InternetHealthReport/crux-top-lists-country. CrUX gives a rank only as a bucket (top 1000), in
// random order, so there is no "top 200": the 200 here are the country's own sites first (its domain, then sites in the
// fewest other countries' top 1000), because the global ones are tested once, not 27 times.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { COUNTRIES } from './countries.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sites');
const RAW = 'https://raw.githubusercontent.com/InternetHealthReport/crux-top-lists-country/main';
const WANT = 200;
// Not for a list in a public repo, nor for screenshots.
const SKIP = /porn|xxx|xnxx|xvid|xham|hentai|sex|erotic|onlyfans|redtube|youporn|chaturbate|stripchat|escort|brazzers|nsfw/i;

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}
// The newest month there is.
const month = async (cc) => {
  const now = new Date();
  for (let back = 1; back <= 6; back++) {
    const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)).toISOString().slice(0, 7).replace('-', '');
    try { return [m, await get(`${RAW}/data/country/${cc}/${m}.csv.gz`)]; } catch (e) { if (!/^404/.test(e.message)) throw e; }
  }
  throw new Error(`${cc}: no list in the last six months`);
};

const top = {}, months = {};
for (const cc of Object.keys(COUNTRIES)) {
  const [m, gz] = await month(cc);
  months[cc] = m;
  top[cc] = [...new Set(zlib.gunzipSync(gz).toString('utf8').split('\n').slice(1).map((l) => l.split(',')).filter(([, rank]) => rank?.trim() === '1000')
    .map(([origin]) => { try { return new URL(origin).hostname; } catch { return null; } }))].filter((h) => h && !SKIP.test(h));
}
// Within the bucket there is no order to go by: the same draw every run, not the alphabet's first letters.
const draw = (h) => crypto.createHash('sha1').update(h).digest('hex');
const inCountries = new Map();
for (const list of Object.values(top)) for (const h of list) inCountries.set(h, (inCountries.get(h) ?? 0) + 1);
const wanted = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
for (const cc of wanted.length ? wanted : Object.keys(top)) {
  const own = (h) => (h.endsWith(`.${cc}`) ? 0 : 1);
  const site = (h) => h.replace(/^(www|m)\./, '');
  const seen = new Set();
  const sites = [...top[cc]].sort((a, b) => own(a) - own(b) || inCountries.get(a) - inCountries.get(b) || (draw(a) < draw(b) ? -1 : 1))
    .filter((h) => !seen.has(site(h)) && seen.add(site(h))).slice(0, WANT);
  fs.writeFileSync(path.join(dir, `${cc}.json`), `${JSON.stringify({ source: `Chrome UX Report by Google, ${months[cc]}, CC BY 4.0, via github.com/InternetHealthReport/crux-top-lists-country; ${sites.length} of the country's top 1000, own sites first`, country: cc, sites })}\n`);
  console.log(`${cc}: ${top[cc].length} in the top 1000, ${sites.length} kept (${sites.filter((h) => h.endsWith(`.${cc}`)).length} on .${cc})`);
}

// Refreshes the tracker lists in data/lists from their official repositories. Run weekly: `npm run lists`.
// Only lists whose licence allows commercial use are used (see NOTICE.md). DuckDuckGo Tracker Radar, Disconnect and
// Ghostery TrackerDB are left out on purpose: all three are CC BY-NC-SA (non-commercial).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'data/lists');
const from = process.argv[2]; // optional folder with already downloaded files
const get = async (url, file) => {
  if (from) return fs.readFileSync(path.join(from, file), 'utf8');
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
};
const EL = 'https://raw.githubusercontent.com/easylist/easylist/master';
const parts = {
  analytics: ['easyprivacy/easyprivacy_trackingservers.txt', 'easyprivacy/easyprivacy_trackingservers_general.txt',
    'easyprivacy/easyprivacy_trackingservers_international.txt', 'easyprivacy/easyprivacy_trackingservers_thirdparty.txt'],
  ad: ['easylist/easylist_adservers.txt'],
};
const updated = new Date().toISOString().slice(0, 10);
const manifest = { updated, lists: {} };
for (const [kind, files] of Object.entries(parts)) {
  const hosts = new Set();
  for (const f of files) {
    for (const line of (await get(`${EL}/${f}`, path.basename(f))).split('\n')) {
      // Whole-domain rules only. Rules limited to some sites (domain=) or to a path say nothing about the domain as such.
      const m = /^\|\|([a-z0-9.-]+\.[a-z]{2,})\^(?:\$(third-party|)(?:,.*)?)?$/i.exec(line.trim());
      if (m && !/domain=/.test(line)) hosts.add(m[1].toLowerCase());
    }
  }
  if (hosts.size < 500) throw new Error(`${kind}: only ${hosts.size} domains, the list format changed`);
  const name = kind === 'ad' ? 'EasyList (ad servers)' : 'EasyPrivacy (tracking servers)';
  fs.writeFileSync(path.join(dir, `easylist-${kind}.txt`),
    `# ${name}, whole-domain rules only, extracted ${updated}\n# The EasyList authors, https://easylist.to/ - licence CC BY-SA 3.0 or later (or GPLv3 or later)\n${[...hosts].sort().join('\n')}\n`);
  manifest.lists[`easylist-${kind}`] = { name, domains: hosts.size, licence: 'CC BY-SA 3.0+ / GPLv3+', source: EL };
}
const csv = await get('https://raw.githubusercontent.com/jkwakman/Open-Cookie-Database/master/open-cookie-database.csv', 'open-cookie-database.csv');
if (csv.split('\n').length < 1000) throw new Error('cookie database: format changed');
fs.writeFileSync(path.join(dir, 'open-cookie-database.csv'), csv);
manifest.lists['open-cookie-database'] = { name: 'Open Cookie Database', cookies: csv.split('\n').length - 1, licence: 'Apache-2.0', source: 'https://github.com/jkwakman/Open-Cookie-Database' };
const tpw = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/third-party-web/package.json'), 'utf8'));
manifest.lists['third-party-web'] = { name: 'third-party-web', version: tpw.version, licence: tpw.license, source: 'https://github.com/patrickhulett/third-party-web' };
fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify(manifest, null, 2));

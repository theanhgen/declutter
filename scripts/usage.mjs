// Usage numbers from the outside, since the extension has no analytics: Chrome Web Store users, AMO daily users,
// and Apple's App Analytics reports (requested 2026-11-23: one ONE_TIME_SNAPSHOT for history, one ONGOING).
//   node scripts/usage.mjs            summary
//   node scripts/usage.mjs --raw      also print the first rows of every Apple report
import zlib from 'node:zlib';
import { asc } from './asc.mjs';

const APP = '6816072545';
const REPORTS = ['App Downloads Standard', 'App Store Installation and Deletion Standard', 'Safari Extensions Enablement',
  'Safari Extensions Usage', 'App Sessions Standard'];
const raw = process.argv.includes('--raw');

async function web() {
  const amo = await fetch('https://addons.mozilla.org/api/v5/addons/addon/declutter-shorts-and-cookies/').then((r) => r.json()).catch(() => null);
  // The listing page sometimes comes back without the count: try a few times.
  let users;
  for (let i = 0; i < 4 && !users; i++) {
    const cws = await fetch('https://chromewebstore.google.com/detail/ipggncgnmnbfbdkpgkollcpdjabfonim', { headers: { 'Accept-Language': 'en', 'User-Agent': 'curl/8' } })
      .then((r) => r.text()).catch(() => '');
    users = cws.match(/>([\d,.]+[KM]?) users</)?.[1];
  }
  console.log(`Chrome Web Store: ${users ?? '?'} users (weekly active, Google's estimate)`);
  console.log(`Firefox AMO: ${amo?.average_daily_users ?? '?'} average daily users, ${amo?.weekly_downloads ?? '?'} downloads last week`);
}

async function all(path) {
  const out = [];
  for (let url = path; url; ) {
    const page = await asc('GET', url.replace('https://api.appstoreconnect.apple.com', ''));
    out.push(...page.data);
    url = page.links?.next;
  }
  return out;
}

function parse(tsv) {
  const [head, ...rows] = tsv.trim().split('\n').map((l) => l.split('\t'));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

async function apple() {
  const requests = await all(`/v1/apps/${APP}/analyticsReportRequests`);
  if (!requests.length) return console.log('App Store: no analytics report request (create one: POST /v1/analyticsReportRequests)');
  const rows = {};
  for (const req of requests) {
    const reports = (await all(`/v1/analyticsReportRequests/${req.id}/reports?limit=200`)).filter((r) => REPORTS.includes(r.attributes.name));
    for (const rep of reports) {
      for (const inst of await all(`/v1/analyticsReports/${rep.id}/instances?filter[granularity]=DAILY&limit=200`)) {
        for (const seg of await all(`/v1/analyticsReportInstances/${inst.id}/segments`)) {
          const buf = Buffer.from(await (await fetch(seg.attributes.url)).arrayBuffer());
          const text = (buf[0] === 0x1f ? zlib.gunzipSync(buf) : buf).toString('utf8');
          (rows[rep.attributes.name] ??= []).push(...parse(text));
        }
      }
    }
  }
  if (!Object.keys(rows).length) return console.log('App Store: reports requested, no data yet (Apple needs 1-2 days for the first one)');
  for (const [name, list] of Object.entries(rows)) {
    // Snapshot and ongoing reports overlap: keep each row once.
    const uniq = [...new Map(list.map((r) => [JSON.stringify(r), r])).values()];
    const dates = uniq.map((r) => r.Date).filter(Boolean).sort();
    console.log(`\nApp Store, ${name}: ${uniq.length} rows, ${dates[0] ?? '?'} to ${dates.at(-1) ?? '?'}`);
    const key = Object.keys(uniq[0]).find((k) => /^(Counts|Count|Unique Devices|Sessions)$/i.test(k));
    const by = Object.keys(uniq[0]).find((k) => /^(Event|Download Type|Platform|Device)$/i.test(k));
    if (key) {
      const sums = {};
      for (const r of uniq) sums[by ? r[by] : 'total'] = (sums[by ? r[by] : 'total'] ?? 0) + Number(r[key] || 0);
      for (const [k, v] of Object.entries(sums)) console.log(`  ${k}: ${v} (${key})`);
    }
    if (raw || !key) { console.log('  ' + Object.keys(uniq[0]).join(' | ')); for (const r of uniq.slice(0, 5)) console.log('  ' + Object.values(r).join(' | ')); }
  }
}

await web();
await apple();

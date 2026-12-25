// Reports users sent from the popup ("send to developer"), newest first. The secret key comes from Bitwarden.
//   node scripts/reports.mjs [days=30]
//   node scripts/reports.mjs --json [--open] [days=30]   -> the rows as JSON, for repair/line.mjs
//   node scripts/reports.mjs --open [days=30]   -> only reports nobody has handled yet; exit 1 if there are any
// A report is handled when its host is in canary/sites.json (added with the fix) and the report is older than the
// commit that added it there, or when canary/reports-skip.json lists the host with the reason it needs no fix:
// { "host": { "reason": "…", "through": "2026-11-11" } } covers reports up to the end of that day (UTC), so a later
// report of the same host is open again; a bare string (old form) covers every report of the host.
// archive.sh runs --open before every upload, so a build never goes out with unread reports.
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const open = process.argv.includes('--open');
const days = Number(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 30);
const key = process.env.DECLUTTER_REPORTS_KEY ?? execSync(
  'export BW_SESSION="$(~/.agents/skills/custom/bitwarden-cli/scripts/bw-session.sh)" && bw get password declutter-reports-secret-key',
  { encoding: 'utf8', shell: '/bin/zsh' }).trim();
const since = new Date(Date.now() - days * 864e5).toISOString();
const res = await fetch(`https://wpsmgzihqgdmsrvzpcca.supabase.co/rest/v1/reports?select=*&at=gte.${since}&order=at.desc`,
  { headers: { apikey: key } });
if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
let rows = await res.json();
// One user's report can arrive as two rows: the report, then (after they pick what went wrong) a second row with the
// reason for the same site. Rows for the same host within FOLD_MS fold into one, keeping the reason.
const FOLD_MS = 10 * 60e3;
rows = rows.reduce((out, r) => {
  const prev = out.at(-1);
  if (prev && new URL(prev.url).host === new URL(r.url).host && new Date(prev.firstAt) - new Date(r.at) <= FOLD_MS) {
    prev.reason ??= r.reason;
    prev.firstAt = r.at;
    return out;
  }
  return [...out, { ...r, firstAt: r.at }];
}, []);

if (open) {
  const { sites } = JSON.parse(fs.readFileSync(path.join(root, 'canary/sites.json'), 'utf8'));
  const skipFile = path.join(root, 'canary/reports-skip.json');
  const skip = fs.existsSync(skipFile) ? JSON.parse(fs.readFileSync(skipFile, 'utf8')) : {};
  const added = new Map();
  // When the host entered canary/sites.json (first commit that adds the line); a report after that is a regression.
  const addedAt = (host) => {
    if (!added.has(host)) {
      const out = execFileSync('git', ['log', '--reverse', '--format=%cI', '-S', `"host": "${host}"`, '--', 'canary/sites.json'],
        { cwd: root, encoding: 'utf8' }).trim().split('\n')[0];
      added.set(host, out ? new Date(out) : new Date()); // listed but not committed yet: counts as handled now
    }
    return added.get(host);
  };
  rows = rows.filter((r) => {
    const host = new URL(r.url).host;
    const s = skip[host];
    if (typeof s === 'string') return false;
    if (s?.through && new Date(r.at) < new Date(new Date(s.through).getTime() + 864e5)) return false;
    if (!sites.some((s) => s.host === host)) return true;
    return new Date(r.at) > addedAt(host);
  });
}
if (process.argv.includes('--json')) { console.log(JSON.stringify(rows)); process.exit(0); }
for (const r of rows) console.log(`${r.at.slice(0, 16).replace('T', ' ')}  ${r.browser.padEnd(7)} ${r.version.padEnd(6)} ${r.consent.padEnd(8)} ${(r.cmp || '-').padEnd(20)} ${r.url}${r.reason ? `  (${r.reason})` : ''}`);
console.log(`${rows.length} ${open ? 'open ' : ''}report(s) in the last ${days} days`);
if (open && rows.length) process.exit(1);

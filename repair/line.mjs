// The repair line: takes new reports, works them one by one with fix.mjs, and keeps every one until it has an end.
//   node repair/line.mjs run [--from <reports.json>] [--watch <minutes>]   work the queue once, or keep going
//   node repair/line.mjs serve [--port 8787]                               the approval page (this computer only)
//   node repair/line.mjs check                                             exit 1 and an alert if the line or the canary stopped
//   node repair/line.mjs list                                              every report and how it ended
// Reports: --from a file ([{ url | host, at, browser, consent, cmp, reason }], read again on every round), and the
// reports database when DECLUTTER_REPORTS_KEY is set (scripts/reports.mjs). State: repair/state/ (--state), not in git.
// Nothing is pushed, merged or published here (D7): approving makes a commit on the local branch repair/approved.
import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { telegram } from '../canary/telegram.mjs';
import { alarms } from './alarm.mjs';
import { cleanHost } from './rule.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIMIT_MS = 45 * 60e3; // one report; past this it goes to a person
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export const readJson = (f, or = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return or; } };
export const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.new`, JSON.stringify(v, null, 1)); fs.renameSync(`${f}.new`, f); };

// Adds reports to the queue. Every row ends up in a job: a repeat joins the open job of its site, and a row without a
// usable address becomes a job for a person instead of disappearing.
export function take(queue, rows, decisions = {}, now = new Date().toISOString()) {
  const known = new Set(queue.jobs.flatMap((j) => j.reports.map((r) => r.id)));
  let added = 0;
  for (const row of rows) {
    const address = String((row && (row.url ?? row.host)) ?? JSON.stringify(row) ?? 'empty row').slice(0, 300);
    const at = !Number.isNaN(Date.parse(row?.at)) ? new Date(row.at).toISOString() : now;
    const id = crypto.createHash('sha1').update(`${row?.at ?? ''}|${address}`).digest('hex').slice(0, 12);
    if (known.has(id)) continue;
    known.add(id);
    added++;
    const host = cleanHost(address);
    const report = { id, at, browser: row?.browser ?? '', version: row?.version ?? '', consent: row?.consent ?? '', cmp: row?.cmp ?? '', reason: row?.reason ?? '' };
    const open = queue.jobs.findLast((j) => host && j.host === host);
    if (open && (open.status !== 'ended' || (!decisions[open.id] || at < open.endedAt))) { open.reports.push(report); continue; }
    queue.jobs.push({ id, host: host ?? address, status: host ? 'queued' : 'ended', queuedAt: now, reports: [report], tries: 0,
      ...(open && { again: true }), ...(!host && { outcome: 'person', reason: 'the report’s address is not a website address', endedAt: now }) });
  }
  return added;
}
export const decisionsOf = (state) => Object.fromEntries((fs.existsSync(path.join(state, 'decisions')) ? fs.readdirSync(path.join(state, 'decisions')) : []).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), readJson(path.join(state, 'decisions', f), {})]));

async function readReports(from) {
  const rows = [];
  if (from) {
    const list = JSON.parse(fs.readFileSync(from, 'utf8'));
    rows.push(...(Array.isArray(list) ? list : list.reports));
  }
  if (process.env.DECLUTTER_REPORTS_KEY) {
    const { stdout } = await promisify(execFile)(process.execPath, [path.join(root, 'scripts/reports.mjs'), '--json', '--open'], { maxBuffer: 1e8 });
    rows.push(...JSON.parse(stdout));
  }
  return rows;
}

// One report in a process of its own, so a crash or a hang costs that report's time, not the line.
function work(job, folder, extra) {
  return new Promise((done) => {
    const first = job.reports[0];
    const safari = job.reports.find((r) => /safari|ios|iphone/i.test(r.browser));
    // Its extension found a banner there: "none here" is then no answer.
    const met = job.reports.map((r) => (r.cmp || !['', 'none', 'paused'].includes(r.consent) ? `${r.consent || 'met'}${r.cmp ? `, ${r.cmp}` : ''}` : '')).find(Boolean);
    const child = spawn(process.execPath, [path.join(root, 'repair/fix.mjs'), job.host, '--out', folder, '--reported', first.at, ...(met ? ['--saw', met] : []), ...((safari ?? first).browser ? ['--browser', (safari ?? first).browser] : []), ...extra], { stdio: 'ignore', detached: true });
    const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }, LIMIT_MS);
    child.on('error', () => { clearTimeout(timer); done(null); });
    child.on('exit', () => { clearTimeout(timer); done(readJson(path.join(folder, 'result.json'))); });
  });
}

export async function run({ state, from, watch = 0, canary, extra = [], log = console.log, alert = telegram, workers = 1 }) {
  const file = path.join(state, 'queue.json');
  if (fs.existsSync(file) && !readJson(file)?.jobs) throw new Error(`${file} cannot be read; not starting, so that no report is lost`);
  const queue = readJson(file, { jobs: [] });
  const save = () => writeJson(file, queue);
  const beat = (more) => writeJson(path.join(state, 'heartbeat.json'), { at: new Date().toISOString(), pid: process.pid, ...more });
  // Cut off in the middle last time: back in the queue.
  for (const j of queue.jobs) if (j.status === 'working') j.status = 'queued';
  beat();
  const timer = setInterval(beat, 60e3);
  let told = '';
  try {
    for (;;) {
      try {
        const added = take(queue, await readReports(from), decisionsOf(state));
        if (added) log(`${added} new report(s)`);
        queue.source = { okAt: new Date().toISOString() };
      } catch (e) {
        queue.source = { ...queue.source, failingSince: queue.source?.failingSince ?? new Date().toISOString(), error: String(e.message).split('\n')[0].slice(0, 200) };
        log(`reports cannot be read: ${queue.source.error}`);
      }
      save();
      await Promise.all(Array.from({ length: workers }, async () => {
        for (let job; (job = queue.jobs.find((j) => j.status === 'queued'));) {
          Object.assign(job, { status: 'working', startedAt: new Date().toISOString(), tries: job.tries + 1 });
          save();
          const folder = path.join(state, 'jobs', `${job.id}-${job.tries}`);
          const r = await work(job, folder, extra);
          if ((!r || r.crashed) && job.tries < 2) { job.status = 'queued'; save(); continue; }
          const endedAt = new Date().toISOString();
          Object.assign(job, { status: 'ended', endedAt, folder, outcome: r?.outcome ?? 'person', reason: r?.reason ?? 'the repair line crashed or ran out of time on this site, twice',
            minutesFromReport: Math.round((Date.parse(endedAt) - Date.parse(job.reports[0].at)) / 60e3), minutesOfWork: Math.round((Date.parse(endedAt) - Date.parse(job.startedAt)) / 6e3) / 10 });
          save();
          log(`${job.host}: ${job.outcome} after ${job.minutesOfWork} min. ${job.reason}`);
        }
      }));
      const wrong = alarms({ state, canary, self: true }).join('\n');
      if (wrong && wrong !== told) { log(`ALARM: ${wrong}`); await alert(`declutter repair line:\n${wrong}`); }
      told = wrong;
      if (!watch) return queue;
      await pause(watch * 60e3);
    }
  } finally { clearInterval(timer); beat(watch ? {} : { stopped: true }); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name, or) => { const i = args.indexOf(`--${name}`); return i < 0 ? or : args.splice(i, 2)[1]; };
  const state = path.resolve(opt('state', path.join(root, 'repair/state')));
  const canary = path.resolve(opt('canary', path.join(root, 'canary/results')));
  const [what] = args;
  if (what === 'run') {
    const from = opt('from');
    if (!from && !process.env.DECLUTTER_REPORTS_KEY) { console.error('no reports to read: give --from <file> or set DECLUTTER_REPORTS_KEY'); process.exit(2); }
    const queue = await run({ state, canary, from, watch: Number(opt('watch', 0)) });
    console.log(`${queue.jobs.length} report(s): ${['proven', 'sends', 'nothing', 'unseen', 'person'].map((o) => `${queue.jobs.filter((j) => j.outcome === o).length} ${o}`).join(', ')}`);
  } else if (what === 'serve') {
    const { serve } = await import('./approve.mjs');
    const { url } = await serve({ state, repo: root, port: Number(opt('port', 8787)) });
    console.log(`approval page: ${url}`);
  } else if (what === 'check') {
    const wrong = alarms({ state, canary });
    if (!fs.existsSync(path.join(state, 'heartbeat.json'))) wrong.unshift('the repair line has never run here');
    for (const w of wrong) console.log(`ALARM: ${w}`);
    if (wrong.length) await telegram(`declutter repair line:\n${wrong.join('\n')}`); else console.log('the line and the canary are running');
    process.exit(wrong.length ? 1 : 0);
  } else if (what === 'list') {
    const d = decisionsOf(state);
    for (const j of readJson(path.join(state, 'queue.json'), { jobs: [] }).jobs) console.log(`${j.host.padEnd(32)} ${(j.outcome ?? j.status).padEnd(8)} ${j.reports.length} report(s)  ${d[j.id]?.what ?? (j.status === 'ended' ? 'waiting for you' : '')}  ${j.reason ?? ''}`);
  } else { console.error('usage: node repair/line.mjs run|serve|check|list'); process.exit(2); }
}

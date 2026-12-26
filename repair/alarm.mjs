// Has the repair line, its source of reports or the daily canary stopped? The canary asks about the line and the line
// asks about the canary, so each notices when the other is down. A machine that is off notices nothing: that takes a
// watcher somewhere else (run `node repair/line.mjs check` there against a synced state folder).
import fs from 'node:fs';
import path from 'node:path';

const HOUR = 3600e3;
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const ago = (ms) => (ms < 2 * HOUR ? `${Math.round(ms / 60e3)} minutes` : ms < 48 * HOUR ? `${Math.round(ms / HOUR)} hours` : `${Math.round(ms / HOUR / 24)} days`);

// '' while it runs, or was never started here.
export function lineStopped(file, now = Date.now()) {
  if (!fs.existsSync(file)) return '';
  const beat = readJson(file);
  if (beat?.stopped) return ''; // ended on purpose (a single run)
  const quiet = now - Date.parse(beat?.at ?? 0);
  return quiet > HOUR / 2 ? `the repair line has stopped: no sign of it for ${ago(quiet)}` : '';
}
// The canary writes canary/results/<date>.json once a day.
export function canaryStopped(dir, now = Date.now()) {
  const last = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().pop() : null;
  if (!last) return `the daily canary has no results in ${dir}`;
  const at = Date.parse(readJson(path.join(dir, last))?.at ?? last.slice(0, 10));
  return now - at > 36 * HOUR ? `the daily canary has stopped: its last result is ${ago(now - at)} old` : '';
}
export function queueStuck({ jobs = [], source } = {}, now = Date.now()) {
  const out = [];
  const late = jobs.filter((j) => ['queued', 'working'].includes(j.status) && now - Date.parse(j.queuedAt) > HOUR);
  if (late.length) out.push(`${late.length} report(s) waiting for more than an hour, the oldest ${late[0].host}`);
  if (source?.failingSince && now - Date.parse(source.failingSince) > HOUR) out.push(`new reports cannot be read since ${source.failingSince.slice(0, 16)}: ${source.error}`);
  return out;
}
export const alarms = ({ state, canary, now = Date.now(), self = false }) => [
  ...(self ? [] : [lineStopped(path.join(state, 'heartbeat.json'), now)]), canary && canaryStopped(canary, now), ...queueStuck(readJson(path.join(state, 'queue.json')) ?? {}, now)].filter(Boolean);

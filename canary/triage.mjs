// Why a check failed: the site, a one-off, or this Mac. 115 of the 190 new failures in the runs of 2026-09-24 to
// 2026-12-08 were gone in the next run, so each new failure is tried once more, with the control (control.mjs) timed
// before and after:
//   passes the second time                 -> passed (kept in `flaky`)
//   fails again, control fine both times   -> failing
//   fails again, control slow              -> tried again; still slow: unjudged, this Mac could not say
// Unit-tested in test/unit.test.mjs.
import { SLOW_MS } from './control.mjs';

// Stalls are often short, so a slow attempt is repeated. After this many in a row the Mac is simply busy: that check and
// the rest are left unjudged, since each attempt can take a minute.
const GIVE_UP_AFTER = 3;

// names: the new failures. retry(name) resolves true when the check passes; control() resolves milliseconds.
export async function triage(names, { retry, control, log = () => {} }) {
  const out = { failing: [], flaky: [], unjudged: [] };
  let slowInARow = 0;
  for (const name of names) {
    let verdict = 'unjudged';
    while (verdict === 'unjudged' && slowInARow < GIVE_UP_AFTER) {
      const before = await control();
      const ok = await retry(name).catch(() => false);
      const slowest = ok ? before : Math.max(before, await control());
      verdict = ok ? 'flaky' : slowest > SLOW_MS ? 'unjudged' : 'failing';
      slowInARow = verdict === 'unjudged' ? slowInARow + 1 : 0;
      log(`RETRY ${name}: ${{ flaky: 'passed', failing: 'failed again', unjudged: 'this Mac is too slow to tell' }[verdict]} (control ${Number.isFinite(slowest) ? `${slowest} ms` : 'no answer'})`);
    }
    out[verdict].push(name);
  }
  return out;
}

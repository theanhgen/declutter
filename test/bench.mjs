// Audits the local test sites and scores the verdicts. node test/bench.mjs [name-part ...] [--workers 2] [--json file] [--set first|more|third|all]
import fs from 'node:fs';
import { openBrowser } from '../src/audit/browser.mjs';
import { audit } from '../src/audit/audit.mjs';
import { serve } from './sites/server.mjs';
import { sites as first } from './sites/sites.mjs';
import { sites as more } from './sites/more.mjs';
import { sites as third } from './sites/third.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); if (i < 0) return d; return args.splice(i, 2)[1]; };
const workers = Math.min(2, Number(opt('workers', 2))); const out = opt('json', null);
const set = opt('set', 'all'); const all = set === 'first' ? first : set === 'more' ? more : set === 'third' ? third : [...first, ...more, ...third];
const list = all.filter((s) => !args.length || args.some((a) => s.host.includes(a)));
const srv = await serve({ sites: all });
const results = []; const queue = [...list]; const t0 = Date.now();
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
await Promise.all(Array.from({ length: workers }, async () => {
  let browser = await openBrowser({ testPort: srv.port }); let n = 0;
  while (queue.length) {
    const s = queue.shift();
    if (n++ && n % 15 === 0) { await browser.close(); browser = await openBrowser({ testPort: srv.port }); }
    let r; try { r = await audit(browser, `https://${s.host}/`, { shots: false }); } catch (e) { r = { verdict: 'error', reason: e.stack, findings: [], beforeChoice: [], seconds: 0 }; }
    const problems = [];
    if (r.verdict !== s.truth) problems.push(`verdict ${r.verdict}, should be ${s.truth}: ${r.reason}`);
    if (s.vendors && !same(r.findings.map((f) => f.vendor), s.vendors)) problems.push(`found ${r.findings.map((f) => f.vendor)}, should be ${s.vendors}`);
    if (s.phase && !r.findings.every((f) => f.phase === s.phase)) problems.push(`phase ${r.findings.map((f) => f.phase)}, should be ${s.phase}`);
    if (s.cause && !r.findings.every((f) => f.cause.code === s.cause)) problems.push(`cause ${r.findings.map((f) => `${f.cause.code} (${f.cause.text})`)}, should be ${s.cause}`);
    if (s.signal && !r.findings.every((f) => f.cause.signal?.code === s.signal)) problems.push(`signal ${r.findings.map((f) => f.cause.signal?.code)}, should be ${s.signal}`);
    if (!same((r.beforeChoice ?? []).map((f) => f.vendor), s.before ?? (s.truth === 'ignores' ? r.beforeChoice.map((f) => f.vendor) : []))) problems.push(`before the choice: ${r.beforeChoice.map((f) => f.vendor)}, should be ${s.before ?? 'none'}`);
    results.push({ host: s.host, truth: s.truth, verdict: r.verdict, seconds: r.seconds, problems, result: { ...r, raw: undefined } });
    console.log(`${problems.length ? 'BAD ' : 'ok  '} ${s.host.padEnd(32)} ${String(r.verdict).padEnd(10)} ${String(r.seconds).padStart(5)} s  ${problems.join(' | ').slice(0, 600)}`);
  }
  await browser.close();
}));
await srv.close();
const right = results.filter((r) => r.verdict === r.truth).length;
const accused = results.filter((r) => r.verdict === 'ignores' && r.truth !== 'ignores');
const missed = results.filter((r) => r.truth === 'ignores' && r.verdict === 'honours');
const secs = results.map((r) => r.seconds).sort((a, b) => a - b);
const score = { sites: results.length, right, falseAccusations: accused.length, cheatsCalledHonest: missed.length, detailProblems: results.filter((r) => r.problems.length).length, medianSeconds: secs[secs.length >> 1], slowest: secs.at(-1), wallSeconds: Math.round((Date.now() - t0) / 1000) };
console.log(JSON.stringify(score, null, 2));
if (out) fs.writeFileSync(out, JSON.stringify({ score, results }, null, 1));
process.exitCode = right === results.length && !accused.length ? 0 : 1;

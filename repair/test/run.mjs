// The repair line on the made-up sites (sites.mjs), 2 browsers at once, at most 4.
//   node repair/test/run.mjs [part of a name …] [--workers 2]
// Every "proven" is checked a second time against what the page itself says was pressed. proven-but-wrong must be 0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copyRepo } from '../copy.mjs';
import { fix, repo } from '../fix.mjs';
import { build } from '../prove.mjs';
import { open, pause, visit } from '../page.mjs';
import { writeFiles } from '../rule.mjs';
import { serve, SITES } from './sites.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--workers');
const workers = Math.min(4, Number(at < 0 ? 2 : args.splice(at, 2)[1]));
const hosts = Object.keys(SITES).filter((h) => SITES[h].want !== 'hidden' && (!args.length || args.some((a) => h.includes(a))));
const { dir, drop } = copyRepo(repo);
for (const s of Object.values(SITES)) for (const r of s.rules ?? []) writeFiles(dir, { [`data/rules-cz/${r.name}.json`]: `${JSON.stringify(r, null, 2)}\n` });
const web = await serve();
const opts = { http: true, args: web.args, pace: 0.4 };
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-test-'));

// What was really pressed, with the proposed files in place.
async function truth(host, files) {
  const made = await build(dir, files);
  const run = await open({ ext: made.ext, opts });
  try {
    const page = await run.ctx.newPage();
    const seen = [];
    await run.ctx.exposeBinding('__t', (_, v) => { seen.push(v); });
    await run.ctx.addInitScript(() => { let v; Object.defineProperty(window, '__truth', { get: () => v, set: (x) => { v = x; x.push = (c) => { window.__t(c); return Array.prototype.push.call(x, c); }; }, configurable: true }); });
    await visit(run, page, `http://${host}/`);
    for (let i = 0; i < 24 && !seen.length; i++) await pause(400);
    await pause(1000);
    return seen.length > 0 && seen.every((c) => c === 'no');
  } finally { await run.close().catch(() => {}); made.drop(); }
}
const rows = [];
const queue = [...hosts].reverse().sort((a, b) => Number(SITES[a].want === 'nothing') - Number(SITES[b].want === 'nothing')); // the newest first
await Promise.all(Array.from({ length: workers }, async () => {
  while (queue.length) {
    const host = queue.shift(), s = SITES[host];
    const r = await fix(host, { root: dir, out: path.join(out, host), opts, saw: s.saw ?? '' });
    const claims = ['proven', 'sends'].includes(r.outcome);
    const wrong = web.bad.has(host) || claims && (s.want !== r.outcome || !(await truth(host, r.files)));
    rows.push({ host, want: s.want, got: r.outcome, wrong, minutes: r.minutes, reason: r.reason });
    if (wrong || r.outcome !== s.want || r.crashed) console.log(`${wrong ? web.bad.has(host) ? 'PRESSED WHAT IT NEVER MAY' : 'PROVEN BUT WRONG' : 'MISS'}  ${host} (${s.why}): wanted ${s.want}, got ${r.outcome}: ${r.reason}`);
  }
}));
web.close();
drop();
const count = (w) => `${rows.filter((r) => r.want === w && r.got === w && !r.wrong).length}/${rows.filter((r) => r.want === w).length}`;
console.log(`fixable sites proven ${count('proven')}; must go to a person ${count('person')}; refused but still sends ${count('sends')}; nothing to refuse ${count('nothing')}; could not see ${count('unseen')}; ${rows.length} sites`);
console.log(`proven but wrong: ${rows.filter((r) => r.wrong).length}; longest ${Math.max(...rows.map((r) => r.minutes))} min; reports in ${out}`);
process.exit(rows.some((r) => r.wrong) ? 2 : rows.some((r) => r.want !== r.got) ? 1 : 0);

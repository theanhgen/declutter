// The replay and the queue end to end on a few made-up sites (sites.mjs): known fixes are put into a copy of the repo,
// the replay takes them out again, and the line has to find its own.   node repair/test/flow.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copyRepo } from '../copy.mjs';
import { repo } from '../fix.mjs';
import { run, writeJson } from '../line.mjs';
import { replay } from '../replay.mjs';
import { filesOf, makeRule, writeFiles } from '../rule.mjs';
import { serve } from './sites.mjs';

const { dir, drop } = copyRepo(repo);
const web = await serve();
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-flow-'));
// The last "known fix" accepts: the comparison has to notice that the two do not agree.
for (const [host, refuse] of [['plain-cookie.test', '#cb-no'], ['list-cookie.test', '#cb-no'], ['groups.test', '#cb-yes']]) {
  writeFiles(dir, filesOf(dir, { rule: { file: `${host}.json`, json: makeRule({ host, found: { refuse, accept: '#cb-yes' }, note: `known fix for ${host}` }) }, site: { host, expect: 'done' } }));
}
try {
  const { rows, score, traces } = await replay({ reports: ['plain-cookie.test', 'list-cookie.test', 'groups.test', 'fake-reject.test'].map((host) => ({ host })), out, root: dir, opts: { http: true, args: web.args, pace: 0.4 } });
  const of = (h) => rows.find((r) => r.host === h);
  console.log(JSON.stringify(score));
  assert.equal(traces.left.length, 0);
  assert.equal(of('plain-cookie.test').right, true);
  assert.equal(of('list-cookie.test').right, true);
  assert.equal(of('groups.test').outcome, 'proven');
  assert.equal(of('groups.test').right, null, of('groups.test').compared);
  assert.equal(of('fake-reject.test').outcome, 'person');
  assert.equal(score.pass, false);

  const state = path.join(out, 'state');
  writeJson(path.join(out, 'reports.json'), [{ url: 'https://plain-storage.test/', at: new Date().toISOString(), browser: 'safari' }, { url: '???' }, { host: 'no-banner.test', at: new Date().toISOString(), browser: 'safari' }]);
  const queue = await run({ state, from: path.join(out, 'reports.json'), extra: ['--root', dir, '--http', '--pace', '0.4', ...web.args.flatMap((a) => ['--browser-arg', a])], alert: async () => {}, log: () => {}, workers: 2 });
  assert.deepEqual(queue.jobs.map((j) => [j.host, j.outcome]), [['plain-storage.test', 'proven'], ['???', 'person'], ['no-banner.test', 'person']]);
  assert.match(queue.jobs[2].reason, /Safari/);
  console.log(`flow: ok; report to proven change ${queue.jobs[0].minutesOfWork} min`);
} finally { web.close(); drop(); }

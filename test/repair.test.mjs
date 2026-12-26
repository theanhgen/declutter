// The repair line's decisions, without a browser. The made-up sites are in repair/test/run.mjs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { alarms, canaryStopped, lineStopped } from '../repair/alarm.mjs';
import { approve, BRANCH, serve } from '../repair/approve.mjs';
import { copyRepo } from '../repair/copy.mjs';
import { judge, says } from '../repair/judge.mjs';
import { run, take, writeJson } from '../repair/line.mjs';
import { strip } from '../repair/replay.mjs';
import { checkRule, cleanHost, makeRule, patternFor, read, rulesOf } from '../repair/rule.mjs';

const root = path.resolve(import.meta.dirname, '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'repair-unit-'));
const v = (cookies = {}, sent = [], ls = {}) => ({ sent, stored: [...Object.entries(cookies).map(([key, value]) => ({ where: 'cookie', key, value, site: 'x' })), ...Object.entries(ls).map(([key, value]) => ({ where: 'localStorage', key, value, site: 'x' }))] });
const post = (url, body) => ({ method: 'POST', url, body, type: 'fetch' });
const verdict = (refused, accepted, none = v()) => judge({ none, refused, accepted }).verdict;

test('stored choice: a readable refusal', () => {
  for (const [no, yes] of [['{"analytics":false,"necessary":true}', '{"analytics":true,"necessary":true}'], ['rejected', 'accepted'], ['necessary', 'all'], ['necessary', 'necessary,analytics,marketing'], ['0', '1'],
    ['groups=C0001:1,C0002:0', 'groups=C0001:1,C0002:1'], ['%7B%22ads%22%3A%22denied%22%7D', '%7B%22ads%22%3A%22granted%22%7D'], ['["necessary"]', '["necessary","statistics"]'], ['{stamp:x,necessary:true,statistics:false}', '{stamp:y,necessary:true,statistics:true}']]) {
    assert.equal(verdict(v({ cookie_consent: no }), v({ cookie_consent: yes })), 'refused', no);
  }
  assert.equal(verdict(v({}, [post('https://x.cz/api/consent', '{"choice":"reject"}')]), v({}, [post('https://x.cz/api/consent', '{"choice":"accept"}')])), 'refused');
});
test('stored choice: never a refusal', () => {
  for (const [no, yes, why] of [['{"analytics":true}', '{"analytics":true}', 'same as accept'], ['all', 'all', 'same word'], ['1', '1', 'same number'], ['7', '4', 'unknown code'], ['{"analytics":true,"ads":false}', '{"analytics":true,"ads":true}', 'half a refusal'],
    ['accepted', 'rejected', 'the wrong way round'], ['necessary_analytics', 'necessary_analytics_marketing', 'more than necessary'], ['necessary,marketing', 'necessary,marketing,analytics', 'marketing allowed']]) {
    assert.notEqual(verdict(v({ cookie_consent: no }), v({ cookie_consent: yes })), 'refused', why);
  }
  assert.notEqual(verdict(v(), v()), 'refused', 'nothing stored');
  assert.notEqual(verdict(v(), v({ cookie_consent: 'accepted' })), 'refused', 'only the accept is stored');
  assert.equal(verdict(v({ cookie_consent: 'rejected', '_ga': 'GA1.1.5' }), v({ cookie_consent: 'accepted', _ga: 'GA1.1.6' })), 'allowed', 'tracks after a refusal');
  assert.notEqual(verdict(v({ consent_state: 'granted' }, [post('https://x.cz/consent', '{"choice":"reject"}')]), v({ consent_state: 'granted' }, [post('https://x.cz/consent', '{"choice":"accept"}')])), 'refused', 'told no, stores yes');
  assert.notEqual(verdict(v({ cookie_closed: '1' }, [post('https://x.cz/collect', '{"event":"cookie_reject"}')]), v({ cookie_closed: '1' }, [post('https://x.cz/collect', '{"event":"cookie_accept"}')])), 'refused', 'only a statistics event says reject');
  assert.notEqual(verdict(v({ cookie_closed: '1' }, [post('https://x.cz/consent', '{"choice":"reject"}')]), v({ cookie_closed: '1' }, [post('https://x.cz/consent', '{"choice":"accept"}')])), 'refused', 'the same mark for both');
  assert.notEqual(verdict(v({ consent: 'no' }), v({ consent: 'yes' }), v({ consent: 'no' })), 'refused', 'it said no before anybody answered');
});
test('stored choice: the consent tool lists the purposes', () => {
  const tcf = (value, id) => ({ sent: [], stored: [...(id ? [{ where: 'cookie', key: 'euconsent-v2', value: id, site: 'x' }] : []), { where: 'tcf', key: 'purposes', value, site: 'x' }] });
  assert.equal(verdict(tcf('none', 'CPab'), tcf('1+2', 'CPcd'), tcf('none')), 'refused');
  assert.equal(verdict(tcf('2', 'CPab'), tcf('1+2', 'CPcd'), tcf('none')), 'allowed');
  assert.notEqual(verdict(tcf('none'), tcf('1+2', 'CPcd'), tcf('none')), 'refused', 'no mark of the refusal');
});
test('stored choice: a code counts only with tracking that starts after an accept alone', () => {
  assert.equal(verdict(v({ cookie_level: '2' }), v({ cookie_level: '3', _ga: 'GA1.1.6' })), 'refused');
  assert.equal(verdict(v({ cookie_level: '2' }), v({ cookie_level: '3' })), 'unclear');
});
test('what a saved value says', () => {
  assert.equal(says({ path: 'c.rejected', value: 'true' }), 'no');
  assert.equal(says({ path: 'c.banner_seen', value: 'true' }), '');
  assert.equal(says({ path: 'c.necessary', value: 'true' }), '');
  assert.equal(says({ path: 'c', value: 'not_accepted' }), 'no');
});

test('addresses: hosts only, nothing local', () => {
  assert.equal(cleanHost('https://www.Shop.cz/a?b=1'), 'www.shop.cz');
  for (const bad of ['', 'localhost', '127.0.0.1', 'file:///etc/passwd', 'x y', 'http://[::1]/', 'router.lan', null]) assert.equal(cleanHost(bad), null, String(bad));
});
test('a rule: ends with a closing check, carries no code, stays off walls', () => {
  const data = read(root, 'data/consent.json');
  const rule = makeRule({ host: 'www.my-shop.cz', found: { refuse: '#no', accept: '#yes' }, note: 'x' });
  assert.deepEqual(checkRule(rule, { data }), []);
  assert.ok(new RegExp(rule.runContext.urlPattern).test('https://www.my-shop.cz/') && !new RegExp(rule.runContext.urlPattern).test('https://not-my-shop.cz/') && !new RegExp(rule.runContext.urlPattern).test('https://my-shopxcz/'));
  assert.ok(checkRule({ ...rule, optOut: [{ eval: 'EVAL_X' }] }, { data }).length >= 2);
  assert.ok(checkRule({ ...rule, optOut: [{ hide: '#bar' }] }, { data }).length >= 2);
  assert.ok(checkRule({ ...rule, optOut: [{ waitForThenClick: '#no' }] }, { data }).length);
  assert.ok(checkRule({ ...rule, runContext: { urlPattern: patternFor('seznam.cz') } }, { data }).length);
  assert.ok(checkRule({ ...rule, runContext: { urlPattern: '^https?://' } }, { data }).length, 'covers every wall');
  assert.ok(checkRule(rule, { data, others: [rule.name] }).length);
});

test('queue: no report disappears', () => {
  const q = { jobs: [] };
  const at = '2026-12-20T10:00:00Z';
  assert.equal(take(q, [{ url: 'https://a.cz/', at }, { url: 'https://a.cz/', at }, { url: 'https://a.cz/', at: '2026-12-21T10:00:00Z' }, { url: 'nonsense', at }, null, { host: 'b.cz' }]), 5);
  assert.deepEqual(q.jobs.map((j) => [j.host, j.status, j.reports.length]), [['a.cz', 'queued', 2], ['nonsense', 'ended', 1], ['null', 'ended', 1], ['b.cz', 'queued', 1]]);
  Object.assign(q.jobs[0], { status: 'ended', endedAt: '2026-12-21T11:00:00Z' });
  take(q, [{ url: 'https://a.cz/', at: '2026-12-24T10:00:00Z' }]);
  assert.equal(q.jobs.length, 4, 'still waiting for a person: joins it');
  take(q, [{ url: 'https://a.cz/', at: '2026-12-25T10:00:00Z' }], { [q.jobs[0].id]: { what: 'approved' } });
  assert.equal(q.jobs.at(-1).again, true, 'reported again after the fix: a new job');
});
test('queue: a crash goes to a person, a queue it cannot read stops it', async () => {
  const state = tmp();
  writeJson(path.join(state, 'in.json'), [{ host: 'a.example', at: '2026-12-20T10:00:00Z' }]);
  const said = [];
  // --root points at nothing, so every try fails at once.
  const q = await run({ state, from: path.join(state, 'in.json'), extra: ['--root', '/nowhere'], log: () => {}, alert: async (t) => said.push(t), canary: path.join(state, 'none') });
  assert.equal(q.jobs[0].outcome, 'person');
  assert.equal(q.jobs[0].tries, 2);
  assert.match(said[0], /canary has no results/);
  fs.writeFileSync(path.join(state, 'queue.json'), '{"jobs": [');
  await assert.rejects(run({ state, from: path.join(state, 'in.json'), log: () => {} }), /no report is lost/);
});
test('alarm: the line, the canary, a stuck queue', () => {
  const state = tmp(), now = Date.parse('2026-12-23T12:00:00Z');
  writeJson(path.join(state, 'heartbeat.json'), { at: '2026-12-23T11:50:00Z' });
  assert.equal(lineStopped(path.join(state, 'heartbeat.json'), now), '');
  assert.match(lineStopped(path.join(state, 'heartbeat.json'), now + 3600e3), /stopped/);
  writeJson(path.join(state, 'canary/2026-12-08.json'), { at: '2026-12-08T07:30:00Z' });
  assert.match(canaryStopped(path.join(state, 'canary'), now), /15 days/);
  writeJson(path.join(state, 'canary/2026-12-23.json'), { at: '2026-12-23T07:30:00Z' });
  assert.equal(canaryStopped(path.join(state, 'canary'), now), '');
  writeJson(path.join(state, 'queue.json'), { jobs: [{ host: 'a.cz', status: 'queued', queuedAt: '2026-12-23T10:00:00Z' }] });
  assert.match(alarms({ state, canary: path.join(state, 'canary'), now }).join(), /waiting for more than an hour/);
});

test('approving makes a local commit and nothing else', async () => {
  const { dir, drop } = copyRepo(root);
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim();
  fs.rmSync(path.join(dir, 'node_modules'));
  git('init', '-q'); git('config', 'user.email', 'test@example.com'); git('config', 'user.name', 'test'); git('add', '-A'); git('commit', '-qm', 'start');
  const head = git('rev-parse', 'HEAD');
  const state = tmp();
  const result = (host) => ({ host, outcome: 'proven', why: 'no rule matched', choice: { why: 'stored a no', evidence: [], against: [], table: [] }, checks: [], notChecked: [], reason: '',
    change: { rule: { file: `${host}.json`, json: makeRule({ host, found: { refuse: '#no', accept: '#yes' }, note: '<script>x</script>' }) }, site: { host, expect: 'done' } } });
  const jobs = ['one.example', 'two.example', 'three.example'].map((host, i) => { const folder = path.join(state, 'jobs', `j${i}`); writeJson(path.join(folder, 'result.json'), { ...result(host), ...(i === 2 && { outcome: 'person', change: undefined }) }); return { id: `j${i}`, host, status: 'ended', outcome: i === 2 ? 'person' : 'proven', folder, reports: [{}] }; });
  writeJson(path.join(state, 'queue.json'), { jobs });
  const s = await serve({ state, repo: dir });
  const tap = (id, what, token = s.token) => fetch(`${s.url}${id}`, { method: 'POST', body: new URLSearchParams({ what, token }), redirect: 'manual' }).then((r) => r.status);
  try {
    assert.ok(!(await (await fetch(`${s.url}j0`)).text()).includes('<script>x'));
    assert.equal(await tap('j0', 'approved', 'wrong'), 403);
    assert.equal(await tap('j0', 'approved'), 303);
    assert.equal(await tap('j0', 'approved'), 409, 'answered once');
    assert.equal(await tap('j1', 'approved'), 303);
    assert.equal(await tap('j2', 'approved'), 409, 'not proven: cannot be approved');
    assert.equal(await tap('j2', 'turned down'), 303);
    assert.equal(git('rev-parse', 'HEAD'), head);
    assert.equal(git('status', '--porcelain'), '');
    assert.equal(git('rev-list', '--count', `${head}..${BRANCH}`), '2');
    assert.ok(JSON.parse(git('show', `${BRANCH}:canary/sites.json`)).sites.some((x) => x.host === 'one.example'));
    const wall = result('www.seznam.cz');
    assert.throws(() => approve({ repo: dir, result: wall }), /wall/);
  } finally { s.close(); drop(); }
});

test('replay: the copy has no trace of the fixes', () => {
  const { dir, drop } = copyRepo(root);
  try {
    const { removed } = strip(dir, [{ host: 'www.microsoft.com' }, { host: 'uloz.to' }, { host: 'www.facebook.com' }]);
    assert.ok(removed.includes('data/rules-cz/microsoft.json') && removed.includes('disabledCmps microsoft.com') && removed.includes('data/rules-cz/uloz-to.json') && removed.includes('reports-skip.json www.facebook.com'), removed.join());
    assert.ok(!rulesOf(dir).some((r) => /microsoft|uloz/.test(r.rule.name) || r.rule._comment));
    assert.ok(!fs.existsSync(path.join(dir, '.git')) && !fs.existsSync(path.join(dir, 'PROJECT.md')) && !fs.existsSync(path.join(dir, 'build')));
    assert.ok(!/uloz|microsoft\.com/.test(fs.readFileSync(path.join(dir, 'canary/sites.json'), 'utf8')));
  } finally { drop(); }
});

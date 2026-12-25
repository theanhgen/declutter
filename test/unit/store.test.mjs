import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { verifyExport } from '../../src/store/chain.mjs';
import { Store, describeChanges } from '../../src/store/db.mjs';
import { createServer } from '../../src/server/http.mjs';
import { cleanUrl, isPrivate } from '../../src/server/target.mjs';
import { brandCss, html } from '../../src/server/ui.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-test-'));
const store = new Store(dir);
after(() => { store.close(); fs.rmSync(dir, { recursive: true }); });
const finding = (product) => ({ product, vendor: product, phase: 'after-refusal', firstSeenAt: '2026-01-01T00:00:00.000Z', repeated: true, repeatedAt: '2026-01-01T00:01:00.000Z', timesSeen: 1, summary: `${product}: <b>sent</b>`, evidence: [{ kind: 'request', at: '2026-01-01T00:00:00.000Z', url: 'https://t.example/?a=<script>', reason: 'x' }], cause: { code: 'gtm', text: 'GTM' }, fix: { title: 'Fix', steps: ['a'], snippet: '<script>1</script>', check: ['b'] } });
const result = (verdict, products = [], code = 'x') => ({ version: '0', url: 'https://a.cz/', finalUrl: 'https://a.cz/', verdict, code, reason: 'why', startedAt: '2026-01-01T00:00:00.000Z', finishedAt: new Date().toISOString(), seconds: 1, findings: products.map(finding), beforeChoice: [], otherSeen: [], refusal: { ok: true, at: '2026-01-01T00:00:00.000Z', pressed: ['Reject'], recorded: true, tool: 'T' }, settings: { browser: 'Chromium 1', locale: 'cs-CZ' }, visits: [{ mode: 'refuse', pages: [], trackers: [] }], raw: [{ mode: 'refuse', shots: { first: Buffer.from('jpg') }, requests: [] }] });
const agency = store.addAgency({ name: 'A & <B>' }); store.addUser(agency, 'a@a.cz', 'long-password');
const other = store.addAgency({ name: 'Other' }); store.addUser(other, 'b@b.cz', 'long-password');

test('records form a chain and any later change shows', () => {
  const id = store.addSite(agency, { url: 'https://chain.cz/' });
  store.saveAudit(id, result('ignores', ['Meta'])); store.saveAudit(id, result('ignores', ['Meta'])); store.saveAudit(id, result('honours'));
  store.sealDay(new Date().toISOString().slice(0, 10));
  assert.equal(store.verify(id).ok, true); assert.equal(store.verify(id).seals, 1);
  const x = store.exportProof(id); assert.equal(verifyExport(x).ok, true);
  const copy = () => JSON.parse(JSON.stringify(x));
  let t = copy(); t.records[1].payload = t.records[1].payload.replace('"ignores"', '"honours"'); assert.equal(verifyExport(t).ok, false, 'content');
  t = copy(); t.records.splice(1, 1); assert.equal(verifyExport(t).ok, false, 'removed');
  t = copy(); t.records.pop(); assert.equal(verifyExport(t).ok, false, 'newest removed: the seal still names it');
  t = copy(); t.seals[0].day = '2020-01-01'; assert.equal(verifyExport(t).ok, false, 'seal');
  store.run('UPDATE records SET payload = replace(payload, ?, ?) WHERE site_id = ? AND seq = 2', 'why', 'because', id);
  assert.equal(store.verify(id).problems[0].seq, 2);
});
test('changed or missing evidence files show', () => {
  const id = store.addSite(agency, { url: 'https://files.cz/' }); const a = store.saveAudit(id, result('honours'));
  const f = store.shotPath(a, '0-refuse-first.jpg'); fs.writeFileSync(f, 'other'); assert.match(store.verify(id).problems[0].what, /was changed/);
  fs.rmSync(f); assert.match(store.verify(id).problems[0].what, /is missing/);
  assert.equal(store.shotPath(a, '../../x.jpg'), null);
});
test('changes: new, gone, and silence when the site could not be read', () => {
  const p = (r) => ({ summary: r });
  assert.deepEqual(describeChanges(p(result('ignores', ['Meta'])), result('honours')).map((c) => c.kind), ['verdict', 'fixed']);
  assert.deepEqual(describeChanges(p(result('honours')), result('ignores', ['Meta'])).map((c) => c.kind), ['verdict', 'new']);
  assert.deepEqual(describeChanges(p(result('ignores', ['Meta'])), result('unclear', [], 'blocked')), []);
  assert.ok(!describeChanges(p(result('ignores', ['Meta'])), result('unclear')).some((c) => c.kind === 'fixed'), 'could not tell is not a fix');
});
test('planning: daily at the hour, weekly not sooner than a week', () => {
  const id = store.addSite(agency, { url: 'https://plan.cz/', hour: 6 }); const from = Date.parse('2026-05-01T12:00:00Z');
  const d = new Date(store.plan(id, from)); assert.equal(d.toISOString().slice(0, 13), '2026-05-02T06');
  assert.equal(store.enqueueDue(d.getTime()) >= 1, true); assert.equal(store.enqueue(id), store.enqueue(id), 'no double jobs');
  assert.ok(store.site(agency, id).next_at > d.getTime());
});
test('only public web addresses', () => {
  assert.equal(cleanUrl(' www.example.com '), 'https://www.example.com/');
  for (const u of ['localhost', '127.0.0.1', 'http://[::1]/', 'http://10.0.0.1/', 'file:///etc/passwd', 'example.com:22', 'http://a:b@example.com', 'printer.local', 'http://2130706433/', 'javascript:alert(1)', '']) assert.throws(() => cleanUrl(u), undefined, u);
  for (const ip of ['127.0.0.1', '10.1.1.1', '169.254.169.254', '::1', '::ffff:10.0.0.1', 'fd00::1', '172.20.0.1']) assert.ok(isPrivate(ip), ip);
  assert.ok(!isPrivate('93.184.216.34')); assert.ok(!isPrivate('2606:2800:220:1::1'));
});
test('html is escaped, brand colours keep text readable', () => {
  assert.equal(String(html`<p>${'<img src=x>"\''}</p>`), '<p>&#60;img src=x&#62;&#34;&#39;</p>');
  assert.match(brandCss('#ffee00'), /--on-brand:#10181f/); assert.doesNotMatch(brandCss('#ffee00'), /--brand-text:#ffee00/);
  assert.match(brandCss('red;}x'), /--brand:#1f4b6e/);
});
test('web service: login, separation of agencies, shared report, keys', async () => {
  const server = createServer(store, null); await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const base = `http://127.0.0.1:${server.address().port}`; const f = (p, o = {}) => fetch(base + p, { redirect: 'manual', ...o });
  const form = (o) => ({ method: 'POST', body: new URLSearchParams(o) });
  const login = async (email, password) => (await f('/login', form({ email, password }))).headers.get('set-cookie')?.split(';')[0];
  try {
    assert.equal((await f('/')).headers.get('location'), '/login');
    assert.equal(await login('a@a.cz', 'wrong-password'), undefined);
    const a = await login('a@a.cz', 'long-password'); const b = await login('b@b.cz', 'long-password');
    const id = store.addSite(agency, { url: 'https://web.cz/', client: '<i>x</i>' }); const au = store.saveAudit(id, result('ignores', ['Meta']));
    const pageA = await (await f(`/sites/${id}`, { headers: { cookie: a } })).text();
    assert.match(pageA, /Still tracks after Reject/); assert.doesNotMatch(pageA, /<i>x<\/i>|\?a=<script>|<script>1/);
    for (const p of [`/sites/${id}`, `/sites/${id}/proof.json`, `/shots/${id}/${au}/0-refuse-first.jpg`, `/api/sites/${id}`]) assert.equal((await f(p, { headers: { cookie: b } })).status, 404, p);
    assert.equal((await f(`/sites/${id}/remove`, { ...form({ sure: '1' }), headers: { cookie: b } })).status, 404);
    assert.equal((await f(`/sites/${id}/share`, { method: 'POST', headers: { cookie: a, origin: 'https://evil.example' } })).status, 403);
    await f(`/sites/${id}/share`, { method: 'POST', headers: { cookie: a } });
    const token = store.get('SELECT token FROM shares WHERE site_id = ?', id).token;
    const rep = await f(`/r/${token}`); assert.equal(rep.status, 200); assert.match(await rep.text(), /Does Reject work on web\.cz/);
    assert.equal((await f(`/r/${token}/shots/${au}/0-refuse-first.jpg`)).status, 200);
    const proof = await (await f(`/r/${token}/proof.json`)).json(); assert.equal(verifyExport(proof).ok, true);
    await f(`/sites/${id}/unshare`, { method: 'POST', headers: { cookie: a } }); assert.equal((await f(`/r/${token}`)).status, 404);
    const key = store.addApiKey(agency, 'test'); const auth = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
    assert.equal((await f('/api/sites')).status, 401);
    assert.equal((await f('/api/sites', { method: 'POST', headers: auth, body: JSON.stringify({ url: 'example.org' }) })).status, 400);
    const made = await f('/api/sites', { method: 'POST', headers: auth, body: JSON.stringify({ url: 'example.org', allowed: true, every: 'week' }) }); assert.equal(made.status, 201);
    const { job } = await made.json(); assert.equal((await (await f(`/api/jobs/${job}`, { headers: auth })).json()).status, 'queued');
    assert.equal((await f('/api/sites', { method: 'POST', headers: auth, body: JSON.stringify({ url: 'http://169.254.169.254/', allowed: true }) })).status, 400);
    assert.equal((await f('/api/sites', { method: 'POST', headers: auth, body: '{' })).status, 400);
    const png = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20)]).toString('base64')}`;
    assert.equal((await f('/settings', { ...form({ name: 'New name', colour: '#aa3300', contact: 'c', logo: png }), headers: { cookie: a } })).status, 303);
    assert.equal((await f('/logo', { headers: { cookie: a } })).headers.get('content-type'), 'image/png');
    for (let i = 0; i < 9; i++) await login('a@a.cz', 'wrong-password');
    assert.equal((await f('/login', form({ email: 'a@a.cz', password: 'long-password' }))).status, 429);
  } finally { server.close(); server.closeAllConnections(); }
});

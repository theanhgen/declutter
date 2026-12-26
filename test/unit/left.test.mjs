import test from 'node:test';
import assert from 'node:assert/strict';
import { afterRefusal, judgeVisit } from '../../src/audit/judge.mjs';
import { judgeRequest } from '../../src/classify/requests.mjs';
import { isWall, merge } from '../../src/audit/banner.mjs';

const T = 1.8e12; const year = T / 1000 + 3e7;
const visit = (more) => ({ site: 'shop.cz', answeredAt: T + 5000, answeredPage: 0, requests: [], cookieEvents: [], storageEvents: [], cookies: [], ...more });
const ga = (t, what = 'new') => ({ t, page: 0, what, name: '_ga', domain: '.shop.cz', value: 'GA1.1.1234567890.1799999999', expires: year });

test('an identifier set before the choice that stays is "left in place"; a deleted or third-party one is not', () => {
  const stay = visit({ cookieEvents: [ga(T)], cookies: [{ name: '_ga', domain: '.shop.cz', value: ga(T).value }] });
  const g = afterRefusal(stay, judgeVisit(stay)).get('Google Analytics');
  assert.equal(g.sure.length, 0); assert.deepEqual(g.left.map((x) => x.name), ['_ga']);
  const gone = visit({ cookieEvents: [ga(T)] });
  assert.equal(afterRefusal(gone, judgeVisit(gone)).size, 0);
  const third = { t: T, page: 0, what: 'new', name: 'uid', domain: '.criteo.com', value: 'a1b2c3d4-e5f6-7a8b', expires: year };
  const other = visit({ cookieEvents: [third], cookies: [third] });
  for (const x of afterRefusal(other, judgeVisit(other)).values()) assert.equal(x.left.length + x.sure.length, 0);
});

test('opaque calls to unlisted companies are doubts, ordinary ones are not', () => {
  const j = (url, type, more = {}) => judgeRequest({ url, type, method: 'GET', ...more }, { pageSite: 'shop.cz', ids: [], hasId: () => false }).class;
  assert.equal(j('https://in.smallfirm.dev/e', 'ping', { method: 'POST', post: 'x' }), 'unclear');
  assert.equal(j('https://in.smallfirm.dev/e', 'fetch', { method: 'POST', post: 'eyJhIjoxfQ' }), 'unclear');
  assert.equal(j('https://api.weather.dev/today?city=Brno&apikey=9f8e7d6c5b4a3210', 'fetch'), 'unknown');
  assert.equal(j('https://img.smallfirm.dev/p/9f8e7d6c5b4a3210.jpg?w=300', 'image'), 'unknown');
  assert.equal(j('https://plausible.io/api/event', 'ping'), 'unclear');
  assert.equal(j('https://plausible.io/js/script.js', 'script'), 'loaded');
});

test('two opinions on a refusal: when they differ, the button is not pressed', () => {
  const b = (text, kind, more = {}) => ({ i: 0, text, kind, area: 1, ...more });
  const f = { score: 9, buttons: [b('Accept', 'accept'), b('Decline invitation', 'reject')] };
  assert.deepEqual(merge({ f: structuredClone(f), r: { banner: null }, check: { kinds: ['accept', 'reject'], other: 'elsewhere:invit' } }).buttons.map((x) => x.kind), ['accept', 'maybe']);
  assert.deepEqual(merge({ f: structuredClone(f), r: { banner: null }, check: { kinds: ['accept', 'other'], other: null } }).buttons.map((x) => x.kind), ['accept', 'maybe']);
  assert.deepEqual(merge({ f: structuredClone(f), r: { banner: null }, check: { kinds: ['accept', 'reject'], other: null } }).buttons.map((x) => x.kind), ['accept', 'reject']);
});

test('subscribing is never a refusal, and an example in an article is no banner', () => {
  const b = (text, kind) => ({ i: 0, text, kind, area: 1 });
  for (const no of ['Reject and subscribe', 'Refuser et souscrire', 'Ablehnen und abonnieren', 'Refuse with a Pass', 'Odmítnout a předplatit']) {
    const m = merge({ f: { score: 9, price: false, text: `We use cookies for ads. Or subscribe without ads. Accept ${no}`, buttons: [b('Accept', 'accept'), b(no, 'reject')] }, r: { banner: null }, check: { kinds: ['accept', 'reject'], other: null } });
    assert.equal(m.buttons[1].kind, 'pay', no); assert.equal(isWall(m, 'news.test', null), true, no);
  }
  assert.equal(merge({ f: { score: 9, text: 'x', buttons: [b('Reject all', 'reject')] }, r: { banner: null }, check: { kinds: ['reject'], other: 'page content' } }), null);
});

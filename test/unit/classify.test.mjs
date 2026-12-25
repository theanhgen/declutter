import assert from 'node:assert/strict';
import { test } from 'node:test';
import { googleConsent, judgeRequest, tcfPurposes } from '../../src/classify/requests.mjs';
import { judgeCookie, looksLikeId } from '../../src/classify/cookies.mjs';
import { whoIs } from '../../src/classify/lists.mjs';

const ctx = (cookies = ['_ga'], ids = []) => ({ pageSite: 'shop.cz', hasId: (re) => cookies.some((c) => re.test(c)), ids });
const cls = (url, type = 'image', c = ctx(), post) => judgeRequest({ url, type, post }, c).class;
const G = 'https://region1.google-analytics.com/g/collect?v=2&tid=G-ABC123&cid=1.2';

test('Google consent mode: denied is a limited ping, granted or missing is not', () => {
  assert.equal(cls(`${G}&gcs=G100`), 'ping');
  assert.equal(cls(`${G}&gcs=G100&gcd=13p3p3p3p5`), 'ping');
  assert.equal(cls(`${G}&gcd=13q3q3q3q5`), 'ping');
  assert.equal(cls(`${G}&gcs=G111`), 'must-not');
  assert.equal(cls(`${G}&gcs=G101`), 'must-not');
  assert.equal(cls(`${G}&gcs=G110`), 'must-not', 'ads granted');
  assert.equal(cls(G), 'must-not');
  assert.equal(cls('https://googleads.g.doubleclick.net/pagead/viewthroughconversion/123456789/?gcs=G101'), 'ping', 'only analytics granted: the ads tag is denied');
  assert.equal(cls('https://googleads.g.doubleclick.net/pagead/viewthroughconversion/123456789/?gcs=G111'), 'must-not');
  assert.deepEqual(googleConsent(new URLSearchParams('gcd=13r3m3l3u5')), { ad: true, analytics: false, source: 'gcd=13r3m3l3u5' });
});
test('Analytics that keeps no visitor number is unclear, not a finding', () => { assert.equal(cls(G, 'ping', ctx([])), 'unclear'); assert.equal(cls(`${G}&gcs=G111`, 'ping', ctx([])), 'must-not'); });
test('unlisted services: only with a purpose in the address and a kept identifier', () => {
  const id = '9f8e7d6c5b4a3210';
  assert.equal(cls(`https://analytics.smallco.dev/pixel.gif?u=${id}`, 'image', ctx([], [id])), 'must-not');
  assert.equal(cls('https://analytics.smallco.dev/pixel.gif?u=1', 'image'), 'unclear');
  assert.equal(cls(`https://chat.smallco.dev/events?u=${id}`, 'fetch', ctx([], [id])), 'unknown');
  assert.equal(cls(`https://shop.cz/collect?u=${id}`, 'fetch', ctx([], [id])), 'unclear');
  assert.equal(cls(`https://shop.cz/api/basket?u=${id}`, 'fetch', ctx([], [id])), 'own');
});
test('server-side Google Analytics is recognised on the shop\'s own address', () => {
  assert.equal(cls('https://data.shop.cz/x/y?v=2&tid=G-ABC123&cid=1.2', 'fetch'), 'must-not');
  assert.equal(cls('https://data.shop.cz/x/y?v=2&tid=G-ABC123&cid=1.2&gcs=G100', 'fetch'), 'ping');
  assert.equal(cls('https://shop.cz/api/basket?id=abcdef123456', 'fetch'), 'own');
});
test('loading a script is not sending data', () => {
  for (const u of ['https://connect.facebook.net/en_US/fbevents.js', 'https://www.googletagmanager.com/gtm.js?id=GTM-1', 'https://static.hotjar.com/c/hotjar-1.js', 'https://www.clarity.ms/tag/abc', 'https://bat.bing.com/bat.js']) assert.equal(cls(u, 'script'), 'loaded', u);
});
test('requests that show a refusal are not held against the site', () => {
  assert.equal(cls('https://bat.bing.com/action/0?ti=1&asc=D'), 'ping');
  assert.equal(cls('https://bat.bing.com/action/0?ti=1&asc=G'), 'must-not');
  assert.equal(cls('https://c.seznam.cz/retargeting?id=1&consent=0'), 'ping');
  assert.equal(cls('https://www.facebook.com/tr/?id=1&ev=PageView&dpo=LDU'), 'unclear');
  assert.equal(cls('https://ib.adnxs.com/setuid?gdpr=1&gdpr_consent=CPXxRfAPXxRfAAfKABENB-CgAAAAAAAAAAYgAAAAAAAA'), 'unclear');
  assert.equal(cls('https://sb.scorecardresearch.com/p?c1=2&cs_ucfr=0'), 'ping');
});
test('needed services, consent tools and cookieless counting are never accused', () => {
  for (const [u, t] of [['https://privacyportal-eu.onetrust.com/request/v1/consentreceipts', 'xhr'], ['https://consentcdn.cookiebot.com/x', 'xhr'], ['https://m.stripe.com/6', 'xhr'], ['https://plausible.io/api/event', 'ping'], ['https://o1.ingest.sentry.io/api/1/envelope/', 'fetch'], ['https://fonts.gstatic.com/a.woff2', 'font'], ['https://www.google.com/recaptcha/api2/clr', 'xhr'], ['https://shop.cz/matomo.php?idsite=1&rec=1', 'image'], ['https://cdn.jsdelivr.net/npm/x.js', 'script'], ['https://static.cloudflareinsights.com/beacon.min.js', 'script']]) assert.notEqual(cls(u, t), 'must-not', u);
});
test('an ad host counts only with an identifier kept in the browser', () => {
  assert.equal(cls('https://ib.adnxs.com/abc?x=1', 'fetch'), 'unclear');
  assert.equal(cls('https://ib.adnxs.com/abc?x=9f8e7d6c5b4a3210', 'fetch', ctx([], ['9f8e7d6c5b4a3210'])), 'must-not');
});
test('TCF text: purposes with consent', () => {
  assert.deepEqual(tcfPurposes('CPXxRfAPXxRfAAfKABENB-CgAAAAAAAAAAYgAAAAAAAA'), []);
  assert.equal(tcfPurposes('not a consent record'), null);
});
test('identifiers and flags are told apart', () => {
  for (const v of ['GA1.1.1234567890.1700000000', 'fb.1.1700000000000.123456789012', '4f9d1c0a-1111-4222-8333-abcdefabcdef', '%7B%22id%22%3A%22a1b2c3d4e5f6%22%7D']) assert.ok(looksLikeId(v), v);
  for (const v of ['true', 'denied', 'cs-CZ', '1', '2026-12-25', '1700000000000', 'OPT_OUT', '', 'CheckForPermission']) assert.ok(!looksLikeId(v), v);
});
test('cookies', () => {
  const year = Date.now() / 1000 + 3e7;
  const j = (name, value, domain = 'shop.cz', expires = year) => judgeCookie({ name, value, domain, expires }, 'shop.cz').class;
  assert.equal(j('_ga', 'GA1.1.1234567890.1700000000'), 'must-not');
  assert.equal(j('_fbp', 'fb.0.1700000000000.123456789012'), 'must-not');
  assert.equal(j('IDE', 'AHWqTUn8sd7f6sdf98s7df', '.doubleclick.net'), 'must-not');
  assert.equal(j('test_cookie', 'CheckForPermission', '.doubleclick.net'), 'allowed');
  assert.equal(j('OptanonConsent', 'groups=C0001:1&consentId=4f9d1c0a-1111-4222-8333-abcdefabcdef'), 'allowed');
  assert.equal(j('session_id', '4f9d1c0a11114222'), 'unknown');
  assert.notEqual(j('visitor_id', '4f9d1c0a11114222'), 'must-not');
  assert.notEqual(j('_pk_id.1.abcd', 'a1b2c3d4e5f60718.1700000000.'), 'must-not', 'Matomo may be exempt');
  assert.notEqual(j('VISITOR_INFO1_LIVE', 'abc123def456', '.youtube.com'), 'must-not');
  assert.notEqual(j('__stripe_mid', '4f9d1c0a-1111-4222-8333-abcdefabcdef'), 'must-not');
});
test('one company has one name', () => {
  assert.equal(whoIs('googleads.g.doubleclick.net').vendor, 'Google Ads');
  assert.equal(whoIs('connect.facebook.net').vendor, 'Meta');
  assert.equal(whoIs('cdn.cookielaw.org').category, 'consent');
});

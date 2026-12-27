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
import { count } from '../repair/test/random.mjs';
import { run, take, writeJson } from '../repair/line.mjs';
import { strip } from '../repair/replay.mjs';
import { unseen } from '../repair/page.mjs';
import { checkRule, cleanHost, makeRule, patternFor, read, rulesOf } from '../repair/rule.mjs';

const root = path.resolve(import.meta.dirname, '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'repair-unit-'));
const v = (cookies = {}, sent = [], ls = {}) => ({ sent, stored: [...Object.entries(cookies).map(([key, value]) => ({ where: 'cookie', key, value, site: 'x' })), ...Object.entries(ls).map(([key, value]) => ({ where: 'localStorage', key, value, site: 'x' }))] });
const post = (url, body) => ({ method: 'POST', url, body, type: 'fetch' });
const verdict = (refused, accepted, none = v()) => judge({ none, refused: [refused, refused], accepted: [accepted, accepted] }).verdict; // the same twice
const once = (refused, accepted, none = v()) => judge({ none, refused, accepted });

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
  assert.notEqual(verdict(v({ consent_state: 'granted' }, [post('https://x.cz/consent', '{"choice":"reject"}')]), v({ consent_state: 'granted' }, [post('https://x.cz/consent', '{"choice":"accept"}')])), 'refused', 'told no, stores yes');
  assert.notEqual(verdict(v({ cookie_closed: '1' }, [post('https://x.cz/collect', '{"event":"cookie_reject"}')]), v({ cookie_closed: '1' }, [post('https://x.cz/collect', '{"event":"cookie_accept"}')])), 'refused', 'only a statistics event says reject');
  assert.notEqual(verdict(v({ cookie_closed: '1' }, [post('https://x.cz/consent', '{"choice":"reject"}')]), v({ cookie_closed: '1' }, [post('https://x.cz/consent', '{"choice":"accept"}')])), 'refused', 'the same mark for both');
  assert.notEqual(verdict(v({ consent: 'no' }), v({ consent: 'yes' }), v({ consent: 'no' })), 'refused', 'it said no before anybody answered');
});
test('stored choice: only an optional purpose is a yes', () => {
  for (const [no, yes] of [['settings=0,analytics=0,marketing=0', 'settings=1,analytics=1,marketing=1'], ['1;settings=0;analytics=0', '1;settings=1;analytics=1'], ['["analytics=0","marketing=0"]', '["analytics=1","marketing=1"]'], ['analytics-0_marketing-0', 'analytics-1_marketing-1'],
    ['{"ad_storage":"denied","functionality_storage":"granted","security_storage":"granted"}', '{"ad_storage":"granted","functionality_storage":"granted","security_storage":"granted"}'], ['{"functional":true,"statistics":false}', '{"functional":true,"statistics":true}']]) {
    assert.equal(verdict(v({ cookie_consent: no }), v({ cookie_consent: yes })), 'refused', no);
  }
  // Close to the ones above, and a yes all the same.
  for (const [no, yes] of [['settings=0,analytics=1,marketing=0', 'settings=1,analytics=1,marketing=1'], ['1;settings=0;analytics=1', '1;settings=1;analytics=1'], ['["analytics=1","marketing=0"]', '["analytics=1","marketing=1"]'], ['analytics-1_marketing-0', 'analytics-1_marketing-1'],
    ['{"ad_storage":"denied","functionality_storage":"granted","analytics_storage":"granted"}', '{"ad_storage":"granted","functionality_storage":"granted","analytics_storage":"granted"}'], ['{"functionality_storage":"granted"}', '{"functionality_storage":"granted"}'], ['settings=0,personalization=1', 'settings=1,personalization=1']]) {
    assert.notEqual(verdict(v({ cookie_consent: no }), v({ cookie_consent: yes })), 'refused', no);
  }
});
test('stored choice: refused, and the site still sends data', () => {
  const ga = { _ga: 'GA1.1.5' };
  const j = (refused, accepted) => judge({ none: v(), refused, accepted });
  const told = j(v({ cookie_consent: 'rejected', ...ga }), v({ cookie_consent: 'accepted', ...ga }));
  assert.deepEqual([told.verdict, told.sends], ['refused', ['tracking cookie _ga']]);
  assert.deepEqual(j(v({ cookie_consent: 'rejected' }), v({ cookie_consent: 'accepted', ...ga })).sends, []);
  assert.equal(j(v({ cookie_list: '["necessary"]', ...ga }), v({ cookie_list: '["necessary","marketing"]', ...ga })).verdict, 'refused');
  // No refusal to show: never this, whatever else.
  for (const [no, yes] of [['accepted', 'accepted'], ['4', '7'], ['1', '1'], ['{"analytics":true,"ads":false}', '{"analytics":true,"ads":true}']]) assert.equal(j(v({ cookie_consent: no, ...ga }), v({ cookie_consent: yes, ...ga })).verdict, 'allowed', no);
  assert.equal(j(v({ cookie_seen: 'x', ...ga }), v({ cookie_consent: 'marketing', ...ga })).verdict, 'allowed', 'only the accept can be read');
  assert.equal(j(v(ga, [post('https://x.cz/consent', '{"choice":"reject"}')]), v(ga, [post('https://x.cz/consent', '{"choice":"accept"}')])).verdict, 'allowed', 'told, but nothing stored');
});
test('stored choice: the extension’s own reader has a say', () => {
  const a = { ...v({ cookie_consent: 'accepted' }), known: 'consent string (x)' };
  assert.equal(verdict({ ...v({ cookie_consent: 'rejected' }), known: 'consent string (x)' }, a), 'allowed');
  assert.equal(verdict({ ...v({ cookie_consent: 'rejected' }), known: '' }, a), 'refused');
});
test('could not see the site: never “no banner”', () => {
  const page = { words: 'Shop', captcha: false, text: 5000, links: 60, password: false };
  assert.equal(unseen({ status: 200, sent: [{ url: 'https://x.cz/cdn-cgi/challenge-platform/scripts/jsd/main.js' }] }, page), '', 'the script also runs on normal pages');
  assert.equal(unseen({ status: 200 }, { ...page, words: 'How a captcha works', text: 9000 }), '');
  for (const [seen, facts] of [[{ status: 403 }, page], [{ status: 200, challenged: true }, page], [{ status: 200 }, { ...page, words: 'Pardon our interruption', text: 400 }], [{ status: 200 }, { ...page, text: 40, links: 0 }], [{ status: 200 }, undefined],
    [{ status: 200, sent: [{ url: 'https://geo.captcha-delivery.com/x.js' }] }, { ...page, text: 300, links: 1 }]]) assert.ok(unseen(seen, facts), JSON.stringify([seen, facts]));
});
test('stored choice: the consent tool lists the purposes', () => {
  const tcf = (value, id) => ({ sent: [], stored: [...(id ? [{ where: 'cookie', key: 'euconsent-v2', value: id, site: 'x' }] : []), { where: 'tcf', key: 'purposes', value, site: 'x' }] });
  assert.equal(verdict(tcf('none', 'CPab'), tcf('1+2', 'CPcd'), tcf('none')), 'refused');
  assert.equal(verdict(tcf('1+2', 'CPab'), tcf('1+2', 'CPcd'), tcf('none')), 'allowed');
  assert.notEqual(verdict(tcf('none'), tcf('1+2', 'CPcd'), tcf('none')), 'refused', 'no mark of the refusal');
});
test('stored choice: a code counts only with tracking that starts after an accept alone', () => {
  assert.equal(verdict(v({ cookie_level: '2' }), v({ cookie_level: '3', _ga: 'GA1.1.6' })), 'refused');
  assert.equal(verdict(v({ cookie_level: '2' }), v({ cookie_level: '3' })), 'unclear');
});
test('stored choice by contrast: twice each, or not at all', () => {
  const pair = (no, yes) => [v({ cookieConsent: no }), v({ cookieConsent: yes })];
  for (const [no, yes] of [['1|0|0', '1|1|1'], ['0', '1'], ['[1,0,0]', '[1,1,1]'], ['["essential"]', '["essential","g2","g3"]'], ['0', '3'], ['{"v":1,"necessary":1,"x":0}', '{"v":1,"necessary":1,"x":1}']]) {
    assert.equal(verdict(...pair(no, yes)), 'refused', no);
    const single = once(...pair(no, yes));
    assert.deepEqual([single.verdict, single.repeat], ['unclear', true], no);
  }
  for (const [no, yes, why] of [['1|1|0', '1|1|1', 'more than the necessary one is on'], ['0|1|0', '1|1|1', 'not the first one'], ['["g1"]', '["g1","g2","g3"]', 'a group with an unknown name'], ['0|1|1', '1|1|1', 'two are on'], ['1|0|1', '0|1|1', 'both ways'], ['["g1","g2"]', '["g1","g2","g3"]', 'half'], ['["a"]', '["b","c"]', 'another list'], ['["g1"]', '["essential","g1","g2"]', 'not the necessary one'], ['{"necessary":1,"x":1,"y":0}', '{"necessary":1,"x":1,"y":1}', 'x stays on'], ['2', '3', 'the middle'], ['1', '3', 'no name for a level']]) assert.notEqual(verdict(...pair(no, yes)), 'refused', why);
  // Names that say nothing: several of them, all one way.
  assert.equal(verdict(v({ 'xy-cm-a': '0', 'xy-cm-b': '0', 'xy-cm-c': '0' }), v({ 'xy-cm-a': '1', 'xy-cm-b': '1', 'xy-cm-c': '1' })), 'refused');
  assert.notEqual(verdict(v({ 'xy-cm-a': '0' }), v({ 'xy-cm-a': '1' })), 'refused', 'one alone');
  assert.notEqual(verdict(v({ 'cookie-x-a': '1', 'cookie-x-b': '1', 'cookie-x-c': '0' }), v({ 'cookie-x-a': '1', 'cookie-x-b': '1', 'cookie-x-c': '1' })), 'refused', 'two of three stay on');
  // It moved between two visits with the same answer.
  assert.notEqual(judge({ none: v(), refused: [v({ cookieConsent: '0' }), v({ cookieConsent: '1' })], accepted: [v({ cookieConsent: '1' }), v({ cookieConsent: '1' })] }).verdict, 'refused');
  assert.equal(judge({ none: v(), refused: [v({ c_consent: 'rejected' }), v({ c_consent: 'accepted' })], accepted: [v({ c_consent: 'accepted' }), v({ c_consent: 'accepted' })] }).verdict, 'allowed', 'one yes is enough');
});
test('stored choice: what is the same for yes and no does not outweigh what differs', () => {
  for (const [no, yes] of [['consentid:x1,consent:no,action:yes,necessary:yes,functional:no,analytics:no,performance:no,advertisement:no,others:no', 'consentid:x2,consent:yes,action:yes,necessary:yes,functional:yes,analytics:yes,performance:yes,advertisement:yes,others:yes'], ['{"default":1,"analytics":0,"remarketing":0}', '{"default":1,"analytics":1,"remarketing":1}'],
    ['{"default":{"value":1},"analytics":{"value":0},"remarketing":{"value":0}}', '{"default":{"value":1},"analytics":{"value":1},"remarketing":{"value":1}}'], ['default-1|analytics-0|remarketing-0', 'default-1|analytics-1|remarketing-1'], ['1', '31']]) assert.equal(verdict(v({ cookie_consent: no }), v({ cookie_consent: yes })), 'refused', no);
  assert.equal(verdict(v({ default: '1', analytics: '0', remarketing: '0' }), v({ default: '1', analytics: '1', remarketing: '1' })), 'refused');
  assert.equal(verdict(v({ Analytics_consent: '2', Marketing_consent: '2' }), v({ Analytics_consent: '1', Marketing_consent: '1' })), 'refused');
  assert.equal(once(v({ __consent: '1' }), v({ __consent: '31' })).verdict, 'unclear', 'a mask needs two of each');
  for (const [no, yes, why] of [['{"consent":"yes","x":0}', '{"consent":"yes","x":1}', 'the yes may be the answer'], ['{"consent":"yes","views":0,"tab":0}', '{"consent":"yes","views":1,"tab":1}', 'only view flags differ'], ['{"accepted":"yes","count":"1","step_a":0,"step_b":0}', '{"accepted":"yes","count":"2","step_a":1,"step_b":1}', 'counters'],
    ['{"consent":{"enabled":"yes"},"count":{"enabled":0},"tab_open":{"enabled":0}}', '{"consent":{"enabled":"yes"},"count":{"enabled":1},"tab_open":{"enabled":1}}', 'counters one level down'], ['3', '31', 'two groups stay on'], ['2', '31', 'one, but not the first'], ['1', '3', 'too short to be sure'], ['action:yes,necessary:yes,g1:yes,g2:no,g3:no', 'action:yes,necessary:yes,g1:yes,g2:yes,g3:yes', 'g1 stays on'], ['action:yes,necessary:yes,g2:no,g3:no', 'action:yes,necessary:yes,g2:yes,g3:yes', 'no name that speaks of a purpose beside a yes'], ['action:yes,g1:yes,g2:yes,g3:no', 'action:yes,g1:yes,g2:yes,g3:yes', 'one more group stays on'], ['action:yes,necessary:yes,analytics:yes,ads:no', 'action:yes,necessary:yes,analytics:yes,ads:yes', 'analytics stays on']])
    assert.notEqual(verdict(v({ cookie_consent: no }), v({ cookie_consent: yes })), 'refused', why);
  assert.notEqual(verdict(v({ Analytics_consent: '1', Marketing_consent: '1' }), v({ Analytics_consent: '2', Marketing_consent: '2' })), 'refused', 'the other way round');
});
test('stored choice: a group that stays on is never called refused', () => {
  const o = JSON.stringify, cc = (x) => v({ cookie_consent: o(x) });
  for (const [no, yes, why] of [[{ google_accept: 1, g2: 0, g3: 0 }, { google_accept: 1, g2: 1, g3: 1 }, 'accept in a name'], [{ maps_consent: true, b_consent: false, ads: false }, { maps_consent: true, b_consent: true, ads: true }, 'consent in a name'],
    [{ consent: { partners: true }, x: { ads: 0, b: 0 } }, { consent: { partners: true }, x: { ads: 1, b: 1 } }, 'inside the excused word'], [{ accepted: true, analytics: 0, stats: 1 }, { accepted: true, analytics: 1, stats: 1 }, 'a short name'],
    [{ status: 'yes', dark: 0, compact: 0 }, { status: 'yes', dark: 1, compact: 1 }, 'the page’s own settings'], [{ status: 'yes', consent: 'yes', ads: 0 }, { status: 'yes', consent: 'yes', ads: 1 }, 'two such words'], [{ analytics: 0, non_essential: 1 }, { analytics: 1, non_essential: 1 }, 'not essential'],
    [{ analytics: 0, no_partners: false }, { analytics: 1, no_partners: false }, 'turned round']]) assert.notEqual(verdict(cc(no), cc(yes)), 'refused', why);
  assert.notEqual(verdict(v({ analytics_level: '2', marketing_level: '2' }), v({ analytics_level: '1', marketing_level: '1' })), 'refused', 'levels are no codes');
  assert.notEqual(verdict(v({ maps_consent: '1', ads_consent: '0' }), v({ maps_consent: '1', ads_consent: '1' })), 'refused', 'keys of their own');
  for (const [no, yes] of [['necessary|maps', 'necessary|maps|ads'], ['rejected_ads', 'accepted_all'], [{ ads: false, vendors: ['google'] }, { ads: true, vendors: ['google'] }], [{ status: 'rejected', legitimate_interest: true }, { status: 'accepted', legitimate_interest: true }], [{ ads: 0, maps: 100 }, { ads: 100, maps: 100 }], [{ ads: false, push: true }, { ads: true, push: true }],
    [{ ads: 0, functional2: 1 }, { ads: 1, functional2: 1 }], [{ answered: true, likes: 0, cart: 0 }, { answered: true, likes: 1, cart: 1 }], [{ allowMaps: true, allowAds: false }, { allowMaps: true, allowAds: true }], [{ ads: null, maps: '2026-12-27T07:00:00Z' }, { ads: '2026-12-27T07:00:00Z', maps: '2026-12-27T07:00:00Z' }]]) assert.notEqual(verdict(v({ cookie_consent: typeof no === 'string' ? no : o(no) }), v({ cookie_consent: typeof yes === 'string' ? yes : o(yes) })), 'refused', o(no));
  assert.notEqual(verdict(v({ cc: 'rejected' }, [], { player: '{"consent":true}' }), v({ cc: 'accepted' }, [], { player: '{"consent":true}' })), 'refused', 'a yes to something else');
  assert.notEqual(verdict(v({ chat_consent: '1', chat_id: 'q', ads_consent: '0' }), v({ chat_consent: '1', chat_id: 'q', ads_consent: '1' })), 'refused', 'two keys of the same thing');
  // What consent tools really store after a refusal is still read.
  const ot = (n) => `isGpcEnabled=0&datestamp=Sun+Dec+27+2026&version=202401.1.0&browserGpcFlag=0&isIABGlobal=false&hosts=&consentId=ab-1&interactionCount=1&isAnonUser=1&landingPath=NotLandingPage&groups=C0001:1,C0002:${n},C0003:${n},C0004:${n}&AwaitingReconsent=false`;
  assert.equal(verdict(v({ OptanonConsent: ot(0) }), v({ OptanonConsent: ot(1) })), 'refused');
  const cli = (n) => ({ 'cookielawinfo-checkbox-necessary': 'yes', 'cookielawinfo-checkbox-analytics': n, 'cookielawinfo-checkbox-advertisement': n });
  assert.equal(verdict(v(cli('no')), v(cli('yes'))), 'refused');
  const sent = (x) => v({}, [post('https://x.cz/api/consent', o(x))]);
  assert.notEqual(verdict(sent({ analytics: false, partners: true }), sent({ analytics: true, partners: true })), 'refused', 'sent');
  assert.equal(verdict(sent({ analytics: false, necessary: true }), sent({ analytics: true, necessary: true })), 'refused');
});
test('stored choice: thousands of made-up answers, none wrongly called refused', () => {
  for (const seed of [11, 12]) {
    const r = count(judge, 4000, seed);
    assert.equal(r.wrong.length, 0, JSON.stringify(r.wrong.slice(0, 3)));
    assert.ok(r.proven > r.refusals * 0.4, `${r.proven} of ${r.refusals} real refusals proven`);
  }
});
test('stored choice: one digit for each group', () => {
  const yes = (more = {}) => v({ CONS: '111', _ga: 'GA1.1.6', _gcl_au: '1.1.2', ...more }), no = (value, more = {}) => v({ CONS: value, ...more });
  assert.equal(verdict(no('100'), yes()), 'refused');
  assert.deepEqual([once(no('100'), yes()).verdict, once(no('100'), yes()).repeat], ['unclear', true]);
  assert.equal(verdict(v({ zz: '1000' }), v({ zz: '1111' })), 'refused', 'the only thing the refusal stored');
  for (const [r, a, why] of [[no('110'), yes(), 'a second group stays on'], [no('010'), yes(), 'not the first one'], [no('100'), v({ CONS: '101', _ga: 'x' }), 'an accept leaves one off'], [no('100'), v({ CONS: '1111' }), 'another length'], [no('10'), v({ CONS: '11' }), 'too short'],
    [v({ exp: '100', cookie_consent: 'yes' }), v({ exp: '111', cookie_consent: 'yes' }), 'an experiment beside a yes'], [v({ exp: '100', tab: '3' }), v({ exp: '111', tab: '3' }), 'a counter beside something else'], [no('100', { cookie_consent: 'accepted' }), yes({ cookie_consent: 'accepted' }), 'the consent value says yes'], [no('100', { cookie_consent: '7' }), yes({ cookie_consent: '7' }), 'and one nobody can read']]) assert.notEqual(verdict(r, a), 'refused', why);
  assert.notEqual(verdict(no('100'), yes(), no('100')), 'refused', 'there before the answer');
});
test('stored choice: other services and timers neither block nor prove', () => {
  const others = { _is_str: '1', lidc: 'b=OGST00:s=O:r=O:u=1:x=1' }, ls = { 'espace.timers./lattlast/.visitSeconds': '5' };
  const at = (x, more = others) => v({ cookie_consent: JSON.stringify({ necessary: true, analytics: x, marketing: x }), ...more }, [], ls);
  assert.equal(verdict(at(false), at(true)), 'refused');
  assert.equal(verdict(v({ jpcka: '[1,0,0]' }), v({ jpcka: '[1,1,1]' })), 'refused', 'places, the only thing the refusal left');
  const visit = (x, sid) => v({ jpcka: x, sid }), of = (none, no, yes) => judge({ none, refused: no, accepted: yes, returns: true }).verdict;
  assert.equal(of(v({ sid: 'a1b2c3d4e5' }), [visit('[1,0,0]', 'b2c3d4e5f6'), visit('[1,0,0]', 'c3d4e5f6a7')], [visit('[1,1,1]', 'd4e5f6a7b8'), visit('[1,1,1]', 'e5f6a7b8c9')]), 'refused', 'beside a session number');
  assert.deepEqual((({ verdict: x, repeat }) => [x, repeat])(judge({ none: v({ sid: 'a1b2c3d4e5' }), refused: visit('[1,0,0]', 'b2c3d4e5f6'), accepted: visit('[1,1,1]', 'd4e5f6a7b8'), returns: true })), ['unclear', true], 'the second visits are asked for');
  for (const [no, yes] of [[{ zz: '[1,0,0]', tab: '3' }, { zz: '[1,1,1]', tab: '3' }], [{ zz: '[1,1,0]' }, { zz: '[1,1,1]' }], [{ zz: '[0,1,0]' }, { zz: '[1,1,1]' }]]) assert.notEqual(verdict(v(no), v(yes)), 'refused', JSON.stringify(no));
  assert.notEqual(verdict(v({ t_a: '0', t_b: '0' }), v({ t_a: '1', t_b: '1' })), 'refused', 'numbers that belong to nothing');
  for (const more of [{ maps: 'granted' }, { ga_ok: '1' }, { youtube: 'true' }, { consent_maps: '1' }, { cookie_x: '1' }]) assert.notEqual(verdict(at(false, more), at(true, more)), 'refused', JSON.stringify(more));
  const keys = (x, more) => v({ stats: x, preference: x, ...more });
  assert.notEqual(verdict(keys('N', { recaptcha: 'Y' }), keys('Y', { recaptcha: 'Y' })), 'refused', 'one key for each group');
});
test('stored choice: harmless values beside a plain no, and their twins', () => {
  const o = JSON.stringify, post2 = (url, b, early = false) => ({ ...post(url, o(b)), early });
  // [what stands beside it: cookies, storage, requests; the same after both answers], the harmless one and the twin that keeps something on
  const beside = (more = {}, ls = {}, sent = []) => [false, true].map((x) => v({ cookie_consent: o({ analytics: x, marketing: x }), ...more }, sent, ls));
  const good = { mark: [{ harsvarat: '1', cookie_preference_set: '2', cookiepolicyinfo_new: 'true', _cookies_set_offline: 'true' }], ess: [{ cookie_ess: '1' }], notice: [{ cookie_us: o({ SaleOptOutNotice: 1, SaleOptOut: 1 }) }], map: [{}, { consent_map: o({ ad_storage: 'marketing', analytics_storage: 'statistics' }) }],
    groups: [{}, { google_consent_groups: o({ marketing: ['ad_storage'], statistics: ['analytics_storage'] }) }], offers: [{}, { consentData: o({ availableConsents: ['analytics', 'marketing'] }) }], player: [{}, { 'yt-player-headers-readable': o({ data: 'true' }) }], address: [{}, { visitor_analytics: 'first=www.x.cz/all/marketing=1' }], early: [{}, {}, [post2('https://x.cz/consent/ua', { marketing: true }, true)]], event: [{}, {}, [post2('https://x.cz/consent/event', { purposes: ['analytics'] })]] };
  const bad = { mark: [{ cookie_vendors_set: '1' }], preference: [{ cookie_preference: '1' }], ess: [{ cookie_ess_ads: '1' }], notice: [{ cookie_us: o({ SaleOptOut: 2 }) }], map: [{}, { consent_map: o({ ad_storage: 'granted' }) }], map2: [{}, { consent_map: o({ maps: 'marketing' }) }],
    groups: [{}, { consent_granted: o({ marketing: ['ad_storage'] }) }], offers: [{}, { consentData: o({ availableConsents: ['analytics'], consents: ['analytics'] }) }], offers3: [{}, { consentData: o({ available_services: { x: 'granted' } }) }], offers2: [{}, { consentData: o({ availableServices: [{ id: 'analytics', status: true }] }) }], player: [{}, { 'yt-consent': 'true' }], address: [{}, { visitor_analytics: 'accepted|www.x.cz/all' }], early: [{}, {}, [post2('https://x.cz/consent/ua', { marketing: true })]], event: [{}, {}, [post2('https://x.cz/consent/event', { granted: ['analytics'] })]] };
  for (const [k, x] of Object.entries(good)) assert.equal(verdict(...beside(...x)), 'refused', k);
  for (const [k, x] of Object.entries(bad)) assert.notEqual(verdict(...beside(...x)), 'refused', `twin: ${k}`);
  // Without a plain no beside it none of them says anything.
  for (const [k, x] of Object.entries(good)) assert.notEqual(verdict(v(x[0], x[2], x[1]), v(x[0], x[2], x[1])), 'refused', `alone: ${k}`);
  const told = (n, y) => [v({ cid: 'abc' }, [post2('https://x.cz/consent/accept', n)]), v({ cid: 'abc' }, [post2('https://x.cz/consent/accept', y)])];
  assert.equal(verdict(...told({ analytics: false, ads: false }, { analytics: true, ads: true })), 'refused', 'the address says accept, the body no');
  for (const n of [{ analytics: false, ads: true }, {}]) assert.notEqual(verdict(...told(n, { analytics: true, ads: true })), 'refused', o(n));
  const half = (n) => v({ gcm_groups: JSON.stringify({ marketing: ['ad_storage'], statistics: n }) });
  assert.notEqual(verdict(half([]), half(['analytics_storage'])), 'refused', 'one group of a map that changes stays on');
  const button = (n, y, more = {}) => [n, y].map((x) => v({ cookie_consent: 'true', clickedButton: x, ...more }));
  assert.equal(verdict(...button('decline', 'accept')), 'refused');
  for (const x of [button('save', 'accept'), button('decline', 'accept', { player_consent: 'true' })]) assert.notEqual(verdict(...x), 'refused');
});
test('stored choice: a no that was there before the answer', () => {
  const set = (on, more = {}) => v({}, [], { cookie_settings: JSON.stringify({ a: on, b: on, c: on, ...more }) });
  const j = (none, refused, accepted, returns = true) => judge({ none, refused: [refused, refused], accepted: [accepted, accepted], returns }).verdict;
  assert.equal(j(set(false), set(false, { answered: true }), set(true, { answered: true })), 'refused');
  assert.notEqual(j(set(false), set(false, { answered: true }), set(true, { answered: true }), false), 'refused', 'the banner stays away by itself');
  assert.notEqual(j(set(false), set(false), set(true)), 'refused', 'the refusal left nothing behind');
  assert.notEqual(j(set(false), set(false, { a: true }), set(true)), 'refused', 'the refusal itself switched one on');
  assert.notEqual(j(v({ cookie_x: '0' }), v({ cookie_x: '0', cookie_y: '1' }), v({ cookie_x: '1', cookie_y: '1' })), 'refused', 'one value without a telling name');
});
test('stored choice: names that turn it round, or say nothing', () => {
  for (const [key, no, yes] of [['cookie_banner', '0', '1'], ['show-cookie-layer', '0', '1'], ['cookie_ab', '0', '1'], ['cookie_optout', '0', '1'], ['cookie_block', '0', '1'], ['cookies_id', 'k3f9', 'm2x8']]) assert.notEqual(verdict(v({ [key]: no }), v({ [key]: yes })), 'refused', key);
  assert.equal(verdict(v({ cookie_optout: '1' }), v({ cookie_optout: '0' })), 'refused');
});
test('stored choice: a yes that only an accept stores', () => {
  const j = (refused, accepted, returns) => judge({ none: v(), refused: [refused, refused], accepted: [accepted, accepted], returns }).verdict;
  assert.equal(j(v({ tx_consent: '1' }), v({ tx_consent: '1', tx_cookies_accepted: '1' }), true), 'refused');
  assert.notEqual(j(v({ tx_consent: '1' }), v({ tx_consent: '1', tx_cookies_accepted: '1' }), false), 'refused', 'the banner stays away by itself');
  assert.notEqual(j(v({ tx_consent: 'all' }), v({ tx_consent: 'all', tx_cookies_accepted: '1' }), true), 'refused');
  assert.notEqual(j(v({ tx_consent: '1' }), v({ tx_consent: '1', cookie_accept_date: '5' }), true), 'refused');
});
test('stored choice: texts, names and earlier answers are no yes', () => {
  const no = { site_consent: '{"analytics":false}' }, yes = { site_consent: '{"analytics":true}' };
  for (const more of [{ newsletter_consent: 'accepted' }, { shop_cookies: 'I agree to receive news and accept the terms' }, { chat_form: '{"gdpr":{"label":"I agree to all"}}' }, { cookie_settings: '{"name":"cookiesAccepted"}' }, { cookie_history: '["all","accepted"]' }, { cookie_config: '{"cookiesAccepted":{"a":"x","html":"<b>accept all' }])
    assert.equal(verdict(v({ ...no, ...more }), v({ ...yes, ...more })), 'refused', JSON.stringify(more));
  assert.notEqual(verdict(v({ ...no, cookie_status: 'accepted' }), v({ ...yes, cookie_status: 'accepted' })), 'refused', 'a real yes beside it');
  const sent = [post('https://x.cz/consent', '{"action":"accept"}')];
  assert.equal(verdict(v({ cookie_consent: 'denied' }, sent), v({ cookie_consent: 'granted' }, sent)), 'refused');
  assert.notEqual(verdict(v({ cookie_consent: '1' }, sent), v({ cookie_consent: '1' }, sent)), 'refused');
  const purposes = [post('https://x.cz/consent', '{"analytics":true}')];
  assert.notEqual(verdict(v({ cookie_consent: 'denied' }, purposes), v({ cookie_consent: 'granted' }, purposes)), 'refused', 'purposes that were sent as allowed');
});
test('stored choice: nothing that tells visitors apart is shown', () => {
  const j = judge({ none: v(), refused: v({ cookie_consent: 'rejected|u7f3k9q2|wirgi|jan@example.com' }), accepted: v({ cookie_consent: 'accepted|m1p4z8r6|kpoqe|jan@example.com' }) });
  assert.ok(!/u7f3k9q2|m1p4z8r6|wirgi|kpoqe|jan@/.test(JSON.stringify(j)), JSON.stringify(j));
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
test('stored choice: a question put off is no refusal', () => {
  for (const word of ['later', 'not-now', 'pending']) assert.notEqual(verdict(v({ cookie_consent: JSON.stringify({ status: word, a: 0, b: 0 }) }), v({ cookie_consent: JSON.stringify({ status: 'accepted', a: 1, b: 1 }) })), 'refused', word);
  assert.equal(verdict(v({ cookie_consent: JSON.stringify({ status: 'declined', a: 0, b: 0 }) }), v({ cookie_consent: JSON.stringify({ status: 'accepted', a: 1, b: 1 }) })), 'refused');
});
test('stored choice: one digit per group, but not in the name of an experiment', () => {
  assert.equal(verdict(v({ CONS: '100' }), v({ CONS: '111' })), 'refused');
  for (const key of ['abtest', 'ab_variant', 'experiment_groups', 'bucket']) assert.notEqual(verdict(v({ [key]: '100' }), v({ [key]: '111' })), 'refused', key);
});
test('stored choice: groups listed by name under a key that never says consent are left on', () => {
  const j = JSON.stringify, twice = (ls) => verdict(v({ consent: 'no' }, [], ls), v({ consent: 'yes' }, [], ls));
  for (const c of [{ enabledServices: ['analytics', 'marketing'] }, { services: ['marketing'] }, { services: { hotjar: true } }]) assert.notEqual(twice({ c: j(c) }), 'refused', j(c));
  for (const [key, value] of [['preference_set', 'marketing'], ['enabled_services', 'analytics,marketing'], ['preferences', 'marketing'], ['configured_consents', 'marketing:1,stats:1']]) assert.notEqual(verdict(v({ consent: 'no', [key]: value }), v({ consent: 'yes', [key]: value })), 'refused', key);
  // On offer is not allowed.
  assert.equal(twice({ c: j({ availableConsents: ['marketing', 'statistics'] }) }), 'refused');
  assert.equal(twice({ c: j({ services: { necessary: true } }) }), 'refused');
});

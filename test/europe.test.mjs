// The pure parts of europe/. Run: npm test. (npm run test:europe opens local pages.)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { majority, outcome, rotate } from '../europe/compare.mjs';
import { COUNTRIES } from '../europe/countries.mjs';
import { draftRule, judge } from '../europe/judge.mjs';
import { WORDS } from '../europe/words.js';

const box = (...kinds) => ({ selector: '#b', unique: true, text: 'cookies', buttons: kinds.map((kind) => ({ kind, text: kind, selector: `#${kind}` })) });
const page = (b, title = 't') => [{ framed: false, title, box: b ?? null }];

test('europe: each page gets one result, and a gone banner is not called refused unless it was', () => {
  const j = (o) => judge({ status: 200, ...o }).result;
  assert.equal(j({ probes: page(), state: { consent: 'done' } }), 'refused');
  assert.equal(j({ probes: page(), state: { consent: 'done', cosmetic: true } }), 'hidden');
  assert.equal(j({ probes: page(box('accept', 'refuse')), state: { consent: 'done' } }), 'missed', 'still on screen');
  assert.equal(j({ probes: page(), state: { consent: 'failed' } }), 'missed');
  assert.equal(j({ probes: page(box('accept', 'pay')), state: null }), 'wall');
  assert.equal(j({ probes: page(box('accept')), state: { consent: 'wall' } }), 'wall');
  assert.equal(j({ probes: page(), state: null }), 'none');
  assert.equal(j({ probes: page(null, 'Just a moment...'), status: 403 }), 'blocked');
  assert.equal(j({ error: 'net::ERR' }), 'unreachable');
});

test('europe: drafts only for a miss with both buttons, never for a wall, and checked like our own rules', () => {
  const { rule } = draftRule('www.beispiel.de', { result: 'missed', box: box('accept', 'refuse') });
  assert.equal(rule.name, 'dt-beispiel-de');
  assert.ok(new RegExp(rule.runContext.urlPattern).test('https://shop.beispiel.de/x') && !new RegExp(rule.runContext.urlPattern).test('https://beispiel.de.evil.com/'));
  assert.deepEqual(rule.optOut.at(-1), { waitForVisible: '#b', check: 'none', timeout: 5000 });
  assert.match(draftRule('a.de', { result: 'wall', box: box('accept', 'refuse') }).reason, /wall/);
  for (const kinds of [['accept'], ['refuse'], ['accept', 'settings']]) assert.ok(!draftRule('a.de', { result: 'missed', box: box(...kinds) }).rule);
});

test('europe: comparison outcomes keep hidden, unknown and refused apart; a tie is unsteady', () => {
  const base = { banner: true, textLength: 5000 };
  const o = (run) => outcome(base, { textLength: 5000, ...run });
  assert.equal(o({ banner: true }), 'visible');
  assert.equal(o({ tcf: null }), 'gone');
  assert.equal(o({ tcf: { status: 'cmpuishown', purposes: 0 } }), 'unanswered');
  assert.equal(o({ tcf: { status: 'useractioncomplete', purposes: 0 } }), 'refused');
  assert.equal(o({ tcf: { status: 'useractioncomplete', purposes: 3 } }), 'accepted');
  assert.equal(o({ textLength: 100 }), 'broken');
  assert.equal(majority(['refused', 'gone', 'refused']), 'refused');
  assert.equal(majority(['refused', 'gone']), 'unsteady');
  assert.deepEqual(rotate([1, 2, 3], 1), [2, 3, 1]);
});

test('europe: 27 countries, each with its sites, languages and time zone; words in lowercase', () => {
  assert.equal(Object.keys(COUNTRIES).length, 27);
  for (const [cc, [accept, zone]] of Object.entries(COUNTRIES)) {
    const { sites, source } = JSON.parse(fs.readFileSync(new URL(`../europe/sites/${cc}.json`, import.meta.url), 'utf8'));
    assert.equal(new Set(sites).size, 200, cc);
    assert.match(source, /CC BY 4\.0/);
    assert.ok(accept.includes(`-${cc.toUpperCase()}`), cc);
    assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: zone }));
  }
  for (const list of Object.values(WORDS)) for (const w of list) assert.equal(w, w.toLowerCase());
});

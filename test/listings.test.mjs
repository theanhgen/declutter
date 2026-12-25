// The store listings (store/listings.mjs). Run: npm test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { LANGS } from '../extension/i18n.js';
import { listing, problems, STORES } from '../store/listings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('store listings: every language of every store within its limits, with the words people search for', () => {
  let n = 0;
  for (const [store, { locales }] of Object.entries(STORES)) {
    for (const lang of Object.keys(locales)) {
      assert.deepEqual(problems(store, lang), [], `${store} ${lang}`);
      n++;
    }
    const names = Object.values(locales);
    assert.equal(new Set(names).size, names.length, store);
  }
  assert.ok(n >= 100, `${n} listings`);
  const long = { ...listing('appstore', 'de'), subtitle: 'x'.repeat(31), keywords: 'cookies,ab' };
  assert.equal(problems('appstore', 'de', long).length, 2, 'the check does find a long subtitle and a wasted keyword');
});

test('store listings: say what declutter does not do, and never promise less tracking', () => {
  for (const store of Object.keys(STORES)) {
    const { description, summary = '', promo = '' } = listing(store, 'en');
    assert.match(description, /doesn’t block trackers/);
    assert.match(description, /agree to tracking for you/);
    assert.doesNotMatch(`${summary} ${promo}`, /no tracking|stops? tracking|blocks? track/i, store);
  }
  for (const f of ['screenshots.mjs', 'appstore-screenshots.mjs']) assert.doesNotMatch(fs.readFileSync(path.join(root, 'store', f), 'utf8'), /no tracking|refuses tracking/i, f);
  for (const lang of LANGS) assert.ok(fs.existsSync(path.join(root, `store/i18n/${lang}.json`)), lang);
});

test('packages: build/chrome passes what Chrome, Edge and Opera refuse at upload', async () => {
  const { chromiumProblems } = await import('../scripts/check-packages.mjs');
  for (const store of ['chrome', 'edge', 'opera']) assert.deepEqual(chromiumProblems(path.join(root, 'build/chrome'), store), [], store);
  assert.ok(chromiumProblems(path.join(root, 'build/firefox'), 'edge').length >= 3, 'the check does find a package made for another store');
});

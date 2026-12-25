// The website in 24 languages (scripts/site.mjs). Run: npm test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { LANGS } from '../extension/i18n.js';
import { buildSite, SITE, siteEnglish, siteWords, TEMPLATES } from '../scripts/site.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const json = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'declutter-site-'));
test.after(() => fs.rmSync(out, { recursive: true, force: true }));
buildSite(out);
const page = (lang, p = 'index.html') => fs.readFileSync(path.join(out, lang === 'en' ? '' : lang, p), 'utf8');

test('site words: the same keys and slots in every language, and the English the extension uses too is the same English', () => {
  const EN = siteEnglish(), ext = json('extension/i18n/en.json');
  const slots = (s) => (s.match(/\{\d+\}/g) ?? []).sort();
  const own = Object.keys(EN).filter((k) => !(k in ext));
  for (const k of Object.keys(EN).filter((k) => k in ext)) assert.equal(EN[k], ext[k], k);
  for (const l of LANGS.filter((l) => l !== 'en')) {
    assert.deepEqual(Object.keys(json(`site/i18n/${l}.json`)).sort(), [...own].sort(), l);
    for (const k of Object.keys(EN)) assert.deepEqual(slots(siteWords(l)[k]), slots(EN[k]), `${l} ${k}`);
  }
});

test('site pages: every language has its own words, links that resolve, and names the others', () => {
  for (const l of LANGS) for (const p of TEMPLATES) {
    const html = page(l, p);
    assert.match(html, new RegExp(`<html lang="${l}">`));
    assert.doesNotMatch(html, /data-t|<!-- (head|languages)|\{\d\}|undefined/, `${l} ${p}`);
    const dir = path.join(out, l === 'en' ? '' : l);
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, href] of html.matchAll(/(?:\s(?:href|src)="|url\()([^")]*)/g)) {
      if (href.startsWith('#')) assert.ok(ids.has(href.slice(1)), `${l} ${p}: ${href}`);
      else if (!/^https:\/\//.test(href)) assert.ok(fs.existsSync(path.join(dir, href)), `${l} ${p}: ${href}`);
    }
  }
  for (const l of LANGS) for (const other of LANGS.filter((o) => o !== l)) assert.match(page(l), new RegExp(`<a href="[^"]*" hreflang="${other}"`), `${l} -> ${other}`);
});

test('site search and sharing: canonical, hreflang both ways, picture, structured data, sitemap; titles that fit', () => {
  const alternates = (s) => [...s.matchAll(/hreflang="([\w-]+)" href="(https:[^"]+)"/g)].map((m) => m.slice(1).join(' '));
  const expected = [...LANGS.map((l) => `${l} ${SITE}/${l === 'en' ? '' : `${l}/`}`), `x-default ${SITE}/`];
  const titles = new Set();
  for (const l of LANGS) {
    const html = page(l);
    assert.ok(html.includes(`<link rel="canonical" href="${SITE}/${l === 'en' ? '' : `${l}/`}">`), l);
    assert.deepEqual(alternates(html), expected, l);
    const [, title] = html.match(/<title>([^<]+)</), [, desc] = html.match(/name="description" content="([^"]+)"/);
    titles.add(title);
    assert.match(title, /^declutter ?: .*Shorts/, l);
    assert.ok(title.length <= 80, `${l} title: ${title.length}`);
    assert.ok(desc.length <= 220, `${l} description: ${desc.length}`);
    assert.match(html, new RegExp(`og:image" content="${SITE}/images/share.png"`));
    const app = JSON.parse(html.match(/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(app['@type'], 'SoftwareApplication');
    assert.ok(!('aggregateRating' in app) && !('review' in app), 'no invented ratings');
    assert.match(page(l, 'bye.html'), /noindex/);
  }
  assert.equal(titles.size, LANGS.length);
  const png = fs.readFileSync(path.join(out, 'images/share.png'));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  const map = fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8');
  assert.equal(map.match(/<url>/g).length, LANGS.length + 1);
  for (const line of map.split('\n').filter((x) => x.includes('xhtml:link '))) assert.deepEqual(alternates(line), expected);
  assert.ok(!fs.existsSync(path.join(out, 'i18n')), 'the word files are not published');
});

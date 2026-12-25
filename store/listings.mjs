// The store listings in every language, from the words the website and the extension already have (site/i18n,
// extension/i18n) plus store/i18n (name, subtitle, keywords, promo line, search terms).
//   node store/listings.mjs           -> dist/listings/<store>/<locale>.txt, ready to paste; fails on any limit
// store/asc-setup.mjs sends the App Store ones through the API.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS } from '../extension/i18n.js';
import { SITE, siteWords } from '../scripts/site.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const size = (s) => [...s].length;

// Which of the 24 each store has a listing language for (2026-12), under the store's own code; the limits are [min, max]
// characters. Chrome, Edge and Opera take the name and the short text from the package (_locales).
export const STORES = {
  chrome: {
    locales: Object.fromEntries(LANGS.filter((l) => !['ga', 'mt'].includes(l)).map((l) => [l, l === 'pt' ? 'pt_PT' : l])),
    limits: { name: [1, 75], summary: [1, 132], description: [1, 16000] },
  },
  edge: {
    locales: Object.fromEntries(LANGS.filter((l) => !['ga', 'mt'].includes(l)).map((l) => [l, l === 'pt' ? 'pt_PT' : l])),
    limits: { name: [1, 45], summary: [1, 132], description: [250, 10000] },
    // At most 7 terms of up to 30 characters, 21 words together.
    terms: { count: 7, length: 30, words: 21 },
  },
  opera: {
    locales: Object.fromEntries(LANGS.filter((l) => !['ga', 'mt'].includes(l)).map((l) => [l, l === 'pt' ? 'pt_PT' : l])),
    limits: { name: [1, 45], summary: [1, 132], description: [1, 10000] },
  },
  firefox: {
    locales: { cs: 'cs', de: 'de', el: 'el', en: 'en-US', es: 'es-ES', fi: 'fi', fr: 'fr', hr: 'hr', hu: 'hu', it: 'it', nl: 'nl', pl: 'pl', pt: 'pt-PT', ro: 'ro', sk: 'sk', sl: 'sl', sv: 'sv-SE' },
    limits: { name: [1, 50], summary: [1, 250], description: [1, 15000] },
  },
  appstore: {
    locales: { cs: 'cs', da: 'da', de: 'de-DE', el: 'el', en: 'en-US', es: 'es-ES', fi: 'fi', fr: 'fr-FR', hr: 'hr', hu: 'hu', it: 'it', nl: 'nl-NL', pl: 'pl', pt: 'pt-PT', ro: 'ro', sk: 'sk', sl: 'sl-SI', sv: 'sv' },
    limits: { name: [2, 30], subtitle: [1, 30], keywords: [1, 100], promo: [1, 170], description: [10, 4000] },
  },
};
// One name in every App Store country; the search words are in the subtitle and keywords.
const APP_NAME = 'declutter: shorts & cookies';

// How to turn the extension on, from the apps' own words: the iPhone steps and the Mac sentence.
function turnOn(lang) {
  const file = `safari/Shared/Localizations/${lang === 'pt' ? 'pt-PT' : lang}.lproj/Localizable.strings`;
  const T = Object.fromEntries([...fs.readFileSync(path.join(root, file), 'utf8').matchAll(/^"((?:[^"\\]|\\.)*)" = "((?:[^"\\]|\\.)*)";$/gm)].map((m) => [m[1], m[2].replace(/\\"/g, '"')]));
  return Object.entries(T).filter(([k]) => /^(to turn it on:|[12]\. )/.test(k)).map(([, v]) => v).join('\n');
}

export function listing(store, lang) {
  const w = siteWords(lang), own = json(`store/i18n/${lang}.json`);
  const line = (k) => w[k].replace(/ ?\{\d+\}/g, '');
  const heading = (k) => line(k).replace(/\.$/, '').toLocaleUpperCase(lang);
  const part = (title, ...text) => `${title}\n${text.join('\n')}`;
  const link = `${SITE}/${lang === 'en' ? '' : `${lang}/`}`;
  const description = [
    `${line('description')}\n${line('hero.note')}`,
    part(heading('what.youtube'), line('what.youtubeText')),
    part(heading('what.banners'), line('what.bannersText'), line('choice.mix'), `${line('settings.perSite')} ${['refuse', 'accept', 'ignore'].map((m) => w[`site.${m}`]).join(' / ')}. ${line('choice.perSite')}`),
    part(heading('what.walls'), line('what.wallsText')),
    line('what.coverage'),
    part(line('faq.tracking'), line('faq.trackingText')),
    part(heading('settings.privacy'), line('privacy.statement'), line('privacy.text'), line('privacy.lists')),
    part(line('faq.free'), line('faq.freeText')),
    ...(store === 'appstore' ? [turnOn(lang)] : []),
    link,
  ].join('\n\n');
  if (store === 'appstore') return { name: APP_NAME, subtitle: own.subtitle, keywords: own.keywords, promo: own.promo, description };
  return { name: own.name, summary: store === 'firefox' ? w['meta.description'] : w.description, description, ...(store === 'edge' && { terms: own.searchTerms }) };
}

// What a store would refuse, or what we must not say. Empty = fine.
export function problems(store, lang, l = listing(store, lang)) {
  const { limits, terms } = STORES[store];
  const bad = [];
  for (const [field, [min, max]] of Object.entries(limits)) {
    if (size(l[field]) < min || size(l[field]) > max) bad.push(`${field}: ${size(l[field])} characters, allowed ${min}-${max}`);
  }
  if (terms) {
    if (l.terms.length > terms.count) bad.push(`${l.terms.length} search terms`);
    for (const t of l.terms) if (size(t) > terms.length) bad.push(`search term "${t}": ${size(t)}`);
    const words = l.terms.join(' ').split(/\s+/).length;
    if (words > terms.words) bad.push(`search terms: ${words} words, allowed ${terms.words}`);
  }
  if (!l.name.startsWith('declutter')) bad.push('the name must start with declutter');
  if (store !== 'appstore' && !/shorts/i.test(l.name)) bad.push('no search word in the name');
  if (store === 'opera' && /opera/i.test(l.name)) bad.push('Opera refuses its own name in a title');
  if (/\{\w+|undefined/.test(JSON.stringify(l))) bad.push('unfilled slot');
  if (store === 'appstore') {
    // Apple indexes name + subtitle + keywords once each: a repeated keyword is a wasted one, a space costs a character.
    const seen = `${l.name} ${l.subtitle}`.toLowerCase().split(/[^\p{L}\p{N}]+/u);
    for (const k of l.keywords.split(',')) if (seen.includes(k) || k !== k.trim() || !k) bad.push(`keyword "${k}" is wasted`);
  }
  return bad;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'dist/listings');
  fs.rmSync(out, { recursive: true, force: true });
  let failed = 0, n = 0;
  for (const [store, { locales }] of Object.entries(STORES)) {
    fs.mkdirSync(path.join(out, store), { recursive: true });
    for (const [lang, locale] of Object.entries(locales)) {
      const l = listing(store, lang);
      for (const p of problems(store, lang, l)) { failed++; console.error(`${store} ${locale}: ${p}`); }
      fs.writeFileSync(path.join(out, store, `${locale}.txt`), Object.entries(l).map(([k, v]) => `== ${k} ==\n${[].concat(v).join('\n')}\n`).join('\n'));
      n++;
    }
  }
  console.log(`${n} listings in dist/listings, ${failed} problems`);
  process.exit(failed ? 1 : 0);
}

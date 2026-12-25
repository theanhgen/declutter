// The extension's own pages, the chip and the badge tooltip in the browser's UI language: the 24 official languages of
// the EU, English for everyone else. The words are in i18n/<lang>.json, one file per language (see i18n/README.md).
//
// The build turns each file into _locales/<lang>/messages.json and the browser loads the one it needs, so no script
// carries the words of any language: 24 bundled tables would weigh every popup open and every wake of the background
// (this replaced the one bundled table for two languages, #25). Content scripts carry no words at all; the chip's text
// comes from the background with the message.
//
// The browsers have no Maltese and (Chrome) no Irish UI, so their _locales would never be picked. A person whose first
// preferred language is one of those gets it from i18n/<lang>.json instead, fetched once (i18nReady).
//
// A value is a string with {name} slots and counted words in ICU form: {n, plural, one {click} other {clicks}}. HTML
// pages carry the English inline (test/i18n.test.mjs checks the two agree) and mark translatable elements
// data-i18n="key"; {0}, {1}… in a value stand for that element's child elements, in order, kept as they are (links,
// inputs, switches; they may carry keys of their own).

const api = globalThis.browser ?? globalThis.chrome;

export const LANGS = ['bg', 'cs', 'da', 'de', 'el', 'en', 'es', 'et', 'fi', 'fr', 'ga', 'hr', 'hu', 'it', 'lt', 'lv', 'mt', 'nl', 'pl', 'pt', 'ro', 'sk', 'sl', 'sv'];
// No browser UI to follow; the first preferred language decides.
const NO_UI = ['ga', 'mt'];

// A loaded table (Irish, Maltese, tests); otherwise the browser's own _locales answer.
let table = null;
export const useTable = (strings) => { table = strings; };
// _locales allows letters, digits, _ and @ in a message name. The build uses this too.
export const messageKey = (key) => key.replace(/\W/g, '_');
const lookup = (key) => (table ? table[key] : api?.i18n?.getMessage?.(messageKey(key))) || undefined;

// The language the words are in: every file says its own name.
export const lang = () => lookup('lang') ?? 'en';
// For dates and numbers: the words' language; in English the browser's own (en-GB and en-US differ).
export const dateLocale = () => (lang() === 'en' ? undefined : lang());

// Resolves once t() has the right words; only Irish and Maltese ever wait for anything.
// (PURE: the page scripts bundle lib.js without needing words, and must not carry this.)
export const i18nReady = /* @__PURE__ */ (async () => {
  try {
    const first = globalThis.navigator?.languages?.[0]?.split('-')[0];
    if (!NO_UI.includes(first) || !api?.runtime?.getURL) return;
    useTable(await (await fetch(api.runtime.getURL(`i18n/${first}.json`))).json());
  } catch { /* the browser's UI language, then */ }
})();

const plurals = /* @__PURE__ */ new Map(); // locale -> Intl.PluralRules
const PLURAL = /\{(\w+), plural, ((?:\w+ \{[^{}]*\} ?)+)\}/g;
// The text of a value: counted words chosen by the language's own plural rules, then the slots. Numbers are written
// the language's way (1 234 / 1.234 / 1,234).
export function format(value, vars = {}, locale = 'en') {
  if (!plurals.has(locale)) plurals.set(locale, new Intl.PluralRules(locale));
  return value
    .replace(PLURAL, (_, name, forms) => {
      const words = Object.fromEntries([...forms.matchAll(/(\w+) \{([^{}]*)\}/g)].map((m) => [m[1], m[2]]));
      return words[plurals.get(locale).select(Number(vars[name]))] ?? words.other;
    })
    .replace(/\{(\w+)\}/g, (m, k) => (k in vars ? (typeof vars[k] === 'number' ? vars[k].toLocaleString(locale) : String(vars[k])) : m));
}

// The text for key in the UI language (English where a language has none: the browser falls back to default_locale).
export function t(key, vars = {}) {
  const s = lookup(key);
  return s === undefined ? key : format(s, vars, lang());
}
// The same, or fallback when the key has no words.
export const tOr = (key, fallback) => { const s = t(key); return s === key ? fallback : s; };

// Puts the UI language on a page: every [data-i18n] element gets its text, its child elements kept in the {n} slots.
// English pages are left as written.
export function applyI18n(doc = document) {
  if (lang() === 'en') return;
  doc.documentElement.lang = lang();
  for (const el of doc.querySelectorAll('[data-i18n]')) {
    const kids = [...el.children];
    el.replaceChildren(...t(el.dataset.i18n).split(/\{(\d+)\}/).map((part, i) => (i % 2 ? kids[Number(part)] : part)).filter((p) => p !== '' && p !== undefined));
  }
}

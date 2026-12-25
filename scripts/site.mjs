// Builds build/site/, what GitHub Pages publishes: site/ in English at the root and in the other 23 official languages
// of the EU at /<lang>/, plus sitemap.xml and data.json (the rule list store builds fetch, D6).
//   node build.mjs --data-only && node scripts/site.mjs
//
// site/index.html and site/bye.html are the English pages and the templates. An element marked data-t="key" gets the
// words for key (data-t-content and data-t-alt do that attribute), its child elements kept in the {0}, {1}… slots.
// Words come from site/i18n/<lang>.json, and from extension/i18n/<lang>.json for what the extension says itself.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS } from '../extension/i18n.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const json = (p) => JSON.parse(read(p));
export const SITE = 'https://theanhgen.github.io/declutter';

// Each language's name for itself.
const OWN = { bg: 'български', cs: 'čeština', da: 'dansk', de: 'Deutsch', el: 'ελληνικά', en: 'English', es: 'español', et: 'eesti', fi: 'suomi', fr: 'français', ga: 'Gaeilge', hr: 'hrvatski', hu: 'magyar', it: 'italiano', lt: 'lietuvių', lv: 'latviešu', mt: 'Malti', nl: 'Nederlands', pl: 'polski', pt: 'português', ro: 'română', sk: 'slovenčina', sl: 'slovenščina', sv: 'svenska' };
const OG_LOCALE = { bg: 'bg_BG', cs: 'cs_CZ', da: 'da_DK', de: 'de_DE', el: 'el_GR', en: 'en_US', es: 'es_ES', et: 'et_EE', fi: 'fi_FI', fr: 'fr_FR', ga: 'ga_IE', hr: 'hr_HR', hu: 'hu_HU', it: 'it_IT', lt: 'lt_LT', lv: 'lv_LV', mt: 'mt_MT', nl: 'nl_NL', pl: 'pl_PL', pt: 'pt_PT', ro: 'ro_RO', sk: 'sk_SK', sl: 'sl_SI', sv: 'sv_SE' };

const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => escape(s).replace(/"/g, '&quot;');

const MARKED = /<(\w+)\b([^>]*\sdata-t="([^"]+)"[^>]*)>([\s\S]*?)<\/\1>/g;
const CHILD = /<(?:img|br)\b[^>]*>|<(\w+)\b[^>]*>[\s\S]*?<\/\1>/g;
const MARKED_ATTR = /\sdata-t-(content|alt)="([^"]+)"/g;

// key -> English, as the templates have it.
export function englishOf(html) {
  const words = {};
  for (const [, , , key, inner] of html.matchAll(MARKED)) {
    let i = 0;
    words[key] = unescape(inner.replace(CHILD, () => `{${i++}}`)).replace(/\s+/g, ' ').trim();
  }
  for (const [tag] of html.matchAll(/<[^>]*\sdata-t-(?:content|alt)="[^>]*>/g)) {
    for (const [, name, key] of tag.matchAll(MARKED_ATTR)) words[key] = unescape(tag.match(new RegExp(`\\s${name}="([^"]*)"`))[1]);
  }
  return words;
}
export const TEMPLATES = ['index.html', 'bye.html'];
export const siteEnglish = () => Object.assign({}, ...TEMPLATES.map((p) => englishOf(read(`site/${p}`))));
export const siteWords = (lang) => (lang === 'en' ? siteEnglish()
  : { ...json(`extension/i18n/${lang}.json`), ...json(`site/i18n/${lang}.json`) });

const pageUrl = (lang, page = 'index.html') => `${SITE}/${lang === 'en' ? '' : `${lang}/`}${page === 'index.html' ? '' : page}`;

function head(lang, page, words) {
  if (page === 'bye.html') return '<meta name="robots" content="noindex">';
  const alternates = [...LANGS.map((l) => [l, pageUrl(l)]), ['x-default', pageUrl('en')]];
  const app = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'declutter',
    description: words['meta.description'],
    url: pageUrl(lang),
    image: `${SITE}/images/share.png`,
    applicationCategory: 'BrowserApplication',
    operatingSystem: 'Chrome, Edge, Firefox, Safari, Opera, Brave, Vivaldi',
    inLanguage: LANGS,
    isAccessibleForFree: true,
    license: 'https://github.com/theanhgen/declutter/blob/main/LICENSE',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    sameAs: ['https://github.com/theanhgen/declutter', 'https://chromewebstore.google.com/detail/ipggncgnmnbfbdkpgkollcpdjabfonim',
      'https://addons.mozilla.org/firefox/addon/declutter-shorts-and-cookies/', 'https://apps.apple.com/app/id6816072545'],
  };
  return [
    `<link rel="canonical" href="${pageUrl(lang)}">`,
    ...alternates.map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${u}">`),
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="declutter">',
    `<meta property="og:title" content="${attr(words['meta.title'])}">`,
    `<meta property="og:description" content="${attr(words['meta.description'])}">`,
    `<meta property="og:url" content="${pageUrl(lang)}">`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}">`,
    `<meta property="og:image" content="${SITE}/images/share.png">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    // "<" would let a sentence close the script element.
    `<script type="application/ld+json">${JSON.stringify(app).replace(/</g, '\\u003c')}</script>`,
  ].join('\n  ');
}

// Plain links, no redirect by browser language: a person (or a crawler) who asked for a page gets that page.
const languages = (lang) => `<nav class="languages" aria-label="language">\n      ${LANGS.map((l) => (l === lang ? `<span lang="${l}" aria-current="page">${OWN[l]}</span>`
  : `<a href="${lang === 'en' ? '' : '../'}${l === 'en' ? '' : `${l}/`}" hreflang="${l}" lang="${l}">${OWN[l]}</a>`)).join('\n      ')}\n    </nav>`;

export function render(template, lang, page) {
  const words = siteWords(lang);
  const word = (key) => { if (!words[key]) throw new Error(`${page} ${lang}: no words for ${key}`); return words[key]; };
  let html = template;
  if (lang !== 'en') {
    html = html.replace(MARKED, (_, tag, attrs, key, inner) => {
      const kids = inner.match(CHILD) ?? [];
      return `<${tag}${attrs}>${escape(word(key)).replace(/\{(\d+)\}/g, (__, i) => kids[Number(i)])}</${tag}>`;
    });
    html = html.replace(/<[^>]*\sdata-t-(?:content|alt)="[^>]*>/g, (el) => [...el.matchAll(MARKED_ATTR)]
      .reduce((s, [, name, key]) => s.replace(new RegExp(`(\\s${name}=)"[^"]*"`), (__, a) => `${a}"${attr(word(key))}"`), el));
    html = html.replace('<html lang="en">', `<html lang="${lang}">`)
      // One folder down; the privacy policy is in English only.
      .replace(/(\s(?:href|src)=")(?!https?:|#)/g, '$1../').replace(/url\(fonts\//g, 'url(../fonts/')
      .replace(/href="\.\.\/privacy\.html"/g, '$& hreflang="en"');
  }
  return html.replace(/\sdata-t(-content|-alt)?="[^"]*"/g, '')
    .replace(/ *<!-- scripts\/site\.mjs[^\n]*\n/, '')
    .replace('<!-- head -->', () => head(lang, page, words))
    .replace('<!-- languages -->', () => languages(lang));
}

const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${LANGS.map((l) => `<url><loc>${pageUrl(l)}</loc>${[...LANGS.map((a) => [a, pageUrl(a)]), ['x-default', pageUrl('en')]]
    .map(([a, u]) => `<xhtml:link rel="alternate" hreflang="${a}" href="${u}"/>`).join('')}</url>`).join('\n')}
<url><loc>${SITE}/privacy.html</loc></url>
</urlset>
`;

export function buildSite(out = path.join(root, 'build/site')) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'site'), out, { recursive: true, filter: (p) => !p.startsWith(path.join(root, 'site/i18n')) });
  for (const page of TEMPLATES) {
    const template = read(`site/${page}`);
    for (const lang of LANGS) {
      const file = path.join(out, lang === 'en' ? '' : lang, page);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, render(template, lang, page));
    }
  }
  fs.writeFileSync(path.join(out, 'sitemap.xml'), sitemap());
  const data = path.join(root, 'build/data.json');
  if (fs.existsSync(data)) fs.copyFileSync(data, path.join(out, 'data.json'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildSite();
  console.log(`built build/site (${LANGS.length} languages)`);
}

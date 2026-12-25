// The extension's words in every language: complete, the same slots, plural forms the language has, and short enough
// for the places that cannot grow. Run: npm test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CATEGORIES } from '../extension/features.js';
import { format, i18nReady, LANGS, lang, messageKey, t, useTable } from '../extension/i18n.js';
import { aboutSummary, badgeFor, chipFor, outcomeDetail, reasonText, REASONS, ruleListLine, shortsStatsText, shortsSummary, STATUS, statusWords, updateOutcome } from '../extension/lib.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const T = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(read(`extension/i18n/${l}.json`))]));
const EN = T.en;
const PAGES = ['extension/popup/popup.html', 'extension/options/options.html', 'extension/welcome/welcome.html'];
// Runs fn with one language's words, then puts English back.
const inLang = (l, fn) => { useTable(T[l]); try { return fn(); } finally { useTable(EN); } };
useTable(EN);

// {n, plural, one {click} other {clicks}} -> [name, { one, other }]
const plurals = (s) => [...s.matchAll(/\{(\w+), plural, ((?:\w+ \{[^{}]*\} ?)+)\}/g)]
  .map((m) => [m[1], Object.fromEntries([...m[2].matchAll(/(\w+) \{([^{}]*)\}/g)].map((f) => [f[1], f[2]]))]);
const slots = (s) => [...new Set([...s.replace(/\{(\w+), plural, (?:\w+ \{[^{}]*\} ?)+\}/g, '{$1}').matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

test('i18n: the 24 official languages of the EU, each with every key in the English order, the same slots, nothing empty', () => {
  assert.equal(LANGS.length, 24);
  assert.deepEqual(fs.readdirSync(path.join(root, 'extension/i18n')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort(), [...LANGS].sort());
  for (const l of LANGS) {
    assert.equal(T[l].lang, l);
    assert.deepEqual(Object.keys(T[l]), Object.keys(EN), l);
    for (const [k, v] of Object.entries(T[l])) {
      assert.ok(typeof v === 'string' && v.trim() === v && v, `${l} ${k}: empty or padded`);
      assert.deepEqual(slots(v), slots(EN[k]), `${l} ${k}: slots`);
      assert.ok(!v.includes('$'), `${l} ${k}: $ starts a placeholder in _locales`);
    }
  }
  const names = Object.keys(EN).map((k) => messageKey(k).toLowerCase());
  assert.equal(new Set(names).size, names.length, 'message names are case-insensitive: no two keys may share one');
});

test('i18n: counted words use exactly the plural forms the language has, and every number gets a word', () => {
  for (const l of LANGS) {
    const rules = new Intl.PluralRules(l);
    // French, Italian, Spanish and Portuguese "many" is for whole millions, where "other" reads right enough.
    const needed = rules.resolvedOptions().pluralCategories.filter((c) => c !== 'many' || !['fr', 'it', 'es', 'pt'].includes(l));
    for (const [k, v] of Object.entries(T[l])) {
      for (const [, forms] of plurals(v)) {
        assert.ok(forms.other, `${l} ${k}: no "other"`);
        for (const c of Object.keys(forms)) assert.ok(rules.resolvedOptions().pluralCategories.includes(c), `${l} ${k}: ${l} has no "${c}"`);
        // Whole numbers only are counted here: Czech, Slovak and Lithuanian "many" is for fractions.
        const whole = new Set(Array.from({ length: 200 }, (_, n) => rules.select(n)));
        for (const c of needed.filter((c) => whole.has(c))) assert.ok(forms[c], `${l} ${k}: "${c}" missing`);
      }
      if (plurals(v).length) for (const n of [0, 1, 2, 3, 5, 11, 21, 101, 1234567]) {
        const out = format(v, Object.fromEntries(slots(v).map((s) => [s, n])), l);
        assert.doesNotMatch(out, /undefined|NaN|plural|[{}]/, `${l} ${k} ${n}`);
      }
    }
  }
});

test('i18n: the words are really translated, in the language\'s own letters', () => {
  // The same in English on purpose: names, "ok", words the language borrowed.
  for (const l of LANGS.filter((l) => l !== 'en')) {
    const same = Object.keys(EN).filter((k) => T[l][k] === EN[k] && k !== 'settings.gpc' && /[a-z]{4,} [a-z]{4,}/i.test(EN[k]));
    assert.deepEqual(same, [], `${l}: still English`);
  }
  const letters = { bg: /[а-я]/, cs: /[ěřů]/, da: /[æøå]/, de: /[äöüß]/, el: /[α-ω]/, es: /[áéíóúñ]/, et: /[õäöü]/, fi: /[äö]/, fr: /[éèàç]/, ga: /[áéíóú]/, hr: /[čćđšž]/, hu: /[őű]/, it: /[àèéìòù]/, lt: /[ąčęėįšųūž]/, lv: /[āčēģīķļņšūž]/, mt: /[ċġħż]/, pl: /[ąćęłńśźż]/, pt: /[ãçõ]/, ro: /[ăâîșț]/, sk: /[ľĺŕťô]/, sl: /[čšž]/, sv: /[åäö]/ };
  for (const [l, re] of Object.entries(letters)) assert.match(Object.values(T[l]).join(' '), re, l);
  assert.doesNotMatch(Object.values(T.ro).join(' '), /[şţŞŢ]/, 'Romanian uses a comma below, not a cedilla');
});

test('i18n: never claims less tracking, in English or by a translated promise', () => {
  // research/notebooklm-2026-10-03.md #7: a refused banner is a recorded answer, not a proof of less tracking.
  for (const p of [...PAGES, 'extension/i18n/en.json', 'site/index.html', 'store/i18n/en.json']) {
    assert.doesNotMatch(read(p).replace(/Does refusing stop tracking\?|doesn’t block trackers/g, ''), /(stops?|blocks?|prevents?|ends?|no more) (all )?track(ing|ers)/i, p);
  }
});

test('i18n: store limits of the words the manifest carries', () => {
  for (const l of LANGS) assert.ok([...T[l].description].length <= 132, `${l}: ${[...T[l].description].length} characters`);
});

test('i18n: every data-i18n key on the pages is in the table, and its English is the page\'s own text (#25)', () => {
  let keys = 0;
  for (const p of PAGES) {
    const html = read(p);
    for (const m of html.matchAll(/<(\w+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>/g)) {
      const [open, tag, key] = m;
      keys++;
      assert.ok(key in EN, `${p}: ${key}`);
      const inner = html.slice(m.index + open.length, html.indexOf(`</${tag}>`, m.index + open.length));
      let i = 0;
      const text = inner.replace(/<(img|input|br)\b[^>]*>|<(\w+)\b[^>]*>[\s\S]*?<\/\2>/g, () => `{${i++}}`).replace(/\s+/g, ' ').trim();
      assert.equal(EN[key], text, `${p}: ${key}`);
    }
    assert.match(read(p.replace('.html', '.js')), /i18nReady/, `${p}: waits for the words`);
    assert.match(read(p.replace('.html', '.js')), /applyI18n\(\)/, p);
  }
  assert.ok(keys > 60, `pages are marked: ${keys}`);
  // Every key the scripts ask for exists.
  for (const f of ['extension/lib.js', 'extension/background.js', ...PAGES.map((p) => p.replace('.html', '.js'))]) {
    for (const [, k] of read(f).matchAll(/\bt(?:Or)?\('([\w.]+)'/g)) assert.ok(k in EN, `${f}: ${k}`);
    for (const [, a, b] of read(f).matchAll(/\bt\([^'()]+ \? '([\w.]+)' : '([\w.]+)'/g)) for (const k of [a, b]) assert.ok(k in EN, `${f}: ${k}`);
  }
  for (const target of ['chrome', 'firefox', 'safari']) assert.ok(`popup.allow.${target}` in EN, target);
  // The settings intro is set from the table (its HTML is pinned to the feature line); the two agree.
  const intro = read('extension/options/options.html').match(/<\/h1>\s*<p>([\s\S]*?)<\/p>/)[1].replace(/\s+/g, ' ').trim();
  assert.equal(EN['settings.intro'], intro);
});

test('i18n: en.json says what the constants in lib.js and features.js say', () => {
  for (const [k, s] of Object.entries(STATUS)) {
    for (const f of ['label', 'chip', 'next']) assert.equal(EN[`status.${k}.${f}`], s[f], `status.${k}.${f}`);
  }
  for (const [k, v] of Object.entries(REASONS)) assert.equal(EN[`reason.${k}`], v, k);
  for (const [k, name, desc] of CATEGORIES) {
    assert.equal(EN[`category.${k}.name`], name);
    assert.equal(EN[`category.${k}.desc`], desc);
  }
});

test('i18n: chip, badge tooltip and the popup lines in every language; tones, colours and badge text do not change', () => {
  const states = [{ consent: 'done', cmp: 'c', host: 'a.cz' }, { consent: 'wall', host: 'www.seznam.cz' }, { consent: 'failed', cmp: 'x' },
    { consent: 'choice', adapter: 'onetrust' }, { consent: 'working', since: 0 }, { shortsLeak: 3 }, {}];
  const english = states.map((s) => [chipFor({}, s, {}, 1000), badgeFor(s, 1000)]);
  for (const l of LANGS) inLang(l, () => {
    assert.equal(lang(), l);
    for (const [i, s] of states.entries()) {
      const chip = chipFor({}, s, {}, 1000), badge = badgeFor(s, 1000);
      assert.equal(chip?.tone, english[i][0]?.tone, l);
      assert.equal(badge.color, english[i][1].color, l);
      assert.equal(badge.text, english[i][1].text, l);
      if (l !== 'en' && chip) assert.notEqual(chip.text, english[i][0].text, l);
    }
    for (const [k, s] of Object.entries(statusWords())) assert.equal(s.label, T[l][`status.${k}.label`], `${l} ${k}`);
    assert.equal(reasonText('banner'), T[l]['reason.banner']);
  });
  assert.deepEqual(states.map((s) => [chipFor({}, s, {}, 1000), badgeFor(s, 1000)]), english);
});

test('i18n: Czech in full sentences: counts 1, 2-4, 5+ (#25)', () => inLang('cs', () => {
  assert.deepEqual(chipFor({ consent: 'working' }, { consent: 'done', host: 'a.cz' }), { text: 'cookies odmítnuty', tone: 'ok' });
  assert.deepEqual(chipFor({}, { consent: 'failed' }), { text: 'lišta nezodpovězena', tone: 'bad', sub: T.cs['status.failed.chip'] });
  assert.equal(badgeFor({ consent: 'wall', host: 'www.seznam.cz' }).title, `declutter: ${T.cs['status.wall.label']} — ${T.cs['status.wall.next']}`);
  assert.equal(badgeFor({ consent: 'done', cmp: 'Cookiebot' }).title, 'declutter: cookies odmítnuty (Cookiebot)');
  assert.equal(badgeFor({ shortsLeak: 3 }).title, 'declutter: 3 shorty zachyceny záložní kontrolou a skryty');
  assert.equal(shortsSummary({ shortsHidden: 1 }), '1 short skrytý na této stránce');
  assert.equal(shortsSummary({ shortsHidden: 3, shortsRedirects: 1 }), '3 shorty skryté na této stránce · 1 otevřený v normálním přehrávači');
  assert.equal(shortsStatsText({ shortsHidden: 12, shortsPages: 1 }), '12 shortů skrytých na 1 stránce youtube');
  assert.equal(outcomeDetail({ consent: 'done', cmp: 'c', doneAt: 5, clicks: 2, kept: true }, (x) => `t${x}`), 'c · t5 · 2 kliky (před znovunačtením stránky)');
  assert.equal(updateOutcome(['u'], {}, { u: { ok: true, rules: 5 } }), '5 nových pravidel');
  assert.equal(updateOutcome(['u'], {}, { u: { ok: false, error: 'server error 404' } }), 'nelze načíst (chyba serveru 404)');
  assert.equal(ruleListLine(undefined).text, '(zatím nezkontrolováno)');
  assert.equal(aboutSummary({ since: Date.UTC(2026, 9, 3, 12), refused: 1, shortsHidden: 2, clicks: 5 }).clicks, '5 ušetřených kliků');
  assert.equal(t('popup.noBanner'), 'žádná známá cookie lišta nenalezena');
}));

test('build: _locales per browser; no script carries a language, content scripts least of all', async () => {
  await i18nReady;
  const dirs = (target) => fs.readdirSync(path.join(root, 'build', target, '_locales')).sort();
  const ui = LANGS.map((l) => (l === 'pt' ? 'pt_PT' : l));
  assert.deepEqual(dirs('chrome'), ui.filter((l) => !['ga', 'mt'].includes(l)).sort(), 'Chrome has no Irish or Maltese');
  for (const target of ['firefox', 'safari']) assert.deepEqual(dirs(target), [...ui].sort(), target);
  for (const target of ['chrome', 'firefox', 'safari']) {
    const manifest = JSON.parse(read(`build/${target}/manifest.json`));
    assert.equal(manifest.default_locale, 'en');
    // Every __MSG_x__ in the manifest exists in every language folder.
    for (const d of dirs(target)) {
      const messages = JSON.parse(read(`build/${target}/_locales/${d}/messages.json`));
      for (const [, k] of JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g)) assert.ok(messages[k]?.message, `${target} ${d} ${k}`);
      for (const k of Object.keys(messages)) assert.match(k, /^\w+$/);
    }
    assert.equal(JSON.parse(read(`build/${target}/_locales/de/messages.json`)).popup_noBanner.message, T.de['popup.noBanner']);
    for (const l of ['ga', 'mt']) assert.deepEqual(JSON.parse(read(`build/${target}/i18n/${l}.json`)), { name: JSON.parse(read(`store/i18n/${l}.json`)).name, ...T[l] });
    for (const f of ['background.js', 'consent/content.js', 'shorts/shorts.js', 'popup/popup.js', 'options/options.js']) {
      const js = read(`build/${target}/${f}`);
      for (const l of ['cs', 'de', 'bg']) assert.ok(!js.includes(T[l]['popup.noBanner']) && !js.includes(JSON.stringify(T[l]['popup.noBanner']).slice(1, -1)), `${target} ${f} ${l}`);
    }
    for (const f of ['consent/content.js', 'shorts/shorts.js', 'shorts/dates.js']) assert.doesNotMatch(read(`build/${target}/${f}`), /getMessage|messages\.json|i18nReady/, `${target} ${f}`);
  }
});

test('Safari apps: every sentence in the Swift code has its words in all 24 languages, with the same values', () => {
  const dir = 'safari/Shared/Localizations';
  const table = (l) => Object.fromEntries([...read(`${dir}/${l}.lproj/Localizable.strings`).matchAll(/^"((?:[^"\\]|\\.)*)" = "((?:[^"\\]|\\.)*)";$/gm)].map((m) => [m[1], m[2]]));
  const locales = LANGS.map((l) => (l === 'pt' ? 'pt-PT' : l));
  assert.deepEqual(fs.readdirSync(path.join(root, dir)).map((d) => d.replace('.lproj', '')).sort(), [...locales].sort());
  const en = table('en');
  // Swift looks a literal up with its interpolations as %@.
  const swift = ['safari/App/DeclutterApp.swift', 'safari/iOSApp/DeclutterApp.swift', 'safari/Shared/TipJar.swift'].map(read).join('\n');
  const literals = [...swift.matchAll(/(?:Text|Button|localized:|accessibilityLabel|case \.\w+:|\n)[( ]*"([^"\n]*[a-z][^"\n]* [^"\n]*)"/g)].map((m) => m[1].replace(/\\\((?:[^()]|\([^()]*\))*\)/g, '%@'));
  assert.ok(literals.length >= 20, `${literals.length} sentences found`);
  for (const s of literals) assert.ok(s in en, `not in Localizable.strings: ${s}`);
  const n = (s) => (s.match(/%(\d\$)?@/g) ?? []).length;
  for (const l of locales) {
    const T = table(l);
    assert.deepEqual(Object.keys(T), Object.keys(en), l);
    for (const [k, v] of Object.entries(T)) {
      assert.ok(v.trim(), `${l}: ${k}`);
      assert.equal(n(v), n(k), `${l}: ${k}`);
      if (n(v) > 1 && l !== 'en') assert.match(v, /%1\$@[\s\S]*%2\$@|%2\$@[\s\S]*%1\$@/, `${l}: ${k}`);
    }
  }
  assert.equal(read('safari/project.yml').match(/Shared\/Localizations\]/g).length, 2, 'both apps carry them');
});

// The general refuser's word reading (extension/consent/general-*.js), without a browser. The pages are in
// test/general.mjs and test/general-flow.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { classify } from '../extension/consent/general-decide.js';
import { COOKIE, norm } from '../extension/consent/general-text.js';
import { ELSEWHERE, isWallText } from '../extension/consent/general-words.js';
import { chipFor, badgeFor, outcomeDetail, statusKey, FRESH_OUTCOME } from '../extension/lib.js';
import { useTable } from '../extension/i18n.js';
import { LANGS } from './general/langs.mjs';
import { LOOKALIKES } from './general/lookalikes.mjs';
import { score } from './general/labels.mjs';

useTable(JSON.parse(fs.readFileSync(new URL('../extension/i18n/en.json', import.meta.url), 'utf8')));

test('general refuser: every language it promises is there', () => {
  const eu = 'bg hr cs da nl en et fi fr de el hu ga it lv lt mt pl pt ro sk sl es sv'.split(' ');
  for (const l of [...eu, 'no', 'is', 'uk', 'tr', 'sr', 'bs', 'sq', 'mk']) assert.ok(LANGS[l], l);
});
test('general refuser: buttons mean the same in every language', () => {
  for (const [lang, d] of Object.entries(LANGS)) {
    for (const x of d.A) assert.equal(classify(x), 'accept', `${lang} ${x}`);
    for (const x of [...d.R, ...d.N, ...d.W]) assert.equal(classify(x), 'reject', `${lang} ${x}`);
    for (const x of d.S) assert.equal(classify(x), 'settings', `${lang} ${x}`);
    for (const x of d.V) assert.equal(classify(x), 'save', `${lang} ${x}`);
    assert.equal(classify(d.pay[2]), 'pay', `${lang} ${d.pay[2]}`);
    assert.ok(d.t.every((t) => COOKIE.test(norm(t)) || /partner|parten/i.test(t)), lang);
    assert.ok(isWallText(d.pay[0], norm(d.pay[0])), `${lang} wall`);
    for (const t of d.t) assert.ok(!isWallText(t, norm(t)) && !ELSEWHERE.test(norm(t)), `${lang}: ${norm(t).match(ELSEWHERE)?.[0]}`);
  }
});
test('general refuser: labels that flip the meaning are never a refusal', () => {
  for (const x of ['Accept all, including non-essential', 'Accept all (incl. necessary)', 'Accept or reject', 'Reject and subscribe', 'Refuser et s’abonner', 'Odmítnout a předplatit',
    'Allow optional cookies', 'Accept necessary and marketing cookies', 'Read about necessary cookies policy', 'Do not sell my personal information', 'Why should I reject cookies?', 'I disagree - leave the website', 'x', '']) {
    assert.ok(!['reject', 'no', 'nec'].includes(classify(x)), `${x}: ${classify(x)}`);
  }
});
test('general refuser: switching something on is never a save or a refusal', () => {
  for (const x of ['Slå på', 'Slå til', 'Turn on', 'Turn them on', 'Einschalten', 'Activer', 'Activar', 'Attiva', 'Zapnout', 'Zapnúť', 'Włącz', 'Aanzetten', 'Vklopi', 'Uključi', 'Включи', 'Увімкнути', 'Ενεργοποίηση', 'Bekapcsolás', 'Ota käyttöön', 'No problem', 'Nie ma problemu', 'OK', 'Continue', 'Sem s nimi', 'Alles klar']) {
    assert.ok(!['reject', 'no', 'nec', 'save', 'close'].includes(classify(x)), `${x}: ${classify(x)}`);
  }
});
test('general refuser: of 7,000 real button texts, no accept is read as a refusal', () => {
  const s = score();
  assert.deepEqual(s.acceptAsRefusal, []);
  assert.ok(s.precision > 0.92 && s.recall > 0.8, `${s.precision} ${s.recall}`);
});
test('general refuser: look-alikes in every language carry a word that rules them out', () => {
  for (const [lang, list] of Object.entries(LOOKALIKES)) {
    for (const [what, text] of list) {
      if (/^(delete|chat|terms|share|app|approve|transfer)$/.test(what)) continue; // kept away by other checks
      assert.ok(ELSEWHERE.test(norm(text)), `${lang} ${what}: ${text}`);
    }
  }
});
test('general refuser: it has its own words, and never presses from the page world or from data', () => {
  const state = { ...FRESH_OUTCOME, consent: 'done', cmp: 'general', general: true, pressed: 'Reject all', clicks: 1, host: 'a.cz' };
  assert.equal(statusKey(state), 'general');
  assert.equal(chipFor({}, state).text, 'cookies refused without a rule');
  assert.equal(badgeFor(state).title, 'declutter: cookies refused without a rule');
  assert.equal(outcomeDetail(state), 'pressed “Reject all” · 1 click');
  const bg = fs.readFileSync(new URL('../extension/background.js', import.meta.url), 'utf8');
  assert.match(bg, /siteMode\(host, settings\) === 'refuse'/);
  assert.doesNotMatch(bg, /heuristicMode: /, 'autoconsent\'s own general mode stays off');
});
test('general refuser: sentences, categories, purposes and states are no buttons; "without consent" is a refusal in every language', () => {
  const none = ['Nekategorizirane', 'Nekategorizováno', 'Uncategorised', 'Nicht kategorisierte Cookies', 'Nekatere nastavitve', 'Některé cookies', 'Vypnuto', 'Išjungtos', 'Wyłącznie analityczne',
    'Ihre Zustimmung können Sie jederzeit widerrufen.', 'Ihre Zustimmung können Sie jederzeit widerrufen', 'You can reject all cookies at any time', 'Souhlas můžete kdykoli odvolat', 'ablehnen, ändern oder widerrufen',
    '1. Információk mentése az eszközön', 'Cél 1: beállítások mentése', 'Speichern von oder Zugriff auf Informationen auf einem Endgerät', 'Store and/or access information on a device', 'Save and communicate privacy choices', 'Uložit a sdělit volby ochrany soukromí'];
  for (const x of none) assert.ok(!['reject', 'no', 'nec', 'save', 'accept'].includes(classify(x)), `${x}: ${classify(x)}`);
  const without = ['Folytatás beleegyezés nélkül', 'Folytatás a sütik elfogadása nélkül', 'Continue without consent', 'Weiter ohne Einwilligung', 'Fortfahren ohne zu akzeptieren', 'Continuer sans consentement', 'Continuar sin aceptar', 'Continua senza accettare',
    'Continuar sem consentimento', 'Doorgaan zonder toestemming', 'Fortsæt uden at acceptere', 'Fortsett uten å godta', 'Fortsätt utan att godkänna', 'Jatka ilman suostumusta', 'Jatka hyväksymättä', 'Halda áfram án þess að samþykkja', 'Jätka nõustumata',
    'Turpināt bez piekrišanas', 'Tęsti be sutikimo', 'Kontynuuj bez wyrażenia zgody', 'Pokračovat bez udělení souhlasu', 'Pokračovať bez súhlasu', 'Nadaljuj brez soglasja', 'Nastavi bez prihvaćanja', 'Настави без сагласности', 'Продължи без съгласие',
    'Продовжити без згоди', 'Продолжи без согласност', 'Συνέχεια χωρίς αποδοχή', 'Continuă fără a accepta', 'Rıza olmadan devam et', 'Onaysız devam et', 'Vazhdo pa miratim', 'Lean ar aghaidh gan toiliú', 'Kompli mingħajr kunsens', 'Continuar sense consentiment', 'Continuar sen aceptar', 'Jarraitu baimenik gabe'];
  for (const x of without) assert.ok(['reject', 'no'].includes(classify(x)), `${x}: ${classify(x)}`);
  for (const x of ['Continue without ads by accepting cookies', 'Neka alla kategorier?', 'Accept without changes', 'Weiter ohne Umwege, alles akzeptieren']) assert.ok(!['reject', 'no', 'nec'].includes(classify(x)), `${x}: ${classify(x)}`);
  for (const x of ['Neka', 'Neka alla', 'Neka alla kategorier', 'Avvis', 'Wyłącz wszystkie']) assert.equal(classify(x), 'reject', x);
  for (const x of ['Speichern', 'Beállítások mentése', 'Save my choices', 'Enregistrer mes choix', 'Zapisz ustawienia']) assert.equal(classify(x), 'save', x);
});

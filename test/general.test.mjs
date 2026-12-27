// The general refuser's word reading (extension/consent/general-*.js), without a browser. The pages are in
// test/general.mjs and test/general-flow.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { optionalGranted, stillGranted } from '../extension/consent/outcome.js';
import { LISTS, listLabels } from './general/lists.mjs';
import { classify, freeRefusal, namesOne } from '../extension/consent/general-decide.js';
import { DISAGREE, forms } from './general/disagree.mjs';
import { noticeRules, quietNotices } from '../extension/consent/notices.js';
import { COOKIE, norm } from '../extension/consent/general-text.js';
import { ABOUT_THEM, ELSEWHERE, isWallText, viewsCookies } from '../extension/consent/general-words.js';
import { chipFor, badgeFor, outcomeDetail, statusKey, FRESH_OUTCOME } from '../extension/lib.js';
import { useTable } from '../extension/i18n.js';
import { LANGS } from './general/langs.mjs';
import { MORE, MORE_ABOUT, MORE_AND, NOT_PAY_ACCEPT, REFUSE_MORE } from './general/more.mjs';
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
test('general refuser: "learn more" is never an answer', () => {
  for (const [lang, list] of Object.entries(MORE)) for (const x of [...list, ...list.map((l) => l.toUpperCase()), ...list.map((l) => `${l} »`)]) assert.equal(classify(x), 'other', `${lang} ${x}`);
  for (const x of MORE_ABOUT) assert.equal(classify(x), 'other', x);
  for (const x of REFUSE_MORE) assert.equal(classify(x), 'other', x);
  for (const x of NOT_PAY_ACCEPT) assert.equal(classify(x), 'accept', x);
  for (const x of ['Refuser et continuer', 'Odrzucam wszystko i przechodzę do serwisu', 'Odrzuć i zamknij']) assert.equal(classify(x), 'reject', x);
  for (const [kind, list] of Object.entries(MORE_AND)) for (const x of list) assert.equal(classify(x), kind, x);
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
test('general refuser: a list that names more than the necessary ones is never a refusal, in any language, order or spelling', () => {
  for (const lang of Object.keys(LISTS)) {
    assert.equal(classify(LISTS[lang][5]), 'reject', LISTS[lang][5]);
    for (const { known, text } of listLabels(lang)) {
      for (const x of [text, text.toUpperCase()]) {
        const k = classify(x);
        assert.ok(known ? k === 'accept' || k === 'other' && text !== x : ['accept', 'other'].includes(k), `${lang} ${x}: ${k}`);
      }
    }
  }
  for (const x of ['No thanks, only necessary cookies', 'Allow essential only and close cookies banner', 'Accept necessary and continue', 'Nur notwendige akzeptieren und schließen']) assert.equal(classify(x), 'reject', x);
});
test('general refuser: ordinary words are not taken for another subject', () => {
  for (const x of ['Votre choix est important', 'Estatistikak eta marketina']) assert.ok(!ELSEWHERE.test(norm(x)) && !ABOUT_THEM.test(norm(x)), x);
  for (const x of ["Conferma la tua età", 'Verifica dell’età', 'Import your bookmarks']) assert.ok(ELSEWHERE.test(norm(x)) || ABOUT_THEM.test(norm(x)), x);
});
test('general refuser: refusing one partner is not refusing the banner, in any language', () => {
  for (const [l, x] of Object.entries(LANGS)) for (const r of [...x.R, ...x.W, ...x.N]) {
    const pay = 'Reject and pay 0.50€';
    if (l !== 'et' || !/nõustumata/.test(r)) assert.ok(freeRefusal(r, x.t[1]), `${l} ${r}`);
    for (const v of ['Utiq', 'Zyntrax']) for (const y of [`${r} ${v}`, `${r} (${v})`]) assert.equal(freeRefusal(y, x.t[1], [pay]), false, `${l} ${y}`);
    assert.notEqual(classify(`${r} Utiq`), 'reject', `${l} ${r} Utiq`);
  }
  assert.equal(freeRefusal('Rechazar', 'Usamos cookies.', ['Rechazar y pagar', 'Aceptar']), false);
  assert.equal(freeRefusal('Continuar sin aceptar', 'Usamos cookies.', ['Rechazar y pagar', 'Aceptar']), true);
  for (const y of ['Refuser et sabonner', 'Disagree and create account', 'Refuser les cookies et soutenir (1 €)', 'Rechazar y registrarse']) assert.notEqual(classify(y), 'reject', y);
});
test('upstream rules for notices with nothing to refuse only hide them, or press their cross, and say so', () => {
  const rules = JSON.parse(fs.readFileSync(new URL('../node_modules/@duckduckgo/autoconsent/rules/rules.json', import.meta.url))).autoconsent;
  const compact = JSON.parse(fs.readFileSync(new URL('../node_modules/@duckduckgo/autoconsent/rules/compact-rules.json', import.meta.url)));
  const notices = noticeRules(rules), names = Object.keys(notices);
  assert.ok(names.length > 100 && names.length < 150, String(names.length)); // very different after an update: look at them
  for (const n of ['blogger-cookie-notice', 'worldbank', 'thomsonlocal.com', 'aceodds.com']) assert.equal(notices[n], 'hide', n);
  for (const n of ['blocksy', 'didomi', 'Onetrust', 'cookiecode', 'hu-manity']) assert.ok(!(n in notices), n);
  const before = new Map(compact.r.map((r) => [r[1], JSON.stringify(r)]));
  for (const r of quietNotices(compact, notices).r) {
    if (!(r[1] in notices)) { assert.equal(JSON.stringify(r), before.get(r[1])); continue; }
    assert.equal(r[2], 1, r[1]);
    if (notices[r[1]] !== 'close') assert.ok(r[8].length && r[8].every((s) => typeof (s.hide ?? compact.s[s.h]) === 'string' && Object.keys(s).length === 1), r[1]);
  }
});
test('general refuser: "I do not agree" is never an accept, and its twin without the "not" never a refusal, in 30 languages', () => {
  assert.ok(Object.keys(DISAGREE).length >= 29);
  for (const [lang, [no, yes]] of Object.entries(DISAGREE)) {
    for (const x of no) for (const f of forms(x)) assert.ok(['reject', 'no'].includes(classify(f)), `${lang} ${f}: ${classify(f)}`);
    for (const x of yes) for (const f of forms(x)) assert.ok(!['reject', 'no', 'nec'].includes(classify(f)), `${lang} ${f}: ${classify(f)}`);
  }
  for (const x of ['Accepter ikke-nødvendige', 'Tillat ikke nødvendige informasjonskapsler', 'Godkänn icke nödvändiga kakor', 'Accepteer niet-noodzakelijke cookies', 'Akzeptiere nicht notwendige Cookies']) assert.equal(classify(x), 'accept', x);
  for (const x of ['Weiger niet-noodzakelijke cookies', 'Nicht notwendige Cookies ablehnen', 'Afvis ikke-nødvendige']) assert.equal(classify(x), 'reject', x);
  for (const x of ['No, I agree', 'Ne, souhlasím', 'Accepter ikke-nødvendige cookies', 'I do not agree or accept', 'Discord']) assert.notEqual(classify(x), 'reject', x);
});
test('general refuser: "view the cookies" is a way to the choices, "more about cookies" is not', () => {
  const views = (x) => viewsCookies(norm(x), COOKIE);
  for (const x of ['View cookies', 'See our cookies', 'Show cookies', 'Cookies anzeigen', 'Cookies ansehen', 'Voir les cookies', 'Afficher les cookies', 'Ver cookies', 'Mostrar las cookies', 'Vedi i cookie', 'Mostra cookie', 'Ver os cookies', 'Veure les cookies', 'Vezi cookie-urile', 'Bekijk cookies',
    'Cookies tonen', 'Vis cookies', 'Se cookies', 'Visa kakor', 'Skoða vafrakökur', 'Näytä evästeet', 'Vaata küpsiseid', 'Skatīt sīkdatnes', 'Peržiūrėti slapukus', 'Zobacz pliki cookie', 'Pokaż ciasteczka', 'Zobrazit cookies', 'Zobraziť súbory cookie', 'Prikaži piškotke', 'Pregled piškotkov', 'Prikaži kolačiće',
    'Прикажи колачиће', 'Преглед на бисквитките', 'Преглед на бисквитки', 'Виж бисквитките', 'Переглянути файли cookie', 'Показать файлы cookie', 'Προβολή cookies', 'Δείτε τα cookies', 'Sütik megtekintése', 'Çerezleri göster', 'Shiko cookies', 'Ara l-cookies', 'Féach ar na fianáin']) assert.ok(views(x), x);
  for (const x of ['View cookie policy', 'More information about cookies', 'Read more about cookies', 'Cookies', 'What are cookies', 'View', 'Mehr über Cookies', 'Cookie-Richtlinie anzeigen', 'Voir la politique de cookies', 'En savoir plus sur les cookies', 'Zobacz politykę cookies', 'Повече за бисквитките', 'Политика за бисквитки', 'View cookie recipes', 'See all products', 'Accept cookies', 'Vis alle']) assert.ok(!views(x), x);
  assert.equal(classify('Запази избора'), 'save');
});
test('general refuser: a yes in Google\'s requests counts only when it came well after the refusal, or after a no', () => {
  const said = (hits, at = 5000) => {
    const was = { document: globalThis.document, localStorage: globalThis.localStorage }, list = performance.getEntriesByType;
    Object.assign(globalThis, { document: { cookie: '' }, localStorage: {}, __declutterBefore: { store: new Map(), at: 1000 }, __declutterRefusedAt: at });
    performance.getEntriesByType = () => hits.map(([startTime, gcs]) => ({ startTime, name: `https://www.google-analytics.com/g/collect?v=2&gcs=${gcs}&x=1` }));
    try { return optionalGranted(); } finally { performance.getEntriesByType = list; Object.assign(globalThis, was); delete globalThis.__declutterBefore; delete globalThis.__declutterRefusedAt; }
  };
  assert.equal(said([[800, 'G111'], [6500, 'G111']]), ''); // on its way
  assert.equal(said([[800, 'G111'], [4000, 'G111']]), ''); // before the press, in the settings
  assert.equal(said([[6500, 'G111'], [8000, 'G100']]), ''); // a no came last
  assert.equal(said([[8000, 'G100'], [6500, 'G111']]), '');
  assert.equal(said([[800, 'G111'], [8000, 'G111']]), 'consent mode');
  assert.equal(said([[800, 'G100'], [6500, 'G111']]), 'consent mode'); // the press was a yes
  assert.equal(said([[7600, 'G110']]), 'consent mode');
  assert.equal(said([[7600, 'G101']]), '');
});
test('general refuser: what the page after a refusal tells Google', () => {
  const said = (...x) => stillGranted(x.map((g) => `https://www.google-analytics.com/g/collect?v=2&tid=G-1&gcs=${g}&x=1`));
  assert.ok(said('G111') && said('G110', 'G111'));
  for (const x of [[], ['G100'], ['G111', 'G100'], ['G100', 'G111', 'G100'], ['G101'], ['G1--']]) assert.equal(said(...x), '', x.join());
  // One tag that takes its no back and stays with yes; another tag's yes beside a no is none.
  assert.ok(said('G100', 'G100', 'G111', 'G111'));
  const two = (...x) => stillGranted(x.map(([t, g]) => `https://www.google-analytics.com/g/collect?v=2&tid=G-${t}&gcs=${g}`));
  assert.equal(two([1, 'G100'], [2, 'G111']), '');
  assert.ok(two([1, 'G100'], [2, 'G111'], [1, 'G111']));
  assert.equal(stillGranted(['https://x.test/a.js', 'https://x.test/b?gcs=1']), '');
});
test('general refuser: what counts as a stored yes', () => {
  const read = (cookie, before) => {
    const was = { document: globalThis.document, localStorage: globalThis.localStorage };
    Object.assign(globalThis, { document: { cookie: before ?? '' }, localStorage: {} });
    delete globalThis.__declutterBefore;
    if (before !== undefined) optionalGranted(true);
    globalThis.document = { cookie };
    try { return optionalGranted(); } finally { Object.assign(globalThis, was); delete globalThis.__declutterBefore; }
  };
  // version 2, made in 2024, purposes as given
  const tcf = (...on) => {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', made = (17e9).toString(2).padStart(36, '0');
    const bits = '000010' + made + made + '0'.repeat(74) + Array.from({ length: 24 }, (_, i) => (on.includes(i + 1) ? 1 : 0)).join('') + '0'.repeat(64);
    return bits.match(/.{6}/g).map((b) => A[parseInt(b, 2)]).join('');
  };
  const yes = [`euconsent-v2=${tcf(1, 2, 3, 4)}`, `OptanonConsent=${encodeURIComponent('isGpcEnabled=0&groups=C0001:1,C0002:1,C0003:1,C0004:1&x=1')}`, `CookieConsent=${encodeURIComponent('{stamp:-1,necessary:true,preferences:false,statistics:true,marketing:true,ver:1}')}`];
  const no = [`euconsent-v2=${tcf()}`, `euconsent-v2=${tcf(1)}`, `OptanonConsent=${encodeURIComponent('groups=C0001:1,C0002:0,C0003:0,C0004:0')}`, `OptanonConsent=${encodeURIComponent('groups=1:1,2:0,3:0,4:0')}`, `CookieConsent=${encodeURIComponent('{necessary:true,preferences:false,statistics:false,marketing:false}')}`, 'a=b', 'cookieconsent_x=marketing:true'];
  // Packed data (gzip in base64) that happens to hold something shaped like a consent string.
  no.push(`cookie_consent_data=H4sIAAAA/${tcf(1, 2, 3, 4)}+Zm9v/w==`, `cookie_consent_data=H4sIAAAA+${tcf(1, 2, 3, 4)}/AA`);
  // GPP strings hold sections of other formats (graspop.be).
  no.push(`au/consent_gpp=DBABMA~${tcf(1, 2, 3, 4)}`, `au/consent_gpp=${encodeURIComponent(JSON.stringify({ gpp: `DBACNYA~${tcf(1, 2, 3, 4)}~1YNN` }))}`, `cmp=DBABMA~${tcf(1, 2, 3, 4)}`);
  for (const c of yes) assert.ok(read(c), c);
  for (const c of no) assert.equal(read(c), '', c);
  // Everybody else's own form: only when written since the press.
  for (const c of ['cookieyes-consent=action:yes,necessary:yes,analytics:yes,advertisement:yes', 'cc_cookie={"categories":["necessary","analytics"]}', 'cmplz_marketing=allow', 'CookieScriptConsent={"action":"acceptall"}']) assert.ok(read(c, ''), c);
  for (const c of ['cookieyes-consent=action:yes,necessary:yes,analytics:no,advertisement:no', 'cc_cookie={"categories":["necessary"]}', 'cmplz_marketing=deny', 'CookieScriptConsent={"action":"reject","categories":"[]"}', 'cart={"ads":1}']) assert.equal(read(c, ''), '', c);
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

const GO_ON = {bg:'Продължете да разглеждате без да приемате',hr:'Nastavite pregledavati bez prihvaćanja >',cs:'Pokračovat v prohlížení bez přijetí',da:'Fortsæt med at browse uden at acceptere',nl:'Verder surfen zonder te accepteren',en:'Continue browsing without accepting >',et:'Jätka sirvimist ilma nõustumata',fi:'Jatka selaamista hyväksymättä',fr:'Continuer à naviguer sans accepter',de:'Ohne Zustimmung weitersurfen',de2:'Weiter surfen ohne zu akzeptieren',el:'Συνεχίστε την περιήγηση χωρίς αποδοχή',hu:'Böngészés folytatása elfogadás nélkül',ga:'Lean ar aghaidh ag brabhsáil gan glacadh',it:'Continua a navigare senza accettare',lv:'Turpināt pārlūkošanu bez piekrišanas',lt:'Tęsti naršymą nesutinkant',lt2:'Tęsti naršymą be sutikimo',mt:'Kompli bbrawżja mingħajr ma taċċetta',pl:'Kontynuuj przeglądanie bez akceptacji',pt:'Continuar a navegar sem aceitar',ro:'Continuați navigarea fără a accepta',sk:'Pokračovať v prehliadaní bez prijatia',sl:'Nadaljujte z brskanjem brez sprejetja',es:'Seguir navegando sin aceptar',sv:'Fortsätt surfa utan att acceptera',ca:'Continua navegant sense acceptar',no:'Fortsett å surfe uten å godta'};
test('general refuser: "go on browsing without accepting" is a refusal in every language, browsing alone is none', () => {
  for (const [l, t] of Object.entries(GO_ON)) for (const x of [t, `${t} >`, t.toUpperCase()]) {
    assert.equal(classify(x), 'reject', `${l}: ${x}`);
    assert.equal(namesOne(x), false, `${l}: ${x} names nobody`);
  }
  for (const x of ['Nastavite pregledavati', 'Continue browsing', 'Weitersurfen', 'Seguir navegando', 'Continuer à naviguer', 'Продължете да разглеждате', 'Nastavite pregledavati i prihvatite', 'Continue browsing and accept', 'Pregled postavki', 'Přehled nastavení']) assert.notEqual(classify(x), 'reject', x);
});

test('general refuser: "select all" is an accept and "buy and refuse" costs money, in every language', () => {
  for (const l of ['Izberi vse in zapri', 'Izberi vse', 'Označi vse', 'Odaberi sve', 'Označi sve', 'Select all', 'Check all', 'Alle auswählen und schließen', 'Alle markieren', 'Alles selecteren', 'Kies alles', 'Tout sélectionner', 'Tout cocher', 'Seleccionar todo', 'Marcar todas',
    'Seleziona tutto', 'Selecionar tudo', 'Vybrat vše', 'Označit vše', 'Vybrať všetko', 'Zaznacz wszystko', 'Wybierz wszystkie', 'Összes kijelölése', 'Selectează tot', 'Избери всички', 'Επιλογή όλων', 'Vælg alle', 'Välj alla', 'Valitse kaikki', 'Vali kõik', 'Izvēlēties visus', 'Pasirinkti visus', 'Agħżel kollox', 'Roghnaigh gach rud'])
    assert.equal(classify(l), 'accept', l);
  for (const l of ['Køb adgang og afvis', 'Buy access and reject', 'Kaufen und ablehnen', 'Koupit přístup a odmítnout', 'Kúpiť prístup a odmietnuť', 'Köp tillgång och neka', 'Kup dostęp i odrzuć', 'Acheter et refuser', 'Compra y rechaza', 'Acquista e rifiuta', 'Comprar e rejeitar', 'Koop toegang en weiger', 'Osta ja kieltäydy',
    'Vásárlás és elutasítás', 'Αγορά και απόρριψη', 'Купи и откажи', 'Kupi in zavrni', 'Kupi i odbij', 'Osta ja keeldu', 'Pirkti ir atmesti', 'Pirkt un noraidīt', 'Cumpără și refuză', 'Ixtri u irrifjuta', 'Ceannaigh agus diúltaigh'])
    assert.equal(classify(l), 'pay', l);
  // Still the way to the settings, and still a refusal.
  for (const l of ['Show all settings', 'Alle Einstellungen', 'Izberi piškotke', 'Vælg cookies', 'Vybrat cookies', 'Let me choose']) assert.equal(classify(l), 'settings', l);
  for (const l of ['Reject all', 'Afvis alle', 'Zavrni vse', 'Odmítnout vše', 'Alle ablehnen', 'Keeldu kõigist']) assert.equal(classify(l), 'reject', l);
});
test('general refuser: "accept, or buy access for 29 kr. a month" is a wall', () => {
  for (const t of ['Accepter cookies, eller køb adgang uden annoncer for 29 kr. om måneden.', 'Aċċetta l-cookies jew ixtri aċċess mingħajr riklami għal €3.99 fix-xahar.', 'Godkänn kakor eller köp tillgång utan annonser för 39 kr i månaden.']) assert.ok(isWallText(t, norm(t)), t);
  for (const t of ['Vi bruger cookies til annoncer. Køb nu og spar 50 kr. på din første ordre.', 'We use cookies for ads. Buy now and save €5.']) assert.ok(!isWallText(t, norm(t)), t);
});

// docs/live/16-exam.md and docs/live/dom/exam16.
test('general refuser: the labels the large exam got wrong', () => {
  const want = {
    reject: ['Mit erforderlichen Einstellungen fortfahren', 'Jatka välttämättömillä', 'AFSLÅ ALLE', 'Continue with necessary cookies only'],
    settings: ['Cookies beheren', 'Haldan seadeid', 'Manage consent', 'Manage Cookie Consent', 'Spravovať súhlas', 'Mostra finalità', 'Show purposes'],
    save: ['Позволи избора', 'Save & exit', 'Speichern & verlassen', 'Enregistrer et quitter'],
    accept: ['Allow all and manage later', 'Save all & exit', 'Continue with all cookies', 'Mit allen Einstellungen fortfahren'],
  };
  for (const [kind, all] of Object.entries(want)) for (const l of all) if (kind !== 'accept') assert.equal(classify(l), kind, l); else assert.ok(!['reject', 'nec', 'no'].includes(classify(l)), l);
  for (const l of ['Datenübertragung außerhalb der EU', 'Personalisierte Werbung und Inhalte, Messung von Werbeleistung', 'sem', 'Exit']) assert.equal(classify(l), 'other', l);
});

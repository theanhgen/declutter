import assert from 'node:assert/strict';
import { test } from 'node:test';
import { costsAccount } from '../extension/consent/general-words.js';
import { asksAccount, isAccountButton, leadsToPay } from '../extension/consent/pay-words.js';

const others = ['Accept all', 'Settings'];
test('a button that means paying is the paid side', () => {
  for (const label of ['Rechazar y pagar', "Refuser et s'abonner", 'RIFIUTA E ABBONATI', 'Ablehnen und Abo kaufen', 'Weigeren en betalen', 'Odmítnout a předplatit', 'Reject and subscribe'])
    assert.equal(leadsToPay({ label, others, text: '' }), true, label);
});
test('ordinary refusals are not', () => {
  for (const label of ['Reject all', 'Continue without accepting', 'Continuer sans accepter', 'Ohne Abo weiterlesen', 'Continue without subscribing', 'Nur notwendige Cookies', 'Tout refuser', 'Settings', 'Rechazar', '×', ''])
    assert.equal(leadsToPay({ label, others, text: 'We use cookies to analyse traffic and show ads.' }), false, label);
});
test('a price or a newsletter in the banner is no wall by itself', () => {
  const says = (text, more = []) => leadsToPay({ label: 'Reject all', others: [...others, ...more], text });
  assert.equal(says('We use cookies. Subscribe to our newsletter and get €10 off!'), false);
  assert.equal(says('We use cookies. Orders over €50 ship free.'), false);
  assert.equal(says('Accept cookies, or read without ads with a subscription for €3 per month.'), true);
  assert.equal(says('Accept cookies, or read without ads with a subscription for €3 per month.', ['Subscribe']), false); // three choices
  assert.equal(says('Accept cookies, or read without ads with a subscription for €3 per month.', ['Already subscribed? Log in']), true);
});
test('a free refusal on offer: no wall, whatever the text says about subscriptions', () => {
  const tied = 'Accept cookies, or read without ads with a subscription for €3 per month.', aside = 'We use cookies to show ads. You can also take out an ad-free subscription for €3 per month.';
  for (const label of ['Continue without accepting', 'Continuer sans accepter', 'Weiter ohne Einwilligung', 'Only necessary cookies']) for (const text of [tied, aside]) assert.equal(leadsToPay({ label, others, text }), false, label);
  assert.equal(leadsToPay({ label: 'Reject all', others, text: aside }), false);
  assert.equal(leadsToPay({ label: 'Reject all', others, text: tied }), true);
  assert.equal(leadsToPay({ label: 'Reject all', others, text: 'Accept cookies and read for free.\nOr subscribe for €3 per month.' }), true);
  assert.equal(leadsToPay({ label: 'Reject and subscribe', others: [...others, 'Continue without accepting'], text: aside }), true);
  // The free one is a link inside the sentence.
  assert.equal(leadsToPay({ label: 'Settings', others: ['Accept all', 'Subscribe'], links: ['Continue without accepting'], text: aside }), false);
  assert.equal(leadsToPay({ label: 'Settings', others: ['Accept all', 'Subscribe'], links: ['reject'], text: aside }), true);
});
test('a button with a price is the paid side', () => {
  assert.equal(leadsToPay({ others: ['Allen zustimmen', 'Ohne Werbetracking für 3.99 € / Monat', 'Login'], text: '', byFunction: true }), true);
  assert.equal(leadsToPay({ others: ['Allen zustimmen', 'Ablehnen', 'Ohne Werbetracking für 3.99 € / Monat'], text: '', byFunction: true }), false);
});
test('the settings of a pay wall are no way to refuse; those of an ordinary banner are', () => {
  const press = (o) => leadsToPay({ label: 'Settings', text: 'We use cookies.', others: o });
  assert.equal(press(['Accept all', 'Subscribe']), true);
  assert.equal(press(['Accept all', 'Subscribe', 'Reject all']), false);
  assert.equal(press(['Accept all', 'Subscribe to our newsletter']), false);
  assert.equal(press(['Accept all']), false);
  // Read as a whole, when the rule is already in the settings layer or refuses by a function of the page.
  assert.equal(leadsToPay({ others: ['Accept all', 'Settings', 'Subscribe'], text: '', byFunction: true }), true);
  assert.equal(leadsToPay({ others: ['Accept all', 'Reject all', 'Subscribe'], text: '', byFunction: true }), false);
  assert.equal(leadsToPay({ others: ['Subscribe', 'Log in'], text: '', byFunction: true }), false);
});
test('a press without words next to accept and subscribe', () => {
  assert.equal(leadsToPay({ label: '', others: ['Accept all', 'Subscribe'], text: '' }), true);
  assert.equal(leadsToPay({ label: '', others: ['Accept all', 'Subscribe', 'Reject all'], text: '' }), false);
  assert.equal(leadsToPay({ label: '', others: ['Accept all', 'Subscribe to our newsletter'], text: '' }), false);
});
test('refusing one partner next to "refuse and pay" is no way out', () => {
  const text = 'Usamos cookies para mostrar publicidad personalizada.';
  for (const label of ['rechazar Utiq ahora', 'rechazar Zyntrax ahora', 'Refuser Zyntrax', 'Zyntrax ablehnen']) {
    assert.equal(leadsToPay({ label, others: ['Aceptar', 'Rechazar y Pagar 0.50€'], text }), true, label);
    assert.equal(leadsToPay({ label: 'Configurar', others: ['Aceptar', 'Rechazar y pagar', label], text }), true, label);
  }
  assert.equal(leadsToPay({ label: 'Continuar sin aceptar', others: ['Aceptar', 'Rechazar y pagar'], text }), false);
});
const strip = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');
test('a refusal that costs an account is the paid side, in every language; an ordinary one, or "log in" beside it, is not', () => {
  for (const x of ['Rechazar y Registrar','Rechazar y registrarse','Reject and register','Reject & sign up','Reject and create a free account','Decline and log in','Refuse + become a member','Continue without accepting and sign in','Log in to reject','Ablehnen und registrieren','Ablehnen und kostenloses Konto erstellen','Ablehnen und anmelden','Ablehnen und Mitglied werden',"Refuser et s'inscrire","Refuser et créer un compte","Continuer sans accepter et se connecter","S'inscrire pour refuser",'Rechazar y crear una cuenta','Rechazar e iniciar sesión','Rifiuta e registrati','Rifiuta e iscriviti','Rifiuta e accedi','Rejeitar e registar','Rejeitar e criar conta','Rebutja i registra\'t','Weigeren en registreren','Weigeren en account aanmaken','Weigeren en inloggen','Afvis og opret konto','Afvis og log ind','Avvis og registrer deg','Avvis og logg inn','Neka och logga in','Neka och skapa konto','Hylkää ja rekisteröidy','Hylkää ja kirjaudu','Hafna og skrá mig inn','Keeldu ja registreeru','Keeldu ja logi sisse','Noraidīt un reģistrēties','Atmesti ir registruotis','Atmesti ir prisijungti','Odrzuć i zarejestruj się','Odrzuć i załóż konto','Odmítnout a registrovat se','Odmítnout a přihlásit se','Odmietnuť a zaregistrovať sa','Zavrni in se registriraj','Zavrni in se prijavi','Odbij i registriraj se','Odbij i prijavi se','Одбиј и региструј се','Одбиј и пријави се','Откажи и се регистрирай','Отхвърляне и вход','Отклонить и зарегистрироваться','Отклонить и войти','Відхилити та зареєструватися','Απόρριψη και εγγραφή','Απόρριψη και σύνδεση','Elutasítás és regisztráció','Elutasítom és bejelentkezem','Refuză și înregistrează-te','Respinge și creează cont','Reddet ve kayıt ol','Reddet ve üye ol','Refuzo dhe regjistrohu','Irrifjuta u rreġistra','Diúltaigh agus cláraigh'])
    for (const label of [x, x.toUpperCase(), strip(x)]) { assert.equal(leadsToPay({ label, others, text: '' }), true, label); assert.equal(leadsToPay({ label: 'Settings', others: ['Accept all', label], text: '' }), true, label); }
  for (const x of ['Reject all','Rechazar','Rechazar y cerrar','Reject and continue','Reject and close','Continue without accepting','Continuer sans accepter','Ablehnen und weiter','Ablehnen und schließen','Refuser et continuer','Refuser et fermer','Rifiuta e chiudi','Rejeitar e continuar','Reject and continue without registering','Continue without an account','Rechazar y continuar sin registrarse','Odmítnout a zavřít','Odrzuć i zamknij','Nur notwendige','Log in','Register','Registrarse','Create an account','Reject analytics and marketing','Tout refuser et fermer','Weigeren en sluiten','Avvis og fortsett','Hylkää ja jatka','Reject all and save','Zavrni in zapri','Rechazar y continuar','Accept and log in','Alle ablehnen','Ablehnen und mit notwendigen fortfahren','Reject all but necessary','Odbij i zatvori','Rifiuta tutti e continua','Rechazar todas y guardar'])
    for (const label of [x, x.toUpperCase(), strip(x)]) assert.equal(costsAccount(label), false, label);
  assert.equal(leadsToPay({ label: 'Reject all', others: [...others, 'Log in', 'Register', 'Create an account'], text: 'We use cookies.' }), false);
});
test('addresses of login and subscribe pages', () => {
  for (const u of ['https://www.larazon.es/login/', 'https://x.de/abo', 'https://id.x.com/signin', 'https://login.x.com/', 'https://x.com/abonnement/offre', 'https://x.com/registro']) assert.ok(asksAccount(u), u);
  for (const u of ['https://x.com/', 'https://x.com/about', 'https://x.com/laboratory', 'https://x.com/registry-of-ships', 'https://abo-shop.de/', 'x']) assert.ok(!asksAccount(u), u);
});
test('a button with a name of its own that the text puts a price on is the paid side', () => {
  const free = 'Mit Ihrer Einwilligung können Sie unsere Webseiten kostenfrei nutzen.', alt = 'Alternativ können Sie mit „profil PUR“ profil.at für € 3,30 pro Monat werbefrei nutzen.', rest = ['Mehr Infos →', 'Annehmen und Schließen'];
  assert.equal(leadsToPay({ label: 'profil PUR', others: rest, text: `${free} ${alt}` }), true);
  // The settings of that banner, or a rule that refuses without a button, lead to the same place.
  assert.equal(leadsToPay({ label: 'Einstellungen', others: ['profil PUR', 'Annehmen und Schließen'], text: `${free} ${alt}` }), true);
  assert.equal(leadsToPay({ others: ['profil PUR', ...rest], text: `${free} ${alt}`, byFunction: true }), true);
  // Not known, and a price that comes every month in the text, whatever the words for it.
  for (const text of ['Czytaj za 9,99 zł miesięcznie.', 'Lees verder voor € 3 per maand.', 'Les for 39 kr i måneden.', 'Olvasson havi 990 Ft áron.', 'Διαβάστε με 3 € τον μήνα.']) assert.equal(leadsToPay({ label: 'Xyzzy', others: ['Accept all'], text }), true, text);
  // No price, a shop's price, a newsletter, or a refusal we know: as before.
  for (const text of ['Wir nutzen Cookies.', 'We use cookies. Orders over €50 ship free.', 'We use cookies. Get our newsletter and €5 off every month.']) assert.equal(leadsToPay({ label: 'Xyzzy', others: ['Accept all'], text }), false, text);
  assert.equal(leadsToPay({ label: 'Weiter ohne Einwilligung', others: ['profil PUR', ...rest], text: `${free} ${alt}` }), false);
  assert.equal(leadsToPay({ label: 'Ablehnen', others: ['profil PUR', ...rest], text: `${free} ${alt}` }), false); // three choices
  assert.equal(leadsToPay({ label: 'Mehr Infos', others: ['Accept all', 'Reject all'], text: `${free} ${alt}` }), false);
});

test('"log in or subscribe" is for those with an account, unless the banner asks money of the others', () => {
  const text = "Se connecter ou s'abonner. Nos partenaires et nous-mêmes utilisons des cookies pour vous présenter des publicités personnalisées.", label = "Se connecter ou s'abonner", rest = ['Réglages', 'Tout accepter'];
  assert.equal(isAccountButton({ label, others: rest, text }), true);
  for (const [why, o] of Object.entries({
    'a price': { text: `${text} Ou abonnez-vous pour 2,99 € par mois.` }, 'a word of paying': { text: `${text} Abonnez-vous pour refuser les cookies.` },
    'a subscribe button': { others: [...rest, "S'abonner sans publicité"] }, 'a refusal that is paid': { others: [...rest, "Refuser et s'abonner"] }, 'no settings': { others: ['Tout accepter'] },
    'no accept': { others: ['Réglages'] }, 'another button': { label: "Refuser et s'abonner" }, 'only subscribe': { label: "S'abonner" }, 'not about cookies': { text: 'Lisez nos meilleurs articles.' } }))
    assert.equal(isAccountButton({ label, others: rest, text, ...o }), false, why);
});

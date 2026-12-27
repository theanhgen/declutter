// What is a pay wall and what only sells something: a page's floating header, mega menu, newsletter, club, app and basket boxes, in ten
// languages, alone and with a real cookie banner; and real walls, which must stay (ecipele.hr, docs/live/14-exam.md).
//   node test/general/walls.mjs [filter]
import * as esbuild from 'esbuild';
import { chromium } from 'playwright';

const root = new URL('../../', import.meta.url).pathname, filter = process.argv[2] ?? '';
// banner text, accept, refuse, settings | menu items with a price | newsletter: ask, small print, button | club: name, price, join | app: offer, button |
// basket: text, buy, agree to terms | "consent" as a button
const L = {
  hr: ['Koristimo kolačiće za personalizaciju oglasa i analizu prometa.', 'Prihvati sve', 'Odbij sve', 'Promijeni postavke', 'Tenisice do 100 €', 'Prijavi se na newsletter i uštedi 10 %', 'Prijavom prihvaćaš obradu osobnih podataka i kolačiće naših partnera.', 'Prihvaćam', 'Klub GOLD: besplatna dostava za 4,99 € mjesečno', 'Pretplati se', 'Preuzmi aplikaciju', 'Košarica: 59,99 €', 'Kupi odmah'],
  de: ['Wir verwenden Cookies, um Anzeigen zu personalisieren und die Zugriffe zu analysieren.', 'Alle akzeptieren', 'Alle ablehnen', 'Einstellungen ändern', 'Sneaker bis 100 €', 'Newsletter abonnieren und 10 % sparen', 'Mit der Anmeldung stimmst du der Verarbeitung deiner Daten und den Cookies unserer Partner zu.', 'Zustimmen', 'Club GOLD: Gratisversand für 4,99 € im Monat', 'Jetzt abonnieren', 'App herunterladen', 'Warenkorb: 59,99 €', 'Jetzt kaufen'],
  fr: ['Nous utilisons des cookies pour personnaliser les publicités et analyser le trafic.', 'Tout accepter', 'Tout refuser', 'Modifier les paramètres', 'Baskets à moins de 100 €', 'Abonnez-vous à la newsletter et économisez 10 %', 'En vous inscrivant, vous acceptez le traitement de vos données et les cookies de nos partenaires.', "J'accepte", 'Club GOLD : livraison gratuite pour 4,99 € par mois', "S'abonner", "Télécharger l'application", 'Panier : 59,99 €', 'Acheter'],
  es: ['Utilizamos cookies para personalizar los anuncios y analizar el tráfico.', 'Aceptar todo', 'Rechazar todo', 'Cambiar ajustes', 'Zapatillas hasta 100 €', 'Suscríbete a la newsletter y ahorra un 10 %', 'Al suscribirte aceptas el tratamiento de tus datos y las cookies de nuestros socios.', 'Acepto', 'Club GOLD: envío gratis por 4,99 € al mes', 'Suscribirse', 'Descargar la app', 'Cesta: 59,99 €', 'Comprar ahora'],
  it: ['Utilizziamo i cookie per personalizzare gli annunci e analizzare il traffico.', 'Accetta tutto', 'Rifiuta tutto', 'Modifica impostazioni', 'Sneaker fino a 100 €', 'Iscriviti alla newsletter e risparmia il 10 %', 'Iscrivendoti accetti il trattamento dei tuoi dati e i cookie dei nostri partner.', 'Accetto', 'Club GOLD: spedizione gratuita a 4,99 € al mese', 'Abbonati', "Scarica l'app", 'Carrello: 59,99 €', 'Acquista ora'],
  pl: ['Używamy plików cookie, aby personalizować reklamy i analizować ruch.', 'Akceptuj wszystkie', 'Odrzuć wszystkie', 'Zmień ustawienia', 'Sneakersy do 100 zł', 'Zapisz się do newslettera i oszczędź 10 %', 'Zapisując się, zgadzasz się na przetwarzanie danych i pliki cookie naszych partnerów.', 'Zgadzam się', 'Klub GOLD: darmowa dostawa za 19,99 zł miesięcznie', 'Subskrybuj', 'Pobierz aplikację', 'Koszyk: 259,99 zł', 'Kup teraz'],
  cs: ['Používáme cookies k personalizaci reklam a analýze návštěvnosti.', 'Přijmout vše', 'Odmítnout vše', 'Změnit nastavení', 'Tenisky do 1 000 Kč', 'Přihlaste se k newsletteru a ušetřete 10 %', 'Přihlášením souhlasíte se zpracováním údajů a s cookies našich partnerů.', 'Souhlasím', 'Klub GOLD: doprava zdarma za 99 Kč měsíčně', 'Předplatit', 'Stáhnout aplikaci', 'Košík: 1 590 Kč', 'Koupit'],
  nl: ['Wij gebruiken cookies om advertenties te personaliseren en het verkeer te analyseren.', 'Alles accepteren', 'Alles weigeren', 'Instellingen wijzigen', 'Sneakers tot € 100', 'Schrijf je in voor de nieuwsbrief en bespaar 10 %', 'Door je in te schrijven ga je akkoord met de verwerking van je gegevens en de cookies van onze partners.', 'Akkoord', 'Club GOLD: gratis verzending voor € 4,99 per maand', 'Abonneren', 'Download de app', 'Winkelwagen: € 59,99', 'Nu kopen'],
  en: ['We use cookies to personalise ads and analyse traffic.', 'Accept all', 'Reject all', 'Change settings', 'Trainers under £100', 'Subscribe to the newsletter and save 10%', 'By signing up you accept the processing of your data and the cookies of our partners.', 'I agree', 'Club GOLD: free delivery for £4.99 a month', 'Subscribe', 'Download the app', 'Basket: £59.99', 'Buy now'],
  el: ['Χρησιμοποιούμε cookies για την εξατομίκευση διαφημίσεων και την ανάλυση της επισκεψιμότητας.', 'Αποδοχή όλων', 'Απόρριψη όλων', 'Αλλαγή ρυθμίσεων', 'Παπούτσια έως 100 €', 'Εγγραφή στο newsletter και κέρδισε 10 %', 'Με την εγγραφή αποδέχεσαι την επεξεργασία των δεδομένων σου και τα cookies των συνεργατών μας.', 'Αποδέχομαι', 'Κλαμπ GOLD: δωρεάν αποστολή με 4,99 € τον μήνα', 'Συνδρομή', 'Κατέβασε την εφαρμογή', 'Καλάθι: 59,99 €', 'Αγορά τώρα'],
};
const b = (x) => `<button>${x}</button>`, over = (html, css = 'bottom:0;left:0;right:0') => `<div class="box" style="position:fixed;${css};background:#fff;padding:16px;z-index:90">${html}</div>`;
const LONG = '<main>' + '<p>Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor.</p>'.repeat(30) + '</main>';
const menu = (t) => `<nav><ul>${Array.from({ length: 24 }, (_, i) => `<li><a href="/k${i}">${t[4]} ${i}</a></li>`).join('')}</ul></nav>`;
const TOP = 'top:0;left:0;right:0', MID = 'top:120px;left:350px;width:600px', SIDE = 'top:100px;right:0;width:340px';
const SELLS = {
  header: (t) => over(`<a href="/">Shop</a>${menu(t)}<div><p>${t[5]}</p><p>${t[6]}</p><input type="email">${b(t[7])}</div><a href="/gold">Club GOLD</a>`, TOP),
  'header without a form': (t) => over(`<a href="/">Shop</a> <a href="/n">${t[5]}</a> <a href="/g">${t[8]}</a> <span>${t[6]}</span> ${b(t[7])}`, TOP),
  'mega menu': (t) => over(`${menu(t)}<div><h3>${t[8]}</h3>${b(t[9])}</div><div><p>${t[6]}</p>${b(t[7])}</div>`, `${TOP};height:400px;overflow:auto`),
  newsletter: (t) => over(`<h2>${t[5]}</h2><p>${t[4]}</p><p>${t[6]}</p>${b(t[9])}${b(t[7])}`, MID),
  club: (t) => over(`<h2>${t[8]}</h2><p>${t[6]}</p>${b(t[9])}${b(t[7])}`, MID),
  app: (t) => over(`<h2>${t[10]}</h2><p>${t[8]}</p>${b(t[10])}${b('OK')}`, SIDE),
  basket: (t) => over(`<h2>${t[11]}</h2><p>${t[8]}</p>${b(t[12])}<label><input type="checkbox"> ${t[6]}</label>${b(t[7])}`, SIDE),
};
const wall = (text, ...buttons) => `<p>${text}</p>${buttons.map(b).join('')}`;
// As the sites have them: only accept, or pay.
const WALLS = {
  larazon: wall('Con el fin de ofrecerte contenido, nosotros y nuestros socios utilizamos cookies para mostrar publicidad personalizada. Puedes aceptar todas las cookies o rechazarlas registrándote.', 'Aceptar y continuar', 'Rechazar y suscribirse por 1 € al mes'),
  elmundo: wall('Nosotros y nuestros 800 socios almacenamos y accedemos a datos personales, como cookies, en su dispositivo. Si no acepta, puede suscribirse por 2,99 € al mes y navegar sin publicidad.', 'Aceptar y continuar', 'Rechazar y suscribirse'),
  eltiempo: wall('Usamos cookies propias y de terceros con fines publicitarios. Si rechazas las cookies tendrás que pagar 0,99 € al mes.', 'Aceptar', 'Pagar por rechazar'),
  ondacero: wall('Con su acuerdo, nosotros y nuestros socios usamos cookies para tratar datos personales. O suscríbete para navegar sin cookies.', 'Aceptar y cerrar', 'Suscribirse por 1,99 € al mes', 'Configurar'),
  quifinanza: wall('Noi e i nostri partner utilizziamo i cookie per pubblicità personalizzata. Puoi rifiutare i cookie abbonandoti a 0,99 € al mese.', 'Accetta e continua', 'Rifiuta e abbonati'),
  huffingtonpost: wall("Avec votre accord, nos partenaires et nous utilisons des cookies pour stocker et accéder à des données personnelles. Vous pouvez aussi vous abonner à partir de 1 € par mois pour refuser les cookies.", 'Accepter et continuer', "S'abonner"),
  mopo: wall('Mit Werbung und Tracking weiterlesen: Besuchen Sie uns wie gewohnt. Cookies und Kennungen werden auf Ihrem Gerät gespeichert. Oder im PUR-Abo für 3,99 € pro Monat ohne Werbung.', 'Akzeptieren und weiter', 'Jetzt PUR-Abo abschließen'),
  profil: wall('Weiterlesen mit Werbung und Cookies von Drittanbietern, oder profil PUR für 3,30 € pro Monat, ohne Tracking.', 'Mit Cookies akzeptieren', 'profil PUR abonnieren'),
  meteoconsult: wall("Vous avez choisi de refuser les cookies. Notre site est financé par la publicité : l'accès au site se fait via abonnement à 1,99 € par mois.", "J'accepte les cookies", "Je m'abonne"),
  money: wall('Cenimy Twoją prywatność. Kliknij, aby wyrazić zgodę na korzystanie z plików cookie i przetwarzanie danych osobowych.', 'Odrzucam i chcę dowiedzieć się więcej', 'Akceptuję i przechodzę do serwisu'),
  hvilkenbil: wall('Vi og vores partnere bruger cookies til at vise dig annoncer. Accepter, eller køb adgang uden annoncer for 29 kr. om måneden.', 'Accepter alle', 'Køb adgang og afvis', 'Indstillinger'),
  // "Log in or subscribe" is only for those with an account (www.lachainemeteo.be) as long as nothing else speaks of paying.
  'account, a price in the text': wall('Nous utilisons des cookies pour des publicités personnalisées. Ou abonnez-vous pour 2,99 € par mois et lisez sans publicité.', "Se connecter ou s'abonner", 'Réglages', 'Tout accepter'),
  'account, no price': wall("Nous et nos partenaires utilisons des cookies pour des publicités personnalisées. Refuser les cookies est réservé à nos abonnés : abonnez-vous.", "Se connecter ou s'abonner", 'Réglages', 'Tout accepter'),
  'account, and subscribe': wall('Nous et nos partenaires utilisons des cookies pour des publicités personnalisées.', "Se connecter ou s'abonner", "S'abonner sans publicité", 'Réglages', 'Tout accepter'),
  'account, no settings': wall('Wir und unsere Partner nutzen Cookies für personalisierte Werbung.', 'Anmelden oder abonnieren', 'Akzeptieren und weiter'),
  'account, refusing is paid': wall('Wir und unsere Partner nutzen Cookies für personalisierte Werbung.', 'Einloggen oder Abo abschließen', 'Ablehnen und abonnieren', 'Einstellungen', 'Akzeptieren und weiter'),
  // Without the word "cookies".
  'money, step two': wall('Odrzucam zgody i płacę od 5,75 do 7,50 zł / miesiąc. Serwis finansuje się z reklam, dlatego prosimy o zgodę albo opłatę.', 'Nadal odrzucam, chcę zapłacić', 'Nie chcę płacić, jednak akceptuję zgody'),
  tracking: wall('Mit Werbung und Tracking weiterlesen, oder im PUR-Abo für 3,99 € pro Monat ohne Werbung und Tracking lesen.', 'Zustimmen und weiter', 'PUR-Abo abschließen'),
};
const vendors = `<details open><summary>Partner</summary><ul>${Array.from({ length: 40 }, (_, i) => `<li><a href="https://p${i}.example/privacy">Partner ${i}, privacy policy</a></li>`).join('')}</ul></details>`;
const cases = [];
const banner = (t, refuse = true) => over(`<p>${t[0]}</p>${b(t[1])}${b(refuse ? t[2] : t[3])}`).replace('class="box"', 'class="box" id="banner"');
for (const [l, t] of Object.entries(L)) for (const [k, html] of Object.entries(SELLS)) {
  cases.push([`${l} ${k}, alone`, LONG + html(t), 'none'], [`${l} ${k}, refuse beside it`, LONG + html(t) + banner(t), 'press'], [`${l} ${k}, settings beside it`, banner(t, false) + LONG + html(t), 'press']);
}
// A discount turned down for money, and consent to letters: no wall either.
for (const [k, text, yes, no] of [['discount', 'Get 10% off your first order over €100. By signing up you give your consent to receive our e-mails.', 'Accept offer', 'No thanks, I will pay full price'], ['discount refused', 'Subscribe and save €10. You can withdraw your consent to our newsletter at any time.', 'Accept', 'Decline and pay full price'],
  ['insurance', 'Protect your parcel for €2.99. With your consent we add it to the basket.', 'Accept', 'Refuse and pay without insurance']]) {
  const html = over(`<p>${text}</p><input type="email">${b(yes)}${b(no)}`, MID);
  cases.push([`en ${k}, alone`, LONG + html, 'none'], [`en ${k}, refuse beside it`, LONG + html + banner(L.en), 'press']);
}
// The name a consent tool gives its box, or "consent" in a name, on something else.
for (const id of ['cookie-notice', 'onetrust-banner-sdk', 'cmpbox', 'klaro', 'photo-consent', 'consent-form']) for (const [k, html] of Object.entries({
  letter: `<h2>Our newsletter</h2><p>We write once a week.</p>${b('Accept')}${b('No thanks')}`, photos: `<h2>Photos</h2><p>May we show your child's photos on our website? You can change this later.</p>${b('Accept')}${b('Decline')}${b('Settings')}`,
  terms: `<h2>Terms of sale</h2><p>Please read the terms of your contract before you order. They changed in May.</p>${b('I accept')}${b('Decline')}`, call: `<h2>Incoming call</h2><p>Jane is calling you.</p>${b('Accept')}${b('Decline')}`,
  age: `<h2>Are you 18?</h2><p>This site sells wine.</p>${b('Yes, continue')}${b('No')}` })) cases.push([`${id} about ${k}`, LONG + over(html, MID).replace('class="box"', `class="box" id="${id}"`), 'none']);
for (const [k, html] of Object.entries(WALLS)) {
  cases.push([`wall ${k}, in a tool's box`, LONG + over(html, MID).replace('class="box"', 'class="didomi-popup-container" id="didomi-notice"'), 'wall']);
  const t = L.en;
  cases.push([`wall ${k}`, LONG + over(html, MID), 'wall'], [`wall ${k}, low`, LONG + over(html), 'wall'], [`wall ${k}, with partners`, LONG + over(html + vendors, `${MID};max-height:500px;overflow:auto`), 'wall'],
    [`wall ${k}, over a banner`, LONG + banner(t) + over(html, 'inset:0;z-index:100').replace('z-index:90', 'z-index:100'), 'wall'], [`wall ${k}, with a shop's header`, over(`<a href="/">Shop</a>${menu(t)}`, `${TOP};height:60px;overflow:hidden`) + LONG + over(html, MID), 'wall']);
}
const js = (await esbuild.build({ entryPoints: [`${root}extension/consent/general-decide.js`], bundle: true, format: 'iife', globalName: 'G', write: false, charset: 'utf8' })).outputFiles[0].text;
const browser = await chromium.launch({ channel: 'chromium' }), page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
let bad = 0, n = 0;
for (const [name, html, want] of cases.filter(([x]) => x.includes(filter))) {
  await page.setContent(`<!doctype html><meta charset="utf-8"><body>${html}`);
  await page.evaluate(js);
  const d = await page.evaluate(() => { const r = G.decide(); return { act: r.act, label: r.label, why: r.why, sure: !!r.sure, ours: !!r.el?.closest('#banner') }; });
  const got = d.act ? (d.ours ? 'press' : 'PRESSED ELSEWHERE') : d.sure ? 'wall' : 'none';
  n++;
  if (got !== want && !(got === 'none' && / account, (?:and subscribe|no settings)/.test(name))) { bad++; // without a price: not always said, never pressed
    console.log(`FAIL  ${name}: ${got}, not ${want}  (${d.label ?? d.why})`); }
}
await browser.close();
console.log(`${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);

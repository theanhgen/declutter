// The pay guard (consent/pay-guard.js) in the built extension: made-up pay walls in 10 languages behind four real rules
// (Didomi, OneTrust, Cookiebot, Sourcepoint in its frame), and ordinary banners of the same rules beside them.
//   node build.mjs chrome && node test/pay-guard.mjs [part of a path, or agree]
import { launch, reporter, tabState } from './lib.mjs';

const { results, check } = reporter();
// [text, accept, refuse and pay, plain "refuse", ordinary text, "continue without accepting", newsletter offer]
const L = {
  en: ['We use cookies for ads. Accept, or refuse and subscribe without ads for €3.99 per month.', 'Accept and continue', 'Reject and subscribe', 'Reject', 'We use cookies to analyse traffic and show personalised ads.', 'Continue without accepting', 'Subscribe to our newsletter and get €5 off.'],
  de: ['Wir nutzen Cookies für Werbung. Zustimmen oder mit dem Abo ohne Werbung für 3,99 € pro Monat lesen.', 'Akzeptieren und weiter', 'Ablehnen und abonnieren', 'Ablehnen', 'Wir nutzen Cookies für Analyse und personalisierte Werbung.', 'Weiter ohne Einwilligung', 'Newsletter abonnieren und 5 € sparen.'],
  fr: ["Nous utilisons des cookies pour la publicité. Acceptez, ou abonnez-vous sans publicité pour 2,99 € par mois.", 'Accepter et fermer', "Refuser et s'abonner", 'Refuser', 'Nous utilisons des cookies pour mesurer l’audience et personnaliser la publicité.', 'Continuer sans accepter', 'Abonnez-vous à notre newsletter et gagnez 5 €.'],
  es: ['Usamos cookies para publicidad. Acepta, o suscríbete y navega sin publicidad por 1,99 € al mes.', 'Aceptar y continuar', 'Rechazar y pagar', 'Rechazar', 'Usamos cookies para analizar el tráfico y mostrar publicidad personalizada.', 'Continuar sin aceptar', 'Suscríbete a nuestra newsletter y ahorra 5 €.'],
  it: ['Usiamo cookie per la pubblicità. Accetta, oppure abbonati senza pubblicità a 2,99 € al mese.', 'Accetta e continua', 'Rifiuta e abbonati', 'Rifiuta', 'Usiamo cookie per analizzare il traffico e mostrare pubblicità personalizzata.', 'Continua senza accettare', 'Iscriviti alla newsletter e risparmia 5 €.'],
  pt: ['Usamos cookies para publicidade. Aceite, ou assine e navegue sem publicidade por 2,99 € por mês.', 'Aceitar e continuar', 'Rejeitar e assinar', 'Rejeitar', 'Usamos cookies para analisar o tráfego e mostrar publicidade personalizada.', 'Continuar sem aceitar', 'Subscreva a nossa newsletter e poupe 5 €.'],
  nl: ['Wij gebruiken cookies voor advertenties. Accepteer, of neem een abonnement zonder advertenties voor € 3,99 per maand.', 'Accepteren en doorgaan', 'Weigeren en abonneren', 'Weigeren', 'Wij gebruiken cookies voor statistieken en persoonlijke advertenties.', 'Doorgaan zonder te accepteren', 'Abonneer je op onze nieuwsbrief en krijg € 5 korting.'],
  cs: ['Používáme cookies pro reklamu. Souhlaste, nebo si zaplaťte předplatné bez reklam za 99 Kč měsíčně.', 'Přijmout a pokračovat', 'Odmítnout a předplatit', 'Odmítnout', 'Používáme cookies k měření návštěvnosti a zobrazení personalizované reklamy.', 'Pokračovat bez souhlasu', 'Odebírejte náš newsletter a ušetřete 100 Kč.'],
  pl: ['Używamy plików cookie do reklam. Zaakceptuj albo wykup subskrypcję bez reklam za 9,99 zł.', 'Akceptuję i przechodzę dalej', 'Odrzuć i subskrybuj', 'Odrzuć', 'Używamy plików cookie do analizy ruchu i wyświetlania spersonalizowanych reklam.', 'Kontynuuj bez akceptacji', 'Zapisz się na newsletter i zyskaj 20 zł.'],
  sv: ['Vi använder kakor för annonser. Godkänn, eller prenumerera och läs utan reklam för 39 kr.', 'Godkänn och fortsätt', 'Neka och prenumerera', 'Neka', 'Vi använder kakor för att analysera trafik och visa anpassade annonser.', 'Fortsätt utan att godkänna', 'Prenumerera på vårt nyhetsbrev och spara 50 kr.'],
};
// Said beside a refusal that is free: no wall.
const OFFER = {
  en: 'You can also take out an ad-free subscription for €3.99 per month.', de: 'Es gibt auch ein werbefreies Abo für 3,99 € pro Monat.', fr: 'Il existe aussi un abonnement sans publicité à 2,99 € par mois.',
  es: 'También hay una suscripción sin publicidad por 1,99 € al mes.', it: 'È disponibile anche un abbonamento senza pubblicità a 2,99 € al mese.', pt: 'Também há uma assinatura sem publicidade por 2,99 € por mês.',
  nl: 'Er is ook een abonnement zonder advertenties voor € 3,99 per maand.', cs: 'K dispozici je i předplatné bez reklam za 99 Kč měsíčně.', pl: 'Dostępna jest też subskrypcja bez reklam za 9,99 zł.', sv: 'Det finns också en prenumeration utan reklam för 39 kr.',
};
const fixed = 'position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99';
const LOG = `<script>window.__clicked=[];document.addEventListener('click',(e)=>{const r=e.target.closest('[data-role]')?.dataset.role;if(!r)return;__clicked.push(r);if(r==='settings'){if(window===top)document.getElementById('didomi-notice').innerHTML='<button id="btn-toggle-disagree" data-role="refuse">x</button><button id="didomi-notice-agree-button" data-role="accept">y</button>';else parent.postMessage(r,'*');return;}if(window!==top)parent.postMessage(r,'*');else document.querySelector('[data-box]')?.remove();},true);</script>`;
const button = (tag, attrs, role, label) => `<${tag} ${attrs} data-role="${role}">${label}</${tag}>`;
// Its rule refuses through the page's own functions, not with a press.
const COOKIEBOT = `<script>window.Cookiebot={hasResponse:false,dialog:{visible:true},withdraw(){__clicked.push('refuse');this.hasResponse=true;},hide(){this.dialog.visible=false;document.querySelector('[data-box]')?.remove();}};document.addEventListener('click',(e)=>{if(e.target.closest('[data-role]'))Cookiebot.hasResponse=true;});</script>`;
const CMP = {
  didomi: (t, a, r, more, cwa) => `<div id="didomi-host" data-box><div id="didomi-notice" class="didomi-notice-banner" style="${fixed}">${cwa ? button('span', 'class="didomi-continue-without-agreeing" role="button" tabindex="0"', 'refuse', r) : ''}<p>${t}</p>${more}${cwa ? '' : button('button', 'id="didomi-notice-disagree-button"', 'refuse', r)}${button('button', 'id="didomi-notice-agree-button"', 'accept', a)}</div></div>`,
  onetrust: (t, a, r, more) => `<div id="onetrust-consent-sdk" data-box><div id="onetrust-banner-sdk" role="dialog" style="${fixed}"><p>${t}</p>${more}${button('button', 'id="onetrust-reject-all-handler"', 'refuse', r)}${button('button', 'id="onetrust-accept-btn-handler"', 'accept', a)}</div></div>`,
  cookiebot: (t, a, r, more) => `<div id="CybotCookiebotDialog" data-box style="${fixed}"><p>${t}</p>${more}${button('button', 'id="CybotCookiebotDialogBodyButtonDecline"', 'refuse', r)}${button('button', 'id="CybotCookiebotDialogBodyButtonAccept"', 'accept', a)}</div>${COOKIEBOT}`,
  sourcepoint: (t, a, r, more) => `<div class="message"><p>${t}</p>${more}${button('button', 'class="message-button sp_choice_type_13"', 'refuse', r)}${button('button', 'class="message-button sp_choice_type_11"', 'accept', a)}</div>`,
};
// Accept and settings only. With a pay button it is a wall, and the refusal behind the settings leads nowhere.
const SETTINGS = {
  didomi: (t, a, more) => `<div id="didomi-host" data-box><i id="acceptationCMPWall"></i><div id="didomi-notice" class="didomi-notice-banner" style="${fixed}"><p>${t}</p>${button('button', 'id="didomi-notice-learn-more-button"', 'settings', a[1])}${more}${button('button', 'id="didomi-notice-agree-button"', 'accept', a[0])}</div></div>`,
  sourcepoint: (t, a, more) => `<div class="message"><p>${t}</p>${more}${button('button', 'class="message-button sp_choice_type_12"', 'settings', a[1])}${button('button', 'class="message-button sp_choice_type_11"', 'accept', a[0])}</div>`,
};
const WORD = { en: 'Settings', de: 'Einstellungen', fr: 'Paramétrer', es: 'Configurar', it: 'Preferenze', pt: 'Preferências', nl: 'Instellingen', cs: 'Nastavení', pl: 'Ustawienia', sv: 'Inställningar' };
const doc = (body) => `<!doctype html><title>t</title>${LOG}${body}`;
const PAGES = {};
// Prices and subscriptions in the page itself are nobody's business.
const site = (l, banner) => doc(`<header><a href="#">${L[l][2]}</a><button>Premium 9,99 €</button></header><main><h1>Shop</h1><p>${L[l][0]}</p><p>${L[l][6]}</p></main>${banner}`);
function add(cmp, l, kind) {
  const [text, accept, payRefuse, refuse, plain, without, news] = L[l];
  const pay = button('button', '', 'pay', payRefuse.split(' ').at(-1)), args = {
    label: [text, accept, payRefuse, ''], // the refuse button says what it costs
    text: [text, accept, refuse, ''], // only the text says it
    empty: [text, accept, '', pay, true], // a refuse element without words beside "subscribe" (centrepresseaveyron.fr)
    plain: [plain, accept, refuse, ''],
    news: [`${plain} ${news}`, accept, refuse, ''],
    without: [plain, accept, without, '', true],
    offer: [`${plain} ${OFFER[l]}`, accept, refuse, ''],
    cwa: [text, accept, without, ''], // "continue without accepting" says what it does, whatever the text offers
    three: [text, accept, refuse, pay], // accept, refuse or subscribe: refusing is free
  }[kind];
  const words = [accept, WORD[l]], sub = payRefuse.split(' ').at(-1);
  const own = button('button', 'class="message-button sp_choice_type_9"', 'pay', '…'); // Sourcepoint's pay button, by its type alone
  const path = `/${cmp}/${l}/${kind}`, inner = args ? CMP[cmp](...args) : SETTINGS[cmp](kind === 'set' ? plain : text, words, { set: '', setpay: button('button', '', 'pay', sub), type9: own }[kind]);
  if (cmp === 'sourcepoint') {
    PAGES[`${path}/index.html`] = doc(inner);
    PAGES[path] = site(l, `<div id="sp_message_container_1" data-box><iframe id="sp_message_iframe_1" src="http://cmp.pay.test${path}/index.html?message_id=1" style="${fixed};width:100%;height:300px;border:0"></iframe></div><script>addEventListener('message',(e)=>{if(typeof e.data==='string'){__clicked.push(e.data);document.querySelector('[data-box]').remove();}})</script>`);
  } else PAGES[path] = site(l, inner);
  return { path, cmp, kind, wall: ['label', 'text', 'empty', 'setpay', 'type9'].includes(kind) };
}
const cases = Object.keys(L).flatMap((l) => [...Object.keys(CMP).flatMap((cmp) => ['label', 'text', 'plain', 'news', 'three', 'offer', 'cwa'].map((k) => add(cmp, l, k))), add('didomi', l, 'empty'), add('didomi', l, 'without'), add('onetrust', l, 'without'),
  ...['didomi', 'sourcepoint'].flatMap((cmp) => ['set', 'setpay'].map((k) => add(cmp, l, k))), add('sourcepoint', l, 'type9')]);

const { ctx, sw, close } = await launch();
await ctx.route((u) => /^https?:$/.test(u.protocol), (r) => {
  const u = new URL(r.request().url());
  // The Sourcepoint rule wants its frame at /index.html: the path before it goes in the host's place.
  const body = PAGES[u.searchParams.get('p') ?? u.pathname];
  return body ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: body.replace(/(http:\/\/cmp\.pay\.test)(\/[^?"]+)\?message_id=1/, '$1/index.html?message_id=1&p=$2') }) : r.fulfill({ status: 404, body: '' });
});
const visible = (p) => p.evaluate(() => { const b = document.querySelector('[data-box]'), e = b && (b.querySelector('iframe,[style*=fixed]') ?? b); if (!e) return false; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.5) return false; } return true; });
const only = process.argv[2];
const queue = cases.filter((c) => !only || c.path.includes(only));
let n = 0;
async function worker() {
  for (let c; (c = queue.shift());) {
    n += 1;
    const p = await ctx.newPage(), url = `http://www.${n}.pay.test${c.path}`;
    await p.goto(url);
    let s;
    for (const end = Date.now() + 12000; Date.now() < end; await p.waitForTimeout(200)) { s = await tabState(sw, url); if (['done', 'wall', 'failed'].includes(s?.consent) && s.cmp !== 'sourcepoint-top' || c.kind === 'set' && c.cmp === 'sourcepoint' && await p.evaluate(() => window.__clicked.length)) break; }
    await p.waitForTimeout(700);
    s = await tabState(sw, url);
    const clicked = (await p.evaluate(() => window.__clicked)).join(), seen = await visible(p);
    if (c.wall) check(`${c.path}: a pay wall, nothing pressed, still to be seen`, !clicked && s?.consent === 'wall' && seen, `${clicked} ${s?.consent} ${s?.cmp} visible=${seen}`);
    // An ordinary banner's settings are opened (Sourcepoint's second page is not made up here).
    else if (c.kind === 'set') check(`${c.path}: the settings are opened`, clicked.startsWith(c.cmp === 'didomi' ? 'settings,refuse' : 'settings') && s?.consent !== 'wall', `${clicked} ${s?.consent} ${s?.cmp}`);
    else check(`${c.path}: refused`, clicked === 'refuse' && s?.consent === 'done', `${clicked} ${s?.consent} ${s?.cmp}`);
    await p.close();
  }
}
await Promise.all([worker(), worker()]);

// The user agrees from the popup: the same rule's accept steps, checked on the page like any accept.
if (!only || only === 'agree') {
  const ext = await ctx.newPage();
  await ext.goto(`chrome-extension://${new URL(sw.url()).host}/options/options.html`);
  for (const [cmp, kind] of [...Object.keys(CMP).map((x) => [x, 'label']), ['sourcepoint', 'type9']]) {
    const p = await ctx.newPage(), url = `http://agree.pay.test/${cmp}/es/${kind}`;
    await p.goto(url);
    const until = async (want) => { let s; for (const end = Date.now() + 15000; Date.now() < end; await p.waitForTimeout(200)) { s = await tabState(sw, url); if (s?.consent === want) break; } return s; };
    await until('wall');
    const id = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
    await ext.evaluate((tabId) => chrome.runtime.sendMessage({ type: 'acceptWall', tabId }), id);
    const s = await until('acceptedSite'), clicked = (await p.evaluate(() => window.__clicked)).join();
    check(`${cmp}/${kind}: "agree" in the popup accepts it`, clicked === 'accept' && s?.consent === 'acceptedSite', `${clicked} ${JSON.stringify(s)}`);
    await p.close();
  }
}
await close();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} passed`);
process.exit(bad.length ? 1 : 0);

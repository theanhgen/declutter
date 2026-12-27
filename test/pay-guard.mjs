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
  da: ['Vi bruger cookies til annoncer. Accepter, eller køb adgang uden annoncer for 29 kr. om måneden.', 'Accepter og fortsæt', 'Afvis og køb adgang', 'Afvis', 'Vi bruger cookies til at analysere trafikken og vise personlige annoncer.', 'Fortsæt uden at acceptere', 'Tilmeld dig vores nyhedsbrev og spar 50 kr.'], // hvilkenbil.dk
  sv: ['Vi använder kakor för annonser. Godkänn, eller prenumerera och läs utan reklam för 39 kr.', 'Godkänn och fortsätt', 'Neka och prenumerera', 'Neka', 'Vi använder kakor för att analysera trafik och visa anpassade annonser.', 'Fortsätt utan att godkänna', 'Prenumerera på vårt nyhetsbrev och spara 50 kr.'],
};
// "… and register", then "log in" and "register" on buttons of their own.
const REGISTER = { en: ['and register', 'Log in', 'Register'], de: ['und registrieren', 'Anmelden', 'Registrieren'], fr: ['et créer un compte', 'Se connecter', "S'inscrire"], es: ['y Registrar', 'Iniciar sesión', 'Registrarse'], it: ['e registrati', 'Accedi', 'Registrati'],
  pt: ['e criar conta', 'Iniciar sessão', 'Registar'], nl: ['en account aanmaken', 'Inloggen', 'Registreren'], cs: ['a registrovat se', 'Přihlásit se', 'Registrovat'], pl: ['i zarejestruj się', 'Zaloguj się', 'Zarejestruj się'], sv: ['och logga in', 'Logga in', 'Registrera dig'], da: ['og opret konto', 'Log ind', 'Opret konto'] };
// Said beside a refusal that is free: no wall.
const OFFER = {
  en: 'You can also take out an ad-free subscription for €3.99 per month.', de: 'Es gibt auch ein werbefreies Abo für 3,99 € pro Monat.', fr: 'Il existe aussi un abonnement sans publicité à 2,99 € par mois.',
  es: 'También hay una suscripción sin publicidad por 1,99 € al mes.', it: 'È disponibile anche un abbonamento senza pubblicità a 2,99 € al mese.', pt: 'Também há uma assinatura sem publicidade por 2,99 € por mês.',
  nl: 'Er is ook een abonnement zonder advertenties voor € 3,99 per maand.', cs: 'K dispozici je i předplatné bez reklam za 99 Kč měsíčně.', pl: 'Dostępna jest też subskrypcja bez reklam za 9,99 zł.', sv: 'Det finns också en prenumeration utan reklam för 39 kr.', da: 'Der findes også et abonnement uden reklamer for 29 kr. om måneden.',
};
// The paid side has a name of its own, which only the text explains: "profil PUR" (www.profil.at).
const NAMED = {
  en: 'Alternatively you can use the site without ads with “Daily PURE” for €3.30 per month.', de: 'Alternativ können Sie mit „Daily PURE“ die Seite für € 3,30 pro Monat werbefrei nutzen.', fr: 'Sinon, « Daily PURE » vous donne accès au site pour 3,30 € par mois.',
  es: 'Como alternativa, con «Daily PURE» puedes navegar por 3,30 € al mes.', it: 'In alternativa, con “Daily PURE” navighi a 3,30 € al mese.', pt: 'Em alternativa, com “Daily PURE” pode navegar por 3,30 € por mês.',
  nl: 'Of gebruik de site met ‘Daily PURE’ voor € 3,30 per maand.', cs: 'Nebo můžete web používat s „Daily PURE“ za 79 Kč měsíčně.', pl: 'Możesz też korzystać z „Daily PURE” za 9,99 zł miesięcznie.', sv: 'Eller använd ”Daily PURE” för 39 kr i månaden.', da: 'Eller brug ”Daily PURE” for 29 kr. om måneden.',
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
const WORD = { en: 'Settings', de: 'Einstellungen', fr: 'Paramétrer', es: 'Configurar', it: 'Preferenze', pt: 'Preferências', nl: 'Instellingen', cs: 'Nastavení', pl: 'Ustawienia', sv: 'Inställningar', da: 'Indstillinger' };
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
    named: [`${plain} ${NAMED[l]}`, accept, 'Daily PURE', ''],
    unnamed: [plain, accept, 'Daily PURE', ''], // the same button with no price anywhere: the rule knows best
    register: [plain, accept, `${refuse} ${REGISTER[l][0]}`, ''], // larazon.es: refusing costs an account
    login: [plain, accept, refuse, REGISTER[l].slice(1).map((x) => button('button', '', 'pay', x)).join('')], // "log in", "register" beside it cost nothing
    three: [text, accept, refuse, pay], // accept, refuse or subscribe: refusing is free
  }[kind];
  const words = [accept, WORD[l]], sub = payRefuse.split(' ').at(-1);
  const own = button('button', 'class="message-button sp_choice_type_9"', 'pay', '…'); // Sourcepoint's pay button, by its type alone
  const path = `/${cmp}/${l}/${kind}`, inner = args ? CMP[cmp](...args) : SETTINGS[cmp](kind === 'set' ? plain : text, words, { set: '', setpay: button('button', '', 'pay', sub), type9: own }[kind]);
  if (cmp === 'sourcepoint') {
    PAGES[`${path}/index.html`] = doc(inner);
    PAGES[path] = site(l, `<div id="sp_message_container_1" data-box><iframe id="sp_message_iframe_1" src="http://cmp.pay.test${path}/index.html?message_id=1" style="${fixed};width:100%;height:300px;border:0"></iframe></div><script>addEventListener('message',(e)=>{if(typeof e.data==='string'){__clicked.push(e.data);document.querySelector('[data-box]').remove();}})</script>`);
  } else PAGES[path] = site(l, inner);
  return { path, cmp, kind, wall: ['label', 'named', 'register', 'text', 'empty', 'setpay', 'type9'].includes(kind) };
}
const cases = Object.keys(L).flatMap((l) => [...Object.keys(CMP).flatMap((cmp) => ['label', 'named', 'unnamed', 'register', 'login', 'text', 'plain', 'news', 'three', 'offer', 'cwa'].map((k) => add(cmp, l, k))), add('didomi', l, 'empty'), add('didomi', l, 'without'), add('onetrust', l, 'without'),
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

// www.profil.at as the exam saw it: the header sells subscriptions too, links beside the buttons, nothing that says "refuse".
if (!only || only === 'profil') {
  const box = (text) => doc(`<header style="position:fixed;top:0;left:0;right:0;height:60px"><nav><a href="#">Abonnieren</a> <a href="#">Datenschutz</a></nav></header><main><h1>x</h1></main><div id="didomi-host" data-box><div id="didomi-popup" style="position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:99"><div role="dialog" aria-modal="true" style="width:730px;margin:100px auto;background:#fff;padding:20px"><p>${text}</p><a href="#">Privacy Manager</a> <a href="#">Datenschutzrichtlinie</a> <a href="#">Datenschutzerklärung</a>
    ${button('button', 'id="didomi-notice-learn-more-button"', 'info', 'Mehr Infos →')}${button('button', 'id="didomi-notice-disagree-button"', 'refuse', 'profil PUR')}${button('button', 'id="didomi-notice-agree-button"', 'accept', 'Annehmen und Schließen')}</div></div></div>`);
  PAGES['/profil'] = box('Mit Ihrer Einwilligung verwenden wir und unsere 180 Partner Cookies für personalisierte Werbung. Damit können Sie unsere Webseiten kostenfrei nutzen. Sie können Ihre Einwilligung jederzeit widerrufen. Alternativ können Sie mit „profil PUR“ profil.at für € 3,30 pro Monat werbefrei nutzen.');
  const p = await ctx.newPage(); await p.goto('http://profil.pay.test/profil'); await p.waitForTimeout(6000);
  const s = await tabState(sw, p.url()), clicked = (await p.evaluate(() => window.__clicked)).join();
  check('"profil PUR", with its price in the text: nothing pressed, a wall', !clicked && s?.consent === 'wall' && await visible(p), `${clicked} ${s?.consent} ${s?.cmp}`); await p.close();
}

// Where the refusal leads, and what comes after it.
if (!only || only === 'after') {
  const [text, accept, , refuse, plain] = L.es, state = (p) => tabState(sw, p.url());
  const settled = async (p, want, ms = 14000) => { let s; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) { s = await state(p); if (s?.consent === want) break; } return s; };
  const go = (label, onclick) => doc(`<main><h1>x</h1></main>${CMP.didomi(plain, accept, label, '')}<script>document.getElementById('didomi-notice-disagree-button').onclick=()=>{${onclick}}</script>`);
  // Its button says nothing, but it goes to the login page, and the banner is there again on every page.
  PAGES['/away'] = go(refuse, "sessionStorage.n=+(sessionStorage.n||0)+1;location.href='/login/'");
  PAGES['/login/'] = doc('<main><h1>Inicia sesión</h1></main>');
  let p = await ctx.newPage(); await p.goto('http://away.pay.test/away'); await p.waitForURL('**/login/', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500);
  let s = await state(p); check('after a refusal that led to the login page nothing is claimed', s?.consent !== 'done', JSON.stringify(s?.consent));
  await p.goto('http://away.pay.test/away'); s = await settled(p, 'wall');
  check('… and on the next page it is not pressed again: a wall, still to be seen', s?.consent === 'wall' && await p.evaluate(() => sessionStorage.n) === '1' && !p.url().includes('login') && await visible(p), `${s?.consent} ${await p.evaluate(() => sessionStorage.n)} ${p.url()}`); await p.close();
  // www.larazon.es as it was on 27 December 2026: the press goes to /login/, the banner is there too, and each press loads it again.
  const again = "sessionStorage.n=+(sessionStorage.n||0)+1;setTimeout(()=>{location.href='/login/loop'},300)";
  const looped = async (name, start, label) => {
    PAGES['/loop'] = PAGES['/login/loop'] = go(label, again);
    const q = await ctx.newPage(); let loads = 0; q.on('framenavigated', (f) => { if (f === q.mainFrame()) loads += 1; });
    await q.goto(`http://${name}.pay.test${start}`); await q.waitForTimeout(18000);
    const out = { presses: Number(await q.evaluate(() => sessionStorage.n ?? 0)), loads, url: q.url(), state: (await state(q))?.consent, seen: await visible(q) }; await q.close(); return out;
  };
  const [front, login, bare, bareLogin] = await Promise.all([['loop1', '/loop', 'Rechazar y Registrar'], ['loop2', '/login/loop', 'Rechazar y Registrar'], ['loop3', '/loop', refuse], ['loop4', '/login/loop', refuse]].reduce((all, x) => [...all, (all.at(-1) ?? Promise.resolve()).then(() => looped(...x))], []));
  for (const [name, o] of [['the front page', front], ['its login page', login]]) check(`"Rechazar y Registrar" on ${name}: 0 presses, no navigation, a wall`, o.presses === 0 && o.loads === 1 && o.state === 'wall' && o.seen, JSON.stringify(o));
  check('the same loop behind a plain "Rechazar": one press, then it stops', bare.presses === 1 && bare.loads === 2 && bare.state === 'wall', JSON.stringify(bare));
  check('… and started on the login page: three presses at most', bareLogin.presses <= 3 && bareLogin.state === 'wall', JSON.stringify(bareLogin));
  // The person went to the login page themselves.
  PAGES['/person'] = doc(`<main><a id="me" href="/login/" style="font-size:40px">Entrar</a></main>${CMP.didomi(plain, accept, refuse, '')}<script>document.getElementById('didomi-notice-disagree-button').onclick=()=>document.querySelector('[data-box]').remove()</script>`);
  p = await ctx.newPage(); await p.goto('http://person.pay.test/person'); await settled(p, 'done'); await p.click('#me'); await p.waitForURL('**/login/'); await p.goto('http://person.pay.test/person'); s = await settled(p, 'done'); await p.waitForTimeout(500);
  check('a person who logs in after a refusal: the next one is pressed as ever', (await p.evaluate(() => window.__clicked)).join() === 'refuse' && (await state(p))?.consent === 'done', JSON.stringify((await state(p))?.consent)); await p.close();
  // The refusal is a link to the page to register.
  PAGES['/link'] = doc(`<main></main>${CMP.didomi(plain, accept, refuse, '').replace(/<button id="didomi-notice-disagree-button"([^>]*)>([^<]*)<\/button>/, '<a href="/registro/" id="didomi-notice-disagree-button"$1>$2</a>')}`);
  p = await ctx.newPage(); await p.goto('http://link.pay.test/link'); s = await settled(p, 'wall'); check('a refusal that is a link to the registration page', s?.consent === 'wall' && p.url().endsWith('/link') && PAGES['/link'].includes('href="/registro/"'), `${s?.consent} ${p.url()}`); await p.close();
  // A bank's login page: its cookie box refuses with a link to "#", which is that same page (netbank.nordea.dk).
  const same = (href) => CMP.didomi(plain, accept, 'Guardar selección', '').replace(/<button id="didomi-notice-disagree-button"([^>]*)>([^<]*)<\/button>/, `<a href="${href}" id="didomi-notice-disagree-button"$1>$2</a>`).replace('</div></div>', '</div></div><script>document.getElementById("didomi-notice-disagree-button").onclick=(e)=>{e.preventDefault();document.querySelector("[data-box]").remove()}</script>');
  PAGES['/login/bank'] = doc(`<main><h1>Iniciar sesión</h1><input type="password"></main>${same('#')}`); PAGES['/login/other'] = doc(`<main><h1>Iniciar sesión</h1></main>${same('/login/other?x=1')}`);
  for (const path of ['/login/bank', '/login/other']) { p = await ctx.newPage(); await p.goto(`http://bank.pay.test${path}`); s = await settled(p, 'done'); check(`a cookie box on a login page is answered there (${path})`, s?.consent === 'done' && (await p.evaluate(() => window.__clicked)).join() === 'refuse', `${s?.consent}`); await p.close(); }
  // Refused on amp., and www. shows a wall that no rule knows.
  const wallBox = `<div id="own" data-box style="position:fixed;top:20%;left:20%;width:60%;height:60%;background:#fff;z-index:99"><p>${text}</p>${button('button', '', 'accept', accept)}${button('button', '', 'pay', 'Suscribirse')}</div>`;
  PAGES['/amp'] = go(refuse, "location.href='http://www.uni.pay.test/front'"); PAGES['/front'] = doc(`<main></main>${wallBox}`);
  p = await ctx.newPage(); await p.goto('http://amp.uni.pay.test/amp'); await p.waitForURL('**/front', { timeout: 15000 }).catch(() => {}); s = await settled(p, 'wall');
  check('refused, and the next page shows a wall: the popup says so', s?.consent === 'wall' && !(await p.evaluate(() => window.__clicked)).length && await visible(p), `${s?.consent} ${s?.cmp}`); await p.close();
  PAGES['/late'] = go(refuse, `document.querySelector('[data-box]')?.remove();setTimeout(()=>document.body.insertAdjacentHTML('beforeend',${JSON.stringify(wallBox).replace(/</g, '\\x3c')}),1500)`);
  p = await ctx.newPage(); await p.goto('http://late.pay.test/late'); await settled(p, 'done'); s = await settled(p, 'wall'); check('… or the same page does, a moment later', s?.consent === 'wall', `${s?.consent}`); await p.close();
  // marine.meteoconsult.fr: "continue without accepting", then "you chose to refuse … subscribe or accept", in the tool's own frame, in a
  // box of the page whose buttons are DIVs, or after a reload.
  const FR = `<p>Vous avez choisi de refuser les cookies. Notre site est financé par la publicité : l'accès au site se fait via abonnement.</p>`;
  const inner = `<div id="frame-root"><p>${L.fr[4]}</p>${button('button', 'class="button__skip"', 'refuse', 'Continuer sans accepter')}${button('button', 'class="button__acceptAll"', 'accept', 'Accepter')}</div>`;
  const PAYBOX = `${FR}<div class="button" data-role="pay">Je m'abonne</div><div class="button" data-role="accept">J'accepte les cookies</div>`;
  const appconsent = (then) => doc(`<main><h1>Météo</h1></main><script src="https://cdn.appconsent.io/tcf2/1.0/core.bundle.js"></script><iframe data-box id="ac" style="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99"></iframe><script>
    const seen=(d)=>d.addEventListener('click',(e)=>{const r=e.target.closest('[data-role]')?.dataset.role;if(!r)return;__clicked.push(r);if(r==='refuse'){${then}}});
    const box=${JSON.stringify(PAYBOX).replace(/</g, '\\x3c')},wall=()=>{const w=document.createElement('div');w.setAttribute('data-box','');w.style.cssText='position:absolute;top:150px;left:200px;width:800px;height:500px;background:#fff;z-index:50';w.innerHTML=box;document.body.append(w)};
    if(sessionStorage.no){ac.remove();wall()}else{ac.addEventListener('load',()=>seen(ac.contentDocument));ac.srcdoc=${JSON.stringify(inner).replace(/</g, '\\x3c')}}</script>`);
  for (const [name, then, what] of [['frame', "ac.contentDocument.getElementById('frame-root').innerHTML=box", 'in the same frame'], ['page', 'ac.remove();setTimeout(wall,600)', 'in a box of the page'], ['reload', 'sessionStorage.no=1;location.reload()', 'after a reload'], ['late', 'ac.remove();setTimeout(wall,5000)', 'five seconds later']]) {
    PAGES[`/meteo-${name}`] = appconsent(then);
    p = await ctx.newPage(); await p.goto(`http://${name}.meteo.test/meteo-${name}`); s = await settled(p, 'wall', 20000); await p.waitForTimeout(500);
    const clicked = (await p.evaluate(() => window.__clicked)).join();
    check(`a refusal answered with "subscribe or accept" ${what}: a wall`, s?.consent === 'wall' && clicked === (name === 'reload' ? '' : 'refuse'), `${clicked} ${s?.consent} ${s?.cmp}`); await p.close();
    if (name !== 'frame') continue;
    p = await ctx.newPage(); await p.goto(`http://${name}.meteo.test/meteo-${name}`); s = await settled(p, 'wall'); check('… and on the next visit nothing is pressed', s?.consent === 'wall' && !(await p.evaluate(() => window.__clicked)).length && await visible(p), `${s?.consent}`); await p.close();
  }
  // The box comes on the same page view, where the look at the middle of the page does not reach: in a frame of another site, in a corner,
  // or in a new frame of the tool that shows late.
  PAGES['/meteo-offer'] = doc(`${FR}<button data-role="pay">Je m'abonne</button><button data-role="accept">J'accepte les cookies</button>`);
  const put = (tag, css, more) => `ac.remove();setTimeout(()=>{const w=document.createElement('${tag}');w.setAttribute('data-box','');w.style.cssText='position:fixed;border:0;background:#fff;z-index:50;${css}';${more};document.body.append(w)},1300)`;
  // With the refuser on: its reader takes the look (off, only what lies over the middle is seen).
  const refuser = (on) => sw.evaluate(async (general) => { const { settings = {} } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: { ...settings, general } }); }, on);
  await refuser(true);
  for (const [name, then] of [['other', put('iframe', 'inset:0;width:100%;height:100%', "w.src='http://offer.tool.test/meteo-offer'")], ['corner', put('div', 'right:10px;bottom:90px;width:380px;height:200px', 'w.innerHTML=box')], ['again', put('iframe', 'right:10px;bottom:90px;width:400px;height:260px', 'w.srcdoc=box')]]) {
    PAGES[`/meteo-${name}`] = appconsent(then);
    p = await ctx.newPage(); await p.goto(`http://${name}.meteo.test/meteo-${name}`); s = await settled(p, 'wall', 20000); await p.waitForTimeout(500);
    check(`… and where the look at the middle does not reach (${name})`, s?.consent === 'wall' && (await p.evaluate(() => window.__clicked)).join() === 'refuse', `${await p.evaluate(() => window.__clicked)} ${s?.consent} ${s?.cmp}`); await p.close();
  }
  // The same tool on a site that lets one in after a refusal.
  PAGES['/meteo-fine'] = appconsent('ac.remove()');
  p = await ctx.newPage(); await p.goto('http://fine.meteo.test/meteo-fine'); s = await settled(p, 'done'); await p.waitForTimeout(8500); s = await state(p); check('… and without that box it stays refused', s?.consent === 'done', `${s?.consent}`); await p.close();
  await refuser(false);
  // A newsletter box after a refusal is no wall.
  PAGES['/letter'] = go(refuse, `document.querySelector('[data-box]')?.remove();setTimeout(()=>document.body.insertAdjacentHTML('beforeend','<div style="position:fixed;top:20%;left:20%;width:60%;height:60%;background:#fff;z-index:99"><p>Suscr\\xedbete a nuestro bolet\\xedn y recibe un 10 % de descuento. Pol\\xedtica de privacidad.</p><button>Suscribirme</button><button>Acepto</button></div>'),800)`);
  p = await ctx.newPage(); await p.goto('http://letter.pay.test/letter'); await settled(p, 'done'); await p.waitForTimeout(5500); s = await state(p); check('… but a newsletter box is no wall', s?.consent === 'done', `${s?.consent}`); await p.close();
}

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

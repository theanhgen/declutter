// The general refuser in the built extension, on made-up pages: who gets the last word (settings, sites, walls, rules),
// reloads, frames, banners that come back or do not go, and what the popup and chip say.
//   node build.mjs chrome && node test/general-flow.mjs [only the reader pages with this name]
import { LISTS } from './general/lists.mjs';
import { launch, reporter, setSettings, tabState } from './lib.mjs';
import { STATUS } from '../extension/lib.js';

const { results, check } = reporter();
const TEXT = 'We use cookies to improve your experience, analyse traffic and show personalised ads.';
const banner = (more = '') => `<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>
  <button data-role="accept">Accept all</button><button data-role="reject">Reject all</button>${more}</div>`;
const LOG = `<script>window.__clicked=[];document.addEventListener('click',(e)=>{const r=e.target.closest('[data-role]')?.dataset.role;if(r)__clicked.push(r);});</script>`;
const GO = `<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject],[data-role=accept]'))document.getElementById('b1')?.remove();});</script>`;
const page = (body) => `<!doctype html><title>t</title>${LOG}<h1>Page</h1>${'<p>Text of the page.</p>'.repeat(30)}${body}`;
const PAGES = {
  '/plain': page(banner() + GO),
  '/none': page(''),
  // Saves the answer and loads itself again, as many sites do.
  '/reload': page(`<script>if(!document.cookie.includes('choice='))document.write(${JSON.stringify(banner())});
    document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]')){document.cookie='choice=no;path=/';location.reload();}});</script>`),
  // Loads itself again and has forgotten the answer.
  '/forgets': page(`${banner()}<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]')){sessionStorage.n=1+Number(sessionStorage.n||0);location.reload();}});</script>`),
  '/dead': page(banner()), // the button does nothing
  '/pointer': page(`${banner()}<script>document.querySelector('[data-role=reject]').addEventListener('pointerdown',()=>document.getElementById('b1').remove());</script>`),
  '/hides': page(`${banner()}<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]'))document.getElementById('b1').style.transform='translateY(110%)';});</script>`),
  '/frame': page('<iframe id="b1" src="http://cmp.general.test/inner" style="position:fixed;bottom:0;left:0;width:100%;height:220px;border:0;z-index:99"></iframe><script>addEventListener("message",()=>document.getElementById("b1").remove())</script>'),
  '/inner': `<!doctype html>${LOG}<div><p>${TEXT}</p><button data-role="accept">Accept all</button><button data-role="reject">Reject all</button></div><script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]'))parent.postMessage('refused','*');});</script>`,
  '/onetrust': page(`<div id="onetrust-consent-sdk"><div id="onetrust-banner-sdk" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px"><p>${TEXT}</p><button id="onetrust-accept-btn-handler" data-role="accept">Accept all</button><button id="onetrust-reject-all-handler" data-role="reject">Reject all</button></div></div>
    <script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role]'))document.getElementById('onetrust-banner-sdk').remove();});</script>`),
};
// What the reader got wrong on live sites, each beside a real refusal it must find (or on a page with none).
const box = (inner, more = '') => page(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99">${inner}</div>${more}`);
const TEXTS = {
  en: TEXT, de: 'Wir verwenden Cookies, um Ihr Erlebnis zu verbessern, den Verkehr zu analysieren und personalisierte Werbung zu zeigen.',
  sl: 'Uporabljamo piškotke za analizo prometa in prikaz prilagojenih oglasov na tej spletni strani.', hu: 'Sütiket használunk a forgalom elemzésére és személyre szabott hirdetések megjelenítésére ezen a webhelyen.',
};
const b = (role, label, more = '') => `<button data-role="${role}" ${more}>${label}</button>`;
const SWITCHES = `<div id="b2" hidden><p>${TEXT}</p><p><label><input type="checkbox" checked disabled> Necessary</label></p>
  <p><label for="s1">Statistics</label><input type="checkbox" role="switch" id="s1" checked></p><p><label for="s2">Marketing</label><input type="checkbox" role="switch" id="s2" checked></p>
  ${b('row', 'Store and/or access information on a device')}${b('accept', 'Accept all')}${b('save', 'Save my choices')}</div>`;
const READER = {
  // <my-button>Reject all</my-button>: the word is outside, the button that is seen inside.
  slot: [box(`<cookie-box><p>${TEXT}</p><span slot="yes">Accept all</span><span slot="no">Reject all</span></cookie-box>`, `<script>
    const root=document.querySelector('cookie-box').attachShadow({mode:'open'});
    root.innerHTML='<div role="dialog" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><slot></slot><button id="y"><slot name="yes"></slot></button><button id="n"><slot name="no"></slot></button></div>';
    root.getElementById('y').onclick=()=>__clicked.push('accept');root.getElementById('n').onclick=()=>{__clicked.push('reject');document.getElementById('b1').remove();};</script>`), 'reject'],
  category: [box(`<p>${TEXTS.sl}</p>${b('category', 'Nekategorizirane')}${b('accept', 'Sprejmi vse')}`), ''],
  sentence: [box(`<h2>Wir verwenden Cookies</h2><p>${TEXTS.de}</p><p tabindex="0" data-role="sentence">Ihre Zustimmung können Sie jederzeit widerrufen</p>${b('accept', 'Alle akzeptieren')}`), ''],
  without: [box(`<p>${TEXTS.hu}</p>${b('accept', 'Összes elfogadása')}${b('reject', 'Folytatás a sütik elfogadása nélkül')}`, GO), 'reject'],
  purposes: [box(`<p>${TEXTS.de}</p><p><label><input type="checkbox" checked> Marketing</label></p>${b('row', 'Speichern von oder Zugriff auf Informationen auf einem Endgerät')}${b('row', '1. Információk mentése az eszközön')}${b('accept', 'Alle akzeptieren')}`), ''],
  switches: [box(`<div id="l1"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('settings', 'Settings')}</div>${SWITCHES}`, `<script>document.addEventListener('click',(e)=>{const r=e.target.dataset.role;
    if(r==='settings'){document.getElementById('l1').hidden=true;document.getElementById('b2').hidden=false;}
    if(r==='save'){__clicked.push('on:'+document.querySelectorAll('[role=switch]:checked').length);document.getElementById('b1').remove();}});</script>`), 'settings,save,on:0'],
};
// "Necessary, statistics and marketing" beside "only necessary", and beside "accept" with no refusal at all; in 34 languages.
for (const [lang, [and, need, stats, ads, odd, only]] of Object.entries(LISTS)) {
  const lists = [`${need}, ${stats} ${and} ${ads}`, `${ads} & ${need}`, `${need} + ${odd}`];
  READER[`list-${lang}`] = [box(`<p>${TEXT}</p>${lists.map((x) => b('list', x)).join('')}${b('reject', only)}`, GO), 'reject'];
  READER[`list-alone-${lang}`] = [box(`<p>${TEXT}</p>${lists.map((x) => b('list', x)).join('')}${b('accept', 'Accept all')}`, GO), ''];
}
// A newsletter popup over the whole page, the banner under it; ways to answer inside the sentence.
READER.under = [page(`<div style="position:fixed;bottom:0;left:0;right:0;z-index:99;background:#fff;padding:20px" id="b1"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('reject', 'Reject all')}</div><div style="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:999"><div style="margin:100px auto;width:500px;background:#fff;padding:30px"><h2>Join our newsletter</h2><p>10% off your first order.</p><input type="email">${b('news', 'Subscribe')}${b('news', 'No thanks')}</div></div>${GO}`), 'reject'];
READER['link-in-text'] = [box(`<p>${TEXT} You may <a href="#" data-role="reject">continue without accepting</a> or read more.</p>${b('accept', 'Accept')}`, GO), 'reject'];
// A subscription on offer beside a free refusal; an information link beside a refusal.
const OFFER = 'You can also take out an ad-free subscription for €3 per month.', TIED = 'Accept, or read without ads with a subscription for €3 per month.';
READER['free-offer'] = [box(`<p>${TEXT} ${OFFER}</p>${b('accept', 'Accept all')}${b('settings', 'Settings')}${b('reject', 'Reject all')}`, GO), 'reject'];
READER['free-without'] = [box(`<div><p>${TEXT}</p><p>${TIED}</p></div><div>${b('reject', 'Continue without accepting')}${b('accept', 'Accept all')}${b('pay', 'Subscribe')}</div>`, GO), 'reject'];
READER['info-link'] = [box(`<p>${TEXT} <a href="#" data-role="info">Learn how to reject all cookies</a> <a href="#" data-role="info">More information and options</a></p>${b('accept', 'Accept')}${b('reject', 'Decline')}`, GO), 'reject'];
READER['info-link-unknown'] = [box(`<p>${TEXT} <a href="#" data-role="info">More information and options</a></p>${b('accept', 'Accept')}${b('reject', 'Xyzzy')}`, GO), ''];
PAGES['/wall'] = box(`<p>${TEXT} ${TIED}</p>${b('accept', 'Accept all')}${b('pay', 'Subscribe')}`, GO);
// consentmanager.net's rule finds no button of its own here and hides the banner: it stays, as a wall.
PAGES['/hidden-wall'] = page(`<div id="cmpbox" role="dialog" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><p>${TEXT}</p><a class="cmpmore" href="#">Privacy center</a>${b('accept', 'Accept all')}${b('pay', 'Without ad tracking for 3.99 € / month')}</div></div>`);
PAGES['/to-wall'] = box(`<p>${TEXT}</p>${b('accept', 'Accept all')}${b('reject', 'Continue without accepting')}`, `<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]'))document.getElementById('b1').innerHTML=${JSON.stringify(`<p>${TEXT} ${TIED}</p>${b('accept', 'Accept all')}${b('pay', 'Subscribe')}`)};});</script>`);
// Found live on 26 December 2026 (docs/live/6-exam.md). Pay walls whose text has a link that refuses one partner.
const UTIQ = 'Nosotros y nuestros socios utilizamos cookies para mostrar publicidad personalizada y medir la audiencia. También usamos la tecnología Utiq; puedes <a data-role="utiq" href="javascript:void(__clicked.push(1))">rechazar Utiq ahora</a> cuando quieras.';
PAGES['/utiq'] = box(`<h2>Acepta y continúa</h2><p>${UTIQ}</p>${b('accept', 'Aceptar')}${b('pay', '<span>Rechazar y</span><br><span>Pagar 0.50€</span>')}`);
PAGES['/utiq-didomi'] = page(`<div id="didomi-host"><div id="didomi-notice" class="didomi-notice-banner" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><p>${UTIQ}</p>${b('pay', 'Rechazar y pagar')}${b('accept', 'Aceptar y cerrar')}</div></div></div>`);
// Refused in the settings: what is left there is a "confirm", or only more information.
const IAM = 'Ce site utilise des cookies pour améliorer votre expérience et réaliser des statistiques.', MORE = '<a data-role="info" href="#info">Pour en savoir plus</a>';
const iam = (after, more = '') => box(`<div id="l1"><p>${IAM} ${MORE}</p><button data-role="settings" onclick="l1.hidden=true;l2.hidden=false">Paramétrer les cookies</button>${b('accept', 'Accepter tous les cookies')}</div><div id="l2" hidden><p>Les cookies optionnels nous permettent de réaliser des statistiques. ${MORE}</p>${b('refuse', 'Refuser tous les cookies optionnels', `onclick="${after}"`)}${more}</div>`);
PAGES['/confirm'] = iam('', b('save', 'Confirmer mes choix', 'onclick="b1.remove()"'));
PAGES['/only-info'] = iam("l2.innerHTML='<p>Ce site utilise des cookies.</p><button data-role=info>Pour en savoir plus</button> <button data-role=accept>Tout accepter</button>'");
READER['script-link'] = [box(`<p>Nous utilisons des cookies pour mesurer l'audience et personnaliser la publicité.</p><a data-role="reject" href="javascript:refuseAll()">Tout refuser</a> <a data-role="accept" href="javascript:void(0)">Tout accepter</a>`, "<script>function refuseAll(){document.getElementById('b1').remove()}</script>"), 'reject'];
READER.anyone = [box(`<h3>Cookies, anyone?</h3><p>We use cookies to enhance your browsing experience and analyze our traffic. <a href="/privacy">Learn more</a>.</p>${b('reject', 'REJECT')}${b('accept', 'ACCEPT ALL')}`, GO), 'reject'];
READER['anyone-short'] = [box(`<p>Cookies, anyone? By clicking “Accept all”, you agree to the storing of cookies on your device to enhance site navigation, analyze site usage, and assist in our marketing efforts. Learn more.</p>${b('reject', 'REJECT')}${b('accept', 'ACCEPT ALL')}`, GO), 'reject'];
// Two rules whose refuse button is not on these banners.
PAGES['/rcb'] = page(`<div consent-skip-blocker="1" id="x1" data-bg="1"><dialog open style="position:fixed;bottom:0;margin:0;background:#fff;padding:20px;z-index:99"><div id="b1"><div><div><div><p>Nastavitve zasebnosti</p><p>Na naši spletni strani uporabljamo piškotke in podobne tehnologije ter obdelujemo vaše osebne podatke, npr. za prilagajanje vsebin in oglasov ali analizo prometa.</p></div><div><div><a data-role="accept" role="button" id="acc">Sprejmi vse</a><a data-role="reject" role="button" id="no">Nadaljuj brez soglasja</a></div></div></div></div></div></dialog></div>${GO}`);
PAGES['/amasty'] = page(`<div id="am-cookie-bar"><div x-ref="am-cookie-bar"><div id="b1" data-dialog-ref-name="am-cookie-bar" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>Използваме бисквитки, за да подобрим вашето изживяване и да анализираме трафика на сайта.</p>${b('accept', 'Съгласявам се')}${b('reject', 'Отказвам')}${b('settings', 'Настройки')}</div></div></div>${GO}`);
// A notice with nothing to refuse; TrustArc's rule, which does not wait for its press, on a banner that goes slowly.
PAGES['/notice'] = page(`<div id="cookieChoiceInfo" class="cookie-choices-info" style="position:fixed;top:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><span>See sait kasutab küpsiseid teenuste pakkumiseks ja liikluse analüüsimiseks.</span> <a href="#">LISATEAVE</a> <a data-role="ok" id="cookieChoiceDismiss" href="#">SAIN ARU</a></div></div>`);
PAGES['/notice-cross'] = page(`<div id="cookiesInfo" style="position:fixed;top:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1">Serwis wykorzystuje pliki cookies. <button data-role="close" id="closeCookies" onclick="document.getElementById('cookiesInfo').remove()">X</button></div></div>`);
PAGES['/trustarc'] = page(`<div id="truste-consent-track" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="truste-consent-content"><div id="b1"><p>${TEXT}</p><button id="truste-show-consent">Preferenze</button><button data-role="reject" id="truste-consent-required" onclick="setTimeout(()=>document.getElementById('truste-consent-track').remove(),1500)">Rifiuta tutti</button><button data-role="accept" id="truste-consent-button">Accetta tutti</button></div></div></div>`);
PAGES['/trustarc-late'] = PAGES['/trustarc'].replace('</body>', '') + `<script>{ const box = document.getElementById('truste-consent-content'), track = box.parentNode; box.remove(); track.style.display = 'none'; setTimeout(() => { track.append(box); track.style.display = ''; }, 1500); }</script>`;
// Found live on 26 December 2026 (docs/live/7-exam.md). A rule that only hides, on a box that offers a refusal, with a grey layer behind it.
const LOCKED = '<style>.modal-open{overflow:hidden}.modal-backdrop{position:fixed;inset:0;z-index:90;background:#000;opacity:.5}</style>';
const popup = (buttons, layerText = '') => page(`${LOCKED}<div id="cookie-popup" class="modal show" style="position:fixed;top:100px;left:200px;width:600px;background:#fff;padding:20px;z-index:99"><div id="b1"><p>Wir verwenden Cookies, um Inhalte und Anzeigen zu personalisieren und die Zugriffe auf unsere Website zu analysieren.</p>${buttons}</div></div><div class="modal-backdrop show">${layerText}</div><script>document.body.className='modal-open';const shut=()=>{document.getElementById('cookie-popup').remove();document.querySelector('.modal-backdrop').remove();document.body.className=''}</script>`);
PAGES['/cosmetic-refusal'] = popup(b('reject', 'Nur notwendige', 'onclick="shut()"') + b('accept', 'Alle akzeptieren', 'onclick="cookieOk()"'));
PAGES['/cosmetic-layer'] = popup(b('accept', 'Verstanden', 'onclick="cookieOk()"'));
PAGES['/notice-refusal'] = page(`<div id="cookiesInfo" style="position:fixed;top:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><p>Serwis wykorzystuje pliki cookies do analizy ruchu i personalizacji reklam.</p>${b('accept', 'Akceptuję wszystkie')}${b('reject', 'Odrzuć wszystkie')}<button data-role="close" id="closeCookies">X</button></div></div>${GO}`);
// The rule's press on the cross is optional: it says "done" whether or not it pressed.
PAGES['/optional-cross'] = page(`<div class="c-cookie-banner c-custom-sheet" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><p>We use cookies to analyse our traffic and to show you personalised advertising.</p>${b('accept', 'Accept all')}${b('reject', 'Reject all')}<button data-role="close" class="c-cookie-banner__close-button">X</button></div></div>${GO}`);
// Amasty (dilios.bg): the way to the switches is called "view the cookies".
const amPanel = `<div id="am" style="position:fixed;top:50px;left:50px;width:500px;background:#fff;z-index:1002;padding:20px" hidden><p>Използваме бисквитки за анализ и реклама.</p><label><input type="checkbox" checked disabled> Основни</label><label><input type="checkbox"> Реклама</label><label><input type="checkbox"> Анализ</label>${b('accept', 'Приеми всички')}${b('save', 'Запази избора', "onclick=\"am.remove();document.getElementById('b1').remove()\"")}</div>`;
READER['view-cookies'] = [box(`<p>Този сайт използва бисквитки, за да подобри работата си и да показва персонализирани реклами.</p><a href="/terms">ОБЩИ УСЛОВИЯ ЗА ПОЛЗВАНЕ</a>${b('accept', 'Съгласявам се')}<button data-role="settings" onclick="am.hidden=false">Преглед на бисквитките</button>`, amPanel), 'settings,save'];
READER['view-link'] = [box(`<p>We use cookies to analyse our traffic and to show you personalised advertising.</p>${b('accept', 'Accept all')}<a href="/cookies" data-role="info">View cookies</a>`), ''];
READER['view-goes'] = [box(`<p>We use cookies to analyse our traffic and to show you personalised advertising.</p>${b('accept', 'Accept all')}<button data-role="info" onclick="window.location.assign('/cookies')">View cookies</button>`), ''];
// The third exam (docs/live/9-exam.md).
READER['named-cookie-consent'] = [page(`<div id="cookieConsent" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><div id="l1"><p>Sīkdatnes. Lai šī vietne darbotos, tā izmanto obligāti nepieciešamās sīkdatnes.</p><button data-role="settings" onclick="l1.hidden=true;l2.hidden=false">Pielāgot</button>${b('accept', 'Piekrītu')}</div><div id="l2" hidden>${b('reject', 'Noraidīt visas')}${b('accept', 'Apstiprināt visas')}</div></div></div>${GO}`), 'settings,reject'];
READER['contract-terms'] = [page(`<div id="prePolicy" class="cookiePolicy" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><div id="l1"><p>Az Általános Szerződési Feltételek szerint az oldal sütiket használ a hirdetésekhez.</p><button data-role="settings" onclick="l1.hidden=true;l2.hidden=false">További beállítások</button>${b('accept', 'Minden elfogadom')}</div><div id="l2" hidden>${b('reject', 'Összes elutasítása')}${b('accept', 'Összes elfogadása')}</div></div></div>${GO}`), 'settings,reject'];
READER['wrong-letters'] = [page(`<div id="cm-cookie-banner" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><p>K\uFFFDyt\uFFFDmme ev\uFFFDsteit\uFFFD sivuston toiminnan varmistamiseen ja mainonnan kohdentamiseen.</p>${b('accept', 'Hyv\uFFFDksy')}${b('reject', 'Vain v\uFFFDltt\uFFFDm\uFFFDtt\uFFFDm\uFFFDt')}</div></div>${GO}`), 'reject'];
// Axeptio: the page itself presses something of its own while the rule waits for a button that never comes.
PAGES['/axeptio-slider'] = page(`<div id="box-1">Slide</div><div class="axeptio_mount" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div class="axeptio_widget" id="b1"><p>Nous utilisons des cookies pour mesurer l’audience et personnaliser la publicité.</p>${b('settings', 'Je choisis')}${b('accept', "J'accepte")}${b('reject', 'Continuer sans accepter')}</div></div><script>setInterval(()=>document.getElementById('box-1').click(),300)</script>${GO}`);
// The rule presses something that is no answer and does nothing, then fails.
PAGES['/dud'] = page(`<div class="cookie-consent-banner" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><p>${TEXT}</p><i id="FormCookieConsentAll"></i><button class="btn-cookie-consent-settings" data-role="dud">Example Ltd</button>${b('accept', 'Accept all')}${b('reject', 'Continue without accepting')}</div></div>${GO}`);
// Complianz with one button to see and a "refuse" that is not shown: pressed, and the box stayed.
PAGES['/complianz-hidden'] = page(`<div role="dialog" aria-describedby="cookieconsent:desc" class="cc-window cc-type-info" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><span id="cookieconsent:desc">Acest site folosește cookie-uri pentru a vă oferi cea mai bună experiență.</span><div class="cc-compliance"><a role="button" class="cc-btn cc-deny" style="display:none">Refuz</a><a role="button" class="cc-btn cc-dismiss" data-role="accept">Am înțeles!</a></div></div></div>`);
// OneTrust: what stands before the press, and what the refusal stores.
const groups = (before, after) => page(`<script>document.cookie='OptanonConsent=groups=${before}; path=/'</script><div id="onetrust-consent-sdk"><div id="onetrust-banner-sdk" role="dialog" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><p>${TEXT}</p><button id="onetrust-accept-btn-handler" data-role="accept">Accept all</button><button id="onetrust-reject-all-handler" data-role="reject">Reject all</button></div></div></div><script>document.getElementById('onetrust-reject-all-handler').onclick=()=>{document.cookie='OptanonConsent=groups=${after}; path=/';document.getElementById('onetrust-consent-sdk').remove()}</script>`);
PAGES['/groups-fixed'] = groups('C0001:1,C0002:1,C0003:1,C0004:0,C0005:0', 'C0001:1,C0002:1,C0003:1,C0004:0,C0005:0');
PAGES['/groups-optout'] = groups('C0001:1,C0002:1,C0003:1,C0004:1,C0005:1', 'C0001:1,C0002:1,C0003:1,C0004:1,C0005:1');
PAGES['/groups-yes'] = groups('C0001:1,C0002:0,C0003:0,C0004:0,C0005:0', 'C0001:1,C0002:1,C0003:1,C0004:0,C0005:0');
READER.primat = [page(`<aside class="cookie-bar" id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>K snědku sice nejsme, ale pokud nás povolíš, pomůžeme ti s lepším nakupováním.</p>${b('reject', 'Ne, díky')}${b('settings', 'Nastavit')}${b('accept', 'Povolit vše')}</aside>${GO}`), 'reject'];
READER['info-button'] = [box(`<p>Ce site utilise des cookies pour améliorer votre expérience.</p>${b('accept', "J'accepte les cookies")}${b('info', 'Pour en savoir plus')}`), ''];
// Switches a framework draws anew a moment after the click.
const LATE = `<script>for(const s of document.querySelectorAll('[role=switch]'))s.onclick=()=>{const on=s.getAttribute('aria-checked')!=='true';setTimeout(()=>s.setAttribute('aria-checked',on),60)};
const save=()=>{if([...document.querySelectorAll('[role=switch]:not([aria-disabled])')].every(s=>s.getAttribute('aria-checked')==='false'))document.getElementById('b1').remove()}</script>`;
const sw1 = (l, more = '') => `<div><button role="switch" aria-checked="true" aria-label="${l}" ${more} style="width:40px;height:20px"></button> ${l}</div>`;
PAGES['/late-switches'] = box(`<form class="cookie-agreement" onsubmit="return false"><div id="l1"><p>Šioje svetainėje naudojami slapukai, kad galėtume analizuoti lankomumą ir teikti rinkodaros pasiūlymus.</p>${b('accept', 'PATVIRTINTI VISUS SLAPUKUS')}<button data-role="settings" onclick="l1.hidden=true;l2.hidden=false">PASIRINKTI SLAPUKUS</button></div><div id="l2" hidden>${sw1('Būtinieji slapukai', 'aria-disabled="true"')}${sw1('Statistiniai slapukai')}${sw1('Rinkodaros slapukai')}${b('save', 'PATVIRTINTI PASIRINKTUS SLAPUKUS', 'onclick="save()"')}${b('accept', 'PATVIRTINTI VISUS SLAPUKUS')}</div></form>`, LATE);
// The library's settings button (ibiblioteka.lt): a click alone does nothing, a mouse opens the panel.
PAGES['/mouse-only'] = PAGES['/late-switches'].replace('onclick="l1.hidden=true;l2.hidden=false">PASIRINKTI SLAPUKUS<', '><span onmousedown="l1.hidden=true;l2.hidden=false">PASIRINKTI SLAPUKUS</span><');
PAGES['/opens-elsewhere'] = PAGES['/late-switches'].replace('onclick="l1.hidden=true;l2.hidden=false"', `onclick="this.classList.toggle('active')"`);
// Real Cookie Banner as it comes: buttons in a footer that sticks to the box, with the plugin's own name under them.
PAGES['/rcb-sticky'] = page(`<div consent-skip-blocker="1" id="x1" data-bg="1" style="position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.38)"><dialog open style="position:static;width:520px;margin:auto;padding:0;border:0"><div><div id="b1"><div style="max-height:600px;overflow:auto"><div style="position:sticky;top:0;background:#fff">Nastavitve zasebnosti</div><div><p>Na naši spletni strani uporabljamo piškotke in podobne tehnologije ter obdelujemo vaše osebne podatke (npr. IP naslov), na primer za prilagajanje vsebine in oglasov, integracijo medijev tretjih ponudnikov ali analizo prometa na naši spletni strani. Te podatke delimo s tretjimi osebami, ki jih imenujemo v nastavitvah zasebnosti.</p><p>Imate pravico, da ne privolite ter da privolitev pozneje spremenite ali prekličete. Ste mlajši od 16 let? Potem ne morete privoliti v izbirne storitve.</p></div><div style="position:sticky;bottom:0;background:#fff;z-index:1"><div><a data-role="accept" role="button" id="acc">Sprejmi vse</a><br><a data-role="reject" role="button"><span>Nadaljujte brez soglasja</span></a><br><a data-role="settings" role="button">Individualno nastavite nastavitve zasebnosti</a></div><div><a href="/p">Politika zasebnosti</a> • <a href="https://devowl.io/x">WordPress Cookie Plugin by Real Cookie Banner</a></div></div></div></div></div></dialog></div>${GO}`);
// The page stores a yes whatever is pressed: never "refused".
const STORES = {
  onetrust: "document.cookie='OptanonConsent='+encodeURIComponent('groups=C0001:1,C0002:1,C0003:1,C0004:1')+';path=/'", cookiebot: "document.cookie='CookieConsent='+encodeURIComponent('{necessary:true,preferences:true,statistics:true,marketing:true}')+';path=/'",
  storage: "localStorage.setItem('site_consent',JSON.stringify({necessary:true,analytics:true,marketing:true}))", late: "setTimeout(()=>localStorage.setItem('site_consent',JSON.stringify({necessary:true,marketing:true})),2500)",
  consentmode: "const g=(x)=>{new Image().src='http://ads.general.test/g/collect?v=2&gcs='+x};g('G100');setTimeout(()=>g('G111'),1500)",
  'consentmode-always': "const g=()=>{new Image().src='http://ads.general.test/g/collect?v=2&gcs=G111'};g();setTimeout(g,1300);setTimeout(g,2900)", // preisgrube.de: never a no
  'consentmode-late': "setTimeout(()=>{new Image().src='http://ads.general.test/g/collect?v=2&gcs=G111'},2900)",
};
for (const [name, js] of Object.entries(STORES)) PAGES[`/stores-${name}`] = page(`${banner()}<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]')){${js};document.getElementById('b1').remove();}});</script>`);
// Requests with a yes that were on their way when the page heard "no" (pt.comprainformada.pt), or that a no follows.
const HITS = { queued: "setTimeout(()=>g('G111'),1300)", corrected: "setTimeout(()=>g('G111'),1300);setTimeout(()=>g('G100'),2800)" };
for (const [name, js] of Object.entries(HITS)) PAGES[`/hits-${name}`] = page(`${banner()}<script>const g=(x)=>{new Image().src='http://ads.general.test/g/collect?v=2&gcs='+x};g('G111');document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]')){document.getElementById('b1').remove();${js}}});</script>`);
PAGES['/stores-no'] = page(`${banner()}<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]')){document.cookie='OptanonConsent='+encodeURIComponent('groups=C0001:1,C0002:0,C0003:0,C0004:0')+';path=/';localStorage.setItem('site_consent',JSON.stringify({necessary:true,analytics:false}));document.getElementById('b1').remove();}});</script>`);
// Rules that know the tool and give up. Didomi's asks the page's own function, which is not there; OneTrust's has no refusal
// to press on this banner; on the last ones the rule only opened the settings, did press, or it is a pay wall.
const didomi = (buttons, text = TEXT) => page(`<div id="didomi-host"><div id="b1"><div id="didomi-notice" class="didomi-notice-banner" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${text}</p>${buttons}</div></div></div>${GO}`);
PAGES['/gaveup'] = didomi(`${b('accept', 'Accept all')}${b('reject', 'Reject all')}`);
PAGES['/gaveup-wall'] = didomi(`${b('accept', 'Accept all')}${b('pay', 'Subscribe for €3 per month')}`);
PAGES['/rulepressed'] = page(`<div id="cookieConsentWidgetDiv"><div class="cookie-banner" id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('accept', 'Accept all')}<button data-role="reject" id="banner-cookie-consent-reject-all">Reject all</button></div></div>`);
PAGES['/rule-yes'] = page(`<div id="cookieConsentWidgetDiv"><div class="cookie-banner" id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('accept', 'Accept all')}<button data-role="reject" id="banner-cookie-consent-reject-all">Reject all</button></div></div><script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]')){${STORES.onetrust};document.getElementById('b1').remove();}});</script>`);
PAGES['/pressed'] = page(`<div id="b1"><div id="CookieBanner"><div id="onetrust-banner-sdk" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('accept', 'Accept all')}<button data-role="settings" id="onetrust-pc-btn-handler">Settings</button>${b('reject', 'Reject all')}</div></div></div>${GO}`);
// The live recheck after the third exam. "Află mai multe" (learn more) was read as "no": agentii.getsbet.ro.
const LEARN = (label, yes, text, role = 'info') => page(`<div role="dialog" aria-label="cookieconsent" class="cc-window cc-banner cc-type-info cc-theme-classic cc-bottom" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><span id="cookieconsent:desc" class="cc-message">${text} <a aria-label="learn more about cookies" role="button" tabindex="0" class="cc-link" data-role="${role}" href="#">${label}</a></span><div class="cc-compliance"><a aria-label="dismiss cookie message" role="button" tabindex="0" class="cc-btn cc-dismiss" data-role="accept">${yes}</a></div></div></div>`);
READER['learn-more-ro'] = [LEARN('Află mai multe', 'Am înțeles!', 'Acest site folosește cookie-uri pentru a vă oferi cea mai bună experiență, pentru analiză și reclame personalizate.'), ''];
READER['learn-more-refusing'] = [LEARN('En savoir plus sur le refus des cookies', 'J’ai compris', 'Nous utilisons des cookies pour améliorer votre expérience, mesurer l’audience et afficher des publicités personnalisées.'), ''];
// Buttons that are DIVs, in a box whose name has "button" in it too (averto.lv): each is read alone, and the sentence beside them is none.
const divButton = (role, cls, label, more = '') => `<div class="col-12 col-md-4"><div class="${cls} button btn" data-role="${role}" tabindex="0" ${more}>${label}</div></div>`;
const averto = (inner) => page(`<div id="cookieConsent" class="cookieBackground" style="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99"><div class="cookie-wrapper" id="b1" style="position:absolute;bottom:0;left:0;right:0;background:#fff;padding:20px"><h2>Sīkdatnes</h2><div class="cookie-info-text"><p>Lai šī tīmekļvietne darbotos, tā izmanto obligāti nepieciešamās sīkdatnes. Ar Jūsu piekrišanu papildus šajā vietnē var tikt izmantotas statistikas un mārketinga sīkdatnes.</p></div><div class="button-info-text">Ja piekrītat šo papildu sīkdatņu izmantošanai, lūdzu, atzīmējiet savu izvēli:</div>${inner}</div></div>${GO}`);
const avertoRow = (more) => `<div class="cookie-adjust-buttons-wrapper row" id="l1">${divButton('settings', 'cookie-adjust', 'Pielāgot', more)}${divButton('accept', 'cookie-accept-all', 'Piekrītu')}</div>`;
READER['div-buttons'] = [averto(`${avertoRow('onclick="l1.hidden=true;l2.hidden=false"')}<div class="cookie-adjust-wrapper" id="l2" hidden><label><input type="checkbox"> Statistikas sīkdatnes</label><label><input type="checkbox"> Mārketinga sīkdatnes</label>${divButton('save', 'cookie-accept', 'Apstiprināt atzīmētās', 'onclick="b1.remove()"')}</div>`), 'settings,save'];
// averto.lv's own switches are buttons without a word that say nothing of on or off: nothing is saved there.
READER['div-buttons-unknown'] = [averto(`${avertoRow('onclick="l1.hidden=true;l2.hidden=false"')}<div class="cookie-adjust-wrapper" id="l2" hidden><div><button class="cookie-group-toggle-btn statistics" data-role="switch"></button><div>Statistikas sīkdatnes</div></div><div><button class="cookie-group-toggle-btn social-media" data-role="switch"></button><div>Sociālo mediju sīkdatnes</div></div>${divButton('save', 'cookie-accept', 'Apstiprināt atzīmētās')}</div>`), 'settings'];
READER['div-buttons-refuse'] = [page(`<div id="prePolicy" class="cookiePolicy" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><p>Weboldalunk sütiket (cookie-kat) használ a felhasználói élmény javítása, statisztika és személyre szabott hirdetések érdekében.</p><div class="policy-buttons" tabindex="0"><span class="btn" data-role="reject">Elutasítom</span> <span class="btn" data-role="accept">Mindet elfogadom</span></div></div></div>${GO}`), 'reject'];
// The fourth exam (docs/live/10-exam.md). A newsletter pop-up with a price is no pay wall, alone or over a banner (kavehome.mt).
const LETTER = (more = '') => `<div class="needsclick" style="position:fixed;top:0;left:0;right:0;height:300px;z-index:999;background:#fff"><p>Subscribe to our newsletter. Be the first to hear about new collections. If you subscribe now, you'll get €20 off your first purchase over €200.</p><input type="email" placeholder="Email">${b('other', 'Continue')}${b('other', 'No, thanks')}<label><input type="checkbox"> I accept the <a href="/privacy">Privacy Policy</a></label></div>${more}`;
PAGES['/letter'] = page(LETTER());
READER['letter-over-banner'] = [page(LETTER(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('reject', 'Reject all')}</div>`) + GO), 'reject'];
// "I do not agree / I agree", and little else (tavasriepas.lv).
READER['agree-or-not'] = [page(`<div style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><div><b>Sīkdatnes</b><br>Mēs izmantojam sīkdatnes un pārlūka datus, lai vietne darbotos pareizi, atcerētos jūsu iestatījumus (grozu, valodu, pieteikšanos kontā). Nospiežot „Piekrītu“, jūs piekrītat <a href="/politika">sīkdatņu politikai</a>.</div><div>${b('reject', 'Nepiekrītu')}${b('accept', 'Piekrītu')}</div></div></div>${GO}`), 'reject'];
READER['agree-or-not-shop'] = [READER['agree-or-not'][0].replace('kontā).', 'kontā) un nodrošinātu pasūtījumu noformēšanu un piegādi.'), 'reject'];
// … and the same two buttons under something else that mentions cookies.
for (const [name, head, text] of [['orders', 'Your cookies', 'We use our website to take cookie orders. Our cookies are baked with butter. By clicking agree you place the order.'], ['nuts', 'Cookies', 'We use nuts in our cookies. This website cannot guarantee that a cookie is free of nuts.'], ['fee', 'Your order', 'Do you agree to the delivery fee? We use cookies on this website to remember your order.'],
  ['terms', 'Terms of sale', 'Please read our terms. We use cookies on this website to keep your basket.'], ['delete', 'Cookies', 'We use cookies on this website to keep you logged in. Do you agree to delete your account?']]) READER[`agree-${name}`] = [page(`<div style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div id="b1"><h3>${head}</h3><p>${text}</p>${b('other', 'I do not agree')}${b('other', 'I agree')}</div></div>`), ''];
// The fifth exam (docs/live/12-exam.md). www.money.pl: the first refusal is only the first step, then it is "pay or accept".
const PL = 'Cenimy Twoją prywatność. Kliknij „AKCEPTUJĘ I PRZECHODZĘ DO SERWISU”, aby wyrazić zgodę na korzystanie z plików cookie i przetwarzanie danych osobowych przez nas i naszych partnerów w celu personalizacji reklam i pomiaru ich wydajności.';
const PAYNOW = `<p>Odrzucam zgody i płacę od 5,75 do 7,50 zł / miesiąc. Serwis finansuje się z reklam, dlatego prosimy o zgodę albo opłatę.</p>${b('pay', 'Nadal odrzucam, chcę zapłacić')}${b('accept', 'Nie chcę płacić, jednak akceptuję zgody')}`;
const twoStep = (buttons) => page(`<div role="dialog" style="position:fixed;top:80px;left:200px;width:700px;background:#fff;padding:20px;z-index:99"><div id="b1"><div id="l1"><p>${PL}</p>${buttons}</div><div id="l2" hidden>${PAYNOW}</div></div></div><script>function next(){l1.hidden=true;l2.hidden=false}</script>`);
const YES_PL = b('accept', 'AKCEPTUJĘ I PRZECHODZĘ DO SERWISU');
READER['refuse-learn-more'] = [twoStep(b('reject', 'Odrzucam i chcę dowiedzieć się więcej', 'onclick="next()"') + YES_PL), ''];
PAGES['/to-pay'] = twoStep(b('reject', 'Odrzucam', 'onclick="next()"') + YES_PL);
PAGES['/to-pay-settings'] = twoStep(b('settings', 'Ustawienia', 'onclick="next()"') + YES_PL);
PAGES['/to-pay-now'] = page(`<div role="dialog" style="position:fixed;top:80px;left:200px;width:700px;background:#fff;padding:20px;z-index:99"><p>${PL}</p>${PAYNOW}</div>`);
PAGES['/to-pay-reload'] = twoStep(b('reject', 'Odrzucam', `onclick="sessionStorage.paid=1;location.reload()"`) + YES_PL).replace('<script>function', '<script>if(sessionStorage.paid)addEventListener("DOMContentLoaded",()=>next());function');
// Refused on the first page; what the next one tells Google: yes (www.shl.se), both (netkazan.hu), no, or nothing.
const NEXT = { yes: ['G111'], both: ['G100', 'G111'], no: ['G100'], nothing: [], flips: ['G100/0', 'G111/0'] }; // flips: the same tag, no and then yes
const nextPage = (hits, html) => html.replace('<h1>', `<h1></h1><script>if(sessionStorage.no){addEventListener('DOMContentLoaded',()=>{document.querySelectorAll('#b1,#onetrust-consent-sdk').forEach((x)=>x.remove());${hits.map((g, n) => `setTimeout(()=>{new Image().src='http://ads.general.test/g/collect?v=2&tid=G-${g.split('/')[1] ?? n}&gcs=${g.split('/')[0]}'},${1500 + n * 500})`).join(';')}})}else document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]'))sessionStorage.no=1},true)</script><h1>`);
for (const [name, hits] of Object.entries(NEXT)) { PAGES[`/next-${name}`] = nextPage(hits, page(`${banner()}${GO}`)); PAGES[`/next-rule-${name}`] = nextPage(hits, PAGES['/onetrust']); }
// skillspass.org.mt (gdprcookienotice): the answer is stored, but neither the dialog nor the bar goes away.
const notice = (stored) => page(`<div class="gdprcookienotice" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('settings', 'Cookie settings', 'onclick="gm.hidden=false"')}${b('accept', 'Accept cookies')}</div>
  <div id="gm" hidden class="gdprcookienotice-modal" role="dialog" style="position:fixed;top:60px;left:300px;width:600px;background:#fff;padding:20px;z-index:100"><h2>Cookie settings</h2><p>Choose which cookies we may use on this site.</p>${['Performance cookies', 'Analytics cookies', 'Marketing cookies'].map((x) => `<label style="display:block"><input type="checkbox"> ${x}</label>`).join('')}${b('save', 'Save settings', `onclick="${stored}"`)}</div>`);
const KEEP = (v) => `document.cookie='gdprcookienotice='+encodeURIComponent(JSON.stringify(${v}))+';path=/'`;
PAGES['/leftover'] = notice(KEEP('{necessary:true,performance:false,analytics:false,marketing:false}'));
PAGES['/leftover-not'] = notice(KEEP('{necessary:true,performance:false,analytics:true,marketing:false}'));
PAGES['/leftover-none'] = notice('');
// The misses of the fifth exam: what each is, and what must not be pressed beside it.
const low = (html) => page(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99">${html}</div>${GO}`);
const DE = '<h3>Diese Webseite verwendet Cookies</h3><p>Wir verwenden Cookies, um Inhalte und Anzeigen zu personalisieren und die Zugriffe auf unsere Website zu analysieren.</p>', SEL = b('reject', 'Auswahl erlauben');
const CZ = 'Tento web používá soubory cookie k poskytování služeb, personalizaci reklam a analýze návštěvnosti.', OK = b('accept', 'ROZUMÍM');
Object.assign(READER, {
  'exam5-only-necessary-box': [low(`${DE}<label><input type="checkbox" checked disabled> Notwendig</label>${SEL}`), 'reject'],
  'exam5-only-necessary-box-marketing-locked': [low(`${DE}<label><input type="checkbox" checked disabled> Notwendig</label><label><input type="checkbox" checked disabled> Marketing</label>${SEL}`), ''],
  'exam5-only-necessary-box-none': [low(`${DE}${SEL}`), ''],
  'exam5-refuse-here': [low(`<p>${CZ} Souhlas můžete odmítnout <a href="#" data-role="reject">zde</a>.</p>${OK}`), 'reject'],
  'exam5-refuse-here-settings': [low(`<p>${CZ} Souhlas můžete odmítnout <a href="#" data-role="no">zde</a>.</p>${OK}${b('settings', 'Nastavení', 'onclick="l2.hidden=false"')}<div id="l2" hidden>${b('reject', 'Odmítnout vše')}</div>`), 'settings,reject'], // the settings are the surer way
  'exam5-refuse-here-address': [low(`<p>${CZ} Souhlas můžete odmítnout <a href="/odmitnout-cookies" data-role="reject" onclick="event.preventDefault()">zde</a>. Více <a href="/zasady" data-role="no">zde</a>.</p>${OK}`), 'reject'],
  'exam5-refuse-here-elsewhere': [low(`<p>${CZ} Souhlas můžete odmítnout <a href="https://tool.example/opt-out" data-role="no">zde</a>.</p>${OK}`), ''],
  'exam5-refuse-here-policy': [low(`<p>${CZ} Jak můžete cookies odmítnout, se dozvíte <a href="#" data-role="no">zde</a>.</p>${OK}`), ''],
  'exam5-latvian-allow-all': [low(`<p>Mēs izmantojam sīkdatnes, lai uzlabotu vietnes darbību un analizētu apmeklējumu.</p>${b('accept', 'Atļaut visu')}<a href="/privatums">Konfidencialitātes politika</a>${b('settings', 'Papildu iestatījumi', 'onclick="l2.hidden=false"')}<div id="l2" hidden>${b('reject', 'Noraidīt visu')}</div>`), 'settings,reject'],
  'exam5-latvian-experience': [low(`<p>Mūsu interneta veikals izmanto sīkdatnes, lai nodrošinātu Jums labāku iepirkšanās pieredzi.</p>${b('accept', 'Atļaut visu')}<a href="/privatums">Konfidencialitātes politika</a>${b('settings', 'Papildu iestatījumi', 'onclick="l2.hidden=false"')}<div id="l2" hidden>${b('reject', 'Noraidīt visu')}</div>`), 'settings,reject'],
  'exam5-french-links': [low(`<p>Nous utilisons des cookies pour réaliser des statistiques de visites. <a href="/mentions">En savoir plus</a></p>${b('accept', "J'accepte")} <a href="#" data-role="settings" onclick="l2.hidden=false">Paramétrer vos cookies</a><div id="l2" hidden>${b('reject', 'Tout refuser')}</div>`), 'settings,reject'],
});
// The recheck of the fifth exam. www.money.pl, pudelek.pl as they are: no word about paying; the refusal "wants to know more", only the
// accept goes to the site, and a link in the text opens a second screen with the same pair.
const PAIR1 = b('no', 'Odrzucam i chcę dowiedzieć się więcej', 'onclick="next()"') + YES_PL;
const wp = (first, second) => page(`<div role="dialog" id="b1" style="position:fixed;top:80px;left:200px;width:700px;background:#fff;padding:20px;z-index:99"><div id="l1"><p>${PL} Możesz też przejść do <a href="#" data-role="settings" onclick="next();return false">ustawień zaawansowanych</a>.</p>${first}</div><div id="l2" hidden><p>Ustawienia zaawansowane. Wybierz, na które pliki cookie się zgadzasz.</p>${second}</div></div><script>function next(){l1.hidden=true;l2.hidden=false}</script>`);
const PAIR2 = b('no', 'Zapisuję i chcę dowiedzieć się więcej') + b('accept', 'Włączam wszystko, przechodzę do serwisu');
READER['pair-learn-or-enter'] = [wp(PAIR1, PAIR2), ''];
// Live there is no link: a <b> and spans with role="button" inside the sentence. The same pair with settings as a button of their own is no wall.
const wpLive = (more = '') => page(`<div role="dialog" id="b1" style="position:fixed;top:80px;left:200px;width:700px;background:#fff;padding:20px;z-index:99"><div id="l1"><div><p>${PL} Możesz też przejść do <b style="cursor:pointer" data-role="settings" onclick="next()">ustawień zaawansowanych</b>. Zgodę wycofasz w <span role="button" tabindex="0" style="cursor:pointer" data-role="settings" onclick="next()">ustawieniach zaawansowanych</span> w dowolnym momencie.</p></div><div>${PAIR1}${more}</div></div><div id="l2" hidden><p>Ustawienia zaawansowane. Wybierz, na które pliki cookie się zgadzasz.</p>${more ? b('reject', 'Odrzuć wszystkie', 'onclick="b1.remove()"') : PAIR2}</div></div><script>function next(){l1.hidden=true;l2.hidden=false}</script>`);
READER['pair-words-in-text'] = [wpLive(), ''];
READER['pair-settings-button'] = [wpLive(b('settings', 'Ustawienia zaawansowane', 'onclick="next()"')), 'settings,reject'];
PAGES['/pair-live'] = wpLive();
READER['pair-with-refusal'] = [low(`<p>${TEXT}</p>${b('no', 'Refuse and find out more about cookies')}${b('accept', 'Accept and continue')}${b('reject', 'Reject all')}`), 'reject'];
READER['pair-refuse-continue'] = [low(`<p>${TEXT}</p>${b('reject', 'Refuse and continue')}${b('accept', 'Accept and continue')}`), 'reject'];
PAGES['/pair'] = wp(PAIR1, PAIR2);
// Settings that hold no answer: put away again, and not opened on the next visit. How they are drawn: a class, a box of its own on a grey
// layer, a "back" button, a banner drawn anew with a cross.
const NOANSWER = '<h2>Cookie settings</h2><p>Our partners use cookies for advertising. Write to us to change them.</p>';
const FIRST = `<p>${TEXT}</p>${b('settings', 'Cookie settings', 'id="open"')}${b('accept', 'Accept all')}`;
const stuck = (html, js) => page(`<style>.panel{display:none;position:fixed;top:60px;left:300px;width:600px;background:#fff;padding:20px;z-index:101}.open .panel{display:block}.layer{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:100}</style><div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99">${html}</div><script>document.addEventListener('click',(e)=>{const t=e.target;${js}})</script>`);
PAGES['/stuck-class'] = stuck(`<div id="l1">${FIRST}</div><div class="panel">${NOANSWER}</div>`, "if(t.id==='open'){b1.classList.add('open');document.body.classList.add('modal-open');}");
PAGES['/stuck-box'] = stuck(FIRST, `if(t.id==='open'){document.body.insertAdjacentHTML('beforeend',${JSON.stringify(`<div class="layer"></div><div class="panel" style="display:block" role="dialog">${NOANSWER}</div>`).replace(/<\//g, '<\\/')});}`);
PAGES['/stuck-back'] = stuck(`<div id="l1">${FIRST}</div><div id="l2" hidden>${NOANSWER}${b('back', 'Back', 'id="back"')}</div>`, "if(t.id==='open'){l1.hidden=true;l2.hidden=false}if(t.id==='back'){l1.hidden=false;l2.hidden=true}");
PAGES['/stuck-anew'] = stuck(FIRST, `const f=${JSON.stringify(FIRST).replace(/<\//g, '<\\/')};if(t.id==='open')b1.innerHTML=${JSON.stringify(`${NOANSWER}${b('cross', 'Close', 'id="x"')}`).replace(/<\//g, '<\\/')};if(t.id==='x')b1.innerHTML=f;`);
// ck-sportcenter.lu: the switch is not to be seen and says nothing itself. e-latts.lv: the button's words are drawn by the style. chapier.lu.
const unseen = (on) => low(`${DE}<div><div><div><div><div><div><input type="checkbox" ${on} name="cookies_group_1" style="display:none"><i></i></div></div></div></div></div></div><span>Notwendig</span>${SEL}`);
READER['unseen-switch-off'] = [unseen(''), 'reject'];
READER['unseen-switch-on'] = [unseen('checked'), ''];
READER['words-by-style'] = [page(`<style>.-iExpand::before{content:attr(default)}.open .-iExpand::before{content:attr(expanded)}.more{display:none}.open .more{display:block}</style><div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>Mēs izmantojam sīkdatnes, lai uzlabotu vietnes darbību un analizētu apmeklējumu.</p>
  <div class="more"><label><input type="checkbox" name="consent_marketing" checked> Mārketinga</label><label><input type="checkbox" name="consent_functional" checked> Funkcionālās</label><label><input type="checkbox" name="consent_required" checked> Nepieciešamās</label></div>
  <button data-role="settings" default="Papildu iestatījumi" expanded="Mazāk iestatījumu" class="SB -iExpand" onclick="b1.classList.toggle('open')"></button><footer><button class="more" id="keep">Saglabāt</button>${b('accept', 'Atļaut visu')}</footer></div>
  <script>keep.onclick=()=>{__clicked.push('save:'+[...document.querySelectorAll('input:checked')].map((x)=>x.name));b1.remove()}</script>${GO}`), 'settings,save:consent_required'];
READER['links-elsewhere'] = [low(`<p>Nous utilisons des cookies pour réaliser des statistiques de visites. <a href="/mentions" data-role="no">En savoir plus</a> <a href="/cookies" data-role="no">Paramétrer vos cookies</a></p>${b('accept', "J'accepte")}`), ''];
// What a page sells in its own text is no wall and hides no banner (gameforge, testsieger, autohero, oko.press). A separate consent page is one.
const LONG = `<p>${'Lorem ipsum dolor sit amet consectetur adipiscing elit. '.repeat(20)}</p>`;
const SELLS = {
  shop: `<div id="root"><header><a href="#">Shop</a></header><section><h2>Game of the week</h2><p>19,99 € per month</p><button>BUY KEY 19,99 €</button><button>Accept invite</button></section><p>Newsletter and cookies: we and our partners process your data.</p>${LONG}</div>`,
  shelf: `<div class="layout"><h2>Direkt kaufen: Deals ohne Umweg</h2><p>Testsieger zum besten Preis, 49,99 €. Mit Klick akzeptieren Sie Cookies unserer Partner. Datenschutz.</p><button>Jetzt kaufen</button><button>OK</button></div>${LONG}`,
  login: `<div class="layout"><h1>Anmelden</h1><nav><a href="#">Auto kaufen</a></nav><form onsubmit="return false"><input type="email"><button>Zustimmen und weiter</button></form><p>Mit deiner Anmeldung akzeptierst du unsere AGB und unsere Datenschutzerklärung zu Cookies. Ab 99 € im Monat.</p></div>${LONG}`,
  support: `<section style="padding:20px"><h2>Rozpocznij subskrypcję i wesprzyj niezależne dziennikarstwo</h2><p>Wspieraj nas 20 zł miesięcznie. Zapoznaj się z polityką prywatności i plików cookies.</p><button>Rozpocznij subskrypcję</button><button>Akceptuję i wspieram</button></section>${LONG}`,
};
const bareDoc = (body) => `<!doctype html><title>t</title>${LOG}${body}`;
for (const [k, html] of Object.entries(SELLS)) {
  READER[`sells-${k}`] = [bareDoc(html), ''];
  READER[`sells-${k}-banner`] = [bareDoc(`${html}${banner()}${GO}`), 'reject'];
}
const OWN_WALL = `<h1>Mit Werbung weiterlesen</h1><p>Besuchen Sie uns wie gewohnt mit Werbung und Tracking. Dafür verwenden wir und unsere Partner Cookies. Oder lesen Sie werbefrei für 4,99 € im Monat.</p>${b('accept', 'Akzeptieren und weiter')}${b('pay', 'Ablehnen und abonnieren')}`;
READER['wall-page-of-its-own'] = [bareDoc(`<header><b>Logo</b></header><main><div class="box">${OWN_WALL}</div></main><footer><a href="/i">Impressum</a> <a href="/d">Datenschutz</a></footer>`), ''];
READER['wall-in-the-text'] = [bareDoc(`<div class="box">${OWN_WALL}${b('reject', 'Alle ablehnen und Abo abschließen')}</div>${LONG}`), ''];
// The sixth exam (docs/live/14-exam.md). www.stockmann.ee: "refuse" and "allow" for each group, then "confirm all".
const ET = 'Kasutame küpsiseid, et isikupärastada sisu ja reklaame ning analüüsida veebiliiklust. Võite iga rühma eraldi lubada või keelduda.';
const trio = (heard, more = '') => page(`<style>.on{background:#060;color:#fff}</style><div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${ET}</p>${['Statistika', 'Turundus', 'Sotsiaalmeedia'].map((x, i) => `<div class="g"><b>${x}</b> <button data-role="no${i}">Keeldu</button><button data-role="yes${i}">Luba</button></div>`).join('')}<button data-role="confirm">KINNITA KÕIK</button>${more}</div>
  <script>document.addEventListener('click',(e)=>{const t=e.target;if(t.closest('.g')){${heard}}if(/confirm|reject/.test(t.dataset.role))b1.remove()})</script>`);
const HEARD = "t.closest('.g').querySelectorAll('button').forEach((x)=>x.classList.toggle('on',x===t))";
READER['groups-each-refused'] = [trio(HEARD), 'no0,no1,no2,confirm'];
READER['groups-not-heard'] = [trio(''), 'no0,no1,no2'];
READER['groups-one-not-heard'] = [trio(`if(t.dataset.role!=='no1'){${HEARD}}`), 'no0,no1,no2'];
READER['groups-refuse-all'] = [trio(HEARD, b('reject', 'Keeldu kõigist')), 'reject'];
// mup.gov.hr: a checkbox in each row, the necessary one locked, and "accept selected" beside "accept all".
const HR3 = (on, set) => page(`<div id="b1" style="position:fixed;bottom:0;right:0;width:600px;background:#fff;padding:20px;z-index:99"><p>Ova stranica upotrebljava kolačiće. Na ovoj mrežnoj stranici koriste se kolačići za analizu i oglase.</p>${['Nužni', 'Funkcionalni', 'Statistički'].map((x, i) => `<div><label for="c${i}">${x}</label></div><div class="g"><input type="checkbox" id="c${i}" ${i ? on : 'checked disabled'}><button data-role="yes${i}">Prihvaćam</button><button data-role="no${i}">Ne prihvaćam</button></div>`).join('')}<div style="cursor:pointer" data-role="confirm">Prihvaćam odabrane</div><div style="cursor:pointer" data-role="accept">Prihvaćam sve</div></div>
  <script>document.addEventListener('click',(e)=>{const t=e.target,g=t.closest('.g');if(g&&t.matches('button')){const c=g.querySelector('input');if(!c.disabled)${set}}if(t.dataset.role==='confirm'){__clicked.push('on:'+document.querySelectorAll('.g input:checked').length);b1.remove()}})</script>`);
READER['groups-with-boxes'] = [HR3('', "c.checked=/^yes/.test(t.dataset.role)"), 'no0,no1,no2,confirm,on:1'];
READER['groups-with-boxes-on'] = [HR3('checked', "c.checked=/^yes/.test(t.dataset.role)"), 'no0,no1,no2,confirm,on:1'];
READER['groups-with-boxes-deaf'] = [HR3('checked', '{}'), 'no0,no1,no2'];
READER['groups-accept-only'] = [trio(HEARD).replace('KINNITA KÕIK', 'NÕUSTU KÕIGIGA'), ''];
// ecipele.hr: the shop's floating header, with prices, a newsletter and a club, is no wall for the banner beside it.
READER['shop-header'] = [page(`<div class="header-wrapper" style="position:fixed;top:0;left:0;right:0;background:#fff;padding:10px;z-index:90"><a href="/">Shop</a><nav><ul><li><a href="/a">Žene</a></li><li><a href="/b">Tenisice do 100 €</a></li></ul></nav><a href="/n">Prijavi se na newsletter i uštedi 10 %</a> <a href="/g">Klub GOLD: besplatna dostava za 4,99 € mjesečno</a> <span>Prijavom prihvaćaš obradu osobnih podataka i kolačiće naših partnera.</span> <button data-role="news">Prihvaćam</button><button data-role="club">Pretplati se</button></div>
  <div id="b1" class="modal-consents" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>Koristimo kolačiće za analizu prometa i personalizaciju oglasa. Svoj pristanak možete promijeniti u svakom trenutku.</p>${b('settings', 'Promijeni postavke', 'onclick="w.hidden=false"')}${b('accept', 'Pristanak')}</div>
  <div id="w" hidden role="dialog" style="position:fixed;top:120px;left:300px;width:600px;background:#fff;padding:20px;z-index:100"><h2>Postavke kolačića</h2><p>Koristimo kolačiće za statistiku i marketing.</p>${b('reject', 'Odbij sve', 'onclick="w.remove();b1.remove()"')}${b('accept', 'Prihvati sve')}</div>`), 'settings,reject'];
// www.eko.com.cy: the settings are a window with two ticked switches and one "accept". It may apply them, or agree to
// everything: nobody can tell before the press. The refuser never presses a word that accepts.
const EL = 'Χρησιμοποιούμε cookies για την ανάλυση της επισκεψιμότητας και για διαφημίσεις.';
const window2 = ({ names = ['Στατιστικά cookies', 'Διαφημιστικά cookies'], more = '', attrs = '', on = '', stores = "JSON.stringify({necessary:true,statistics:sw[0].checked,marketing:sw[1].checked})", label = 'ΑΠΟΔΟΧΗ' } = {}) => page(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${EL}</p>${b('accept', 'ΑΠΟΔΟΧΗ ΟΛΩΝ')}${b('settings', 'ΡΥΘΜΙΣΕΙΣ ΚΑΙ ΠΟΛΙΤΙΚΗ COOKIES', 'onclick="w.hidden=false"')}</div>
  <div id="w" hidden class="iziModal cookies-overlay" style="position:fixed;top:60px;left:300px;width:600px;background:#fff;padding:20px;z-index:100"><h2>Ρυθμίσεις cookies</h2><p>Επιλέξτε ποια cookies επιτρέπετε.</p>${names.map((x) => `<label style="display:block"><input type="checkbox" checked> ${x}</label>`).join('')}${b('apply', label, attrs)}${more}</div>
  <script>const sw=[...document.querySelectorAll('#w input')];${on};document.querySelector('[data-role=apply]').addEventListener('click',()=>{__clicked.push('on:'+sw.filter((x)=>x.checked).length);document.cookie='cookie_settings='+encodeURIComponent(${stores})+';path=/';b1.remove();w.remove()})</script>`);
Object.assign(READER, {
  'lone-accept': [window2(), 'settings'],
  'lone-accept-silent-switches': [window2({ names: ['', ''] }), 'settings'],
  'lone-accept-hidden-second': [window2({ more: `<button hidden data-role="accept">Αποδοχή όλων</button>` }), 'settings'],
  'lone-accept-named-all': [window2({ attrs: 'class="btn acceptAll"' }), 'settings'],
  'lone-accept-says-all': [window2({ label: 'ΑΠΟΔΟΧΗ ΟΛΩΝ' }), 'settings'],
  'lone-accept-text-says-all': [window2({ more: '<p>Πατώντας «Αποδοχή» αποδέχεστε όλα τα cookies.</p>' }), 'settings'],
  'lone-accept-switch-returns': [window2({ on: "sw[1].addEventListener('change',()=>setTimeout(()=>{sw[1].checked=true},500))" }), 'settings'],
  'lone-accept-with-price': [window2({ names: ['Στατιστικά cookies', 'Διαφημιστικά cookies 2,99 € τον μήνα'] }), 'settings'],
});
// knjizni-sejem.si and hvilkenbil.dk (docs/live/16-exam.md).
READER['select-all-is-no-setting'] = [page(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><h2>Piškotki</h2><p>Na tej spletni strani uporabljamo piškotke za analizo prometa in prikazovanje oglasov. Podatke o vaši uporabi strani delimo s partnerji za oglaševanje in analitiko. Svoje soglasje lahko kadar koli spremenite. Nujni piškotki so potrebni za delovanje strani.</p>${b('accept', 'Izberi vse in zapri', 'onclick="b1.remove()"')}${b('settings', 'Nastavitve', 'onclick="zavrni.hidden=false"')}<span id="zavrni" hidden>${b('refuse', 'Zavrni vse', 'onclick="b1.remove()"')}</span></div>`), 'settings,refuse'];
READER['buy-and-refuse'] = [page(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>Vi bruger cookies til at analysere trafikken og vise personlige annoncer.</p>${b('pay', 'Køb adgang og afvis', 'onclick="b1.remove()"')}${b('accept', 'Accepter alle')}</div>`), ''];
READER['lone-accept-locked-on'] = [window2({ more: '<label style="display:block"><input type="checkbox" checked disabled> Cookies κοινωνικών δικτύων</label>' }), 'settings'];
PAGES['/groups-ignored'] = trio(HEARD).replace("if(/confirm|reject/.test(t.dataset.role))", "if(t.dataset.role==='confirm')document.cookie='cookie_consent='+encodeURIComponent(JSON.stringify({statistics:true,marketing:true}))+';path=/';if(/confirm|reject/.test(t.dataset.role))");
PAGES['/lone-ignores'] = window2({ stores: 'JSON.stringify({necessary:true,statistics:true,marketing:true})' });
PAGES['/lone-all'] = window2({ stores: "'all'" });
READER['go-on-without'] = [low(`<p>Koristimo kolačiće za analizu prometa i personalizaciju oglasa na ovoj stranici.</p>${b('accept', 'Prihvaćam')}<a href="#" onclick="return false" data-role="reject">Nastavite pregledavati bez prihvaćanja &gt;</a>`), 'reject'];
// The large exam (docs/live/16-exam.md, dom/exam16): what its recordings cannot show, because the page goes on or the switches count.
// The answer the page starts with is "refuse", and it says so (www.stockmann.ee): a press changes nothing there.
const start = (on, heard = '') => trio(heard).replace(/<button data-role="(no|yes)(\d)">/g, (x, k, i) => `<button data-role="${k}${i}" class="${k === on || on === 'both' ? 'cc-active on' : ''}">`);
READER['groups-refused-from-the-start'] = [start('no'), 'no0,no1,no2,confirm'];
READER['groups-allowed-from-the-start'] = [start('yes'), 'no0,no1,no2'];
READER['groups-all-called-active'] = [start('both'), 'no0,no1,no2'];
// A long list of partners: the button that saves stands after everything a page usually has (www.wielerkrant.be, www.autocentrum.pl).
const longList = (n, on) => page(`<div id="b1"><div id="l1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('settings', 'Manage options', 'onclick="l1.hidden=true;l2.hidden=false"')}</div>
  <div id="l2" hidden role="dialog" style="position:fixed;top:40px;left:300px;width:700px;height:700px;background:#fff;z-index:100"><h2>Cookie settings</h2><p>We and our partners use cookies. Choose what you allow.</p>
  <div id="rows" style="height:480px;overflow:auto">${['Statistics', 'Marketing'].map((x) => `<label style="display:block"><input type="checkbox" class="sw" ${on ? 'checked' : ''}> ${x}</label>`).join('')}</div><footer>${b('accept', 'Accept all')}<button id="keep">Save my choices</button></footer></div></div>
  <script>for(let i=0;i<${n};i++)rows.insertAdjacentHTML('beforeend','<div><div><span>Partner number '+i+'</span> <a href="/p'+i+'">Policy</a></div><label><input type="checkbox" class="sw"> <span>Consent</span></label></div>');
  keep.onclick=()=>{__clicked.push('save:'+document.querySelectorAll('.sw:checked').length);b1.remove()}</script>${GO}`);
READER['long-list'] = [longList(1700, false), 'settings,save:0'];
READER['long-list-on'] = [longList(1700, true), 'settings,save:0'];
// A necessary switch that stays on, named only by its id, beside a text of its own (carpetaciudadana.gob.es).
const required = (id) => page(`<div id="b1"><div id="l1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('settings', 'Cookie settings', 'onclick="l1.hidden=true;l2.hidden=false"')}</div>
  <div id="l2" hidden role="dialog" style="position:fixed;top:40px;left:300px;width:700px;background:#fff;z-index:100;padding:20px"><h2>Cookie settings</h2><p>Choose which cookies we may use on this site.</p>
  <div><input type="checkbox" id="${id}" checked onclick="return false"><p>They are set when you log in or fill in a form.</p></div><div><input type="checkbox" id="analyticsCookies"><p>They count visits.</p></div><button id="keep">Confirm my preferences</button></div></div>
  <script>keep.onclick=()=>{__clicked.push('save');b1.remove()}</script>${GO}`);
READER['required-by-its-id'] = [required('requiredCookies'), 'settings,save'];
READER['on-and-stays-on'] = [required('marketingCookies'), 'settings'];
// Folded away to nothing, and about a contract: not what the banner is about (www.easycosmetic.at). What is to be seen counts.
const folded = (style, role) => page(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><div style="${style}"><div><p>Ihr Vertrag mit uns: Lieferung, Zahlung und die Umfrage nach dem Kauf. Den Vertrag können Sie jederzeit kündigen.</p></div></div>${DE}
  <div id="w1">${b('accept', 'Zustimmen')}${b(role, 'eigene Einstellungen oder alle ablehnen', 'onclick="w1.hidden=true;w2.hidden=false"')}</div><div id="w2" hidden>${b('accept', 'Alle akzeptieren')}${b('reject', 'Alle ablehnen')}</div></div>${GO}`);
READER['folded-away-contract'] = [folded('height:0;overflow:hidden', 'settings'), 'settings,reject'];
// Settings on a page of their own (www.autoscout24.hr). The clicks are kept from page to page.
const KEEPS = `<script>window.__clicked=JSON.parse(sessionStorage.clicks||'[]');document.addEventListener('click',(e)=>{const r=e.target.closest('[data-role]')?.dataset.role;if(r){__clicked.push(r);sessionStorage.clicks=JSON.stringify(__clicked);}},true);</script>`;
const ownFirst = (to) => `<!doctype html><title>Cars</title>${KEEPS}<h1>Cars</h1><div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('settings', 'Privacy settings', `onclick="location.href='${to}'"`)}</div><script>if(document.cookie.includes('chosen='))b1.remove()</script>`;
PAGES['/own-page'] = ownFirst('/own-page-settings');
PAGES['/own-page-settings'] = `<!doctype html><title>Privacy settings</title>${KEEPS}<header><a href="/">Cars</a></header><main><h1>Your privacy settings</h1><p>Here you decide what we do with your data. A contract is not needed for it.</p>${'<section><h3>A purpose</h3><p>What cookies are used for here, at some length, and which partners take part.</p></section>'.repeat(40)}<div>${b('accept', 'Accept all cookies and continue', 'onclick="document.cookie=\'chosen=1;path=/\'"')}${b('reject', 'Only strictly necessary', 'onclick="document.cookie=\'chosen=0;path=/\';location.href=\'/own-page\'"')}</div><p>Statistics help us.</p></main>`;
PAGES['/own-page-none'] = ownFirst('/own-page-policy');
PAGES['/own-page-policy'] = `<!doctype html><title>Privacy policy</title>${KEEPS}<main><h1>Privacy policy</h1>${'<p>We keep what we need to run this shop, and nothing else.</p>'.repeat(20)}<button data-role="accept">Subscribe to the newsletter</button></main>`;
// The refusal is stored and the page draws its banner again (bowandribbon.com.mt, www.rcobchod.cz). Without a stored refusal it is not hidden.
const again = (value) => page(`<div id="h"></div><script>const f=${JSON.stringify(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('reject', 'Reject all')}</div>`).replace(/<\//g, '<\\/')};h.innerHTML=f;
  document.addEventListener('click',(e)=>{if(e.target.dataset.role==='reject'){${value ? `localStorage.cookie_consent='${value}';` : ''}b1.remove();setTimeout(()=>{h.innerHTML=f},600)}})</script>`);
PAGES['/again-stored'] = again('rejected');
PAGES['/again-yes'] = again('{"statistics":true,"marketing":true}');
PAGES['/again-silent'] = again('');
// Fades slowly, and says nothing more: refused, not for ever "working" (kuljettajaopetus.fi).
READER['go-on-slow-fade'] = [page(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99;transition:opacity 1.2s"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('reject', 'Reject all')}</div><script>document.addEventListener('click',(e)=>{if(e.target.dataset.role==='reject'){b1.style.opacity=0;setTimeout(()=>b1.remove(),1300)}})</script>`), 'reject'];
READER['go-on-back-for-a-moment'] = [again('').replace("h.innerHTML=f},600)", "h.innerHTML=f;setTimeout(()=>{h.innerHTML=''},900)},600)"), 'reject'];
// www.lachainemeteo.be: the rule's button is the one for those with an account. No wall, not pressed; the reader takes over in the frame.
const APP = (skip, text = '') => `<!doctype html><title>t</title>${LOG}<div class="frame-root" id="b1" style="position:fixed;inset:0;background:#fff;padding:20px"><div id="skip"><button class="button__skip" data-role="account">${skip}</button></div><h2>Faites un choix pour vos données</h2><p>Nos partenaires et nous-mêmes utilisons des cookies pour vous présenter des publicités personnalisées et mesurer leur performance. ${text}</p><div id="w1">${b('settings', 'RÉGLAGES', 'onclick="skip.hidden=w1.hidden=true;w2.hidden=false"')}${b('accept', 'TOUT ACCEPTER')}</div><div id="w2" hidden>${b('reject', 'Tout Refuser', 'onclick="parent.document.getElementById(\'cmp\').remove()"')}${b('accept', 'Tout Accepter')}</div></div>`;
const inFrame = (html) => page(`<script type="text/plain" src="https://cdn.appconsent.io/tcf2/1/core.bundle.js"></script><iframe id="cmp" style="position:fixed;top:60px;left:200px;width:800px;height:500px;z-index:99;border:0"></iframe><script>addEventListener('message',(e)=>{});cmp.srcdoc=${JSON.stringify(html).replace(/<\//g, '<\\/').replace(/<script/g, '<\\u0073cript')}</script>`);
PAGES['/account'] = inFrame(APP("Se connecter ou s'abonner").replace("onclick=\"parent.", "onclick=\"parent.__clicked.push('in frame: reject');parent."));
PAGES['/account-price'] = inFrame(APP("Se connecter ou s'abonner", 'Ou abonnez-vous pour 2,99 € par mois.'));
PAGES['/account-subscribe'] = inFrame(APP("Refuser et s'abonner"));
for (const [name, [html]] of Object.entries(READER)) PAGES[`/reader-${name}`] = html;
const { ctx, sw, close } = await launch();
await setSettings(sw, { general: true }); // off by default (D13)
await ctx.route((u) => /^https?:$/.test(u.protocol), (r) => {
  const body = PAGES[new URL(r.request().url()).pathname];
  return body ? r.fulfill({ contentType: 'text/html; charset=utf-8', body }) : r.fulfill({ status: 404, body: '' });
});
async function visit(path, { host = 'www.general.test', wait = 5000, until, general } = {}) {
  const p = await ctx.newPage();
  const url = `http://${host}${path}`;
  await p.goto(url);
  const start = Date.now(), end = start + wait;
  let state;
  do { await p.waitForTimeout(300); state = await tabState(sw, url); } while (Date.now() < end && !(until && state?.consent === until && (!general || state.general)));
  const clicked = (await Promise.all(p.frames().map((f) => f.evaluate(() => window.__clicked ?? []).catch(() => [])))).flat();
  return { p, url, ms: Date.now() - start, state: state ?? {}, clicked, there: await p.evaluate(() => { const b = document.getElementById('b1'); const r = b?.getBoundingClientRect(); return !!b && r.height > 0 && r.top < innerHeight; }) };
}

let v = await visit('/plain', { until: 'done', wait: 15000 });
check('a banner no rule knows is refused', v.clicked.join() === 'reject' && !v.there, `${v.clicked}`);
check('the state says so, with the button that was pressed', v.state.consent === 'done' && v.state.general && v.state.pressed === 'Reject all', JSON.stringify(v.state));
await v.p.waitForTimeout(700);
const extId = new URL(sw.url()).host;
const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, v.url);
const pop = await ctx.newPage();
await pop.goto(`chrome-extension://${extId}/popup/popup.html?tab=${tabId}`);
await pop.waitForTimeout(600);
const words = await pop.locator('#status').innerText();
check('the popup names no rule and the button', words.includes(STATUS.general.label) && words.includes('pressed “Reject all”'), words.replace(/\n/g, ' / '));
await pop.close();
const chip = await sw.evaluate(async (id) => (await chrome.storage.session.get(`chip-${id}`))[`chip-${id}`]?.text, tabId);
check('the chip says it too', chip === STATUS.general.label, `${chip}`);
await v.p.close();

v = await visit('/none', { wait: 3000 });
check('a page without a banner: nothing recorded', !v.state.consent, JSON.stringify(v.state)); await v.p.close();

for (const [name, patch] of [['the switch is off', { general: false }], ['banners are off', { consent: false }], ['the site is set to accept', { acceptSites: ['general.test'] }],
  ['the site is left alone', { exceptions: ['general.test'] }], ['every category is allowed', { categories: { A: true, B: true, D: true, E: true, F: true, X: true } }]]) {
  await setSettings(sw, { general: true, consent: true, acceptSites: [], exceptions: [], categories: {}, ...patch });
  v = await visit('/plain', { wait: 4500 });
  check(`nothing is pressed when ${name}`, !v.clicked.length && v.there, `${v.clicked}`); await v.p.close();
}
await setSettings(sw, { general: true, consent: true, acceptSites: [], exceptions: [], categories: { A: true } });
v = await visit('/plain', { until: 'done', wait: 15000 });
check('a mix of categories: refused, and said to be refused altogether', v.clicked.join() === 'reject' && v.state.choiceFallback === true, JSON.stringify(v.state)); await v.p.close();
await setSettings(sw, { categories: {} });

const wall = await sw.evaluate(async () => (await (await fetch(chrome.runtime.getURL('data.json'))).json()).consent.walls[0]);
v = await visit('/plain', { host: `www.${wall}`, wait: 4500 });
check(`nothing is pressed on a pay-wall site (${wall})`, !v.clicked.length && v.there, `${v.clicked}`); await v.p.close();

v = await visit('/onetrust', { until: 'done', wait: 12000 });
await v.p.waitForTimeout(2500);
check('a banner a rule knows is the rule\'s: one press, by its name', v.state.cmp !== 'general' && v.clicked.join() === 'reject', `${v.state.cmp} ${v.clicked}`); await v.p.close();

v = await visit('/reload', { until: 'done', wait: 20000 });
check('a site that reloads itself after the answer: done, no banner', v.state.consent === 'done' && v.state.general && !v.there, JSON.stringify(v.state)); await v.p.close();
await sw.evaluate(() => chrome.storage.session.clear());
v = await visit('/forgets', { until: 'failed', wait: 40000 });
const presses = await v.p.evaluate(() => Number(sessionStorage.n || 0));
check('a site that forgets the answer: tried three times at most, then said to have failed', v.state.consent === 'failed' && presses <= 3, `${presses} presses, ${v.state.consent}`); await v.p.close();
await sw.evaluate(() => chrome.storage.session.clear());

v = await visit('/dead', { until: 'failed', wait: 20000 });
check('a button that does nothing: said to have failed, accept never tried', v.state.consent === 'failed' && !v.clicked.includes('accept'), `${v.state.consent} ${v.clicked}`); await v.p.close();
v = await visit('/pointer', { until: 'done', wait: 20000 });
check('a button that listens for the pointer', v.state.consent === 'done' && !v.there, `${v.state.consent}`); await v.p.close();
v = await visit('/hides', { until: 'done', wait: 20000 });
check('a banner that slides off the screen counts as gone', v.state.consent === 'done', `${v.state.consent}`); await v.p.close();
v = await visit('/frame', { until: 'done', wait: 20000 });
check('a banner in a frame from another site, removed with its frame', v.state.consent === 'done' && !v.there, JSON.stringify(v.state)); await v.p.close();

await sw.evaluate(() => chrome.storage.session.clear());
// The banner stays after "refuse": over only if what the page stored is a no.
for (const [name, value, want] of [['no', '{"status":"denied"}', 'done'], ['necessary', '{"categories":["necessary"]}', 'done'], ['required', '{"status":"required"}', 'failed'], ['pending', '{"status":"pending"}', 'failed'], ['yes', '{"status":"denied","categories":{"marketing":true}}', 'failed']]) {
  PAGES[`/stays-${name}`] = page(`${banner()}<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]'))localStorage.setItem('site_consent',${JSON.stringify(value)});});</script>`);
  const r = await visit(`/stays-${name}`, { host: `${name}.stays.test`, until: want, wait: 20000 });
  check(`the banner stays, the page stored ${value}: ${want}`, r.state.consent === want && !r.clicked.includes('accept'), `${r.clicked} ${r.state.consent}`); await r.p.close();
}
const pages = Object.entries(READER).filter(([name]) => name.includes(process.argv[2] ?? ''));
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let x; (x = pages.shift());) {
    const [name, [, want]] = x, r = await visit(`/reader-${name}`, { host: `${name}.general.test`, until: 'done', wait: want ? 15000 : 5000 });
    await r.p.waitForTimeout(300);
    check(`reader, ${name}: ${want ? 'refused' : 'nothing pressed'}`, r.clicked.join() === want && !(name.startsWith('sells') && r.state.consent === 'wall') && !(name.startsWith('go-on') && r.state.consent !== 'done'), `${r.clicked} ${r.state.consent}`); await r.p.close();
  }
}));
for (const name of [...Object.keys(STORES), 'no']) {
  v = await visit(`/stores-${name}`, { host: `${name}.stores.test`, until: name === 'no' ? 'done' : 'failed', wait: 12000 });
  check(`the page stored ${name === 'no' ? 'a no' : `a yes (${name})`}: ${name === 'no' ? 'refused' : 'never "refused"'}`, v.clicked.join() === 'reject' && v.state.consent === (name === 'no' ? 'done' : 'failed'), `${v.clicked} ${v.state.consent} ${v.state.storedYes}`); await v.p.close();
}
for (const name of Object.keys(HITS)) {
  v = await visit(`/hits-${name}`, { host: `${name}.stores.test`, until: 'done', wait: 12000 }); await v.p.waitForTimeout(5000);
  const s = await tabState(sw, v.url);
  check(`a request with a yes that was on its way (${name}): refused`, v.clicked.join() === 'reject' && s?.consent === 'done', `${v.clicked} ${s?.consent} ${s?.storedYes}`); await v.p.close();
}
const only = process.argv[2] ?? '';
if ('own-page'.includes(only)) {
  v = await visit('/own-page', { host: 'ownpage.test', wait: 1500 });
  await v.p.waitForURL('**/own-page-settings', { timeout: 15000 }).catch(() => {});
  const landed = v.p.url();
  await v.p.waitForURL('**/own-page', { timeout: 15000 }).catch(() => {}); await v.p.waitForTimeout(7000);
  let s = await tabState(sw, v.url), c = await v.p.evaluate(() => window.__clicked);
  check('settings on a page of their own: refused there', landed.endsWith('-settings') && c.join() === 'settings,reject' && (await v.p.evaluate(() => document.cookie)).includes('chosen=0') && s?.consent === 'done', `${landed} ${c} ${s?.consent}`); await v.p.close();
  v = await visit('/own-page-none', { host: 'ownnone.test', wait: 1500 });
  await v.p.waitForURL('**/own-page-policy', { timeout: 15000 }).catch(() => {}); const there = v.p.url();
  await v.p.waitForURL('**/own-page-none', { timeout: 20000 }).catch(() => {}); await v.p.waitForTimeout(6000);
  s = await tabState(sw, v.url); c = await v.p.evaluate(() => window.__clicked);
  check('… without an answer there: back to where the person was, and not opened again', there.endsWith('-policy') && v.p.url().endsWith('/own-page-none') && c.join() === 'settings' && s?.consent !== 'done', `${there} ${v.p.url()} ${c} ${s?.consent}`); await v.p.close();
}
if ('again'.includes(only)) for (const [path, want, shown] of [['/again-stored', 'done', false], ['/again-yes', 'failed', true], ['/again-silent', 'failed', true]]) {
  v = await visit(path, { host: `${path.slice(1)}.test`, until: want, wait: 25000 }); await v.p.waitForTimeout(500);
  const box = await v.p.locator('#b1').isVisible().catch(() => false);
  check(`refused, and the page draws its banner again (${path}): ${want}`, /^reject(,reject)*$/.test(v.clicked.join()) && v.state.consent === want && box === shown, `${v.clicked} ${v.state.consent} ${box}`); await v.p.close();
}
if ('account'.includes(only)) for (const [path, want, clicks] of [['/account', 'done', 'in frame: reject'], ['/account-price', 'wall', ''], ['/account-subscribe', 'wall', '']]) {
  v = await visit(path, { host: `${path.slice(1)}.test`, until: want, wait: 25000 });
  check(`a rule about to press the button for those with an account (${path}): ${want}`, v.state.consent === want && v.clicked.filter((x) => x !== 'settings').join() === clicks, `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
}
v = await visit('/gaveup', { until: 'done', wait: 20000 });
check('a rule gave up without a press: the reader takes over', v.clicked.join() === 'reject' && v.state.consent === 'done' && v.state.general, `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
v = await visit('/gaveup-wall', { wait: 9000 });
check('… not on a pay wall', !v.clicked.length && v.state.consent !== 'done', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
v = await visit('/pressed', { until: 'done', general: true, wait: 30000 });
check('… also after it only opened the settings', v.clicked.join() === 'settings,reject' && v.state.consent === 'done' && v.state.general, `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
await setSettings(sw, { general: false });
v = await visit('/pressed', { until: 'failed', wait: 30000 });
check('… and without the reader: opened but not answered is no "refused"', v.clicked.join() === 'settings' && v.state.consent === 'failed', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
await setSettings(sw, { general: true });
v = await visit('/wall', { until: 'wall', wait: 12000 });
check('a pay wall no rule knows: said so, nothing pressed', !v.clicked.length && v.there && v.state.consent === 'wall', `${v.clicked} ${v.state.consent}`); await v.p.close();
v = await visit('/hidden-wall', { wait: 9000 });
check('a rule that would hide a pay wall and say "refused": a wall, to be seen', !v.clicked.length && v.there && v.state.consent === 'wall' && v.state.cmp === 'consentmanager.net', `${v.clicked} ${v.state.consent} ${v.state.cmp} ${v.there}`); await v.p.close();
v = await visit('/to-wall', { host: 'towall.test', until: 'wall', wait: 15000 });
check('a refusal that leads to a pay wall: a wall, not "refused"', v.clicked.join() === 'reject' && v.state.consent === 'wall', `${v.clicked} ${v.state.consent}`); await v.p.close();
for (const path of ['/utiq', '/utiq-didomi']) {
  v = await visit(path, { until: 'wall', wait: 12000 }); await v.p.waitForTimeout(1500);
  check(`a pay wall with a link refusing one partner (${path}): a wall, nothing pressed`, (await v.p.evaluate(() => window.__clicked.length)) === 0 && v.there && v.state.consent === 'wall', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
}
v = await visit('/confirm', { until: 'done', wait: 15000 });
check('refused in the settings, then confirmed there', ['settings,refuse,save', 'settings,refuse,refuse,save'].includes(v.clicked.join()) && v.state.consent === 'done', `${v.clicked} ${v.state.consent}`); await v.p.close();
v = await visit('/only-info', { wait: 11000 });
check('after a refusal no link for more information', v.clicked.join() === 'settings,refuse', `${v.clicked} ${v.state.consent}`); await v.p.close();
for (const path of ['/rcb', '/amasty']) {
  v = await visit(path, { until: 'done', general: true, wait: 20000 });
  check(`a rule that finds no refuse button (${path}): the reader within 10 seconds`, v.clicked.join() === 'reject' && v.state.consent === 'done' && v.ms < 10000, `${v.clicked} ${v.state.consent} ${v.ms} ms`); await v.p.close();
}
v = await visit('/notice', { until: 'done', wait: 9000 });
check('a notice with only "I understand": hidden, not pressed, not "refused"', !v.clicked.length && !v.there && v.state.consent === 'done' && v.state.cosmetic, `${v.clicked} ${v.state.consent} ${v.state.cosmetic}`); await v.p.close();
const leftover = (p) => p.evaluate(() => ({ layer: !!document.querySelector('.modal-backdrop')?.getClientRects().length, locked: getComputedStyle(document.body).overflowY === 'hidden' }));
v = await visit('/cosmetic-refusal', { until: 'done', general: true, wait: 15000 }); await v.p.waitForTimeout(500);
{ const l = await leftover(v.p); check('a rule that only hides leaves a box with "only necessary" to the reader', v.clicked.join() === 'reject' && v.state.consent === 'done' && v.state.cmp === 'general' && !v.state.cosmetic && !l.layer && !l.locked, `${v.clicked} ${v.state.consent} ${v.state.cmp} ${JSON.stringify(l)}`); } await v.p.close();
await setSettings(sw, { general: false });
v = await visit('/cosmetic-refusal', { until: 'done', wait: 9000 }); await v.p.waitForTimeout(2500);
{ const l = await leftover(v.p); check('… and without the reader it is hidden as before, not called refused, with no grey layer or locked page', !v.clicked.length && !v.there && v.state.consent === 'done' && v.state.cosmetic && !l.layer && !l.locked, `${v.clicked} ${v.there} ${v.state.consent} ${JSON.stringify(l)}`); } await v.p.close();
await setSettings(sw, { general: true });
v = await visit('/cosmetic-layer', { until: 'done', wait: 9000 }); await v.p.waitForTimeout(2500);
{ const l = await leftover(v.p); check('a hidden notice leaves no grey layer and no locked page', !v.clicked.length && !v.there && v.state.cosmetic && !l.layer && !l.locked, `${v.clicked} ${v.there} ${v.state.consent} ${JSON.stringify(l)}`); } await v.p.close();
v = await visit('/notice-refusal', { until: 'done', general: true, wait: 15000 });
check('a notice rule that presses a cross leaves a box with "reject all" to the reader', v.clicked.join() === 'reject' && v.state.cmp === 'general' && v.state.consent === 'done', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
v = await visit('/optional-cross', { until: 'done', general: true, wait: 25000 });
check('… also where the rule calls its own press optional', v.clicked.join() === 'reject' && v.state.cmp === 'general' && v.state.consent === 'done', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
v = await visit('/mouse-only', { until: 'done', wait: 20000 });
check('settings that only open for mousedown, not for a click', v.clicked.at(-1) === 'save' && !v.clicked.includes('accept') && v.state.consent === 'done' && !v.there, `${v.clicked} ${v.state.consent}`); await v.p.close();
v = await visit('/opens-elsewhere', { until: 'failed', wait: 20000 });
check('settings that did open something are not pressed a second time', v.clicked.join() === 'settings', `${v.clicked} ${v.state.consent}`); await v.p.close();
v = await visit('/axeptio-slider', { until: 'done', general: true, wait: 25000 });
check('a press the page makes itself, outside the banner, does not count as the rule\'s answer', v.clicked.filter((x) => x !== undefined && x !== 'other').join() === 'reject' && v.state.cmp === 'general' && v.state.consent === 'done', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
v = await visit('/dud', { until: 'done', general: true, wait: 25000 });
check('a rule that pressed something else than an answer, and failed: the reader takes over', v.clicked.join() === 'dud,reject' && v.state.cmp === 'general' && v.state.consent === 'done', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
v = await visit('/complianz-hidden', { until: 'done', wait: 9000 });
check('a notice whose rule pressed a button nobody sees is hidden, and said so', !v.clicked.includes('accept') && !v.there && v.state.consent === 'done' && v.state.cosmetic, `${v.clicked} ${v.there} ${v.state.consent}`); await v.p.close();
v = await visit('/pair-live', { host: 'pairlive.test', until: 'wall', wait: 12000 });
check('the same with the settings as plain words in a sentence (money.pl live): a wall, nothing pressed', !v.clicked.length && v.state.consent === 'wall' && v.there, `${v.clicked} ${v.state.consent}`); await v.p.close();
for (const [path, want] of [['/lone-ignores', 'settings'], ['/lone-all', 'settings'], ['/groups-ignored', 'no0,no1,no2,confirm']]) {
  v = await visit(path, { host: `${path.slice(1)}.test`, until: 'failed', wait: 25000 }); await v.p.waitForTimeout(500);
  check(`the button that should apply the choices ignores them (${path}): said to have failed`, (await v.p.evaluate(() => window.__clicked)).join() === want && (await tabState(sw, v.url))?.consent === 'failed', `${v.clicked} ${(await tabState(sw, v.url))?.consent}`); await v.p.close();
}
v = await visit('/pair', { host: 'pair.test', until: 'wall', wait: 12000 });
check('"refuse and know more" or "accept and go to the site": a wall, nothing pressed', !v.clicked.length && v.state.consent === 'wall' && v.there, `${v.clicked} ${v.state.consent}`);
await v.p.reload(); await v.p.waitForTimeout(6000);
check('… after a reload too', !(await v.p.evaluate(() => window.__clicked)).length && (await tabState(sw, v.url))?.consent === 'wall', `${(await tabState(sw, v.url))?.consent}`); await v.p.close();
for (const [name, want] of [['class', 'settings'], ['box', 'settings'], ['back', 'settings,back'], ['anew', 'settings,cross']]) {
  const view = () => v.p.evaluate(() => { const at = (x) => !!x && x.getClientRects().length > 0, o = document.getElementById('open'), r = o?.getBoundingClientRect(); return `${at(o) && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === o} ${[...document.querySelectorAll('h2')].some(at)}`; });
  v = await visit(`/stuck-${name}`, { host: `${name}.stuck.test`, until: 'failed', wait: 30000 }); await v.p.waitForTimeout(1500);
  let clicked = (await v.p.evaluate(() => window.__clicked)).join(), seen = await view();
  check(`settings without an answer (${name}) are put away again`, clicked === want && seen === 'true false' && v.state.consent === 'failed', `${clicked} ${seen} ${v.state.consent}`); await v.p.close();
  v = await visit(`/stuck-${name}`, { host: `${name}.stuck.test`, until: 'failed', wait: 12000 });
  clicked = (await v.p.evaluate(() => window.__clicked)).join(); seen = await view();
  check('… and not opened on the next visit', clicked === '' && seen === 'true false', `${clicked} ${seen} ${v.state.consent}`); await v.p.close();
}
// Refused on one site, then a pay wall on another in the same tab: the first is still refused on the next visit.
v = await visit('/plain', { host: 'free.test', until: 'done', wait: 15000 });
await v.p.goto('http://paid.test/to-pay-now'); for (let i = 0; i < 40 && (await tabState(sw, v.p.url()))?.consent !== 'wall'; i++) await v.p.waitForTimeout(250);
check('a pay wall right after a refusal elsewhere: a wall, nothing pressed', (await tabState(sw, v.p.url()))?.consent === 'wall' && !(await v.p.evaluate(() => window.__clicked)).length); await v.p.close();
v = await visit('/plain', { host: 'free.test', until: 'done', wait: 15000 });
check('… and the first site is refused as before', v.clicked.join() === 'reject' && v.state.consent === 'done', `${v.clicked} ${v.state.consent}`); await v.p.close();
for (const [path, want] of [['/leftover', 'done'], ['/leftover-not', 'failed'], ['/leftover-none', 'failed']]) {
  v = await visit(path, { host: `${path.slice(1)}.test`, until: want, wait: 25000 }); await v.p.waitForTimeout(3500);
  const there = await v.p.evaluate(() => [...document.querySelectorAll('[class^=gdprcookienotice]')].some((x) => x.getClientRects().length)), st = await tabState(sw, v.url);
  check(`settings saved, the banner stays (${path}): ${want}`, st?.consent === want && there === (want !== 'done') && !v.clicked.includes('accept'), `${v.clicked} ${st?.consent} ${st?.storedYes} ${there}`); await v.p.close();
}
const next = async (path) => {
  const w = await visit(path, { host: `${path.slice(1)}.test`, until: 'done', wait: 15000 }); await w.p.waitForTimeout(1500);
  const first = (await tabState(sw, w.url))?.consent, count = await refusedSoFar(); await w.p.reload(); await w.p.waitForTimeout(8000);
  return { ...w, first, second: await tabState(sw, w.url), drop: count - await refusedSoFar() };
};
for (const kind of ['', 'rule-']) for (const name of Object.keys(NEXT)) {
  v = await next(`/next-${kind}${name}`);
  check(`refused${kind && ' by a rule'}, and the next page tells Google ${name}: ${/yes|flips/.test(name) ? 'failed' : 'refused'}`, v.first === 'done' && v.second?.consent === (/yes|flips/.test(name) ? 'failed' : 'done') && v.drop === (/yes|flips/.test(name) ? 1 : 0), `${v.first} ${v.second?.consent} ${v.second?.storedYes} ${v.drop}`); await v.p.close();
}
function refusedSoFar() { return sw.evaluate(async () => (await chrome.storage.local.get('stats')).stats?.refused ?? 0); }
for (const [path, press] of [['/to-pay', 'reject'], ['/to-pay-settings', 'settings'], ['/to-pay-reload', '']]) {
  const host = `pl${path.length}.test`, before = await refusedSoFar();
  v = await visit(path, { host, until: 'wall', wait: 20000 }); await v.p.waitForTimeout(1500);
  check(`refusing leads to "pay or accept" (${path}): one press, a wall, not counted`, v.clicked.join() === press && (await tabState(sw, v.url))?.consent === 'wall' && v.there && await refusedSoFar() === before, `${v.clicked} ${(await tabState(sw, v.url))?.consent} ${before} ${await refusedSoFar()}`); await v.p.close();
  v = await visit(path, { host, until: 'wall', wait: 9000 }); await v.p.waitForTimeout(1500);
  check('… and on the next visit nothing is pressed', !v.clicked.length && v.state.consent === 'wall' && v.there, `${v.clicked} ${v.state.consent}`); await v.p.close();
}
v = await visit('/letter', { host: 'letter.test', wait: 9000 });
check('a newsletter pop-up with a price is no pay wall', !v.clicked.length && !v.state.consent, `${v.clicked} ${v.state.consent}`); await v.p.close();
PAGES['/getsbet'] = PAGES['/reader-learn-more-ro'].replace('aria-label="cookieconsent"', 'aria-label="cookieconsent" aria-describedby="cookieconsent:desc"');
for (const general of [false, true]) {
  await setSettings(sw, { general });
  v = await visit('/getsbet', { host: `gb${Number(general)}.test`, until: 'done', wait: 9000 }); await v.p.waitForTimeout(3000);
  check(`a notice with "learn more" and one button is hidden, nothing pressed (refuser ${general ? 'on' : 'off'})`, !v.clicked.length && !v.there && v.state.consent === 'done' && v.state.cosmetic, `${v.clicked} ${v.there} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
}
await setSettings(sw, { general: true });
for (const [path, want, what] of [['/groups-fixed', 'done', 'groups the site keeps on for everybody are no yes'], ['/groups-optout', 'failed', 'all groups still on after the refusal: a yes'], ['/groups-yes', 'failed', 'groups that were off before and are on now: a yes']]) {
  for (const general of [false, true]) {
    await setSettings(sw, { general });
    v = await visit(path, { host: `g${Number(general)}${path.slice(1)}.test`, until: 'done', wait: 12000 }); await v.p.waitForTimeout(4000);
    const now = await tabState(sw, v.p.url()); check(`OneTrust, ${what} (refuser ${general ? 'on' : 'off'})`, v.clicked.join() === 'reject' && now.consent === want, `${v.clicked} ${now.consent} ${now.storedYes}`); await v.p.close();
  }
}
v = await visit('/late-switches', { host: 'late.test', until: 'done', wait: 15000 });
check('switches that change a moment after the click: all off, then saved', v.clicked.at(-1) === 'save' && !v.clicked.includes('accept') && v.state.consent === 'done' && !v.there, `${v.clicked} ${v.state.consent}`); await v.p.close();
v = await visit('/rcb-sticky', { until: 'done', general: true, wait: 20000 });
check('buttons in a footer that sticks to the box, after a rule that gave up', v.clicked.join() === 'reject' && v.state.consent === 'done', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();
await setSettings(sw, { debug: true });
{ const p = await ctx.newPage(), lines = []; p.on('console', (m) => m.text().startsWith('declutter refuser:') && lines.push(m.text())); await p.goto('http://www.general.test/rcb-sticky'); await p.waitForTimeout(11000); await p.close();
  check('the debug switch says why in the page console', ['ended, result', 'take over: reader on its way', 'score', 'the banner is gone'].every((x) => lines.some((l) => l.includes(x))), `\n${lines.join('\n').slice(0, 3000)}`); }
await setSettings(sw, { debug: false });
v = await visit('/notice-cross', { until: 'done', wait: 9000 });
check('a notice with only a cross: closed, not "refused"', v.clicked.join() === 'close' && !v.there && v.state.consent === 'done' && v.state.cosmetic, `${v.clicked} ${v.state.consent} ${v.state.cosmetic}`); await v.p.close();
for (const path of ['/trustarc', '/trustarc-late']) {
  v = await visit(path, { until: 'done', wait: 9000 }); await v.p.waitForTimeout(4500);
  const s = await tabState(sw, v.url); check('a refusal whose rule did not wait for it: done, and it stays done (' + path + ')', v.clicked.join() === 'reject' && s.consent === 'done' && s.cmp === 'TrustArc-top', `${v.clicked} ${s.consent} ${s.cmp}`); await v.p.close();
}
v = await visit('/rule-yes', { until: 'failed', wait: 20000 });
check('a rule pressed the refusal and the page stored a yes: not "refused"', v.clicked.join() === 'reject' && v.state.consent === 'failed' && v.state.cmp === 'gear4music' && !!v.state.storedYes, `${v.clicked} ${v.state.consent} ${v.state.cmp} ${v.state.storedYes}`); await v.p.close();
v = await visit('/rulepressed', { until: 'failed', wait: 30000 });
await v.p.waitForTimeout(6000);
check('… never after a press that may have worked', (await v.p.evaluate(() => window.__clicked)).join() === 'reject' && v.state.cmp === 'gear4music', `${v.clicked} ${v.state.consent} ${v.state.cmp}`); await v.p.close();

await close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);

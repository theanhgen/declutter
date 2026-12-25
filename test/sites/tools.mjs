// Consent tools for the test sites. "real: true" = the published open-source package runs. The others are stand-ins
// with the same element names, buttons and page functions as the commercial tool, written for this test.
// Every tool ends up calling window.__apply({ analytics, marketing }) on a stored answer and after a new one.
import fs from 'node:fs';
import path from 'node:path';

const nm = path.resolve(import.meta.dirname, '../../node_modules');
const file = (p) => fs.readFileSync(path.join(nm, p));
export const packages = {
  '/npm/vanilla-cookieconsent/dist/cookieconsent.umd.js': [() => file('vanilla-cookieconsent/dist/cookieconsent.umd.js'), 'text/javascript'],
  '/npm/vanilla-cookieconsent/dist/cookieconsent.css': [() => file('vanilla-cookieconsent/dist/cookieconsent.css'), 'text/css'],
  '/npm/klaro/dist/klaro.js': [() => file('klaro/dist/klaro.js'), 'text/javascript'],
  '/npm/cookieconsent/build/cookieconsent.min.js': [() => file('cookieconsent/build/cookieconsent.min.js'), 'text/javascript'],
  '/npm/cookieconsent/build/cookieconsent.min.css': [() => file('cookieconsent/build/cookieconsent.min.css'), 'text/css'],
};
export const tarteFile = (p) => { try { return file(`tarteaucitronjs/${p.replace(/\.\./g, '')}`); } catch { return null; } };

const T = {
  en: { text: 'We use cookies to measure visits and to show you personalised ads. You can accept or refuse.', yes: 'Accept all', no: 'Reject all', set: 'Cookie settings', save: 'Save choices', a: 'Analytics', m: 'Marketing' },
  cs: { text: 'Používáme cookies k měření návštěvnosti a k cílení reklamy. Souhlas můžete udělit nebo odmítnout.', yes: 'Přijmout vše', no: 'Odmítnout vše', set: 'Nastavení cookies', save: 'Uložit nastavení', a: 'Analytické', m: 'Marketingové' },
  de: { text: 'Wir verwenden Cookies für Statistik und personalisierte Werbung. Sie können Ihre Einwilligung jederzeit widerrufen.', yes: 'Alle akzeptieren', no: 'Nur notwendige Cookies', set: 'Einstellungen', save: 'Auswahl speichern', a: 'Statistik', m: 'Marketing' },
  fr: { text: 'Nous utilisons des cookies pour mesurer l’audience et afficher des publicités personnalisées.', yes: 'Tout accepter', no: 'Continuer sans accepter', set: 'Paramétrer', save: 'Enregistrer mes choix', a: 'Mesure', m: 'Publicité' },
  pl: { text: 'Używamy plików cookie do analizy ruchu i reklam. Możesz wyrazić zgodę lub odmówić.', yes: 'Akceptuję wszystkie', no: 'Odrzuć wszystkie', set: 'Ustawienia', save: 'Zapisz', a: 'Analityczne', m: 'Marketingowe' },
  es: { text: 'Usamos cookies para analizar el tráfico y mostrar publicidad personalizada.', yes: 'Aceptar todas', no: 'Rechazar todas', set: 'Configurar', save: 'Guardar', a: 'Analíticas', m: 'Marketing' },
};
const S = `const setC=(n,v)=>{document.cookie=n+'='+encodeURIComponent(v)+'; path=/; max-age=15552000; SameSite=Lax'};const getC=(n)=>{const m=document.cookie.match(new RegExp('(?:^|; )'+n+'=([^;]*)'));return m&&decodeURIComponent(m[1])};`;
const ready = (f) => `(document.body?((f)=>f()):((f)=>addEventListener('DOMContentLoaded',f)))(()=>{${f}});`;
const bar = 'position:fixed;left:0;right:0;bottom:0;padding:22px;background:#fff;border-top:2px solid #334;z-index:99999;font:15px sans-serif';

/** A stand-in tool: html(texts) with buttons marked data-a="yes|no", stored under a cookie the real tool uses. */
const standIn = ({ src, html, read, write, api = '', box }) => (lang = 'en') => {
  const code = `(()=>{${S}const read=()=>{${read}};const write=(c)=>{${write}};
${api}
const stored=read();if(stored){window.__apply(stored);return}
${ready(`const w=document.createElement('div');w.innerHTML=${JSON.stringify(html(T[lang]))};document.body.appendChild(w);
 w.addEventListener('click',(e)=>{const b=e.target.closest('[data-a]');if(!b)return;const y=b.dataset.a==='yes';const c={analytics:y,marketing:y};write(c);${box ? `document.querySelector('${box}').remove()` : 'w.remove()'};window.__apply(c)});`)}
})();`;
  return { head: `<script src="${src}"></script>`, files: { [src]: code } };
};

export const tools = {
  // ---- real packages ----
  cookieconsent3: (lang = 'en') => {
    const t = T[lang];
    return { real: true, head: `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vanilla-cookieconsent/dist/cookieconsent.css"><script src="https://cdn.jsdelivr.net/npm/vanilla-cookieconsent/dist/cookieconsent.umd.js"></script>
<script>addEventListener('DOMContentLoaded',()=>{const go=()=>window.__apply({analytics:CookieConsent.acceptedCategory('analytics'),marketing:CookieConsent.acceptedCategory('marketing')});
CookieConsent.run({categories:{necessary:{enabled:true,readOnly:true},analytics:{},marketing:{}},onConsent:go,onChange:go,language:{default:'en',translations:{en:{consentModal:{title:'Cookies',description:${JSON.stringify(t.text)},acceptAllBtn:${JSON.stringify(t.yes)},acceptNecessaryBtn:${JSON.stringify(t.no)},showPreferencesBtn:${JSON.stringify(t.set)}},preferencesModal:{title:'Preferences',acceptAllBtn:${JSON.stringify(t.yes)},acceptNecessaryBtn:${JSON.stringify(t.no)},savePreferencesBtn:${JSON.stringify(t.save)},sections:[{title:'Analytics',linkedCategory:'analytics'},{title:'Marketing',linkedCategory:'marketing'}]}}}}})});</script>` };
  },
  klaro: () => ({ real: true, head: `<script>window.klaroConfig={version:1,elementID:'klaro',storageMethod:'cookie',cookieName:'klaro',mustConsent:false,acceptAll:true,hideDeclineAll:false,default:false,
translations:{en:{consentNotice:{description:'We use cookies and similar services for analytics and marketing.'},purposes:{analytics:{title:'Analytics'},marketing:{title:'Marketing'}}}},lang:'en',
services:[{name:'google-analytics',purposes:['analytics']},{name:'meta',purposes:['marketing']}],callback:()=>{clearTimeout(window.__k);window.__k=setTimeout(()=>{const m=klaro.getManager(window.klaroConfig);if(m.confirmed)window.__apply({analytics:!!m.consents['google-analytics'],marketing:!!m.consents.meta})},30)}};</script>
<script defer src="https://cdn.jsdelivr.net/npm/klaro/dist/klaro.js"></script>` }),
  osano: (lang = 'en') => ({ real: true, head: `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/cookieconsent/build/cookieconsent.min.css"><script src="https://cdn.jsdelivr.net/npm/cookieconsent/build/cookieconsent.min.js"></script>
<script>addEventListener('load',()=>{const go=(s)=>window.__apply({analytics:s==='allow',marketing:s==='allow'});cookieconsent.initialise({type:'opt-in',content:{message:${JSON.stringify(T[lang].text)},allow:${JSON.stringify(T[lang].yes)},deny:${JSON.stringify(T[lang].no)}},onInitialise:go,onStatusChange:function(s){go(s)}})});</script>` }),
  tarteaucitron: () => ({ real: true, head: `<script src="/tarteaucitron/tarteaucitron.js"></script><script>tarteaucitron.init({privacyUrl:'',hashtag:'#tac',cookieName:'tarteaucitron',orientation:'bottom',showAlertSmall:false,cookieslist:false,adblocker:false,DenyAllCta:true,AcceptAllCta:true,highPrivacy:true,handleBrowserDNTRequest:false,removeCredit:true,moreInfoLink:false,useExternalCss:false,readmoreLink:'',mandatory:true});
tarteaucitron.services.siteanalytics={key:'siteanalytics',type:'analytic',name:'Google Analytics',uri:'',needConsent:true,cookies:['_ga'],js:function(){window.__apply({analytics:true,marketing:false})}};
tarteaucitron.services.sitemeta={key:'sitemeta',type:'ads',name:'Meta',uri:'',needConsent:true,cookies:['_fbp'],js:function(){window.__apply({analytics:false,marketing:true})}};
(tarteaucitron.job=tarteaucitron.job||[]).push('siteanalytics','sitemeta');</script>` }),

  // ---- stand-ins ----
  onetrust: standIn({ src: 'https://cdn.cookielaw.org/scripttemplates/otSDKStub.js', box: '#onetrust-consent-sdk',
    html: (t) => `<div id="onetrust-consent-sdk"><div id="onetrust-banner-sdk" role="dialog" style="${bar}"><div id="onetrust-policy-text">${t.text}</div><div id="onetrust-button-group"><button id="onetrust-pc-btn-handler">${t.set}</button> <button id="onetrust-reject-all-handler" data-a="no">${t.no}</button> <button id="onetrust-accept-btn-handler" data-a="yes">${t.yes}</button></div></div></div>`,
    read: "if(!getC('OptanonAlertBoxClosed'))return null;const g=getC('OptanonConsent')||'';return{analytics:g.includes('C0002:1'),marketing:g.includes('C0004:1')}",
    write: "setC('OptanonConsent','isGpcEnabled=0&consentId='+crypto.randomUUID()+'&groups=C0001:1,C0002:'+(+c.analytics)+',C0004:'+(+c.marketing));setC('OptanonAlertBoxClosed',new Date().toISOString());fetch('https://privacyportal-eu.onetrust.com/request/v1/consentreceipts',{method:'POST',mode:'no-cors',body:'{}'})",
    api: 'window.OneTrust={IsAlertBoxClosed:()=>!!getC("OptanonAlertBoxClosed"),RejectAll(){},AllowAll(){}};' }),
  cookiebot: standIn({ src: 'https://consent.cookiebot.com/uc.js',
    html: (t) => `<div id="CybotCookiebotDialog" role="dialog" style="${bar}"><div id="CybotCookiebotDialogBodyContent">${t.text}</div><button id="CybotCookiebotDialogBodyButtonDecline" data-a="no">${t.no}</button> <button id="CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll" data-a="yes">${t.yes}</button></div>`,
    read: "const v=getC('CookieConsent');if(!v)return null;return{analytics:/statistics:true/.test(v),marketing:/marketing:true/.test(v)}",
    write: "setC('CookieConsent','{stamp:%27x%27,necessary:true,preferences:'+c.analytics+',statistics:'+c.analytics+',marketing:'+c.marketing+'}');Cookiebot.consent={necessary:true,preferences:c.analytics,statistics:c.analytics,marketing:c.marketing};Cookiebot.hasResponse=true;Cookiebot.declined=!c.marketing",
    api: 'const s0=read();window.Cookiebot={consent:{necessary:true,preferences:!!s0?.analytics,statistics:!!s0?.analytics,marketing:!!s0?.marketing},hasResponse:!!s0,declined:!!s0&&!s0.marketing};' }),
  cookieyes: standIn({ src: 'https://cdn-cookieyes.com/client_data/abc/script.js',
    html: (t) => `<div class="cky-consent-container cky-box-bottom-left" style="position:fixed;left:20px;bottom:20px;width:420px;background:#fff;padding:20px;border:1px solid #999;z-index:9999"><div class="cky-notice-des">${t.text}</div><button class="cky-btn cky-btn-reject" data-cky-tag="reject-button" data-a="no">${t.no}</button><button class="cky-btn cky-btn-accept" data-cky-tag="accept-button" data-a="yes">${t.yes}</button></div>`,
    read: "const v=getC('cookieyes-consent');if(!v||!/action:yes/.test(v))return null;return{analytics:/analytics:yes/.test(v),marketing:/advertisement:yes/.test(v)}",
    write: "const y=(b)=>b?'yes':'no';setC('cookieyes-consent','consentid:abc,consent:'+y(c.analytics)+',action:yes,necessary:yes,functional:'+y(c.analytics)+',analytics:'+y(c.analytics)+',advertisement:'+y(c.marketing))" }),
  complianz: standIn({ src: '/wp-content/plugins/complianz-gdpr/cookiebanner/js/complianz.min.js',
    html: (t) => `<div id="cmplz-cookiebanner-container"><div class="cmplz-cookiebanner cmplz-show" role="dialog" style="${bar}"><div class="cmplz-message">${t.text}</div><button class="cmplz-btn cmplz-accept" data-a="yes">${t.yes}</button><button class="cmplz-btn cmplz-deny" data-a="no">${t.no}</button></div></div>`,
    read: "if(getC('cmplz_banner-status')!=='dismissed')return null;return{analytics:getC('cmplz_statistics')==='allow',marketing:getC('cmplz_marketing')==='allow'}",
    write: "const y=(b)=>b?'allow':'deny';setC('cmplz_functional','allow');setC('cmplz_statistics',y(c.analytics));setC('cmplz_marketing',y(c.marketing));setC('cmplz_banner-status','dismissed')" }),
  didomi: standIn({ src: 'https://sdk.privacy-center.org/loader.js',
    html: (t) => `<div id="didomi-host"><div id="didomi-popup" class="didomi-popup-backdrop" style="position:fixed;inset:0;background:#0006;z-index:99999"><div class="didomi-popup-container didomi-popup-notice" role="dialog" style="background:#fff;margin:120px auto;width:520px;padding:24px"><div class="didomi-popup-notice-text">${t.text}</div><button id="didomi-notice-disagree-button" class="didomi-components-button" data-a="no">${t.no}</button><button id="didomi-notice-agree-button" class="didomi-components-button" data-a="yes">${t.yes}</button></div></div></div>`,
    read: "const v=getC('didomi_token');return v?JSON.parse(v):null", write: "setC('didomi_token',JSON.stringify(c));setC('euconsent-v2','CPXxRfAPXxRfAAfKABENB-CgAAAAAAAAAAYgAAAAAAAA')",
    api: 'window.Didomi={getUserConsentStatusForAll:()=>{const c=read()||{};const on=[];if(c.analytics)on.push("measure");if(c.marketing)on.push("ads");return{purposes:{enabled:on,disabled:on.length?[]:["measure","ads"]},vendors:{enabled:[],disabled:[]}}},shouldConsentBeCollected:()=>!read()};' }),
  cookiescript: standIn({ src: 'https://cdn.cookie-script.com/s/abc.js',
    html: (t) => `<div id="cookiescript_injected" style="${bar}"><div id="cookiescript_description">${t.text}</div><div id="cookiescript_buttons"><div id="cookiescript_accept" role="button" tabindex="0" data-a="yes">${t.yes}</div><div id="cookiescript_reject" role="button" tabindex="0" data-a="no">${t.no}</div></div></div>`,
    read: "const v=getC('CookieScriptConsent');if(!v)return null;const a=JSON.parse(v).action==='accept';return{analytics:a,marketing:a}", write: "setC('CookieScriptConsent',JSON.stringify({action:c.marketing?'accept':'reject',categories:c.marketing?'[\"targeting\",\"performance\"]':'[]'}))" }),
  // Buttons inside a shadow root, as Usercentrics does.
  usercentrics: (lang = 'de') => { const t = T[lang]; const src = 'https://app.usercentrics.eu/browser-ui/latest/loader.js';
    return { head: `<script id="usercentrics-cmp" src="${src}"></script>`, files: { [src]: `(()=>{${S}const read=()=>{const v=localStorage.getItem('uc_settings');return v?JSON.parse(v):null};
window.UC_UI={isInitialized:()=>true,isConsentRequired:()=>!read(),getServicesBaseInfo:()=>{const c=read()||{};return[{name:'Google Analytics',categorySlug:'statistics',consent:{status:!!c.analytics}},{name:'Meta Pixel',categorySlug:'marketing',consent:{status:!!c.marketing}},{name:'Session',categorySlug:'essential',isEssential:true,consent:{status:true}}]}};
const s=read();if(s){window.__apply(s);return}
${ready(`const h=document.createElement('div');h.id='usercentrics-root';document.body.appendChild(h);const r=h.attachShadow({mode:'open'});r.innerHTML=${JSON.stringify(`<div data-testid="uc-default-banner" role="dialog" aria-modal="true" style="${bar}"><p>${t.text}</p><button data-testid="uc-more-button">${t.set}</button><button data-testid="uc-deny-all-button" data-a="no">Alles ablehnen</button><button data-testid="uc-accept-all-button" data-a="yes">${t.yes}</button></div>`)};
r.addEventListener('click',(e)=>{const b=e.target.closest('[data-a]');if(!b)return;const y=b.dataset.a==='yes';const c={analytics:y,marketing:y};localStorage.setItem('uc_settings',JSON.stringify(c));h.remove();window.__apply(c)});`)}})();` } }; },
  // Banner in a frame of another host, as Sourcepoint does.
  sourcepoint: (lang = 'en') => { const t = T[lang];
    return { head: `<script src="https://cdn.privacy-mgmt.com/unified/wrapperMessagingWithoutDetection.js"></script>`, files: {
      'https://cdn.privacy-mgmt.com/unified/wrapperMessagingWithoutDetection.js': `(()=>{${S}const v=getC('consentUUID');if(v){const y=v.startsWith('y');window.__apply({analytics:y,marketing:y});return}
${ready("const d=document.createElement('div');d.id='sp_message_container_1';d.style='position:fixed;inset:0;background:#0007;z-index:99999';d.innerHTML='<iframe id=\"sp_message_iframe_1\" title=\"SP Consent Message\" src=\"https://cdn.privacy-mgmt.com/index.html?message_id=1\" style=\"width:640px;height:300px;margin:120px;background:#fff;border:0\"></iframe>';document.body.appendChild(d);addEventListener('message',(e)=>{if(e.origin!=='https://cdn.privacy-mgmt.com')return;const y=e.data==='yes';setC('consentUUID',(y?'y':'n')+crypto.randomUUID());d.remove();window.__apply({analytics:y,marketing:y})});")}})();`,
      'https://cdn.privacy-mgmt.com/index.html': { type: 'text/html', body: `<body style="font:16px sans-serif;padding:20px"><div id="notice" class="message-container" role="dialog"><p>${t.text}</p><button title="${t.no}" class="message-component message-button sp_choice_type_13" onclick="parent.postMessage('no','*')">${t.no}</button><button title="${t.yes}" class="message-component message-button sp_choice_type_11" onclick="parent.postMessage('yes','*')">${t.yes}</button></div></body>` } } }; },
  // Home-made banners. style: how the "no" is offered.
  home: (lang = 'en', { style = 'button', delay = 0, onScroll = false, keep = true, reload = false, no, wrongNo = false, text } = {}) => {
    const t = T[lang]; const label = no ?? t.no;
    const noHtml = { button: `<button class="ck-no" data-a="no">${label}</button>`, link: `<a href="#" class="ck-link" data-a="no" style="position:absolute;top:8px;right:16px">${label}</a>`, div: `<div class="ck-btn" onclick="" data-a="no" style="display:inline-block;padding:8px;cursor:pointer">${label}</div>`, none: '', settings: `<button class="ck-set" data-s="1">${t.set}</button>` }[style];
    const code = `(()=>{${S}const v=getC('site_cookie_choice');const say=(c)=>{${keep ? "setC('site_cookie_choice',JSON.stringify(c));" : ''}${reload ? 'location.reload();' : 'window.__apply(c)'}};if(v){window.__apply(JSON.parse(v));return}
const show=()=>{const w=document.createElement('div');w.className='cookie-lista';w.style='${bar}';w.innerHTML=${JSON.stringify(`<p>${text ?? t.text}</p>${noHtml} <button class="ck-yes" data-a="yes">${t.yes}</button>`)};document.body.appendChild(w);
w.addEventListener('click',(e)=>{const s=e.target.closest('[data-s]');if(s){w.innerHTML=${JSON.stringify(`<p>${t.text}</p><label><input type="checkbox" checked disabled> OK</label> <label><input type="checkbox" id="ckA" checked> ${t.a}</label> <label><input type="checkbox" id="ckM" checked> ${t.m}</label> <button data-v="1">${t.save}</button>`)};return}
if(e.target.closest('[data-v]')){const c={analytics:w.querySelector('#ckA').checked,marketing:w.querySelector('#ckM').checked};w.remove();say(c);return}
const b=e.target.closest('[data-a]');if(!b)return;e.preventDefault();const y=b.dataset.a==='yes'${wrongNo ? '||true' : ''};w.remove();say({analytics:y,marketing:y})})};
${ready(onScroll ? "let d=0;addEventListener('scroll',()=>{if(!d++)show()})" : `setTimeout(show,${delay})`)}})();`;
    return { head: '<script src="/js/cookie-lista.js"></script>', files: { '/js/cookie-lista.js': code } };
  },
};
export const texts = T;

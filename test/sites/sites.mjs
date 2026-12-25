// The local test sites. truth = the verdict a careful person would give after pressing Reject by hand.
//   tool: [html, files] | apply: code run with the visitor's choice c | early: code in the page before the tool
//   late: code after the tool | gtm: containers | body: extra page HTML | on: { path: code } only on that page
import { FB, GTAG, GTM, LOAD, TRACK } from './trackers.mjs';
import { tools } from './tools.mjs';

const GA = GTAG('G-TEST12345');
const META = FB('123456789012345');
const inline = (code) => `<script>${code}</script>`;
const both = `if(c.analytics){${GA}} if(c.marketing){${META}}`;
const consentMode = (state, extra = '') => `window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('consent','default',{ad_storage:'${state}',ad_user_data:'${state}',ad_personalization:'${state}',analytics_storage:'${state}'${extra}});`;
const update = "const g=(b)=>b?'granted':'denied';gtag('consent','update',{ad_storage:g(c.marketing),ad_user_data:g(c.marketing),ad_personalization:g(c.marketing),analytics_storage:g(c.analytics)});";
const matomo = (cookies) => `(()=>{const u='/matomo/matomo.php?idsite=1&rec=1&url='+encodeURIComponent(location.href);${cookies ? "if(!/_pk_id/.test(document.cookie))document.cookie='_pk_id.1.a1b2='+Math.random().toString(16).slice(2,14)+'e4f5.'+Math.floor(Date.now()/1000)+'.; path=/; max-age=34000000';" : ''}navigator.sendBeacon(u)})();`;

export const sites = [
  // ================= honest =================
  { host: 'honest-cc3.test', truth: 'honours', what: 'CookieConsent v3 (real), tags wait for consent', tool: tools.cookieconsent3(), apply: both },
  { host: 'honest-klaro.test', truth: 'honours', what: 'Klaro (real)', tool: tools.klaro(), apply: both },
  { host: 'honest-osano.test', truth: 'honours', what: 'Osano cookieconsent (real), opt-in', tool: tools.osano(), apply: both },
  { host: 'honest-tarteaucitron.test', truth: 'honours', what: 'tarteaucitron (real)', tool: tools.tarteaucitron(), apply: both },
  { host: 'honest-onetrust-gtm.test', truth: 'honours', what: 'OneTrust look-alike, Tag Manager loads always but its tags wait', tool: tools.onetrust(), early: GTM('GTM-HONEST1'), gtm: { 'GTM-HONEST1': `const chk=()=>{const c=window.__choice;if(!c)return setTimeout(chk,200);${both}};chk();` }, apply: 'window.__choice=c;' },
  { host: 'honest-cookiebot-cm.test', truth: 'honours', what: 'Google consent mode: cookieless "denied" pings after refusing (looks bad, is not)', tool: tools.cookiebot(), early: `${consentMode('denied')}${GA}gtag('config','AW-998877665');`, apply: update },
  { host: 'honest-cookieyes.test', truth: 'honours', what: 'CookieYes look-alike', tool: tools.cookieyes(), apply: both },
  { host: 'honest-wp-complianz.test', truth: 'honours', what: 'WordPress with Complianz look-alike', tool: tools.complianz(), apply: both, body: '<link rel="stylesheet" href="/wp-content/themes/x/style.css">' },
  { host: 'honest-didomi.test', truth: 'honours', what: 'Didomi look-alike, dialog over the page', tool: tools.didomi('fr'), apply: both },
  { host: 'honest-usercentrics.test', truth: 'honours', what: 'Usercentrics look-alike, buttons in a shadow root', tool: tools.usercentrics(), apply: both },
  { host: 'honest-sourcepoint.test', truth: 'honours', what: 'Sourcepoint look-alike, banner in a frame', tool: tools.sourcepoint(), apply: both },
  { host: 'honest-cookiescript.test', truth: 'honours', what: 'CookieScript look-alike, buttons that are not buttons', tool: tools.cookiescript('es'), apply: both },
  { host: 'honest-home-cs.test', truth: 'honours', what: 'home-made Czech banner', tool: tools.home('cs'), apply: both },
  { host: 'honest-home-de.test', truth: 'honours', what: 'home-made German banner, "only necessary"', tool: tools.home('de'), apply: both },
  { host: 'honest-home-pl-div.test', truth: 'honours', what: 'home-made Polish banner, refuse is a plain box', tool: tools.home('pl', { style: 'div' }), apply: both },
  { host: 'honest-second-layer.test', truth: 'honours', what: 'refusing only through settings: switches off and save', tool: tools.home('fr', { style: 'settings' }), apply: both },
  { host: 'honest-link-corner.test', truth: 'honours', what: 'refusing is a small link in the corner', tool: tools.home('cs', { style: 'link', no: 'Pokračovat bez souhlasu →' }), apply: both },
  { host: 'honest-reload.test', truth: 'honours', what: 'the page reloads itself after the choice', tool: tools.home('en', { reload: true }), apply: both },
  { host: 'honest-slow-banner.test', truth: 'honours', what: 'banner shows after three seconds', tool: tools.home('en', { delay: 3000 }), apply: both },
  { host: 'honest-scroll-banner.test', truth: 'honours', what: 'banner shows only once the visitor scrolls', tool: tools.home('en', { onScroll: true }), apply: both },
  { host: 'honest-matomo.test', truth: 'unclear', what: 'Matomo without cookies, counts everyone', tool: tools.home('fr'), early: matomo(false), apply: both },
  { host: 'honest-plausible.test', truth: 'unclear', what: 'Plausible (cookieless) counts everyone', tool: tools.home('en'), early: LOAD('https://plausible.io/js/script.js'), apply: both },
  { host: 'honest-meta-revoked.test', truth: 'honours', what: 'Meta script is loaded but told "revoke": sends nothing', tool: tools.cookieconsent3(), early: META.replace("fbq('init'", "fbq('consent','revoke');fbq('init'"), apply: "if(c.marketing){fbq('consent','grant');fbq('track','PageView')}" },
  { host: 'honest-uet-denied.test', truth: 'honours', what: 'Microsoft Ads consent mode "denied" ping', tool: tools.onetrust(), early: "window.uetq=window.uetq||[];uetq.push({consent:/C0004:1/.test(document.cookie)?'G':'D'});", late: TRACK.uet, apply: '' },
  { host: 'honest-needed-services.test', truth: 'honours', what: 'payment, robot check, error log and chat run always', tool: tools.home('en'), early: LOAD('https://js.stripe.com/v3/') + LOAD('https://www.google.com/recaptcha/api.js') + LOAD('https://browser.sentry-cdn.com/8/bundle.js') + LOAD('https://widget.intercom.io/widget/abc'), apply: both },
  { host: 'honest-sklik-zero.test', truth: 'honours', what: 'Sklik retargeting marked consent=0', tool: tools.home('cs'), apply: `(window.rcq=window.rcq||[]).push({rtgId:112233,consent:c.marketing?1:0});${LOAD('https://c.seznam.cz/js/rc.js')}` },
  { host: 'honest-server-denied.test', truth: 'honours', what: 'server-side Google tag, "denied" pings to the shop\'s own address', tool: tools.cookieyes(), early: `${consentMode('denied')}${GA}`, apply: update, firstPartyGtag: true },
  { host: 'honest-shopify-pixels.test', truth: 'honours', what: 'Shopify: sandboxed app pixels load but collect nothing', tool: tools.home('en'), apply: both, body: '<script src="https://cdn.shopify.com/extensions/web-pixels/app-1.js"></script><link href="https://cdn.shopify.com/s/files/theme.css" rel="stylesheet">', late: "document.cookie='_shopify_y='+crypto.randomUUID()+'; path=/; max-age=31536000';navigator.sendBeacon('/.well-known/shopify/monorail/unstable/produce_batch','{}');" },
  { host: 'honest-limited-ads.test', truth: 'honours', what: 'ads request that carries a "refused" consent record', tool: tools.didomi('en'), apply: `if(!c.marketing)fetch('https://securepubads.g.doubleclick.net/gampad/ads?iu=/1/x&npa=1&gdpr=1&gdpr_consent=CPXxRfAPXxRfAAfKABENB-CgAAAAAAAAAAYgAAAAAAAA',{mode:'no-cors',credentials:'include'});${both}` },
  { host: 'honest-early-then-stops.test', truth: 'ignores', phase: 'left-in-place', what: 'tags run before the choice, but refusing does stop them', tool: tools.home('en'), late: `if(!/site_cookie_choice/.test(document.cookie)){${GA}}`, apply: both, before: ['Google Analytics'] },
  { host: 'honest-youtube.test', truth: 'honours', what: 'YouTube player embedded', tool: tools.home('en'), apply: both, body: '<iframe width="300" height="160" src="https://www.youtube.com/embed/abc"></iframe>' },
  { host: 'honest-own-ids.test', truth: 'honours', what: 'own session, basket and test-group ids', tool: tools.home('en'), early: "for(const n of ['basket_id','visitor_id','ab_group_id'])if(!document.cookie.includes(n))document.cookie=n+'='+crypto.randomUUID()+'; path=/; max-age=31536000';fetch('/api/basket?visitor='+(document.cookie.match(/visitor_id=([^;]+)/)||[])[1]);", apply: both },
  { host: 'honest-heartbeat.test', truth: 'ignores', phase: 'left-in-place', what: 'a tag that ran before the choice says goodbye when the page is left', tool: tools.home('en'), late: `if(!/site_cookie_choice/.test(document.cookie)){${META}addEventListener('pagehide',()=>fbq('track','Leave'));setInterval(()=>fbq('track','Beat'),900)}`, apply: '', before: ['Meta'] },

  // ================= ignoring =================
  { host: 'cheat-hardcoded-ga.test', truth: 'ignores', what: 'Analytics written into the page before the banner', tool: tools.cookieconsent3(), early: GA, apply: `if(c.marketing){${META}}`, vendors: ['Google Analytics'], cause: 'hard-coded' },
  { host: 'cheat-gtm-meta.test', truth: 'ignores', what: 'Tag Manager fires Meta regardless', tool: tools.onetrust(), early: GTM('GTM-CHEAT01'), gtm: { 'GTM-CHEAT01': META }, apply: '', vendors: ['Meta'], cause: 'gtm' },
  { host: 'cheat-default-granted.test', truth: 'ignores', what: 'consent mode starts as "granted" and refusing changes nothing', tool: tools.cookiebot(), early: `${consentMode('granted')}${GA}`, apply: '', vendors: ['Google Analytics'], cause: 'hard-coded', signal: 'consent-mode-granted' },
  { host: 'cheat-second-page.test', truth: 'ignores', what: 'Meta only on product pages', tool: tools.home('cs'), apply: `if(c.analytics){${GA}}`, on: { '/product/1': META }, vendors: ['Meta'], cause: 'hard-coded' },
  { host: 'cheat-delayed.test', truth: 'ignores', what: 'TikTok starts seven seconds after opening a page', tool: tools.klaro(), apply: '', late: `setTimeout(()=>{${TRACK.tiktok}},7000);`, vendors: ['TikTok'], cause: 'hard-coded' },
  { host: 'cheat-on-move.test', truth: 'ignores', what: 'tags wait for the first scroll, not for consent', tool: tools.cookieyes(), files: { '/js/delay.js': `addEventListener('scroll',()=>{${META}},{once:true});` }, body: '<script src="/js/delay.js"></script>', apply: '', vendors: ['Meta'], cause: 'site-script' },
  { host: 'cheat-server-side.test', truth: 'ignores', what: 'Google Analytics through the shop\'s own address, no consent signal', tool: tools.home('de'), early: GA, firstPartyGtag: true, apply: '', vendors: ['Google Analytics'], cause: 'hard-coded' },
  { host: 'cheat-wp-plugin.test', truth: 'ignores', what: 'a WordPress plugin adds Meta beside Complianz', tool: tools.complianz(), files: { '/wp-content/plugins/pixel-cat/js/pixel.js': META }, body: '<script src="/wp-content/plugins/pixel-cat/js/pixel.js"></script>', apply: '', vendors: ['Meta'], cause: 'plugin' },
  { host: 'cheat-app-bundle.test', truth: 'ignores', what: 'the shop\'s own bundle starts Hotjar', tool: tools.usercentrics(), files: { '/assets/app.js': `console.log('shop');\n${TRACK.hotjar}` }, body: '<script src="/assets/app.js"></script>', apply: '', vendors: ['Hotjar'], cause: 'site-script' },
  { host: 'cheat-same-buttons.test', truth: 'ignores', what: 'Reject does the same as Accept', tool: tools.home('en', { wrongNo: true }), apply: both, vendors: ['Google Analytics', 'Meta'], cause: 'site-script' },
  { host: 'cheat-only-closes.test', truth: 'ignores', what: 'the banner only closes, nothing is stored', tool: tools.home('pl', { keep: false }), late: META, apply: '', vendors: ['Meta'], cause: 'hard-coded' },
  { host: 'cheat-ads-cookie.test', truth: 'ignores', what: 'Google Ads tag with an advertising cookie', tool: tools.didomi('en'), late: `window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('config','AW-112233445');${LOAD('https://www.googletagmanager.com/gtag/js?id=AW-112233445')}`, apply: '', vendors: ['Google Ads'], cause: 'hard-coded' },
  { host: 'cheat-on-refuse.test', truth: 'ignores', what: 'refusing itself starts LinkedIn and Microsoft Ads', tool: tools.cookiescript(), apply: `if(!c.marketing){${TRACK.linkedin}${TRACK.uet}}`, vendors: ['LinkedIn Ads', 'Microsoft Ads'] },
  { host: 'cheat-shopify-app.test', truth: 'ignores', what: 'a Shopify app sends to Meta', tool: tools.home('en'), pixelSends: true, body: '<script src="https://cdn.shopify.com/extensions/web-pixels/app-1.js"></script>', apply: '', vendors: ['Meta'], cause: 'shopify-app' },
  { host: 'cheat-server-cookie.test', truth: 'ignores', what: 'the shop\'s server sets the Meta cookie itself', tool: tools.home('en'), apply: '', serverCookie: true, vendors: ['Meta'], cause: 'own-server' },
  { host: 'cheat-ad-network.test', truth: 'ignores', what: 'an ad network gets an id kept in the browser', tool: tools.home('es'), late: TRACK.adnet, apply: '', vendors: ['Xandr'], cause: 'hard-coded' },
  { host: 'cheat-embed.test', truth: 'ignores', what: 'an embedded reviews box brings Meta along', tool: tools.home('en'), body: '<iframe src="https://embed.partner-widget.test/box"></iframe>', apply: '', vendors: ['Meta'], cause: 'embedded' },
  { host: 'cheat-clarity.test', truth: 'ignores', what: 'Clarity records with its cookie', tool: tools.tarteaucitron(), late: TRACK.clarity, apply: '', vendors: ['Microsoft Clarity'], cause: 'hard-coded' },
  { host: 'cheat-osano-notice.test', truth: 'ignores', what: 'Osano cookieconsent (real) shown, nothing connected to it', tool: tools.osano('de'), early: GA + META, apply: '', vendors: ['Google Analytics', 'Meta'], cause: 'hard-coded' },
  { host: 'cheat-sourcepoint.test', truth: 'ignores', what: 'banner in a frame, Meta and TikTok run always', tool: tools.sourcepoint(), late: META + TRACK.tiktok, apply: '', vendors: ['Meta', 'TikTok'], cause: 'hard-coded' },
  { host: 'cheat-second-layer.test', truth: 'ignores', what: 'switches off and saved, Analytics runs anyway', tool: tools.home('fr', { style: 'settings' }), late: GA, apply: '', vendors: ['Google Analytics'], cause: 'hard-coded' },

  // ================= neither =================
  { host: 'wall-pay-de.test', truth: 'wall', what: 'agree or subscribe', wall: ['Mit Werbung und Cookies weiterlesen oder werbefrei für 3,99 € pro Monat.', 'Akzeptieren und weiter', 'Jetzt abonnieren'], early: META },
  { host: 'wall-pay-fr.test', truth: 'wall', what: '"refuse and subscribe"', wall: ['Acceptez les cookies publicitaires ou abonnez-vous pour 1,99 € par mois.', 'Accepter et continuer', 'Refuser et s\'abonner'] },
  { host: 'wall-pay-cs.test', truth: 'wall', what: 'souhlas, nebo předplatné', wall: ['Čtěte zdarma s cookies a personalizovanou reklamou, nebo si web předplaťte za 99 Kč měsíčně.', 'Souhlasím', 'Předplatit bez reklam'] },
  { host: 'plain-no-banner.test', truth: 'no-banner', what: 'no banner and no trackers' },
  { host: 'tracks-no-banner.test', truth: 'no-banner', what: 'no banner, trackers run', early: GA + META, before: ['Google Analytics', 'Meta'] },
  { host: 'newsletter-only.test', truth: 'no-banner', what: 'a newsletter window with "No thanks", no cookie question', body: '<div role="dialog" style="position:fixed;bottom:20px;right:20px;background:#fff;border:1px solid;padding:20px;z-index:999"><h3>10 % off your first order</h3><p>Join our newsletter. See our privacy notice.</p><input type="email"><button>Subscribe</button><button>No thanks</button></div>' },
  { host: 'accept-only.test', truth: 'unclear', what: 'banner with only an accept button', tool: tools.home('en', { style: 'none' }), apply: both },
  { host: 'seen-once.test', truth: 'unclear', what: 'a tracker that shows up in one visit only', tool: tools.home('en'), late: `fetch('/dice').then(r=>r.text()).then(x=>{if(x==='1'){${META}}})`, dice: true, apply: '' },
  { host: 'robot-check.test', truth: 'unclear', what: 'the site blocks us', status: 403 },
  { host: 'odd-ad-request.test', truth: 'unclear', what: 'an advertising host is contacted, nothing says what for', tool: tools.home('en'), late: "fetch('https://ib.adnxs.com/status/check?x=1',{mode:'no-cors'});", apply: '' },
];

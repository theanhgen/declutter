// The made-up pages for test/accept-rules.mjs: for each autoconsent rule with accept steps, an address its urlPattern
// matches and the description of a banner (built in the page by accept-page.js) with an accept button, the rule's own
// refuse and settings buttons, and a decoy reject button.
import fs from 'node:fs';
import path from 'node:path';
import { root } from './lib.mjs';

export const allRules = () => JSON.parse(fs.readFileSync(path.join(root, 'node_modules/@duckduckgo/autoconsent/rules/rules.json'), 'utf8')).autoconsent;
// Accept steps upstream has wrong, as corrected for the extension.
const FIXES = JSON.parse(fs.readFileSync(path.join(root, 'data/accept-fixes.json'), 'utf8'));
export const acceptRules = () => allRules().filter((r) => r.optIn?.length);

// ---- which button accepts ----
// Read off the button's own name (id, class, attribute values, XPath text), whichever list of the rule it stands in: the
// page must not simply believe the accept steps. Refusing words win ("accept only necessary" refuses).
const REJECT = /reject|refus|declin|deny|denied|disagree|disallow|dis-?agree|decline|optout|opt[-_]?out|necess|essential|required|minim|ablehn|verweiger|weiger|afvis|avvis|avslå|odmit|odmítn|odrzu|rifiut|rechaz|recus|rejeit|nödvänd|nodvandig|noodzak|notwend|nezbytn|functional|only|without|continue-?without|(^|[^a-z])no(ne)?([^a-z]|$)|not[-_ ]?accept|do not|unaccept|nur|disable|alleen|uniquement|solo |endast/i;
const ACCEPT = /accept|agree|allow|akzept|accett|acept|aceit|akcept|akkoord|acord|godk[aä]n|godta|tillad|till[aå]t|souhlas|p[řr]ij[ií]m|zgadzam|zgoda|zustimm|einverstanden|erlaub|(^|[^a-z])ok(ay)?([^a-z]|$)|got-?_?\s?it|approve|enable-?all|select-?all|all-?consent|consent-?all|save-?all|confirm-?all|yes|opt-?_?in([^a-z]|$)|受け入れ|同意|submit-?all|primary|positive/i;
const OTHER = /setting|preferenc|customi[sz]e|manage|config|option|detail|more|save|toggle|checkbox|:checked|switch|choice|select(ion)?|adjust/i;
// Weaker words: the one button of a notice, "all", or plain consent.
const WEAK = /(^|[^a-z])all([^a-z]|$)|all$|consent-?_?(btn|button|give|granted)|(give|grant)-?_?consent|confirm|submit|apply|dismiss|close|continue|enable|understand/i;
// Names that say the wrong thing when read word by word, read by hand.
const BY_HAND = {
  'wiki.gg': { '.mw-cookiewarning-container button[name=disablecookiewarning]': 'accept' }, // "OK" on a notice: disables the warning
  'depop': { '#consentManagerMainDialog .accept-or-reject-all-button-row button': 'accept' }, // the row of both; accept is first
  'bricklink': { '.blp-necessary-cookies-banner__button': 'accept' }, // the only button of a "necessary cookies" notice
};
// Buttons the accept steps reach through a page function, or should reach (blocksy, see data/accept-fixes.json).
const BUTTONS = {
  'microsoft.com': ['#wcpConsentBannerCtrl > div > button'],
  'bing.com-notice': ['#b_notificationContainer.bnp_ttc #bnp_ttc_close'],
  'bing.com-notice-cosmetic': [],
  'blocksy': ['.cookie-notification .ct-cookies-accept-button'],
};
// Notices whose accept steps only hide them: there is no button to press, so declutter must say "banner hidden".
export const HIDE_ONLY = ['shouldianswer', 'bing.com-notice-cosmetic', 'eroticiracconti-it', 'samsung.com'];
// Banners whose buttons a rule tells apart by position only, or that need a real document in their frame: written by hand
// after the rule's selectors for both answers. data-role is what the button does on this site.
const at = 'data-part style="position:fixed;left:0;bottom:0;width:600px;min-height:80px;background:#eee"';
const btn = (role, attrs = '') => `<button data-role="${role}" ${attrs}>${{ accept: 'Accept all', reject: 'Reject all', other: 'Settings' }[role]}</button>`;
const text = '<p>This site uses cookies to measure visits and show you advertising.</p>', decoy = '<button data-role="reject">Reject everything</button>';
const appConsent = (src, frame, buttons) => `<script type="text/plain" src="${src}core.bundle.js"></script>
  <iframe ${at} srcdoc="${`<body><div id='${frame}'></div>${text}${buttons}${decoy}`.replace(/"/g, '&quot;')}"></iframe>`;
const HAND = {
  'AppConsent legacy': appConsent('https://cdn.appconsent.io/tcf2/1/', 'frame-root', `${btn('reject', "class='button__skip'")}${btn('accept', "class='button__acceptAll'")}`),
  'ccm-net': appConsent('https://cdn.appconsent.io/tcf2/1/', 'frame-root', `${btn('reject', "class='button__skip'")}${btn('accept', "class='button__acceptAll'")}`),
  AppConsent: appConsent('https://cdn.appconsent.io/tcf2-clear/1/', 'https://cdn.appconsent.io/tcf2-clear/', `${btn('reject', "class='button__refuseAll'")}${btn('accept', "class='button__acceptAll'")}`),
  'cookiejs-modal': `<div class="cookiejs-banner-wrapper modal" ${at}><div class="cookiejs-banner-text">${text}</div><ul><li class="cookiejs-banner-li">${btn('accept')}</li><li class="cookiejs-banner-li">${btn('reject')}</li></ul>${decoy}</div>`,
  mittanbud: `<div role="dialog" ${at}><div role="tablist"><button>Consent</button><button>Details</button><button>About</button></div>${text}<button id="necessary" role="switch">Necessary</button><button id="marketing" role="switch">Marketing</button>
    <div>${btn('accept')}${btn('other')}${btn('reject')}</div>${decoy}</div>`,
  primeconsent: `<div class="azpp-cookie-consent" ${at}><div class="banner-main">${text}<div class="button-group">${btn('other')}${btn('reject')}${btn('accept')}</div></div>${decoy}</div>`,
  'sitevision-iw-cookie': `<div class="sv-iw-cookie" data-part><div id="cookie-banner" style="position:fixed;bottom:0;width:600px">${text}${btn('other')}${btn('reject')}${btn('accept')}</div>${decoy}</div>`,
  'tri-table': `<div class="app_gdpr--x1" ${at}>${text}<div>${btn('reject')}${btn('accept')}</div>${decoy}</div>`,
  'truevault-polaris': `<div id="polaris-css-lockdown-container" ${at}><div id="polaris-consent-widgets"><div class="polaris-consent-widget">${text}<div class="polaris-consent-widget__actions">${btn('other')}${btn('reject')}${btn('accept')}</div></div></div>${decoy}</div>`,
  adultfriendfinder: `<div class="fullpageCover" ${at}><a href="/go/page/privacy.html">Privacy</a>${text}<div><div class="rounded-full" data-role="accept">Accept all</div><div class="rounded-full" data-role="reject">Reject all</div></div>${decoy}</div>`,
  airbnb: `<div data-testid="main-cookies-banner-container" ${at}><section><div><div>${text}</div><div><div>${btn('accept')}</div><div>${btn('reject')}</div></div></div></section>${decoy}</div>`,
  babylist: `<div data-react-class="CookieNotice" ${at}>${text}<button data-role="accept">Got it</button>${decoy}</div>`, // a notice: its button is the only one it has
  'react-cookie-consent-cosmetic': `<div class="CookieConsent" ${at}>${text}<div><button id="rcc-confirm-button" data-role="accept">I understand</button></div></div><div data-part>${decoy}</div>`, // the rule is for notices without a reject button
  figma: `<div id="app"><div role="alertdialog" style="position:fixed;bottom:0;width:600px">${text}<div><button data-role="accept"><span class="btn-text">Allow all cookies</span></button><button data-role="reject"><span class="btn-text">Do not allow</span></button></div>${decoy}</div></div>`.replace('<div id="app">', '<div id="app" data-part>'),
  publicmobile: `<div data-testid="cookie-consent-sticky-footer" aria-hidden="false" ${at}>${text}<div>${btn('other', 'aria-label="Settings"')}${btn('accept', 'aria-label="Accept all"')}</div>${decoy}</div>`,
  'generalitat-catalunya': `<gov-core-cookies data-part><div class="cl-cookies__bar" style="position:fixed;bottom:0;width:600px">${text}<gov-core-button>${btn('other')}</gov-core-button><gov-core-button>${btn('accept')}</gov-core-button></div>${decoy}</gov-core-cookies>`,
  'google-consent-standalone': `<div ${at}>${text}<a href="https://policies.google.com/technologies/cookies">Cookies</a>${[true, false].map((only) => `<form action="https://consent.google.com/save"><input type="hidden" name="set_eom" value="${only}">${btn(only ? 'reject' : 'accept')}</form>`).join('')}${decoy}</div>`,
  'youtube-desktop': `<ytd-consent-bump-v2-lightbox ${at}><tp-yt-paper-dialog>${text}<a href="https://consent.youtube.com/d">More</a><div class="eom-buttons"><div class="eom-button-row"><ytd-button-renderer>${btn('reject')}</ytd-button-renderer><ytd-button-renderer>${btn('accept')}</ytd-button-renderer></div></div></tp-yt-paper-dialog>${decoy}</ytd-consent-bump-v2-lightbox>`,
  websale: `<div ${at}>${text}<button class="ws_useragreement4alls" data-role="accept">Alle akzeptieren</button><button onclick="ws_agreementcookies_set()" data-role="reject">Nur notwendige</button>${decoy}</div>`,
};
// The button itself, then what holds it. Without :not(…) (what it is not) and position words (only-child, …).
const names = (sel) => {
  const s = [sel].flat().at(-1);
  if (s.startsWith('xpath/')) return [s.split(/\/\/?(?=[\w*]+\[)/).at(-1)];
  // A sibling before it (#deny ~ button) is another button.
  const parts = s.split(',')[0].split(/[~+](?=\s*[a-z.#[*:])(?![^([]*[\])])/i).at(-1).replace(/:not\([^)]*\)/g, '').replace(/:(only|first|last|nth)[\w-]*(\([^)]*\))?/g, '')
    .match(/(?:\[[^\]]*\]|\([^)]*\)|[^\s>+~[(])+/g) ?? [''];
  return parts.slice(-2).reverse();
};
export function roleByName(sel, rule) {
  const hand = BY_HAND[rule]?.[[sel].flat().at(-1)];
  if (hand) return hand;
  for (const text of names(sel)) {
    if (REJECT.test(text)) return 'reject';
    if (ACCEPT.test(text) && !/(setting|preferenc|custom|manage)/i.test(text)) return 'accept';
    if (OTHER.test(text)) return 'other';
    if (WEAK.test(text)) return 'accept';
  }
  return null;
}

// ---- a rule's selectors ----
const FINDS = ['exists', 'visible', 'waitFor', 'waitForVisible'];
const CLICKS = ['click', 'waitForThenClick'];
// The elements a page needs for these steps to hold: the first way of an `any`, the `then` side of an `if`.
function wanted(steps, out = { find: [], click: [], cookies: [] }) {
  for (const s of steps ?? []) {
    if (s.negated || s.check === 'none') continue;
    for (const k of FINDS) if (s[k]) out.find.push(s[k]);
    for (const k of CLICKS) if (s[k]) out.click.push(s[k]);
    if (s.cookieContains) out.cookies.push(s.cookieContains);
    if (s.if) { wanted([s.if], out); wanted(s.then, out); }
    if (s.any) wanted([s.any.find((x) => !x.eval) ?? s.any[0]], out);
  }
  return out;
}
const everyClick = (steps, out = []) => {
  for (const s of steps ?? []) {
    for (const k of CLICKS) if (s[k]) out.push(s[k]);
    for (const k of ['then', 'else', 'any']) if (s[k]) everyClick(s[k], out);
  }
  return out;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Rules that answer through a function of the page: the site's side of it, calling siteApi('accept' | 'reject').
// `also`: a function a rule needs only to see the banner.
const S = (role) => `siteApi('${role}', 'page function')`;
export const APIS = {
  'consentmanager-ncmp': `window.__npcmp = (c) => { siteApi(c === 'save' ? 'accept' : 'reject', 'page function'); };`,
  'cookiealert': 'document.body.setAttribute("style", "overflow:hidden");',
  'Cookie Information Banner': `window.CookieInformation = { submitAllCategories() { ${S('accept')}; }, declineAllCategories() { ${S('reject')}; } };`,
  'cookiereports': `window._cookiereports = { saveConsent(c) { this.c = c; }, processConsent() { siteApi(Object.values(this.c).every(Boolean) ? 'accept' : 'reject', 'page function'); }, hideBanner() {} };`,
  'EZoic': `window.ezCMP = { handleAcceptAllClick() { ${S('accept')}; return true; } };`,
  'microsoft.com': '',
  'Tealium': `window.utag = { gdpr: { getConsentState: () => 0, setConsentValue(v) { siteApi(v ? 'accept' : 'reject', 'page function'); } } };`,
  'thefreedictionary.com': `window.cmpUi = { allowAll() { ${S('accept')}; }, rejectAll() { ${S('reject')}; } };`,
  'usercentrics-api': `{ let all = false; window.UC_UI = { acceptAllConsents() { all = true; ${S('accept')}; return Promise.resolve(); }, denyAllConsents() { ${S('reject')}; }, closeCMP: () => Promise.resolve(), areAllConsentsAccepted: () => all }; }`,
  'autokostencheck.de': '',
  'aylo-cookie-banner': 'window.wl_cookie_consent_manager = {};',
  'bigcommerce-consent-manager': 'window.consentManager = { version: 1 };',
  'cookie-law-info': 'window.CLI = {};',
  'fides': 'window.Fides = { initialized: true };',
  'osano': 'window.Osano = { cm: { dialogOpen: true } };',
};

export function bannerFor(rule, i) {
  if (HAND[rule.name]) return { spec: { name: rule.name, html: HAND[rule.name], remove: i % 2 === 1, closeAfter: 0 }, guessed: [] };
  const detect = wanted([...rule.detectCmp, ...rule.detectPopup]);
  const yes = wanted(FIXES[rule.name]?.optIn ?? rule.optIn);
  const no = everyClick(rule.optOut);
  const targets = [];
  const guessed = [];
  const add = (sel, role) => { if (!targets.some((t) => same(t.sel, sel))) targets.push({ sel, role }); };
  for (const sel of BUTTONS[rule.name] ?? []) add(sel, 'accept');
  yes.click.forEach((sel, k) => {
    const named = roleByName(sel, rule.name);
    const lastOne = k === yes.click.length - 1;
    // A name that says nothing: the rule's last accept click is taken for the accept button, and the test says so.
    if (!named || (named === 'other' && lastOne)) guessed.push(sel);
    add(sel, named && !(named === 'other' && lastOne) ? named : lastOne ? 'accept' : 'other');
  });
  // The refuse side's own buttons. One that both sides press (a notice's only button) is already in as accept.
  for (const sel of no) add(sel, roleByName(sel, rule.name) === 'reject' ? 'reject' : 'other');
  return { spec: { name: rule.name, detect: detect.find, cookies: detect.cookies, targets, needed: rule.name === 'autokostencheck.de' ? [] : yes.find, remove: i % 2 === 1 && yes.click.length === 1, closeAfter: 0, hideOnly: HIDE_ONLY.includes(rule.name) }, guessed };
}

// ---- an address the rule runs on ----
// A string for the simple patterns the rules use: groups, classes, ? * +, alternatives.
function sample(re, { star, opt, alt }) {
  let i = 0;
  const cls = () => { // after '['
    let body = ''; while (re[i] !== ']') { if (re[i] === '\\') body += re[i++]; body += re[i++]; } i++;
    if (body.startsWith('^')) return 'w';
    return /a-z|\\w/.test(body) ? 'w' : body.replace(/\\/g, '')[0];
  };
  const seq = () => {
    const alts = ['']; 
    while (i < re.length && re[i] !== ')') {
      if (re[i] === '|') { i++; alts.push(''); continue; }
      let atom;
      const c = re[i++];
      if (c === '(') { if (re.startsWith('?:', i)) i += 2; atom = seq(); i++; } else if (c === '[') atom = cls();
      else if (c === '\\') { const e = re[i++]; atom = e === 'w' ? 'w' : e === 'd' ? '1' : e; } else if (c === '^' || c === '$') atom = '';
      else atom = c;
      const q = /[?*+]/.test(re[i] ?? '') ? re[i++] : re[i] === '{' ? (() => { const m = re.slice(i).match(/^\{(\d+)[^}]*\}/); i += m[0].length; return Number(m[1]); })() : '';
      const n = typeof q === 'number' ? q : q === '?' ? (c === 's' ? 1 : opt) : q === '*' ? star : 1;
      alts[alts.length - 1] += atom.repeat(n);
    }
    return alts[Math.min(alt, alts.length - 1)];
  };
  return seq();
}
export function urlFor(rule, avoid = () => false) {
  const source = rule.runContext?.urlPattern;
  if (!source) return null;
  let fallback = null;
  for (const opt of [0, 1]) for (const star of [0, 1]) for (const alt of [0, 1, 2]) for (const tail of ['', '/', 'com/', '.com/']) {
    let u; try { u = new URL(sample(source, { star, opt, alt }) + tail); } catch { continue; }
    if (u.protocol !== 'https:' || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(u.hostname) || !new RegExp(source).test(u.href)) continue;
    if (!avoid(u)) return u.href;
    fallback ??= u.href;
  }
  return fallback;
}

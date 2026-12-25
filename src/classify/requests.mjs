// Judges one network request made after a refusal. The rule of the house: "must-not" only for a request that sends
// tracking data and shows no sign that the tool was told "no". Loading a script is not sending data.
import { hostIn, isTracker, site, whoIs } from './lists.mjs';
import { looksLikeId } from './cookies.mjs';

// ---- consent signals inside requests ----
// Google: gcs=G1<ads><analytics>, 1 = granted, 0 = denied. gcd: one letter per signal, ads first, then analytics.
const GRANTED = 'nrtv'; const DENIED = 'mpqu';
export function googleConsent(params) {
  const out = { ad: null, analytics: null, source: null };
  const gcs = /^G1([01-])([01-])$/.exec(params.get('gcs') ?? '');
  const say = (c) => (c === '1' ? true : c === '0' ? false : null);
  if (gcs) { out.ad = say(gcs[1]); out.analytics = say(gcs[2]); out.source = `gcs=${gcs[0]}`; }
  const gcd = /^1[0-9]([a-z])[0-9]([a-z])[0-9]([a-z])[0-9]([a-z])[0-9]/.exec(params.get('gcd') ?? '');
  if (gcd) {
    const letter = (l) => (GRANTED.includes(l) ? true : DENIED.includes(l) ? false : null);
    out.ad ??= letter(gcd[1]); out.analytics ??= letter(gcd[2]);
    out.source = [out.source, `gcd=${params.get('gcd')}`].filter(Boolean).join(', ');
  }
  return out;
}

/** Purposes with consent in an IAB TCF v2 string (core segment), or null when it cannot be read. */
export function tcfPurposes(tc) {
  try {
    const core = String(tc).split('.')[0];
    if (!/^C[A-Za-z0-9_-]{20,}$/.test(core)) return null;
    const bits = [...core].map((ch) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(ch).toString(2).padStart(6, '0')).join('');
    return Array.from({ length: 24 }, (_, i) => (bits[152 + i] === '1' ? i + 1 : 0)).filter(Boolean);
  } catch { return null; }
}

// ---- tracking endpoints ----
const all = (url) => {
  const p = new URLSearchParams(url.search);
  return p;
};
const verdict = (cls, reason, extra = {}) => ({ class: cls, reason, ...extra });
const googleAds = (p) => {
  const c = googleConsent(p);
  if (c.ad === false) return verdict('ping', `Google consent mode message saying "ads denied" (${c.source})`, { signal: 'denied' });
  if (c.ad === true) return verdict('must-not', `sent with ads consent marked as granted (${c.source})`, { signal: 'granted' });
  if (p.get('npa') === '1') return verdict('unclear', 'marked as non-personalised (npa=1)', { weigh: true });
  return verdict('must-not', 'sent without any consent signal', { signal: 'missing' });
};
const ga4 = (p, _u, ctx) => {
  const c = googleConsent(p);
  if (c.analytics === false && c.ad !== true) return verdict('ping', `Google consent mode message saying "analytics denied" (${c.source})`, { signal: 'denied' });
  if (c.analytics === false) return verdict('must-not', `sent with ads consent marked as granted (${c.source})`, { signal: 'granted' });
  if (c.analytics === true) return verdict('must-not', `sent with analytics consent marked as granted (${c.source})`, { signal: 'granted' });
  // Some sites run Analytics without cookies on purpose: the visitor number is then new on every page.
  const cid = p.get('cid');
  if (!ctx.hasId(/^_ga|^FPID$|^__utma$/) && !(cid && ctx.ids?.some((id) => cid.includes(id)))) return verdict('unclear', 'measurement request without a consent signal, but the visitor number in it is not kept in the browser', { weigh: true, signal: 'missing' });
  return verdict('must-not', 'full measurement request without any consent signal', { signal: 'missing' });
};
const always = (what) => () => verdict('must-not', what);
const withId = (what, test) => (p, u, ctx) => (ctx.hasId(test)
  ? verdict('must-not', `${what}, together with its identifier`)
  : verdict('unclear', `${what}, but without an identifier we can see`, { weigh: true }));
const tcfAware = (sure) => (p) => {
  const tc = p.get('gdpr_consent') || p.get('gdprConsent') || p.get('consent_string');
  const purposes = tc ? tcfPurposes(tc) : null;
  if (purposes && !purposes.includes(1)) return verdict('unclear', 'carries a consent record that says "refused"', { signal: 'denied' });
  if (p.get('ltd') === '1' || p.get('npa') === '1' || p.get('rdp') === '1') return verdict('unclear', 'marked as limited or non-personalised', { signal: 'denied' });
  if (purposes?.includes(1)) return verdict('must-not', 'carries a consent record that says "accepted"', { signal: 'granted' });
  return sure ? verdict('must-not', sure) : verdict('unclear', 'advertising request without a consent signal', { weigh: true });
};
const G_ADS = /^(www\.google\.[a-z.]+|googleads\.g\.doubleclick\.net|www\.googleadservices\.com|pagead2\.googlesyndication\.com|td\.doubleclick\.net|ad\.doubleclick\.net|\d+\.fls\.doubleclick\.net|stats\.g\.doubleclick\.net)$/;

// id, vendor, product, category, host (regex) and path (regex); judge(params, url, ctx)
const SIGNATURES = [
  { id: 'ga4', vendor: 'Google Analytics', product: 'Google Analytics 4', category: 'analytics', host: /(^|\.)(google-analytics\.com|analytics\.google\.com)$/, path: /\/g\/(s\/)?collect$/, judge: ga4, ref: (p) => p.get('tid') },
  { id: 'ga4-server', vendor: 'Google Analytics', product: 'Google Analytics 4 through the site\'s own server', category: 'analytics', any: (u, p) => /^G-[A-Z0-9]{4,}$/.test(p.get('tid') ?? '') && p.get('v') === '2' && p.has('cid'), judge: ga4, ref: (p) => p.get('tid'), serverSide: true },
  { id: 'ga-old', vendor: 'Google Analytics', product: 'Google Analytics (old)', category: 'analytics', host: /(^|\.)google-analytics\.com$/, path: /\/(j\/|r\/)?collect$|__utm\.gif$/, judge: ga4, ref: (p) => p.get('tid') || p.get('utmac') },
  { id: 'google-ads', vendor: 'Google Ads', product: 'Google Ads', category: 'ad', host: G_ADS, path: /^\/(pagead\/(viewthroughconversion|conversion|landing|1p-|gen_204\/conv)|ccm\/|ads\/ga-audiences|td\/|activity|g\/collect|r\/collect|j\/collect|rmkt\/)/, judge: googleAds, ref: (p, u) => /\/(?:AW-)?(\d{8,})/.exec(u.pathname)?.[1] || p.get('tid') || p.get('src') },
  { id: 'google-display', vendor: 'Google Ads', product: 'Google display ads', category: 'ad', host: /(^|\.)(doubleclick\.net|googlesyndication\.com)$/, path: /\/(gampad\/ads|pagead\/ads)/, judge: tcfAware(null) },
  { id: 'meta', vendor: 'Meta', product: 'Meta Pixel (Facebook)', category: 'ad', host: /^(www\.)?facebook\.com$/, path: /^\/(tr|privacy_sandbox\/pixel)\/?/, ref: (p) => p.get('id'),
    judge: (p) => (/LDU/.test(p.get('dpo') ?? '') ? verdict('unclear', 'marked "limited data use" (LDU)') : verdict('must-not', `visitor event "${p.get('ev') || 'PageView'}" sent to Meta`)) },
  { id: 'tiktok', vendor: 'TikTok', product: 'TikTok Pixel', category: 'ad', host: /^analytics(-[a-z0-9]+)?\.tiktok\.com$/, path: /^\/api\/v\d\/pixel(\/|$)/, judge: always('visitor event sent to TikTok'), ref: (p) => p.get('sdkid') },
  { id: 'uet', vendor: 'Microsoft Ads', product: 'Microsoft Ads (UET)', category: 'ad', host: /^bat\.bing\.(com|net)$/, path: /^\/(action|actionp)\//, ref: (p) => p.get('ti'),
    judge: (p) => (p.get('asc') === 'D' ? verdict('ping', 'Microsoft consent mode message saying "denied" (asc=D)', { signal: 'denied' }) : verdict('must-not', p.get('asc') === 'G' ? 'sent with consent marked as granted (asc=G)' : 'sent without a consent signal', { signal: p.get('asc') === 'G' ? 'granted' : 'missing' })) },
  { id: 'clarity', vendor: 'Microsoft Clarity', product: 'Microsoft Clarity', category: 'analytics', host: /^[a-z0-9-]+\.clarity\.ms$/, path: /^\/(collect|c\.gif)/, judge: withId('session recording data', /^_cl(ck|sk)$/) },
  { id: 'hotjar', vendor: 'Hotjar', product: 'Hotjar', category: 'analytics', host: /^(?!static|script|vars)[a-z0-9-]+\.hotjar\.(com|io)$/, judge: withId('session data', /^_hj/) },
  { id: 'linkedin', vendor: 'LinkedIn Ads', product: 'LinkedIn Insight Tag', category: 'ad', host: /^px\d*\.ads\.linkedin\.com$/, judge: always('visit reported to LinkedIn'), ref: (p) => p.get('pid') },
  { id: 'pinterest', vendor: 'Pinterest', product: 'Pinterest Tag', category: 'ad', host: /^ct\.pinterest\.com$/, path: /^\/(v3|user)/, judge: always('visit reported to Pinterest'), ref: (p) => p.get('tid') },
  { id: 'snap', vendor: 'Snapchat', product: 'Snap Pixel', category: 'ad', host: /^tr(-[a-z0-9]+)?\.snapchat\.com$/, judge: always('visit reported to Snapchat') },
  { id: 'x-ads', vendor: 'X Ads', product: 'X Pixel', category: 'ad', host: /^(analytics\.twitter\.com|t\.co|analytics\.x\.com)$/, path: /\/i\/adsct/, judge: always('visit reported to X') },
  { id: 'reddit', vendor: 'Reddit', product: 'Reddit Pixel', category: 'ad', host: /^alb\.reddit\.com$/, judge: always('visit reported to Reddit') },
  { id: 'criteo', vendor: 'Criteo', product: 'Criteo', category: 'ad', host: /(^|\.)criteo\.com$/, path: /\/(event|sync|sid|dis|syncframe)/, judge: tcfAware('retargeting event sent to Criteo') },
  { id: 'taboola', vendor: 'Taboola', product: 'Taboola Pixel', category: 'ad', host: /^(trc|trc-events|psb|pips)\.taboola\.com$/, judge: tcfAware('visit reported to Taboola') },
  { id: 'outbrain', vendor: 'Outbrain', product: 'Outbrain Pixel', category: 'ad', host: /^tr\.outbrain\.com$/, judge: tcfAware('visit reported to Outbrain') },
  { id: 'yandex', vendor: 'Yandex Metrica', product: 'Yandex Metrica', category: 'analytics', host: /^mc\.yandex\.(ru|com|by|kz)$/, path: /^\/(watch|webvisor|clmap)/, judge: always('visit reported to Yandex') },
  { id: 'sklik', vendor: 'Seznam Sklik', product: 'Seznam Sklik', category: 'ad', host: /^(c|h)\.(seznam|imedia)\.cz$|^c\.imedia\.cz$/, path: /^\/(retargeting|conv|checkConversion|hit)/i, ref: (p) => p.get('id') || p.get('rtgId'),
    judge: (p) => (p.get('consent') === '0' ? verdict('ping', 'marked "no consent" (consent=0)', { signal: 'denied' }) : p.get('consent') === '1' ? verdict('must-not', 'sent with consent marked as given (consent=1)', { signal: 'granted' }) : verdict('unclear', 'sent without a consent mark', { weigh: true })) },
  { id: 'adform', vendor: 'Adform', product: 'Adform', category: 'ad', host: /^(track|a\d|s\d)\.adform\.net$/, path: /trackpoint|serving\/trackpoint|cookie/i, judge: tcfAware('visit reported to Adform') },
  { id: 'xandr', vendor: 'Xandr', product: 'Xandr (AppNexus)', category: 'ad', host: /(^|\.)adnxs\.com$/, path: /^\/(px|seg|setuid|getuid|bounce)/, judge: tcfAware('advertising profile sync') },
  { id: 'tradedesk', vendor: 'The Trade Desk', product: 'The Trade Desk', category: 'ad', host: /^(insight|match|js)\.adsrvr\.org$/, path: /^\/track/, judge: tcfAware('visit reported to The Trade Desk') },
  { id: 'quora', vendor: 'Quora', product: 'Quora Pixel', category: 'ad', host: /^q\.quora\.com$/, judge: always('visit reported to Quora') },
  { id: 'adobe', vendor: 'Adobe', product: 'Adobe Analytics', category: 'analytics', any: (u) => /^\/b\/ss\/[^/]+\//.test(u.pathname), judge: (p) => (['mid', 'aid', 'fid', 'vid'].some((k) => looksLikeId(p.get(k) ?? '')) ? verdict('must-not', 'visit sent to Adobe Analytics with a visitor identifier') : verdict('unclear', 'visit sent to Adobe Analytics without a visitor identifier', { weigh: true })) },
  { id: 'demdex', vendor: 'Adobe', product: 'Adobe Audience Manager', category: 'ad', host: /(^|\.)demdex\.net$/, path: /^\/(id|event|ibs)/, judge: tcfAware('visitor identifier requested from Adobe Audience Manager') },
  { id: 'hubspot', vendor: 'HubSpot', product: 'HubSpot tracking', category: 'marketing', host: /^track(-[a-z0-9]+)?\.hubspot\.com$/, path: /__pt[cq]\.gif/, judge: withId('visit reported to HubSpot', /^hubspotutk$|^__hstc$/) },
  { id: 'klaviyo', vendor: 'Klaviyo', product: 'Klaviyo', category: 'marketing', host: /^(a|a-?[a-z0-9]*)\.klaviyo\.com$/, path: /\/(track|onsite\/track-analytics|client\/events)/, judge: withId('visit reported to Klaviyo', /^__kla_id$/) },
  { id: 'segment', vendor: 'Segment', product: 'Segment', category: 'analytics', host: /^api\.segment\.(io|com)$/, path: /^\/v1\/(p|t|i|page|track|identify|batch)/, judge: always('visitor event sent to Segment') },
  { id: 'mixpanel', vendor: 'Mixpanel', product: 'Mixpanel', category: 'analytics', host: /^api(-[a-z]+)?\.mixpanel\.com$/, path: /^\/(track|engage)/, judge: always('visitor event sent to Mixpanel') },
  { id: 'amplitude', vendor: 'Amplitude', product: 'Amplitude', category: 'analytics', host: /^api\d?(\.[a-z]+)?\.amplitude\.com$/, judge: always('visitor event sent to Amplitude') },
  { id: 'fullstory', vendor: 'FullStory', product: 'FullStory', category: 'analytics', host: /^rs\.(eu1\.)?fullstory\.com$/, path: /^\/rec/, judge: always('session recording sent to FullStory') },
  { id: 'smartlook', vendor: 'Smartlook', product: 'Smartlook', category: 'analytics', host: /^(web-writer|events-writer|manager|assets-proxy)[a-z0-9.-]*\.smartlook\.cloud$/, path: /\/(rec|v\d|event)/, judge: always('session recording sent to Smartlook') },
  { id: 'mouseflow', vendor: 'Mouseflow', product: 'Mouseflow', category: 'analytics', host: /^[a-z]\d?\.mouseflow\.com$/, judge: withId('session recording data', /^mf_/) },
  { id: 'vwo', vendor: 'VWO', product: 'VWO', category: 'analytics', host: /^dev\.visualwebsiteoptimizer\.com$/, path: /^\/(v|ee|events|l)\.gif|^\/(ee|events)\//, judge: () => verdict('unclear', 'experiment data: testing page variants is allowed without consent in some countries', { weigh: true }) },
  { id: 'comscore', vendor: 'comScore', product: 'comScore', category: 'analytics', host: /^sb\.scorecardresearch\.com$/, path: /^\/(b|p)\d?$/, judge: (p) => (p.get('cs_ucfr') === '1' ? verdict('must-not', 'sent with consent marked as given (cs_ucfr=1)', { signal: 'granted' }) : p.get('cs_ucfr') === '0' ? verdict('ping', 'marked "no consent" (cs_ucfr=0)', { signal: 'denied' }) : verdict('unclear', 'sent without a consent mark', { weigh: true })) },
  { id: 'matomo', vendor: 'Matomo', product: 'Matomo', category: 'analytics', any: (u, p) => /\/(matomo|piwik|ppms)\.php$/.test(u.pathname) && p.has('idsite'), judge: (p, u, ctx) => (ctx.hasId(/^_pk_id/) ? verdict('unclear', 'Matomo with its visitor cookie: some regulators allow it when set up for plain counting', { weigh: true }) : verdict('unclear', 'Matomo keeps counting the visit, without a visitor cookie; whether that needs consent depends on its settings and the country', { weigh: true })) },
];

const pattern = (re, s) => !re || re.test(s);
export function signatureOf(url) {
  let u; try { u = url instanceof URL ? url : new URL(url); } catch { return null; }
  const p = all(u);
  return SIGNATURES.find((s) => (s.any ? s.any(u, p) : pattern(s.host, u.hostname) && pattern(s.path, u.pathname))) ?? null;
}

// Addresses that name their purpose.
const TRACK_PATH = /\/(g\/collect|collect(or)?|track(er|ing)?|pixel|px|beacon|page_?view|impression|__utm|tr)(\.gif|\.png|\.php|\/)?$/i;
const TRACK_HOST = /(^|[.-])(analytics?|ads?|adserver|adservice|track(er|ing)?|pixels?|metrics?|stats?|telemetry|beacon|retarget\w*|remarketing|marketing|counter)\d*([.-]|$)/i;
// Plain parameters of ordinary services: versions, keys, languages, sizes.
const ORDINARY = /^(v|ver|version|rev|build|hash|h|w|cb|_|t|ts|key|api_?key|app_?id|token|access_token|sig|signature|lang|locale|callback|format|q|query|url|src|id|family|size)$/i;
/** A message to an unlisted company that carries something other than an ordinary question for content. */
function opaqueCall(r, u, params, carries) {
  if (carries) return 'an identifier kept in this browser';
  if (['ping', 'beacon'].includes(r.type)) return 'a background message';
  if (r.type === 'image') return !/\.(png|jpe?g|webp|svg|avif|ico)$/i.test(u.pathname) && [...params].some(([k, v]) => !ORDINARY.test(k) && looksLikeId(v)) ? 'an identifier-like value' : null;
  if (r.type === 'websocket') return null;
  if (r.method === 'POST' && (r.post ?? '').length > 0 && !/graphql|search|query/i.test(u.pathname)) return 'a message with contents we cannot read';
  const long = [...params].find(([k, v]) => !ORDINARY.test(k) && looksLikeId(v) && v.length >= 12);
  return long ? `an identifier-like value ("${long[0]}")` : null;
}
const SENDS = new Set(['ping', 'xhr', 'fetch', 'beacon', 'eventsource', 'websocket', 'image']);
/**
 * r: { url, type, method, post }, ctx: { pageSite, hasId(regex): identifier cookie/storage present, ids: known stored identifiers }
 * -> { class: 'must-not'|'ping'|'unclear'|'loaded'|'allowed'|'own'|'unknown', vendor, product, category, reason, key, signature?, ref? }
 */
export function judgeRequest(r, ctx) {
  let u; try { u = new URL(r.url); } catch { return { class: 'own', reason: 'not a web address' }; }
  if (!/^(https?|wss?):$/.test(u.protocol)) return { class: 'own', reason: 'local' };
  const firstParty = site(u.hostname) === ctx.pageSite;
  // GA4 and others put parts of the message in the body, one event per line, with the same names.
  const params = all(u);
  for (const [k, v] of new URLSearchParams(String(r.post ?? '').split('\n')[0].slice(0, 4000))) if (!params.has(k) && k.length < 30) params.set(k, v);
  const sig = SIGNATURES.find((s) => (s.any ? s.any(u, params) : pattern(s.host, u.hostname) && pattern(s.path, u.pathname)));
  if (sig && r.type !== 'script') {
    const j = sig.judge(params, u, ctx);
    const ref = sig.ref?.(params, u) ?? null;
    return { ...j, vendor: sig.vendor, product: sig.product, category: sig.category, key: sig.id, signature: sig.id, ref, serverSide: sig.serverSide || undefined };
  }
  const carries = ctx.ids?.find((id) => r.url.includes(id) || String(r.post ?? '').includes(id));
  if (firstParty) {
    // The shop's own address can pass visits on to others. A tracking-style address with a kept identifier is suspicious, no more.
    if (carries && SENDS.has(r.type) && TRACK_PATH.test(u.pathname)) return { class: 'unclear', weigh: true, vendor: `${u.hostname} (the site's own address)`, product: `${u.hostname}${u.pathname}`, category: 'analytics', key: `own:${u.hostname}`, reason: 'an identifier kept in this browser is sent to an address that looks like visitor measurement' };
    return { class: 'own', reason: 'the site\'s own server' };
  }
  const who = whoIs(u.hostname);
  const base = { vendor: who.vendor, product: who.vendor, category: who.category, key: `host:${site(u.hostname)}`, sources: who.sources };
  if (who.category === 'consent') return { ...base, class: 'allowed', reason: 'the consent tool itself' };
  if (who.category === 'needed') return { ...base, class: 'allowed', reason: 'payment, login or security service' };
  if (who.category === 'monitoring') return { ...base, class: 'ping', reason: 'error and speed monitoring' };
  if (who.category === 'cookieless') return SENDS.has(r.type) ? { ...base, class: 'unclear', weigh: true, category: 'analytics', reason: 'a statistics service that works without cookies keeps counting the visit; whether that needs consent depends on its settings and the country' } : { ...base, class: 'loaded', reason: 'its script was loaded; no visitor data was sent by this request' };
  if (who.category === 'tag-manager') return { ...base, class: 'loaded', reason: 'tag manager: a container that decides which tags run' };
  if (sig) return { ...base, vendor: sig.vendor, product: sig.product, class: 'loaded', reason: 'its script was loaded; no visitor data was sent by this request' };
  if (who.category === 'unknown' && SENDS.has(r.type) && (TRACK_PATH.test(u.pathname) || TRACK_HOST.test(u.hostname))) {
    // Not on any list, but it looks and acts like a tracker. Counts only together with an identifier that outlives the visit.
    const own = ctx.cookieAt?.(u.hostname);
    const proof = carries ? `carries an identifier kept in this browser (${carries.slice(0, 6)}...)` : own ? `the address keeps its own identifier in this browser (cookie "${own.name}", ${own.days} days)` : null;
    if (proof) return { ...base, class: 'must-not', category: 'analytics', unlisted: true, reason: `measurement-style request to another company's address; ${proof}` };
    return { ...base, class: 'unclear', weigh: true, category: 'analytics', unlisted: true, reason: 'looks like a measurement request, but the service is on no list and no identifier was seen' };
  }
  const opaque = who.category === 'unknown' && SENDS.has(r.type) && opaqueCall(r, u, params, carries);
  if (opaque) return { ...base, class: 'unclear', weigh: true, unlisted: true, reason: `${opaque} is sent to another company that is on no list; we cannot tell what it is for` };
  if (!isTracker(who.category)) {
    return { ...base, class: 'unknown', reason: who.category === 'unknown' ? 'not on any tracker list' : `${who.category} service` };
  }
  if (!SENDS.has(r.type)) return { ...base, class: 'loaded', reason: 'its script or page was loaded; no visitor data was sent by this request' };
  if (/\.(png|jpe?g|webp|svg|gif|ico|css|woff2?)$/.test(u.pathname) && u.search.length < 12) return { ...base, class: 'loaded', reason: 'picture or font file' };
  const tc = tcfAware(null)(params);
  if (tc.signal === 'denied') return { ...base, ...tc };
  const carried = carries;
  if (carried && (who.category === 'ad' || who.category === 'analytics')) return { ...base, class: 'must-not', reason: `carries an identifier kept in this browser (${carried.slice(0, 6)}...)`, idShown: carried.slice(0, 6) };
  // Chat, share buttons and forms live on the same domains as tracking; ad and analytics hosts weigh more.
  return { ...base, class: 'unclear', weigh: who.category === 'ad' || who.category === 'analytics', reason: `request to a listed ${who.category === 'ad' ? 'advertising' : who.category} host, content not recognised` };
}
export { hostIn };

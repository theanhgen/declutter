// Who is behind a host, and what kind of service is it. Sources: our short list of consent tools and needed services,
// third-party-web (MIT), EasyPrivacy/EasyList domains (CC BY-SA 3.0+), Open Cookie Database (Apache-2.0).
import fs from 'node:fs';
import path from 'node:path';
import tpw from 'third-party-web';
import { getDomain } from 'tldts';

const dir = path.resolve(import.meta.dirname, '../../data/lists');
export const listInfo = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));

// On a developer's machine every name under .localhost stands for a site of its own.
export const site = (host) => /([^.]+\.localhost)$/.exec(host)?.[1] ?? getDomain(host, { allowPrivateDomains: true }) ?? host;
export const hostIn = (host, set) => {
  for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) if (set.has(h)) return h;
  return null;
};

const domains = (kind) => new Set(fs.readFileSync(path.join(dir, `easylist-${kind}.txt`), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')));
const easyprivacy = domains('analytics');
const easylist = domains('ad');

const words = (s) => new Set(s.trim().split(/\s+/));
// The consent tools themselves: loading them, and saving the visitor's answer, is what they are for.
const CONSENT = words(`cookielaw.org onetrust.com cookiepro.com cookiebot.com cookiebot.eu usercentrics.eu usercentrics.com
  privacy-center.org didomi.io cookieyes.com cky-cdn.com cookie-script.com iubenda.com termly.io trustarc.com truste.com
  consentmanager.net consentmanager.mgr.consensu.org cmp.quantcast.com cmp.inmobi.com privacy-mgmt.com sp-prod.net
  axept.io axeptio.eu osano.com cookiehub.net cookiehub.eu cookiefirst.com cookieinformation.com civiccomputing.com
  ketchcdn.com ketchjs.com transcend.io transcend-cdn.com securiti.ai consentmo.com pandectes.io evidon.com
  fundingchoicesmessages.google.com enzuzo.com avacy.eu clickiocdn.com gravito.net complianz.io cookiereports.com
  borlabs.io silktide.com cookie-consent.app.forthe.top illow.io secureprivacy.ai cookieconsent.io ccm19.de klaro.org
  sirdata.io consensu.org admiral.com getadmiral.com cookiefy.app avada.io isenselabs.com crownpeak.com uniconsent.com
  cookiehint.app lgcookieslaw.com cookieassistant.com mandatly.com adopt.com.br privacytools.com.br traffective.com`);
// Needed to run or protect a page, or to take a payment. Some set cookies of their own; that is not tracking for ads.
const NEEDED = words(`stripe.com stripe.network paypal.com paypalobjects.com braintreegateway.com adyen.com klarna.com
  klarnacdn.net mollie.com gopay.com gopay.cz comgate.cz packeta.com zasilkovna.cz recaptcha.net hcaptcha.com
  challenges.cloudflare.com turnstile.com datadome.co captcha-delivery.com perimeterx.net px-cdn.net akamaihd.net
  arkoselabs.com friendlycaptcha.com cookieless-monitoring.invalid auth0.com okta.com`);
// Monitoring of errors and speed: disputed, but not advertising. Reported, never accused.
const MONITORING = words(`sentry.io sentry-cdn.com ingest.sentry.io bugsnag.com rollbar.com nr-data.net newrelic.com
  js-agent.newrelic.com datadoghq.com datadoghq.eu datadoghq-browser-agent.com browser-intake-datadoghq.com
  browser-intake-datadoghq.eu go-mpulse.net akstat.io dynatrace.com raygun.io trackjs.com instana.io speedcurve.com
  honeybadger.io logrocket.io-errors`);
// Audience counting that works without cookies or identifiers by design.
const COOKIELESS = words(`plausible.io usefathom.com cdn.usefathom.com simpleanalytics.com simpleanalyticscdn.com
  umami.is goatcounter.com gc.zgo.at cloudflareinsights.com vercel-insights.com vercel-analytics.com pirsch.io withcabin.com
  splitbee.io ackee.electerious.com counter.dev`);
const TAG_MANAGER = words(`googletagmanager.com tagmanager.google.com tealiumiq.com tiqcdn.com adobedtm.com ensighten.com
  tagcommander.com commander1.com stape.io stape.net`);
// Czech and other services the public lists miss.
const EXTRA = {
  'c.seznam.cz': ['Seznam Sklik', 'ad'], 'h.seznam.cz': ['Seznam', 'ad'], 'im9.cz': ['Heureka', 'ad'], 'imedia.cz': ['Seznam Sklik', 'ad'],
  'clarity.ms': ['Microsoft Clarity', 'analytics'], 'smartlook.com': ['Smartlook', 'analytics'], 'smartlook.cloud': ['Smartlook', 'analytics'],
  'analytics.tiktok.com': ['TikTok', 'ad'], 'ads.linkedin.com': ['LinkedIn Ads', 'ad'], 'snap.licdn.com': ['LinkedIn Ads', 'ad'],
  'tr.snapchat.com': ['Snapchat', 'ad'], 'sc-static.net': ['Snapchat', 'ad'], 'ct.pinterest.com': ['Pinterest', 'ad'], 'exponea.com': ['Bloomreach', 'analytics'],
  'luigisbox.com': ['Luigi\'s Box', 'utility'], 'persoo.cz': ['Persoo', 'analytics'], 'foxentry.cz': ['Foxentry', 'utility'],
};

const CATEGORY = { 'consent-provider': 'consent', ad: 'ad', analytics: 'analytics', 'tag-manager': 'tag-manager', social: 'social',
  marketing: 'marketing', video: 'embed', content: 'content', 'customer-success': 'support', cdn: 'cdn', hosting: 'cdn', utility: 'utility', other: 'other' };

// One name per company, so a request and a cookie of the same tracker land in one finding.
const ALIAS = { 'Google/Doubleclick Ads': 'Google Ads', Facebook: 'Meta', 'Bing Ads': 'Microsoft Ads', AppNexus: 'Xandr', 'Twitter Online Conversion Tracking': 'X Ads', Twitter: 'X Ads',
  LinkedIn: 'LinkedIn Ads', 'Hubspot': 'HubSpot', 'Yandex': 'Yandex Metrica', 'TikTok Pixel': 'TikTok' };
const cache = new Map();
/** { vendor, category, sources } for a third-party host; category 'unknown' when no list knows it. */
export function whoIs(host) {
  if (cache.has(host)) return cache.get(host);
  const entity = tpw.getEntity(`https://${host}/`);
  const sources = [];
  let vendor = entity?.name; let category = CATEGORY[entity?.categories?.[0]] ?? 'unknown';
  if (entity) sources.push('third-party-web');
  const ep = hostIn(host, easyprivacy); const el = hostIn(host, easylist);
  if (ep) sources.push('EasyPrivacy');
  if (el) sources.push('EasyList');
  if (['unknown', 'other', 'content', 'utility'].includes(category)) {
    if (el) category = 'ad'; else if (ep) category = 'analytics';
  }
  const own = (set, cat) => { if (hostIn(host, set)) { category = cat; sources.push('own list'); return true; } return false; };
  for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) {
    if (EXTRA[h]) { [vendor, category] = EXTRA[h]; sources.push('own list'); break; }
  }
  own(CONSENT, 'consent') || own(NEEDED, 'needed') || own(MONITORING, 'monitoring') || own(COOKIELESS, 'cookieless') || own(TAG_MANAGER, 'tag-manager');
  vendor = ALIAS[vendor] ?? vendor;
  const out = { vendor: vendor ?? site(host), category, sources: [...new Set(sources)] };
  cache.set(host, out);
  return out;
}
export const isTracker = (category) => ['ad', 'analytics', 'social', 'marketing'].includes(category);

// ---- cookies ----
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  return rows;
}
const cookieRows = parseCsv(fs.readFileSync(path.join(dir, 'open-cookie-database.csv'), 'utf8')).slice(1)
  .map((r) => ({ platform: r[1], category: r[2], name: r[3], domain: r[4], text: r[5], wildcard: r[9] === '1' })).filter((r) => r.name);
const exact = new Map(cookieRows.filter((r) => !r.wildcard).map((r) => [r.name, r]));
const wild = cookieRows.filter((r) => r.wildcard && r.name.length > 2);
export function describeCookie(name) {
  return exact.get(name) ?? wild.find((r) => name.startsWith(r.name)) ?? null;
}

// Judges one cookie or stored value. "must-not" needs a name that only one tracking product uses, or an identifier set
// by a domain the lists call a tracker. Everything else is at most "unclear".
import { describeCookie, isTracker, site, whoIs } from './lists.mjs';

// name pattern, vendor, product, category. Names that belong to one product only.
const STRONG = [
  [/^_ga(_[A-Z0-9]+)?$/, 'Google Analytics', 'Google Analytics', 'analytics'], [/^_gid$/, 'Google Analytics', 'Google Analytics', 'analytics'],
  [/^_gat(_|$)/, 'Google Analytics', 'Google Analytics', 'analytics'], [/^FPID$|^FPLC$/, 'Google Analytics', 'Google Analytics (server-side)', 'analytics'],
  [/^_gcl_(au|aw|dc|gb|gs|ha)$|^FPGCLAW$|^FPAU$/, 'Google Ads', 'Google Ads', 'ad'], [/^_gac_/, 'Google Ads', 'Google Ads', 'ad'],
  [/^_fb[pc]$/, 'Meta', 'Meta Pixel', 'ad'], [/^_uet[sv]id(_exp)?$/, 'Microsoft Ads', 'Microsoft Ads (UET)', 'ad'],
  [/^_ttp$|^_tt_enable_cookie$|^ttcsid/, 'TikTok', 'TikTok Pixel', 'ad'], [/^_hj(SessionUser|Session|id|AbsoluteSession)/, 'Hotjar', 'Hotjar', 'analytics'],
  [/^_clck$|^_clsk$/, 'Microsoft Clarity', 'Microsoft Clarity', 'analytics'], [/^_pin_unauth$|^_pinterest_ct_ua$|^_derived_epik$/, 'Pinterest', 'Pinterest Tag', 'ad'],
  [/^_scid(_r)?$|^_sctr$/, 'Snapchat', 'Snap Pixel', 'ad'], [/^_rdt_uuid$/, 'Reddit', 'Reddit Pixel', 'ad'], [/^li_fat_id$|^li_giant$/, 'LinkedIn Ads', 'LinkedIn Insight Tag', 'ad'],
  [/^_ym_(uid|d|isad|visorc)/, 'Yandex Metrica', 'Yandex Metrica', 'analytics'], [/^__hstc$|^hubspotutk$|^__hss(c|rc)$/, 'HubSpot', 'HubSpot tracking', 'marketing'],
  [/^_mkto_trk$/, 'Marketo', 'Marketo Munchkin', 'marketing'], [/^__kla_id$/, 'Klaviyo', 'Klaviyo', 'marketing'], [/^(AMP_|amplitude_id)/, 'Amplitude', 'Amplitude', 'analytics'],
  [/^mp_.+_mixpanel$/, 'Mixpanel', 'Mixpanel', 'analytics'], [/^ajs_(anonymous|user)_id$/, 'Segment', 'Segment', 'analytics'], [/^_cs_(id|s|c)$/, 'Contentsquare', 'Contentsquare', 'analytics'],
  [/^_sz_(id|sid)|^sznaiid$/, 'Seznam Sklik', 'Seznam', 'ad'], [/^cto_(bundle|bidid|idcpy|tld_test)$/, 'Criteo', 'Criteo', 'ad'],
  [/^_twclid$|^_twpid$/, 'X Ads', 'X Pixel', 'ad'], [/^AMCV_/, 'Adobe', 'Adobe Experience Cloud', 'analytics'], [/^_hp2_id/, 'Heap', 'Heap', 'analytics'],
  [/^fs_(uid|lua)$/, 'FullStory', 'FullStory', 'analytics'], [/^mf_[0-9a-f-]{20,}/, 'Mouseflow', 'Mouseflow', 'analytics'], [/^_lc2_fpi$|^_li_dcdm_c$/, 'LiveIntent', 'LiveIntent', 'ad'],
  [/^SL_C_[0-9a-f]+_(VID|KEY|SID)/, 'Smartlook', 'Smartlook', 'analytics'], [/^__gads$|^__gpi$/, 'Google Ads', 'Google advertising', 'ad'], [/^_cb$|^_chartbeat2$/, 'Chartbeat', 'Chartbeat', 'analytics'],
  [/^__utm[abz]$/, 'Google Analytics', 'Google Analytics (old)', 'analytics'], [/^ph_phc_.+_posthog$/, 'PostHog', 'PostHog', 'analytics'], [/^_shg_user_id$|^_attn_$/, 'Attentive', 'Attentive', 'marketing'],
];
// Allowed under the French regulator's audience-measurement exemption when set up for it: cannot tell from outside.
const EXEMPTABLE = [[/^_pk_(id|ses)/, 'Matomo'], [/^(atuserid|atidvisitor|_pcid|_pctx|pa_privacy)$/, 'Piano Analytics'], [/^_vwo_uuid/, 'VWO'], [/^ABTasty$/, 'AB Tasty'], [/^kameleoonVisitorCode$/, 'Kameleoon'], [/^optimizelyEndUserId$/, 'Optimizely'], [/^(etuix|eulerian)/, 'Eulerian'], [/^_wt3?_eid|^wt3_/, 'Mapp Intelligence'],
  [/^_shopify_[sy]$|^_(s|y)$|^_shopify_essential_?$|^_shopify_analytics$|^_shopify_marketing$/, 'Shopify']];
export const CONSENT_COOKIE = /consent|optanon|cookielaw|cookie.?(law|control|notice|banner|policy|prefer|setting|accept|choice|script|hub|first|yes|info|bar|status|approv|agree|seen|dismiss|allow|manag)|cc_cookie|cmplz_|didomi|euconsent|usprivacy|^cky|^klaro$|tarteaucitron|^cmapi|notice_(gdpr|pref|behavior)|truste|^borlabs|axeptio|_iub_cs|iubenda|^osano|^CookieConsent|gdpr|dsgvo|rgpd|privacy|souhlas|^cookies?(_|-|$)|^sncmp|^__cmp|_tracking_consent|^eupubconsent|^gravito|termly|complianz|ketch|orejime|^cb-enabled|^addtl_consent|^uc_|^cc-|^FCCDCF|^FCNEC|^GPP/i;
const SECURITY = /^(__cf_bm|cf_clearance|__cfruid|_cfuvid|_abck|bm_(sz|sv|mi|s|so|ss|lso)|ak_bmsc|datadome|_px\w*|incap_ses|visid_incap|nlbi_|reese84|AWSALB|AWSALBCORS|AWSALBTG|ARRAffinity|TS[0-9a-f]{8}|__stripe_[ms]id|_GRECAPTCHA|csrf|xsrf|PHPSESSID|JSESSIONID|ASP\.NET|laravel_session|connect\.sid|NSC_|BIGip|test_cookie|opt.?out|receive-cookie-deprecation|hu8935j4i9fq3hpuj9q39)/i;

/** Could this value single out one browser? Long enough and mixed, not a flag, date or language. */
export function looksLikeId(value) {
  let v = String(value ?? '');
  try { v = decodeURIComponent(v); } catch { /* keep as is */ }
  if (/opt.?out|^(true|false|yes|no|deny|denied|granted|accepted|refused|undefined|null|none)$/i.test(v)) return false;
  if (/^[a-z]{2}([-_][a-z]{2})?$/i.test(v) || /^\d{4}-\d\d-\d\d/.test(v)) return false;
  // One token of 10+ letters and digits holding at least 6 different characters. A bare time stamp alone is not an identifier.
  return v.split(/[^A-Za-z0-9_-]+|\.(?=.)/).some((t) => t.length >= 9 && new Set(t).size >= 5 && /\d/.test(t) && !/^1[5-9]\d{8}(\d{3})?$/.test(t) && !/^\d{8}$/.test(t));
}

/**
 * c: { name, value, domain, expires (s, -1 = session) }, pageSite: registrable domain of the audited site
 * -> { class: 'must-not'|'unclear'|'allowed'|'unknown', vendor, product, category, reason }
 */
export function judgeCookie(c, pageSite, now = Date.now()) {
  const host = c.domain.replace(/^\./, '');
  const firstParty = site(host) === pageSite;
  const who = firstParty ? { vendor: 'the site itself', category: 'own' } : whoIs(host);
  const days = c.expires > 0 ? Math.round((c.expires * 1000 - now) / 864e5) : 0;
  const life = c.expires > 0 ? `kept for ${days} days` : 'kept until the browser closes';
  if (SECURITY.test(c.name)) return { class: 'allowed', vendor: who.vendor, category: 'needed', reason: 'security, session or opt-out cookie' };
  if (CONSENT_COOKIE.test(c.name) || who.category === 'consent') return { class: 'allowed', vendor: who.vendor, category: 'consent', reason: 'remembers the visitor\'s answer' };
  const exempt = EXEMPTABLE.find(([re]) => re.test(c.name));
  if (exempt && firstParty) return { class: 'unclear', weigh: exempt[1] !== 'Shopify', vendor: exempt[1], product: exempt[1], category: 'analytics', reason: `${exempt[1]} can be set up in a way some regulators allow without consent; not visible from outside` };
  const strong = STRONG.find(([re]) => re.test(c.name));
  if (strong) {
    const [, vendor, product, category] = strong;
    if (looksLikeId(c.value) || /^_gat|^_tt_enable|^_sctr|^_ym_|^__hssrc/.test(c.name)) return { class: looksLikeId(c.value) ? 'must-not' : 'unclear', vendor, product, category, reason: `${product} identifier, ${life}` };
    return { class: 'unclear', vendor, product, category, reason: `${product} cookie without a visible identifier` };
  }
  if (!firstParty && isTracker(who.category)) {
    if (looksLikeId(c.value) && days >= 1) {
      // Social and marketing domains also serve share buttons, embeds and forms.
      const sure = who.category === 'ad' || who.category === 'analytics';
      return { class: sure ? 'must-not' : 'unclear', weigh: true, vendor: who.vendor, product: who.vendor, category: who.category, reason: `identifier set by ${host}, ${life}` };
    }
    return { class: 'unclear', vendor: who.vendor, product: who.vendor, category: who.category, reason: `cookie from ${host} without a lasting identifier` };
  }
  if (!firstParty && who.category === 'embed') return { class: 'unclear', vendor: who.vendor, product: who.vendor, category: 'embed', reason: `set by an embedded player from ${host}` };
  const known = describeCookie(c.name);
  if (known && /Analytics|Marketing/.test(known.category) && looksLikeId(c.value) && (!known.domain || !firstParty)) {
    return { class: 'unclear', vendor: known.platform, product: known.platform, category: known.category.toLowerCase(), reason: `a cookie of this name is listed as ${known.category.toLowerCase()} (${known.platform}); the name alone is not proof` };
  }
  return { class: 'unknown', vendor: who.vendor, category: who.category, reason: firstParty ? 'the site\'s own cookie' : `cookie from ${host}` };
}

/** Local/session storage keys that belong to one tracking product. Supporting evidence only. */
export function judgeStorage(key, value) {
  if (CONSENT_COOKIE.test(key)) return { class: 'allowed', category: 'consent', reason: 'remembers the visitor\'s answer' };
  const strong = STRONG.find(([re]) => re.test(key));
  if (strong && looksLikeId(value)) return { class: 'must-not', vendor: strong[1], product: strong[2], category: strong[3], reason: `${strong[2]} identifier in the browser's storage` };
  return { class: 'unknown' };
}

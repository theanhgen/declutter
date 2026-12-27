// Was a refusal stored? Compares what a site kept and sent after our refusal with what it kept after an accept and
// after no answer at all. Pure; tested in repair/judge.test.mjs. The answer is "refused" only on evidence; anything
// unclear is "unclear" and goes to a person, never to "proven". `sends`: the refusal is stored, and tracking started all
// the same: the site's own doing, told to the person as such.
// Words ("rejected", "analytics: false") say it by themselves. Bare numbers, positions, unnamed groups and values that
// exist only after a yes count by contrast alone: the same in two refusals, the same in two accepts, and different
// between them. With one visit of each the answer is then "unclear" with `repeat: true`.

const NO = /reject|refus|deny|denied|declin|disagree|disallow|opt[-_ ]?out|withdraw|revok|not[-_ ]?(accept|allow|granted|given)|dont|necessary|essential|required[-_ ]?only|only[-_ ]?(required|technical|functional)|nezbytn|odmit|nesouhlas|nutne|notwendig|ablehn|refuse|minimal|^(functional|functioneel|basic|basis|mandatory|strict)([-_ ]?(only|cookies))?$|^(none|no|n|0|false|off|deny|technical|negative|null|disabled|nein|non|ne)$/i;
const YES = /accept|allow|grant|agree|approv|consented|opt[-_ ]?in|souhlas|prijm|akzept|^(all|yes|y|1|true|on|full|any|enabled|everything|vse|ja|oui|ano)$|(^|[-_ ])all($|[-_ ])/i;
const OPTIONAL = /enable_?gt|gt(ag|m|a)_?(enabled|consent|allowed)|analyt|statist|marketing|advert|(^|[^a-z])ads?([^a-z]|$)|target|social|personali|tracking|perform|C000[2-9]|measure|retarget|remarket|profil|(^|[^a-z])(stats?|mktg?|mkg|gads|pixels?)([^a-z]|$)|statystyk|anal[ií]t|publicid|publicit|pubblicit|reklam|werbung|werbe|marknads|annons|sledov|affiliat/i;
// Works without a yes. "functionality_storage: granted" is Google's name for it.
const NEEDED = /necess|essential|required|technical|strict|nezbyt|nutne|C0001|security|mandatory|basic|function|funkc/i;
const CONSENTISH = /consent|cookie|gdpr|dsgvo|rgpd|privacy|souhlas|(^|[^a-z])(cc|cmp|ccm|tcf|choice|choices)([^a-z]|$)|optanon|didomi|usercentric|permission|agree|reject|accept|refus/i;
const INVERTED = /reject|refus|denied|deny|declin|optout|opt[-_]?out|disabled|withdraw|revoked|block|exclud|(^|[^a-z])(dnt|do_?not|no)([^a-z]|$)|notrack|object(ed|ion)/i;
// A popup about marketing that was seen, not marketing that was allowed.
const POPUP = /clos|seen|shown|dismiss|popup|banner|modal/i;
const TRACKER = /^(_ga|_gid|_gat|_gcl|_fbp|_fbc|_hj|_clck|_clsk|_uet|_pk_|_ttp|_pin|_tt_|__utm|IDE$|MUID$|ajs_|mp_|amplitude|_sp_id|_scid|sid_ads|track|visitor_track)|analytics_id|ad_id|adid|marketing_id/i;
const TRACKER_HOST = /(^|\.)(google-analytics\.com|doubleclick\.net|facebook\.(com|net)|hotjar\.com|clarity\.ms|criteo\.(com|net)|bat\.bing\.com|analytics\.tiktok\.com|ads?\.[a-z0-9-]+\.[a-z]+|tracker?\.[a-z0-9-]+\.[a-z]+)$/i;
// Only says that somebody answered or saw it, not what.
const ANSWERED = /clos|seen|shown|hide|hidden|dismiss|answered|interact|display|visible|expire|date|time|stamp|version|uuid|hash|url|lang|region|country|method|step|count|submitted|saved|stored|done|status_?code/i;

// Numbers and switches with these names say something about the notice or the visit, not about the answer.
const ABOUT_NOTICE = /(^|[^a-z])(a[-_]?b[-_]?(test|variant|group)|experiments?|variants?|buckets?|splits?|cohorts?)|count|click|scroll|expand|collapse|detail|height|width|reload|(^|[^a-z])(view(s|ed)?|tab|tabs|panel|step|screen|hits|tries|times|n|num)([^a-z]|$)|banner|popup|modal|dialog|toast|notice|overlay|layer|show|visible|open|(^|[^a-z])(bar|ab|test|variant|bucket|experiment|session|visits?|page|user|login|index|order|revision)$/i;
// Not the visitor's answer to the cookie question, whatever it says: a newsletter, a chat, a form's texts, earlier answers.
const ASIDE = (path) => /newsletter|(^|[^a-z])chat|livechat|smartsupp|messenger|survey/i.test(path) && !/cookie|gdpr/i.test(path) || /(^|[^a-z])(histor(y|ie)|previous|changelog|log)([^a-z]|$)/i.test(path) || /[a-z](History|Log)(?![a-z])/.test(path);
// A short value that can only be an answer, whatever its name is about.
const AN_ANSWER = /^(true|false|yes|no|on|off|allow(ed)?|deny|denied|granted|accept(ed)?|reject(ed)?|[yntx]|ja|nein|nee|ne|ano|si|oui|non|tak|nie|full|minimal|none|given|(in)?active|(un)?checked|(un)?selected|opt(ed)?[-_ ]?(in|out)|T?\d{1,13})$/i;
const EARLIER = /histor|previous|changelog|(^|[^a-z])log([^a-z]|$)|[a-z]Log(?![a-z])/i;
const LABEL = /(label|title|text|message|description|placeholder|caption|html|template|translation|tooltip|heading|headline|link|url|href|src|image|icon|css|style)s?$/i;
const NAMES = /(^|[^a-z]|[a-z](?=[A-Z]))(name|key|id|Name|Key|Id|slug|field|property|setting|category|purpose|templateCode)$/;
const SAYS_YES = /accept|allow|agree|grant|approv|souhlas|consented|consent[-_ ]?(given|ok)/i;
const BARE = /^(true|false|0|1|yes|no|on|off)$/i;
const ON = /^(1|true|yes|on)$/i;
const SMALL = /^[1-9]\d?$/;

// What may be on after a refusal. Names are taken apart into words, and every word has to be known; anything else that is on
// may be a group that was left on, and then a person decides.
const LETTERS = { ø: 'o', æ: 'ae', å: 'a', ł: 'l', ß: 'ss', đ: 'd', ð: 'd', ı: 'i', œ: 'oe', þ: 'th' };
// "cookiepolicyinfo", "harsvarat": taken apart only when every part of it is one of these.
const PART = 'cookies|cookie|policy|consent|preferences|preference|settings|setting|privacy|gdpr|answered|besvarat|besvarad|svarat|svarad|beantwortet|geantwortet|beantwoord|repondu|necessary|required|notice|banner|choice|check|saved|info|user|made|done|seen|has|har|set';
const PARTS = new RegExp(`^(?:${PART}){2,}$`), EACH = new RegExp(PART, 'g');
const latin = (t) => (/[^\x00-\x7f]/.test(t) ? t.replace(/[øæåłßđðıœþ]/gi, (c) => LETTERS[c.toLowerCase()] ?? c).normalize('NFD').replace(/\p{M}/gu, '') : t);
const wordsOf = (name) => latin(name).replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z\d]+/).filter(Boolean)
  .flatMap((w) => { const all = PARTS.test(w) ? w.match(EACH) : null; return all?.join('') === w ? all : [w]; });
const GENERIC = /^(check|har|checkbox|cookielawinfo|cookies?|consents?|gdpr|dsgvo|rgpd|privacy|souhlas|cc|cmp|ccm|tcf|storage|policy|settings?|categor(y|ies)|groups?|types?|enabled|allowed|is|has|the|only|value|site|web|user|law|eu)$/;
// "necessary_status", "accept_necessary"
const OF_NAMES = /^(status|state|level|accept(ed)?|allow|agreed?|granted|choice|v\d?)$/;
const NECESSARY = /^(ess|nec|necess|nodvendig[a-z]{0,7}|nodvandig[a-z]{0,7}|naudsynleg[a-z]{0,7}|valttamat[a-z]{0,7}|obligator[a-z]{0,7}|necessary|necessarycookies|necessaire|necesarias?|necessari[ao]?|essentials?|essenti?ell?e?|required|technical|technisch[a-z]{0,7}|technicke|strict(ly)?|nezbytn[a-z]{0,7}|nutne|notwendig[a-z]{0,7}|noodzakelijk[a-z]{0,7}|mandatory|basic|basis|base|core|default|function[a-z]{0,7}|funct[a-z]{0,7}|funkc[a-z]{0,7}|funkt[a-z]{0,7}|funzional[a-z]{0,7}|security|c0001|niezbedne)$/;
const OF_THE_NOTICE = /^(svara[dt]|besvara[dt]|besvaret|beantwortet|geantwortet|beantwoord|repondu|respondido|risposto|odpovezeno|counts?|counter|clicks?|views?|viewed|tabs?|panel|steps?|screen|scroll|seen|shown?|hidden|hide|closed?|dismiss(ed)?|visible|open|opened|ok|expanded|dates?|time|timestamp|stamp|expires?|expiry|expiration|ttl|days?|max|age|updated|created|v|ver|version|rev|revision|uuid|uid|id|hash|url|lang(uage)?|locale|region|country|method|submitted|saved|stored|asked|answered|known|done|interact(ion|ed)?|banner|bar|popup|modal|dialog|layer|overlay|notice|toast|anon|gpc|global|scope|flag|int|visits?|datestamp|landing|path|session|reload|width|height|num|set)$/;
const TURNED = /^(reject(ed)?|refused?|denied|declined|opt|optout|out|disabled|withdrawn|revoked|blocked)$/;
// The page's own settings, beside the answer: neither a no nor a yes.
const OF_THE_PAGE = /^(dark|light|theme|mode|compact|dense|sound|audio|volume|muted?|autoplay|sidebar|menu|nav|contrast|font|size|motion|animations?|wide|grid|beta|currency|sticky|zoom|sort|filters?|tour|onboarding|hints?|tips?)$/;
const A_NO = /^(no|not|none|dont|do|0|false|reject|deny|decline|all|refuse|disagree|disallow|allow|allowed|accept|minimal|agree|agreed|granted|given|to|explicit|implicit|odmitnuto|odmitnout|nesouhlas\w*|ablehnen|abgelehnt)$/;
const NOT = /^(non|not|un|no|nicht|optional|additional|extra|other|others|all|unnecessary|nonessential|nonnecessary)$/;
// Kinds of groups known by name; the shorter and vaguer ones only inside a value.
const PURPOSE = /^(legitimate|legitimat\w*|legit|interests?|optional|preferences?|prefs|comfort|komfort|experience|vendors?|partners?|third|party|parties|external|extern\w*|media|video|maps|social|embeds?|personali\w*|others?)$/;
// The one word that may say "answered with a yes or a no" and be on both times.
const THE_ANSWER = /^(consent|consents|action|status|accepted)$/;
// Not answered yet, whatever else the site keeps: it will ask again.
const LATER = /^(later|not[-_ ]?now|remind(er|[-_ ]?me([-_ ]?later)?)?|postponed?|snoozed?|pending|undecided|unanswered|spater|pozdeji|plus[-_ ]?tard)$/i;
const LIKE_CONSENT = /(^|[^a-z])(cons|consents?|cookies?|cc|ck|cm|gdpr|rgpd|dsgvo|privacy|cmp|ccm|choices?)([^a-z]|$)|consent|cookie/i;
// One digit or bit for each group, more than the first of them on: that can be read, and it is no refusal.
const partly = (R, A) => /^[01]{3,8}$/.test(R) && /^[01]{3,8}$/.test(A) || /^(7|15|31|63|127|255)$/.test(A) && /^\d+$/.test(R) && Number(R) > 1;
// "preference_set = 2", "choice_made": that there is an answer, not which one.
const THE_CHOICE = /^(preferences?|prefs|choices?|options?|decision)$/, TAKEN = /^(set|saved|stored|submitted|made|done|answered|svara[dt]|besvara[dt]|besvaret|beantwortet|geantwortet|beantwoord|repondu)$/;
// What the site offers, not what was allowed.
const OFFERED = /^(available|offered|offerable|supported) (consents|services|purposes|categories|cookies|groups|vendors|partners|types|options)$/;
// "ad_storage: marketing": which group a Google setting belongs to.
const GOOGLES = /^(ad|analytics|functionality|personalization|security)_storage$|^ad_(user_data|personalization)$/;
// What YouTube's player keeps for itself (volume, captions).
const PLAYER = /^yt[-.:]+(player|html5|remote|innertube|icons?|idb|captions?)/;
const ADDRESS = /(?:https?:)?\/\/[a-z\d-]+(?:\.[a-z\d-]+)+[^\s|"',;<>]*|\bwww\.[a-z\d.-]+\/[^\s|"',;<>]*/gi;
const VALUE_OF = /^(value|status|state|enabled|allowed|active|checked|granted|consent|selected|given|accepted|on|answer|choice|v)$/i;

const decode = (s) => { let v = s; for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(v); i++) { try { v = decodeURIComponent(v); } catch { break; } } return v; };
// "analytics-0_marketing-0", "1;analytics=0": what is said about each optional purpose inside a value nobody could take apart.
const INSIDE = /(?:analyt|statist|marketing|advert|target|social|personali|tracking|perform|(?<![a-z])ads?(?![a-z]))\w*?["'\]]*\s*[:=~_-]+\s*["'[]*(0|1|true|false|yes|no|on|off|granted|denied|deny|allow(?:ed)?|accept(?:ed)?|reject(?:ed)?)(?![a-z0-9])/gi;
function inside(value) {
  const said = [...value.matchAll(INSIDE)].map((m) => /^(1|true|yes|on|granted|allow|accept)/i.test(m[1]));
  return !said.length ? '' : said.some(Boolean) ? 'yes' : 'no';
}
const mask = (s) => s.replace(ADDRESS, '#').replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, '#').replace(/\d{4}-\d\d-\d\d[T ][\d:.]+Z?/g, '#').replace(/\d{5,}/g, '#').replace(/\b(?=[a-z0-9_-]*\d)(?=[a-z0-9_-]*[a-z])[a-z0-9_-]{16,}\b/gi, (id) => (inside(id) ? id : '#'));

const prose = (v) => v.split(/[,;|]/).some((p) => p.trim().split(/\s+/).length > 4) || /^https?:|^\//.test(v);
// JSON that was cut off, markup, sentences: words in it are nobody's answer. Purposes with a value still are (inside).
const blob = (v) => v.length > 80 || /[{}<>]|":/.test(v) || prose(v);

// Any stored value as path -> plain value pairs: JSON, query strings, "a:1,b:0" lists and base64 of these.
export function flatten(key, raw, out = [], depth = 0) {
  if (raw === null || typeof raw !== 'object') {
    const v = latin(decode(String(raw ?? ''))).trim().replace(/^"(.*)"$/s, '$1');
    if (depth < 6) {
      if (/^[[{]/.test(v)) { try { return flatten(key, JSON.parse(v), out, depth + 1); } catch { /* cut or not JSON */ } }
      if (/^[A-Za-z0-9+/_-]{12,}={0,2}$/.test(v) && /^(ey|W[yw])/.test(v)) { try { return flatten(key, JSON.parse(Buffer.from(v, 'base64').toString('utf8')), out, depth + 1); } catch { /* no */ } }
      const list = v.replace(/^\{|\}$/g, '').split(/[&,;|]/);
      if (list.length > 1 && list.every((p) => /^\s*['"]?[\w.\-[\] ]{1,60}['"]?\s*[:=]/.test(p) || !p.trim())) {
        for (const p of list) { const m = p.match(/^\s*['"]?([\w.\-[\] ]+?)['"]?\s*[:=](.*)$/s); if (m) flatten(`${key}.${m[1]}`, m[2], out, depth + 1); }
        return out;
      }
      if (list.length === 1 && /^[\w.-]{2,40}[:=][\w.-]{1,40}$/.test(v)) { const [a, b] = v.split(/[:=]/); return flatten(`${key}.${a}`, b, out, depth + 1); }
      // "1|0|0": every place counts, not only the first.
      if (list.length > 1 && list.every((p) => BARE.test(p.trim()))) { list.forEach((p, i) => out.push({ path: `${key}.${i + 1}`, value: p.trim(), place: true })); return out; }
      if (list.length > 1 && !prose(v) && list.every((p) => /^[\w -]{1,30}$/.test(p))) { for (const p of list) out.push({ path: `${key}[]`, value: p.trim(), list: true }); return out; }
    }
    out.push({ path: key, value: mask(v).slice(0, 300) });
    return out;
  }
  if (Array.isArray(raw)) {
    if (!raw.length) out.push({ path: `${key}[]`, value: '', list: true, empty: true });
    if (raw.length > 1 && raw.every((x) => BARE.test(String(x)))) { raw.slice(0, 60).forEach((x, i) => out.push({ path: `${key}.${i + 1}`, value: String(x), place: true })); return out; }
    for (const v of raw.slice(0, 60)) {
      if (v !== null && typeof v === 'object') {
        // [{ id: 'marketing', status: true }]: the name in it is the path.
        const id = v.id ?? v.name ?? v.key ?? v.category ?? v.purpose ?? v.templateCode;
        flatten(`${key}.${typeof id === 'string' ? id : ''}`, v, out, depth + 1);
      } else if (typeof v === 'string' && /^[\w. -]{1,40}[:=][\w. -]{0,40}$/.test(v)) flatten(key, v, out, depth + 1); // ["analytics=0", …]
      else out.push({ path: `${key}[]`, value: String(v), list: true });
    }
    return out;
  }
  for (const [k, v] of Object.entries(raw).slice(0, 120)) flatten(`${key}.${k}`, v, out, depth + 1);
  return out;
}

const last = (path) => path.replace(/\[\]$/, '').split('.').pop();
// Whose value it is: "analytics.enabled" speaks of analytics.
const whose = (path) => { const at = path.replace(/\[\]$/, '').split('.'); return at.length > 2 && VALUE_OF.test(at.at(-1)) || at.length > 1 && /^(value|enabled|allowed|active|checked|granted|selected|on)$/i.test(at.at(-1)) ? at.at(-2) : at.at(-1); };
// "analytics-0" in a list.
const PAIR = /([a-z][\w ]*?)["' ]*[-:=~]["' ]*(true|false|yes|no|on|off|granted|denied|allow(?:ed)?|deny|accept(?:ed)?|reject(?:ed)?|ja|nein|given|(?:in)?active|(?:un)?checked|opted_(?:in|out)|full|minimal|\d{13}|\d{10}|#|[01yn])(?![a-z0-9])/gi;
const ITEM = /[-_:= ]+(0|1|true|false|yes|no|on|off|granted|denied)$/i;
// What an entry that is on after a refusal is: 'fine' (necessary, about the notice, a refusal, the page's own), 'answer'
// (the one bare word), or 'group': something that may have been left on. shared: words that begin several of the site's keys.
function leftOn(p, shared, mixed = () => false) {
  const inside = p.path.length > p.key.length;
  const at = inside ? p.path.slice(p.key.length).replace(/\[\]$/, '').split('.').filter(Boolean) : [];
  const needed = (ws) => ws.some((w) => NECESSARY.test(w)) && ws.every((w) => NECESSARY.test(w) || GENERIC.test(w) || OF_NAMES.test(w) || shared.has(w));
  // What stands under "necessary" is necessary, unless the refusal switched something off right there.
  const under = (list) => list.some((x) => needed(wordsOf(x)) && !mixed(`${at.slice(0, at.indexOf(x) + 1).join('.')}`));
  if (p.list) return needed(wordsOf(p.value.replace(ITEM, ''))) || under(at) && !OPTIONAL.test(p.value) ? 'fine' : 'group';
  // Places without names: the first may be the necessary one.
  if (p.place) return at.length === 1 && at[0] === '1' ? 'first' : 'group';
  if (inside && at.length > 1 && VALUE_OF.test(at.at(-1))) at.pop();
  const name = inside ? at.at(-1) ?? '' : p.key, ws = wordsOf(name);
  if (inside && at.length === 1 && THE_ANSWER.test(name)) return 'answer';
  if (OPTIONAL.test(name)) return 'group';
  if (needed(ws)) return 'fine';
  const own = ws.filter((w) => !shared.has(w) && !GENERIC.test(w));
  if (at.length < 2 && own.some((w) => TAKEN.test(w)) && (own.some((w) => THE_CHOICE.test(w)) || !own.includes('made')) && own.every((w) => TAKEN.test(w) || THE_CHOICE.test(w) || w === 'offline')) return 'fine';
  // "cookiepolicyinfo_new": about the text of the policy.
  if (at.length < 2 && ws.includes('policy') && own.length && own.every((w) => /^(info|new|old|link|text)$/.test(w))) return 'fine';
  // "SaleOptOutNotice": that a notice was given.
  if (ws.length > 1 && ws.at(-1) === 'notice') return 'fine';
  // Beside another name on the way to it ("partners.saved") the outer one counts too.
  if (at.slice(0, -1).some((x) => wordsOf(x).some((w) => !GENERIC.test(w) && !NECESSARY.test(w) && !OF_THE_NOTICE.test(w) && !OF_THE_PAGE.test(w)))) return 'group';
  if (own.length && own.every((w) => OF_THE_NOTICE.test(w) || TURNED.test(w) || OF_THE_PAGE.test(w))) return 'fine';
  if (!inside && own.every((w) => /^(accept(ed)?|agreed?|ok|given|action|status|choice|answer)$/.test(w))) return 'answer';
  return 'group';
}
// Named after a purpose that needs a yes.
const purpose = (p) => OPTIONAL.test(whose(p.path)) || p.path.length > p.key.length && wordsOf(whose(p.path)).some((w) => PURPOSE.test(w));
const ofThePage = (p) => wordsOf(whose(p.path)).some((w) => OF_THE_PAGE.test(w)) && !purpose(p);
// What one pair says: 'no' (refused), 'yes' (allowed), '' (does not say).
export function says({ path, value, list, empty }) {
  if (NEEDED.test(whose(path)) && !OPTIONAL.test(whose(path))) return '';
  if (empty) return '';
  const told = inside(value);
  if (told) return told;
  if (blob(value) || LABEL.test(last(path))) return '';
  // { id: "marketing", on: false }, { name: "cookiesAccepted", value: … }: a name, not an answer.
  if (!list && NAMES.test(last(path)) && (path.split('.').at(-2) === value || /cookie|consent/i.test(value))) return '';
  if (list) return OPTIONAL.test(value) ? (INVERTED.test(path) ? 'no' : 'yes') : '';
  const bare = BARE.test(value);
  // "necessary_analytics": more than the necessary was allowed.
  const more = OPTIONAL.test(value) && !/reject|refus|den(y|ied)|declin|disallow|withdraw|without|(^|[^a-z])no([^a-z]|$)/i.test(value);
  let v = more ? 'yes' : NO.test(value) ? 'no' : YES.test(value) ? 'yes' : '';
  if (bare && INVERTED.test(last(path)) && v) v = v === 'no' ? 'yes' : 'no';
  if (bare && !OPTIONAL.test(whose(path)) && (POPUP.test(last(path)) && !CONSENTISH.test(last(path)) || ABOUT_NOTICE.test(whose(path)))) return '';
  // "banner = 0", "seen = 1": says nothing about the answer.
  if (bare && ANSWERED.test(whose(path)) && !OPTIONAL.test(whose(path)) && !INVERTED.test(last(path))) return '';
  return v;
}
const isTracker = (e) => (e.where === 'cookie' || e.where === 'localStorage') && TRACKER.test(e.key) && !(/^(visitor_)?track/i.test(e.key) && AN_ANSWER.test(e.value));

function pairs(entries) {
  const out = new Map();
  for (const e of entries) {
    if (isTracker(e) || PLAYER.test(e.key)) continue;
    for (const p of flatten(e.key, e.value)) {
      // A 1 for "chat" is a group of its own; its texts are not. Inside a value about consent all of it is about consent.
      if (ASIDE(p.path) && !(BARE.test(p.value) || (p.path === e.key || !ASIDE(e.key)) && !/newsletter|survey/i.test(p.path) && AN_ANSWER.test(p.value)) && !(CONSENTISH.test(e.key) && !ASIDE(e.key) && !EARLIER.test(p.path))) continue;
      const about = /click(ed)?[-_]?button|button[-_]?click|user[-_]?(action|choice|decision)$/i.test(whose(p.path)) && !BARE.test(p.value) || CONSENTISH.test(e.key) || CONSENTISH.test(p.path) || OPTIONAL.test(whose(p.path)) || e.where === 'tcf';
      const k = `${e.where}|${p.path}|${p.list ? p.value : ''}`;
      if (!out.has(k)) out.set(k, { ...p, where: e.where, about, key: e.key, session: e.session });
    }
  }
  return out;
}
// Requests as entries: the address and what was sent with it.
function asked(requests) {
  const out = [];
  for (const r of requests) {
    if (r.early) continue; // sent before anybody answered
    let u;
    try { u = new URL(r.url); } catch { continue; }
    if (/^(image|font|stylesheet|media|script)$/.test(r.type) && r.method === 'GET') continue;
    const at = `${u.hostname}${mask(u.pathname)}`;
    // The address itself must be about consent: a statistics event that says "reject pressed" stores nothing.
    if (!CONSENTISH.test(u.hostname + u.pathname) || TRACKER_HOST.test(u.hostname)) continue;
    // /cookies/reject against /cookies/accept: the last part of the path is the value.
    const bits = u.pathname.split('/').filter(Boolean);
    // "/consent/accept" with every group in it off: the address names the deed, the body says what was chosen.
    const groups = r.body ? flatten(at, r.body).filter((p) => !p.list && OPTIONAL.test(whose(p.path))) : [];
    if (groups.length && groups.every((p) => says(p) === 'no') && !NO.test(bits.at(-1) ?? '')) { /* the body below */ } else if (r.method !== 'GET' || NO.test(bits.at(-1) ?? '') || YES.test(bits.at(-1) ?? '')) out.push({ where: 'sent', key: `${u.hostname}/${bits.slice(0, -1).join('/')}.path`, value: bits.at(-1) ?? '' });
    if (u.search.length > 1) out.push({ where: 'sent', key: `${at}?`, value: decode(u.search.slice(1)) });
    if (r.body) out.push({ where: 'sent', key: at, value: r.body });
  }
  return out;
}
// Shown to people: never something that could tell visitors apart.
const KNOWN = (w) => BARE.test(w) || /^\d{1,2}$/.test(w) || [NO, YES, OPTIONAL, NEEDED].some((x) => x.test(w)) && !/\d{3}|[a-z]\d+[a-z]/i.test(w);
const hide = (v) => (inside(v) ? v : v.replace(/[^\s|,;:=&+[\]{}"'()/]+/g, (w) => (KNOWN(w) ? w : '#')));
const name = (path) => path.replace(/\S+@\S+/g, '#').replace(/\b(?=\w*\d)(?=\w*[a-z])\w{8,}\b/gi, '#').replace(/\d{5,}/g, '#');
const show = (p) => `${p.where} ${name(p.path)}${p.list ? '' : ' ='} ${p.value === '' ? '(empty)' : hide(p.value)}`.slice(0, 160);
const trackerHosts = (requests) => new Set(requests.map((r) => { try { const u = new URL(r.url); return TRACKER_HOST.test(u.hostname) && !/[?&]gcs=G100/.test(u.search) ? u.hostname : ''; } catch { return ''; } }).filter(Boolean));
// What two visits with the same answer have in common. A value that moved is no evidence ('#'); a key only one of them has drops out.
function steady(maps) {
  const [first, ...rest] = maps;
  const out = new Map();
  for (const [k, p] of first) {
    if (!rest.every((m) => m.has(k))) continue;
    const all = [p, ...rest.map((m) => m.get(k))];
    out.set(k, all.every((x) => x.value === p.value) || (says(p) && all.every((x) => !BARE.test(x.value) && says(x) === says(p))) ? p : { ...p, value: '#' });
  }
  return out;
}
const union = (sets) => new Set(sets.flatMap((s) => [...s]));
const common = (sets) => new Set([...sets[0]].filter((x) => sets.every((s) => s.has(x))));
// Keys that belong together: the places of one value, or ctu-cm-a, ctu-cm-b, ctu-cm-c.
const family = (p) => `${p.where}|${/[.]/.test(p.path.slice(p.key.length)) ? p.key : /[-_.]/.test(p.key) ? p.key.replace(/[-_.][^-_.]*$/, '') : p.key}`;
const named = (p) => OPTIONAL.test(whose(p.path)) || NEEDED.test(whose(p.path));


// none: the visitor who answered nothing. refused, accepted: one visit or two, each in a new profile:
// { stored: entry[], sent: request[], known? }. known: what the extension's own reader (consent/outcome.js) says a
// consent tool's cookie allows, '' for nothing. returns: without an answer the banner came back.
// -> { verdict: 'refused' | 'allowed' | 'unclear', repeat, contrast, sends: string[], why, evidence: string[], table: [{ what, none, accept, refuse }] }
export function judge({ none, refused, accepted, returns = false }) {
  const no = [refused].flat(), yes = [accepted].flat(), twice = no.length > 1 && yes.length > 1;
  const maps = (visits) => visits.map((x) => pairs([...x.stored, ...asked(x.sent)]));
  const n = maps([none])[0], each = maps(no), r = steady(each), a = steady(maps(yes));
  const same = (x, y) => !!x && !!y && x.value === y.value;
  const fresh = (p, k) => p && !same(p, n.get(k)); // this answer put it there
  const table = [], good = [], allowed = [], told = [], differs = [], mute = [], kept0 = [], codes = [], places = new Map(), lists = new Map(), later = [];
  // The same after both answers, all of it, and by its name (or as a map from settings to groups) no answer at all.
  const under = (m, top) => [...m].filter(([, p]) => p.path === top || p.path.startsWith(`${top}.`) || p.path.startsWith(`${top}[`)).map(([k, p]) => `${k}=${p.value}`).sort().join('\n');
  const alike = new Map();
  const sameAll = (m, where, top) => { const at = `${each.indexOf(m)}|${where}|${top}`; if (!alike.has(at)) alike.set(at, under(new Map([...m].filter(([, p]) => p.where === where)), top) === under(new Map([...a].filter(([, p]) => p.where === where)), top)); return alike.get(at); };
  const noAnswer = (m, k, p) => {
    if (GOOGLES.test(last(p.path)) && !p.list) return same(p, a.get(k)) && !YES.test(p.value) && !NO.test(p.value) && wordsOf(p.value).length > 0 && wordsOf(p.value).every((w) => OPTIONAL.test(w) || PURPOSE.test(w) || NECESSARY.test(w));
    // The other way round: { marketing: ["ad_storage", "ad_user_data"], statistics: [...] }, all of it the same.
    const up = p.path.replace(/\[\]$/, '').split('.');
    if (GOOGLES.test(p.value) && up.length > 1) return (OPTIONAL.test(up.at(-1)) || NEEDED.test(up.at(-1)) || PURPOSE.test(up.at(-1))) && !up.some((x) => SAYS_YES.test(x)) && sameAll(m, p.where, up.slice(0, -1).join('.'));
    const parts = p.path.replace(/\[\]$/, '').split('.'), i = parts.findIndex((x) => OFFERED.test(wordsOf(x).join(' ')));
    // A name on offer, not { availableServices: { x: "granted" } }.
    if (!p.list && (i === parts.length - 1 || !BARE.test(p.value) || ![OPTIONAL, PURPOSE, NEEDED].some((x) => x.test(parts.at(-1))))) return false;
    // [{ id: "ads", status: true }] under it says more than that it is offered.
    return i >= 0 && !parts.slice(i).some((x, j) => SAYS_YES.test(x) || j > 0 && VALUE_OF.test(x)) && sameAll(m, p.where, parts.slice(0, i + 1).join('.'));
  };
  // A yes in either refusal counts against it.
  for (const m of each) for (const [k, R] of m) {
    const A = a.get(k);
    if (!R.about || R.where === 'tcf' || !fresh(R, k) || noAnswer(m, k, R)) continue;
    const optional = OPTIONAL.test(whose(R.path)) || OPTIONAL.test(R.value);
    if (says(R) !== 'yes' || !(optional || (A ? same(R, A) && !ON.test(R.value) || says(A) === 'no' : false))) continue;
    // An event that names purposes, the same for a yes and a no, and none of its words says that they were allowed.
    const names = R.where === 'sent' && R.list && A && wordsOf(last(R.path.replace(/\[\]$/, ''))).every((w) => /^(purposes?|categor(y|ies)|services?|groups?|types?|cookies?)$/.test(w)) && !SAYS_YES.test(R.path.slice(R.key.length)) && !/(^|\/)(accept|allow|grant|agree)/i.test(R.key);
    (R.where === 'sent' && (!optional || names) ? told : allowed).push(show(R));
  }
  for (const k of new Set([...r.keys(), ...a.keys()])) {
    const R = r.get(k), A = a.get(k), N = n.get(k), p = R ?? A;
    // The consent tool's own list of allowed purposes: any after a refusal is a yes; none, where an accept has some, is
    // a no as long as the refusal left a mark of its own (below).
    if (p.where === 'tcf') {
      const more = (x) => (x?.value ?? '').split('+').some((y) => Number(y) > 1); // 1: keeping something on the device at all
      if (each.some((m) => more(m.get(k)) && !same(m.get(k), N))) allowed.push(show(R ?? each.find((m) => more(m.get(k))).get(k)));
      else if (more(A) && R && !more(R)) good.push({ p: A, absent: true, tool: true, text: `allowed purposes: none; after an accept: ${A.value}` });
      table.push({ what: 'tcf: allowed purposes', none: N?.value ?? '-', accept: A?.value ?? '-', refuse: R?.value ?? '-' });
      continue;
    }
    if (!fresh(R, k) && !fresh(A, k)) continue;
    const v = (x) => (x ? (x.list ? 'listed' : hide(x.value)) : '-');
    // 0 or 1 in a place or under a name that says nothing: read together with the others of its family (below).
    if (p.where !== 'sent' && BARE.test(p.value) && !p.list && !named(p) && !ABOUT_NOTICE.test(whose(p.path)) && !ANSWERED.test(whose(p.path)) && !INVERTED.test(p.path)) {
      const f = family(p);
      if (!places.has(f)) places.set(f, []);
      places.get(f).push({ k, p, R, A, N });
    }
    if (!p.about) continue;
    if (p.list && p.where !== 'sent') { const f = `${p.where}|${p.path}`; if (!lists.has(f)) lists.set(f, []); lists.get(f).push({ k, p, R, A, N }); }
    if (table.length < 40) table.push({ what: `${p.where}: ${name(p.path)}${p.list ? ` ${hide(p.value)}` : ''}`, none: v(N), accept: v(A), refuse: v(R) });
    const rs = R ? says(R) : '', as = A ? says(A) : '';
    // It said no before anybody answered, and still does; an accept turns it into a yes (below).
    if (R && A && N && same(R, N) && !same(R, A) && p.where !== 'sent' && !p.list && rs === 'no' && as === 'yes' && !ABOUT_NOTICE.test(whose(p.path)) && !ofThePage(p) && !INVERTED.test(p.path)) { kept0.push({ p: R, A, text: `${show(R)}, as before the answer; after an accept: ${v(A)}` }); continue; }
    // "Analytics_consent" and "Marketing_consent" are 2 after a no and 1 after a yes: read together (below).
    if (R && A && fresh(R, k) && p.where !== 'sent' && OPTIONAL.test(whose(p.path)) && /(consent|allowed|accepted|choice)$/i.test(whose(p.path)) && !/level|tier|type|mode|version/i.test(p.path) && !INVERTED.test(p.path) && /^(2|-1)$/.test(R.value) && A.value === '1') { codes.push({ p: R, bit: true, text: `${show(R)}; after an accept: 1` }); continue; }
    if (R && A && same(R, A)) { if (fresh(R, k)) mute.push(R); continue; }
    if (R && fresh(R, k) && rs === 'no' && as !== 'no') {
      // A bare 0 against 1 under a name that names no purpose is read with its family.
      const plain = BARE.test(R.value) && !named(R);
      if (!plain) good.push({ p: R, text: `${show(R)}; after an accept: ${v(A)}` });
      else if (R.where === 'sent' || INVERTED.test(R.path) || !A || !BARE.test(A.value) && !SMALL.test(A.value)) good.push({ p: R, bit: true, text: `${show(R)}; after an accept: ${v(A)}` });
    } else if (A && !R && fresh(A, k) && as === 'yes' && (A.list || OPTIONAL.test(whose(A.path)))) good.push({ p: A, absent: true, text: `${show(A)}: only after an accept` });
    else if (A && !R && fresh(A, k) && A.where !== 'sent' && SAYS_YES.test(A.path) && !INVERTED.test(A.path) && !ANSWERED.test(whose(A.path)) && !ABOUT_NOTICE.test(whose(A.path)) && !NO.test(A.value) && !each.some((m) => [...m.values()].some((x) => x.key === A.key))) later.push({ p: A, absent: true, bit: true, text: `${show(A)}: only after an accept` });
    else if (R || A) differs.push({ k, p, R, A });
  }
  // 1|0|0 against 1|1|1: off after both refusals, on after both accepts, nothing the other way round, and no more than one
  // place left on (the necessary one). A single 0 against 1 needs a name about consent.
  // A key that was there before the answer, or a visitor's number that is new at every visit ('#'), is nothing the answer stored. After
  // one visit of each kind a long value that an accept does not share may be such a number: the second visits tell.
  const own = [...r].filter(([k, p]) => fresh(p, k) && p.where !== 'sent' && p.where !== 'tcf' && (p.about || p.value !== '#' && !n.has(k) && (twice || p.value.length < 8 || !a.has(k) || same(p, a.get(k)))));
  for (const all of places.values()) {
    const isOn = (x) => ON.test(x.value) || SMALL.test(x.value);
    const at = all.filter(({ R, A, p }) => R && A && !ofThePage(p) && [R, A].every((x) => BARE.test(x.value) || SMALL.test(x.value)));
    const down = at.filter((x) => !isOn(x.R) && isOn(x.A) && fresh(x.R, x.k));
    if (!down.length || at.some(({ R, A }) => isOn(R) && !isOn(A))) continue;
    // A group of timers, or another service's numbers: something of the family has to speak of consent, or its places are
    // the only thing the refusal left.
    const alone = all.every(({ p, N }) => p.place && !N) && own.every(([, p]) => p.key === all[0].p.key);
    if (!alone && !all.some(({ p }) => p.about || LIKE_CONSENT.test(p.key)) || !down.some(({ p }) => p.about) && (down.length < 2 || down.some(({ N }) => N))) continue;
    for (const { p, R, A } of down.slice(0, 4)) good.push({ p: R, bit: true, unnamed: !purpose(p), text: `${show({ ...p, value: R.value })}; after an accept: ${A.value}` });
  }
  if (codes.length > 1) good.push(...codes);
  // One number for all groups: only the first of them after a refusal, every one after an accept (1 against 31).
  for (const d of differs) {
    if (d.R && d.A && d.p.where !== 'sent' && fresh(d.R, d.k) && !named(d.p) && !ABOUT_NOTICE.test(whose(d.p.path)) && !ANSWERED.test(whose(d.p.path)) && !INVERTED.test(d.p.path) && /^[01]$/.test(d.R.value) && ['7', '15', '31', '63', '127', '255'].includes(d.A.value))
      good.push({ p: d.R, bit: true, text: `${show(d.R)}, one group; after an accept: ${d.A.value}, all of them` });
  }
  // "100" against "111": one digit for each group, the first the necessary one. Under a name like consent, or as the only thing the
  // refusal left; and nothing else about consent says otherwise.
  for (const [k, R] of own) {
    const A = a.get(k);
    if (ABOUT_NOTICE.test(R.key) && !LIKE_CONSENT.test(R.key) || R.path !== R.key || !A || n.has(k) || !/^10{2,7}$/.test(R.value) || !/^1+$/.test(A.value) || A.value.length !== R.value.length) continue;
    if (!(LIKE_CONSENT.test(R.key) || own.every(([, p]) => p.key === R.key))) continue;
    if (own.some(([q, p]) => p.key !== R.key && (p.about || LIKE_CONSENT.test(p.key)) && says(p) !== 'no' && !(a.get(q) && says(a.get(q)) === 'yes' && !same(p, a.get(q))))) continue;
    good.push({ p: R, bit: true, text: `${R.where} ${name(R.path)} = ${R.value}, only the first of ${R.value.length}; after an accept: ${A.value}` });
  }
  // Groups with names nobody knows: one at most after a refusal, that one and more after an accept.
  for (const all of lists.values()) {
    const has = (side) => all.filter((x) => x[side] && !x[side].empty && x[side].value !== '');
    const few = has('R'), many = has('A');
    const unknown = few.filter(({ p }) => !NEEDED.test(p.value));
    if (many.length > few.length && few.every((x) => x.A) && unknown.length === 0 && all.some(({ R, k }) => R && fresh(R, k)) && !INVERTED.test(all[0].p.path) && many.every(({ p }) => !/^\d{3,}$|#/.test(p.value)))
      good.push({ p: all.find((x) => x.R).R, bit: true, text: `${all[0].p.where} ${name(all[0].p.path)}: ${few.length} of the ${many.length} groups an accept stores` });
  }
  // Whatever is on after a refusal and is not named as necessary (or as the notice's own) may be a group that was left on.
  // One bare word such as "consent" or "action" may be on both times, once in a value. Then it may be the answer itself:
  // values without a telling name do not prove a no beside it.
  const keysOf = [...new Set([...r.values(), ...a.values()].filter((p) => p.where !== 'sent').map((p) => p.key))];
  const begins = keysOf.map((x) => wordsOf(x).slice(0, 1)[0]).filter(Boolean);
  const ofProof = new Set([...good, ...kept0, ...later].map((g) => wordsOf(g.p.key)[0]));
  const shared = new Set(begins.filter((w, i) => begins.indexOf(w) !== i && ofProof.has(w) && !OPTIONAL.test(w) && !PURPOSE.test(w) && !/^(google|youtube|yt|facebook|fb|meta|bing|matomo|vimeo|hotjar|clarity|criteo|tiktok|linkedin|twitter|x|instagram|pinterest)$/.test(w)));
  const stay = [], answers = new Map(), answered = new Set(), told0 = [...good, ...kept0, ...later];
  const on = (v, other) => ON.test(v) || SMALL.test(v) && v === other || v.length < 30 && !NO.test(v) && (YES.test(v) || /^(\d{10}|\d{13}|y|t|x|ja|full|opt(ed)?[-_ ]?in|active|given|checked|selected|in|si|tak|igen|aan|an|ein|valid)$/i.test(v));
  // In words of consent; or named like a key that speaks of consent or proves the refusal ("acme_maps" beside "acme_consent"); or, where
  // the site keeps one key for each group under its bare name, a bare name with the same word for yes.
  const stem = (key) => (key.split(/[-_.:]+/).filter(Boolean).length > 1 ? key.split(/[-_.:]+/).filter(Boolean)[0] : key).toLowerCase().replace(/\d+$/, '');
  const ours = [...each.flatMap((m) => [...m.values()].filter((x) => x.about && x.where !== 'sent' && x.where !== 'tcf')), ...told0.map((g) => g.p).filter((x) => x.where !== 'sent')];
  const stems = new Set(ours.map((x) => stem(x.key)).filter((x) => x.length > 1 && !/^(is|has|the|web|site|www|user|app|my)$/.test(x)));
  const plainYes = new Set(told0.filter((g) => g.p.path === g.p.key).map((g) => [g, a.get(`${g.p.where}|${g.p.path}|`)?.value ?? '']).filter(([g, v]) => !/^\d*$/.test(v) || !CONSENTISH.test(g.p.key) || !wordsOf(g.p.key).every((w) => GENERIC.test(w))).map(([, v]) => v));
  for (const [k, R] of r) { const A = a.get(k); if (A && R.path === R.key && !CONSENTISH.test(R.key) && fresh(R, k) && /^(0|-1|2)$/.test(R.value) && A.value === '1' && /^[a-z]/i.test(R.key)) plainYes.add('1'); }
  const service = (key) => !/^_/.test(key) && (/(^|[-_.])(ok|allow(ed)?|enabled|opt-?in|granted)$/i.test(key) || wordsOf(key).every((w) => PURPOSE.test(w) || GENERIC.test(w) || /^(google|youtube|yt|facebook|fb|meta|matomo|vimeo|hotjar|clarity|ga|gtm)$/.test(w)));
  const belongs = (p, bare) => bare && service(p.key) || /^(allow(ed)?|deny|denied|granted|accept(ed)?|reject(ed)?|opt(ed)?[-_ ]?(in|out)|consent(ed)?|agreed?|declined)$/i.test(p.value) || !/^_/.test(p.key) && stems.has(stem(p.key)) || !bare && purpose(p) || bare && plainYes.has(p.value) && /^[a-z][a-z\d]*([-_][a-z\d]+)*$/i.test(p.key);
  // Groups or services by name under a key that never says consent: { enabledServices: ["analytics"] }, "preference_set = marketing",
  // { services: { hotjar: true } }.
  const HOLDS = /^(enabled|active|activated|allowed|accepted|selected|chosen|services?|groups?|categor(y|ies)|preferences?|prefs|purposes?|vendors?|choices?|selection|settings?|options?|consents?|cookies?|scripts?)$/;
  const SERVICE = /^(ga|ga4|gtm|gtag|googleanalytics|googleads|adwords|doubleclick|facebook|fb|fbq|metapixel|hotjar|clarity|matomo|criteo|tiktok|linkedin|pinterest|bing|mixpanel|segment|amplitude)$/;
  const namesGroups = (p) => {
    const at = p.path.replace(/\[\]$/, ''), over = wordsOf(p.path.length === p.key.length || at === p.key ? p.key : at.slice(p.key.length));
    if (INVERTED.test(at) || OFFERED.test(over.join(' ')) && p.list || LABEL.test(last(at))) return false;
    if (SERVICE.test(wordsOf(last(at)).join(''))) return ON.test(p.value) && over.some((w) => HOLDS.test(w)) && !at.split('.').some((x) => OFFERED.test(wordsOf(x).join(' ')));
    const ws = wordsOf(p.value);
    return over.some((w) => HOLDS.test(w)) && ws.some((w) => OPTIONAL.test(w)) && ws.every((w) => OPTIONAL.test(w) || PURPOSE.test(w) || NECESSARY.test(w) || SERVICE.test(w) || /^(1|true|on|yes|stats?)$/.test(w));
  };
  for (const m of each) for (const [k, p] of m) {
    // What was sent counts when the proof rests on it alone.
    if (p.where === 'tcf' || p.where === 'sent' && (!p.about || told0.some((g) => g.p.where !== 'sent'))) continue;
    if (!p.list && NAMES.test(last(p.path)) && /cookie|consent/i.test(p.value) || noAnswer(m, k, p)) continue;
    if (p.where !== 'sent' && fresh(p, k) && namesGroups(p)) { stay.push(p); continue; }
    const bare = p.path.length === p.key.length, here = p.about || told0.some((g) => g.p.where === p.where && g.p.key === p.key);
    // Also what is not called consent, when it came with the answer and belongs to it: "recaptcha=Y" beside "stats=N", { d: "granted" }.
    // Another service's cookie or a timer ("_is_str = 1", "visitSeconds = 5") does not.
    if (!here && !(a.has(k) && (fresh(p, k) ? belongs(p, bare) : bare && service(p.key) && !/^\d{3,}$|#/.test(p.value)))) continue;
    const add = (q, is = leftOn(q, shared, (at) => told0.some((g) => g.p.where === p.where && g.p.path.startsWith(`${p.key}.${at}`)))) => {
      // { consent: true } kept for something else ("player") is a yes to that.
      if (is === 'answer' && !bare && !told0.some((g) => g.p.where === p.where && g.p.key === p.key) && wordsOf(p.key).some((w) => !GENERIC.test(w) && !OF_NAMES.test(w) && !shared.has(w))) is = 'group';
      if (is === 'group') stay.push(q);
      if (is === 'fine' && wordsOf(whose(q.path)).some((w) => /^(svara[dt]|besvara[dt]|besvaret|beantwortet|geantwortet|beantwoord|repondu|made|answered|submitted|saved|stored|done|set|known|interact(ed|ion)?|asked|closed?|dismissed)$/.test(w))) answered.add(bare ? 'keys' : `${p.where}|${p.key}`);
      if (is === 'answer') { const f = bare ? 'keys' : `${p.where}|${p.key}`; answers.set(f, new Set([...(answers.get(f) ?? []), q.path])); }
    };
    // "SaleOptOut: 1" is a no.
    if (!p.list && /opt[-_]?out$/i.test(whose(p.path)) && ON.test(p.value)) continue;
    // "no_partners: false" leaves the partners on.
    const about = wordsOf(whose(p.path)), turned = about.filter((w) => TURNED.test(w) || /^(no|not|dont|without)$/.test(w));
    if (!p.list && turned.length && /^(0|n|no|false|off|deny|denied|reject(ed)?|-1)$/i.test(p.value) && about.some((w) => !turned.includes(w) && !GENERIC.test(w) && !OF_NAMES.test(w) && !NECESSARY.test(w) && !OF_THE_NOTICE.test(w) && !shared.has(w))) { stay.push(p); continue; }
    if (LABEL.test(last(p.path)) && !BARE.test(p.value)) continue;
    // "advertising_allowed = <a time>"
    if (bare && p.value === '#' && purpose(p) && (/(consent|allow(ed)?|accept(ed)?|granted|enabled|ok|cookies?|level|status)$|^(accept|allow|consent|cookie)/i.test(p.key) || wordsOf(p.key).every((w) => OPTIONAL.test(w) || PURPOSE.test(w)))) { stay.push(p); continue; }
    if (p.list) { if (!p.empty && p.value !== '' && !INVERTED.test(p.path) && !/^(0|false|no|off|denied)$/i.test(p.value.match(ITEM)?.[1] ?? '')) add(p); continue; }
    // "necessary-true_maps-true_ads-false", and one name where an accept stores a list of them.
    if (/#+[-:=]+#/.test(p.value)) { stay.push(p); continue; } // a name was hidden with its value
    const pairs = [...p.value.matchAll(PAIR)];
    if (pairs.length && (pairs.length > 1 || inside(p.value))) { for (const [, n, w] of pairs) if (w === '#' || on(w)) add({ ...p, path: `${p.key}.${n.replace(/^[^a-z]+/i, '')}`, value: w, place: false }); continue; }
    // "partners: active", "analytics: <a time>": anything but a no in a purpose's place is a yes.
    if (p.value !== '' && !BARE.test(p.value) && purpose(p) && !INVERTED.test(p.path) && !NO.test(p.value) && !/^(-1|2|undefined|inactive|unset|unknown|pending|\[object object\])$/i.test(p.value) && !(p.path === p.key)) { stay.push(p); continue; }
    // Several words: every one of them has to say no, or name what is necessary.
    const ws = wordsOf(p.value), several = !LABEL.test(last(p.path)) && !BARE.test(p.value) && ws.length > 1 && !prose(p.value) && !/[{}<>"]/.test(p.value);
    if ((several && (NO.test(p.value) || YES.test(p.value)) || ws.length && [...a.keys()].some((x) => x.startsWith(`${p.where}|${p.path}[]|`)))) {
      if (!ws.every((w) => NECESSARY.test(w) || GENERIC.test(w) || TURNED.test(w) || shared.has(w) || A_NO.test(w))) stay.push(p);
    } else if (on(p.value, a.get(k)?.value)) add(p);
  }
  for (const f of answers.values()) if (f.size > 1) stay.push({ where: 'stored', path: [...f][1], value: 'yes', key: '' });
  const beside = (g) => ['keys', `${g.p.where}|${g.p.key}`].some((x) => answers.has(x) || answered.has(x));
  // Formats only their own tool can read, such as a TCF string.
  const wide = no.find((x) => x.known && x.known !== none.known);
  if (wide) allowed.push(`${wide.known} (its own format)`);
  else if (yes.every((x) => x.known) && no.every((x) => !x.known)) good.push({ p: { where: 'cookie', path: yes[0].known }, absent: true, tool: true, text: `${yes[0].known}: optional purposes allowed only after an accept` });
  const names = (x) => new Set(x.stored.filter(isTracker).map((e) => e.key.replace(/[_-][A-Z0-9]{6,}$/, '')));
  const [tn, tr, ta] = [names(none), union(no.map(names)), common(yes.map(names))];
  const hosts = (x) => trackerHosts(x.sent);
  const [hn, hr, ha] = [hosts(none), union(no.map(hosts)), common(yes.map(hosts))];
  const extra = [...[...tr].filter((x) => !tn.has(x)).map((x) => `tracking cookie ${name(x)}`), ...[...hr].filter((x) => !hn.has(x)).map((x) => `request to ${x}`)];
  const held = [...[...ta].filter((x) => !tn.has(x) && !tr.has(x)).map((x) => `tracking cookie ${name(x)}`), ...[...ha].filter((x) => !hn.has(x) && !hr.has(x)).map((x) => `requests to ${x}`)];
  const kept = good.filter((g) => g.p.where !== 'sent' && !(g.unnamed && beside(g)));
  const left = [...r].some(([k, p]) => fresh(p, k) && p.where !== 'sent' && p.about); // the refusal itself left a mark
  const readable = kept.filter((g) => !g.absent), words = readable.filter((g) => !g.bit);
  const evidence = [...good.map((g) => g.text), ...later.map((g) => g.text), ...held.map((h) => `${h}: only after an accept`)];
  const put = [...r].find(([k, p]) => p.about && fresh(p, k) && LATER.test(p.value))?.[1];
  const out = (verdict, why, more = {}) => (verdict === 'refused' && put ? out('unclear', `the question was only put off: ${name(put.path)} = ${put.value}`) : verdict === 'refused' && stay.length ? out('unclear', `something that is not named as necessary stays on after the refusal: ${show(stay[0])}`) : { verdict, repeat: false, contrast: verdict === 'refused' && readable.length > 0, why, sends: [], evidence: evidence.slice(0, 12), against: [...allowed, ...told, ...extra].slice(0, 12), table, ...more });
  // Only by contrast: twice each, or not at all.
  const byContrast = (why, more = {}) => (twice ? out('refused', `${why} (the same in two refusals and in two accepts)`, more) : out('unclear', `${why}, but that was seen only once`, { repeat: true }));
  if (allowed.length) return out('allowed', `the site stored a yes after the refusal: ${allowed[0]}`);
  // What a request says gives way only to a refusal the site keeps in its own words.
  if (told.length && !words.length) return out('allowed', `the site was told yes after the refusal: ${told[0]}`);
  // Tracking after a refusal is the site's own doing only when the refusal is there to be read: in its own words, as a
  // shorter list in the same place, or in a consent tool's format.
  const root = (path) => path.split(/[.[]/)[0];
  const shorter = left && kept.some((g) => g.tool || g.absent && [...r].some(([k, p]) => fresh(p, k) && p.where === g.p.where && root(p.path) === root(g.p.path)));
  if (extra.length) {
    if (words.length || shorter) return out('refused', 'the site stored a no, and a yes after an accept', { sends: extra });
    if (readable.length) return byContrast('the site stored less than after an accept', { sends: extra });
    return out('allowed', `tracking started after the refusal, and no stored refusal can be read: ${extra[0]}`);
  }
  if (words.length) return out('refused', 'the site stored a no, and a yes after an accept');
  if (kept.some((g) => g.absent) && left) return out('refused', 'the site stored an answer without the consents an accept stores');
  if (readable.length) return byContrast(`the site stored less than after an accept: ${readable[0].text}`);
  // The site keeps "no" from the start and turns it into a yes only on an accept. That the refusal was taken shows in the
  // banner, which returns for a visitor without an answer, and in something else that the refusal left behind.
  const single = kept0.length < 2 && !kept0.some((x) => OPTIONAL.test(whose(x.p.path)));
  if (kept0.length && !single && returns && [...r].some(([k, p]) => fresh(p, k) && p.where !== 'sent')) {
    evidence.unshift(...kept0.map((x) => x.text));
    return byContrast(`the site keeps a no, and turns it into a yes on an accept: ${kept0[0].text}`, { contrast: false });
  }
  // Kept on the site's side: what was sent says no. A saved value that is the same for yes and no contradicts it.
  const vague = mute.filter((p) => p.where !== 'sent' && !ANSWERED.test(p.path) && !ABOUT_NOTICE.test(whose(p.path)));
  if (good.some((g) => g.p.where === 'sent' && !g.absent)) {
    const alike = mute.find((p) => p.where !== 'sent' && p.value !== '#');
    if (alike) return out('unclear', `the site was told no, but keeps the same value for yes and no: ${show(alike)}`);
    if (good.some((g) => g.p.where === 'sent' && !g.absent && !g.bit)) return out('refused', 'the site was told no, and told yes on an accept; it keeps the answer on its own side');
    return byContrast('the site was told no, and told yes on an accept');
  }
  // A yes that is stored only after an accept, while the refusal is remembered all the same: the banner of a visitor
  // without an answer returns, this one stays away.
  if (later.length && returns && mute.every((p) => p.where === 'sent' || BARE.test(p.value) || p.value === '#' || says(p) !== 'yes')) return byContrast(`a yes is stored only after an accept (${show(later[0].p)}), and the refusal is remembered without it`);
  const stored = differs.filter((d) => d.p.where !== 'sent' && d.R && d.A && fresh(d.R, d.k) && d.R.value !== '#' && d.A.value !== '#' && !partly(d.R.value, d.A.value));
  if (stored.length && held.length) return byContrast(`the stored value cannot be read (${show(stored[0].R)}) but differs from an accept, and the tracking an accept starts did not start`);
  if (stored.length) return out('unclear', `the stored value differs from an accept, but does not say what it means: ${show(stored[0].R)}`);
  const opaque = mute.filter((p) => p.where !== 'sent' && p.value === '#');
  if (held.length && returns && opaque.length && !vague.some((p) => p.value !== '#')) return byContrast('the stored answer cannot be read, but the refusal is remembered and the tracking an accept starts did not start');
  if (vague.length) return out('unclear', `the site stores the same after a refusal and after an accept: ${show(vague[0])}`);
  return out('unclear', r.size || a.size ? 'nothing stored tells a refusal from an accept' : 'nothing was stored');
}
// The same decision? For comparing two fixes for one site (replay.mjs).
export function sameChoice(x, y, none) {
  const n = pairs(none.stored);
  const told = (v) => [...pairs(v.stored)].filter(([k, p]) => p.about && n.get(k)?.value !== p.value && !ANSWERED.test(p.path) && !p.value.includes('#')).map(([k, p]) => `${name(k)}=${p.value}`).sort();
  const [a, b] = [told(x), told(y)], cut = (v) => v.replace(/=(.*)$/s, (_, w) => `=${hide(w)}`);
  return { same: JSON.stringify(a) === JSON.stringify(b), comparable: a.length > 0, first: a.filter((v) => !b.includes(v)).slice(0, 5).map(cut), second: b.filter((v) => !a.includes(v)).slice(0, 5).map(cut) };
}

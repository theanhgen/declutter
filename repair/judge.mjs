// Was a refusal stored? Compares what a site kept and sent after our refusal with what it kept after an accept and
// after no answer at all. Pure; tested in repair/judge.test.mjs. The answer is "refused" only on evidence; anything
// unclear is "unclear" and goes to a person, never to "proven". `sends`: the refusal is stored, and tracking started all
// the same: the site's own doing, told to the person as such.
// Words ("rejected", "analytics: false") say it by themselves. Bare numbers, positions, unnamed groups and values that
// exist only after a yes count by contrast alone: the same in two refusals, the same in two accepts, and different
// between them. With one visit of each the answer is then "unclear" with `repeat: true`.

const NO = /reject|refus|deny|denied|declin|disagree|disallow|opt[-_ ]?out|withdraw|revok|not[-_ ]?(accept|allow|granted|given)|dont|necessary|essential|required[-_ ]?only|only[-_ ]?(required|technical|functional)|nezbytn|odmit|nesouhlas|nutne|notwendig|ablehn|refuse|minimal|^(functional|functioneel|basic|basis|mandatory|strict)([-_ ]?(only|cookies))?$|^(none|no|n|0|false|off|deny|technical|negative|null|disabled|nein|non|ne)$/i;
const YES = /accept|allow|grant|agree|approv|consented|opt[-_ ]?in|souhlas|prijm|akzept|^(all|yes|y|1|true|on|full|any|enabled|everything|vse|ja|oui|ano)$|(^|[-_ ])all($|[-_ ])/i;
const OPTIONAL = /enable_?gt|gt(ag|m|a)_?(enabled|consent|allowed)|analyt|statist|marketing|advert|(^|[^a-z])ads?([^a-z]|$)|target|social|personali|tracking|perform|C000[2-9]|measure|retarget|profil/i;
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
const ABOUT_NOTICE = /count|click|scroll|expand|collapse|detail|height|width|reload|(^|[^a-z])(view(s|ed)?|tab|tabs|panel|step|screen|hits|tries|times|n|num)([^a-z]|$)|banner|popup|modal|dialog|toast|notice|overlay|layer|show|visible|open|(^|[^a-z])(bar|ab|test|variant|bucket|experiment|session|visits?|page|user|login|index|order|revision)$/i;
// Not the visitor's answer to the cookie question, whatever it says: a newsletter, a chat, a form's texts, earlier answers.
const ASIDE = (path) => /newsletter|(^|[^a-z])chat|livechat|smartsupp|messenger|survey/i.test(path) && !/cookie|gdpr/i.test(path) || /(^|[^a-z])(histor(y|ie)|previous|changelog|log)([^a-z]|$)/i.test(path) || /[a-z](History|Log)(?![a-z])/.test(path);
const LABEL = /(label|title|text|message|description|placeholder|caption|html|template|translation|tooltip|heading|headline|link|url|href|src|image|icon|css|style)s?$/i;
const NAMES = /(^|[^a-z]|[a-z](?=[A-Z]))(name|key|id|Name|Key|Id|slug|field|property|setting|category|purpose|templateCode)$/;
const SAYS_YES = /accept|allow|agree|grant|approv|souhlas|consented|consent[-_ ]?(given|ok)/i;
const BARE = /^(true|false|0|1|yes|no|on|off)$/i;
const ON = /^(1|true|yes|on)$/i;
const SMALL = /^[1-9]\d?$/;
const LEVEL = /level|tier|stufe|uroven|stupen|niveau/i;

// "action: yes", "consent: yes", "v: 1" beside the groups: that somebody answered, not a group that stays on.
const THAT_ANSWERED = /^v$|ver$|action|answer|status|decision|interact|valid|consent|accept|agree/i;
const VALUE_OF = /^(value|status|state|enabled|allowed|active|checked|granted|consent|selected|given|accepted|on|answer|choice|v)$/i;

const decode = (s) => { let v = s; for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(v); i++) { try { v = decodeURIComponent(v); } catch { break; } } return v; };
// "analytics-0_marketing-0", "1;analytics=0": what is said about each optional purpose inside a value nobody could take apart.
const INSIDE = /(?:analyt|statist|marketing|advert|target|social|personali|tracking|perform|(?<![a-z])ads?(?![a-z]))\w*?["'\]]*\s*[:=~_-]+\s*["'[]*(0|1|true|false|yes|no|on|off|granted|denied|deny|allow(?:ed)?|accept(?:ed)?|reject(?:ed)?)(?![a-z0-9])/gi;
function inside(value) {
  const said = [...value.matchAll(INSIDE)].map((m) => /^(1|true|yes|on|granted|allow|accept)/i.test(m[1]));
  return !said.length ? '' : said.some(Boolean) ? 'yes' : 'no';
}
const mask = (s) => s.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, '#').replace(/\d{4}-\d\d-\d\d[T ][\d:.]+Z?/g, '#').replace(/\d{5,}/g, '#').replace(/\b(?=[a-z0-9_-]*\d)(?=[a-z0-9_-]*[a-z])[a-z0-9_-]{16,}\b/gi, (id) => (inside(id) ? id : '#'));

const prose = (v) => v.split(/[,;|]/).some((p) => p.trim().split(/\s+/).length > 4) || /^https?:|^\//.test(v);
// JSON that was cut off, markup, sentences: words in it are nobody's answer. Purposes with a value still are (inside).
const blob = (v) => v.length > 80 || /[{}<>]|":/.test(v) || prose(v);

// Any stored value as path -> plain value pairs: JSON, query strings, "a:1,b:0" lists and base64 of these.
export function flatten(key, raw, out = [], depth = 0) {
  if (raw === null || typeof raw !== 'object') {
    const v = decode(String(raw ?? '')).trim().replace(/^"(.*)"$/s, '$1');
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
const whose = (path) => { const at = path.replace(/\[\]$/, '').split('.'); return at.length > 2 && VALUE_OF.test(at.at(-1)) ? at.at(-2) : at.at(-1); };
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
const isTracker = (e) => (e.where === 'cookie' || e.where === 'localStorage') && TRACKER.test(e.key);

function pairs(entries) {
  const out = new Map();
  for (const e of entries) {
    if (isTracker(e)) continue;
    for (const p of flatten(e.key, e.value)) {
      if (ASIDE(p.path)) continue;
      const about = CONSENTISH.test(e.key) || CONSENTISH.test(p.path) || OPTIONAL.test(whose(p.path)) || e.where === 'tcf';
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
    let u;
    try { u = new URL(r.url); } catch { continue; }
    if (/^(image|font|stylesheet|media|script)$/.test(r.type) && r.method === 'GET') continue;
    const at = `${u.hostname}${mask(u.pathname)}`;
    // The address itself must be about consent: a statistics event that says "reject pressed" stores nothing.
    if (!CONSENTISH.test(u.hostname + u.pathname) || TRACKER_HOST.test(u.hostname)) continue;
    // /cookies/reject against /cookies/accept: the last part of the path is the value.
    const bits = u.pathname.split('/').filter(Boolean);
    if (r.method !== 'GET' || NO.test(bits.at(-1) ?? '') || YES.test(bits.at(-1) ?? '')) out.push({ where: 'sent', key: `${u.hostname}/${bits.slice(0, -1).join('/')}.path`, value: bits.at(-1) ?? '' });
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
// The part of the name that is its own, without the family's.
const own = (p) => (p.path.length > p.key.length ? whose(`k${p.path.slice(p.key.length)}`) : p.key.split(/[-_.]/).pop());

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
  // A yes in either refusal counts against it.
  for (const m of each) for (const [k, R] of m) {
    const A = a.get(k);
    if (!R.about || R.where === 'tcf' || !fresh(R, k)) continue;
    const optional = OPTIONAL.test(whose(R.path)) || OPTIONAL.test(R.value);
    if (says(R) !== 'yes' || !(optional || (A ? same(R, A) && !ON.test(R.value) || says(A) === 'no' : false))) continue;
    (R.where === 'sent' && !optional ? told : allowed).push(show(R));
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
    if (R && A && N && same(R, N) && !same(R, A) && p.where !== 'sent' && !p.list && rs === 'no' && as === 'yes' && !ABOUT_NOTICE.test(whose(p.path)) && !INVERTED.test(p.path)) { kept0.push({ p: R, A, text: `${show(R)}, as before the answer; after an accept: ${v(A)}` }); continue; }
    // "Analytics_consent" and "Marketing_consent" are 2 after a no and 1 after a yes: read together (below).
    if (R && A && fresh(R, k) && p.where !== 'sent' && OPTIONAL.test(whose(p.path)) && !INVERTED.test(p.path) && /^(2|-1)$/.test(R.value) && A.value === '1') { codes.push({ p: R, bit: true, text: `${show(R)}; after an accept: 1` }); continue; }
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
  for (const all of places.values()) {
    const isOn = (x) => ON.test(x.value) || SMALL.test(x.value);
    const at = all.filter(({ R, A }) => R && A && [R, A].every((x) => BARE.test(x.value) || SMALL.test(x.value)));
    // The lowest level against a higher one, when its name says it is a level.
    const lowest = ({ R, A, p }) => LEVEL.test(p.path) && R.value === '1' && SMALL.test(A.value) && A.value !== '1';
    const down = at.filter((x) => (!isOn(x.R) && isOn(x.A) || lowest(x)) && fresh(x.R, x.k));
    const up = at.some(({ R, A }) => isOn(R) && !isOn(A));
    // Inside one value "accepted: 1" and "v: 1" are no groups.
    const on = at.filter((x) => isOn(x.R) && isOn(x.A) && !lowest(x) && !THAT_ANSWERED.test(own(x.p)));
    // It may also be the answer itself, a yes both times. Then one other value that moved says nothing.
    const claimed = at.some((x) => isOn(x.R) && isOn(x.A) && THAT_ANSWERED.test(own(x.p)) && !/^v$|ver$/i.test(own(x.p)));
    const needed = [...r.values()].some((x) => x.where === all[0].p.where && family(x) === family(all[0].p) && NEEDED.test(whose(x.path)) && isOn(x));
    if (!down.length || claimed && down.length < 2 || up || on.length > (needed ? 0 : 1) || all.some(({ R, A }) => R && !A && ON.test(R.value))) continue;
    if (!down.some(({ p }) => p.about) && (down.length < 2 || down.some(({ N }) => N))) continue;
    for (const { p, R, A } of down.slice(0, 4)) good.push({ p: R, bit: true, text: `${show({ ...p, value: R.value })}; after an accept: ${A.value}` });
  }
  if (codes.length > 1) good.push(...codes);
  // One number for all groups: only the first of them after a refusal, every one after an accept (1 against 31).
  for (const d of differs) {
    if (d.R && d.A && d.p.where !== 'sent' && fresh(d.R, d.k) && !named(d.p) && !ABOUT_NOTICE.test(whose(d.p.path)) && !ANSWERED.test(whose(d.p.path)) && !INVERTED.test(d.p.path) && /^[01]$/.test(d.R.value) && ['7', '15', '31', '63', '127', '255'].includes(d.A.value))
      good.push({ p: d.R, bit: true, text: `${show(d.R)}, one group; after an accept: ${d.A.value}, all of them` });
  }
  // Groups with names nobody knows: one at most after a refusal, that one and more after an accept.
  for (const all of lists.values()) {
    const has = (side) => all.filter((x) => x[side] && !x[side].empty && x[side].value !== '');
    const few = has('R'), many = has('A');
    const unknown = few.filter(({ p }) => !NEEDED.test(p.value)), needed = many.some(({ p }) => NEEDED.test(p.value));
    if (many.length > few.length && few.every((x) => x.A) && unknown.length <= (needed ? 0 : 1) && all.some(({ R, k }) => R && fresh(R, k)) && !INVERTED.test(all[0].p.path) && many.every(({ p }) => !/^\d{3,}$|#/.test(p.value)))
      good.push({ p: all.find((x) => x.R).R, bit: true, text: `${all[0].p.where} ${name(all[0].p.path)}: ${few.length} of the ${many.length} groups an accept stores` });
  }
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
  const kept = good.filter((g) => g.p.where !== 'sent');
  const left = [...r].some(([k, p]) => fresh(p, k) && p.where !== 'sent' && p.about); // the refusal itself left a mark
  const readable = kept.filter((g) => !g.absent), words = readable.filter((g) => !g.bit);
  const evidence = [...good.map((g) => g.text), ...later.map((g) => g.text), ...held.map((h) => `${h}: only after an accept`)];
  const out = (verdict, why, more = {}) => ({ verdict, repeat: false, contrast: verdict === 'refused' && readable.length > 0, why, sends: [], evidence: evidence.slice(0, 12), against: [...allowed, ...told, ...extra].slice(0, 12), table, ...more });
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
  // Something else there that the refusal itself switched on must be named as "answered" or "necessary".
  const turnedOn = [...r].some(([k, p]) => fresh(p, k) && ON.test(p.value) && p.about && p.where !== 'sent' && !THAT_ANSWERED.test(own(p)) && !ANSWERED.test(own(p)) && !NEEDED.test(whose(p.path)) && !/ask|chose|decid|known|(^|[^a-z])set$/i.test(own(p)));
  if (kept0.length && !single && !turnedOn && returns && [...r].some(([k, p]) => fresh(p, k) && p.where !== 'sent')) {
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
  const stored = differs.filter((d) => d.p.where !== 'sent' && d.R && d.A && fresh(d.R, d.k) && d.R.value !== '#' && d.A.value !== '#');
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

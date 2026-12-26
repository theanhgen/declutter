// Was a refusal stored? Compares what a site kept and sent after our refusal with what it kept after an accept and
// after no answer at all. Pure; tested in repair/judge.test.mjs. The answer is "refused" only on evidence; anything
// unclear is "unclear" and goes to a person, never to "proven". `sends`: the refusal is stored, and tracking started all
// the same: the site's own doing, told to the person as such.

const NO = /reject|refus|deny|denied|declin|disagree|disallow|opt[-_ ]?out|withdraw|revok|not[-_ ]?(accept|allow|granted|given)|dont|necessary|essential|required[-_ ]?only|only[-_ ]?(required|technical|functional)|nezbytn|odmit|nesouhlas|nutne|notwendig|ablehn|refuse|minimal|^(none|no|n|0|false|off|deny|technical|negative|null|disabled|nein|non|ne)$/i;
const YES = /accept|allow|grant|agree|approv|consented|opt[-_ ]?in|souhlas|prijm|akzept|^(all|yes|y|1|true|on|full|any|enabled|everything|vse|ja|oui|ano)$|(^|[-_ ])all($|[-_ ])/i;
const OPTIONAL = /enable_?gt|gt(ag|m|a)_?(enabled|consent|allowed)|analyt|statist|marketing|advert|(^|[^a-z])ads?([^a-z]|$)|target|social|personali|tracking|perform|C000[2-9]|measure|retarget|profil/i;
// Works without a yes. "functionality_storage: granted" is Google's name for it.
const NEEDED = /necess|essential|required|technical|strict|nezbyt|nutne|C0001|security|mandatory|basic|function|funkc/i;
const CONSENTISH = /consent|cookie|gdpr|dsgvo|rgpd|privacy|souhlas|(^|[^a-z])(cc|cmp|ccm|tcf|choice|choices)([^a-z]|$)|optanon|didomi|usercentric|permission|agree|reject|accept|refus/i;
const INVERTED = /reject|refus|denied|deny|declin|optout|opt[-_]?out|disabled|withdraw|revoked|blocked|excluded/i;
// A popup about marketing that was seen, not marketing that was allowed.
const POPUP = /clos|seen|shown|dismiss|popup|banner|modal/i;
const TRACKER = /^(_ga|_gid|_gat|_gcl|_fbp|_fbc|_hj|_clck|_clsk|_uet|_pk_|_ttp|_pin|_tt_|__utm|IDE$|MUID$|ajs_|mp_|amplitude|_sp_id|_scid|sid_ads|track|visitor_track)|analytics_id|ad_id|adid|marketing_id/i;
const TRACKER_HOST = /(^|\.)(google-analytics\.com|doubleclick\.net|facebook\.(com|net)|hotjar\.com|clarity\.ms|criteo\.(com|net)|bat\.bing\.com|analytics\.tiktok\.com|ads?\.[a-z0-9-]+\.[a-z]+|tracker?\.[a-z0-9-]+\.[a-z]+)$/i;
// Only says that somebody answered or saw it, not what.
const ANSWERED = /clos|seen|shown|hide|hidden|dismiss|answered|interact|display|visible|expire|date|time|stamp|version|uuid|hash|url|lang|region|country|method|step|count|submitted|saved|stored|done|status_?code/i;

const decode = (s) => { let v = s; for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(v); i++) { try { v = decodeURIComponent(v); } catch { break; } } return v; };
// "analytics-0_marketing-0", "1;analytics=0": what is said about each optional purpose inside a value nobody could take apart.
const INSIDE = /(?:analyt|statist|marketing|advert|target|social|personali|tracking|perform|(?<![a-z])ads?(?![a-z]))\w*?["'\]]*\s*[:=~_-]+\s*["'[]*(0|1|true|false|yes|no|on|off|granted|denied|deny|allow(?:ed)?|accept(?:ed)?|reject(?:ed)?)(?![a-z0-9])/gi;
function inside(value) {
  const said = [...value.matchAll(INSIDE)].map((m) => /^(1|true|yes|on|granted|allow|accept)/i.test(m[1]));
  return !said.length ? '' : said.some(Boolean) ? 'yes' : 'no';
}
const mask = (s) => s.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, '#').replace(/\d{4}-\d\d-\d\d[T ][\d:.]+Z?/g, '#').replace(/\d{5,}/g, '#').replace(/\b(?=[a-z0-9_-]*\d)(?=[a-z0-9_-]*[a-z])[a-z0-9_-]{16,}\b/gi, (id) => (inside(id) ? id : '#'));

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
      if (list.length > 1 && list.every((p) => /^[\w -]{1,30}$/.test(p))) { for (const p of list) out.push({ path: `${key}[]`, value: p.trim(), list: true }); return out; }
    }
    out.push({ path: key, value: mask(v).slice(0, 300) });
    return out;
  }
  if (Array.isArray(raw)) {
    if (!raw.length) out.push({ path: `${key}[]`, value: '', list: true, empty: true });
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
// What one pair says: 'no' (refused), 'yes' (allowed), '' (does not say).
export function says({ path, value, list, empty }) {
  if (NEEDED.test(last(path)) && !OPTIONAL.test(last(path))) return '';
  if (empty) return '';
  const told = inside(value);
  if (told) return told;
  if (list) return OPTIONAL.test(value) ? (INVERTED.test(path) ? 'no' : 'yes') : '';
  const bare = /^(true|false|0|1|yes|no|on|off)$/i.test(value);
  // "necessary_analytics": more than the necessary was allowed.
  const more = OPTIONAL.test(value) && !/reject|refus|den(y|ied)|declin|disallow|withdraw|without|(^|[^a-z])no([^a-z]|$)/i.test(value);
  let v = more ? 'yes' : NO.test(value) ? 'no' : YES.test(value) ? 'yes' : '';
  if (bare && INVERTED.test(last(path)) && v) v = v === 'no' ? 'yes' : 'no';
  if (bare && POPUP.test(last(path)) && !CONSENTISH.test(last(path))) return '';
  // "banner = 0", "seen = 1": says nothing about the answer.
  if (bare && ANSWERED.test(last(path)) && !OPTIONAL.test(last(path)) && !INVERTED.test(last(path))) return '';
  return v;
}
const isTracker = (e) => (e.where === 'cookie' || e.where === 'localStorage') && TRACKER.test(e.key);

function pairs(entries) {
  const out = new Map();
  for (const e of entries) {
    if (isTracker(e)) continue;
    for (const p of flatten(e.key, e.value)) {
      const about = CONSENTISH.test(e.key) || CONSENTISH.test(p.path) || OPTIONAL.test(last(p.path)) || e.where === 'tcf';
      const k = `${e.where}|${p.path}|${p.list ? p.value : ''}`;
      if (!out.has(k)) out.set(k, { ...p, where: e.where, about, session: e.session });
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
const show = (p) => `${p.where} ${p.path}${p.list ? '' : ' ='} ${p.value === '' ? '(empty)' : p.value}`.slice(0, 160);
const trackerHosts = (requests) => new Set(requests.map((r) => { try { const u = new URL(r.url); return TRACKER_HOST.test(u.hostname) && !/[?&]gcs=G100/.test(u.search) ? u.hostname : ''; } catch { return ''; } }).filter(Boolean));

// none, refused, accepted: { stored: entry[], sent: request[], known? } of three separate visits in new profiles.
// known: what the extension's own reader
// (consent/outcome.js) says a consent tool's cookie allows, '' for nothing.
// -> { verdict: 'refused' | 'allowed' | 'unclear', sends: string[], why, evidence: string[], table: [{ what, none, accept, refuse }] }
export function judge({ none, refused, accepted }) {
  const n = pairs([...none.stored, ...asked(none.sent)]);
  const r = pairs([...refused.stored, ...asked(refused.sent)]);
  const a = pairs([...accepted.stored, ...asked(accepted.sent)]);
  const same = (x, y) => !!x && !!y && x.value === y.value;
  const fresh = (p, k) => p && !same(p, n.get(k)); // this answer put it there
  const table = [], good = [], allowed = [], differs = [], mute = [];
  for (const k of new Set([...r.keys(), ...a.keys()])) {
    const R = r.get(k), A = a.get(k), N = n.get(k);
    // The consent tool's own list of allowed purposes: any after a refusal is a yes; none, where an accept has some, is
    // a no as long as the refusal left a mark of its own (below).
    if ((R ?? A).where === 'tcf') {
      const more = (p) => (p?.value ?? '').split('+').some((x) => Number(x) > 1); // 1: keeping something on the device at all
      if (more(R) && !same(R, N)) allowed.push(show(R));
      else if (more(A) && R && !more(R)) good.push({ p: A, absent: true, tool: true, text: `allowed purposes: none; after an accept: ${A.value}` });
      if (R || A) table.push({ what: 'tcf: allowed purposes', none: N?.value ?? '-', accept: A?.value ?? '-', refuse: R?.value ?? '-' });
      continue;
    }
    if (!(R ?? A).about || !fresh(R, k) && !fresh(A, k)) continue;
    const v = (p) => (p ? (p.list ? 'listed' : p.value) : '-');
    if (table.length < 40) table.push({ what: `${(R ?? A).where}: ${(R ?? A).path}${(R ?? A).list ? ` ${(R ?? A).value}` : ''}`, none: v(N), accept: v(A), refuse: v(R) });
    const rs = R ? says(R) : '', as = A ? says(A) : '';
    const optional = R && (OPTIONAL.test(last(R.path)) || OPTIONAL.test(R.value));
    if (R && fresh(R, k) && rs === 'yes' && (optional || (same(R, A) && !/^(1|true|yes|on)$/i.test(R.value)))) { allowed.push(show(R)); continue; }
    if (R && A && same(R, A)) { if (fresh(R, k)) mute.push(R); continue; }
    if (R && fresh(R, k) && rs === 'no' && as !== 'no') good.push({ p: R, text: `${show(R)}; after an accept: ${v(A)}` });
    else if (R && fresh(R, k) && rs === 'yes' && as === 'no') allowed.push(show(R));
    // The list of what was allowed is shorter: "marketing" is in it only after an accept.
    else if (A && !R && fresh(A, k) && as === 'yes' && (A.list || OPTIONAL.test(last(A.path)))) good.push({ p: A, absent: true, text: `${show(A)}: only after an accept` });
    else differs.push({ k, p: R ?? A, R, A });
  }
  // Formats only their own tool can read, such as a TCF string.
  if (refused.known && refused.known !== none.known) allowed.push(`${refused.known} (its own format)`);
  else if (accepted.known && !refused.known) good.push({ p: { where: 'cookie', path: accepted.known }, absent: true, tool: true, text: `${accepted.known}: optional purposes allowed only after an accept` });
  const names = (v) => new Set(v.stored.filter(isTracker).map((e) => e.key.replace(/[_-][A-Z0-9]{6,}$/, '')));
  const [tn, tr, ta] = [none, refused, accepted].map(names);
  const [hn, hr, ha] = [none, refused, accepted].map((v) => trackerHosts(v.sent));
  const extra = [...[...tr].filter((x) => !tn.has(x)).map((x) => `tracking cookie ${x}`), ...[...hr].filter((x) => !hn.has(x)).map((x) => `request to ${x}`)];
  const held = [...[...ta].filter((x) => !tn.has(x) && !tr.has(x)).map((x) => `tracking cookie ${x}`), ...[...ha].filter((x) => !hn.has(x) && !hr.has(x)).map((x) => `requests to ${x}`)];
  const evidence = [...good.map((g) => g.text), ...held.map((h) => `${h}: only after an accept`)];
  const out = (verdict, why, sends = []) => ({ verdict, why, sends, evidence: evidence.slice(0, 12), against: [...allowed, ...extra].slice(0, 12), table });
  if (allowed.length) return out('allowed', `the site stored a yes after the refusal: ${allowed[0]}`);
  const kept = good.filter((g) => g.p.where !== 'sent');
  const left = [...r].some(([k, p]) => fresh(p, k) && p.where !== 'sent' && p.about); // the refusal itself left a mark
  const readable = kept.filter((g) => !g.absent);
  // Tracking after a refusal is the site's own doing only when the refusal is there to be read: in its own words, as a
  // shorter list in the same place, or in a consent tool's format.
  const root = (path) => path.split(/[.[]/)[0];
  const shown = readable.length > 0 || left && kept.some((g) => g.tool || [...r].some(([k, p]) => fresh(p, k) && p.where === g.p.where && root(p.path) === root(g.p.path)));
  if (extra.length) return shown ? out('refused', 'the site stored a no, and a yes after an accept', extra) : out('allowed', `tracking started after the refusal, and no stored refusal can be read: ${extra[0]}`);
  if (readable.length) return out('refused', 'the site stored a no, and a yes after an accept');
  if (kept.length && left) return out('refused', 'the site stored an answer without the consents an accept stores');
  // Kept on the site's side: what was sent says no. A saved value that is the same for yes and no contradicts it.
  const vague = mute.filter((p) => p.where !== 'sent' && !ANSWERED.test(p.path));
  if (good.some((g) => g.p.where === 'sent' && !g.absent)) {
    const alike = mute.find((p) => p.where !== 'sent' && p.value !== '#');
    if (alike) return out('unclear', `the site was told no, but keeps the same value for yes and no: ${show(alike)}`);
    return out('refused', 'the site was told no, and told yes on an accept; it keeps the answer on its own side');
  }
  const stored = differs.filter((d) => d.p.where !== 'sent' && d.R && d.A && fresh(d.R, d.k));
  if (stored.length && held.length) return out('refused', `the stored value cannot be read (${show(stored[0].R)}) but differs from an accept, and the tracking an accept starts did not start`);
  if (stored.length) return out('unclear', `the stored value differs from an accept, but does not say what it means: ${show(stored[0].R)}`);
  if (vague.length) return out('unclear', `the site stores the same after a refusal and after an accept: ${show(vague[0])}`);
  return out('unclear', r.size || a.size ? 'nothing stored tells a refusal from an accept' : 'nothing was stored');
}
// The same decision? For comparing two fixes for one site (replay.mjs).
export function sameChoice(x, y, none) {
  const n = pairs(none.stored);
  const told = (v) => [...pairs(v.stored)].filter(([k, p]) => p.about && n.get(k)?.value !== p.value && !ANSWERED.test(p.path) && !p.value.includes('#')).map(([k, p]) => `${k}=${p.value}`).sort();
  const [a, b] = [told(x), told(y)];
  return { same: JSON.stringify(a) === JSON.stringify(b), comparable: a.length > 0, first: a.filter((v) => !b.includes(v)).slice(0, 5), second: b.filter((v) => !a.includes(v)).slice(0, 5) };
}

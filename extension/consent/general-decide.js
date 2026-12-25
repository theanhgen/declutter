// Reads the boxes on the page and decides what, if anything, to press. Presses nothing itself. When a box is not
// plainly a cookie banner with a plain refusal, the answer is null.
import { COOKIE, PRIVACY, norm } from './general-text.js';
import * as W from './general-words.js';
import { branches, deepAll, deepText, floating, named, onScreen, parentOf, shadowOf, shown, textOf } from './general-find.js';

const has = (list, t) => list.test(t);
const purposesIn = (t, skip = []) => W.PURPOSES.filter((p, i) => !skip.includes(i) && p.test(t)).length;
const CATEGORY = [0, 1]; // analytics, ads: never part of "necessary"

// What pressing a button with this text does: reject | nec (a bare "necessary") | no | accept | settings | save | pay | other.
export function classify(raw) {
  const t = norm(raw);
  const words = t.trim().split(' ').length;
  if (t.length < 4 || t.length > 110 || words > 14 || /[?？]\s*$/.test(String(raw).trim())) return 'other';
  if (has(W.PAY, t)) return 'pay';
  if (has(W.OTHER, t) || has(W.DOCUMENT, t) && !has(W.ACCEPT, t)) return 'other';
  if (W.NO.test(t)) return 'no';
  let rest = t.replace(W.REJECT, ' ');
  const refuses = rest !== t;
  const only = has(W.ONLY, t), optional = has(W.OPTIONAL, t), all = has(W.ALL, t);
  const necessary = has(W.NECESSARY, optional ? t.replace(new RegExp(W.OPTIONAL.source, 'gu'), ' ') : t);
  const category = CATEGORY.some((i) => W.PURPOSES[i].test(t));
  if (refuses) {
    rest = rest.replace(new RegExp(W.OPTIONAL.source, 'gu'), ' ').replace(W.CONSENT_NOUN, ' ').replace(/ personali\p{L}* (?=\p{L})/u, ' ');
    if (!necessary && (has(W.SETTINGS, rest) || has(W.ACCEPT, rest))) return 'other'; // "accept or reject", "reject and manage"
    return 'reject';
  }
  if (only && !category && !optional && has(W.FUNCTIONAL, t)) return 'reject'; // "only functional": the Dutch and German word for necessary
  if (necessary && !optional && !category) {
    if (all && has(W.ACCEPT, t) && !only) return 'accept'; // "accept all, necessary included"
    if (only || has(W.ACCEPT, t) || (has(W.USE, t) && has(COOKIE, t)) || (has(W.SAVE_VERB, t) && !has(W.SETTINGS, t))) return 'reject';
    if (has(W.SETTINGS, t)) return 'settings';
    return 'nec';
  }
  if (all && (has(W.ACCEPT, t) || has(W.SAVE_VERB, t) || has(W.SELECTED, t))) return 'accept';
  if (has(W.SAVE_VERB, t)) return 'save';
  if (has(W.SELECTED, t) && (has(W.ACCEPT, t) || only)) return 'save';
  if (has(W.ACCEPT, t)) return 'accept';
  if (has(W.SETTINGS, t)) return 'settings';
  if (all && (has(COOKIE, t) || words === 1)) return 'accept';
  return 'other';
}

const REAL = 'button,a,input[type=button],input[type=submit],[role=button],[role=link]';
const NAMED_BUTTON = /(^|[-_ ])(btn|button|reject|decline|deny|refuse|accept|agree|allow|save|settings)/i;
const attrText = (el) => (el.matches('input') ? el.value : '') || el.getAttribute('aria-label') || el.title || el.querySelector?.('img[alt]')?.alt || '';
export function labelOf(el) {
  return (deepText(el).trim() || attrText(el)).replace(/\s+/g, ' ').trim();
}
function kindOf(el) {
  const label = labelOf(el);
  let kind = classify(label);
  // The name read out to screen readers settles a vague label, and blocks one it contradicts.
  const aria = el.getAttribute('aria-label');
  if (aria && aria !== label) {
    const spoken = classify(aria);
    if (['no', 'other', 'nec'].includes(kind) && spoken === 'reject') kind = 'reject';
    else if (kind === 'reject' && spoken === 'accept') kind = 'other';
  }
  return { el, label, kind };
}

// The buttons a person sees in the box. A link to another page is no button.
export function controls(box, all = deepAll(box)) {
  const picked = new Set();
  for (const el of all) {
    if (el.matches(REAL)) picked.add(el);
    else if (/^(div|span|li|p|b|strong)$/i.test(el.tagName) || el.tagName.includes('-')) {
      if (el.childElementCount > 4 || el.textContent.length > 120 || el.closest('button,a,label,[role=button]')) continue;
      if (el.hasAttribute('onclick') || el.getAttribute('tabindex') === '0' || NAMED_BUTTON.test(`${el.className} ${el.tagName} ${el.id}`)
        || (el.textContent.trim() && !el.childElementCount && getComputedStyle(el).cursor === 'pointer')) picked.add(el);
    }
  }
  // <my-button><button>: the inner real one takes the click. <button><span class="btn">: the outer one.
  for (const el of [...picked]) {
    for (let up = parentOf(el); up && up !== box; up = parentOf(up)) {
      if (!picked.has(up)) continue;
      if (up.matches('button,a,input,[role=button],[role=link]') || !el.matches(REAL)) picked.delete(el); else picked.delete(up);
      break;
    }
  }
  const out = [];
  for (const el of picked) {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || !shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right < 0 || r.left > innerWidth) continue;
    const c = kindOf(el);
    // <my-button>Reject<#shadow <button><slot>>: the text is outside, the button inside.
    const inner = shadowOf(el)?.querySelector('button,a,[role=button]');
    if (inner) c.el = inner;
    c.leaves = el.matches('a[href]') && leaves(el);
    out.push(c);
  }
  return out;
}
// Does this link open another page? "?reject=1" and "#" on this one do not.
function leaves(a) {
  const href = a.getAttribute('href').trim();
  if (!href || href[0] === '#' || /^javascript:/i.test(href)) return false;
  try {
    const u = new URL(href, location.href);
    if (u.origin !== location.origin) return true;
    return u.pathname !== location.pathname && !/cookie|consent|gdpr/i.test(u.pathname + u.search) || /polic|zasad|info/i.test(u.pathname);
  } catch { return true; }
}

// A sentence in quotes is what somebody else wrote, not what this box says ("We use cookies…" in a comment or a draft).
// Quoted button names are short and stay.
const QUOTED = /„[^“”„]{30,}[“”]|“[^“”„]{30,}”|«[^«»]{30,}»|(?:^|\s)"\S[^"]{28,}"(?=\s|[.,?!–]|$)/g;
const COOKIE_NAME = /cookie|kolac|piskot|biscott/i;
const HEADINGS = 'h1,h2,h3,h4,h5,h6,[role=heading],legend';
// How surely a box is a cookie banner; -1: it is something else, or a wall.
export function read(box, { layer = 1, isNamed = named(box), from = null } = {}) {
  const raw = textOf(box, layer).replace(QUOTED, ' ').trim();
  const out = { score: 0, why: '', raw };
  if (raw.length < 12) return out;
  const t = norm(raw);
  const all = deepAll(box);
  const buttons = controls(box, all);
  out.buttons = buttons;
  out.all = all;
  const bad = (why) => { out.score = -1; out.why = why; return out; };
  if (W.isWallText(raw, t) || buttons.some((b) => b.kind === 'pay')) return bad('wall');
  // A price in a box about cookies: some way to pay instead, even if the word for it is not one we know.
  if (W.hasPrice(raw)) return bad('price');
  const about = t.replace(W.COOKIE_POLICY, ' ');
  const tracking = W.isTracking(t);
  if (layer === 1) {
    // Something to fill in: a sign-up, a payment, a data request.
    if (all.some((e) => e.matches('input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=password],input[type=date],input[type=number],input[type=url],input[type=file],textarea') && !/search|filter|such|hled/i.test(`${e.type} ${e.name} ${e.placeholder} ${e.className} ${e.id}`) && shown(e))) return bad('form');
    const headings = norm([...all].filter((e) => e.matches(HEADINGS)).map((e) => e.textContent).join(' ').slice(0, 400));
    const labels = buttons.filter((b) => ['accept', 'reject', 'no'].includes(b.kind)).map((b) => norm(b.label)).join(' ');
    const top = `${headings} ${t.length < 420 ? t : t.slice(0, 260) + labels}`.replace(W.NOT_ELSEWHERE, ' ');
    const where = top.match(W.ELSEWHERE);
    if (where) return bad(`elsewhere:${where[0].trim()}`);
    if (buttons.some((b) => W.OTHER.test(norm(b.label)) && /delet|smaz|losch|supprim|elimin|borrar|verwijd|slet|radera|poista|usun|izbris|obris|изтри|обриш|избриш|видал|διαγραφ|sterge|torol|torles|fshi|hassar|scrios/.test(norm(b.label)))) return bad('delete');
    out.terms = W.TERMS.test(top);
    // What it is about comes first: a line on cookies under something else does not make it a cookie banner.
    if (!isNamed) {
      const parts = raw.split(/[.!?\n]+(?:\s|$)/).map(norm).filter((p) => p.trim().length > 3);
      const at = parts.findIndex((p) => COOKIE.test(p.replace(W.COOKIE_POLICY, ' ')) || PRIVACY.test(p) || W.PURPOSES[4].test(p));
      const lead = parts.slice(0, at < 0 ? 0 : at).join(' ');
      // "We need your consent" as a heading, with cookies in the sentence right under it, is one.
      const asks = at === 1 && lead.length < 60 && lead.search(W.CONSENT_NOUN) >= 0;
      if (lead.length > 260 || (lead.length > 24 && !purposesIn(lead) && !asks)) return bad('cookies come last');
    }
  }
  const inButtons = buttons.some((b) => ['reject', 'accept', 'nec', 'settings'].includes(b.kind) && COOKIE.test(norm(b.label)));
  const cookies = COOKIE.test(about);
  const uses = cookies && W.USE.test(about);
  const purposes = purposesIn(about);
  if (cookies) out.score += 3; else if (COOKIE.test(t)) out.score += 1;
  if (tracking) out.score += 3;
  if (uses) out.score += 1;
  if (PRIVACY.test(t)) out.score += 1;
  if (inButtons) out.score += 1;
  if (isNamed) out.score += 2;
  out.score += Math.min(purposes, 3);
  // The settings of a banner we have already read as one.
  if (from && (from === box || from.contains(box) || box.contains(from))) out.score += 2;
  const kinds = (k) => buttons.filter((b) => b.kind === k);
  const both = ['accept', 'reject'].every((k) => kinds(k).some((b) => W.ALL.test(norm(b.label))));
  if (kinds('reject').some((b) => W.NECESSARY.test(norm(b.label)))) out.score += 2;
  if (both) out.score += 2;
  // Terms of use that mention cookies: only when the box is named after cookies or offers "only necessary".
  if (out.terms && !isNamed && !kinds('reject').some((b) => W.NECESSARY.test(norm(b.label)))) out.score -= 4;
  // What it says must be about cookies. A box that is only named "consent" can be a form about anything (treatment, a
  // photo, a study), and one that only mentions cookies, without a use for them, can be about the ones you eat.
  const forWhat = uses || inButtons || kinds('reject').some((b) => W.NECESSARY.test(norm(b.label))) || (purposesIn(about, [4, 6]) > 0 && (both || isNamed));
  out.about = (cookies && forWhat) || tracking || inButtons || (isNamed && COOKIE_NAME.test(`${box.id} ${box.getAttribute('class') ?? ''}`) && PRIVACY.test(t))
    || (layer === 2 && (purposes >= 2 || from === box));
  return out;
}

// ---- switches of a second layer ----
const stateOf = (el) => (el.matches('input') ? el.checked : (el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed')) === 'true');
function toggleText(el) {
  const root = el.getRootNode();
  const by = el.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => root.getElementById?.(id)?.textContent ?? '').join(' ');
  const own = el.labels?.length ? [...el.labels].map((l) => l.textContent).join(' ') : '';
  let text = `${el.getAttribute('aria-label') ?? ''} ${by ?? ''} ${own}`.trim();
  for (let up = parentOf(el), i = 0; !text && up && i < 4; up = parentOf(up), i++) text = up.textContent.length < 200 ? up.textContent.trim() : '';
  return norm(text || `${el.name ?? ''} ${el.id} ${el.value ?? ''}`.replace(/([a-z])([A-Z])/g, '$1 $2'));
}
const isNecessary = (t) => W.NECESSARY.test(t) && !W.OPTIONAL.test(t) && !CATEGORY.some((i) => W.PURPOSES[i].test(t));
// The box's switches: how many can be off, which are on, and whether any is one we cannot read.
export function toggles(box, all = deepAll(box)) {
  const list = [], radios = new Map();
  let unsure = false;
  for (const el of all) {
    if (el.matches('input[type=checkbox],[role=switch],[role=checkbox],button[aria-pressed]')) {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[aria-disabled=true],fieldset[disabled]')) continue;
      // A switch drawn by a role element around the real input counts once.
      if (el.matches('input') && el.closest('[role=switch],[role=checkbox]')) continue;
      if (!isNecessary(toggleText(el))) list.push(el);
    } else if (el.matches('input[type=radio]') && !el.disabled) {
      const k = el.name || 'radio';
      radios.set(k, [...(radios.get(k) ?? []), el]);
    } else if (/(^|[-_ ])(switch|toggle|slider)([-_ ]|$)/i.test(el.getAttribute('class') ?? '') && shown(el) && !el.textContent.trim()) {
      const r = el.getBoundingClientRect();
      // Drawn like a switch, with nothing that says whether it is on.
      if (r.width >= 20 && r.width <= 90 && r.height >= 10 && r.height <= 50 && !el.querySelector('input,[role=switch]')
        && !el.closest('label,[role=switch],[role=checkbox],button') && !el.parentElement?.querySelector('input,[role=switch],[role=checkbox]')) unsure = true;
    }
  }
  const choose = [];
  for (const group of radios.values()) {
    const off = group.find((r) => { const t = toggleText(r); return W.NO.test(t) || ['reject', 'nec'].includes(classify(t)) || / (?:off|vypnuto|aus|uit|0|false) /.test(t); });
    if (!off) unsure = true; else choose.push(off);
  }
  return { list, choose, unsure, count: list.length + choose.length, on: list.filter(stateOf).length + choose.filter((r) => !r.checked).length };
}
// Switches everything optional off; true only when every switch then reads off.
export function allOff(box) {
  for (let i = 0; i < 3; i++) {
    const s = toggles(box);
    if (s.unsure || !s.count) return false;
    if (!s.on) return true;
    for (const el of s.list) if (el.isConnected && stateOf(el)) el.click();
    for (const el of s.list) if (el.isConnected && stateOf(el)) el.labels?.[0]?.click();
    for (const el of s.choose) if (!el.checked) el.click();
  }
  const s = toggles(box);
  return !s.unsure && s.count > 0 && !s.on;
}

const NEED = 5;
// A refusal in this box, or the way to one. null: none, or not sure.
function pick(box, r, layer) {
  const usable = r.buttons.filter((b) => !b.leaves && belongs(b.el, box, layer));
  const of = (...k) => usable.filter((b) => k.includes(b.kind));
  const accepts = r.buttons.filter((b) => b.kind === 'accept');
  const others = (b) => usable.some((o) => o !== b && ['accept', 'settings', 'save'].includes(o.kind));
  const rank = (b) => { const t = norm(b.label); return (W.NECESSARY.test(t) ? 2 : 0) + (W.ALL.test(t) ? 3 : 0) + (b.el.matches('a') ? 0 : 1); };
  const refusals = of('reject').sort((a, b) => rank(b) - rank(a));
  const act = (b, does) => ({ act: does, el: b.el, label: b.label, box, score: r.score });
  for (const b of refusals) {
    if (others(b) || (W.NECESSARY.test(norm(b.label)) && r.score >= NEED + 1) || (layer === 2 && r.score >= NEED)) return act(b, 'reject');
  }
  // A bare "necessary" is a button only next to "accept"; elsewhere it is the name of a group.
  const bare = of('nec').find((b) => accepts.some((a) => siblings(a.el, b.el)) && !b.el.matches('[aria-expanded],[aria-controls],[role=tab],[data-toggle],summary') && !toggles(box, r.all).count);
  if (bare) return act(bare, 'reject');
  const no = of('no')[0];
  if (no && accepts.length && r.score >= (of('settings').length ? NEED : NEED + 1) && siblings(accepts[0].el, no.el)) return act(no, 'reject');
  const save = of('save')[0];
  if (save) {
    const s = toggles(box, r.all);
    if (!s.unsure && s.count && (layer === 2 || s.list.some((e) => shown(e) || (e.labels?.[0] && shown(e.labels[0]))))) return act(save, 'save');
  }
  if (layer === 2) return null;
  const set = of('settings').sort((a, b) => Number(b.el.matches('button')) - Number(a.el.matches('button')))[0];
  if (set && (accepts.length || r.score >= NEED + 2)) return act(set, 'settings');
  return null;
}
// A page drawn inside one fixed element holds its dialogs too: a button in a dialog of its own inside this box counts
// only if that dialog is about cookies as well (or is just a row of buttons).
function belongs(el, box, layer) {
  for (let up = parentOf(el); up && up !== box; up = parentOf(up)) {
    if (up.nodeType !== 1 || !floating(up)) continue;
    const t = norm(deepText(up));
    if (t.length > 160 && !COOKIE.test(t) && !PRIVACY.test(t) && !(layer === 2 && purposesIn(t) >= 2)) return false;
    if (read(up, { layer }).score < 0) return false;
  }
  return true;
}
function siblings(a, b) {
  for (let up = parentOf(a), i = 0; up && i < 3; up = parentOf(up), i++) if (up.contains(b) || shadowOf(up)?.contains(b)) return true;
  return false;
}

// layer 2: after our own click on a banner's settings. Returns { act: 'reject' | 'save' | 'settings', el, box, label } or
// { act: null, why }.
export function decide(layer = 1, from = null) {
  let best = null, why = 'none';
  for (const branch of branches(layer)) {
    const reads = [];
    for (const b of branch.slice(0, 8)) {
      if (reads.length && reads.at(-1).el === b.el) continue;
      const r = read(b.el, { layer, from, isNamed: branch.some((x) => x.named && (x.el === b.el || b.el.contains(x.el) || x.el.contains(b.el))) });
      reads.push({ ...b, r });
    }
    // A wall anywhere on the page: nothing on it is pressed.
    if (reads.some((x) => x.r.why === 'wall' && x.r.raw && (COOKIE.test(norm(x.r.raw)) || PRIVACY.test(norm(x.r.raw))))) return { act: null, why: 'wall' };
    const veto = reads.find((x) => x.r.score < 0 && x.r.why);
    if (veto) { why = veto.r.why; continue; }
    for (const { el, edge, r } of reads) {
      if (!r.buttons?.length || !r.about || r.score < (layer === 2 ? 3 : edge ? NEED + 1 : NEED) || !onScreen(el)) { if (r.score && !best) why = `score ${r.score}`; continue; }
      const p = pick(el, r, layer);
      if (p && (!best || order(p) > order(best))) best = p;
    }
  }
  return best ?? { act: null, why };
}
const order = (p) => ({ reject: 3, save: 2, settings: 1 })[p.act] * 100 + p.score;

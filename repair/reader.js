// Bundled by page.mjs and put into every frame of a visited page (never into the extension). It reads the banner with
// the general refuser's own reader and writes down how a rule would find its buttons. It presses nothing.
import { classify, controls, decide, read, toggles } from '../extension/consent/general-decide.js';
import { DIALOG, candidates, deepAll, deepText, floating, onScreen, parentOf, shadowOf, shown } from '../extension/consent/general-find.js';
import { COOKIE, PRIVACY, norm } from '../extension/consent/general-text.js';
import * as W from '../extension/consent/general-words.js';
import { optionalGranted } from '../extension/consent/outcome.js';

// Boxes laid over the page or named after cookies, the inner ones first (not the plain blocks in the page's own text).
const boxes = () => candidates().filter((c) => !c.plain).map((c) => c.el);

const esc = (s) => CSS.escape(s);
const str = (s) => JSON.stringify(String(s));
// Made up anew at each load or each release of the site: useless in a rule.
const random = (s) => /^\d|\d{4,}|^:|radix|headless|^(css|sc|jss|emotion|svelte|astro)-|__[A-Za-z0-9_-]{5,}$|^_|[0-9a-f]{8,}/i.test(s) || s.length > 60
  || (/[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s) && !/[-_]/.test(s));
const ATTRS = ['data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa', 'data-action', 'data-role', 'data-consent', 'data-cookie', 'data-cc', 'name', 'value', 'aria-label'];

function parts(el) {
  const tag = el.localName, out = [];
  if (el.id && !random(el.id)) out.push(`#${esc(el.id)}`);
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && v.length < 60 && !random(v)) out.push(`${tag}[${a}=${str(v)}]`);
  }
  // "Banner_reject__a8Xk2": the part before the made-up end stays.
  for (const c of el.classList) { const stem = c.match(/^([A-Za-z][A-Za-z-]{2,}(?:_[A-Za-z-]+)*_{1,2})[A-Za-z0-9_-]{4,8}$/)?.[1]; if (stem && random(c)) out.push(`${tag}[class*=${str(stem)}]`); }
  if (el.id && random(el.id)) { const stem = el.id.match(/^([A-Za-z]{4,}(?:[-_][A-Za-z]{3,})*[-_])(?=.*\d)/)?.[1]; if (stem && !random(stem)) out.push(`${tag}[id^=${str(stem)}]`); }
  if (el.getAttribute('role') && el.matches(DIALOG)) out.push(`[role=${el.getAttribute('role')}]`); else if (el.matches('dialog[open]')) out.push('dialog[open]');
  const own = [...el.classList].filter((c) => !random(c) && !/^(active|open|show|visible|is-|fade|in$|js-focus|hover)/i.test(c));
  const telling = own.filter((c) => /cookie|consent|gdpr|reject|refus|declin|deny|necess|essential|accept|agree|settings/i.test(c));
  for (const c of telling) out.push(`${tag}.${esc(c)}`);
  if (own.length > 1) out.push(tag + own.slice(0, 4).map((c) => `.${esc(c)}`).join(''));
  for (const c of own) if (!telling.includes(c)) out.push(`${tag}.${esc(c)}`);
  return out;
}
const nth = (el) => {
  const same = [...(el.parentNode?.children ?? [])].filter((x) => x.localName === el.localName);
  return same.length > 1 ? `${el.localName}:nth-of-type(${same.indexOf(el) + 1})` : el.localName;
};
// Selectors that find only this element in its own root (document or shadow root), the sturdiest first.
function within(el, root, few = 5) {
  const found = [];
  const add = (s) => { try { const all = root.querySelectorAll(s); if (all[0] === el && [...all].every((x) => x === el || !shown(x)) && !found.includes(s)) found.push(s); } catch { /* not a selector */ } };
  const own = parts(el);
  own.forEach(add);
  let path = nth(el);
  for (let up = el.parentElement, i = 0; up && up !== document.body && i < 8 && found.length < few + 3; up = up.parentElement, i++) {
    for (const p of parts(up).slice(0, 4)) {
      for (const o of own.slice(0, 3)) add(`${p} ${o}`);
      add(`${p} > ${path}`);
    }
    path = `${nth(up)} > ${path}`;
  }
  if (!found.length) {
    if (root === document) { let up = el, all = ''; for (; up && up !== document.body; up = up.parentElement) all = all ? `${nth(up)} > ${all}` : nth(up); add(`body > ${all}`); } else add(path);
  }
  return found.slice(0, few);
}
// [selector] or [host selector, …, selector]: autoconsent walks through open shadow roots with a list.
export function selectorsFor(el, label = '') {
  const root = el.getRootNode();
  if (root === document) {
    const out = within(el, document);
    const text = (el.textContent ?? '').replace(/[\s\u00a0]+/g, ' ').trim();
    // The words on the button: last, because another language breaks it.
    if (text && text.length < 60 && !(text.includes("'") && text.includes('"')) && /^(button|a|div|span|p|label|li)$/.test(el.localName)) {
      const q = text.includes("'") ? '"' : "'";
      const x = `//${el.localName}[normalize-space(${/\u00a0/.test(el.textContent) ? "translate(., '\u00a0', ' ')" : ''})=${q}${text}${q}]`;
      try { if (document.evaluate(`count(${x})`, document, null, 1).numberValue === 1) out.push(`xpath/${x}`); } catch { /* skip */ }
    }
    return out;
  }
  if (!root.host || root.mode === 'closed') return [];
  const hosts = selectorsFor(root.host).filter((s) => !String(s).startsWith('xpath'));
  return within(el, root, 3).flatMap((s) => hosts.slice(0, 3).map((h) => [...[h].flat(), s])).slice(0, 5);
}
// The same lookup autoconsent does (dom-actions.ts, querySelectorChain).
export function find(selector) {
  let at = [document];
  for (const s of [selector].flat()) {
    const from = at[0]?.shadowRoot ?? at[0];
    if (!from) return [];
    if (s.startsWith('xpath/')) {
      const r = document.evaluate(s.slice(6), from, null, 5, null);
      at = [];
      for (let n; (n = r.iterateNext());) at.push(n);
    } else at = [...from.querySelectorAll(s)];
  }
  return at;
}
const label = (el) => (deepText(el).trim() || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
const closedAbove = (el) => { for (let r = el.getRootNode(); r.host; r = r.host.getRootNode()) if (r.mode === 'closed') return true; return false; };
// inner: what the pointer would really hit, when that is not the button itself.
const innermost = (el) => { let at = el; while (at.childElementCount === 1 && label(at.firstElementChild) === label(el) && at.firstElementChild instanceof HTMLElement) at = at.firstElementChild; return at === el ? null : at; };
const button = (el, kind) => ({ label: label(el), kind, selectors: selectorsFor(el), closed: closedAbove(el), inner: innermost(el) ? selectorsFor(innermost(el)) : [] });

// Any box laid over the page (or in its flow) that speaks of cookies: the loose look, so "no banner" is not said lightly.
function traces() {
  const out = [], told = [];
  for (const el of boxes()) {
    if (told.some((x) => el.contains(x) || shadowOf(el)?.contains(x))) continue; // around one that is already told
    const t = deepText(el).replace(/\s+/g, ' ').trim();
    if (t.length > 20 && t.length < 6000 && (COOKIE.test(norm(t)) || PRIVACY.test(norm(t)))) { out.push(t.slice(0, 200)); told.push(el); }
  }
  for (const el of document.querySelectorAll('body *')) {
    if (out.length > 4) break;
    if (el.childElementCount > 12 || !/cookie|consent|gdpr/i.test(`${el.id} ${el.getAttribute('class') ?? ''}`) || !onScreen(el)) continue;
    const t = deepText(el).replace(/\s+/g, ' ').trim();
    if (t.length > 20 && COOKIE.test(norm(t)) && controls(el).some((b) => ['accept', 'reject', 'settings'].includes(b.kind)) && !out.some((o) => o.startsWith(t.slice(0, 40)))) out.push(t.slice(0, 200));
  }
  return out;
}

// Switches drawn without a role: what says they are on is an attribute of their own (data-active="true").
const STATE = /^(data-(active|checked|selected|on|enabled|state|value|toggled)|toggle_selected|selected|checked)$/i;
const STATES = /^(true|false|on|off|checked|unchecked|0|1|active|inactive)$/i;
const isOnValue = (v) => /^(true|on|checked|1|active)$/i.test(v);
const rowText = (el) => { let up = el; for (let i = 0; up && i < 4; i++, up = parentOf(up)) { const t = deepText(up).replace(/\s+/g, ' ').trim(); if (t.length > 4 && norm(t).trim().split(' ').length > 1 || t.length > 9) return norm(t.slice(0, 400)); } return ''; };
const necessaryRow = (t) => W.NECESSARY.test(t) && !W.OPTIONAL.test(t) && !/ (?:analy|statist|marketing|reklam|advert|werb|annonc|personal|social)/.test(t);
function drawn(box) {
  const out = [];
  for (const el of deepAll(box)) {
    if (el.matches('input,option,select,[role=switch],[role=checkbox],[role=tab],[aria-pressed]') || !shown(el) || el.querySelector('input,[role=switch]') || el.closest('[aria-disabled=true],[disabled]')) continue;
    const a = [...el.attributes].find((x) => STATE.test(x.name) && STATES.test(x.value));
    if (!a || getComputedStyle(el).cursor !== 'pointer' && !el.matches('button,a,[onclick]') || deepText(el).trim().length > 25) continue;
    if (!necessaryRow(rowText(el))) out.push({ el, on: isOnValue(a.value), state: `[${CSS.escape(a.name)}=${str(a.value)}]` });
  }
  return out;
}
// Radio buttons for levels ("only functional", "also statistics", "everything"): the lowest one.
const LOWEST = / (?:funct\p{L}*|funkt\p{L}*|funkc\p{L}*|basis|basic|minim\p{L}*|noodzak\p{L}*|notwend\p{L}*|necess\p{L}*|nezbytn\p{L}*|strikt?|strict\p{L}*|essen\p{L}*|level 1|niveau 1) /u;
const HIGHER = / (?:analy\p{L}*|statist\p{L}*|marketing|advert\p{L}*|social\p{L}*|personal\p{L}*|all\p{L}*|optim\p{L}*|tracking|reklam\p{L}*) /u;
function lowest(box) {
  const groups = new Map();
  for (const el of deepAll(box)) if (el.matches('input[type=radio]') && !el.disabled) groups.set(el.name || 'radio', [...(groups.get(el.name || 'radio') ?? []), el]);
  const out = [];
  for (const g of groups.values()) {
    const text = (r) => norm(r.labels?.[0] ? deepText(r.labels[0]) : r.getAttribute('aria-label') ?? '');
    const low = g.filter((r) => LOWEST.test(text(r)) && !HIGHER.test(text(r)));
    if (low.length !== 1) return null;
    out.push(low[0]);
  }
  return out.length ? out : null;
}
// Every switch of a box that this reader can set, or null when one of them cannot be read.
function settable(box) {
  const t = toggles(box), more = drawn(box), radios = t.unsure && !t.choose.length ? lowest(box) : null;
  const all = [...switchesOf({ list: t.list, choose: radios ?? t.choose }), ...more.map((d) => ({ selectors: selectorsFor(d.el), label: label(d.el), type: 'drawn', state: d.on ? d.state : `${d.state.replace(/=.*$/, '')}=${str(({ false: 'true', off: 'on', 0: '1', unchecked: 'checked', inactive: 'active' })[d.state.match(/"(.*)"/)?.[1]?.toLowerCase()] ?? 'true')}]`, choose: false }))];
  return { all, sure: !t.unsure || !!radios || more.length > 0 };
}
const switchesOf = (t) => [...t.list, ...t.choose].map((el) => ({ selectors: selectorsFor(el), label: el.matches('input') ? '' : label(el), type: el.matches('input') ? 'input' : el.hasAttribute('aria-checked') ? 'checked' : 'pressed', choose: t.choose.includes(el) }));
// What this frame shows. layer 2: after the banner's settings were opened.
export function look(layer = 1) {
  let d = decide(layer, layer === 2 ? globalThis.__dlBox ?? null : null);
  // A button without a word on it, or the name of a group, is no answer.
  if (d.act && (!label(d.el) || d.act === 'reject' && isName(d.el))) d = { ...d, act: null, why: 'a name, not a button' };
  const out = { act: d.act, why: d.why ?? '', url: location.href, traces: traces(), wall: /wall|price/.test(d.why ?? '') && suspects().some((s) => W.isWallText(s.text, norm(s.text)) || W.hasPrice(s.text)) && walls() };
  if (!d.act) {
    if (layer === 2) { const g = groups(); if (g) return { ...out, ...g }; }
    const tries = /wall|price/.test(out.why) ? [] : guesses(layer);
    return { ...out, controls: loose(), ...(tries.length && { act: 'guess', text: tries[0].text, buttons: tries[0].buttons, box: null, toggles: null, roles: tries[0].roles, refuse: tries[0].refuse, accept: tries[0].accept, tries }) };
  }
  if (layer === 1) globalThis.__dlBox = d.box;
  if (layer === 2) { const g = groups(d.act === 'reject' ? d.el : null); if (g) return { ...out, ...g }; }
  const buttons = controls(d.box);
  const others = buttons.filter((b) => b.el !== d.el && !['reject', 'nec', 'no', 'settings'].includes(b.kind) && !b.leaves);
  // The other answer, for the comparison: the button that says "accept", or the only other one there is.
  const yes = others.filter((b) => b.kind === 'accept');
  const all = yes.filter((b) => /\p{L}/u.test(b.label)).sort((a, b) => Number(/all|vse|alle|tout|tutt|tod|wszystk|vsetk/i.test(norm(b.label))) - Number(/all|vse|alle|tout|tutt|tod|wszystk|vsetk/i.test(norm(a.label))))[0]
    ?? (others.length === 1 ? others[0] : null);
  const t = d.act === 'save' ? toggles(d.box) : null;
  return { ...out, text: deepText(d.box).replace(/\s+/g, ' ').trim().slice(0, 1500), refuse: button(d.el, d.act === 'save' ? 'save' : classify(label(d.el))),
    accept: all && button(all.el, 'accept'), buttons: buttons.map((b) => `${b.label} [${b.kind}]`).slice(0, 12), box: selectorsFor(d.box)[0] ?? null, roles: pressables(d.box).map((b) => b.role),
    toggles: t && switchesOf(t), first: layer === 1 && d.act === 'settings' ? ahead(d.box, all) : null, after: layer === 1 && d.act !== 'settings' ? behind(d.box, all) : null };
}
// When the first screen's refusal does nothing: the settings, if there are any.
function behind(box, yes) {
  const buttons = pressables(box), roles = buttons.map((b) => b.role);
  if (roles.includes('never')) return null;
  const out = buttons.filter((b) => b.role === 'set').slice(0, 1).map((b) => ({ act: 'settings', refuse: button(b.el, 'set'), accept: yes && button(yes.el, 'accept'), roles, toggles: null }));
  return out.length ? out : null;
}
// Everything the open settings offer that could be a refusal, the likeliest first: its own refusal, all groups forbidden,
// every switch off and saved, and a button that is only called "necessary". The proof decides.
export function ways() {
  const out = [], d = decide(2, globalThis.__dlBox ?? null);
  const add = (act, el, accept, toggles, buttons) => { const b = button(el, act); if (b.label && b.selectors.length && !out.some((x) => x.act === act && x.refuse.label === b.label)) out.push({ act, refuse: b, accept: accept && button(accept, 'accept'), toggles, buttons }); };
  const all = suspects(), panel = around();
  if (panel && panel !== globalThis.__dlBefore && !all.some((x) => x.el === panel)) { const buttons = pressables(panel); all.push({ el: panel, buttons, roles: buttons.map((b) => b.role), no: buttons.some((b) => b.role === 'never') || deepAll(panel).some((e) => e.matches(FIELDS) && shown(e)) }); }
  const usable = all.filter((x) => !x.no);
  const plain = d.act === 'reject' && label(d.el) && !isName(d.el) && classify(label(d.el)) !== 'nec' ? d : null;
  const accept = (x) => x.buttons.find((b) => b.role === 'yes')?.el ?? null;
  if (plain) add('reject', d.el, usable.map(accept).find(Boolean) ?? null, null);
  const g = groups(plain?.el ?? null);
  if (g) out.push({ act: 'save', refuse: g.refuse, accept: g.accept, toggles: g.toggles });
  for (const x of usable) {
    const t = settable(x.el), yes = accept(x);
    const saves = x.buttons.filter((b) => b.role === 'save').map((b) => b.el);
    if (d.act === 'save' && x.el.contains(d.el) && !saves.includes(d.el)) saves.unshift(d.el);
    if (t.all.length) for (const el of saves.slice(0, 2)) add('save', el, yes, t.all);
    // "Accept" under switches saves what they say; so may the only button there is.
    if (t.all.length && !saves.length) for (const b of x.buttons.filter((y) => ['yes', 'unknown'].includes(y.role)).slice(0, 1)) add('save', b.el, null, t.all);
    if (!t.all.length) for (const el of saves.slice(0, 1)) add('save', el, yes, null);
  }
  for (const x of usable) for (const b of x.buttons.filter((y) => y.role === 'no')) add('reject', b.el, accept(x), null);
  return out.slice(0, 4);
}
// The panel that holds the switches and a button to save them, when nothing in it speaks of cookies.
function around() {
  const first = deepAll(document).find((e) => (e.matches(SWITCH) || [...e.attributes].some((x) => /^(data-active|data-checked|toggle_selected)$/.test(x.name))) && !e.closest('header,nav,form[role=search]') && [e, parentOf(e), e.labels?.[0]].some((x) => x && x.nodeType === 1 && shown(x) && onScreen(x)));
  for (let up = first && parentOf(first), i = 0; up && up !== document.body && i < 14; up = parentOf(up), i++) if (pressables(up).some((b) => b.role === 'save')) return up;
  return null;
}
// A form with switches that was there before the settings were opened (a shop's filters) is not theirs.
export const before = () => { globalThis.__dlBefore = around(); };
// How often each selector finds something on the screen now.
export const present = (selectors) => selectors.map((x) => { try { return find(x).filter(shown).length; } catch { return 0; } });
// The extension would open the settings. A refusal the first screen itself seems to offer is tried before that.
function ahead(box, yes) {
  const buttons = pressables(box), roles = buttons.map((b) => b.role);
  if (roles.includes('never')) return null;
  const more = (b, act) => ({ act, refuse: button(b.el, b.role), accept: yes && button(yes.el, 'accept'), roles, toggles: null });
  const out = [...buttons.filter((b) => b.role === 'no').map((b) => more(b, 'reject')), ...buttons.filter((b) => b.role === 'here').map((b) => more(b, 'settings'))].filter((x) => x.refuse.label && x.refuse.selectors.length).slice(0, 2);
  return out.length ? out : null;
}
// Settings with an "allow" and a "forbid" button for each group, and one that saves: all forbidden, then saved.
const FORBID = / (?:zakaz\p{L}*|nepovol\p{L}*|vypn\p{L}*|odmit\p{L}*|off|deny|denied|disable[d]?|disallow\p{L}*|forbid|reject|refuse|block|decline|no|ne|nein|non|nee|aus|uit|ablehnen|verbieten|deaktivieren|weigeren|refuser|interdire) /u;
const PERMIT = / (?:povol\p{L}*|zapn\p{L}*|on|allow\p{L}*|enable[d]?|permit|accept|yes|ano|ja|oui|an|aan|erlauben|akzeptieren|aktivieren|toestaan|autoriser|accepter) /u;
function groups(refusal = null) {
  for (const { el, text, buttons, no } of suspects()) {
    if (no) continue;
    const saves = buttons.filter((b) => b.role === 'save');
    const off = buttons.filter((b) => b.role !== 'save' && !b.leaves && b.label.length < 20 && FORBID.test(norm(b.label)));
    const on = buttons.filter((b) => b.role !== 'save' && !b.leaves && b.label.length < 20 && PERMIT.test(norm(b.label)) && !FORBID.test(norm(b.label)));
    // Every group has both, side by side.
    const paired = off.length > 0 && off.every((b) => { const row = parentOf(b.el); return row && on.filter((o) => row.contains(o.el)).length === 1 && off.filter((o) => row.contains(o.el)).length === 1; });
    if (saves.length !== 1 || !paired || toggles(el).count || refusal && !off.some((b) => b.el === refusal)) continue;
    const yes = buttons.find((b) => b.role === 'yes' && !on.includes(b));
    return { act: 'save', text: text.slice(0, 1500), refuse: button(saves[0].el, 'save'), accept: yes ? button(yes.el, 'accept') : null, buttons: buttons.map((b) => `${b.label} [${b.role}?]`).slice(0, 12), roles: buttons.map((b) => b.role), box: null,
      toggles: off.map((b) => ({ selectors: selectorsFor(b.el), label: label(b.el), type: 'pressed', choose: true })) };
  }
  return null;
}
// Every one of these switches on (for the visitor who accepts). -> how many are on now
export function turnOn(selectors) {
  let on = 0;
  for (const s of selectors) for (const el of find(s)) {
    const own = [...el.attributes].find((x) => STATE.test(x.name) && STATES.test(x.value) && !el.matches('input,[aria-checked],[aria-pressed]'))?.name;
    const is = () => (own ? isOnValue(el.getAttribute(own) ?? '') : el.matches('input') ? el.checked : (el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed')) === 'true');
    if (el.matches('input[type=radio]')) { const other = [...document.getElementsByName(el.name)].filter((r) => r !== el).at(-1); if (other && !other.checked) other.click(); on++; continue; }
    if (!is()) el.click();
    if (is()) on++;
  }
  return on;
}
// ---- a banner the reader is not certain of ----
// The extension leaves these alone. Here somebody reported the site, the press happens in a profile that is thrown away,
// and the proof decides afterwards. Never anything that could buy, sign in, send or delete.
const NO_HINT = /reject|declin|deny|refus|necess|essential|opt[-_]?out|disagree|required[-_]?only|only[-_]?(req|nec|tech)|odmit/i;
const YES_HINT = /accept|agree|allow|approve|enable[-_]?all|souhlas|prijm/i;
const SET_HINT = /setting|prefer|custom|manage|options|nastaven/i;
const NEVER = /buy|purchas|order|checkout|cart|basket|kosik|koupit|objedn|\bpay|zaplat|platb|subscri|predplat|donat|log ?in|sign ?(in|up)|prihlas|regist|download|install|delet|remove|smaz|send|odesl|submit order|call|book|rezerv/i;
// "You can refuse them here": the link's own word says nothing, its sentence does.
const HERE = /^ (?:zde|tu|tady|here|hier|ici|aqui|qui) $/;
// "If you want only necessary cookies, click here": as good as "refuse here".
const ONLY_NEEDED = / (?:nur|only|just|pouze|jen|len|uniquement|seulement|solo|solamente|alleen|kun|bara|endast|tylko) (?:\p{L}+ ){0,3}(?:notwendig|essen[tz]iel|necess|essential|required|nezbyt|nutn|nevyhnut|noodzakelijk|nodvendig|nodvandig|niezbedn)/u;
const pointsAtNo = (el) => {
  const t = norm(deepText(parentOf(el) ?? el)), at = t.indexOf(norm(label(el))), near = t.slice(Math.max(0, at - 90), at + 40);
  return HERE.test(norm(label(el))) && (near.replace(W.REJECT, '') !== near || ONLY_NEEDED.test(near));
};
// "Necessary cookies" as a tab, a heading, a row that opens, or the text beside a switch: the group's name, no answer.
const SWITCH = 'input[type=checkbox],input[type=radio],[role=switch],[role=checkbox],[aria-pressed]';
function isName(el) {
  if (el.matches('[role=tab],[aria-expanded],[aria-selected],summary,label,h1,h2,h3,h4,h5,h6') || el.closest('summary,label,h1,h2,h3,h4,h5,h6,[role=tab],[role=heading],[role=tablist]')) return true;
  if ([...el.attributes].some((x) => STATE.test(x.name) && STATES.test(x.value))) return true;
  for (let up = parentOf(el), i = 0; up && up.nodeType === 1 && i < 3; up = parentOf(up), i++) {
    const n = up.querySelectorAll(SWITCH).length + [...up.querySelectorAll('*')].filter((x) => x !== el && [...x.attributes].some((y) => STATE.test(y.name) && STATES.test(y.value))).length;
    if (n) return n === 1 && [...up.querySelectorAll('button,a,[role=button],input[type=submit]')].every((x) => x === el || x.contains(el) || x.matches(SWITCH) || [...x.attributes].some((y) => STATE.test(y.name))) && deepText(up).trim().length < 400;
  }
  return false;
}
const attrs = (el) => `${el.id} ${[...el.attributes].filter((a) => /^(class|name|value|onclick|aria-label|data-)/.test(a.name)).map((a) => a.value).join(' ')}`.slice(0, 600);
// Also what looks pressable but is no button: text under a pointer.
function pressables(box) {
  const all = deepAll(box);
  const found = controls(box, all);
  for (const el of all) {
    if (el.childElementCount > 2 || !shown(el) || found.some((b) => b.el === el || b.el.contains(el) || el.contains(b.el))) continue;
    const t = label(el);
    if (t.length < 2 || t.length > 40 || getComputedStyle(el).cursor !== 'pointer' || el.closest('a[href],label')) continue;
    if (parentOf(el) && parentOf(el) !== box && getComputedStyle(parentOf(el)).cursor === 'pointer') continue;
    found.push({ el, label: t, kind: classify(t), leaves: false });
  }
  return found.map((b) => {
    const own = attrs(b.el), said = norm(b.label);
    const form = b.el.closest('form')?.getAttribute('action') ?? '';
    const never = b.kind === 'pay' || NEVER.test(said) || NEVER.test(own.replace(/([a-z])([A-Z])/g, '$1 $2')) || W.PAY.test(said) || NEVER.test(form);
    const role = never ? 'never' : b.leaves ? 'leaves' : pointsAtNo(b.el) ? 'here' : { reject: 'no', nec: 'no', no: 'no', accept: 'yes', settings: 'set', save: 'save', close: 'close' }[b.kind]
      ?? (W.LOOK.test(said) ? 'set' : W.OTHER.test(said) || W.DOCUMENT.test(said) || W.ANSWERS_OTHER.test(said) ? 'other' : NO_HINT.test(own) ? 'no' : SET_HINT.test(own) ? 'set' : YES_HINT.test(own) ? 'yes' : b.el.matches('button,input,[role=button]') ? 'unknown' : 'other');
    return { ...b, role: ['no', 'yes', 'unknown'].includes(role) && isName(b.el) ? 'name' : role };
  });
}
const FIELDS = 'input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=password],input[type=number],textarea';
// Boxes that could be a consent banner, with what each of their buttons seems to do.
function suspects() {
  const out = [];
  for (const c of candidates()) {
    const text = deepText(c.el).replace(/\s+/g, ' ').trim(), t = norm(text);
    if (text.length < 12 || text.length > 6000 || out.some((x) => c.el.contains(x.el) && x.roles.length >= pressables(c.el).length)) continue;
    const topic = COOKIE.test(t) || PRIVACY.test(t) && !c.plain || c.named && !c.plain;
    if (c.plain && !COOKIE.test(t)) continue;
    const buttons = pressables(c.el), roles = buttons.map((b) => b.role);
    const form = roles.includes('yes') && (roles.includes('set') || roles.includes('no'));
    if (!buttons.length || !topic && !form) continue;
    const no = W.isWallText(text, t) || W.hasPrice(text) || /wall|price/.test(read(c.el, { plain: c.plain, isNamed: c.named }).why ?? '') || roles.includes('never') || deepAll(c.el).some((e) => e.matches(FIELDS) && shown(e));
    out.push({ el: c.el, text, topic, buttons, roles, no });
  }
  return out;
}
function guesses(layer) {
  const out = [];
  const every = suspects();
  for (const { el, text, topic, buttons, no } of every) {
    if (no) continue;
    const of = (r) => buttons.filter((b) => b.role === r);
    const yes = of('yes').sort((a, b) => Number(W.ALL.test(norm(b.label))) - Number(W.ALL.test(norm(a.label))))[0];
    const unknown = topic ? of('unknown') : [];
    const add = (act, b, accept) => { if (b.label && !out.some((x) => x.el === b.el && x.act === act)) out.push({ el: b.el, act, box: el, text: text.slice(0, 1500), b, accept, roles: buttons.map((x) => x.role), buttons: buttons.map((x) => `${x.label} [${x.role}?]`).slice(0, 12) }); };
    for (const b of of('no')) add('reject', b, yes ?? (unknown.length === 1 ? unknown[0] : null));
    // The settings are open: saving with every switch off, when each switch can be read.
    if (layer === 2) { const t = toggles(el); if (t.count && !t.unsure) for (const b of of('save')) { add('save', b, yes); out.at(-1).toggles = switchesOf(t); } continue; }
    const t = settable(el);
    if (t.all.length && t.sure) for (const b of of('save').slice(0, 1)) { add('save', b, yes); if (out.at(-1)?.b === b) out.at(-1).toggles = t.all; }
    // Levels to choose from and one button: that button saves.
    if (t.all.some((x) => x.choose) && !of('save').length && buttons.filter((b) => ['yes', 'unknown'].includes(b.role)).length === 1) { const b = buttons.find((x) => ['yes', 'unknown'].includes(x.role)); add('save', b, null); if (out.at(-1)?.b === b) out.at(-1).toggles = t.all; }
    if (yes) { if (unknown.length < 3) for (const b of unknown) add('reject', b, yes); }
    // Two buttons in words we do not know: either could be the no; the stored choice tells which.
    else if (unknown.length === 2 && !of('no').length) { add('reject', unknown[1], unknown[0]); add('reject', unknown[0], unknown[1]); }
    // The sentence can be a box of its own, the "accept" beside it.
    const beside = of('here').length && !yes ? every.find((x) => x.el !== el && !x.no && x.el.contains(el) && x.buttons.some((b) => b.role === 'yes'))?.buttons.find((b) => b.role === 'yes') : null;
    for (const b of of('here')) { add('settings', b, yes ?? beside ?? null); add('reject', b, yes ?? beside ?? null); } // it opens the question proper, or is the refusal
    for (const b of of('set')) add('settings', b, yes ?? (unknown.length === 1 ? unknown[0] : null));
    if (yes && unknown.length === 1 && !of('no').length && !of('set').length) add('settings', unknown[0], yes); // or it opens the choices
  }
  const order = (x) => (x.b.role === 'here' ? 0.5 : x.b.role === 'no' || x.act === 'save' ? 0 : x.act === 'settings' ? 1 : 2);
  out.sort((a, b) => order(a) - order(b));
  if (layer === 1 && out[0]) globalThis.__dlBox = out[0].box;
  return out.slice(0, 4).map((x) => ({ act: x.act, text: x.text, refuse: button(x.el, x.b.role), accept: x.accept && button(x.accept.el, 'accept'), buttons: x.buttons, roles: x.roles, toggles: x.toggles ?? null }));
}
// What a banner without a way to refuse has instead: evidence for "nothing to refuse", or a reason not to say it.
function loose() {
  const out = suspects().filter((s) => s.topic || s.roles.includes('set'));
  if (!out.length) return null;
  const s = out.find((x) => x.roles.includes('yes')) ?? out[0];
  const away = s.buttons.filter((b) => b.role === 'leaves' && (W.SETTINGS.test(norm(b.label)) || b.kind === 'reject') && !W.LOOK.test(norm(b.label)) && !W.DOCUMENT.test(norm(b.label)));
  return { text: s.text.slice(0, 1500), roles: s.roles, buttons: s.buttons.map((b) => `${b.label} [${b.kind}]`).slice(0, 12), away: away.map((b) => b.label), switches: toggles(s.el).count, only: s.roles.includes('yes') && s.roles.every((r) => ['yes', 'close', 'leaves'].includes(r)) && !away.length && !toggles(s.el).count };
}
// After the settings were opened: is there anything on the screen that could refuse?
export function opened() {
  const s = suspects();
  return { text: s.map((x) => x.text).join(' | ').slice(0, 3000), roles: s.flatMap((x) => x.roles), switches: s.reduce((n, x) => n + toggles(x.el).count, 0), buttons: [...new Set(s.flatMap((x) => x.buttons.map((b) => b.label)))].slice(0, 12), url: location.href };
}
// What a consent tool's own cookie allows, read by the extension's own reader.
export const known = () => optionalGranted();
// Really there for the visitor, as a picture would show it: not see-through, not cut off by a box of no height, not moved
// off the screen, not behind the page. Another box laid over it (a newsletter) does not take it away.
export function reachable(el) {
  if (!shown(el) && el.localName !== 'iframe') return false;
  const r = el.getBoundingClientRect();
  let box = { l: r.left, t: r.top, r: r.right, b: r.bottom }, seeThrough = 1, fixed = false, inert = false, cut = true, scrolls = false;
  for (let up = el; up && up.nodeType === 1; up = parentOf(up)) {
    const c = getComputedStyle(up);
    seeThrough *= Number(c.opacity) * Number(/opacity\(([\d.]+)\)/.exec(c.filter)?.[1] ?? 1);
    inert ||= up.hasAttribute('inert');
    // A fixed box is laid out against the window (or a moved box around it): only from there on it is cut again.
    if (!cut && (c.transform !== 'none' || c.filter !== 'none' || c.perspective !== 'none' || /paint|strict|content/.test(c.contain))) { cut = true; fixed = false; }
    if (cut && up !== el && up !== document.body && up !== document.documentElement && c.overflow !== 'visible' && c.display !== 'contents' && c.display !== 'inline') {
      const o = up.getBoundingClientRect();
      // In a list that scrolls, what is further down counts as there.
      if (/auto|scroll/.test(c.overflowY) && up.scrollHeight > up.clientHeight + 2 && o.height > 30) { scrolls = true; box = { l: Math.max(box.l, o.left), t: o.top, r: Math.min(box.r, o.right), b: o.bottom }; } else box = { l: Math.max(box.l, o.left), t: Math.max(box.t, o.top), r: Math.min(box.r, o.right), b: Math.min(box.b, o.bottom) };
    }
    if (c.position === 'fixed') { cut = false; fixed = true; }
  }
  const size = () => box.r - box.l >= 3 && box.b - box.t >= 3;
  if (seeThrough < 0.1 || !size()) return false;
  // Below the fold of a page that scrolls is there; a fixed box outside the window, or one left of the page, is not.
  const page = document.scrollingElement ?? document.documentElement;
  if (!fixed && (box.t >= innerHeight || box.b <= 0)) return box.b + scrollY > 0 && box.t + scrollY < page.scrollHeight && box.r > 0 && box.l < innerWidth && getComputedStyle(page).overflowY !== 'hidden' && getComputedStyle(document.body).overflowY !== 'hidden';
  box = { l: Math.max(box.l, 0), t: Math.max(box.t, 0), r: Math.min(box.r, innerWidth), b: Math.min(box.b, innerHeight) };
  if (!size()) return false;
  // Nothing under the pointer is found in an inert box, though it may be seen.
  return inert || scrolls || [0.5, 0.2, 0.8].some((k) => inView(el, box.l + (box.r - box.l) * k, (box.t + box.b) / 2));
}
const HITTABLE = new CSSStyleSheet();
HITTABLE.replaceSync('*{pointer-events:auto!important}');
function inView(el, x, y) {
  const root = el.getRootNode(), roots = root === document ? [document] : [document, root], had = roots.map((q) => q.adoptedStyleSheets);
  try {
    for (const q of roots) q.adoptedStyleSheets = [...q.adoptedStyleSheets, HITTABLE];
    const host = root === document ? el : (() => { let h = el; while (h.getRootNode() !== document) h = h.getRootNode().host; return h; })();
    const pile = document.elementsFromPoint(x, y), at = pile.findIndex((h) => h === host || host.contains(h));
    if (at < 0) return host !== el && getComputedStyle(host).display === 'contents';
    if (host !== el && !root.elementsFromPoint(x, y).some((h) => h === el || el.contains(h))) return false;
    // What lies over it and lets nothing through: another box is a popup, anything else is the page.
    return pile.slice(0, at).every((h) => h.contains(host) || !solid(h) || !coversAsPage(h));
  } finally { roots.forEach((q, i) => { q.adoptedStyleSheets = had[i]; }); }
}
function solid(el) {
  const c = getComputedStyle(el);
  let through = 1;
  for (let up = el; up; up = parentOf(up)) through *= Number(getComputedStyle(up).opacity);
  const alpha = c.backgroundColor === 'transparent' ? 0 : Number(/^rgba\(.*,\s*([\d.]+)\)$/.exec(c.backgroundColor)?.[1] ?? 1);
  return through > 0.9 && (alpha > 0.9 || /url\(/.test(c.backgroundImage) || /^(img|video|canvas)$/.test(el.localName));
}
function coversAsPage(el) {
  for (let up = el; up && up !== document.body; up = parentOf(up)) if (floating(up)) { const own = up.innerText?.length ?? 0; return own > 800 && own > document.body.innerText.length * 0.5; }
  return true;
}
// Where a real mouse would press (for the visitor who accepts).
export const middle = (selector) => { const el = find(selector)[0], r = el?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };
// The page itself, not a box on it.
const holdsPage = (el) => !el.matches(DIALOG) && (!!el.querySelector('main,[role=main],nav') || (el.innerText?.length ?? 0) > (el.querySelector('header,footer,h1') ? 3000 : 6000));
function laidOver(el) {
  if (window !== window.top) return true; // the frame is looked at from outside (page.mjs, frameThere)
  for (let up = el; up && up !== document.body; up = parentOf(up)) if (floating(up)) return !holdsPage(up);
  // A bar in the page's flow, at its very start or end, that speaks of cookies.
  const last = [...document.body.children].filter(shown).at(-1), r = el.getBoundingClientRect();
  return !holdsPage(el) && r.height < innerHeight * 0.6 && COOKIE.test(norm(deepText(el))) && [document.body.firstElementChild, last].some((x) => x === el || x?.contains(el) && !holdsPage(x));
}
// A refusal answered with "agree or pay": laid over the page, or a page that is nothing else.
function walls() {
  return candidates().some((c) => {
    const text = deepText(c.el), t = norm(text);
    if (text.length > 9000 || read(c.el, { plain: c.plain, isNamed: c.named }).why !== 'wall' || !W.wallTopic(t)) return false;
    if (!pressables(c.el).some((b) => (b.role === 'yes' || b.kind === 'accept') && reachable(b.el))) return false;
    if (laidOver(c.el)) return true;
    // In the page's flow it has to speak of cookies itself, not only link to the policy, and be most of what there is.
    const links = [...c.el.querySelectorAll('a')].reduce((left, x) => left.replace(x.innerText || '\0', ' '), text);
    return COOKIE.test(norm(links)) && text.length > document.body.innerText.length * 0.6;
  });
}
// Is the banner (or another one laid over the page) on the screen, still waiting for an answer? sig: the first words of the banner and the
// refusal's label. "You refused. Change settings" is a note, and a lone way to the settings no question.
export function seen(sig, deep = false) {
  const start = norm(sig.text).slice(0, 60), told = start.trim().length > 15;
  // Its words are on the screen too: a "cookie settings" button that stays on the page is no banner, though the words are still in the page.
  const words = (box) => deepAll(box).some((el) => {
    if (/^(script|style|button|a|input|label)$/.test(el.localName) || label(el) === sig.label) return false;
    const t = norm([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ')).trim();
    return t.length > 5 && (start.includes(t.slice(0, 25)) || t.length > 15 && t.includes(start.trim().slice(0, 25))) && reachable(el);
  });
  const waiting = (box) => pressables(box).filter((b) => ['yes', 'no', 'save', 'unknown'].includes(b.role) || b.label === sig.label);
  const asks = (box) => {
    if (!box) return false;
    const all = waiting(box), there = all.filter((b) => reachable(b.el));
    if (there.some((b) => b.label !== sig.label || ['yes', 'no', 'save'].includes(b.role))) return true;
    // Only the way to the settings, or no button at all, in view: then the words decide (a banner moved half off the screen).
    return (all.length > 0 || !!sig.label && deepText(box).includes(sig.label)) && (told && words(box) || there.length > 0 && deepText(box).replace(/\s+/g, ' ').trim().length > sig.label.length + 40 && !told);
  };
  // The page has boxes of its own that ask or sell (a shop, a log-in form, "support us"). Only the banner from before counts, or
  // something laid over the page that asks about cookies or wants money instead of a yes.
  const before = (box) => told && norm(deepText(box)).slice(0, 20000).includes(start) || !!sig.label && pressables(box).some((b) => b.label === sig.label && reachable(b.el));
  const ours = (box) => !!box && (before(box) || laidOver(box));
  const d = decide();
  if (d.act && ours(d.box) && asks(d.box)) return true;
  if (deep) { const e = decide(2); if (e.act && ours(e.box) && asks(e.box)) return true; }
  if (d.why === 'wall' && walls()) return true;
  // Another question about cookies laid over the page, with a yes and something else to choose.
  for (const el of boxes()) {
    if (!laidOver(el) || !COOKIE.test(norm(deepText(el)).slice(0, 6000))) continue;
    const roles = pressables(el).filter((b) => reachable(b.el)).map((b) => b.role);
    if (roles.includes('yes') && roles.some((x) => ['no', 'set', 'save'].includes(x))) return true;
  }
  for (const el of boxes()) if (told && norm(deepText(el)).slice(0, 20000).includes(start) && asks(el)) return true;
  return told && !!sig.label && deepAll(document).some((el) => el.childElementCount < 3 && el.textContent.length < 90 && el.localName !== 'script' && label(el) === sig.label && reachable(el)
    && (() => { for (let up = parentOf(el), i = 0; up && i < 6; up = parentOf(up), i++) if (norm(deepText(up)).includes(start)) return words(up); return false; })());
}
// The page itself: did the answer leave it usable?
export function health() {
  const locked = (el) => getComputedStyle(el).overflowY === 'hidden';
  let cover = document.elementFromPoint(innerWidth / 2, innerHeight / 2), covered = false;
  for (; cover && cover !== document.body && cover !== document.documentElement; cover = parentOf(cover)) {
    const r = cover.getBoundingClientRect();
    if (floating(cover) && r.width > innerWidth * 0.95 && r.height > innerHeight * 0.95 && deepText(cover).trim().length < 30) covered = true;
  }
  return { locked: locked(document.documentElement) || locked(document.body), covered, text: document.body.innerText.length, path: location.pathname, host: location.hostname };
}
export function pageFacts() {
  const words = `${document.title} ${document.body?.innerText.slice(0, 3000) ?? ''}`;
  const captcha = [...document.querySelectorAll('iframe')].some((f) => /captcha|challenges\.cloudflare|datadome|turnstile|arkose/i.test(f.src) && onScreen(f) && f.getBoundingClientRect().height > 60);
  // A map or a picture that fills a good part of the window: a page with few words, not an empty one.
  const picture = [...document.querySelectorAll('canvas,img,video,svg')].some((x) => { const r = x.getBoundingClientRect(), w = Math.min(r.right, innerWidth) - Math.max(r.left, 0), h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); return w > 0 && h > 0 && w * h > innerWidth * innerHeight * 0.3 && reachable(x) && (x.localName !== 'img' || x.naturalWidth > 200); });
  return { words, captcha, picture, controls: [...document.querySelectorAll('button,a[href],input,select,[role=button]')].filter((x) => shown(x) && onScreen(x)).length, text: (document.body?.innerText ?? '').trim().length, links: document.querySelectorAll('a[href]').length, password: [...document.querySelectorAll('input[type=password]')].some(shown), host: location.hostname };
}
// "Accept (324 partners)": numbers may change between visits.
const plainLabel = (t) => t.replace(/\d+/g, '0');
export const matches = (selector, wanted) => { const f = find(selector); return !!f[0] && shown(f[0]) && f.filter(shown).length === 1 && (!wanted || plainLabel(label(f[0])) === plainLabel(wanted)); };
export const press = (selector) => { const f = find(selector); f[0]?.click(); return f.length; };
export { label, shadowOf };

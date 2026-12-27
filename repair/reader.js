// Bundled by page.mjs and put into every frame of a visited page (never into the extension). It reads the banner with
// the general refuser's own reader and writes down how a rule would find its buttons. It presses nothing.
import { classify, controls, decide, read, toggles } from '../extension/consent/general-decide.js';
import { candidates, deepAll, deepText, floating, onScreen, parentOf, shadowOf, shown } from '../extension/consent/general-find.js';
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
  const add = (s) => { try { const all = root.querySelectorAll(s); if (all.length === 1 && all[0] === el && !found.includes(s)) found.push(s); } catch { /* not a selector */ } };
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
  if (root !== document && !found.length) add(path);
  return found.slice(0, few);
}
// [selector] or [host selector, …, selector]: autoconsent walks through open shadow roots with a list.
export function selectorsFor(el, label = '') {
  const root = el.getRootNode();
  if (root === document) {
    const out = within(el, document);
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    // The words on the button: last, because another language breaks it.
    if (text && text.length < 60 && !text.includes("'") && /^(button|a|div|span)$/.test(el.localName)) {
      const x = `//${el.localName}[normalize-space()='${text}']`;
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
const button = (el, kind) => ({ label: label(el), kind, selectors: selectorsFor(el), closed: closedAbove(el) });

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

const switchesOf = (t) => [...t.list, ...t.choose].map((el) => ({ selectors: selectorsFor(el), label: el.matches('input') ? '' : label(el), type: el.matches('input') ? 'input' : el.hasAttribute('aria-checked') ? 'checked' : 'pressed', choose: t.choose.includes(el) }));
// What this frame shows. layer 2: after the banner's settings were opened.
export function look(layer = 1) {
  const d = decide(layer, layer === 2 ? globalThis.__dlBox ?? null : null);
  const out = { act: d.act, why: d.why ?? '', url: location.href, traces: traces(), wall: /wall|price/.test(d.why ?? '') && suspects().some((s) => W.isWallText(s.text, norm(s.text)) || W.hasPrice(s.text)) };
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
    toggles: t && switchesOf(t), first: layer === 1 && d.act === 'settings' ? before(d.box, all) : null };
}
// The extension would open the settings. A refusal the first screen itself seems to offer is tried before that.
function before(box, yes) {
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
    const is = () => (el.matches('input') ? el.checked : (el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed')) === 'true');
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
const pointsAtNo = (el) => { const t = norm(deepText(parentOf(el) ?? el)), at = t.indexOf(norm(label(el))); return HERE.test(norm(label(el))) && t.slice(Math.max(0, at - 90), at + 40).replace(W.REJECT, '') !== t.slice(Math.max(0, at - 90), at + 40); };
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
    return { ...b, role };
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
  for (const { el, text, topic, buttons, no } of suspects()) {
    if (no) continue;
    const of = (r) => buttons.filter((b) => b.role === r);
    const yes = of('yes').sort((a, b) => Number(W.ALL.test(norm(b.label))) - Number(W.ALL.test(norm(a.label))))[0];
    const unknown = topic ? of('unknown') : [];
    const add = (act, b, accept) => { if (b.label && !out.some((x) => x.el === b.el && x.act === act)) out.push({ el: b.el, act, box: el, text: text.slice(0, 1500), b, accept, roles: buttons.map((x) => x.role), buttons: buttons.map((x) => `${x.label} [${x.role}?]`).slice(0, 12) }); };
    for (const b of of('no')) add('reject', b, yes ?? (unknown.length === 1 ? unknown[0] : null));
    // The settings are open: saving with every switch off, when each switch can be read.
    if (layer === 2) { const t = toggles(el); if (t.count && !t.unsure) for (const b of of('save')) { add('save', b, yes); out.at(-1).toggles = switchesOf(t); } continue; }
    if (yes) { if (unknown.length < 3) for (const b of unknown) add('reject', b, yes); }
    // Two buttons in words we do not know: either could be the no; the stored choice tells which.
    else if (unknown.length === 2 && !of('no').length) { add('reject', unknown[1], unknown[0]); add('reject', unknown[0], unknown[1]); }
    for (const b of of('here')) add('settings', b, yes ?? null);
    for (const b of of('set')) add('settings', b, yes ?? (unknown.length === 1 ? unknown[0] : null));
    if (yes && unknown.length === 1 && !of('no').length && !of('set').length) add('settings', unknown[0], yes); // or it opens the choices
  }
  const order = (x) => (x.b.role === 'here' ? 0.5 : x.act === 'settings' ? 1 : x.b.role === 'no' ? 0 : 2);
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
// Is the banner (or any other one) on the screen, still waiting for an answer? sig: the first words of the banner and the
// refusal's label. "You refused. Change settings" is a note, and a lone way to the settings no question.
export function seen(sig, deep = false) {
  const asks = (box) => !!box && pressables(box).some((b) => ['yes', 'no', 'save', 'unknown'].includes(b.role) || b.label === sig.label);
  const d = decide();
  if (d.act && d.act !== 'settings' || d.act && asks(d.box) || d.why === 'wall') return true;
  if (deep) { const e = decide(2); if (e.act && asks(e.box)) return true; }
  const start = norm(sig.text).slice(0, 60);
  for (const el of boxes()) if (start.trim().length > 15 && norm(deepText(el)).slice(0, 20000).includes(start) && asks(el)) return true;
  return deepAll(document).some((el) => el.childElementCount < 3 && el.textContent.length < 90 && el.localName !== 'script' && label(el) === sig.label && shown(el) && onScreen(el) && !!sig.label
    && (() => { for (let up = parentOf(el), i = 0; up && i < 6; up = parentOf(up), i++) if (norm(deepText(up)).includes(start) && start.trim().length > 15) return true; return false; })());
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
  return { words, captcha, text: (document.body?.innerText ?? '').trim().length, links: document.querySelectorAll('a[href]').length, password: [...document.querySelectorAll('input[type=password]')].some(shown), host: location.hostname };
}
export const matches = (selector, wanted) => { const f = find(selector); return f.length === 1 && shown(f[0]) && (!wanted || label(f[0]) === wanted); };
export const press = (selector) => { const f = find(selector); f[0]?.click(); return f.length; };
export { label, shadowOf };

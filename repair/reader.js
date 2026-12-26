// Bundled by page.mjs and put into every frame of a visited page (never into the extension). It reads the banner with
// the general refuser's own reader and writes down how a rule would find its buttons. It presses nothing.
import { classify, controls, decide, toggles } from '../extension/consent/general-decide.js';
import { candidates, deepAll, deepText, floating, onScreen, parentOf, shadowOf, shown } from '../extension/consent/general-find.js';
import { COOKIE, PRIVACY, norm } from '../extension/consent/general-text.js';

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

// What this frame shows. layer 2: after the banner's settings were opened.
export function look(layer = 1) {
  const d = decide(layer, layer === 2 ? globalThis.__dlBox ?? null : null);
  const out = { act: d.act, why: d.why ?? '', url: location.href, traces: traces() };
  if (!d.act) return { ...out, controls: loose() };
  if (layer === 1) globalThis.__dlBox = d.box;
  const buttons = controls(d.box);
  const others = buttons.filter((b) => b.el !== d.el && !['reject', 'nec', 'no', 'settings'].includes(b.kind) && !b.leaves);
  // The other answer, for the comparison: the button that says "accept", or the only other one there is.
  const yes = others.filter((b) => b.kind === 'accept');
  const all = yes.filter((b) => /\p{L}/u.test(b.label)).sort((a, b) => Number(/all|vse|alle|tout|tutt|tod|wszystk|vsetk/i.test(norm(b.label))) - Number(/all|vse|alle|tout|tutt|tod|wszystk|vsetk/i.test(norm(a.label))))[0]
    ?? (others.length === 1 ? others[0] : null);
  const t = d.act === 'save' ? toggles(d.box) : null;
  return { ...out, text: deepText(d.box).replace(/\s+/g, ' ').trim().slice(0, 1500), refuse: button(d.el, d.act === 'save' ? 'save' : classify(label(d.el))),
    accept: all && button(all.el, 'accept'), buttons: buttons.map((b) => `${b.label} [${b.kind}]`).slice(0, 12), box: selectorsFor(d.box)[0] ?? null,
    toggles: t && [...t.list, ...t.choose].map((el) => ({ selectors: selectorsFor(el), type: el.matches('input') ? 'input' : el.hasAttribute('aria-checked') ? 'checked' : 'pressed', choose: t.choose.includes(el) })) };
}
// The buttons of a banner that offers no refusal: evidence for "nothing to refuse".
function loose() {
  for (const el of boxes()) {
    if (!COOKIE.test(norm(deepText(el)))) continue;
    const b = controls(el);
    if (b.some((x) => x.kind === 'accept')) return { text: deepText(el).replace(/\s+/g, ' ').trim().slice(0, 1500), kinds: b.map((x) => x.kind), buttons: b.map((x) => `${x.label} [${x.kind}]`).slice(0, 12) };
  }
  return null;
}
// Is the banner (or any other one) on the screen? sig: the first words of the banner and the refusal's label.
export function seen(sig, deep = false) {
  if (decide().act || decide().why === 'wall' || (deep && decide(2).act)) return true;
  const start = norm(sig.text).slice(0, 60);
  for (const el of boxes()) if (start.trim().length > 15 && norm(deepText(el)).slice(0, 20000).includes(start)) return true;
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
export function blocked() {
  const t = `${document.title} ${document.body?.innerText.slice(0, 3000) ?? ''}`;
  const frame = [...document.querySelectorAll('iframe')].some((f) => /captcha|challenges\.cloudflare|geo\.captcha|datadome/i.test(f.src) && onScreen(f) && f.getBoundingClientRect().height > 60);
  const short = (document.body?.innerText.length ?? 0) < 1500;
  if (frame && short || short && /just a moment|verify (that )?you are (a )?human|are you a robot|unusual traffic|ověřte, že (jste|nejste)|nejste robot|jste člověk|checking your browser|access denied|attention required|captcha|bin kein roboter/i.test(t)) return 'bot check';
  if ([...document.querySelectorAll('input[type=password]')].some(shown) && short && document.querySelectorAll('a[href]').length < 15) return 'login';
  return '';
}
export const matches = (selector, wanted) => { const f = find(selector); return f.length === 1 && shown(f[0]) && (!wanted || label(f[0]) === wanted); };
export const press = (selector) => { const f = find(selector); f[0]?.click(); return f.length; };
export { label, shadowOf };

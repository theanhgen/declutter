// Finding the boxes on a page that could be a cookie banner, without walking the page: a grid of hit tests on what is
// on top of the viewport, plus elements whose id or class says cookie or consent. The cost does not grow with the
// page. Used by the cheap check in every frame (general-gate.js) and by the refuser itself (general-decide.js).
import { COOKIE, PRIVACY, norm, re } from './general-text.js';

// The hidden part of an element. Closed ones too, where the browser lets a content script see them (Chrome, Firefox).
export function shadowOf(el) {
  if (el.shadowRoot) return el.shadowRoot;
  if (el.nodeType !== 1 || !(el.tagName.includes('-') || !el.childElementCount)) return null;
  try {
    const api = globalThis.browser ?? globalThis.chrome;
    return api?.dom?.openOrClosedShadowRoot?.(el) ?? el.openOrClosedShadowRoot ?? null;
  } catch { return null; }
}
export const parentOf = (el) => el.parentElement ?? el.getRootNode().host ?? null;

const MAX_ELEMENTS = 6000;
// The settings of a tool may list 1,700 partners, with its buttons after them.
export const MANY_ELEMENTS = 60000;
// Every element inside, shadow roots included.
export function deepAll(root, max = MAX_ELEMENTS) {
  const out = new Set();
  const add = (el) => {
    if (out.size >= max || out.has(el)) return;
    out.add(el);
    const shadow = shadowOf(el);
    if (shadow) inside(shadow);
    // What the page hands in through a <slot> is shown here.
    if (el.tagName === 'SLOT') for (const given of el.assignedElements()) { add(given); inside(given); }
  };
  const inside = (node) => { for (const el of node.querySelectorAll('*')) { if (out.size >= max) break; add(el); } };
  inside(root);
  if (root.nodeType === 1 && shadowOf(root)) inside(shadowOf(root));
  return [...out];
}
// The text a person sees, shadow roots included. Words handed in through a <slot> belong to an element outside; within
// (inner) a host whose own text is already counted they are left out.
export function deepText(el, inner = false) {
  let text = el.innerText ?? el.textContent ?? '';
  const own = shadowOf(el);
  const hosts = own ? [el] : [];
  for (const e of el.querySelectorAll('*')) if (shadowOf(e) && !/^(input|textarea|select|video|audio)$/i.test(e.tagName)) hosts.push(e);
  for (const h of hosts) {
    if (h !== el && !shown(h)) continue;
    for (const c of shadowOf(h).children) if (!/^(style|script|slot|link)$/i.test(c.tagName)) text += `\n${deepText(c, true)}`;
  }
  if (!inner && el.getRootNode().host) for (const slot of el.querySelectorAll('slot')) for (const node of slot.assignedNodes({ flatten: true })) {
    if (node.nodeType === 3) text += `\n${node.data}`; else if (node.nodeType === 1 && !slot.contains(node) && shown(node)) text += `\n${deepText(node, true)}`;
  }
  return text;
}

export function shown(el) {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return el.tagName.includes('-') && !!shadowOf(el); // display: contents hosts
  if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true })) return false;
  const c = getComputedStyle(el);
  return c.visibility === 'visible' && Number(c.opacity) > 0.05;
}
export function onScreen(el) {
  const r = el.getBoundingClientRect();
  return r.right > 1 && r.bottom > 1 && r.left < innerWidth - 1 && r.top < innerHeight - 1 && shown(el);
}

const XS = [0.03, 0.12, 0.24, 0.37, 0.5, 0.63, 0.76, 0.88, 0.97];
const YS = [0.03, 0.12, 0.25, 0.4, 0.5, 0.62, 0.75, 0.86, 0.93, 0.98];
const NAMED = ['cookie', 'consent', 'gdpr', 'dsgvo', 'rgpd'].flatMap((w) => [`[id*="${w}" i]`, `[class*="${w}" i]`]).join(',');
export const DIALOG = 'dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]';
const NAME = /cookie|consent|gdpr|dsgvo|rgpd|(^|[^a-z])(cmp|ccm|cc)([^a-z]|$)|privacy|souhlas|datenschutz/i;
export const named = (el) => NAME.test(`${el.id} ${el.getAttribute('class') ?? ''} ${el.tagName}`);

function hits() {
  const found = new Set();
  for (const y of YS) {
    for (const x of XS) {
      let el = document.elementFromPoint(innerWidth * x, innerHeight * y);
      for (let s; el && (s = shadowOf(el));) {
        const inner = s.elementFromPoint?.(innerWidth * x, innerHeight * y);
        if (!inner || inner === el || inner.getRootNode() !== s) break;
        el = inner;
      }
      if (el) found.add(el);
    }
  }
  // Another popup may lie over the banner: what floats further down in the pile.
  for (const y of [0.12, 0.5, 0.86, 0.98]) for (const x of [0.12, 0.5, 0.88]) for (const el of document.elementsFromPoint(innerWidth * x, innerHeight * y)) if (!found.has(el) && floating(el) && onScreen(el)) found.add(el);
  return found;
}

export const floating = (el, c = getComputedStyle(el)) => c.position === 'fixed' || c.position === 'sticky' || (c.position === 'absolute' && Number(c.zIndex) >= 10) || el.matches(DIALOG);

const MAX_TEXT = 9000;
// Too much for a banner, or it holds the page's own content.
const isPage = (el, layer) => el.textContent.length > (layer === 2 ? 400000 : 90000) || [...el.querySelectorAll('main,[role=main],article')].some((m) => m.textContent.length > 2500)
  || (el.getBoundingClientRect().height > innerHeight * 3 && layer !== 2);

const PRESSABLE = 'button,a,input[type=button],input[type=submit],[role=button]';
// Boxes that could be a banner: laid over the page, named after cookies, or (plain) a small block with buttons in the
// page itself. { el, edge, named, plain }. A box is a candidate once, inner ones first.
export function candidates(layer = 1, worth = () => true) {
  if (!document.body || !innerWidth || !innerHeight) return [];
  const starts = hits();
  let n = 0;
  for (const el of document.querySelectorAll(DIALOG)) if (n++ < 10 && onScreen(el)) starts.add(el);
  n = 0;
  for (const el of document.querySelectorAll(NAMED)) {
    if (n++ >= 60) break;
    if (el !== document.body && el !== document.documentElement && onScreen(el)) starts.add(el);
  }
  const seen = new Set();
  const out = [];
  let blocks = 0; // the page's own blocks: a shop's front page has more than enough of them, and a banner comes after them
  for (const start of starts) {
    let plains = 0;
    for (let el = start; el && el !== document.body && el !== document.documentElement && !seen.has(el); el = parentOf(el)) {
      seen.add(el);
      const c = getComputedStyle(el);
      const floats = floating(el, c);
      // A bar in the page's flow counts as laid over it only at the very start or end of the page, and small.
      const edge = !floats && el.parentElement === document.body && (el === document.body.firstElementChild || el.getBoundingClientRect().bottom >= innerHeight - 2)
        && el.getBoundingClientRect().height < innerHeight * 0.6;
      const own = named(el);
      const plain = !floats && !edge && !own && plains < 4 && blocks < 45 && el.childElementCount > 0 && el.textContent.length < 3000 && el.textContent.trim().length > 12 && !!el.querySelector(PRESSABLE);
      if (plain) plains++;
      if ((floats || edge || own || plain) && !isPage(el, layer) && worth(el)) { if (plain) blocks++; out.push({ el, floats, edge, plain, named: own || !!el.querySelector(NAMED) && el.textContent.length < 4000 }); }
      if (out.length >= 110) return out;
    }
  }
  // A frame of its own: the whole document can be the banner.
  if (window !== window.top && innerWidth > 100 && innerHeight > 40 && !isPage(document.body, layer)) {
    out.push({ el: document.body, floats: true, named: named(document.body) || NAME.test(location.href) });
  }
  return out;
}
export const textOf = (el, layer = 1) => { const t = deepText(el); return layer === 2 ? t.length > 60000 ? `${t.slice(0, 15000)}\n${t.slice(-5000)}` : t : t.length > MAX_TEXT ? '' : t; };

// The cheap check: is there a box that mentions cookies, privacy, partners or tracking, or is named after them?
const GATE = re('partner|google analytics|matomo|hotjar|партн|~track|third part|sledov|personal data|technolog|browsing|daten|donnees|datos|dati_|dados|udaj|marketing|~statisti|~analy|~reklam|werbung|publici|pubblici');
export const worthALook = () => candidates().some((x) => x.named || mentions(x.el, x.plain));
function mentions(el, plain) { const t = norm(deepText(el).slice(0, 6000)); return COOKIE.test(t) || PRIVACY.test(t) || !plain && GATE.test(t); }

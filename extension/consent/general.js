// The general refuser: refuses a cookie banner no rule knows. Put into a frame by the background only after the cheap
// check there (general-gate.js) saw a box that mentions cookies. Reads the page (general-decide.js), asks the
// background for the tab (a rule or a wall always wins), presses the refusal, and checks that the banner went and
// stayed gone. It never presses a button that accepts, and when it is not sure it presses nothing.
import { allOff, classify, controls, decide, explain, isTopic, labelOf, ownSettings, toggles } from './general-decide.js';
import { clearLeftovers } from './leftovers.js';
import { RULE_ENDED } from './general-gate.js';
import { groupsNow, isScriptLink, pressLink } from './press.js';
import { candidates, onScreen, shown } from './general-find.js';
import { ACCEPT, BACK, CLOSE } from './general-words.js';
import { norm } from './general-text.js';

const api = globalThis.browser ?? globalThis.chrome;
const WINDOW_MS = 12000; // looking for a banner ends this long after the reader arrives
const SETTLE_MS = 1100; // a banner is left to autoconsent's rules this long before we answer it
const MAX_REFUSALS = 3; // the first one, and two more if the page draws the banner again
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (step, more = {}) => (api.runtime?.id ? api.runtime.sendMessage({ type: 'general', step, ...more }).catch(() => false) : Promise.resolve(false));

// The debug switch (settings: "log each rule step to the page console"): each decision, in this page's console only.
const debug = (...what) => globalThis.__declutterDebug?.('reader:', ...what);
let clicks = 0, touched = false, undo = null; // undo: puts away the settings we opened
// The person is answering the banner themselves: leave it to them.
const onTouch = (e) => { if (e.isTrusted) touched = e.composedPath(); };

async function press(el) {
  clicks++;
  if (isScriptLink(el)) await pressLink(el); else el.click();
}
// Some buttons listen for the pointer, not the click. On what lies at the button's centre, as a real press would (its inner
// span may be the one that listens), as long as that is part of the button.
function pressHard(el) {
  clicks++;
  const r = el.getBoundingClientRect();
  const at = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, detail: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  const hit = el.getRootNode().elementFromPoint?.(at.clientX, at.clientY), on = hit && el.contains(hit) ? hit : el;
  for (const [E, type] of [[PointerEvent, 'pointerdown'], [MouseEvent, 'mousedown'], [PointerEvent, 'pointerup'], [MouseEvent, 'mouseup'], [MouseEvent, 'click']]) on.dispatchEvent(new E(type, at));
}

// What the site keeps about this visitor, to see whether the answer was stored (session cookies the page cannot read
// do not show here).
const kept = () => { try { return `${document.cookie}|${Object.keys(localStorage).map((k) => k + String(localStorage[k]).length).join()}`; } catch { return ''; } };
// The site wrote the refusal down (one item named after consent, new since the press, two or more optional kinds in it, each off),
// but its banner stays (gdprcookienotice on skillspass.org.mt). Then the banner is only a leftover.
const items = () => {
  const all = new Map();
  const add = (k, v) => { let s = String(v).slice(0, 4000); try { s = decodeURIComponent(s); } catch { /* as it is */ } if (/cookie|consent|gdpr|dsgvo|rgpd|cmp|privacy|(?:^|[-_])cc(?:[-_]|$)/i.test(k)) all.set(k, s); };
  try { for (const c of document.cookie.split('; ')) add(c.split('=')[0], c.slice(c.indexOf('=') + 1)); } catch { /* a frame without storage */ }
  try { for (const k of Object.keys(localStorage)) add(k, localStorage[k]); } catch { /* the same */ }
  return all;
};
const OPTIONAL = /["']?\b(?:statisti\w*|analy\w*|marketing|advert\w*|ads|targeting|performance|preferences|functional\w*|personali[sz]ation|social\w*|tracking)["']?\s*[:=]\s*["']?(\w+)/gi;
// Or "rejected", "necessary" and nothing else; or a list of what was accepted with only the necessary ones in it; or Shopify's four zeros.
// "required" alone may say that the page still needs an answer.
const NO_WORD = /^["']?(?:reject(?:ed)?(?:[-_ ]?all)?|refused?|declined?|deny|denied|(?:only[-_ ]?)?(?:strictly[-_ ]?)?(?:necessary|essential)(?:[-_ ]?(?:only|cookies))?|only[-_ ]?(?:required|mandatory)|(?:required|mandatory)[-_ ]?(?:only|cookies)|opt-?out|disallow(?:ed)?)["']?$/i;
const saysNo = (v, kinds) => kinds.length > 1 || !kinds.length && (NO_WORD.test(v.trim()) || noPurpose(v)
  || [...v.matchAll(/"(?:accepted_?)?(?:categories|levels?|groups|consents?|services)"\s*:\s*\[([^\]]+)\]/gi)].some(([, list]) => list.split(',').every((x) => NO_WORD.test(x.trim())))
  || [...v.matchAll(/"CMP"\s*:\s*\{([^}]+)\}/g)].some(([, list]) => list.split(',').every((x) => /:\s*"0"\s*$/.test(x)))
  || [...v.matchAll(/"(?:status|choice|action|decision|consent(?:_?status)?|value|accept_?type)"\s*:\s*("[^"]{2,40}")/gi)].some(([, x]) => NO_WORD.test(x)));
// A consent string (IAB TCF) with none of its purposes allowed: one bit for each, from bit 152 on.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const noPurpose = (v) => {
  const s = v.match(/(?:^|[^\w+/~-])(C[\w-]{38,})(?=$|[^\w+/~-])/)?.[1], bit = (n) => (LETTERS.indexOf(s[Math.floor(n / 6)]) >> (5 - n % 6)) & 1;
  return !!s && Array.from({ length: 11 }, (_, p) => bit(152 + p)).every((x) => !x);
};
const wroteNo = (before) => {
  const said = [...items()].filter(([k, v]) => before.get(k) !== v).map(([, v]) => [v, [...v.matchAll(OPTIONAL)].map((m) => m[1].toLowerCase())]);
  return said.some(([v, kinds]) => saysNo(v, kinds)) && said.every(([, kinds]) => kinds.every((x) => /^(?:false|no|0|off|deny|denied)$/.test(x))) && !wroteYes(before);
};
function hideLeftover(...boxes) {
  for (let box of boxes) {
    if (!box?.isConnected || box === document.body || box === document.documentElement) continue;
    const said = box.textContent.trim();
    while (box.parentElement && box.parentElement !== document.body && box.parentElement !== document.documentElement && box.parentElement.textContent.trim() === said) box = box.parentElement;
    box.style.setProperty('display', 'none', 'important');
  }
  clearLeftovers().catch(() => {});
}
// In a frame the page may hide the frame, not the banner.
const frameGone = () => window !== window.top && (innerWidth < 2 || innerHeight < 2);
const isGone = (d) => frameGone() || !d.box.isConnected || !onScreen(d.box) && !onScreen(d.el) || (!d.el.isConnected || !shown(d.el)) && !decide().act && !decide(2).act;

// After a refusal: true once the banner is gone, 'wall' when it leads to "pay or accept". A layer that only switched everything off is saved.
async function goes(d) {
  let saved = false, pressedAgain = false;
  for (const ms of [150, 250, 400, 500, 700, 1000, 1200]) {
    await wait(ms);
    if (toWall(d.box)) return 'wall';
    if (isGone(d)) return true;
    if (!saved && ms >= 400 && d.act === 'reject') {
      const save = controls(d.box).find((b) => b.kind === 'save' && !b.leaves);
      const s = toggles(d.box);
      // Every switch reads off. Or, inside the settings, there is none to read: then only when the refusal had its time, as
      // "confirm" may mean yes on a banner that is just fading away.
      if (save && !s.unsure && !s.on && (s.count || d.inside && ms >= 1000)) { saved = true; await press(save.el); continue; }
    }
    if (!pressedAgain && !d.once && ms >= 700 && d.el.isConnected && shown(d.el) && labelOf(d.el) === d.label) { pressedAgain = true; if (!isScriptLink(d.el)) pressHard(d.el); }
  }
  return isGone(d);
}

// What the page shows around a settings button, to see whether a press did anything.
const look = (box, el) => JSON.stringify([location.href, box.isConnected && onScreen(box), box.getBoundingClientRect().height | 0, box.innerText?.length, el.getAttribute('aria-expanded'), el.getAttribute('class'),
  candidates(2).map((c) => [c.el.id, c.el.tagName, c.el.innerText?.length]), [...document.querySelectorAll('input[type=checkbox],[role=switch],[role=dialog],dialog,iframe')].filter(shown).length]);

// A press led to "pay or accept" (www.money.pl): nothing more is pressed.
const toWall = (box) => decide(1, null, box).sure === true;
// Everything the page changed in how it looks since a press, so that it can be taken back.
function recorder() {
  const list = [], names = ['class', 'style', 'hidden', 'open', 'aria-hidden', 'aria-expanded', 'inert'];
  const add = (all) => list.push(...all);
  const observer = new MutationObserver(add);
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: names });
  return () => { add(observer.takeRecords()); observer.disconnect(); return list; };
}
// The settings we opened hold no answer for us: back to the banner as it was, never left open for the person to clear up. First without
// a press; then "back"; its cross last.
const COOKIE_CLASS = /cookie|consent|gdpr|cmp|privacy|modal|settings|preferences|lock|no-?scroll/i;
async function putBack(opener, box, had, changes) {
  const is = () => opener.isConnected && shown(opener);
  // The panel: the banner itself, or a box about cookies that came or changed since the press.
  const touches = (el) => changes.some((m) => m.target === el || el.contains(m.target) || [...m.addedNodes].some((n) => n.contains(el)));
  const panel = candidates(2).map((c) => c.el).find((el) => el !== box && !box.contains(el) && !el.contains(box) && onScreen(el) && isTopic(norm(el.textContent.slice(0, 20000))) && touches(el)) ?? box;
  const own = (kind) => controls(panel).find((b) => !b.leaves && !had.includes(b.el) && kind(b));
  const button = own((b) => BACK.test(norm(b.label)));
  if (button) { await press(button.el); await wait(500); if (is() && (panel === box || !onScreen(panel))) return; }
  const near = (el) => el === panel || el.contains(panel) || panel.contains(el) || el.contains(box) || box.contains(el);
  // Not where the page has drawn the banner anew: its old buttons would do nothing.
  if (!changes.some((m) => m.type === 'childList' && (m.target === box || box.contains(m.target)) && m.removedNodes.length)) {
    for (const m of changes.slice().reverse()) {
      const el = m.target;
      if (m.type === 'childList') {
        if (panel !== box) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.contains(panel) || panel.contains(n)) && !n.contains(box)) n.style.setProperty('display', 'none', 'important');
      } else if (el === document.body || el === document.documentElement) { // the page's own changes stay
        const was = (m.oldValue ?? '').split(/\s+/);
        if (m.attributeName === 'class') for (const x of [...el.classList]) if (COOKIE_CLASS.test(x) && !was.includes(x)) el.classList.remove(x);
      } else if (el.isConnected && near(el)) { if (m.oldValue === null) el.removeAttribute(m.attributeName); else el.setAttribute(m.attributeName, m.oldValue); }
    }
    clearLeftovers().catch(() => {});
    await wait(300);
    if (is() && (panel === box || !onScreen(panel))) return;
  }
  const cross = own((b) => b.kind === 'close');
  if (cross && !panel.textContent.split(/[.!?\n]\s/).map(norm).some((x) => CLOSE.test(x) && ACCEPT.test(x))) await press(cross.el);
}
// One banner, start to finish. Returns 'gone' | 'stayed' | 'wall'.
// A banner with an answer for each group is one we can press: every "refuse", then what confirms.
const withGroups = (d) => (d.act || !d.groups ? d : { ...d.groups, act: 'groups', el: d.groups.confirm, once: true });
const looks = (el) => { const c = getComputedStyle(el); return [el.getAttribute('aria-pressed'), el.getAttribute('aria-checked'), el.disabled, el.checked, c.backgroundColor, c.color, c.borderColor, c.opacity, c.fontWeight].join('|'); };
const face = (el) => `${el.getAttribute('class')}|${looks(el)}`;
// A checkbox or switch between a group's two buttons says itself what was chosen (mup.gov.hr): true, false, or null without one.
function saysOff(a, b) {
  let row = a.parentElement;
  while (row && !row.contains(b)) row = row.parentElement;
  const t = row && toggles(row);
  if (!t || !t.unsure && !t.count && !t.locked && !t.fixed) return null;
  return !t.unsure && !t.fixed && !t.on;
}
const marked = (el, other) => [...el.classList].some((c) => /(?:^|[-_])(?:active|selected|checked|chosen|current)$/i.test(c) && !other.classList.contains(c));
async function refuseGroups({ rejects, partners }) {
  const was = rejects.map((el, i) => face(el) + face(partners[i]));
  for (const el of rejects) {
    if (!el.isConnected || !['reject', 'no'].includes(classify(labelOf(el)))) return false;
    await press(el);
    await wait(250);
  }
  await wait(400); // colours fade
  if (![...rejects, ...partners].every((el) => el.isConnected)) return false;
  const off = rejects.map((el, i) => saysOff(el, partners[i]));
  if (off.every((x) => x !== null)) return off.every(Boolean);
  if (off.includes(false)) return false;
  // Else the page has to show that each was heard. One that was the chosen one before looks like those that are now.
  const heard = rejects.map((el, i) => face(el) + face(partners[i]) !== was[i]), chosen = new Set(rejects.filter((el, i) => heard[i]).map(looks));
  // None was: "refuse" is what the page starts with, and says so (stockmann.ee).
  if (!chosen.size) return rejects.every((el, i) => marked(el, partners[i]) && looks(el) !== looks(partners[i]));
  return chosen.size === 1 && rejects.every((el) => chosen.has(looks(el)));
}
// Something named after consent that now says yes to an optional kind, or to all of it.
const wroteYes = (before) => [...items()].some(([k, v]) => before.get(k) !== v && ([...v.matchAll(OPTIONAL)].some((m) => /^(?:true|yes|1|on|allow|allowed|granted|accept|accepted)$/i.test(m[1])) || /\ball\b|accept_?all|all_?accept/i.test(v.replace(/(?:reject|deny|refuse|decline)[-_ ]?all/gi, ''))));
async function answer(first) {
  let d = first;
  if (d.act === 'settings') {
    const { box } = d;
    const { el, label } = d, before = look(box, el);
    if (!(await say('opening'))) { debug('the settings here were opened before, for nothing'); return 'closed'; }
    const changes = recorder();
    const had = controls(box).map((b) => b.el);
    undo = () => putBack(el, box, had, changes());
    await press(el);
    d = null;
    let waited = 0, hard = false;
    for (const ms of [200, 300, 400, 500, 700, 900, 1000, 1500, 1500]) {
      await wait(ms);
      waited += ms;
      const next = withGroups(decide(2, box));
      if (toWall(box)) return 'wall';
      if (['reject', 'save', 'groups'].includes(next.act)) { d = next; break; }
      // Nothing at all happened: the button may listen for the pointer. Not when something did, as that would close it again.
      if (!hard && waited >= 900) {
        hard = true;
        const same = el.isConnected && shown(el) && labelOf(el) === label && look(box, el) === before;
        debug(same ? 'the settings did not open, pressed once more like a mouse' : 'the settings button did something');
        if (same && !isScriptLink(el) && classify(label) !== 'accept') pressHard(el);
      }
    }
    if (globalThis.__declutterDebug) debug(d ? `the settings show “${d.label}” (${d.act})` : `nothing to press in the settings: ${decide(2, box).why}`, ...explain(2, box));
    if (!d) return 'stayed';
    await wait(150); // a panel sliding in
    d = { ...([withGroups(decide(2, box))].find((x) => x.act === d.act) ?? d), inside: true };
  }
  if (d.act === 'save' && !(await allOff(d.box))) return 'stayed';
  if (d.act === 'groups' && !(await refuseGroups(d))) return 'stayed';
  // Last look before the press: still the same button, still a refusal (or what confirms the refused groups).
  const kind = classify(labelOf(d.el) || d.label);
  if (!d.el.isConnected || kind === 'accept' && d.act !== 'groups' || kind === 'pay' || labelOf(d.el) !== d.label && d.act === 'groups') return 'stayed';
  await say('pressed', { label: d.label.slice(0, 60) });
  globalThis.__declutterRefusedAt = performance.now(); // for outcome.js
  const before = items();
  await press(d.el);
  let result = await goes(d);
  if (d.act === 'groups' && wroteYes(before)) return 'stayed'; // it confirmed something else
  if (!result && wroteNo(before)) { debug('the refusal is stored, the banner stays: hidden'); if (!d.page) hideLeftover(d.box, first.box); result = true; }
  return result === 'wall' ? result : result ? 'gone' : 'stayed';
}

async function run() {
  const auto = globalThis.__declutterConsent;
  // A rule knew this banner and ended without pressing an answer; pay-guard.js watches what it does.
  const takeOver = globalThis.__declutterTakeOver;
  const settingsPage = globalThis.__declutterSettingsPage; // the address our press on "settings" was made on
  const ruleBusy = () => !!auto?.state.detectedPopups.length && !(takeOver && RULE_ENDED.includes(auto.state.lifecycle));
  const end = Date.now() + WINDOW_MS;
  document.addEventListener('pointerdown', onTouch, { capture: true, passive: true });
  let stored = null, quiet = 0; // stored: what the site kept before our first press; quiet: since when nothing is left of the banner
  let seen = null, since = 0, refusals = 0, changed = true, cmpSince = 0, told = false, wallSince = 0, opener = '', logged = null;
  // Accept or pay, still there after the rules had their time: nothing to press, and said so.
  const before = kept();
  const observer = new MutationObserver(() => { changed = true; });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
  let last = null;
  // Gone: said, and looked at once more. false: the banner is back after all.
  const finish = async (d) => {
    if (!(await say('done', { clicks, how: first(d), saved: kept() !== before }))) return true; // the page stored a yes
    await wait(2500);
    if (!(await say('check'))) return true;
    const back = decide(1, null, d.box);
    if (back.sure) { await say('wall', { led: true, clicks }); return true; }
    return !back.act;
  };
  const stop = () => { observer.disconnect(); document.removeEventListener('pointerdown', onTouch, { capture: true }); };
  for (let pause = 0; Date.now() < end; pause = Math.min(pause + 150, 1200)) {
    await wait(pause);
    if (ruleBusy()) { debug('a rule has the banner', auto?.state.lifecycle); return stop(); }
    if (!changed && !seen && !wallSince && !refusals && !settingsPage && (told || Date.now() < end - WINDOW_MS + 4000)) continue;
    changed = false;
    // The rule may have left the settings open.
    const inside = takeOver && globalThis.__declutterOpened ? withGroups(decide(2)) : null;
    let d = ['reject', 'save', 'groups'].includes(inside?.act) ? inside : withGroups(decide());
    // This page is the settings our press opened. Without an answer in it: back to where the person was.
    if (settingsPage && d.act !== 'reject' && !d.sure && !refusals) {
      const own = ownSettings();
      if (own) d = own; else if (!d.act && Date.now() > end - WINDOW_MS + 5000) { debug('no answer on the page of the settings: back'); if (!touched) location.href = settingsPage; return stop(); }
    }
    if (globalThis.__declutterDebug) { const now = d.act ? `${d.act} “${d.label}”` : d.why; if (now !== logged) { logged = now; debug(now, ...explain()); } }
    if (d.sure) {
      wallSince ||= Date.now();
      if (Date.now() - wallSince > (auto?.state.detectedCmps.length && !takeOver ? 6000 : SETTLE_MS) && !auto?.state.prehideOn) { await say('wall', { takeOver }); return stop(); }
    } else wallSince = 0;
    if (refusals && !d.act && !d.sure) {
      quiet ||= Date.now();
      if (Date.now() - quiet > 900 && await finish(last)) return stop();
      seen = null;
      pause = 200;
      continue;
    }
    quiet = 0;
    if (!d.act) { seen = null; if (!told && Date.now() > end - WINDOW_MS + 4000) { told = true; say('held'); } continue; }
    if (touched && touched.includes(d.box)) { debug('the person touched the banner'); return stop(); }
    if (d.el !== seen) { seen = d.el; since = Date.now(); pause = 0; }
    // Autoconsent found a known tool here and is waiting for its banner: give it its ten tries.
    if (auto?.state.detectedCmps.length && !takeOver) cmpSince ||= Date.now();
    const settle = cmpSince ? cmpSince + 6000 : since + SETTLE_MS;
    if (Date.now() < settle || auto?.state.prehideOn) { if (auto?.state.prehideOn) debug(`waits: the rules still hide every known banner (they do for the first 2 seconds of a page, whether one is theirs or not); rules at ${auto.state.lifecycle}`); pause = 200; continue; }
    if (!(await say('claim', { takeOver, groups: groupsNow() }))) { debug('the background said no to the press'); return stop(); }
    if (ruleBusy()) { await say('failed', { clicks }); return stop(); }
    // After a refusal: the same banner drawn again gets the same answer. Anything else there now ("more information") is left.
    if (refusals && !['reject', 'save', 'groups'].includes(d.act) && d.label !== opener) { await say('failed', { clicks }); return stop(); }
    if (d.act === 'settings') opener = d.label;
    stored ??= items();
    const result = await answer(d);
    debug(`pressed, the banner is ${result === 'gone' ? 'gone' : 'still there'}`, clicks);
    if (result === 'wall') { await say('wall', { led: true, clicks }); return stop(); }
    if (result === 'stayed' && undo && !touched) { debug('puts the settings away again'); await undo().catch((e) => debug('could not put them away', e)); }
    if (result === 'stayed' || result === 'closed') { await say('failed', { clicks, opened: !!undo }); return stop(); }
    undo = null;
    refusals++;
    // Gone, and it has to stay gone: a page that draws it again gets the same answer again, up to a limit.
    let back = null;
    for (const ms of refusals > 1 ? [500, 900, 1600] : [400, 900]) {
      await wait(ms);
      back = withGroups(decide(1, null, d.box));
      if (back.act) break;
    }
    // Still fading away, or only a leftover: the site wrote the refusal down.
    if (back?.act) {
      await wait(700);
      back = withGroups(decide(1, null, d.box));
      if (back.act && wroteNo(stored)) { debug('the refusal is stored, the banner came back: hidden'); hideLeftover(back.box); back = null; }
    }
    if (back?.sure) { await say('wall', { led: true, clicks }); return stop(); } // refusing led to a wall
    last = d;
    if (!back?.act && await finish(d)) return stop();
    if (refusals >= MAX_REFUSALS) { await say('failed', { clicks }); return stop(); }
    seen = null;
    changed = true;
    pause = 0;
  }
  if (quiet && last) await finish(last);
  stop();
}
const first = (d) => (d.act === 'settings' ? 'settings' : d.act);

// A second time only to take over from a rule that gave up: the first run ended when the rule found the banner.
const turn = globalThis.__declutterTakeOver ? 2 : 1;
debug('loaded', globalThis.__declutterTakeOver ? `to take over from ${globalThis.__declutterTakeOver}` : '', `turn ${globalThis.__declutterGeneral ?? 0} → ${turn}`);
// After a rule's refusal: is there "accept or pay" now? Only looked at, and said; nothing is pressed (marine.meteoconsult.fr).
async function lookOnly() {
  for (const ms of [0, 600, 900, 1500, 2000, 3000]) {
    await wait(ms);
    if (!decide().sure) continue;
    await wait(500);
    if (decide().sure && await say('wall', { led: true, after: true })) return;
  }
}
if (globalThis.__declutterLookOnly) {
  globalThis.__declutterLookOnly = false;
  lookOnly().catch((e) => console.warn('declutter: general refuser', e));
} else if ((globalThis.__declutterGeneral ?? 0) < turn) {
  globalThis.__declutterGeneral = turn;
  run().catch((e) => console.warn('declutter: general refuser', e));
}

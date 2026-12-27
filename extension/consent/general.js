// The general refuser: refuses a cookie banner no rule knows. Put into a frame by the background only after the cheap
// check there (general-gate.js) saw a box that mentions cookies. Reads the page (general-decide.js), asks the
// background for the tab (a rule or a wall always wins), presses the refusal, and checks that the banner went and
// stayed gone. It never presses a button that accepts, and when it is not sure it presses nothing.
import { allOff, classify, controls, decide, explain, labelOf, toggles } from './general-decide.js';
import { clearLeftovers } from './leftovers.js';
import { RULE_ENDED } from './general-gate.js';
import { groupsNow, isScriptLink, pressLink } from './press.js';
import { candidates, onScreen, shown } from './general-find.js';

const api = globalThis.browser ?? globalThis.chrome;
const WINDOW_MS = 12000; // looking for a banner ends this long after the reader arrives
const SETTLE_MS = 1100; // a banner is left to autoconsent's rules this long before we answer it
const MAX_REFUSALS = 3; // the first one, and two more if the page draws the banner again
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (step, more = {}) => (api.runtime?.id ? api.runtime.sendMessage({ type: 'general', step, ...more }).catch(() => false) : Promise.resolve(false));

// The debug switch (settings: "log each rule step to the page console"): each decision, in this page's console only.
const debug = (...what) => globalThis.__declutterDebug?.('reader:', ...what);
let clicks = 0, touched = false;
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
  const add = (k, v) => { let s = String(v).slice(0, 4000); try { s = decodeURIComponent(s); } catch { /* as it is */ } if (/cookie|consent|gdpr|cmp|privacy/i.test(k)) all.set(k, s); };
  try { for (const c of document.cookie.split('; ')) add(c.split('=')[0], c.slice(c.indexOf('=') + 1)); } catch { /* a frame without storage */ }
  try { for (const k of Object.keys(localStorage)) add(k, localStorage[k]); } catch { /* the same */ }
  return all;
};
const OPTIONAL = /["']?\b(?:statisti\w*|analy\w*|marketing|advert\w*|ads|targeting|performance|preferences|functional\w*|personali[sz]ation|social\w*|tracking)["']?\s*[:=]\s*["']?(\w+)/gi;
const wroteNo = (before) => {
  const said = [...items()].filter(([k, v]) => before.get(k) !== v).map(([, v]) => [...v.matchAll(OPTIONAL)].map((m) => m[1].toLowerCase()));
  return said.some((x) => x.length > 1) && said.flat().every((x) => /^(?:false|no|0|off|deny|denied)$/.test(x));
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
    if (toWall()) return 'wall';
    if (isGone(d)) return true;
    if (!saved && ms >= 400 && d.act === 'reject') {
      const save = controls(d.box).find((b) => b.kind === 'save' && !b.leaves);
      const s = toggles(d.box);
      // Every switch reads off. Or, inside the settings, there is none to read: then only when the refusal had its time, as
      // "confirm" may mean yes on a banner that is just fading away.
      if (save && !s.unsure && !s.on && (s.count || d.inside && ms >= 1000)) { saved = true; await press(save.el); continue; }
    }
    if (!pressedAgain && ms >= 700 && d.el.isConnected && shown(d.el) && labelOf(d.el) === d.label) { pressedAgain = true; if (!isScriptLink(d.el)) pressHard(d.el); }
  }
  return isGone(d);
}

// What the page shows around a settings button, to see whether a press did anything.
const look = (box, el) => JSON.stringify([location.href, box.isConnected && onScreen(box), box.getBoundingClientRect().height | 0, box.innerText?.length, el.getAttribute('aria-expanded'), el.getAttribute('class'),
  candidates(2).map((c) => [c.el.id, c.el.tagName, c.el.innerText?.length]), [...document.querySelectorAll('input[type=checkbox],[role=switch],[role=dialog],dialog,iframe')].filter(shown).length]);

// A press led to "pay or accept" (www.money.pl): nothing more is pressed.
const toWall = () => decide().sure === true;
// One banner, start to finish. Returns 'gone' | 'stayed' | 'wall'.
async function answer(first) {
  let d = first;
  if (d.act === 'settings') {
    const { box } = d;
    const { el, label } = d, before = look(box, el);
    await press(el);
    d = null;
    let waited = 0, hard = false;
    for (const ms of [200, 300, 400, 500, 700, 900, 1000, 1500, 1500]) {
      await wait(ms);
      waited += ms;
      const next = decide(2, box);
      if (toWall()) return 'wall';
      if (next.act === 'reject' || next.act === 'save') { d = next; break; }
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
    d = { ...([decide(2, box)].find((x) => x.act === d.act) ?? d), inside: true };
  }
  if (d.act === 'save' && !(await allOff(d.box))) return 'stayed';
  // Last look before the press: still the same button, still a refusal.
  const kind = classify(labelOf(d.el) || d.label);
  if (!d.el.isConnected || kind === 'accept' || kind === 'pay') return 'stayed';
  await say('pressed', { label: d.label.slice(0, 60) });
  globalThis.__declutterRefusedAt = performance.now(); // for outcome.js
  const before = items();
  await press(d.el);
  let result = await goes(d);
  if (!result && wroteNo(before)) { debug('the refusal is stored, the banner stays: hidden'); hideLeftover(d.box, first.box); result = true; }
  return result === 'wall' ? result : result ? 'gone' : 'stayed';
}

async function run() {
  const auto = globalThis.__declutterConsent;
  // A rule knew this banner and ended without pressing an answer; pay-guard.js watches what it does.
  const takeOver = globalThis.__declutterTakeOver;
  const ruleBusy = () => !!auto?.state.detectedPopups.length && !(takeOver && RULE_ENDED.includes(auto.state.lifecycle));
  const end = Date.now() + WINDOW_MS;
  document.addEventListener('pointerdown', onTouch, { capture: true, passive: true });
  let seen = null, since = 0, refusals = 0, changed = true, cmpSince = 0, told = false, wallSince = 0, opener = '', logged = null;
  // Accept or pay, still there after the rules had their time: nothing to press, and said so.
  const before = kept();
  const observer = new MutationObserver(() => { changed = true; });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
  const stop = () => { observer.disconnect(); document.removeEventListener('pointerdown', onTouch, { capture: true }); };
  for (let pause = 0; Date.now() < end; pause = Math.min(pause + 150, 1200)) {
    await wait(pause);
    if (ruleBusy()) { debug('a rule has the banner', auto?.state.lifecycle); return stop(); }
    if (!changed && !seen && !wallSince && (told || Date.now() < end - WINDOW_MS + 4000)) continue;
    changed = false;
    // The rule may have left the settings open.
    const inside = takeOver && globalThis.__declutterOpened ? decide(2) : null;
    const d = ['reject', 'save'].includes(inside?.act) ? inside : decide();
    if (globalThis.__declutterDebug) { const now = d.act ? `${d.act} “${d.label}”` : d.why; if (now !== logged) { logged = now; debug(now, ...explain()); } }
    if (d.sure) {
      wallSince ||= Date.now();
      if (Date.now() - wallSince > (auto?.state.detectedCmps.length && !takeOver ? 6000 : SETTLE_MS) && !auto?.state.prehideOn) { await say('wall', { takeOver }); return stop(); }
    } else wallSince = 0;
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
    if (refusals && d.act !== 'reject' && d.act !== 'save' && d.label !== opener) { await say('failed', { clicks }); return stop(); }
    if (d.act === 'settings') opener = d.label;
    const result = await answer(d);
    debug(`pressed, the banner is ${result === 'gone' ? 'gone' : 'still there'}`, clicks);
    if (result === 'wall') { await say('wall', { led: true, clicks }); return stop(); }
    if (result === 'stayed') { await say('failed', { clicks }); return stop(); }
    refusals++;
    // Gone, and it has to stay gone: a page that draws it again gets the same answer again, up to a limit.
    let back = null;
    for (const ms of refusals > 1 ? [500, 900, 1600] : [400, 900]) {
      await wait(ms);
      back = decide();
      if (back.act) break;
    }
    if (back?.sure) { await say('wall', { led: true, clicks }); return stop(); } // refusing led to a wall
    if (!back?.act) {
      if (!(await say('done', { clicks, how: first(d), saved: kept() !== before }))) return stop(); // the page stored a yes
      await wait(2500);
      if (!(await say('check'))) return stop();
      back = decide();
      if (back.sure) { await say('wall', { led: true, clicks }); return stop(); }
      if (!back.act) return stop();
    }
    if (refusals >= MAX_REFUSALS) { await say('failed', { clicks }); return stop(); }
    seen = null;
    changed = true;
    pause = 0;
  }
  stop();
}
const first = (d) => (d.act === 'settings' ? 'settings' : d.act);

// A second time only to take over from a rule that gave up: the first run ended when the rule found the banner.
const turn = globalThis.__declutterTakeOver ? 2 : 1;
debug('loaded', globalThis.__declutterTakeOver ? `to take over from ${globalThis.__declutterTakeOver}` : '', `turn ${globalThis.__declutterGeneral ?? 0} → ${turn}`);
if ((globalThis.__declutterGeneral ?? 0) < turn) {
  globalThis.__declutterGeneral = turn;
  run().catch((e) => console.warn('declutter: general refuser', e));
}

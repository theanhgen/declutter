// Every frame. autoconsent asks the background for config + rules (initResp), then refuses the banner; on a site set to
// accept, accept.js accepts it.
import AutoConsent, { evalSnippets } from '@duckduckgo/autoconsent';
import { createAccept } from './accept.js';
import { showChip } from './chip.js';
import { startGate, takeOver } from './general-gate.js';
import { guardPay, laidOver } from './pay-guard.js';
import { worthALook } from './general-find.js';
import { stillGranted } from './outcome.js';
import { declutterSnippets } from './snippets.js';

const api = globalThis.browser ?? globalThis.chrome;

Object.assign(evalSnippets, declutterSnippets);

// init is the one message whose loss leaves the frame unhandled for good: nothing asks again. It fails while the
// background is not listening yet (just after an update, or Safari's event page starting), so try it twice more.
// After an update, a tab opened before it keeps this script but loses the extension (runtime.id goes away), and
// sendMessage then throws before it returns a promise: stay quiet instead.
const send = (msg, retries = msg.type === 'init' ? 2 : 0) => {
  if (!api.runtime?.id) return Promise.resolve();
  try {
    return api.runtime.sendMessage(msg).catch(() => {
      if (retries) return new Promise((r) => setTimeout(r, 500)).then(() => send(msg, retries - 1));
    });
  } catch {
    return Promise.resolve();
  }
};
// This page's own mark. The background sends it back with what it answers to this page: an answer that was still on its way
// when the tab went on belongs to the page before, whose site may be set to something else (test/late-answer.mjs).
const PAGE = crypto.getRandomValues(new Uint32Array(2)).join('-');
let accept;
let general = false; // the refuser is on for this page
// The settings' "log each rule step to the page console": the refuser's decisions too. Console of this page only, sent nowhere.
const debug = (...what) => globalThis.__declutterDebug?.(...what);
const consent = new AutoConsent((msg) => {
  if (accept?.owns(msg)) return Promise.resolve();
  if (msg.type === 'autoconsentDone') msg = { ...msg, groups: guard.groups() };
  if (msg.type === 'init' || msg.type === 'popupFound') msg = { ...msg, page: PAGE };
  const sent = send(msg);
  // Failed, or says it is done, without a single press that could have been the answer.
  if (msg.type === 'optOutResult' && guard.pressed()) debug(`rule ${msg.cmp} ended, result ${msg.result}: pressed or hid something (${guard.how()})`);
  if (msg.type === 'optOutResult' && msg.result && guard.pressed()) wallAfter([1500, 2500, 4000]);
  if (msg.type === 'optOutResult') {
    (guard.pressed() ? guard.missed(msg) : Promise.resolve(true)).then((open) => open && guard.unanswered(msg).then((wall) => {
      debug(`rule ${msg.cmp} ended, result ${msg.result}:`, wall ? 'a pay wall' : guard.pressed() ? `pressed or hid something (${guard.how()})` : general ? 'pressed no answer, the reader is asked' : 'the refuser is off here');
      if (wall || !general || guard.pressed()) return;
      globalThis.__declutterTakeOver = msg.cmp;
      globalThis.__declutterOpened = guard.opened();
      takeOver({ state: () => consent.state, ask: () => send({ type: 'general', step: 'load', takeOver: msg.cmp }), log: debug });
      if (window === window.top) sent.then(() => send({ type: 'general', step: 'frames', takeOver: msg.cmp }));
    })).catch((e) => console.warn('declutter:', e));
  }
  return sent;
});
// A refusal was pressed: does the person do something themselves in the seconds after it? (background.js, ledAway)
let watching = 0;
function watchTouch() {
  const told = (e) => { if (e.isTrusted) { send({ type: 'touched' }); stop(); } };
  const stop = () => { clearTimeout(watching); watching = 0; for (const t of ['pointerdown', 'keydown']) removeEventListener(t, told, true); };
  if (watching) return;
  watching = setTimeout(stop, 9000);
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, told, { capture: true, passive: true });
}
// Refused a moment ago, here or on the page before: is there "pay or accept" over the page now? In a frame only after a press there.
async function wallAfter(times) {
  if (window !== window.top && !guard.pressed()) return;
  for (const ms of times) {
    await new Promise((r) => setTimeout(r, ms));
    if (!document.body || ['runningOptOut', 'runningOptIn'].includes(consent.state.lifecycle)) continue;
    for (const box of laidOver()) if (await send({ type: 'wallAfter', ...box })) return;
  }
}
// A rule or the refuser pressed "refuse" in one of the page's frames, which may be gone by now. Then also with the refuser's reader,
// if there is a box about cookies: it knows more kinds of boxes.
let after = false;
async function lookAfter() {
  if (after) return;
  after = true;
  wallAfter([1500, 2500, 4000]);
  if (!general) return;
  for (const ms of [2000, 2000, 2500, 3500]) {
    await new Promise((r) => setTimeout(r, ms));
    if (document.body && worthALook() && await send({ type: 'general', step: 'load' })) return;
  }
}
// The page after a refusal, once: what its requests to Google say 5 seconds in. Nothing waits for it.
async function signalsAfter() {
  if (window !== window.top) return;
  for (const ms of [5000, 3000, 4000]) {
    await new Promise((r) => setTimeout(r, ms));
    if (await send({ type: 'signals', yes: stillGranted(performance.getEntriesByType('resource').map((e) => e.name)) }) !== 'later') return;
  }
}
accept = createAccept(consent, send);
const guard = guardPay(consent, send, () => general);
// The general refuser (general.js), if it comes, runs in this same script world and reads autoconsent's state here.
globalThis.__declutterConsent = consent;
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // The popup asks whether this page has a live content script (tabs opened before an install or update do not).
  if (msg.type === 'ping') { sendResponse(true); return; }
  if (msg.page && msg.page !== PAGE) return;
  if (msg.type === 'showBanner') { guard.show(); return; } // a pay wall in another frame (pay-guard.js)
  if (msg.type === 'chip') return showChip(msg);
  if (msg.type === 'accept') { accept.accept(msg); return; }
  if (msg.type === 'recheckAccept') { accept.recheck(msg); return; }
  if (msg.type === 'watchTouch') { watchTouch(); return; }
  if (msg.type === 'lookAfter') { lookAfter(); return; }
  if (msg.type === 'takeOverFrame') {
    if (window === window.top || !general || globalThis.__declutterTakeOver || consent.state.detectedPopups.length) return;
    globalThis.__declutterTakeOver = msg.cmp;
    takeOver({ state: () => ({ lifecycle: 'done' }), ask: () => send({ type: 'general', step: 'load', takeOver: msg.cmp }), log: debug });
    return;
  }
  if (msg.type === 'generalLog') { debug('background:', msg.why); return; }
  consent.receiveMessageCallback(msg);
  if (msg.type === 'initResp' && msg.refused) { wallAfter([1500, 2500, 4000]); if (msg.signals) signalsAfter(); }
  if (msg.type === 'initResp' && msg.general) {
    general = true;
    if (msg.general.debug) globalThis.__declutterDebug = (...what) => console.log('declutter refuser:', `${Math.round(performance.now())} ms`, ...what);
    const start = () => startGate({ state: () => consent.state, ask: () => send({ type: 'general', step: 'load' }), held: () => send({ type: 'general', step: 'held' }),
      verify: msg.general.verify, settings: msg.general.settings, log: debug });
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start, { once: true }); else start();
  }
});

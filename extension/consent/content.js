// Every frame. autoconsent asks the background for config + rules (initResp), then refuses the banner; on a site set to
// accept, accept.js accepts it.
import AutoConsent, { evalSnippets } from '@duckduckgo/autoconsent';
import { createAccept } from './accept.js';
import { showChip } from './chip.js';
import { startGate, takeOver } from './general-gate.js';
import { guardPay } from './pay-guard.js';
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
let accept;
let general = false; // the refuser is on for this page
const consent = new AutoConsent((msg) => {
  if (accept?.owns(msg)) return Promise.resolve();
  const sent = send(msg);
  // Failed, or says it is done, without a single press that could have been the answer.
  if (msg.type === 'optOutResult' && !guard.pressed()) {
    guard.unanswered(msg).then((wall) => {
      if (wall || !general || guard.pressed()) return;
      globalThis.__declutterTakeOver = msg.cmp;
      globalThis.__declutterOpened = guard.opened();
      takeOver({ state: () => consent.state, ask: () => send({ type: 'general', step: 'load', takeOver: msg.cmp }) });
    }).catch((e) => console.warn('declutter:', e));
  }
  return sent;
});
accept = createAccept(consent, send);
const guard = guardPay(consent, send, () => general);
// The general refuser (general.js), if it comes, runs in this same script world and reads autoconsent's state here.
globalThis.__declutterConsent = consent;
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // The popup asks whether this page has a live content script (tabs opened before an install or update do not).
  if (msg.type === 'ping') { sendResponse(true); return; }
  if (msg.type === 'showBanner') { guard.show(); return; } // a pay wall in another frame (pay-guard.js)
  if (msg.type === 'chip') return showChip(msg);
  if (msg.type === 'accept') { accept.accept(msg); return; }
  if (msg.type === 'recheckAccept') { accept.recheck(msg); return; }
  consent.receiveMessageCallback(msg);
  if (msg.type === 'initResp' && msg.general) {
    general = true;
    const start = () => startGate({ state: () => consent.state, ask: () => send({ type: 'general', step: 'load' }), held: () => send({ type: 'general', step: 'held' }),
      verify: msg.general.verify });
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start, { once: true }); else start();
  }
});

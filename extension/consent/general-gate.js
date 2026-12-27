// Every frame: the cheap half of the general refuser. A handful of looks in the first seconds, each a grid of hit tests
// (general-find.js), and only if the page changed since the last one. When a box on the page mentions cookies or
// privacy, the background is asked to put the reader (general.js, the word lists) into this frame. Most pages and
// frames never get it.
import { worthALook } from './general-find.js';

// After autoconsent has started, i.e. the page's DOM is there. Its rules get the first word on every banner.
export const LOOKS_MS = [600, 1300, 2200, 3500, 5000, 7000, 9500, 12000];

// state(): autoconsent's own state in this frame. ask(): resolves true once the reader has taken over.
// verify: this page was reloaded by the site right after our refusal; without a banner now, it held.
// settings: our press on a banner's settings led to this page a moment ago; they may fill it, without a box.
export function startGate({ state, ask, held, verify, settings = false, log = () => {} }) {
  let changed = true, observer;
  const watch = () => {
    observer ??= new MutationObserver(() => { changed = true; observer.disconnect(); });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
  };
  let i = 0, start = Date.now();
  const next = () => {
    if (i >= LOOKS_MS.length) { observer?.disconnect(); return; }
    setTimeout(look, Math.max(0, start + LOOKS_MS[i++] - Date.now()));
  };
  const look = async () => {
    // A tab opened in the background: nothing is on screen yet. Start over once someone looks at it.
    if (document.visibilityState === 'hidden') {
      document.addEventListener('visibilitychange', () => { i = 0; start = Date.now(); next(); }, { once: true });
      return;
    }
    // A rule has this page's banner: nothing more to do here.
    if (state().detectedPopups.length) { log('gate: a rule has the banner', ...state().detectedPopups); observer?.disconnect(); return; }
    if (verify && i === 4) { verify = false; if (!worthALook()) held(); }
    if (changed && document.body) {
      changed = false;
      const worth = settings || worthALook();
      const taken = worth && await ask();
      log(`gate: look ${i}`, worth ? taken ? `a box about cookies${settings ? ', or the settings we opened' : ''}, reader on its way` : 'a box about cookies, the background said no' : 'no box about cookies');
      if (taken) { observer?.disconnect(); return; }
      if (i < LOOKS_MS.length) watch();
    }
    next();
  };
  next();
}

// A rule knew the banner and ended without pressing an answer: the reader gets its turn, if the banner is still there.
export const RULE_ENDED = ['optOutFailed', 'done'];
export async function takeOver({ state, ask, log = () => {} }) {
  let touched = false; // the person is answering it
  document.addEventListener('pointerdown', (e) => { touched ||= e.isTrusted; }, { capture: true, passive: true });
  for (const ms of [200, 1200, 2000, 3000, 4000]) {
    await new Promise((r) => setTimeout(r, ms));
    if (touched || !RULE_ENDED.includes(state().lifecycle)) { log('take over: no,', touched ? 'the person touched the page' : `the rule is at ${state().lifecycle}`); return; }
    const worth = !!document.body && worthALook(), taken = worth && await ask();
    log('take over:', worth ? taken ? 'reader on its way' : 'the background said no' : 'no box about cookies on screen');
    if (taken) return;
  }
}

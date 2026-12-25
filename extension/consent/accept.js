// Per-site accept. The shortened rules every page gets carry no accept steps (they are made for refusing), so on a site
// set to accept autoconsent only looks for the banner; the background then sends that one rule's accept steps here.
// After they ran, this checks the page itself: "accepted" is reported once the banner is gone, never because the steps ended.

// Shorter than STUCK_AFTER_MS (lib.js), which starts again when the steps are done.
export const CHECK_MS = 13000;
// A banner that closes later than that corrects the "not accepted" already shown, for this long.
export const LATE_MS = 60000;
// A press on a banner that was still invisible: how long the banner gets to appear after all.
const APPEAR_MS = 3000;
// After a reload: how long the new page must stay without the banner.
export const QUIET_MS = 2500;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const parentOf = (el) => el.parentElement ?? el.getRootNode()?.host ?? null;
export const pageSteps = (steps) => JSON.stringify(steps ?? []).includes('"eval":');

// Is this element itself on screen? Not when hidden, faded out, folded to nothing or slid out of the window.
function shown(el, faded = false) {
  if (!el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1 || getComputedStyle(el).visibility !== 'visible') return false;
  let fixed = false;
  for (let e = el; e; e = parentOf(e)) {
    const cs = getComputedStyle(e);
    if (!faded && Number(cs.opacity) < 0.05) return false;
    if (cs.position === 'fixed') fixed = true;
    if (e !== el && cs.overflow !== 'visible') {
      const box = e.getBoundingClientRect();
      if (cs.display !== 'contents' && (box.width < 1 || box.height < 1)) return false;
    }
  }
  if (fixed) return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  return r.bottom + scrollY > 0 && r.right + scrollX > 0;
}
const textOf = (el) => (el.shadowRoot ? [...el.shadowRoot.children].map((c) => c.innerText ?? '').join(' ') : el.innerText ?? '').trim().length;
// A wrapper without a box of its own (its banner is position: fixed inside it) counts through what it holds, as long
// as most of its text is there: a small "cookie settings" button left behind is not the banner.
function open(el, text = 40, faded = false) {
  if (shown(el, faded)) return true;
  const r = el.getBoundingClientRect();
  if (r.width >= 1 && r.height >= 1) return false;
  if (textOf(el) < Math.max(20, text / 2)) return false;
  return [...(el.shadowRoot ?? el).querySelectorAll('*')].slice(0, 300).some((e) => shown(e, faded));
}

export function createAccept(consent, send) {
  let queue = Promise.resolve();
  let run = null; // the accept in progress, or last done, on this page
  const find = (selector) => { try { return consent.domActions.elementSelector(selector); } catch { return []; } };

  // Does the rule still see its banner? Its own popup check, read for what is on screen: true, false, or null when it
  // names no element. (Rerunning the check is not enough: many also look at a cookie, which is set before the banner goes.)
  // An element that was never on screen (a marker in the page, a banner still sliding in) cannot be seen leaving: for
  // that one autoconsent's own check stands. before: measure() below; without it only what is on screen now counts.
  function ruleOpen(rule, before) {
    const still = (sel, own) => {
      const was = before?.get(JSON.stringify(sel));
      const now = find(sel).some((el) => open(el, was?.text));
      if (was && now) was.seen = true;
      return !was || was.seen ? now : own(sel);
    };
    const step = (s, cond = false) => {
      if (s.negated || s.check === 'none') return null;
      if (s.any) { const r = s.any.map((x) => step(x)); return r.includes(true) ? true : r.includes(false) ? false : null; }
      if (s.if) return all((step(s.if, true) === false ? s.else : s.then) ?? []);
      const visible = s.visible ?? s.waitForVisible, exists = s.exists ?? s.waitFor;
      // Pressed before the banner showed (cookieconsent v3): its wrapper has no size and passes autoconsent's check for
      // ever. Nothing of it on screen for a while, nor the pressed button: the banner is gone.
      const neverCame = run?.button && !run.active && Date.now() - run.ended > APPEAR_MS && !shown(run.button);
      if (visible) return still(visible, (sel) => !neverCame && consent.domActions.elementVisible(sel, 'any'));
      if (exists) return cond ? find(exists).length > 0 : still(exists, (sel) => find(sel).length > 0);
      return null;
    };
    const all = (steps) => { const r = steps.map((x) => step(x)); return r.includes(false) ? false : r.includes(true) ? true : null; };
    return all(rule.detectPopup ?? []);
  }
  const popupSelectors = (steps, out = []) => {
    for (const s of steps ?? []) {
      for (const k of ['visible', 'waitForVisible', 'exists', 'waitFor']) if (s[k]) out.push(s[k]);
      for (const k of ['then', 'else', 'any']) popupSelectors(s[k], out);
    }
    return out;
  };

  // How the rule's elements look before the answer. Autoconsent may have them faded out for the moment (prehide).
  function measure(cmp, before) {
    for (const sel of popupSelectors(cmp.rule?.detectPopup)) {
      const key = JSON.stringify(sel), was = before.get(key) ?? { text: 0, seen: false }, els = find(sel);
      before.set(key, was);
      was.text = Math.max(was.text, ...els.map(textOf));
      was.seen ||= els.some((el) => open(el, was.text, true));
    }
  }

  // The banner around a pressed button: the nearest fixed or dialog box with real text. Catches a banner that loses its
  // button, or the element its rule looks for, and stays. Not a box that holds the page itself.
  function boxAround(button) {
    for (let e = button; e && e !== document.body && e !== document.documentElement; e = parentOf(e)) {
      const boxed = /^(fixed|sticky)$/.test(getComputedStyle(e).position) || e.matches('dialog, [role=dialog], [role=alertdialog], [aria-modal=true]');
      if (!boxed || textOf(e) < 40) continue;
      return e.querySelector('main, [role=main], article') ? null : { el: e, text: textOf(e) };
    }
    return null;
  }
  const boxOpen = (box) => !!box && box.el.isConnected && textOf(box.el) >= box.text / 2 && open(box.el, box.text);

  // A frame its page hid (display: none, moved away) has its own document unchanged.
  const frameShown = () => (window === window.top ? Promise.resolve(true) : new Promise((resolve) => {
    const io = new IntersectionObserver(([e]) => { io.disconnect(); resolve(e.isIntersecting); });
    io.observe(document.documentElement);
    setTimeout(() => { io.disconnect(); resolve(true); }, 300);
  }));

  async function gone(cmp, r = {}) {
    if (!(await frameShown())) return true;
    if (boxOpen(r.box)) return false;
    const seen = cmp.rule ? ruleOpen(cmp.rule, r.before) : null;
    if (seen !== null) return !seen;
    // Autoconsent's own code-based rules. Sourcepoint's popup check stays true for as long as its frame is there.
    if (cmp.name === 'Sourcepoint-frame') return !!r.button && !shown(r.button);
    return !(await cmp.detectPopup().catch(() => false));
  }
  // Twice in a row: some banners swap one layer for another.
  const goneForGood = async (cmp, r) => (await gone(cmp, r)) && (await wait(300), gone(cmp, r));

  // Every press during the steps, seen before the page's own handlers (which may navigate away at once).
  window.addEventListener('click', (e) => {
    if (!run) return;
    if (e.isTrusted) {
      // The user answers the banner: what happens next is not declutter's doing. Nothing pressed so far and no banner
      // box known: any click may be that.
      if (!run.active && (run.box ? e.composedPath().includes(run.box.el) : !run.clicks && !run.acted)) run.user = true;
      return;
    }
    if (!run.active) return;
    measure(run.rule, run.before);
    run.clicks += 1;
    run.button = e.composedPath()[0];
    run.box = boxAround(run.button) ?? run.box;
    progress(run);
  }, true);
  // A button in a frame of the same site is pressed in another window, where the listener above does not hear it.
  const { domActions } = consent, click = domActions.click;
  domActions.click = async (selector, ...rest) => {
    const inFrame = run?.active && find(selector)[0]?.ownerDocument !== document;
    const hit = await click.call(domActions, selector, ...rest);
    if (hit && inFrame) { run.clicks += 1; progress(run); }
    return hit;
  };
  const progress = (r) => send({ type: 'acceptProgress', cmp: r.cmp, clicks: r.clicks, acted: r.acted || r.clicks > 0 });

  async function accept({ cmp: name, steps }) {
    // Settings changed since this page asked: autoconsent is already answering on its own.
    if (consent.config.autoAction) return;
    const cmp = consent.foundCmp?.name === name ? consent.foundCmp : consent.rules.find((r) => r.name === name);
    if (!cmp) return;
    // No accept steps: let the user see the banner and answer it.
    if (steps && !steps.length) { consent.undoPrehide(); return; }
    const second = !!run;
    const r = run = { cmp: name, rule: cmp, clicks: 0, acted: false, active: false, user: false, box: null, button: null, before: new Map() };
    const report = (isGone) => send({ type: 'acceptOutcome', cmp: name, gone: isGone, clicks: r.clicks, acted: r.acted || r.clicks > 0 });
    // Two rules can know the same banner; the first one's answer may have closed it already.
    if (second && await goneForGood(cmp, r)) { report(true); return; }
    measure(cmp, r.before);

    if (steps && cmp.rule) cmp.rule.optIn = steps;
    consent.foundCmp = cmp;
    r.active = true;
    let ok = false;
    try { ok = await consent.doOptIn(); } catch (e) {
      console.warn('declutter: accept steps failed', name, e);
      consent.undoPrehide();
    }
    r.active = false;
    r.ended = Date.now();
    // Steps that accept through a function of the page leave no press to see.
    r.acted = ok && (!cmp.rule || pageSteps(steps));
    progress(r);
    for (const end = Date.now() + CHECK_MS; Date.now() < end; await wait(250)) {
      if (!(await goneForGood(cmp, r))) continue;
      if (!r.user) report(true);
      return;
    }
    report(false);
    late(cmp, r, report);
  }
  async function late(cmp, r, report) {
    for (const end = Date.now() + LATE_MS; Date.now() < end && r === run && !r.user;) {
      await wait(1000);
      if (await goneForGood(cmp, r)) { if (r === run && !r.user) report(true); return; }
    }
  }

  // The page reloaded after a press, before its banner was seen gone: it counts once this page stays without one. If the
  // banner is back, autoconsent finds it and the background starts over.
  async function recheck({ cmp: name }) {
    for (const end = Date.now() + 6000; document.readyState !== 'complete' && Date.now() < end;) await wait(100);
    for (const end = Date.now() + QUIET_MS; Date.now() < end; await wait(250)) if (consent.state.detectedPopups.length) return;
    const rule = consent.rules.find((x) => x.name === name)?.rule;
    if (rule && ruleOpen(rule)) return;
    send({ type: 'acceptOutcome', cmp: name, gone: true, clicks: 0, acted: false });
  }

  const inTurn = (fn) => (msg) => (queue = queue.then(() => fn(msg)).catch((e) => console.warn('declutter: accept', e)));
  return {
    accept: inTurn(accept),
    recheck,
    // Autoconsent's own "done" for these steps says only that they ended.
    owns: (msg) => !!run?.active && (msg.type === 'optInResult' || msg.type === 'autoconsentDone'),
  };
}

// Every frame. A rule presses by selector and does not read: on some pay walls its "refuse" button means "refuse and
// subscribe" (D5, D9). Before a rule's refuse press this collects the button, its banner's words and the other buttons,
// and asks the background, which has the word lists (pay-words.js). A pay wall: nothing is pressed, the rule's run ends
// there, and the banner is shown again for the user to decide.
import { clearLeftovers } from './leftovers.js';
import { drawnText, groupsNow, isScriptLink, pressLink } from './press.js';

const BUTTONS = 'button, a, [role=button], input[type=button], input[type=submit]';
const SWITCH = 'input:not([type=button], [type=submit], [type=image]), select, option, [role=switch], [role=checkbox]';
const MAX = 6000; // characters of the banner that are read; longer ones are lists of partners
const parentOf = (el) => el.parentElement ?? el.getRootNode()?.host ?? null;
const rootOf = (el) => el.shadowRoot ?? el;
const wordsOf = (el) => (el.shadowRoot ? [...el.shadowRoot.children].map((c) => c.innerText ?? '').join('\n') : el.innerText ?? '').trim();
const labelOf = (el) => (wordsOf(el) || el.value || el.getAttribute('aria-label') || el.title || drawnText(el)).toString().replace(/\s+/g, ' ').trim().slice(0, 200);

// The outermost fixed or dialog box around the button that does not hold the page itself (or its menu); a banner in its own frame is
// that frame; else the nearest box with text and a second button.
function bannerOf(button) {
  let box = null, near = null;
  for (let e = parentOf(button); e && e !== document.body && e !== document.documentElement; e = parentOf(e)) {
    if (rootOf(e).querySelector('main, [role=main], article, header nav')) break;
    const boxed = e.matches('dialog, [role=dialog], [role=alertdialog], [aria-modal=true]') || /^(fixed|sticky)$/.test(getComputedStyle(e).position);
    if (!boxed && near) continue;
    const text = wordsOf(e).length;
    if (boxed && text >= 40) box = e;
    if (!near && text >= 80 && rootOf(e).querySelectorAll(BUTTONS).length > 1) near = e;
  }
  return box ?? (window === window.top ? near : document.body);
}
// A link inside a sentence is not one of the choices.
const isChoice = (el) => el.tagName !== 'A' || el.getAttribute('role') === 'button' || wordsOf(parentOf(el) ?? el).length < labelOf(el).length * 1.5 + 10;

function read(button) {
  const box = bannerOf(button);
  const more = box ? [...rootOf(box).querySelectorAll(BUTTONS)].slice(0, 60).filter((el) => !el.contains(button) && !button.contains(el) && el.getClientRects().length) : [];
  const others = more.filter(isChoice).map(labelOf).filter(Boolean), links = more.filter((el) => !isChoice(el)).map(labelOf).filter(Boolean);
  const link = button.closest('a[href]'), page = (url) => url.split('#')[0]; // "#" stays here
  return { label: labelOf(button), others, links, text: box ? wordsOf(box).slice(0, MAX) : '', goes: link && page(link.href) !== page(location.href) ? link.href : '' };
}
// After a refusal: what is laid over the page, if anything, read the same way. Also inside a frame of the page itself, where some
// tools draw their banner and what comes after it (AppConsent on marine.meteoconsult.fr), and with buttons that are none by their tag.
const ANY_BUTTON = `${BUTTONS}, [onclick], [tabindex="0"], .btn, .button`;
export function laidOver() {
  const boxes = new Set();
  for (const [x, y] of [[0.5, 0.5], [0.5, 0.86], [0.5, 0.14]]) {
    let el = document.elementFromPoint(innerWidth * x, innerHeight * y), inFrame = window !== window.top;
    for (let px = innerWidth * x, py = innerHeight * y, i = 0; el && i < 8; i++) {
      let root = el.shadowRoot;
      if (el.tagName === 'IFRAME') {
        try { root = el.contentDocument; } catch { root = null; }
        if (root) { const r = el.getBoundingClientRect(); px -= r.left + el.clientLeft; py -= r.top + el.clientTop; inFrame = true; }
      }
      const inner = root?.elementFromPoint?.(px, py);
      if (!inner || inner === el) break;
      el = inner;
    }
    let over = null;
    for (let e = el; e && !/^(body|html)$/i.test(e.tagName); e = parentOf(e)) {
      if (rootOf(e).querySelector('main, [role=main], article, header nav')) break;
      const c = getComputedStyle(e);
      if (e.matches('dialog, [role=dialog], [role=alertdialog], [aria-modal=true]') || /^(fixed|sticky)$/.test(c.position) || c.position === 'absolute' && Number(c.zIndex) > 0) over = e;
    }
    over ??= inFrame && el ? el.ownerDocument.body : null;
    if (over) boxes.add(over);
  }
  return [...boxes].map((box) => {
    const all = [...rootOf(box).querySelectorAll(ANY_BUTTON)].slice(0, 80).filter((el) => el.getClientRects().length && labelOf(el));
    // Of a button in a button, the inner one; a wrapper of several is none.
    const own = all.filter((el) => !all.some((x) => x !== el && el.contains(x)));
    return { others: own.filter(isChoice).map(labelOf), links: own.filter((el) => !isChoice(el)).map(labelOf), text: wordsOf(box).slice(0, MAX) };
  }).filter((b) => b.others.length > 1);
}

// Some rules refuse through a function of the page (Cookiebot): there is no button, so the banner is found by the rule.
function readAll(cmp) {
  for (const sel of cmp.prehideSelectors ?? []) {
    for (const el of document.querySelectorAll(sel)) {
      const first = [...rootOf(el).querySelectorAll(BUTTONS)].find((b) => b.getClientRects().length);
      if (!first) continue;
      const { label, others, links, text } = read(first);
      return { label: '', others: [label, ...others], links, text, byFunction: true };
    }
  }
  return null;
}

// hurry(): is there somebody to take over from a rule that finds nothing to press?
export function guardPay(consent, send, hurry = () => false) {
  const { domActions } = consent;
  const refusing = () => consent.state.lifecycle === 'runningOptOut';
  // One question answers for every button of that banner: a rule that presses two in a row must not lose the second one
  // to the wait, with the banner closing meanwhile.
  let cleared = { text: null, labels: [], opens: [] };
  function reading(read) {
    let seen = null;
    try { seen = read(); } catch (e) { console.warn('declutter: pay guard', e); }
    return seen && !(seen.text === cleared.text && cleared.labels.includes(seen.label)) ? seen : null;
  }
  async function pays(seen) {
    const answer = await send({ type: 'payWall', cmp: consent.foundCmp?.name, ...seen }); // or its own type
    if (answer?.account) return 'account';
    if (!answer?.wall) {
      if (answer && !seen.byFunction) cleared = { text: seen.text, labels: answer.safe, opens: answer.opens };
      return false;
    }
    // Nothing answers by itself from here: the popup's "agree" (accept.js) needs autoconsent waiting.
    consent.config.autoAction = null;
    show();
    return true;
  }
  // Did this rule do anything that may have been its answer (a press, a function of the page, hiding the banner)? A switch
  // or a way to the settings is none.
  let pressed = false, opened = false, waiting = 0, how = ''; // how: for the debug switch
  const opening = new WeakSet();
  // This script world has its own click(): what is changed here, the page does not use.
  let ours = false, last = null, hid = false, groups = '';
  const ownClick = HTMLElement.prototype.click;
  try { HTMLElement.prototype.click = function click() { const was = ours; ours = true; try { return ownClick.call(this); } finally { ours = was; } }; } catch { /* then the banner's selectors decide */ }
  const inBanner = (path) => { const sel = consent.foundCmp?.prehideSelectors ?? []; return !sel.length || path.some((el) => el.nodeType === 1 && sel.some((x) => { try { return el.matches(x); } catch { return true; } })); };
  window.addEventListener('click', (e) => { // rules that press by themselves are heard here too
    if (e.isTrusted || !refusing() || e.target.matches?.(SWITCH)) return;
    // The page presses things too (a slider, stych.fr). A press that is not ours and not in the banner is no answer.
    if (!ours && !inBanner(e.composedPath())) return;
    if (e.composedPath().some((x) => opening.has(x))) opened = true; else { pressed = true; how ||= `a click on ${e.target.tagName}#${e.target.id}`; }
  }, true);
  // Shows the banner again. Sourcepoint's banner is in a frame, and a rule of the page around it (sourcepoint-top) hides
  // that frame whatever it says: its styles go, and stay away.
  let wall = false;
  let offers = null, tidied = false, kept = false; // kept: a rule was stopped from hiding a box that offers a refusal
  // The rule's own refusal, pressed in another of its steps (shopquarters), is no reason to stop it.
  const itsOwn = (el, steps = consent.foundCmp?.rule?.optOut) => [].concat(steps ?? []).some((s) => [s.click, s.waitForThenClick].flat().some((sel) => { try { return typeof sel === 'string' && el.matches(sel); } catch { return false; } }) || ['then', 'else', 'any'].some((k) => s[k] && itsOwn(el, s[k])));
  const refusable = async (target) => {
    if (!hurry()) return false; // nobody would answer it: hidden, as ever
    const labels = [];
    try {
      for (const box of target.nodeType ? [target] : domActions.elementSelector(target)) for (const el of [box, ...rootOf(box).querySelectorAll(BUTTONS)]) if (el.matches(BUTTONS) && el.getClientRects().length && getComputedStyle(el).visibility === 'visible' && isChoice(el) && !itsOwn(el)) labels.push(labelOf(el));
    } catch (e) { console.warn('declutter: pay guard', e); }
    return labels.length > 0 && !!(await send({ type: 'offersRefusal', labels: labels.filter(Boolean).slice(0, 40) }));
  };
  const tidy = () => { if (!tidied) { tidied = true; clearLeftovers().catch(() => {}); } };
  function show() {
    wall = true;
    consent.undoPrehide();
    document.getElementById('autoconsent-css-rules')?.remove();
  }
  for (const name of ['hide', 'stylesheet', 'setStyle', 'addStyle', 'removeClass']) {
    const style = domActions[name];
    domActions[name] = (...args) => {
      if (!refusing()) return style.apply(domActions, args);
      if (wall) return true;
      // A rule for notices with nothing to refuse, on a box that offers a refusal all the same: not hidden, the rule fails.
      if (consent.foundCmp?.isCosmetic && (name === 'hide' || name === 'setStyle' && /display:\s*none/.test(args[1] ?? ''))) {
        return (offers ??= refusable(args[0])).then((yes) => {
          if (yes) return !(kept = true);
          pressed = true;
          how ||= name;
          tidy();
          return style.apply(domActions, args);
        });
      }
      // Found no button and hides the banner instead (consentmanager.net): a pay wall is not to vanish as "refused".
      const seen = name === 'hide' && !pressed && !consent.foundCmp?.isCosmetic && reading(() => readAll(consent.foundCmp));
      pressed = hid = true;
      how ||= name;
      if (seen) pays(seen);
      return style.apply(domActions, args);
    };
  }
  // A rule waits 10 s for a refuse button that is not there. With the general refuser on, 4 will do: it is next.
  const waitThenClick = domActions.waitForThenClick;
  domActions.waitForThenClick = (target, timeout = 10000, ...rest) => waitThenClick.call(domActions, target, refusing() && hurry() && !pressed && !opened ? Math.min(timeout, 4000) : timeout, ...rest);
  let asked;
  const ask = (known) => {
    const seen = consent.foundCmp && reading(() => readAll(consent.foundCmp));
    return seen && seen.text !== known ? pays(seen) : false;
  };
  const never = () => new Promise(() => {}); // the rule's next steps never run, so it reports neither done nor failed
  for (const name of ['click', 'clickElement']) {
    const press = domActions[name];
    domActions[name] = async (target, ...rest) => {
      const button = refusing() && (name === 'click' ? domActions.elementSelector(target)[0] : target);
      const seen = button && !button.matches(SWITCH) && reading(() => read(button));
      // The same for the ones that press their cross or "OK" (notices.js) where a button beside it refuses.
      if (button && consent.foundCmp?.isCosmetic && !/deny|declin|reject|refus/i.test(String(target?.className ?? target))) {
        const box = bannerOf(button);
        const own = await send({ type: 'offersRefusal', labels: [labelOf(button)] });
        if (box && !own && await (offers ??= refusable(box))) return !(kept = true);
        tidy();
      }
      waiting++; // some rules do not wait for their press (TrustArc's)
      // Its refuse button came after the rule was chosen: this press is the whole answer, no window of its settings follows.
      if (button?.id === 'truste-consent-required' && consent.foundCmp?.name === 'TrustArc-top') consent.foundCmp._optOutDone = true;
      const paid = seen && await pays(seen);
      if (paid === 'account') { waiting--; return false; } // no answer for somebody without an account: the rule has failed
      if (paid) { waiting--; return never(); }
      // A button of the settings layer does not say what the banner in front of it does: the banner is read as well, once.
      if (seen && await (asked ??= ask(seen.text))) { waiting--; return never(); }
      // Gone while the background answered: the press still counts, as it did when it came at once.
      if (button && !button.matches(SWITCH)) {
        if (cleared.opens.includes(labelOf(button))) opening.add(button); else { last = button; pressed = true; how ||= `the rule's click on “${labelOf(button).slice(0, 40)}”`; }
      }
      waiting--;
      if (button && !rest[0] && isScriptLink(button)) { await pressLink(button); return true; }
      if (seen && name === 'click' && !domActions.elementSelector(target).length) { button.click(); return true; }
      return press.call(domActions, target, ...rest);
    };
  }
  const refuse = consent.doOptOut;
  consent.doOptOut = () => {
    asked = undefined;
    offers = null;
    kept = false;
    groups = groupsNow();
    const cmp = consent.foundCmp;
    if (cmp) {
      // Its steps may be optional: the box stays all the same, so it has not refused.
      const { optOut } = Object.getPrototypeOf(cmp);
      cmp.optOut = async (...args) => { 
        const did = await optOut.apply(cmp, args);
        if (kept) return false;
        // A notice its rule could not take away, or pressed a hidden button of: hidden here, by the same rules as above.
        const sel = cmp.isCosmetic && !wall && refusing() ? (cmp.prehideSelectors ?? []).filter((x) => { try { return !x.includes('body') && domActions.elementVisible(x, 'any'); } catch { return false; } }) : [];
        if (sel.length && await domActions.hide(sel.join(','))) return true;
        return kept ? false : did;
      };
      const { mainWorldEval } = Object.getPrototypeOf(cmp);
      cmp.mainWorldEval = async (...args) => {
        if (refusing() && await (asked ??= ask())) return never();
        const did = await mainWorldEval.apply(cmp, args);
        // Only a plain false says that nothing was done.
        if (refusing() && did !== false) { pressed = true; how ||= 'a function of the page'; }
        return did;
      };
    }
    return refuse.call(consent);
  };
  // Sourcepoint's own pay button (type 9) makes its rule stop in the frame, while the rule around the frame hides it all
  // the same. No press to guard then: the wall is reported from here. With a refusal beside it, it is none.
  const frame = consent.rules.find((r) => r.name === 'Sourcepoint-frame');
  if (frame) {
    const { detectPopup } = Object.getPrototypeOf(frame);
    let told = false;
    frame.detectPopup = async () => {
      const open = await detectPopup.call(frame);
      if (!open && !told && document.querySelector('.sp_choice_type_9') && !document.querySelector('.sp_choice_type_13, .sp_choice_type_REJECT_ALL')) {
        told = true;
        consent.foundCmp ??= frame; // for the popup's "agree"
        await pays({ type: 'payButton', byFunction: true });
      }
      return open;
    };
  }
  // A rule ended without a press that could have been the answer, whatever it says itself. Is the banner still there? Then
  // it is a wall or simply not answered. Resolves true when it was a wall.
  async function unanswered(msg) {
    const { foundCmp } = consent;
    await new Promise((r) => setTimeout(r, 600));
    while (waiting) await new Promise((r) => setTimeout(r, 100));
    if (pressed) return false;
    if (!opened && !(await foundCmp?.detectPopup?.().catch(() => false))) return false;
    if (wall || await ask()) return true;
    if (msg.result) await send({ type: 'notAnswered', cmp: msg.cmp });
    return false;
  }
  // The rule failed, and all it pressed was no button that answers; the banner stands as before: nothing was answered.
  async function missed(msg) {
    const { foundCmp } = consent;
    if (msg.result || hid || !last || wall) return false;
    const label = labelOf(last);
    await new Promise((r) => setTimeout(r, 1200));
    if (label && await send({ type: 'answers', label })) return false;
    if (!(await foundCmp?.detectPopup?.().catch(() => false))) return false;
    pressed = false;
    return true;
  }
  return { show, missed, groups: () => groups, how: () => how, pressed: () => pressed, opened: () => opened, unanswered };
}

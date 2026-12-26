// Every frame. A rule presses by selector and does not read: on some pay walls its "refuse" button means "refuse and
// subscribe" (D5, D9). Before a rule's refuse press this collects the button, its banner's words and the other buttons,
// and asks the background, which has the word lists (pay-words.js). A pay wall: nothing is pressed, the rule's run ends
// there, and the banner is shown again for the user to decide.
const BUTTONS = 'button, a, [role=button], input[type=button], input[type=submit]';
const SWITCH = 'input:not([type=button], [type=submit], [type=image]), select, option, [role=switch], [role=checkbox]';
const MAX = 6000; // characters of the banner that are read; longer ones are lists of partners
const parentOf = (el) => el.parentElement ?? el.getRootNode()?.host ?? null;
const rootOf = (el) => el.shadowRoot ?? el;
const wordsOf = (el) => (el.shadowRoot ? [...el.shadowRoot.children].map((c) => c.innerText ?? '').join('\n') : el.innerText ?? '').trim();
const labelOf = (el) => (wordsOf(el) || el.value || el.getAttribute('aria-label') || el.title || '').toString().replace(/\s+/g, ' ').trim().slice(0, 200);

// The outermost fixed or dialog box around the button that does not hold the page itself; a banner in its own frame is
// that frame; else the nearest box with text and a second button.
function bannerOf(button) {
  let box = null, near = null;
  for (let e = parentOf(button); e && e !== document.body && e !== document.documentElement; e = parentOf(e)) {
    if (rootOf(e).querySelector('main, [role=main], article')) break;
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
  const others = box ? [...rootOf(box).querySelectorAll(BUTTONS)].slice(0, 60)
    .filter((el) => !el.contains(button) && !button.contains(el) && el.getClientRects().length && isChoice(el)).map(labelOf).filter(Boolean) : [];
  return { label: labelOf(button), others, text: box ? wordsOf(box).slice(0, MAX) : '' };
}

// Some rules refuse through a function of the page (Cookiebot): there is no button, so the banner is found by the rule.
function readAll(cmp) {
  for (const sel of cmp.prehideSelectors ?? []) {
    for (const el of document.querySelectorAll(sel)) {
      const first = [...rootOf(el).querySelectorAll(BUTTONS)].find((b) => b.getClientRects().length);
      if (!first) continue;
      const { label, others, text } = read(first);
      return { label: '', others: [label, ...others], text, byFunction: true };
    }
  }
  return null;
}

export function guardPay(consent, send) {
  const { domActions } = consent;
  const refusing = () => consent.state.lifecycle === 'runningOptOut';
  // One question answers for every button of that banner: a rule that presses two in a row must not lose the second one
  // to the wait, with the banner closing meanwhile.
  let cleared = { text: null, labels: [] };
  function reading(read) {
    let seen = null;
    try { seen = read(); } catch (e) { console.warn('declutter: pay guard', e); }
    return seen && !(seen.text === cleared.text && cleared.labels.includes(seen.label)) ? seen : null;
  }
  async function pays(seen) {
    const answer = await send({ type: 'payWall', cmp: consent.foundCmp?.name, ...seen });
    if (!answer?.wall) {
      if (answer && !seen.byFunction) cleared = { text: seen.text, labels: answer.safe };
      return false;
    }
    // Nothing answers by itself from here: the popup's "agree" (accept.js) needs autoconsent waiting.
    consent.config.autoAction = null;
    show();
    return true;
  }
  // Shows the banner again. Sourcepoint's banner is in a frame, and a rule of the page around it (sourcepoint-top) hides
  // that frame whatever it says: its styles go, and stay away.
  let wall = false;
  function show() {
    wall = true;
    consent.undoPrehide();
    document.getElementById('autoconsent-css-rules')?.remove();
  }
  for (const name of ['hide', 'stylesheet']) {
    const style = domActions[name];
    domActions[name] = (...args) => (wall && refusing() ? true : style.apply(domActions, args));
  }
  const never = () => new Promise(() => {}); // the rule's next steps never run, so it reports neither done nor failed
  for (const name of ['click', 'clickElement']) {
    const press = domActions[name];
    domActions[name] = async (target, ...rest) => {
      const button = refusing() && (name === 'click' ? domActions.elementSelector(target)[0] : target);
      const seen = button && !button.matches(SWITCH) && reading(() => read(button));
      if (seen && await pays(seen)) return never();
      // Gone while the background answered: the press still counts, as it did when it came at once.
      if (seen && name === 'click' && !domActions.elementSelector(target).length) { button.click(); return true; }
      return press.call(domActions, target, ...rest);
    };
  }
  const refuse = consent.doOptOut;
  consent.doOptOut = () => {
    const cmp = consent.foundCmp;
    if (cmp) {
      const { mainWorldEval } = Object.getPrototypeOf(cmp);
      let asked;
      const ask = () => { const seen = reading(() => readAll(cmp)); return seen ? pays(seen) : false; };
      cmp.mainWorldEval = async (...args) => (refusing() && await (asked ??= ask()) ? never() : mainWorldEval.apply(cmp, args));
    }
    return refuse.call(consent);
  };
  return { show };
}

// Reads the boxes on the page and decides what, if anything, to press. Presses nothing itself. When a box is not
// plainly a cookie banner with a plain refusal, the answer is null.
import { COOKIE, PRIVACY, norm } from './general-text.js';
import * as W from './general-words.js';
import { drawnText } from './press.js';
import { DIALOG, MANY_ELEMENTS, candidates, deepAll, deepText, floating, named, onScreen, parentOf, shadowOf, shown, textOf } from './general-find.js';

const has = (list, t) => list.test(t);
const purposesIn = (t, skip = []) => W.PURPOSES.filter((p, i) => !skip.includes(i) && p.test(t)).length;
const CATEGORY = [0, 1]; // analytics, ads: never part of "necessary"

// "No problem", "do not show again".
const NOT_NO = /problem|probleem|проблем|bezwa|objec|einwand|pokaz|affich|anzeig|verberg|benachricht|zobraz|show|mostr|visa_|naytt|vis_|sluit|clos|schlie|zavr|ferm|chiud|cerr/;

// "Necessary, statistics and marketing": says yes to more than what is needed. The items are told apart by their commas and
// "and"s; whatever is left of one after the words for accepting, saving, only and cookies is something more, also when no
// list knows the word. 'more': a kind of cookie nobody needs; 'unknown'; or ''.
const PLAIN = [W.ACCEPT, W.SAVE_VERB, W.ONLY, W.ALL, W.YES, W.CLOSE, W.USE, W.NECESSARY, W.SELECTED, W.SITE, W.DONE, W.BASIC, COOKIE];
const COMMON = /^(?:\p{L}{1,3}|with|weiter|mit|avec|nadale|dalej|dale|further|page|seite|thanks|thank|please|bitte|banner|strictly|strict|unbedingt|absolut|zwingend|strikt|strengt|teknisk|technicky|the|those|dem|den|these|cookies|dalsi|only|verder|surfen|browsing|gaan|navig\p{L}*|devam|continu\p{L}*|prosegu\p{L}*|pokrac\p{L}*|kontynu\p{L}*|fortf\p{L}*|fortsa\p{L}*|fortse\p{L}*|jatka|tovabb)$/u;
const extra = (text) => norm(text).trim().split(' ').filter((w) => w && !COMMON.test(w) && !PLAIN.some((l) => l.test(` ${w} `)));
export function namesMore(raw) {
  const t = norm(raw), items = String(raw).split(W.JOINER).filter((x) => /\p{L}/u.test(x));
  if (!has(W.NECESSARY, t) && !has(W.BASIC, t)) return '';
  if (has(W.OPTIONAL_KIND, t) || CATEGORY.some((i) => W.PURPOSES[i].test(t))) return 'more';
  if (items.length < 2) return '';
  let found = '';
  for (const item of items) {
    const left = extra(item);
    if (W.NO.test(norm(item)) || !left.length || has(W.NECESSARY, norm(item))) continue;
    if (left.some((w) => W.PURPOSES.slice(0, 5).some((p) => p.test(` ${w} `)) || W.FUNCTIONAL.test(` ${w} `) || W.SETTINGS.test(` ${w} `) && /^(?:prefer|praefer|prafer|preval)/.test(w))) return 'more';
    found = 'unknown';
  }
  return found;
}

// "Reject Utiq now": refuses one partner, not what the banner asks. What is left of a refusal after every word that belongs
// in one is a name. Strict, for boxes that also offer paying and for links inside a sentence; classify() itself only knows
// the common names.
const VENDOR = / (?:utiq|trustpid|netid|google|facebook|meta|youtube|instagram|tiktok|twitter|linkedin|pinterest|snapchat|whatsapp|hotjar|clarity|matomo|criteo|outbrain|taboola|teads|liveramp|id5|amazon|microsoft|bing|vimeo|spotify|hubspot|doubleclick|adobe|comscore|nielsen|permutive|sourcepoint|didomi|onetrust|firstid|first id|unified id|contentpass|freechoice)(?= )/;
const REFUSAL_WORDS = [...PLAIN, W.FUNCTIONAL, W.OPTIONAL, W.CONSENT_NOUN, W.TRACK, W.DATA, W.NEGATION, W.NO_SHORT, W.OPTIONAL_KIND, W.CHANGE, ...W.PURPOSES,
  / (?:jetzt|ahora|maintenant|adesso|agora|teraz|nyni|nicht|niet|except|sauf|excepte|excepto|salvo|tranne|ausser|poursuivre|externe|inhalte|autres|toate|sale|sell|selling|share|sharing|personal|targeted|information|prefier\p{L}*|prefir\p{L}*|prefer\p{L}*|celelalte|wszystkie|dienste|extras|tools|einverstanden|datenerfassung|verarbeitungen|inutiles|innych|inne|pliki|plikow|poti|zdaj|sada|sega|now|today|zaraz|tagad|dabar|kohe|heti|nuna|simdi|τωρα|сега|сада|зараз|which|that|are|ich|bin|nie|ezeket|oket|gach|ceann|leis|lean|aghaidh|dawk|cele|urile|afram|halda|jatka|(?:strict|feltetl|noustum|glac|samth|продолж|прифа)\p{L}*) /u];
export const namesOne = (label) => {
  const t = norm(label), known = (m) => m.replace(/[^ ]/g, '#'); // a word the lists know the beginning of is known
  return VENDOR.test(t) || t.replace(W.WITHOUT_CONSENT, known).replace(W.REJECT, known).replace(W.BROWSE, known).trim().split(' ').some((w) => w.length > 2 && !w.includes('#') && !COMMON.test(w) && !REFUSAL_WORDS.some((l) => l.test(` ${w} `)));
};
const NOT_NEEDED = / \p{L}+ (?:ikke|ikkje|inte|icke|ej|niet|nicht|ekki) (?:(?:strengt|strikt|unbedingt|absolut|teknisk|technisch) )?(?:nodvend|nodvand|noodzak|notwend|erforder|essen|esent|necess|funk|paakrev|pakrev|pakrav|naudsyn|kraevd|kravd)\p{L}*/u;
const ACCOUNT = / (?:creer un compte|creat\p{L}* (?:an )?account|sign up|register|registrier\p{L}*|registrar\p{L}*|registrat\p{L}*|registrer\p{L}*|registreer|inscri\p{L}*|iscriv\p{L}*|konto\p{L}*|soutenir|support us|unterstutzen)(?= )/u;

// "Manage consent", "Einwilligung verwalten": the consent as a thing, and nothing but a word for the settings and small ones beside it.
const managesConsent = (t) => {
  const left = t.replace(W.CONSENT_NOUN, ' ');
  return left !== t && !W.AND.test(t) && !has(W.ACCEPT, left) && (has(W.SETTINGS, left) || / sprava /.test(left)) && !/ personali/.test(left) && left.trim().split(/ +/).every((w) => w.length < 4 || W.SETTINGS.test(` ${w} `) || COOKIE.test(` ${w} `) || /^(?:sprava|your|ihre|deine|meine|votre|vostro|vostre|dina|dine)$/.test(w));
};

// What pressing a button with this text does: reject | nec (a bare "necessary") | no | accept | settings | save | pay | other.
export function classify(raw) {
  const t = norm(raw);
  const words = t.trim().split(' ').length;
  if (/^[\s×✕✖✗╳xX⨯]{1,3}$/.test(String(raw))) return 'close';
  if (t.length < 4 || t.length > 110 || words > 14 || /[?？]\s*$/.test(String(raw).trim())) return 'other';
  // Rows of a list ("13. Save privacy choices", "Necessary cookies 3") and sentences that are links are no answers.
  if (/^\s*(?:\p{L}{1,12}\s+){0,2}\d+\s*[.):–-]\s|\p{L}\s+\(?\d+\)?\s*$/u.test(String(raw)) || words > 5 && /[.:]\s*$/.test(String(raw).trim()) || words > 4 && /\p{L}{2}[.!]\s+\p{Lu}/u.test(String(raw))) return 'other';
  if (W.acceptsInstead(raw)) return 'accept';
  if (has(W.PAY, t) || W.costsAccount(raw)) return 'pay';
  if (has(W.BUYS, t) && !W.WITHOUT.test(t) && t.replace(W.REJECT, ' ') !== t) return 'pay'; // "buy access and refuse" (hvilkenbil.dk)
  if (W.refusesToLearn(raw)) return 'other';
  if (W.learnMore(raw)) return 'other';
  if (has(W.OTHER, has(W.SAVE_VERB, t) ? t.replace(W.AND_LEAVE, ' ') : t) || has(W.DOCUMENT, t) && !has(W.ACCEPT, t) && !(has(W.SETTINGS, t) && !W.COOKIE_POLICY_NAME.test(t))) return 'other';
  if (W.NO.test(t)) return 'no';
  // "No, I agree": nothing we understand.
  if (/^\s*\p{L}{2,5}\s*[,:–—-]\s/u.test(String(raw)) && W.NO_START.test(t) && classify(String(raw).replace(/^\s*\p{L}+\s*[,:–—-]\s*/u, '')) === 'accept') return 'other';
  // "Accepter ikke-nødvendige": accepts what is not necessary.
  const extras = t.replace(NOT_NEEDED, ' ');
  if (extras !== t && has(W.ACCEPT, t.replace(/ (?:ikke|ikkje|inte|icke|ej|niet|nicht|ekki) .*/, ' ')) && extras.replace(W.REJECT, '') === extras) return 'accept';
  const not = t.replace(W.DISAGREE, ' ');
  if (not !== t && words < 8 && !W.isPaid(String(raw), t) && !VENDOR.test(t) && !ACCOUNT.test(t)) {
    const left = not.replace(W.CONSENT_NOUN, ' ').replace(new RegExp(W.OPTIONAL.source, 'gu'), ' ');
    if (!has(W.ACCEPT, left) && !has(W.SETTINGS, left) && !has(W.CHANGE, left) && !has(W.CHOOSE, left) && !has(W.LOOK, left) && !NOT_NO.test(left)) return 'reject';
  }
  if (words > 3 && has(W.SENTENCE, t) || W.STATE.test(t)) return 'other';
  if (has(new RegExp(W.CATEGORY_WORD.source, 'u'), t) && t.replace(W.CATEGORY_WORD, '').replace(W.REJECT, '') === t.replace(W.CATEGORY_WORD, '') && t.replace(W.REJECT, '') !== t) return 'other';
  let rest = t.replace(W.WITHOUT_CONSENT, ' ');
  if (rest !== t) rest = rest.replace(W.BROWSE, ' ');
  rest = rest.replace(W.REJECT, ' ');
  const refuses = rest !== t;
  if (VENDOR.test(t) && (refuses || has(W.ONLY, t) || has(W.NECESSARY, t))) return 'other';
  const only = has(W.ONLY, t), optional = has(W.OPTIONAL, t), all = has(W.ALL, t);
  const necessary = has(W.NECESSARY, optional ? t.replace(new RegExp(W.OPTIONAL.source, 'gu'), ' ') : t);
  const category = CATEGORY.some((i) => W.PURPOSES[i].test(t));
  if (refuses) {
    if (ACCOUNT.test(t) || W.hasPrice(String(raw))) return 'other';
    rest = rest.replace(new RegExp(W.OPTIONAL.source, 'gu'), ' ').replace(W.CONSENT_NOUN, ' ').replace(/ personali\p{L}* (?=\p{L})/u, ' ');
    if (!necessary && has(W.ACCEPT, rest)) return 'other'; // "accept or reject"
    if (has(W.CHANGE, rest)) return 'other';
    if (!necessary && has(W.SETTINGS, rest)) return 'settings'; // "set or reject cookies"
    return 'reject';
  }
  const more = !optional && namesMore(raw);
  if (more && !(only && has(W.FUNCTIONAL, t) && !category && !has(W.OPTIONAL_KIND, t))) return more === 'more' && !only && !W.WITHOUT.test(t) && !W.NO_START.test(t) && !has(W.NO_SHORT, t) ? 'accept' : 'other';
  if (has(W.PURPOSE_NAME, t) && (has(W.SAVE_VERB, t) || has(W.USE, t))) return 'other';
  if (only && !category && !optional && has(W.FUNCTIONAL, t)) return 'reject'; // "only functional": the Dutch and German word for necessary
  if (necessary && !optional && !category) {
    if (all && has(W.ACCEPT, t) && !only) return 'accept'; // "accept all, necessary included"
    if (only || has(W.ACCEPT, t) || (has(W.USE, t) && has(COOKIE, t)) || (has(W.SAVE_VERB, t) && !has(W.SETTINGS, t))) return 'reject';
    if (!has(W.PURPOSE_NAME, t) && !has(W.LOOK, t) && W.goesOnWithNeeded(t)) return 'reject';
    if (has(W.SETTINGS, t)) return 'settings';
    return 'nec';
  }
  // "Select all and close" (knjizni-sejem.si) switches everything on, whatever else the word for choosing stands for.
  if (all && (has(W.ACCEPT, t) || has(W.SAVE_VERB, t) || has(W.SELECTED, t) || has(W.CHOOSE, t) || has(W.MARKS, t))) return 'accept';
  if (has(W.SAVE_VERB, t)) return 'save';
  if (has(W.SELECTED, t) && (has(W.ACCEPT, t) || only)) return 'save';
  // "No, let me choose" is a way to the settings, "no, accept" nothing we understand.
  if (has(W.WHY_NOT, t)) return 'accept';
  const no = W.NO_START.test(t) || W.NO_END.test(t) || has(W.NO_SHORT, t) || W.WITHOUT.test(t) || (only && !category && !optional && words > 1) || has(W.BASIC, t);
  if (no && NOT_NO.test(t)) return has(W.CLOSE, t) ? 'close' : 'other';
  if (no) {
    if (has(W.SETTINGS, t) || has(W.CHOOSE, t)) return 'settings';
    if (all && (has(W.YES, t) || words < 2) || has(W.ACCEPT, t) && !has(W.BASIC, t)) return has(W.ACCEPT, t) ? 'accept' : 'other';
    return category && !W.NO_START.test(t) ? 'other' : 'no';
  }
  if (has(W.ACCEPT, t)) return managesConsent(t) ? 'settings' : 'accept';
  // "Personalised ads and content, ad measurement": what the cookies are for, the name of a row.
  const plainly = t.replace(/ \p{L}*(?:personali|personnalis|personaliz|personoi|персонал)\p{L}*(?= )/gu, ' ');
  if (plainly !== t && !has(W.SETTINGS, plainly) && !has(W.CHOOSE, plainly) && (W.PURPOSES[1].test(plainly) || W.CONTENT.test(plainly))) return 'other';
  if (has(W.SETTINGS, t) || has(W.CHOOSE, t) || W.viewsPurposes(t)) return 'settings';
  if (has(W.DONE, t)) return 'save';
  if (has(W.CLOSE, t) && words < 5) return 'close';
  if (has(W.YES, t) && words < 8) return 'accept';
  if (all && (has(COOKIE, t) || words === 1)) return 'accept';
  return 'other';
}

// Is this button a refusal that costs nothing, in a box that also talks about subscribing? "Continue without accepting" and
// "only necessary" say so themselves. A plain "reject" does unless a sentence of the box sets paying against accepting or
// refusing ("accept, or subscribe").
// buttons: the other labels in the box. "Refuse and pay" among them says what refusing costs here.
export function freeRefusal(label, text, buttons = []) {
  const t = norm(label);
  if (classify(label) !== 'reject' || W.isPaid(label, t) || namesOne(label)) return false;
  if (saysFree(label) || W.NECESSARY.test(t) || W.BASIC.test(t)) return true;
  if (buttons.some(paidRefusal)) return false;
  return !text.split(/(?<=[.!?])\s|\n/).some((s) => { const x = norm(s); return W.isPaid(s, x) && (x.replace(W.REJECT, '') !== x || W.ACCEPT.test(x) || W.OR.test(x)); });
}
// "Refuse and pay", "refuse and subscribe".
export const paidRefusal = (label) => { const t = norm(label); return (W.isPaid(label, t) || classify(label) === 'pay') && t.replace(W.REJECT, '') !== t; };
// Does a box ask for consent? It says that cookies are used, or it has a button that refuses consent for money ("still refuse, I want to pay").
export const asksForConsent = (text, labels) => W.tellsOfCookies(text, labels) || labels.some(paidRefusal) && W.CONSENT_NOUN.test(norm(text));
export const saysFree = (label) => { const t = norm(label); return classify(label) === 'reject' && !W.isPaid(label, t) && t.replace(W.WITHOUT_CONSENT, '') !== t; };

// "Log in or subscribe" beside "accept" and a button for the settings, in a box that does not say a word about paying: for those who have
// an account. With "subscribe" on a button of its own, or in the text, it is accept or pay.
export const accountOnly = (labels, text) => {
  const pays = labels.filter((l) => classify(l) === 'pay' || W.isPaid(l, norm(l)));
  if (!pays.length || !pays.every((l) => W.MEMBER.test(norm(l)) && !W.hasPrice(l)) || !labels.some((l) => classify(l) === 'accept') || !labels.some((l) => classify(l) === 'settings')) return false;
  const rest = pays.reduce((x, l) => x.split(l).join(' '), text);
  return W.tellsOfCookies(rest, labels.filter((l) => !pays.includes(l))) && !W.isPaid(rest, norm(rest));
};

const REAL = 'button,a,input[type=button],input[type=submit],[role=button],[role=link]';
const NAMED_BUTTON = /(^|[-_ ])(btn|button|reject|decline|deny|refuse|accept|agree|allow|save|settings)/i;
// Names of what holds buttons or stands beside them: "button-info-text", "cookie-adjust-buttons-wrapper".
const AROUND = /buttons|btns|wrap|contain|group|holder|text|info|title|desc|content|header|footer|section|(^|[-_])(row|col|bar|area|list)([-_]|$)/i;
const buttonNamed = (el) => NAMED_BUTTON.test(el.tagName) || `${el.getAttribute('class') ?? ''} ${el.id}`.split(/\s+/).some((w) => NAMED_BUTTON.test(w) && !AROUND.test(w));
// Plainly a button of its own.
const OWN = `${REAL},[tabindex="0"],[onclick],.btn,.button`;
// What holds two buttons is none itself ("Customise Accept").
const holdsTwo = (el) => !el.matches('button') && [...el.querySelectorAll(OWN)].filter((x) => labelOf(x) && ![...x.querySelectorAll(OWN)].some(labelOf) && shown(x)).length > 1;
const attrText = (el) => (el.matches('input') ? el.value : '') || el.getAttribute('aria-label') || el.title || el.querySelector?.('img[alt]')?.alt || '';
export function labelOf(el) {
  return (deepText(el).trim() || attrText(el) || drawnText(el)).replace(/\s+/g, ' ').trim();
}
function kindOf(el) {
  const label = labelOf(el);
  let kind = classify(label);
  // The name read out to screen readers settles a vague label, and blocks one it contradicts.
  const aria = el.getAttribute('aria-label');
  if (aria && aria !== label) {
    const spoken = classify(aria);
    if (['no', 'other', 'nec', 'close'].includes(kind) && spoken === 'reject') kind = 'reject';
    else if (kind === 'other' && spoken === 'close') kind = 'close';
    else if (kind === 'reject' && spoken === 'accept') kind = 'other';
    // Seen: "More information"; read out: "More information: configure your consent" (Didomi).
    else if (kind === 'other' && el.matches('button,[role=button]') && norm(aria).startsWith(norm(label)) && classify(aria.replace(/^[^:–—-]*[:–—-]\s+/, '')) === 'settings') kind = 'settings';
  }
  // The head of a row that folds out names the row ("Necessary", "Store information…").
  if (['reject', 'no', 'nec', 'save'].includes(kind) && el.matches('[aria-expanded],[role=tab],summary')) kind = 'other';
  if (kind === 'settings' && el.matches('[role=tab][aria-selected=true]')) kind = 'other'; // the tab that is open already
  // A cross drawn with an icon, without a word.
  if (kind === 'other' && !label && /(^|[-_ ])(close|dismiss)/i.test(`${el.getAttribute('class') ?? ''} ${el.id}`)) kind = 'close';
  return { el, label, kind };
}

// A link inside a sentence: there are words around it that are no links or buttons themselves.
const inText = (b) => {
  if (!b.el.matches('a:not([role=button])')) return false;
  const row = parentOf(b.el), said = deepText(row).trim().length;
  if (said <= b.label.length * 1.5 + 10) return false;
  const beside = [...row.querySelectorAll('a,button,[role=button]')].filter((x) => x !== b.el && !x.contains(b.el) && !x.parentElement.closest('a,button,[role=button]'));
  return said - beside.reduce((n, x) => n + (x.innerText?.trim().length ?? 0), 0) > b.label.length + 10;
};

// "If you agree to these cookies, mark your choice:" on an element that is no button by its tag.
const SENTENCE_END = /\S+\s+\S+\s+\S+\s+\S+.*[.:。]\s*$/;
// The buttons a person sees in the box. A link to another page is no button.
export function controls(box, all = deepAll(box, MANY_ELEMENTS)) {
  const picked = new Set();
  // Hundreds of partners in a list: what answers stands before or after them.
  const ends = all.length > 6000 ? [...all.slice(0, 3000), ...all.slice(-3000)] : all;
  for (const el of ends) {
    if (el.matches(REAL)) { if (!holdsTwo(el)) picked.add(el); }
    else if (/^(div|span|li|p|b|strong)$/i.test(el.tagName) || el.tagName.includes('-')) {
      if (el.childElementCount > 4 || el.textContent.length > 120) continue;
      const within = el.closest('button,a,label,[role=button]');
      if (within && (within.matches('label') || !holdsTwo(within))) continue;
      if (el.hasAttribute('onclick') || el.getAttribute('tabindex') === '0' || buttonNamed(el)
        || (el.textContent.trim() && !el.childElementCount && getComputedStyle(el).cursor === 'pointer')) { if (!holdsTwo(el) && !SENTENCE_END.test(labelOf(el))) picked.add(el); }
    }
  }
  // <my-button><button>: the inner real one takes the click. <button><span class="btn">: the outer one. Of two that are
  // both none by their tag, the inner one if it is plainly a button and the outer one is not, or says more than it.
  for (const el of [...picked]) {
    for (let up = parentOf(el); up && up !== box; up = parentOf(up)) {
      if (!picked.has(up)) continue;
      const inner = el.matches(REAL) || el.matches(OWN) && labelOf(el) && (!up.matches(OWN) || labelOf(el) !== labelOf(up));
      if (up.matches('button,a,input,[role=button],[role=link]') || !inner) picked.delete(el); else picked.delete(up);
      break;
    }
  }
  const out = [];
  for (const el of picked) {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || !shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right < 0 || r.left > innerWidth) continue;
    const c = kindOf(el);
    // <my-button>Reject<#shadow <button><slot>>: the text is outside, the button inside.
    const inner = shadowOf(el)?.querySelector('button,a,[role=button]');
    if (inner) c.el = inner;
    c.leaves = el.matches('a[href]') && leaves(el);
    // A button that shows the cookies opens the choices (Amasty); a link that goes to a page about them does not.
    if (c.kind === 'other' && staysHere(el) && W.viewsCookies(norm(c.label), COOKIE)) { c.kind = 'settings'; c.view = true; }
    out.push(c);
  }
  // A link inside a sentence that refuses something by name.
  for (const b of out) if (b.kind === 'reject' && inText(b) && namesOne(b.label)) b.kind = 'other';
  // "More about the cookies" that folds out: with a refusal in what is folded away, it is the way to the settings (trauerhilfe.it).
  if (out.some((b) => b.kind === 'accept') && !out.some((b) => ['reject', 'no', 'nec', 'settings', 'save', 'pay'].includes(b.kind))) {
    const folds = out.filter((b) => b.kind === 'other' && b.el.matches('[aria-expanded=false]') && staysHere(b.el, true));
    const behind = (b) => { const row = parentOf(b.el), at = b.el.getAttribute('aria-controls'), box = at && b.el.getRootNode().getElementById?.(at) || row; return !!box && [...box.querySelectorAll('button,[role=button]')].some((x) => x !== b.el && !shown(x) && ['reject', 'save'].includes(classify(x.textContent.replace(/\s+/g, ' ').trim()))); };
    if (folds.length === 1 && behind(folds[0])) folds[0].kind = 'settings';
  }
  // "You can refuse the cookies here": the link says only "here", the sentence before it the rest. On this page, or an address of the
  // site that says "refuse" itself. Only beside an "accept" and when there is no other way: a button for the settings says more than "here".
  if (out.some((b) => b.kind === 'accept') && !out.some((b) => ['settings', 'save', 'reject', 'no', 'nec'].includes(b.kind))) for (const b of out) {
    if (b.kind !== 'other' || !b.el.matches('a') || !W.HERE.test(norm(b.label).trim())) continue;
    const said = sentenceBefore(b.el), href = b.el.getAttribute('href') ?? '', here = !href || /^\s*(?:#|javascript:)/i.test(href);
    if (VENDOR.test(norm(said)) || !W.refusesHere(said) || !here && !refuseAddress(b.el)) continue;
    b.kind = 'reject';
    b.leaves = false;
  }
  // Two buttons about what is needed: the one without "only" next to one with it, or the one that says more, is no refusal.
  const needed = out.filter((b) => ['reject', 'nec', 'no'].includes(b.kind) && W.NECESSARY.test(norm(b.label)) && norm(b.label).replace(W.REJECT, '') === norm(b.label));
  const least = Math.min(...needed.map((b) => extra(b.label).length)), only = needed.some((b) => W.ONLY.test(norm(b.label)));
  for (const b of needed) if (extra(b.label).length > least || only && !W.ONLY.test(norm(b.label))) b.kind = 'other';
  // "Permit" and "do not permit", in words no list has: the one that is the other plus a "not" is the refusal.
  if (out.length < 9) {
    for (const yes of out) for (const no of out) {
      if (yes !== no && !['reject', 'settings', 'save', 'pay'].includes(yes.kind) && no.kind !== 'reject' && negates(norm(yes.label), norm(no.label))) { yes.kind = 'accept'; no.kind = 'reject'; }
    }
  }
  return out;
}
// The words of the sentence a link stands in, up to the link; '' when another link comes in between.
function sentenceBefore(a) {
  let text = '';
  for (let n = a.previousSibling; n; n = n.previousSibling) {
    if (n.nodeType === 1 && (n.matches('a,button,br,p,div,ul') || n.querySelector('a,button'))) break;
    if (n.nodeType === 3 || n.nodeType === 1) text = n.textContent + text;
    if (text.length > 300) break;
  }
  return text.split(/[.!?…]\s/).at(-1);
}
function refuseAddress(a) {
  try { const u = new URL(a.href, location.href); return u.origin === location.origin && W.REFUSE_ADDRESS.test(u.pathname + u.search); } catch { return false; }
}
function negates(yes, no) {
  if (yes.length < 5 || no.length <= yes.length || no.length > 60) return false;
  const a = yes.trim(), words = no.trim().split(' ');
  if (words.filter((w) => !W.NEGATION.test(w)).join(' ') === a && words.some((w) => W.NEGATION.test(w))) return true;
  return words.length === a.split(' ').length && no.trim().replace(/(^| )(?:nie|ne|не)(?=\p{L}{3})/u, '$1') === a;
}
// A real button, or a link to nowhere, with nothing on it that names a page to go to.
function staysHere(el, any = false) {
  if (el.matches('a[href]') ? !/^\s*(?:#|javascript:|$)/i.test(el.getAttribute('href')) : !any && !el.matches('button,input,a,[role=button]')) return false;
  if (/location|\.open\(|navigate/i.test(el.getAttribute('onclick') ?? '') || el.closest('a[href]') !== null && el.closest('a[href]') !== el) return false;
  if ([...el.attributes].some((a) => /href|url|link|action/i.test(a.name) && a.name !== 'href' && /[/.]/.test(a.value))) return false;
  return !(el.form?.hasAttribute('action') && el.type === 'submit' && !/^(?:#.*)?$/.test(el.form.getAttribute('action').trim()));
}
// Does this link open another page? "?reject=1" and "#" on this one do not.
function leaves(a) {
  const href = a.getAttribute('href').trim();
  if (!href || href[0] === '#' || /^javascript:/i.test(href)) return false;
  try {
    const u = new URL(href, location.href);
    if (u.origin !== location.origin) return true;
    return u.pathname !== location.pathname && !/cookie|consent|gdpr/i.test(u.pathname + u.search) || /polic|zasad|info/i.test(u.pathname);
  } catch { return true; }
}

// A sentence in quotes is what somebody else wrote, not what this box says ("We use cookies…" in a comment or a draft).
// Quoted button names are short and stay.
const QUOTED = /„[^“”„]{30,}[“”]|“[^“”„]{30,}”|«[^«»]{30,}»|(?:^|\s)"\S[^"]{28,}"(?=\s|[.,?!–]|$)/g;
const COOKIE_NAME = /cookie|kolac|piskot|biscott/i;
const HEADINGS = 'h1,h2,h3,h4,h5,h6,[role=heading],legend';
const DELETE = /delet|smaz|losch|supprim|elimin|borrar|verwijd|slet|radera|poista|usun|izbris|obris|изтри|обриш|избриш|видал|διαγραφ|sterge|torol|torles|fshi|hassar|scrios/;
export const isTopic = (t) => COOKIE.test(t) || W.usesFiles(t) || PRIVACY.test(t) || W.CATEGORIES.test(t) || (W.PURPOSES[1].test(t) && W.NECESSARY.test(t)) || W.TRACK.test(t) || W.PURPOSES[4].test(t);

// "If you close this, only the necessary ones stay": then the cross is the refusal.
function closingRefuses(sentences) {
  return sentences.some((p) => W.CLOSE.test(p) && (p.replace(W.REJECT, '') !== p || (W.ONLY.test(p) && W.NECESSARY.test(p)) || /(?:^| )(?:in assenza|assenza di|without|ohne|sans|sin|senza|sem|zonder|uden|uten|utan|ilman|bez|brez|без|χωρις|fara) /.test(p)));
}

// How surely a box is a cookie banner: evidence for it is added up, evidence for something else taken off; -1 is
// something else for certain, or a wall.
export function read(box, { layer = 1, isNamed = named(box), from = null, plain = false } = {}) {
  const raw = textOf(box, layer).replace(QUOTED, ' ').trim();
  const out = { score: 0, why: '', raw, box };
  if (raw.length < 12) return out;
  const t = norm(raw);
  const all = deepAll(box, MANY_ELEMENTS);
  const buttons = controls(box, all);
  out.buttons = buttons;
  out.all = all;
  if (buttons.some((b) => b.kind === 'pay') && accountOnly(buttons.filter((b) => b.kind === 'pay' || b.kind === 'accept' || b.kind === 'settings' && !b.leaves && !inText(b) && !inParagraph(b)).map((b) => b.label), raw)) for (const b of buttons) if (b.kind === 'pay') b.kind = 'other';
  const bad = (why) => { out.score = -1; out.why = why; return out; };
  if (W.isWallText(raw, t) || buttons.some((b) => b.kind === 'pay')) {
    const labels = buttons.map((b) => b.label);
    if (!buttons.some((b) => !b.leaves && freeRefusal(b.label, raw, labels))) return bad('wall');
    out.free = true;
  }
  // A price in a box about cookies: some way to pay instead, even if the word for it is not one we know.
  if (W.OPT_OUT_FORM.test(t.slice(0, 400))) return bad('US opt-out form');
  if (W.hasPrice(raw) && !out.free) return bad(`price:${raw.match(W.PRICE)?.[0]}`);
  const kinds = (k) => buttons.filter((b) => b.kind === k);
  // "I accept and go to the site" or "I refuse and want to know more" (www.money.pl, pudelek.pl), and nothing else to press: the refusal
  // does not let one in. A link to the settings in the text leads to the same pair.
  if (kinds('accept').some((b) => W.goesIn(b.label)) && buttons.some((b) => b.kind === 'other' && W.refusesToLearn(b.label))
    && !buttons.some((b) => !b.leaves && (['reject', 'nec', 'no', 'save'].includes(b.kind) || b.kind === 'settings' && !inText(b) && !inParagraph(b)))) { out.pair = true; return bad('wall'); }
  const saysNo = [...kinds('reject'), ...kinds('nec'), ...kinds('no')];
  const about = t.replace(W.COOKIE_POLICY, ' ');
  // What it says without the parts folded away to nothing, such as its settings: what those bring up (a contract, an account) is not
  // what the box is about. Paying is looked for in all of it, above.
  const inSight = layer === 1 && all.length < 3000 ? all.filter((e) => e.childElementCount && e.textContent.length > 60 && e.getBoundingClientRect().height < 3 && getComputedStyle(e).overflowY === 'hidden' && !shadowOf(e))
    .map((e) => (e.innerText ?? '').trim()).filter((x) => x.length > 60).reduce((x, gone) => x.split(gone).join('\n'), raw) : raw, seenT = inSight === raw ? t : norm(inSight);
  const labels = buttons.map((b) => norm(b.label));
  const pick = buttons.filter((b) => ['accept', 'reject', 'nec', 'settings', 'save'].includes(b.kind)).map((b) => norm(b.label));
  const inButtons = pick.some((l) => COOKIE.test(l)), needed = saysNo.some((b) => W.NECESSARY.test(norm(b.label)) || W.BASIC.test(norm(b.label)));
  const accepts = kinds('accept'), both = saysNo.some((b) => W.ALL.test(norm(b.label))) && accepts.some((b) => W.ALL.test(norm(b.label)));
  const trio = accepts.length > 0 && saysNo.length > 0 && kinds('settings').length > 0;
  const whole = accepts.some((b) => W.ALL.test(norm(b.label)));
  const clear = inButtons || needed || trio || both;
  const cookies = COOKIE.test(about) || isNamed && accepts.length > 0 && kinds('reject').length > 0 && W.usesFiles(about), tracking = W.isTracking(t), privacy = PRIVACY.test(t);
  const cookieNamed = isNamed && COOKIE_NAME.test(`${box.id} ${box.getAttribute('class') ?? ''} ${box.tagName}`);
  const purposes = purposesIn(about, [6]);
  // The box of a tool we know by name, with something to answer in it.
  const tool = layer === 1 && accepts.length > 0 && (saysNo.length > 0 || kinds('settings').length > 0 || kinds('save').length > 0) && (cookies || privacy || tracking) && inTool(box);
  // Without the buttons' own words, which run into the last sentence.
  const parts = [...new Set(buttons.filter((b) => b.kind !== 'other' || !b.el.matches('a')).map((b) => b.label))].filter(Boolean).sort((a, b) => b.length - a.length).reduce((x, l) => (l.length > 2 ? x.split(l).join('\n') : x), inSight).split(/[.!?…\n]+(?:\s|$)/).map(norm).filter((p) => p.trim().length > 1 && !labels.includes(p));
  // A row of buttons without a word around them: what they answer stands in the box around it.
  // Says at length, in the words of the law, what the site does with cookies, and has the buttons for it. Words that point
  // elsewhere (contract, survey, task) are only looked for in texts that do not.
  const cookieParts = parts.flatMap((p, i) => (COOKIE.test(p.replace(W.COOKIE_POLICY, ' ')) && (W.USE.test(p) || W.DEVICE.test(p)) ? [i] : []));
  const sure = tool || layer === 1 && !plain && cookies && raw.length > 260 && accepts.some((b) => W.ACCEPT.test(norm(b.label)) || W.ALL.test(norm(b.label))) && (kinds('reject').length + kinds('nec').length > 0 || kinds('settings').length > 0 || kinds('save').length > 0)
    && (purposes > 0 || tracking || PRIVACY.test(about)) && (cookieParts.length > 1 || cookieParts[0] < Math.max(2, parts.length / 2));
  if (sure) out.score += 3;
  // Short, starts with what the site does with cookies, and asks for nothing but "I agree" or "I do not agree" (tavasriepas.lv),
  // or "allow all" or the settings (e-latts.lv), side by side. A shop's or an account's words in there say what the cookies are for.
  const asked = buttons.filter((b) => b.kind !== 'other' || !b.el.matches('a')), first = parts[cookieParts[0]] ?? '';
  const pair = layer === 1 && !plain && cookies && raw.length < 700 && cookieParts[0] < 2 && (W.HELPS.test(first) || W.DEVICE.test(first) || W.TRACK.test(first) || whole && W.EXPERIENCE.test(first))
    && asked.length === 2 && accepts.length === 1 && (kinds('reject').length === 1 && siblings(accepts[0].el, kinds('reject')[0].el) || whole && kinds('settings').length === 1 && siblings(accepts[0].el, kinds('settings')[0].el));
  if (layer === 1 && !parts.length) {
    const around = norm(textOf(parentOf(box) ?? box, 1).slice(0, 1500));
    if ([W.BLOCKED, W.ELSEWHERE, W.ABOUT_THEM].some((w) => w.test(around.replace(W.NOT_ELSEWHERE, ' ')))) return bad('answers something else');
  }
  // A list of switches, one for what is necessary and others for ads or statistics: a preference panel, whatever it says.
  const names = all.filter((e) => e.matches('input[type=checkbox],input[type=radio],[role=switch],[role=checkbox]')).slice(0, 20).map(toggleText);
  const panel = names.panel = names.length > 1 && names.some((x) => W.NECESSARY.test(x) || W.FUNCTIONAL.test(x)) && new Set(names.filter((x) => purposesIn(x, [4, 5, 6]))).size > 0;
  if (layer === 1) {
    // Something to fill in: a sign-up, a payment, a data request.
    if (all.some((e) => e.matches('input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=password],input[type=date],input[type=number],input[type=url],input[type=file],textarea') && !/search|filter|such|hled/i.test(`${e.type} ${e.name} ${e.placeholder} ${e.className} ${e.id}`) && shown(e))) return bad('form');
    if (buttons.some((b) => W.OTHER.test(norm(b.label)) && DELETE.test(norm(b.label)))) return bad('delete');
    if (!sure && buttons.some((b) => ['accept', 'reject', 'no', 'other'].includes(b.kind) && W.ANSWERS_OTHER.test(norm(b.label)) && !COOKIE.test(norm(b.label)))) return bad(`answers something else:${buttons.map((b) => b.label).find((l) => W.ANSWERS_OTHER.test(norm(l)))?.slice(0, 40)}`);
    // The start (up to the sentence that brings up cookies) says what the box is about; the rest may mention anything.
    const headings = norm([...all].filter((e) => e.matches(HEADINGS)).map((e) => e.textContent).join(' ').slice(0, 400));
    let at = parts.findIndex((p) => COOKIE.test(p.replace(W.COOKIE_POLICY, ' ')) || W.PURPOSES[4].test(p) && isTopic(p));
    if (at < 0) at = parts.findIndex(isTopic);
    const start = `${headings} ${parts.slice(0, at < 0 ? 3 : at + 2).join(' ')} ${pick.join(' ')}`.replace(W.NOT_ELSEWHERE, ' ');
    // Without the word cookie anywhere, the whole text has to stay on the subject.
    const said = COOKIE.test(seenT) ? start : `${start} ${seenT.replace(W.NOT_ELSEWHERE, ' ')}`;
    const where = said.match(W.ELSEWHERE);
    if (where && !sure && !(pair && !W.ELSEWHERE.test(`${headings} ${parts.slice(0, cookieParts[0]).join(' ')} ${pick.join(' ')}`.replace(W.NOT_ELSEWHERE, ' ')))) return bad(`elsewhere:${where[0].trim()}`);
    const them = said.replace(pick.join(' '), ' ').match(W.ABOUT_THEM) ?? start.match(W.COOKIE_BANNER);
    if (!sure && W.BLOCKED.test(parts.join(' ')) && COOKIE.test(t)) return bad('a browser that blocks cookies');
    if (them && !sure) return bad(`about them:${them[0].trim()}`);
    if (!sure && !pair && W.ELSEWHERE.test(seenT.replace(W.NOT_ELSEWHERE, ' '))) out.score -= clear ? 1 : 3;
    if (W.TERMS.test(start) && !cookieNamed && !needed) out.score -= 5;
    // A line on cookies under something else does not make it a cookie banner.
    const lead = parts.slice(0, Math.max(at, 0)).filter((p) => !W.GREETING.test(p) && !isTopic(p) && !purposesIn(p) && !W.DATA.test(p) && !W.HELPS.test(p)).join(' ');
    if (lead.length > (sure ? 700 : 260)) return bad('cookies come last');
    // "Accept all" with a way to the settings is a form only consent boxes have: any heading will do.
    const form = whole && kinds('settings').length > 0;
    if (form || sure) { /* no penalty */ } else if (lead.length > 24 && !names.panel) out.score -= trio || needed ? 3 : inButtons ? both ? 6 : 5 : 7;
    // A heading of its own subject, however short ("Vote", "Group photo").
    else if (lead.length > 2 && !names.panel) out.score -= 4;
  }
  const uses = cookies && (W.USE.test(about) || W.HELPS.test(about));
  const web = W.webWords(about);
  if (cookies) out.score += 3; else if (COOKIE.test(t)) out.score += 1;
  if (tracking) out.score += 3;
  if (uses) out.score += 1;
  if (privacy) out.score += 1;
  if (inButtons) out.score += 2;
  if (isNamed) out.score += 1;
  if (cookieNamed) out.score += 1;
  out.score += Math.min(purposes, 3);
  if (W.OPTIONAL.test(about)) out.score += 1;
  if (needed || W.NECESSARY.test(about)) out.score += 1;
  if (accepts.length && saysNo.length) out.score += 1;
  // "We use cookies …" with "reject" and "accept all".
  if (cookies && (uses || purposes || W.DEVICE.test(about)) && whole && kinds('reject').length && buttons.length < 6) out.score += 1;
  if (pair) out.score += 2;
  if (trio || (accepts.length && !saysNo.length && kinds('settings').length)) out.score += 1;
  if (both) out.score += 1;
  if (all.some((e) => e.matches('a[href]') && /cookie|privac|datenschutz|gdpr|rgpd|rodo|osobni|prywatno|soukrom|sukrom|privatn|privatliv|privatum|privaatsus|personvern|integritet|tietosuoj|confidential|adatvedel|zasebnost/i.test(e.getAttribute('href')))) out.score += 1;
  if (panel) out.score += 3;
  // "Some are necessary, you can choose about those for statistics and marketing", beside "agree" and a way to choose.
  const kindsNamed = cookies && accepts.length > 0 && (saysNo.length > 0 || kinds('settings').length > 0) && buttons.length < 7 && parts.some((p) => COOKIE.test(p) && (W.NECESSARY.test(p) || W.FUNCTIONAL.test(p)) && W.PURPOSES[0].test(p) && W.PURPOSES[1].test(p));
  if (kindsNamed) out.score += 3;
  // An element the page itself calls "cookie-…", with "no", settings and "allow all", and little else: what it says may be a joke.
  // The same for an element called "cookie…" or "…consent" whose only buttons are "accept" and the settings, with a word on what is necessary or on use.
  out.byName = byName(box, buttons, cookieNamed, trio && whole || accepts.length === 1 && kinds('settings').length === 1 && (W.NECESSARY.test(about) || W.USE.test(about)) && COOKIE.test(t));
  if (out.byName) out.score = Math.max(out.score + 3, BAR + 2);
  // Short, and every sentence of it on the subject.
  if (cookies && parts.length && parts.length < 5 && parts.every((p) => isTopic(p) || purposesIn(p) || W.GREETING.test(p) || p.length < 16)) out.score += 1;
  // "Your privacy, your choice" over "allow all", "only the basics" and a way to the settings.
  const choice = (privacy || W.DATA.test(t) && needed && (W.SITE.test(about) || W.DEVICE.test(about))) && ((needed || both) && (trio || panel) || accepts.some((b) => W.ALL.test(norm(b.label))) && kinds('settings').length > 0) && parts.length > 0 && (PRIVACY.test(parts[0]) || W.DATA.test(parts[0]));
  if (choice && !cookies) out.score += 2;
  // The settings of a banner we have already read as one.
  if (from && (from === box || from.contains(box) || box.contains(from))) out.score += 3;
  out.cookies = cookies;
  out.closing = closingRefuses(raw.split(/[.!?…\n]+(?:\s|$)/).map(norm));
  if (out.closing && accepts.length && kinds('close').length) out.score += 2;
  // What it says must be about the site's cookies. "This website" or "browser" next to the word is not enough: an add-on
  // that asks to read the cookies of this website says that too. A box that is only named "consent" can be a form about anything
  // (treatment, a photo, a study), and one that only mentions cookies can be about the ones you eat.
  const asks = accepts.length > 0 && saysNo.length > 0 && W.ONLY.test(about) && (W.ACCEPT.test(about) || privacy);
  const forWhat = uses || asks || clear || purposesIn(about, [6]) > 0 || privacy || W.OPTIONAL.test(about) || out.closing;
  // Never says "cookie": it has to talk like a consent box about ads, content or tracking, several things at once.
  const talks = privacy && W.isAdsConsent(about) && (trio || panel || (web >= 2 && accepts.length && kinds('settings').length)) || privacy && W.webCore(about) && (web >= 4 || (web >= 3 && (W.PURPOSES[4].test(about) || clear || accepts.length && kinds('settings').length)))
    // "… we store information on your device", "… Google Analytics".
    || privacy && (W.DEVICE.test(about) || W.TRACK.test(about)) && W.USE.test(about) && (trio || both || whole)
    || W.TOOL.test(about) && (accepts.length > 0 && saysNo.length > 0 || trio)
    // "We and 200 partners store information on your device to choose ads."
    || W.PURPOSES[4].test(about) && W.PURPOSES[1].test(about) && W.DEVICE.test(about) && accepts.length > 0 && (saysNo.length > 0 || kinds('settings').length > 0);
  out.about = (cookies && forWhat) || tracking || talks || panel || choice || inButtons || tool || (cookieNamed && (privacy || clear)) || out.byName || (layer === 2 && !!from);
  if (talks && !cookies) out.score += 3;
  return out;
}

const inTool = (box) => { for (let up = box, i = 0; up && up !== document.body && i < 5; up = parentOf(up), i++) if (W.TOOL_BOX.test(`${up.id} ${up.getAttribute('class') ?? ''}`)) return true; return false; };
const byName = (box, buttons, isNamed, choices) => {
  const real = buttons.filter((b) => !(b.kind === 'other' && b.el.matches('a')));
  return !!isNamed && choices && real.length <= 4 && real.every((b) => b.kind !== 'other') && textOf(box).length < 600;
};
// For the debug switch: how each box on the page was read. Only ever written to the page's own console.
export function explain(layer = 1, from = null) {
  return candidates(layer).slice(0, 12).map((c) => {
    const r = read(c.el, { layer, from, plain: c.plain, isNamed: c.named }), s = toggles(c.el);
    return `\n    <${c.el.tagName.toLowerCase()}${c.el.id ? `#${c.el.id}` : ''} class="${(c.el.getAttribute('class') ?? '').slice(0, 60)}"> ${['floats', 'edge', 'plain', 'named'].filter((k) => c[k]).join(' ')} · score ${r.score}${r.why ? ` (${r.why})` : ''}${r.about ? '' : ' not about cookies'} · `
      + `${(r.buttons ?? []).filter((b) => b.kind !== 'other' || b.el.matches('button,[role=button]')).slice(0, 12).map((b) => `“${b.label.slice(0, 40)}” ${b.kind}${b.leaves ? ' leaves the page' : ''}${belongs(b.el, c.el, layer) ? '' : ' in a box of its own'}`).join(', ')} · switches ${s.count}, on ${s.on}${s.unsure ? ', unsure' : ''}`;
  });
}

// ---- switches of a second layer ----
const stateOf = (el) => (el.matches('input') ? el.checked : (el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed')) === 'true');
function toggleText(el) {
  const root = el.getRootNode();
  const by = el.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => root.getElementById?.(id)?.textContent ?? '').join(' ');
  const own = el.labels?.length ? [...el.labels].map((l) => l.textContent).join(' ') : '';
  let text = `${el.getAttribute('aria-label') ?? ''} ${by ?? ''} ${own}`.trim();
  for (let up = parentOf(el), i = 0; !text && up && i < 4; up = parentOf(up), i++) text = up.textContent.length < 200 ? up.textContent.trim() : '';
  return norm(text || `${el.name ?? ''} ${el.id} ${el.value ?? ''}`.replace(/([a-z])([A-Z])/g, '$1 $2'));
}
const isNecessary = (t) => W.NECESSARY.test(t) && !W.OPTIONAL.test(t) && !CATEGORY.some((i) => W.PURPOSES[i].test(t));
// The box's switches: how many can be off, which are on, and whether any is one we cannot read.
// Its name says marketing, whatever words stand around it.
const nameOf = (el) => norm(`${el.getAttribute('name') ?? ''} ${el.id}`.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' '));
const namedOptional = (el) => { const t = nameOf(el); return W.OPTIONAL.test(t) || CATEGORY.some((i) => W.PURPOSES[i].test(t)); };
// "requiredCookies", with its words too far away to be read as its own; the page may not let it be switched off (carpetaciudadana.gob.es).
const namedNeeded = (el, t) => W.NECESSARY.test(nameOf(el)) && !W.ALL.test(t) && !W.OPTIONAL.test(t) && !purposesIn(t, [5, 6]);
const needed = (el) => { const t = toggleText(el); return (isNecessary(t) || namedNeeded(el, t)) && !namedOptional(el); };
// "I object to the use of my data": ticked, it says no.
// The head of a row that folds out is drawn with a checkbox or an arrow too.
const FOLDS = /accordion|collaps|expand|reveal|chevron|arrow|caret|dropdown|-menu/i;
const folds = (el) => FOLDS.test(`${el.getAttribute('class') ?? ''} ${el.id} ${el.getAttribute('name') ?? ''}`);
export function toggles(box, all = deepAll(box, MANY_ELEMENTS)) {
  const list = [], radios = new Map();
  let unsure = false, locked = 0, fixed = 0; // locked: "necessary"; fixed: others that are ticked for good
  for (const el of all) {
    if (el.matches('input[type=checkbox],[role=switch],[role=checkbox],button[aria-pressed]')) {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[aria-disabled=true],fieldset[disabled]')) { if (stateOf(el)) { if (needed(el)) locked++; else fixed++; } continue; }
      // A switch drawn by a role element around the real input counts once.
      if (el.matches('input') && el.parentElement?.closest('[role=switch],[role=checkbox]')) continue;
      if (folds(el) && !stateOf(el) || W.OBJECTION.test(toggleText(el))) continue;
      if (!needed(el)) list.push(el); else locked++;
    } else if (el.matches('input[type=radio]') && !el.disabled) {
      const k = el.name || 'radio';
      radios.set(k, [...(radios.get(k) ?? []), el]);
    } else if (/(^|[-_ ])(switch|toggle|slider)([-_ ]|$)/i.test(el.getAttribute('class') ?? '') && !folds(el) && shown(el) && !el.textContent.trim()) {
      const r = el.getBoundingClientRect();
      // Drawn like a switch, with nothing that says whether it is on.
      if (r.width >= 20 && r.width <= 90 && r.height >= 10 && r.height <= 50 && !el.querySelector('input,[role=switch]')
        && !el.closest('label,[role=switch],[role=checkbox],button') && !el.parentElement?.querySelector('input,[role=switch],[role=checkbox]')) unsure = true;
    }
  }
  const choose = [];
  for (const group of radios.values()) {
    const off = group.find((r) => { const t = toggleText(r); return W.NO.test(t) || ['reject', 'nec'].includes(classify(t)) || / (?:off|vypnuto|aus|uit|0|false) /.test(t); });
    if (!off) unsure = true; else choose.push(off);
  }
  return { list, choose, unsure, fixed, locked: fixed ? 0 : locked, count: list.length + choose.length, on: list.filter(stateOf).length + choose.filter((r) => !r.checked).length };
}
// Switches everything optional off; true only when every switch then reads off. Some pages draw a switch anew a moment after
// the click: a second click before that would switch it on again.
// Is a switch there for the person to see? Itself, its label, or, when the input is hidden, the row of words it stands in alone.
function seen(el) {
  if (shown(el) || [...el.labels ?? []].some(shown)) return true;
  for (let up = parentOf(el), i = 0; up && i < 3; up = parentOf(up), i++) {
    if (up.querySelectorAll('input,[role=switch],[role=checkbox]').length > 1 || up.querySelector('button')) return false;
    if (shown(up) && up.innerText?.trim()) return up.innerText.length < 200;
  }
  return false;
}
export async function allOff(box) {
  for (const ms of [120, 300, 600]) {
    const s = toggles(box);
    if (s.unsure || !s.count || s.on > 200) return false; // that many: a list of partners, which would take the page minutes
    if (!s.on) return true;
    for (const el of s.list) if (el.isConnected && stateOf(el)) { if (ms === 300 && el.labels?.length) el.labels[0].click(); else el.click(); }
    for (const el of s.choose) if (!el.checked) el.click();
    await new Promise((r) => setTimeout(r, ms));
  }
  const s = toggles(box);
  return !s.unsure && s.count > 0 && !s.on;
}

const NEED = 5;
// What a box needs before anything on its first layer is pressed. On real pages (test/general/real) banners score 8 to 21
// and other boxes at most 3; made-up traps reach 7.
const BAR = 8;
// A refusal in this box, or the way to one. null: none, or not sure.
// The same without a link: a pressable <b> or <span role="button"> among the words of a paragraph (www.money.pl).
const inParagraph = (b) => { const p = !b.el.matches('button, input') && b.el.closest('p, li'); return !!p && !p.querySelector('button, input') && deepText(p).trim().length > b.label.length + 40; };
// "Technically necessary" among "Features", "All vendors", "Cookie overview": the names of groups, one under the other.
const listed = (b, buttons) => { const row = parentOf(b.el); return buttons.filter((x) => x !== b && row.contains(x.el) && ['other', 'nec', 'settings'].includes(x.kind) && x.el.tagName === b.el.tagName && !x.leaves).length > 1; };
function pick(box, r, layer) {
  const usable = r.buttons.filter((b) => !b.leaves && belongs(b.el, box, layer));
  const of = (...k) => usable.filter((b) => k.includes(b.kind));
  const accepts = r.buttons.filter((b) => b.kind === 'accept');
  const others = (b) => usable.some((o) => o !== b && ['accept', 'settings', 'save'].includes(o.kind));
  // A link inside a sentence, or one about refusing ("learn how to refuse"), only when no button refuses.
  const about = (b) => W.LOOK.test(norm(b.label)) || W.DOCUMENT.test(norm(b.label));
  const rank = (b) => { const t = norm(b.label); return (W.NECESSARY.test(t) ? 2 : 0) + (W.ALL.test(t) ? 3 : 0) + (b.el.matches('a') ? 0 : 1) - (inText(b) ? 10 : 0) - (about(b) ? 20 : 0); };
  const refusals = of('reject').sort((a, b) => rank(b) - rank(a));
  const act = (b, does) => ({ act: does, el: b.el, label: b.label, box, score: r.score });
  for (const b of refusals) {
    if (others(b) || r.score >= NEED + 2 || (W.NECESSARY.test(norm(b.label)) && r.score >= NEED + 1) || layer === 2) return act(b, 'reject');
  }
  // A bare "necessary" is a button only next to "accept"; elsewhere it is the name of a group.
  const bare = of('nec').find((b) => !listed(b, r.buttons) && accepts.some((a) => siblings(a.el, b.el)) && !b.el.matches('[aria-expanded],[aria-controls],[role=tab],[data-toggle],summary') && !toggles(box, r.all).count);
  if (bare) return act(bare, 'reject');
  const no = of('no').filter((b) => b.el.matches(REAL) && !b.el.matches('[aria-expanded],[role=tab]')).sort((a, b) => Number(W.NO_START.test(norm(b.label)) || W.NO.test(norm(b.label))) - Number(W.NO_START.test(norm(a.label)) || W.NO.test(norm(a.label))))[0];
  // "No, thanks" fits any dialog: that takes more than a button that says what it refuses.
  if (no && r.score >= BAR + 2 && usable.length <= 6 && (accepts.some((a) => siblings(a.el, no.el)) || of('settings').length || r.score >= NEED + 2)) return act(no, 'reject');
  const save = of('save')[0];
  const s = save && toggles(box, r.all);
  if (save && !s.unsure && s.count && (layer === 2 || [...s.list, ...s.choose].some(seen))) return act(save, 'save');
  // The same where the switch is not to be seen at all, and off as it stands: "allow selection" then allows nothing more.
  if (save && !s.unsure && s.count && !s.on && !accepts.length && r.score >= BAR && W.SELECTED.test(norm(save.label)) && W.NECESSARY.test(norm(r.raw))) return act(save, 'save');
  // "Allow selection" beside one box, "necessary": there is nothing else to allow (ck-sportcenter.lu).
  if (save && layer === 1 && !accepts.length && r.score >= BAR && !s.unsure && !s.count && s.locked && W.SELECTED.test(norm(save.label))) return act(save, 'reject');
  if (r.closing && of('close')[0] && r.score >= NEED) return act(of('close')[0], 'reject');
  if (layer === 2) return null;
  const set = of('settings').sort((a, b) => Number(a.el.matches('[role=tab]')) - Number(b.el.matches('[role=tab]')) || Number(!!a.view) - Number(!!b.view) || Number(b.el.matches('button')) - Number(a.el.matches('button')))[0];
  // "More information" as a link, beside a button we cannot read or a "no" we are not sure of: that may be the refusal.
  if (set && set.el.matches('a') && (about(set) || set.view) && (!accepts.length || of('no').length || usable.some((b) => b.kind === 'other' && b.el.matches('button,input,[role=button]') && b.label && accepts.some((a) => siblings(a.el, b.el))))) return null;
  // Nothing says no or "settings", only "more information": nothing to refuse here.
  if (set && (accepts.length || r.score >= NEED + 2)) return act(set, 'settings');
  return null;
}
// A page drawn inside one fixed element holds its dialogs too: a button in a dialog of its own inside this box counts
// only if that dialog is about cookies as well (or is just a row of buttons).
function belongs(el, box, layer) {
  for (let up = parentOf(el); up && up !== box; up = parentOf(up)) {
    // A header or footer that sticks to the box's own edge is part of the box (Real Cookie Banner's buttons).
    if (up.nodeType !== 1 || !floating(up) || getComputedStyle(up).position === 'sticky' && !up.matches(DIALOG)) continue;
    const t = norm(deepText(up));
    if (t.length > 160 && !isTopic(t) && !(layer === 2 && purposesIn(t) >= 2)) return false;
    if (read(up, { layer }).score < 0) return false;
  }
  return true;
}
function siblings(a, b) {
  for (let up = parentOf(a), i = 0; up && i < 3; up = parentOf(up), i++) if (up.contains(b) || shadowOf(up)?.contains(b)) return true;
  return false;
}

// The page's header or menu with its "Subscribe", beside nothing that accepts.
const inPage = (el) => !!el.closest('header,nav,[role=banner],[role=navigation]') || !!el.querySelector('nav,[role=navigation]');
// Laid over the page, itself or with a box around it (up to stop); in a frame, the frame is the box.
const overlaid = (el, stop = null) => { for (let e = el; e && e !== stop && e !== document.body && e !== document.documentElement; e = parentOf(e)) if (floating(e)) return true; return !stop && window !== window.top; };
// Is a banner's button there to be pressed, or does something lie over it?
function uncovered({ el, box }) {
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
  if (!top) return false;
  if (box.contains(top)) return true;
  for (let up = el; up; up = parentOf(up)) if (up === top) return true;
  return false;
}
// What a box says itself, without its menus and lists of links.
const saidIn = (el) => [...el.querySelectorAll('nav,[role=navigation],ul,ol')].filter((m) => !m.parentElement?.closest('nav,[role=navigation],ul,ol') && el.contains(m)).reduce((text, m) => {
  const own = m.innerText?.trim() ?? '', links = [...m.querySelectorAll('a')].reduce((n, a) => n + (a.innerText?.trim().length ?? 0), 0);
  return own && links > own.length * 0.6 ? text.replace(own, '\n') : text;
}, textOf(el, 2));
// "Accept or pay" as one question: around the button that accepts, up to the box, stand both what pays and that cookies are used, or
// refused. "By signing up you accept the cookies of our partners" is neither.
function asksConsent(box, { buttons, pair }) {
  const check = (el) => {
    const text = saidIn(el), near = buttons.filter((b) => el.contains(b.el) || shadowOf(el)?.contains(b.el));
    return (pair || near.some((b) => b.kind === 'pay') || W.isWallText(text, norm(text))) && asksForConsent(text, near.filter((b) => ['accept', 'reject', 'pay'].includes(b.kind)).map((b) => b.label));
  };
  const accepts = buttons.filter((b) => b.kind === 'accept');
  if (!accepts.length) return check(box);
  return accepts.some((a) => { for (let up = parentOf(a.el); up; up = parentOf(up)) { if (check(up)) return true; if (up === box) return false; } return false; });
}
// Without the page's head and foot there is hardly anything else, and it is one question: what agrees stands beside what pays.
function ownPage({ raw, buttons }) {
  const accepts = buttons.filter((b) => b.kind === 'accept'), pays = buttons.filter((b) => b.kind === 'pay');
  // The words around the two (or around "accept", when the text alone tells of paying) are about cookies, not only the page's.
  const asked = (a, p) => {
    if (p && !siblings(a.el, p.el)) return false;
    for (let up = parentOf(a.el); up; up = parentOf(up)) if ((!p || up.contains(p.el)) && textOf(up).trim().length > a.label.length + (p?.label.length ?? 0) + 15) return W.wallTopic(norm(textOf(up)));
    return false;
  };
  if (raw.length > 4000 || !accepts.some((a) => (pays.length ? pays.some((p) => asked(a, p)) : asked(a)))) return false;
  const around = [...document.querySelectorAll('header,footer,nav')].filter((e) => !e.parentElement?.closest('header,footer,nav')).reduce((n, e) => n + (e.innerText?.trim().length ?? 0), 0);
  return raw.length > (deepText(document.body).trim().length - around) * 0.6;
}
// "Refuse" and "allow" once for each group, the same two words each time, and one button under them that confirms (stockmann.ee): no
// "refuse" there answers the whole banner. { box, rejects, confirm } or null. Not with a "refuse all" of its own beside the pairs.
const confirms = (label) => { const t = norm(label); return W.SAVE_VERB.test(t) && !W.ACCEPT.test(t.replace(new RegExp(`(?:${W.SAVE_VERB.source})\\p{L}*`, 'gu'), ' ')) && !W.YES.test(t); };
export function pairsIn(box, buttons = controls(box)) {
  const no = buttons.filter((b) => ['reject', 'no'].includes(b.kind) && !b.leaves), key = (b) => norm(b.label);
  if (no.length < 2 || no.some((b) => key(b) !== key(no[0]))) return null;
  const partners = no.map((b) => {
    for (let up = parentOf(b.el); up && up !== parentOf(box); up = parentOf(up)) {
      const inside = buttons.filter((x) => x !== b && !x.leaves && up.contains(x.el) && ['accept', 'reject', 'no'].includes(x.kind));
      if (inside.length) return inside.length === 1 && inside[0].kind === 'accept' ? inside[0] : null;
    }
    return null;
  });
  if (partners.some((b) => !b || key(b) !== key(partners[0])) || new Set(partners).size !== partners.length) return null;
  const rest = buttons.filter((b) => !no.includes(b) && !partners.includes(b) && !b.leaves && ['accept', 'save', 'nec', 'pay'].includes(b.kind));
  const last = no.length > 20 ? [] : rest.filter((b) => b.kind === 'save' || b.kind !== 'pay' && confirms(b.label));
  return { box, rejects: no.map((b) => b.el), partners: partners.map((b) => b.el), confirm: last.length === 1 ? last[0].el : null, label: last.length === 1 ? last[0].label : '' };
}
// layer 2: after our own click on a banner's settings. Returns { act: 'reject' | 'save' | 'settings', el, box, label } or
// { act: null, why }.
// answered: the banner that was refused a moment ago. What stands in its place is the answer to that, in fewer words.
export function decide(layer = 1, from = null, answered = null) {
  let best = null, why = 'none';
  const reads = new Map();
  const found = candidates(layer);
  // A layer that only holds boxes of their own (a popup next to the banner, a dialog on its backdrop) is not read as one.
  const whole = found.filter((c) => c.floats && c.el.textContent.trim().length > 60 && c.el.querySelector(REAL));
  const holder = (c) => {
    const inner = whole.filter((x) => x.el !== c.el && c.el.contains(x.el));
    const own = inner.filter((x) => !inner.some((y) => y !== x && y.el.contains(x.el)));
    return own.length > 0 && c.el.textContent.trim().length - own.reduce((sum, x) => sum + x.el.textContent.trim().length, 0) < 60;
  };
  const list = found.filter((c) => (isTopic(norm(c.el.textContent.slice(0, 20000))) || isTopic(norm(deepText(c.el).slice(0, 20000))) || layer === 2 || c.named && COOKIE_NAME.test(`${c.el.id} ${c.el.getAttribute('class') ?? ''}`)) && !holder(c));
  for (const c of list) reads.set(c.el, { ...c, r: read(c.el, { layer, from, plain: c.plain, isNamed: c.named }) });
  const paired = [...reads.values()].map(({ el, r }) => (r.buttons ? pairsIn(el, r.buttons) : null)).filter(Boolean);
  let groups = null;
  // A wall anywhere on the page: nothing on it is pressed. Not one: the part of a banner that only holds its words, with
  // the free refusal further out.
  const free = [...reads.values()].filter(({ r }) => r.free);
  const sells = [...reads.values()].filter(({ el, r }) => r.why === 'wall' && W.wallTopic(norm(r.raw)) && !(inPage(el) && !r.buttons.some((b) => b.kind === 'accept')) && !free.some((f) => f.el.contains(el)));
  // It asks for consent, laid over the page or all there is on a page of its own. What a page sells, in its text or in a box over it (a
  // shop's header, a newsletter, a club, a basket: ecipele.hr), is none, and no reason to leave the banner beside it alone. Its own
  // boxes are not pressed either way.
  const asks = sells.filter(({ el, r }) => asksConsent(el, r) || !!answered && (el === answered || el.contains(answered) || answered.contains(el)));
  const walls = asks.filter(({ el, r }) => overlaid(el) || !asks.some((a) => a.el !== el && el.contains(a.el)) && ownPage(r)), offers = sells.filter((a) => !walls.includes(a)).map(({ el }) => el);
  for (const { el, edge, plain, r } of reads.values()) {
    if (offers.some((o) => o.contains(el) && !overlaid(el, o))) { why = 'sells something in the page'; continue; }
    if (walls.some((w) => w.el.contains(el) || el.contains(w.el))) continue;
    if (r.score < 0) { why = (r.why === 'wall' ? 'sells something, not about cookies' : r.why) || why; continue; }
    if (!r.buttons?.length || !r.about || r.score < (layer === 2 ? 3 : (edge || plain) && !r.cookies ? NEED + 1 : NEED) || !(onScreen(el) || r.buttons.some((b) => onScreen(b.el)))) { if (r.score && !best) why = `score ${r.score}${r.about ? '' : ' not about'}${onScreen(el) ? '' : ' off screen'}`; continue; }
    // The dialog this box sits in says it is something else.
    if (vetoed(el, reads, layer)) { why = 'inside something else'; continue; }
    if (layer === 1 && r.score < BAR) { if (!best) why = `score ${r.score} below the bar`; continue; }
    // One answer for each group: no single button of it is the banner's. general.js knows what to do with them.
    const pairs = paired.find((x) => x.box === el);
    if (pairs || paired.some((x) => x.box.contains(el) && !overlaid(el, x.box))) {
      if (pairs?.confirm && belongs(pairs.confirm, el, layer) && !(groups && el.contains(groups.box))) groups = { ...pairs, score: r.score };
      why = 'an answer for each group';
      continue;
    }
    const p = pick(el, r, layer);
    if (p && (!best || order(p) > order(best))) best = p; else if (!p && !best) why = `no button ${r.buttons.map((b) => `${b.label.slice(0, 20)}=${b.kind}`).join(', ')}`;
  }
  // A wall wins over a banner it lies on, not over one that stands beside it, free to be pressed.
  // sure: there to be seen, with its "accept": said to the person as a pay wall.
  if (walls.length && !(best ? uncovered(best) : groups && uncovered({ el: groups.confirm, box: groups.box }))) return { act: null, why: 'wall', sure: walls.some(({ el, plain, r }) => !plain && onScreen(el) && r.buttons.some((b) => b.kind === 'accept' && onScreen(b.el))) };
  return best ?? { act: null, why, ...(groups && { groups }) };
}
// A page of its own that our press on "settings" led to (autoscout24): its heading is about privacy or cookies, and "only the necessary
// ones" or "refuse all" stands beside "accept all". Nothing vaguer is read as an answer there.
export function ownSettings() {
  const headings = norm(`${document.title} ${[...document.querySelectorAll('h1,h2')].slice(0, 3).map((h) => h.textContent).join(' ')}`);
  if (!COOKIE.test(headings) && !PRIVACY.test(headings)) return null;
  const buttons = controls(document.body).filter((b) => !b.leaves && !inPage(b.el) && !inText(b) && !inParagraph(b));
  const sure = (b) => { const t = norm(b.label); return W.NECESSARY.test(t) || W.ALL.test(t) || W.BASIC.test(t) || COOKIE.test(t); };
  const no = buttons.filter((b) => b.kind === 'reject' && sure(b) && buttons.some((a) => a.kind === 'accept' && sure(a) && siblings(a.el, b.el)));
  if (no.length !== 1 || buttons.some((b) => b.kind === 'pay' && siblings(b.el, no[0].el))) return null;
  return { act: 'reject', el: no[0].el, label: no[0].label, box: parentOf(no[0].el), score: BAR, page: true };
}
// Up to the first box that is laid over the page: what is around that is the page, or a popup next to the banner.
function vetoed(el, reads, layer) {
  if (floating(el)) return false;
  const own = deepText(el).length;
  for (let up = parentOf(el), i = 0; up && up !== document.body && i < 12; up = parentOf(up), i++) {
    const r = reads.get(up)?.r ?? (floating(up) && up.textContent.length < 9000 ? read(up, { layer }) : null);
    if (r?.score < 0 && r.why && (floating(up) || deepText(up).length < own * 2 + 200)) return true;
    if (floating(up)) return false;
  }
  return false;
}
const order = (p) => ({ reject: 3, save: 2, settings: 1 })[p.act] * 100 + p.score;

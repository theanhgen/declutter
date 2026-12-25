// What a button or a sentence means, in the 24 official EU languages. Only words, no page access.
// The rule that matters: when in doubt a label is "confirm" (the user decides) or "never" (we do not press it).
import WORDS from '../../data/words.json' with { type: 'json' };

export const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const compile = (list, gap) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.map((p) => {
  const n = norm(p);
  // "is cancelled" also as "is now cancelled": one word may stand after the first. isFact looks at that word too.
  const stem = esc(n.replace(/\*$/, '')), tail = n.endsWith('*') ? '[\\p{L}]*' : '';
  if (gap && n.includes(' ')) return stem.replace(' ', "(?: [\\p{L}']+)?? ") + tail;
  return stem + tail;
}).join('|')})(?![\\p{L}\\p{N}])`, 'u');

const kinds = Object.keys(WORDS.en);
const all = Object.fromEntries(kinds.map((k) => [k, compile(Object.values(WORDS).flatMap((w) => w[k].split('|')), k === 'done')]));
const byLang = {};
const table = (lang) => {
  const l = String(lang ?? '').slice(0, 2).toLowerCase();
  // The page's own language plus English; an unknown language uses every table. Short words mean different things in
  // different languages ("get", "nu", "da"), so the narrow set is the better one when the page says what it speaks.
  if (!WORDS[l]) return all;
  return byLang[l] ??= Object.fromEntries(kinds.map((k) => [k, compile([...WORDS[l][k].split('|'), ...(l === 'en' ? [] : WORDS.en[k].split('|'))], k === 'done')]));
};

export function meaning(label, lang) {
  const t = table(lang), s = norm(label);
  const has = (k) => t[k].test(s);
  const words = s.split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  const m = {};
  for (const k of ['keep', 'accept', 'decline', 'pause', 'pay', 'resume', 'confirm', 'cont', 'wd', 'del', 'acc', 'obj', 'cancel', 'dismiss']) m[k] = has(k);
  // "cancel" alone may close a dialog; "cancel subscription" does not.
  m.cancelPlan = m.cancel || (m.dismiss && (m.obj || m.confirm || (m.decline && words.length > 2)));
  m.bareDismiss = m.dismiss && !m.cancelPlan && words.length <= 2;
  m.deleteAccount = m.del && m.acc;
  return m;
}

const ACTION_BAD = /(^|[^a-z])(accept|keep|stay|pause|upgrade|downgrade|checkout|purchase|buy|pay|resume|reactivate|renew|subscribe|claim|redeem)([^a-z]|$)/;
const ACTION_OK = /(^|[^a-z])(decline|reject|refuse|skip|no|dont|without)([^a-z]|$)/;

const LINK_ACTS = /cancel|delete|confirm|terminat|unsubscri|close-?account|accept|claim|redeem|pause|upgrade|checkout|purchase|resume|renew|reactivat|kuendig|loesch|bestaetig|resili|supprim|disdi|elimina|zrus|usun|opzeg/;

// 'never'  : pressing it would keep, pause, pay, buy or accept something. We don't, whatever the data says.
// 'confirm': it may end, delete or send something. Only the user's own press goes on. Every form and script button is here.
// 'free'   : opens a page or refuses an offer.
export function verdict(control, lang) {
  const labels = [control.label, control.aria, control.title].filter(Boolean);
  const ms = labels.map((l) => meaning(l, lang));
  if (!ms.length) return { level: 'never', why: 'the button has no readable label' };
  for (const [i, m] of ms.entries()) {
    const label = labels[i];
    // "No thanks, keep my plan" keeps the plan: keep wins over decline. "No thanks, I don't want to pause" declines.
    if (m.keep) return { level: 'never', why: `"${label}" would keep the service` };
    if (!m.decline) {
      if (m.pay) return { level: 'never', why: `"${label}" would pay or order something` };
      if (m.resume && !m.cancelPlan) return { level: 'never', why: `"${label}" would start the service again` };
      if (m.resume) return { level: 'never', why: `"${label}" would undo the cancellation` };
      if (m.pause) return { level: 'never', why: `"${label}" would pause or change the plan, not end it` };
      if (m.accept) return { level: 'never', why: `"${label}" would accept an offer` };
    }
  }
  const posts = control.method === 'post' || (!control.href && control.tag !== 'a');
  const target = [control.method === 'post' ? pathOf(control.action) : '', control.name, control.value].filter(Boolean).join(' ').toLowerCase();
  if (ACTION_BAD.test(target) && !ACTION_OK.test(target)) {
    return { level: 'never', why: `the button says "${labels[0]}" but sends "${target.slice(0, 80)}"` };
  }
  const bad = (control.checked ?? []).find((c) => { const m = meaning(c, lang); return (m.accept || m.keep || m.pause || m.pay || m.resume) && !m.decline; });
  if (bad) return { level: 'never', why: `a ticked box on this form says "${bad}"` };
  const m = ms.reduce((a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] || b[k]])));
  // strong: the words themselves say it ends something. Otherwise it is a press that sends or runs something unknown.
  const strong = m.cancelPlan || m.del || m.wd || m.confirm || m.dismiss;
  if (strong || posts) return { level: 'confirm', strong };
  // A link may do more than its words say: some sites cancel, or accept, on a plain address.
  if (control.href && LINK_ACTS.test(pathOf(control.href).toLowerCase())) return { level: 'confirm', strong: true };
  return { level: 'free' };
}
const pathOf = (u) => { try { return new URL(u).pathname + new URL(u).search; } catch { return String(u ?? ''); } };

// Not a fact: "has not been cancelled", "is it cancelled?", "is cancelled once you call us". A "not" in what follows is
// fine ("... and you will not be charged"); a condition that follows is not.
const isFact = (t, n, from, to) => !n.endsWith('?') && !t.not.test(n.slice(0, to)) && !t.if.test(n.slice(0, from)) && !t.if.test(n.slice(to));

// Does the page itself say one of these texts, as a statement and not as a question or a condition?
export function says(text, wants, lang) {
  const t = table(lang);
  for (const s of sentences(text)) {
    const n = norm(s);
    for (const w of wants) { const at = n.indexOf(norm(w)); if (at >= 0 && isFact(t, n, at, at + norm(w).length)) return s; }
  }
  return null;
}

export const sentences = (text) => String(text ?? '').split(/\n+|(?<=[.!?;])\s+(?=[\p{Lu}\p{N}"„«¿¡])/u).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

// The page's own statement that something happened. Sentences with "if", "when", "not" don't count.
export function statements(text, lang) {
  const t = table(lang), out = { done: [], ends: [], fail: [], mail: [], offer: [] };
  for (const s of sentences(text)) {
    if (s.length > 400) continue;
    const n = norm(s);
    const d = t.done.exec(n), e = t.ends.exec(n);
    if (d && isFact(t, n, d.index, d.index + d[0].length)) out.done.push(s);
    // "ends on 31 January" is also what a page says before the last button. The engine takes it only when no such button is left.
    else if (e && isFact(t, n, e.index, e.index + e[0].length)) out.ends.push(s);
    if (t.fail.test(n)) out.fail.push(s);
    if (t.mail.test(n)) out.mail.push(s);
    if (t.off.test(n)) out.offer.push(s);
  }
  return out;
}

const MONEY = /(?:[€$£]|\b(?:eur|usd|gbp|czk|pln|huf|sek|dkk|ron|bgn|chf|kč|zł|ft|kr|lei|лв)\b\.?)\s?\d|\d[\d\s.,]*\s?(?:[€$£]|(?:eur|usd|gbp|czk|pln|huf|sek|dkk|ron|bgn|chf|kč|zł|ft|kr|lei|лв)(?![\p{L}]))/iu;
const TERMS = /notice period|notice|fee|minimum term|refund|lose|immediately|end of (the|your)|kündigungsfrist|laufzeit|gebühr|frist|frais|préavis|engagement|penale|preavviso|opzegtermijn|kosten|permanencia|penalización|výpovědní|poplatek|okres wypowiedzenia|opłata|\b\d{1,2}[./ ]\s?(\d{1,2}|\p{L}{3,})[./ ]?\s?\d{4}|\d{4}-\d{2}-\d{2}/iu;
// Sentences on the page about money, dates and conditions, in the page's own words.
export function costs(text) {
  const seen = new Set();
  return sentences(text).filter((s) => s.length < 400 && (MONEY.test(s) || TERMS.test(s)) && !seen.has(s) && seen.add(s)).slice(0, 8);
}

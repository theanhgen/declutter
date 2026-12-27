// Does this press lead to paying? Asked by pay-guard.js before a rule's refuse press; runs in the background, so that
// the word lists (general-words.js) are not in every frame.
import { accountOnly, asksForConsent, classify, freeRefusal, namesOne, paidRefusal, saysFree } from './general-decide.js';
import { norm, re } from './general-text.js';
import { BUYS, costsAccount, hasPrice, isPaid, isWallText, learnMore, MEMBER, NEWSLETTER, paidText, PAY, PERIOD, REJECT, SUBSCRIBE, WITHOUT, wallTopic, withoutNews } from './general-words.js';

// "Continue without subscribing", "refuse for free": the opposite of paying.
const FREE = re(`without (?:pay|subscri|a subscri|purchas)|ohne (?:abo|zahl|bezahl|kauf|kost)|sans (?:abonn|m abonn|s abonn|pay|achet)|sin (?:suscri|pagar)|senza (?:abbon|pagar)|sem (?:assin|subscr|pagar)|zonder (?:abon|betal|te betal)|uden (?:abon|at betal|betal)|uten (?:abon|a betal|betal)|utan (?:abon|att betal|prenum|betal)|ilman tila|bez (?:predplat|plac|plat|zaplac|subskr|abonam|pretplat)|без (?:абон|оплат|підпис|претпл|плащ)|fara (?:abon|plat)`);
const GRATIS = re(`for free|free of charge|kostenlos|kostenfrei|gratis|gratuit|zdarma|zadarmo|za darmo|bezplat|besplat|безкоштовн|безплатн|бесплат|ingyen|ilmaiseks|ucretsiz|δωρεαν`);
// Also a button with a price on it ("without ad tracking for 3.99 € / month").
const isPay = (label) => { const t = norm(label); return t.length < 120 && (PAY.test(t) || SUBSCRIBE.test(t) || hasPrice(label) || BUYS.test(t) && !WITHOUT.test(t) && t.replace(REJECT, '') !== t) && !FREE.test(t) && !NEWSLETTER.test(t); };

// "profil PUR": a name that says nothing by itself, but stands in the text beside the price or "without ads".
const NEAR = 120;
const namedPaid = (label, text) => {
  const name = norm(label), said = withoutNews(text);
  if (name.trim().length < 3 || learnMore(label) || classify(label) !== 'other') return false;
  for (let at = said.toLowerCase().indexOf(label.toLowerCase()); at >= 0; at = said.toLowerCase().indexOf(label.toLowerCase(), at + 1)) {
    const around = said.slice(Math.max(0, at - NEAR), at + label.length + NEAR);
    if (norm(around).includes(name) && hasPrice(around) && (isPaid('', norm(around)) || PERIOD.test(norm(around)))) return true;
  }
  return false;
};

const refuses = (kind) => kind === 'reject' || kind === 'no' || kind === 'nec';

// byFunction: the rule refuses without a button; that is what the banner's own refuse button would do.
// links: links inside the banner's sentences.
export function leadsToPay({ label = '', others = [], links = [], text = '', byFunction }) {
  // Next to "refuse and pay", what refuses one partner by name ("refuse Utiq now") refuses nothing here.
  const paid = others.some(paidRefusal);
  const kindOf = (l) => { const k = classify(l); return paid && refuses(k) && namesOne(l) ? 'other' : k; };
  const kinds = others.map((o) => {
    if (costsAccount(o)) return 'pay'; // "reject and register"
    if (isPay(o)) return MEMBER.test(norm(o)) ? 'member' : 'pay';
    if (namedPaid(o, text)) return 'pay';
    const k = kindOf(o);
    return k === 'pay' ? 'other' : k; // "subscribe to our newsletter"
  });
  // Accept and pay, and at most the settings: refusing in there leads back here (D5).
  const wall = kinds.includes('pay') && kinds.includes('accept') && !kinds.some(refuses) && !links.some((l) => saysFree(l) && !namesOne(l));
  if (byFunction) {
    label = others.find((o, i) => refuses(kinds[i]));
    if (label === undefined) return wall;
  }
  if (isPay(label) || costsAccount(label)) return true;
  const kind = kindOf(label);
  if (kind === 'settings' || kind === 'save' || kind === 'accept') return wall;
  if (FREE.test(norm(label)) || GRATIS.test(norm(label))) return false;
  // Accept, refuse and pay are three choices: this one is the free one.
  if (refuses(kind) && kinds.includes('pay')) return false;
  // Free by its own meaning, whatever the text offers besides.
  if (freeRefusal(label, withoutNews(text), others)) return false;
  // Nothing we know as a refusal, on a banner that also sells: never pressed (profil.at).
  if (kind === 'other' && norm(label).trim() && !learnMore(label)) { const t = withoutNews(text); return wall || namedPaid(label, text) || paidText(text) || isWallText(t, norm(t)); }
  if (refuses(kind)) { const t = withoutNews(text); return isWallText(t, norm(t)) || SUBSCRIBE.test(norm(t)) && hasPrice(t); }
  // A press without words (a cross, an empty link) next to "accept" and "subscribe", with nothing that refuses for free.
  return wall;
}

// The button is the one for those who have an account ("Se connecter ou s'abonner"), on a banner that asks no money of the others: not
// pressed, and no wall either (www.lachainemeteo.be).
export const isAccountButton = ({ label = '', others = [], links = [], text = '' }) => MEMBER.test(norm(label)) && isPay(label) && accountOnly([label, ...others], text)
  && !leadsToPay({ others: [label, ...others], links, text, byFunction: true });

// The page a refusal led to asks to log in, register or subscribe.
const ASKS = /(?:^|[/._-])(?:log-?in|sign-?in|sign-?up|logon|register|registration|registro|registrar(?:se|te)?|registrier\w*|registrazione|registrati|cadastro|anmeld\w*|einloggen|inscription|connexion|identification|iniciar-?sesion|accedi|inloggen|aanmelden|logga-?in|logg-?inn|log-?ind|kirjaudu|prihlas\w*|registrace|registracia|zaloguj|logowanie|rejestracja|prijava|registracija|belepes|regisztracio|autentificare|subscribe|subscriptions?|suscri\w*|abbona\w*|abonn\w*|abo|abos|assine|assinatura\w*|assinar|abonnement\w*|predplatne|prenumerera|prenumeration|subskrypcja)(?=$|[/._-])/i;
export function asksAccount(url) {
  try { const u = new URL(url); return ASKS.test(u.pathname) || ASKS.test(u.hostname.split('.').slice(0, -2).join('.')); } catch { return false; }
}
// A box over the page after a refusal: accept or pay, about cookies or consent.
export const isConsentWall = (box) => { const t = norm(box.text); return wallTopic(t) && asksForConsent(box.text, box.others.filter((x) => ['accept', 'reject', 'pay'].includes(classify(x)))) && leadsToPay({ ...box, label: '', byFunction: true }); };

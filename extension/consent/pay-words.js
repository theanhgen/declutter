// Does this press lead to paying? Asked by pay-guard.js before a rule's refuse press; runs in the background, so that
// the word lists (general-words.js) are not in every frame.
import { classify, freeRefusal, namesOne, paidRefusal, saysFree } from './general-decide.js';
import { COOKIE, norm, re } from './general-text.js';
import { costsAccount, hasPrice, isPaid, isWallText, learnMore, PAY, SUBSCRIBE } from './general-words.js';

const NEWSLETTER = re(`~newsletter|~nieuwsbrief|~nyhedsbrev|~nyhetsbrev|uutiskirj|frettabref|uudiskirj|jaunumu|naujienlaisk|zpravodaj|spravodaj|hirlevel|infolettre|lettre d info|boletin|bulten|buletin|bilten|бюлетин|билтен|розсилк|ενημερωτικ|nuachtlitir|podcast|push`);
// "Already a subscriber? Log in": no choice for someone who is not one.
const MEMBER = re(`log in|login|sign in|already|einlogg|anmeld|bereits|connect|deja|identifi|accedi|acced|iniciar|ya eres|gia_|entrar|inlog|logg inn|logga in|log ind|kirjaudu|prihlas|zalog|prijav|вход|увій|войти|συνδ|conect|bejelentk|giris`);
// "Continue without subscribing", "refuse for free": the opposite of paying.
const FREE = re(`without (?:pay|subscri|a subscri|purchas)|ohne (?:abo|zahl|bezahl|kauf|kost)|sans (?:abonn|m abonn|s abonn|pay|achet)|sin (?:suscri|pagar)|senza (?:abbon|pagar)|sem (?:assin|subscr|pagar)|zonder (?:abon|betal|te betal)|uden (?:abon|at betal|betal)|uten (?:abon|a betal|betal)|utan (?:abon|att betal|prenum|betal)|ilman tila|bez (?:predplat|plac|plat|zaplac|subskr|abonam|pretplat)|без (?:абон|оплат|підпис|претпл|плащ)|fara (?:abon|plat)`);
const GRATIS = re(`for free|free of charge|kostenlos|kostenfrei|gratis|gratuit|zdarma|zadarmo|za darmo|bezplat|besplat|безкоштовн|безплатн|бесплат|ingyen|ilmaiseks|ucretsiz|δωρεαν`);
// Also a button with a price on it ("without ad tracking for 3.99 € / month").
const isPay = (label) => { const t = norm(label); return t.length < 120 && (PAY.test(t) || SUBSCRIBE.test(t) || hasPrice(label)) && !FREE.test(t) && !NEWSLETTER.test(t); };
// Offers for a newsletter are no wall, whatever they cost.
const withoutNews = (text) => text.split(/(?<=[.!?])\s|\n/).filter((s) => !NEWSLETTER.test(norm(s))).join('\n');

// "€ 3,30 pro Monat", "29 kr/måned": a price that comes again is a subscription, whatever word the site has for it.
const PERIOD = re(`month|monat|mois_|mes_|meses_|mensu|mese_|mesi_|mensil|mensal|maand|maned|manad|kuukau|kuussa|mesic|mesac|miesiac|miesiec|mies_|mesec|mjesec|месец|місяц|месяц|μηνα|μηνια|honap|havi_|havonta|luna_|lunar|ay_|aylik|ayda_|kuus_|menes|manud|manudi|muaj|mhi_|year|jahr|annee|annuel|ano_|anual|anno_|annual|jaar|aar_|arlig|vuosi|vuode|rok_|rocne|rocznie|roku_|leto_|letno|godis|godin|годин|рік_|год_|ετος|χρονο|ev_|evente|yil|week|woche|semaine|semana|settiman|uge_|vecka|viikko|tyden|tyzden|tydzien|tygod`);
const paidText = (text) => withoutNews(text).split(/(?<=[.!?])\s|\n/).some((s) => hasPrice(s) && PERIOD.test(norm(s)));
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

// The page a refusal led to asks to log in, register or subscribe.
const ASKS = /(?:^|[/._-])(?:log-?in|sign-?in|sign-?up|logon|register|registration|registro|registrar(?:se|te)?|registrier\w*|registrazione|registrati|cadastro|anmeld\w*|einloggen|inscription|connexion|identification|iniciar-?sesion|accedi|inloggen|aanmelden|logga-?in|logg-?inn|log-?ind|kirjaudu|prihlas\w*|registrace|registracia|zaloguj|logowanie|rejestracja|prijava|registracija|belepes|regisztracio|autentificare|subscribe|subscriptions?|suscri\w*|abbona\w*|abonn\w*|abo|abos|assine|assinatura\w*|assinar|abonnement\w*|predplatne|prenumerera|prenumeration|subskrypcja)(?=$|[/._-])/i;
export function asksAccount(url) {
  try { const u = new URL(url); return ASKS.test(u.pathname) || ASKS.test(u.hostname.split('.').slice(0, -2).join('.')); } catch { return false; }
}
// A box in the middle of the page after a refusal: accept or pay, about cookies.
export const isConsentWall = (box) => { const t = norm(box.text); return COOKIE.test(t) && leadsToPay({ ...box, label: '', byFunction: true }); };

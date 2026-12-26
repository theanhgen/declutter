// Does this press lead to paying? Asked by pay-guard.js before a rule's refuse press; runs in the background, so that
// the word lists (general-words.js) are not in every frame.
import { classify } from './general-decide.js';
import { norm, re } from './general-text.js';
import { hasPrice, isWallText, PAY } from './general-words.js';

const NEWSLETTER = re(`~newsletter|~nieuwsbrief|~nyhedsbrev|~nyhetsbrev|uutiskirj|frettabref|uudiskirj|jaunumu|naujienlaisk|zpravodaj|spravodaj|hirlevel|infolettre|lettre d info|boletin|bulten|buletin|bilten|бюлетин|билтен|розсилк|ενημερωτικ|nuachtlitir|podcast|push`);
// "Already a subscriber? Log in": no choice for someone who is not one.
const MEMBER = re(`log in|login|sign in|already|einlogg|anmeld|bereits|connect|deja|identifi|accedi|acced|iniciar|ya eres|gia_|entrar|inlog|logg inn|logga in|log ind|kirjaudu|prihlas|zalog|prijav|вход|увій|войти|συνδ|conect|bejelentk|giris`);
// "Continue without subscribing", "refuse for free": the opposite of paying.
const FREE = re(`without (?:pay|subscri|a subscri|purchas)|ohne (?:abo|zahl|bezahl|kauf|kost)|sans (?:abonn|m abonn|s abonn|pay|achet)|sin (?:suscri|pagar)|senza (?:abbon|pagar)|sem (?:assin|subscr|pagar)|zonder (?:abon|betal|te betal)|uden (?:abon|at betal|betal)|uten (?:abon|a betal|betal)|utan (?:abon|att betal|prenum|betal)|ilman tila|bez (?:predplat|plac|plat|zaplac|subskr|abonam|pretplat)|без (?:абон|оплат|підпис|претпл|плащ)|fara (?:abon|plat)`);
const GRATIS = re(`for free|free of charge|kostenlos|kostenfrei|gratis|gratuit|zdarma|zadarmo|za darmo|bezplat|besplat|безкоштовн|безплатн|бесплат|ingyen|ilmaiseks|ucretsiz|δωρεαν`);
// Forms the general lists leave out.
const SUBSCRIBE = re(`assine_|assina_|assinante|wykup|subscreva`);
const isPay = (label) => { const t = norm(label); return t.length < 120 && (PAY.test(t) || SUBSCRIBE.test(t)) && !FREE.test(t) && !NEWSLETTER.test(t); };
// Offers for a newsletter are no wall, whatever they cost.
const withoutNews = (text) => text.split(/(?<=[.!?])\s|\n/).filter((s) => !NEWSLETTER.test(norm(s))).join('\n');

const refuses = (kind) => kind === 'reject' || kind === 'no' || kind === 'nec';

// byFunction: the rule refuses without a button; that is what the banner's own refuse button would do.
export function leadsToPay({ label = '', others = [], text = '', byFunction }) {
  if (byFunction) label = others.find((o) => refuses(classify(o))) ?? others.find((o) => isPay(o) && !MEMBER.test(norm(o))) ?? '';
  if (isPay(label)) return true;
  const kind = classify(label);
  // On the way to the settings, or saving what is chosen there: not the paid side.
  if (kind === 'settings' || kind === 'save' || kind === 'accept') return false;
  if (FREE.test(norm(label)) || GRATIS.test(norm(label))) return false;
  const paid = others.some((o) => isPay(o) && !MEMBER.test(norm(o)));
  // Accept, refuse and pay are three choices: this one is the free one.
  if (refuses(kind) && paid) return false;
  if (refuses(kind)) { const t = withoutNews(text); return isWallText(t, norm(t)) || SUBSCRIBE.test(norm(t)) && hasPrice(t); }
  // A press without words (a cross, an empty link) next to "accept" and "subscribe", with nothing that refuses for free.
  const kinds = others.map((o) => (isPay(o) ? 'pay' : classify(o)));
  return paid && kinds.includes('accept') && !kinds.some(refuses);
}

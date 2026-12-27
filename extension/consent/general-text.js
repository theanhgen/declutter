// Text folding for the general refuser (general.js) and the two word lists the cheap check on every page needs
// (general-find.js). Written the way norm() leaves a text: lower case, no accents, no punctuation. An entry matches at
// the start of a word; "_" is a word edge (so "pay_" is the word "pay" only); "~" in front matches inside a word too.

const MAP = { ł: 'l', ı: 'i', ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', đ: 'd', ð: 'd', þ: 'th', ħ: 'h', ŀ: 'l', ς: 'σ' };
const fold = (s) => s.normalize('NFD').replace(/\p{M}+/gu, '').replace(/[łıøæœßđðþħŀς]/g, (c) => MAP[c]);
// " word word " with a space at both ends, so an edge is always a space (no lookbehind: Safari before 16.4 has none).
// A page sent in the wrong character set shows "�" for each letter with an accent ("Vain v�ltt�m�tt�m�t"). In the words a banner is
// made of, any letter may stand there; where none of them fits, the word stays unread.
const BROKEN = ('evaste kaytamme kaytta kayttaj kaytto hyvaksy hylkaa valttamatto valitse nayta lisatie sivusto kavija mainont saadat cookies akzeptieren fur notwendig bestatigen auswahlen wahlen andern personenbezogen datenschutzerklarung einverstandnis ablehnen necessaires parametres parametrer preferences refuser accepter donnees continuer experience configuracion unicamente rechazar politica publicidad aceptar necesarias'
  + ' necessarios configuracoes rejeitar aceitar opcoes godkann nodvandiga installningar anpassa anvander nodvendige samtykke tillad afvis indstillinger prijmout odmitnout nezbytne nastaveni souhlasim pouzivame povolit prijat odmietnut potrebne nastavenia suhlasim odrzuc niezbedne zgadzam zaakceptuj ustawienia elfogadom elutasitom szukseges beallitasok sutiket hasznalunk piekritu nepieciesamas sikdatnes pielagot noraidit sutinku slapukus butinieji atmesti noustun kupsiseid vajalikud necesare setari accepta respinge reddet cerez zorunlu ayarlar kabul').split(' ');
const mend = (t) => t.replace(/[\p{L}\ufffd]*\ufffd[\p{L}\ufffd]*/gu, (w) => {
  const fits = BROKEN.filter((b) => w.length >= b.length && w.replace(/\ufffd/g, '').length > 2 && [...b].every((c, i) => w[i] === '\ufffd' || w[i] === c));
  const best = fits.sort((a, b) => b.length - a.length)[0];
  return best && !fits.some((f) => !best.startsWith(f)) ? best + w.slice(best.length).replace(/\ufffd/g, 'a') : w;
});
export function norm(s) {
  const text = String(s ?? '').slice(0, 20000), t = fold((text.includes('\ufffd') ? mend(text.toLowerCase()) : text).toLowerCase().replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, ''))
    // l'utilisation, j'accepte, dell'utente: two words. don't: one.
    .replace(/(^|[^\p{L}])(\p{L}{1,2}|dell|dall|nell|sull|all|quest)['’`´ʼ](?=\p{L})/gu, '$1$2 ')
    .replace(/['’`´ʼ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return ` ${t} `;
}
// A word list as one alternation, its entries folded the same way as the text they are matched against.
export function source(list) {
  const out = [];
  let depth = 0, w = '';
  const end = () => { w = w.trim(); if (w) out.push((w[0] === '~' ? w.slice(1) : ` ${w}`).replace(/_/g, ' ')); w = ''; };
  for (const c of fold(list)) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (!depth && (c === '|' || c === '\n')) end(); else w += c;
  }
  end();
  return [...new Set(out)].join('|');
}
export const re = (list) => new RegExp(source(list), 'u');

// The word for a web cookie. Also the only list the cheap check on every page uses (general-gate.js).
export const COOKIE_WORDS = `~cookie|kuki|~kakor|kakfil|~kaker_|informationskaps|informasjonskaps|~evaste|vafrakok|vafrakak|vefkok|fotspor|~kupsis|sikdat|sikfail
slapuk|ciastecz|piskotk|kolacic|колачи|бисквитк|куки|кукі|μπισκοτ|suti_|sutik|sutit|sutie|cerez|biskot|fianan|fianain|temoins de connex|traceur|susenk`;
export const COOKIE = re(COOKIE_WORDS);
export const PRIVACY = re(`privacy|fridhelgi|gizlilig|~phriobhaid|szemelyi ad|adatkez|privat|priva|consent|gdpr|rgpd|dsgvo|souhlas|suhlas|soukrom|sukrom|datenschutz|einwillig|vie privee|confidential
confidencial|riservat|toestemming|samtyk|samtyck|personvern|integritet|yksityis|tietosuoj|suostum|personuvernd|samthykk|nousolek|piekris|sutikim|prywatn
zgod|zasebnost|soglas|privol|pristan|saglasn|приватн|согласн|сагласн|поверит|съглас|конфіденц|згод|απορρητ|συγκαταθ|consimt|adatved|hozzajar|pelqim
gizlilik|riza_|onay|kunsens|priobhaid|toiliu|osobni_uda|osobne_uda|personal_data|personal inform|personliga? (?:data|info)|personlige? info|informati\\p{L}* (?:dvs |tale )?personal|informations person|informacion person|informacoes pess|informazioni person|kisisel ver|kisisel bil|osobnich informac|informacj?[ie] osobow|persoonsgeg|persoonlijke geg|personlige? oplys|personlige? opplys|personlig inform|henkilotie|szemelyes ada|date personale|datele personale|date cu caracter|personas dat|asmens duom|isikuandm|personupply|личн|персональ|лични под|особист|τα προσωπ|προσωπικ|te dhena person|data personali|sonrai pears|podaci o lic|osebni pod|osebnih pod|osobne pod|osobnih pod|lichni|личне под|personenbez|datos person|dados pess|dati person|donnees person|donnees a car|dades pers|personenbezog|personoplysn|personuppg`);

// Words on consent buttons in 25 languages. Texts are compared lower-case, without accents (ø -> o, ł -> l, ß -> ss).
// Order matters and is applied in finder.js: pay, reject, save, settings, accept.
const j = (...parts) => parts.join('|');

export const PAY = j('subscri', 's.?abonn', '\\babonn', 'abonnement', '\\babo\\b', 'pur[- ]?abo', 'predplat', 'predplt', 'suscri', 'abbonat', 'assina', 'abonneer', 'subskry', 'prenumer',
  'ohne werbung', 'werbefrei', 'without (ads|advertising|tracking) for', 'ad[- ]?free', 'bez reklam', 'sans pub', 'sin publicidad', 'senza pubblicita', 'zonder advertenties', 'bez reklamy',
  '\\bpay\\b', 'bezahl', '\\bpayer\\b', 'zaplatit', 'pay to reject', 'reject and pay', 'refuser et s');

export const REJECT = j(
  // English
  '\\b(reject|decline|refuse|deny|disagree)', 'opt[- ]?out', 'do not (accept|agree|consent|allow|sell)', "don.?t (accept|agree|consent|allow)", '\\b(continue|proceed|browse).{0,12}without', 'without (accepting|consent|agreeing)',
  '(only|just) (the )?(strictly |absolutely )?(necessary|essential|required|technical|functional)', '(necessary|essential|required)( cookies)? only',
  '(accept|allow|use|keep) (the )?(strictly )?(necessary|essential|required|mandatory)', 'no,? thank', '(disable|turn off|block) all', '^no$', '^essentials?$', '^(strictly )?(necessary|essential) cookies$', 'i (do not|refuse|decline)',
  // Czech, Slovak
  'odmit(n|a|nout)', 'odmietn', 'odmietam', 'nesouhlas', 'nesuhlas', 'zamitn', 'zamietn', '(jen|jenom|pouze|iba|len) (ty )?(nezbytn|nutn|technick|zakladn|nevyhnutn|potrebn|funkcn)', '(povolit|prijmout|prijat|pouzit|prijimam) (jen |pouze |iba |len )?(nezbytn|nutn|nevyhnutn|technick)', '^(nezbytne|nutne|nevyhnutne|technicke)( cookies)?$',
  'pokracovat (bez souhlasu|bez prijeti|s nezbytn|s nutn|jen s|pouze s)', 'pokracovat bez', 'nepovolit', 'neprijm', 'nechci',
  // German
  'ablehn', 'verweiger', 'nicht (zustimmen|akzeptieren|einverstanden|erlauben)', 'nur (die )?(unbedingt |technisch |absolut )?(notwendig|erforderlich|essenziell|essentiell|technisch|funktional)', '(notwendig|essenziell|essentiell|erforderlich)\\w* (cookies )?(akzeptieren|zulassen|erlauben|annehmen)', 'ohne (einwilligung|zustimmung)', 'weiter ohne', '^(notwendige|essenzielle|erforderliche) cookies$',
  // French
  'refus', 'rejet', 'sans accepter', '(uniquement|seulement|que) (les )?(cookies )?(strictement )?(necessaires|essentiels|techniques)', '(necessaires|essentiels) (uniquement|seulement)', 'interdire tou', 'non,? merci', "n.accepte pas", 'pas d.accord',
  // Spanish, Italian, Portuguese
  'rechaz', 'denegar', 'no (acepto|aceptar)', '(solo|solamente|unicamente) (las )?(cookies )?(estrictamente )?(necesari|esencial|tecnic|imprescind|obligator)', 'sin aceptar', 'rifiut', '^nega', 'nega tutt', 'solo (i )?(cookie )?(strettamente )?(necessari|essenzial|tecnic)', 'senza accettare', 'non accett', 'declina',
  'rejeitar', 'recusar', 'nao (aceit|permit)', '(apenas|so|somente) (os )?(cookies )?(estritamente )?(necessari|essenciai|obrigator)',
  // Dutch
  'weiger', 'afwijz', 'niet (akkoord|accepteren|toestaan)', '(alleen|enkel) (de )?(noodz|functione|strikt|essenti|technisch|verplicht)', 'zonder (toestemming|accepteren)', '^noodzakelijke? cookies$',
  // Polish
  'odrzuc', 'odmow', 'odmawiam', 'nie (zgadzam|wyrazam|akceptuj|zezwal)', '(tylko|wylacznie) (niezbedn|konieczn|wymagan|technicz)', '(akceptuj|zaakceptuj) (tylko )?niezbedn', '^niezbedne$',
  // Nordic
  'avvisa', 'neka (alla|cookies)?$', '(endast|bara) (nodvand|nodvend)', 'afvis', 'afsla', '(kun|bare) (de )?(nodvend|strengt)', 'avvis', 'avsla', 'hylkaa', 'kiella', 'vain (valttamat|pakollis|tarvittav)', 'hyvaksy vain', 'hafna',
  // Hungarian, Romanian
  'elutasit', 'csak a? ?(szukseges|feltetlenul|elengedhetetlen|kotelez)', 'nem fogad', 'respinge', 'refuz', '(numai|doar) (cele )?(cookie.{0,8} )?(strict |esential|necesar)',
  // Croatian, Slovenian, Serbian, Baltic, Turkish, Greek, Bulgarian, Russian, Ukrainian
  'odbij', 'odbaci', 'zavrni', 'samo (nuzn|neophodn|nujn|potrebn|obvezn|osnovn)', 'atmesti', 'nesutinku', 'tik (butin|butinuosius)', 'noraid', 'tikai (nepiec|oblig)', 'keeldu', 'ainult vajalik', 'reddet', '(sadece|yalnizca) (gerekli|zorunlu)', 'απορρι', 'μονο (τα )?(απαραιτητ|αναγκαι|τεχνικ)', 'отхвърл', 'откажи', 'отклон', 'отказат', 'відхил', 'только (необходим|обязательн)', 'само (необходим|задължител)', 'лише необхідн');

export const SETTINGS = j('settings?', 'preferences?', 'manage', 'customi[sz]e', 'configure', 'options', 'more choices', 'let me choose', 'choose cookies', 'show (details|purposes)', 'view (preferences|partners)', 'adjust',
  'nastaven', 'nastavit', 'podrobn', 'upravit', 'prizpusob', 'prispusob', 'vlastni volba', 'zmenit', 'spravovat', 'einstell', 'anpassen', 'verwalten', 'konfigur', 'mehr optionen', 'auswahl treffen', 'individuell', 'details', 'parametr', 'personnalis', 'gerer', 'choisir', 'configur', 'personaliz', 'gestionar', 'ajust', 'impostazioni', 'gestisci', 'preferenz', 'personalizza', 'definic', 'gerir', 'instelling', 'voorkeur', 'aanpassen', 'beheren', 'ustawien', 'dostosuj', 'zarzadzaj', 'zaawansowane', 'installning', 'anpassa', 'hantera', 'indstilling', 'tilpas', 'innstilling', 'tilpass', 'asetuk', 'muokkaa', 'hallitse', 'beallitas', 'testreszab', 'setari', 'personalizeaza', 'postavke', 'prilagodi', 'nastavitve', 'ayar', 'ρυθμισ', 'настройк', 'настройки');

export const SAVE = j('save', 'confirm (my )?(choice|selection|preference)', 'apply', 'accept (selected|selection|chosen)', 'allow (selected|selection)', 'submit (my )?preferences', 'ulozit', 'potvrdit (vyber|volbu|moje|nastaven)', 'potvrdit$', '(povolit|prijmout|prijat) (vybran|vyber|zvolen)', 'speichern', 'auswahl (bestatigen|akzeptieren|erlauben|speichern)', 'ausgewahlte', 'enregistrer', 'sauvegarder', 'confirmer', 'valider (mes|la)', 'guardar', 'confirmar', 'salva', 'conferma', 'accetta selezion', 'opslaan', 'bevestig', 'selectie', 'zapisz', 'potwierdz', 'spara', 'gem ', '^gem', 'lagre', 'tallenna', 'mentes', 'salveaza', 'spremi', 'shrani', 'kaydet', 'αποθηκευ', 'сохранит', 'запази', 'зберегти');

export const ACCEPT = j('accept', 'agree', 'allow', 'consent', '\\bok(ay)?\\b', 'got it', 'i understand', 'yes', 'enable all', 'continue$', 'sounds good', 'prijmout', 'prijima', 'prijat', 'souhlas', 'suhlas', 'povolit', 'rozumim', 'rozumiem', 'v poradku', 'chapu', 'beru na vedomi', 'akzept', 'zustimm', 'einverstanden', 'zulassen', 'erlaub', 'annehmen', 'verstanden', 'in ordnung', 'alle cookies', 'accepte', 'autoris', "d.accord", 'j.ai compris', 'compris', 'tout accept', 'acept', 'aceit', 'permitir', 'entendido', 'de acuerdo', 'concordo', 'accett', 'accons', 'consent[io]', 'ho capito', 'akkoord', 'toestaan', 'begrepen', 'prima', 'akceptuj', 'zgadzam', 'zezwol', 'rozumiem', 'przejdz do serwisu', 'godkann', 'tillat', 'acceptera', 'jag forstar', 'godkend', 'tillad', 'accepter', 'godta', 'hyvaksy', 'salli', 'selva', 'elfogad', 'rendben', 'ertem', 'accepta', 'sunt de acord', 'am inteles', 'prihvat', 'slazem', 'sprejm', 'strinjam', 'u redu', 'razumijem', 'sutinku', 'piekri', 'noustun', 'kabul', 'αποδοχ', 'συμφων', 'αποδεχ', 'прием', 'съглас', 'принят', 'соглас', 'прийня', 'погодж');

export const CONSENT_TEXT = j('cookie', 'kuki', 'gdpr', 'dsgvo', 'rgpd', 'ccpa', 'tracking', 'consent', 'souhlas', 'suhlas', 'soukrom', 'sukrom', 'osobni(ch)? udaj', 'einwillig', 'datenschutz', 'privatsph', 'privac', 'confidentialit', 'temoins', 'traceurs', 'consentement', 'privacid', 'consentimiento', 'galletas', 'riservatezza', 'privacidade', 'toestemming', 'ciastecz', 'prywatn', 'zgod[aye]', 'kakor', 'samtyck', 'samtykke', 'informasjonskaps', 'personvern', 'evast', 'tietosuoj', 'sutik', 'adatvedel', 'confidential', 'kolacic', 'privatnost', 'piskotk', 'zasebnost', 'slapuk', 'sikdat', 'kupsis', 'cerez', 'gizlilik', 'απορρητ', 'бисквит', 'поверител', 'куки', 'конфиденц', 'персонализ', 'personali[sz]ed (ads|content)', 'third.party (services|technolog)');
export const PRICE = '(€|eur\\b|£|\\$|kc\\b|czk|zl\\b|pln|chf|kr\\b)\\s?\\d|\\d[\\d.,]*\\s?(€|eur\\b|£|\\$|kc\\b|czk|zl\\b|pln|chf|kr\\b|,-)';

export const WORDS = { PAY, REJECT, SETTINGS, SAVE, ACCEPT, CONSENT_TEXT, PRICE };
export const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/đ/g, 'd').replace(/ı/g, 'i').replace(/æ/g, 'ae').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
const re = Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, new RegExp(v, 'iu')]));
/** Same order as in finder.js (kept equal by a unit test). */
export function buttonKind(text) {
  const t = fold(text);
  if (!t || t.length > 90) return 'other';
  if (re.PAY.test(t)) return 'pay';
  if (/\b(newsletter|e-?mail|cart|kosik)\b/.test(t)) return 'other';
  if (re.REJECT.test(t)) return 'reject';
  if (re.SAVE.test(t)) return 'save';
  if (re.SETTINGS.test(t)) return 'settings';
  if (re.ACCEPT.test(t)) return 'accept';
  return 'other';
}

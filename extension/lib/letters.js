// Letters in the 24 official EU languages. We write a draft; the person's own mail app sends it, or doesn't.
import LETTERS from 'virtual:letters';

export const KINDS = { cancel: 'cancellation', withdraw: 'withdrawal', gdpr: 'data: copy and erasure', late: 'reminder: no answer about your data', nudge: 'reminder: no confirmation' };
export const LANGS = Object.fromEntries(Object.entries(LETTERS).map(([k, v]) => [k, v.lang]));
const BY_COUNTRY = { AT: 'de', BE: 'nl', BG: 'bg', HR: 'hr', CY: 'el', CZ: 'cs', DK: 'da', EE: 'et', FI: 'fi', FR: 'fr', DE: 'de', GR: 'el', HU: 'hu', IE: 'en', IT: 'it', LV: 'lv', LT: 'lt', LU: 'fr', MT: 'mt', NL: 'nl', PL: 'pl', PT: 'pt', RO: 'ro', SK: 'sk', SI: 'sl', ES: 'es', SE: 'sv' };
export const langFor = (country) => BY_COUNTRY[country] ?? 'en';

export function letter(kind, lang, { service, date, details = {} }) {
  const L = LETTERS[lang] ?? LETTERS.en, [subject, body] = L[kind];
  const day = date ? new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)) : '____';
  const put = (s) => s.replaceAll('{service}', () => service).replaceAll('{date}', () => day);
  const who = [['n', 'name'], ['e', 'email'], ['a', 'address'], ['c', 'customer'], ['k', 'contract']]
    .filter(([, k]) => details[k] || k === 'name' || k === 'email').map(([l, k]) => `${L[l]}: ${details[k] || '____'}`);
  return { subject: put(subject), body: `${L.hi}\n\n${put(body)}\n\n${who.join('\n')}\n\n${L.bye}\n${details.name || '____'}` };
}
// Addresses come from a service file or the person. Anything else than one plain address is left out.
export const mailto = (to, l) => `mailto:${/^[^\s?&,;:<>"]+@[^\s?&,;:<>"]+$/.test(to ?? '') ? encodeURIComponent(to).replace('%40', '@') : ''}?subject=${encodeURIComponent(l.subject)}&body=${encodeURIComponent(l.body.replace(/\n/g, '\r\n'))}`;

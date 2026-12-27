// After a refusal: did the page store a yes all the same? Put into the page's frame by the background (scripting, our own
// script world), before the press and before "refused" is said. It reads only what a content script can: cookies, local
// storage and the addresses of requests already made. What the page keeps in its own variables (dataLayer, a consent
// tool's functions) and cookies hidden from scripts are out of reach without page-world code (D8).
// Self-contained: it is sent to the page as text. snapshot: only remember how things are. was: OneTrust's groups before the press. Returns '' or what says yes.
export function optionalGranted(snapshot = false, was = '') {
  const decode = (v) => { let s = String(v); for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(s); i++) try { s = decodeURIComponent(s); } catch { break; } return s; };
  const store = new Map();
  try { for (const c of document.cookie.split('; ')) { const i = c.indexOf('='); if (i > 0) store.set(c.slice(0, i), decode(c.slice(i + 1)).slice(0, 20000)); } } catch { /* a frame without storage */ }
  try { for (const k of Object.keys(localStorage).slice(0, 300)) store.set(`ls:${k}`, decode(localStorage.getItem(k)).slice(0, 20000)); } catch { /* the same */ }
  if (snapshot) { globalThis.__declutterBefore = { store, at: performance.now() }; return ''; }
  const before = globalThis.__declutterBefore;

  // IAB TCF: version (6 bits), then at bit 152 one bit for each purpose. 2 to 10 are the ads, content and measuring ones.
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const tcf = (s) => {
    const bit = (n) => (LETTERS.indexOf(s[Math.floor(n / 6)]) >> (5 - n % 6)) & 1;
    const time = (from) => { let t = 0; for (let n = from; n < from + 36; n++) t = t * 2 + bit(n); return t; };
    const made = time(6), changed = time(42);
    if (made < 1.5e10 || changed > 2.5e10 || changed < made) return false; // tenths of a second: 2017 to 2049
    for (let p = 2; p <= 10; p++) if (bit(151 + p)) return true;
    return false;
  };
  const OPTIONAL = 'statisti\\w*|analy\\w*|marketing|advert\\w*|ads?|targeting|performance|personali[sz]ation|social\\w*|tracking|ad_storage|analytics_storage|ad_user_data|ad_personalization';
  const YES = 'true|yes|1|allow|allowed|granted|accept|accepted|on';
  const pair = new RegExp(`(?:^|[^a-z])(${OPTIONAL})["']?\\s*[:=]\\s*["']?(${YES})(?![\\w.])`, 'i');
  for (const [key, value] of store) {
    const name = key.replace(/^ls:/, '');
    if (name === 'OptanonConsent') {
      const read = (v) => [...(decode(v).match(/groups=([^&]*)/)?.[1] ?? '').matchAll(/([^,:]+):([01])/g)].filter(([, id]) => /^C?0*[2345]$/.test(id));
      const groups = read(value), on = groups.filter(([, , x]) => x === '1').map(([, id]) => id);
      // Some sites keep statistics on for everybody, with no switch. Such a group was on before anything was answered too, while the
      // refusal has the others off, targeting among them. All of them still on, or one that was off before: a yes.
      const before = new Map(read(was).map(([, id, x]) => [id, x])), off = groups.filter(([, , x]) => x === '0');
      const fixed = off.some(([, id]) => /4$/.test(id)) && on.every((id) => before.get(id) === '1');
      if (on.some((id) => /4$/.test(id)) || on.length > 1 && !fixed) return 'OptanonConsent';
    } else if (name === 'CookieConsent' && /necessary:/.test(value)) {
      if (/(?:statistics|marketing):true/.test(value)) return 'Cookiebot';
    }
    // A consent string, in a cookie or inside a stored object. Its first part has the purposes. It is written without + and /,
    // so a piece between those belongs to something else, such as gzip in base64 (cookie_consent_data of the "stright" rule's tool).
    // A GPP string (its sections joined by "~") is another format, with one section for each region: not read (graspop.be, Ketch).
    if (/gpp/i.test(name)) continue;
    for (const [, s] of value.matchAll(/(?:^|[^\w+/~-])(C[\w-]{38,})(?=$|[^\w+/~-])/g)) if (/tc|consent|cmp|iab|fccdcf|privacy/i.test(name) && tcf(s)) return `consent string (${name.slice(0, 40)})`;
    // Everybody else's own form counts only when it was written since, and in something named after consent.
    if (!before || before.store.get(key) === value || !/cookie|consent|cmp|gdpr|privacy|cmplz|klaro|iub/i.test(name)) continue;
    if (/^cmplz_(?:marketing|statistics)$/.test(name) && value === 'allow') return name;
    const list = value.match(/"(?:accepted_?)?(?:categories|level|purposes)"\s*:\s*"?\[([^\]]*)\]/i)?.[1] ?? '';
    if (pair.test(value) || new RegExp(`"\\\\?(?:${OPTIONAL})\\\\?"`, 'i').test(list) || /"action"\s*:\s*"accept(?:_?all)?"/i.test(value)) return name.slice(0, 40);
  }
  // Google's consent mode writes its state into its requests: gcs=G1, then ads and statistics, 1 is yes. What was already on its
  // way when the page heard of the refusal still says yes: only the last request counts, and only one that started well after
  // the press, or that follows one with a no.
  if (before) {
    const from = globalThis.__declutterRefusedAt ?? before.at, yes = (x) => x === 'G111' || x === 'G110';
    let until = '', last = '', at = 0;
    for (const e of performance.getEntriesByType('resource').slice().sort((x, y) => x.startTime - y.startTime)) {
      const gcs = e.name.match(/[?&]gcs=(G1[01-]{2})/)?.[1];
      if (gcs && e.startTime <= from + 1000) until = gcs; else if (gcs) { last = gcs; at = e.startTime; }
    }
    if (yes(last) && (at > from + 2500 || until && !yes(until))) return 'consent mode';
  }
  return '';
}
// The first page after a refusal, a few seconds in: does the site go on telling Google "yes"? One tag that says no is enough to
// leave it: several tags can differ. Not if the same tag said no first and then yes, to the end: the page took its answer back
// (a "granted" sent 0.8 s after the load). The state is in the requests' addresses, in the order they were sent. '' or what says yes.
export function stillGranted(names) {
  const yes = (x) => x === 'G111' || x === 'G110';
  const said = names.map((n) => [n.match(/[?&]tid=([\w-]+)/)?.[1] ?? n.replace(/[?#].*/s, ''), n.match(/[?&]gcs=(G1[01-]{2})/)?.[1]]).filter(([, x]) => x && x !== 'G1--');
  const first = said.findIndex(([, x]) => yes(x));
  if (first < 0 || said.slice(first).some(([, x]) => !yes(x))) return '';
  return !first || said.slice(0, first).some(([tag]) => said.slice(first).some(([t]) => t === tag)) ? 'consent mode, after a reload' : '';
}

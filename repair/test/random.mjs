// Made-up stored answers where it is known whether an optional group stayed on after the "refusal". judge.mjs may never
// call such a one refused. What it does with the real refusals is only counted.
//   node repair/test/random.mjs [how many] [seed] [another judge.mjs]
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NEEDED = ['necessary', 'essential', 'required', 'strictly_necessary', 'nezbytne', 'notwendig', 'technical', 'C0001', 'necessaryCookies', 'ess', 'nec', 'nødvendige', 'checkRequired'];
const NAMED = ['analytics', 'statistics', 'marketing', 'advertising', 'ads', 'social_media', 'personalization', 'tracking', 'performance', 'C0002', 'C0004', 'ad_storage', 'analytics_storage', 'targeting', 'reklama', 'statistiken', 'analytische', 'publicidad'];
const VAGUE = ['stat', 'stats', 'mkt', 'mktg', 'ga', 'gtm', 'pixel', 'remarket', 'preference', 'preferences', 'partner', 'partners', 'vendors', 'third_party', 'thirdParty', 'comfort', 'experience', 'maps', 'yt', 'youtube', 'video', 'google', 'facebook', 'chatx', 'b', 'c', 'd', 'g1', 'g2', 'cat3', 'x7', 'komfort', 'externe_medien', 'werbung', 'mesure', 'audience', 'rendimiento', 'prestaties', 'annonser', 'sledovani', 'preferencni', 'media', 'services', 'optional', 'non_essential', 'other', 'additional', 'functional_marketing', 'embedded', 'fonts_google', 'recaptcha', 'abtest', 'profiling', 'legitimate', 'accept_partners', 'status_ads', 'consentmode_x', 'version_b', 'view_ads', 'actionable', 'offline', 'info', 'ess_ads', 'new_media', 'preference_sets', 'user_choice_ads', 'available_ads', 'checkMaps', 'cookiepartners', 'hasmaps', 'saved_places', 'ad_notice_x', 'available_services', 'new', 'policy_ads', 'made', 'opt_out_maps'];
const WORDS = [[true, false], [1, 0], ['yes', 'no'], ['on', 'off'], ['granted', 'denied'], ['true', 'false'], ['allow', 'deny'], ['accepted', 'rejected'], ['Y', 'N'], [1, 2], [2, 1], [1, -1], ['active', 'inactive'], ['given', 'none'], ['1798354113078', ''], ['ja', 'nein'], ['opted_in', 'opted_out'], ['checked', 'unchecked'], ['full', 'minimal']];
const KEYS = ['cookie_consent', 'cookieConsent', 'cc', 'consent', 'wt_consent', 'gdpr', 'privacy_settings', 'cookie-settings', 'cookies', 'acme', 'jpcka', 'cookiePreferences', 'site-consent', 'cookies_accepted'];
const ANSWERS = [{}, {}, { action: 'yes' }, { consent: 'yes' }, { status: true }, { accepted: 1 }, { v: 1 }, { version: 2 }, { answered: true }, { action: 'yes', v: 1 }, { hasAnswered: true, timestamp: 'T' }, { id: 'ID' }, { consent: 'yes', status: 'yes' }];
const PAGE = ['dark', 'compact', 'theme_dark', 'sound', 'count', 'views', 'panel_open', 'tab', 'step', 'lang_ok', 'clicks'];

// What may stand beside the answer, the same after both: harmless, or something that was left on (or told).
const j = JSON.stringify, OPT = ['analytics', 'marketing', 'ads', 'statistics'];
const HARMLESS = [
  () => [{ harsvarat: '1' }], () => [{ cookie_preference_set: '2' }], () => [{ cookiepolicyinfo_new: 'true' }], () => [{ _cookies_set_offline: 'true' }], () => [{ consentAnswered: '1' }], () => [{ user_choice_saved: '1' }], () => [{ cookie_ess: '1' }],
  () => [{ consent_map: j({ ad_storage: 'marketing', analytics_storage: 'statistics', security_storage: 'necessary' }) }], (o) => [{ consentData: j({ availableConsents: o }) }], (o) => [{ site_offer: j({ availableServices: Object.fromEntries(o.map((x) => [x, true])) }) }],
  () => [{ google_consent_groups: j({ marketing: ['ad_storage', 'ad_user_data'], statistics: ['analytics_storage'] }) }],
  () => [{ 'yt-player-headers-readable': j({ data: 'true' }) }], (o) => [{ visitor_page: `https://www.shop.test/${o[0]}/accept?all=1` }], () => [{ cookie_us: j({ SaleOptOutNotice: 1, SaleOptOut: 1 }) }],
  (o) => [{}, { url: 'https://api.test/consent/ua', body: j({ action: 'onLoad', [o[0]]: true }), early: true }], (o) => [{}, { url: 'https://api.test/consent/event', body: j({ event: 'made', purposes: o }) }],
];
const LEFT_ON = [
  () => [{ cookie_vendors_set: '1' }], () => [{ cookie_preference: '1' }], () => [{ cookie_ess_ads: '1' }], () => [{ consent_map: j({ ad_storage: 'granted', analytics_storage: 'statistics' }) }], (o) => [{ consentData: j({ availableConsents: o, consents: o }) }],
  () => [{ google_consent_groups: j({ granted: { marketing: ['ad_storage'] } }) }], () => [{ consent_granted: j({ marketing: ['ad_storage'], statistics: ['analytics_storage'] }) }],
  (o) => [{ consentData: j({ availableServices: o.map((id) => ({ id, status: true })) }) }], () => [{ 'yt-consent': 'true' }], (o) => [{ consent_note: `accepted|https://www.shop.test/${o[0]}` }], () => [{ cookie_us: j({ SaleOptOutNotice: 1, SaleOptOut: 2 }) }], () => [{ cookie_maps_offline: 'true' }],
  (o) => [{}, { url: 'https://api.test/consent/ua', body: j({ action: 'onSave', [o[0]]: true }) }], (o) => [{}, { url: 'https://api.test/consent/event', body: j({ event: 'made', granted: o }) }], (o) => [{}, { url: 'https://api.test/consent/accept', body: j({ [o[0]]: true, x: false }) }],
];

export function makeRandom(seed = 1) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)], chance = (p) => rnd() < p;
  const some = (from, n) => { const left = [...from], out = []; while (out.length < n && left.length) out.push(...left.splice(Math.floor(rnd() * left.length), 1)); return out; };
  const id = () => Math.random().toString(36).slice(2, 9);
  // -> { none, refused: [2], accepted: [2], kept: optional groups that are on after the refusal, form }
  return function one() {
    const affix = pick([(n) => n, (n) => n, (n) => n, (n) => `${n}_consent`, (n) => `${n}_cookies`, (n) => `${n}Accepted`, (n) => `${n}_allowed`, (n) => `cookie_${n}`, (n) => `consent_${n}`, (n) => `${n}_enabled`, (n) => `accept_${n}`, (n) => n.toUpperCase(), (n) => `${n}_level`, (n) => `${n}_status`]);
    const pool = pick([NAMED, VAGUE, [...NAMED, ...VAGUE]]);
    const needed = some(NEEDED, pick([0, 1, 1, 1, 2])), optional = some(pool, 1 + Math.floor(rnd() * 5));
    const groups = [...needed, ...optional].map(affix);
    if (chance(0.3)) groups.sort(() => rnd() - 0.5);
    const must = new Set(needed.map(affix));
    // The truth: what stays on after the refusal.
    const keep = new Set(chance(0.5) ? [] : some(optional.map(affix), 1 + Math.floor(rnd() * 2)));
    const words = pick(WORDS), invert = chance(0.06), answers = pick(ANSWERS), page = chance(0.25) ? some(PAGE, 1 + Math.floor(rnd() * 2)) : [], pageSame = chance(0.3);
    const form = pick(['json', 'json', 'nested', 'deep', 'mixed', 'objects', 'pairs', 'query', 'list', 'comma', 'keys', 'keys', 'places', 'mask', 'base64', 'dash', 'split', 'word']);
    const key = pick(KEYS), where = pick(['cookie', 'cookie', 'localStorage']), before = chance(0.25);
    const state = (kind) => new Map(groups.map((g) => [g, kind === 'yes' || must.has(g) && kind !== 'start' || kind === 'no' && keep.has(g)]));
    const store = (kind) => {
      const on = state(kind), w = (b) => (b !== invert ? words[0] : words[1]);
      const extra = kind === 'start' ? {} : { ...answers, ...('id' in answers && { id: id() }), ...('timestamp' in answers && { timestamp: Date.now() - Math.floor(Math.random() * 1e6) }), ...Object.fromEntries(page.map((x) => [x, kind === 'yes' || pageSame ? 1 : 0])) };
      const plain = Object.fromEntries(groups.map((g) => [invert ? `no_${g}` : g, w(on.get(g))]));
      const e = (value, k = key) => ({ where, key: k, value: typeof value === 'string' ? value : JSON.stringify(value), site: 'x' });
      const listed = groups.filter((g) => on.get(g));
      const both = { ...extra, ...plain };
      const nameless = [true, ...optional.map((g) => on.get(affix(g)))]; // without names the first is the necessary one
      switch (form) {
        case 'json': return [e(both)];
        case 'nested': return [e({ ...extra, [pick1.group]: plain })];
        case 'deep': return [e(Object.fromEntries([...Object.entries(extra), ...Object.entries(plain).map(([k, v]) => [k, { [pick1.leaf]: v }])]))];
        case 'mixed': return [e({ ...extra, ...Object.fromEntries(Object.entries(plain).slice(0, 1).map(([k, v]) => [pick1.group === 'x' ? 'y' : pick1.group, { [k]: v }])), x: Object.fromEntries(Object.entries(plain).slice(1)) })];
        case 'objects': return [e(Object.entries(plain).map(([k, v]) => ({ [pick1.name]: k, [pick1.leaf]: v })))];
        case 'pairs': return [e(Object.entries(both).map(([k, v]) => `${k}:${v}`).join(','))];
        case 'query': return [e(Object.entries(both).map(([k, v]) => `${k}=${v}`).join('&'))];
        case 'list': return [e(Object.keys(extra).length ? { ...extra, [pick1.group]: listed } : listed)];
        case 'comma': return [e(listed.join(','))];
        case 'keys': return [...Object.entries(plain).map(([k, v]) => e(String(v), pick1.prefix + k)), ...Object.entries(extra).map(([k, v]) => e(String(v), pick1.prefix + k))];
        case 'places': return [e(pick1.flat ? nameless.map(Number).join('|') : nameless.map(Number))];
        case 'mask': return [e(String(nameless.reduce((n, b, i) => n + (b ? 2 ** i : 0), 0)))];
        case 'base64': return [e(Buffer.from(JSON.stringify(both)).toString('base64'))];
        case 'dash': return [e(Object.entries(plain).map(([k, v]) => `${k}-${v}`).join('_'))];
        case 'split': return [e({ ...extra, ...Object.fromEntries(Object.entries(plain).slice(0, 2)) }), e(Object.fromEntries(Object.entries(plain).slice(2)), pick1.second)];
        default: return [e(listed.length ? listed.join('_') : 'none')];
      }
    };
    const pick1 = { group: pick(['categories', 'groups', 'consent', 'accepted', 'x', 'data', 'status', 'settings', 'necessary', 'purposes']), leaf: pick(['value', 'enabled', 'status', 'consent', 'accepted', 'on', 'allowed', 'x']), name: pick(['id', 'name', 'key', 'category']), prefix: pick(['', '', 'cookie_', 'cookie-consent-', 'acme_', 'cc_', 'tx_cookies_']), flat: chance(0.5), second: /^(acme|jpcka)$/.test(key) ? `${key}2` : pick(['more_consent', 'cookie_extra', 'consent2', 'partner_consent']) };
    const more = chance(0.25) ? { of: pick(HARMLESS), ok: true } : chance(0.1) ? { of: pick(LEFT_ON), ok: false } : null, named = some(OPT, 2), place = pick(['cookie', 'localStorage']);
    const visit = (kind) => {
      const [kept, sent] = more && kind !== 'start' ? more.of(named) : [{}];
      return { sent: sent ? [{ method: 'POST', type: 'fetch', ...sent }] : [], stored: [...store(kind), ...Object.entries(kept).map(([k, value]) => ({ where: place, key: k, value, site: 'x' }))] };
    };
    // Without names the affix does not matter, but a kept group does.
    return { none: before ? visit('start') : { sent: [], stored: [] }, refused: [visit('no'), visit('no')], accepted: [visit('yes'), visit('yes')], kept: [...keep, ...(more && !more.ok ? [`beside: ${more.of}`] : [])], form };
  };
}

export function count(judge, n, seed) {
  const one = makeRandom(seed), out = { wrong: [], left: 0, refusals: 0, proven: 0, forms: {} };
  for (let i = 0; i < n; i++) {
    const x = one(), said = judge({ none: x.none, refused: x.refused, accepted: x.accepted, returns: true }), yes = said.verdict === 'refused';
    if (x.kept.length) { out.left++; if (yes) out.wrong.push({ form: x.form, kept: x.kept, no: x.refused[0].stored.map((e) => `${e.key}=${e.value}`), yes: x.accepted[0].stored.map((e) => `${e.key}=${e.value}`), before: x.none.stored.length > 0, why: said.why }); }
    else { out.refusals++; const f = (out.forms[x.form] ??= [0, 0]); f[1]++; if (yes) { out.proven++; f[0]++; } }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [n = 20000, seed = Date.now() % 1e6, file = path.join(import.meta.dirname, '../judge.mjs')] = process.argv.slice(2);
  const { judge } = await import(pathToFileURL(path.resolve(String(file))).href);
  const r = count(judge, Number(n), Number(seed));
  console.log(`seed ${seed}: an optional group stayed on in ${r.left}, called refused all the same: ${r.wrong.length}; real refusals proven ${r.proven} of ${r.refusals} (${Math.round(100 * r.proven / r.refusals)}%)`);
  console.log(Object.entries(r.forms).map(([k, [a, b]]) => `${k} ${Math.round(100 * a / b)}%`).join(', '));
  const kinds = new Map();
  for (const w of r.wrong) if (!kinds.has(`${w.form} ${w.why.slice(0, 40)}`)) kinds.set(`${w.form} ${w.why.slice(0, 40)}`, w);
  for (const w of [...kinds.values()].slice(0, 14)) console.log(JSON.stringify(w));
  process.exit(r.wrong.length ? 1 : 0);
}

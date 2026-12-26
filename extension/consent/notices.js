// Upstream rules for notices with nothing to refuse: the one press their "refusal" makes is the press their "accept" makes
// ("I understand", "OK", a cross). That is no refusal, so it is never reported as one: such a rule only hides the notice, or
// presses its cross, and says "banner hidden". Worked out from the rules at build time (build.mjs), so new ones are covered.
const PRESS = ['click', 'waitForThenClick', 'eval'];
function presses(steps, out = []) {
  for (const s of [].concat(steps ?? [])) {
    for (const k of PRESS) if (s[k]) out.push(JSON.stringify(s[k]));
    for (const k of ['then', 'else', 'any']) presses(s[k], out);
  }
  return out;
}
// The same notice under two selectors, or a cross that the plugin takes for "yes".
const ALSO = ['remove-cookie-notice', 'eu-cookie-law-popup'];
// The whole notice, where a rule only knows its button.
const BOX = {
  'cookie-box-notice': '.cookie-box__in', dlibra: '.cookies:has(> p > button.cookies__button)', babylonbee: '.cookie-notice-layout', bringatrailer: '#banner-terms', ecoprivacy: '.ecoPrivacyMain',
  nperf: '#consent.container-banner-cookie', 'ometv.pl': 'section.cookie-note[role=region]', 'rejestr.io': '#footer > .container > .d-flex:has(> button.btn-outline-primary)', 'vd-ch': '.alert-cookie:has(#dismiss-cookie-banner-button)',
  'txxx-network': ['.cookie-notify', '.cookies-policy-block', '.header__cookie'].map((s) => `${s}:has(a[href*="cookies_policy"])`).join(', '),
};
// Pop-ups that lock the page behind them: hiding alone would leave it locked, so their button is pressed.
const LOCKS = ['telegram-im', 'schadefonds', 'massaggiamilano'];
const REFUSES = /declin|reject|deny|refus/i; // both of its steps refuse (blocksy)
const CROSS = /clos|zamknij|cross/i, SAYS_YES = /accept|agree|confirm|understand|dismiss|[-_]ok\b/i;

// { name: 'hide' | 'close' | the selector to hide }
export function noticeRules(rules) {
  const out = {};
  for (const r of rules) {
    const no = presses(r.optOut), yes = presses(r.optIn);
    const same = no.length > 0 && no.every((x) => yes.includes(x)) && yes.every((x) => no.includes(x)) && !no.some((x) => REFUSES.test(x));
    if (r.cosmetic || !same && !ALSO.includes(r.name)) continue;
    out[r.name] = BOX[r.name] ?? (same && no.every((x) => CROSS.test(x) && !SAYS_YES.test(x)) || LOCKS.includes(r.name) || !r.prehideSelectors?.length ? 'close' : 'hide');
  }
  return out;
}
// The compact rules (autoconsent's lib/encoding.ts) with those changed; the package itself stays as it is.
export function quietNotices(compact, notices) {
  for (const r of compact.r) {
    const how = notices[r[1]];
    if (!how) continue;
    r[2] = 1; // cosmetic
    if (how !== 'close') { r[8] = how === 'hide' ? r[5].map((h) => ({ h })) : [{ hide: how }]; r[9] = []; }
  }
  return compact;
}

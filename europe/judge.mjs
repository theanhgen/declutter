// What happened on a page, from the frames' probes and the extension's own record. Pure, so it is unit-tested.
// refused   the banner is gone and declutter says it refused (or applied the person's choice)
// hidden    gone, but only hidden: the site has no answer
// wall      agree to tracking or pay: declutter said so, or the words are there; never something to refuse
// missed    a banner is still visible (declutter: said it failed, or saw nothing)
// none      no banner seen: none shown to this browser, or it was gone before the look
// unreachable / blocked   the site did not load / answered with a robot check
export function judge({ error, status, state, probes = [] }) {
  const top = probes.find((p) => !p.framed);
  if (error || !top) return { result: 'unreachable', why: error ?? 'no page' };
  if ([401, 403, 429, 503].includes(status) || /just a moment|attention required|access denied|are you a robot|captcha/i.test(top.title)) return { result: 'blocked', why: `${status} ${top.title}` };
  const seen = probes.filter((p) => p.box);
  const box = (seen.find((p) => p.box.buttons.some((b) => b.kind !== 'other')) ?? seen[0])?.box ?? null;
  const has = (kind) => !!box?.buttons.some((b) => b.kind === kind);
  if (state?.consent === 'wall') return { result: 'wall', why: 'declutter recognised it', box };
  if (box && has('pay') && !has('refuse')) return { result: 'wall', why: 'a button to pay and none to refuse: check by hand', box, unknown: true };
  if (box && (has('accept') || has('refuse') || has('settings'))) return { result: 'missed', why: state?.consent ? `declutter: ${state.consent}` : 'declutter saw nothing', box };
  if (state?.consent === 'failed') return { result: 'missed', why: 'declutter: failed', box };
  if (state?.consent === 'done') return state.cosmetic ? { result: 'hidden', why: 'no refuse button used' } : { result: 'refused', why: state.cmp ?? '' };
  if (state?.consent === 'choice') return { result: 'refused', why: state.adapter ?? 'choice' };
  return { result: 'none', why: '' };
}

const PLACE = (host) => host.replace(/^www\./, '').replace(/[.]/g, '\\.');
// A rule to try for a missed banner, or the reason there is none. Always a draft: a person reads it, tries it on the
// live site and moves it to data/rules-cz/ with a canary entry. Walls never get one (they may only ever be accepted).
export function draftRule(host, { result, box }, { scheme = 'https' } = {}) {
  if (result !== 'missed' || !box) return { reason: result === 'wall' ? 'pay wall: no refuse rule, ever' : 'nothing to draft from' };
  if (box.shadow) return { reason: 'the banner is in a shadow root or frame: write it by hand' };
  const pick = (kind) => box.buttons.find((b) => b.kind === kind && b.selector);
  const refuse = pick('refuse'), accept = pick('accept');
  if (!refuse) return { reason: box.buttons.some((b) => b.kind === 'settings') ? 'no refuse button on the first layer: needs the settings steps by hand' : 'no refuse button' };
  if (!accept) return { reason: 'no accept button found: a rule needs both' };
  const found = box.unique ? box.selector : refuse.selector;
  return { rule: {
    name: `dt-${host.replace(/^www\./, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
    _comment: `DRAFT by europe/run.mjs. Banner: "${box.text.slice(0, 100)}". Buttons: ${box.buttons.map((b) => b.text).join(' / ').slice(0, 160)}`,
    runContext: { urlPattern: `^${scheme}://([a-z0-9-]+\\.)*${PLACE(host)}[:/]` },
    detectCmp: [{ exists: found }],
    detectPopup: [{ visible: found }],
    optIn: [{ waitForThenClick: accept.selector }],
    optOut: [{ waitForThenClick: refuse.selector }, { waitForVisible: found, check: 'none', timeout: 5000 }],
  } };
}

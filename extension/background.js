// Background: settings, data (bundled + remote, D6), autoconsent wiring, per-tab status and badge.
import { evalSnippets, filterCompactRules } from '@duckduckgo/autoconsent';
import compactRulesText from '@duckduckgo/autoconsent/rules/compact-rules.json' with { type: 'text' };
import { applyCategories } from './consent/categories.js';
import { optionalGranted } from './consent/outcome.js';
import { classify } from './consent/general-decide.js';
import { quietNotices } from './consent/notices.js';
import { asksAccount, isAccountButton, isConsentWall, leadsToPay } from './consent/pay-words.js';
import { declutterSnippets } from './consent/snippets.js';
import { i18nReady, lang } from './i18n.js';
import { ACCEPT_LIMIT, acceptAfterReload, acceptOutcome, badgeFor, chipFor, choiceMode, STUCK_AFTER_MS, GPC_RULE_ID, gpcExcludeMatches, gpcRule, hostMatches, keepRemoteLists, mergeData, reportUrl, siteMode, validData, FRESH_OUTCOME, afterSend, expireSends, sendsDue, fetchRuleList, ruleListStatus, wallMode, REASON_WORD, reasonWord, markFixed, siteRules, bannerSuspected } from './lib.js';

const api = globalThis.browser ?? globalThis.chrome;
Object.assign(evalSnippets, declutterSnippets);

const DEFAULT_SETTINGS = {
  shorts: true,
  posts: true,
  playables: true,
  dates: true,
  consent: true,
  // Rule lists (Consent-O-Matic's "Rule Lists"): extra data.json URLs merged over the bundled data. The one baked
  // in at build time (DECLUTTER_DATA_URL) comes first; dataUrl is the older single-URL setting.
  // eslint-disable-next-line no-undef
  dataUrls: __DATA_URL__ ? [__DATA_URL__] : [],
  dataUrl: '',
  // "Your choice" (Consent-O-Matic's categories). All off = refuse everything (default).
  categories: { A: false, B: false, D: false, E: false, F: false, X: false },
  // Display: 'hide' the banner while answering (prehide), or 'show' it.
  display: 'hide',
  // Banners no rule knows: read the banner and refuse it (consent/general.js). Off until it passes its blind test (D13).
  general: false,
  // The chip: a short note on the page when a banner was answered (consent/chip.js).
  chip: true,
  // Global Privacy Control: tell sites "do not sell or share" (header + navigator property). Off by default: few EU
  // sites act on it today, and it makes the browser a little more distinguishable.
  gpc: false,
  // Dev: autoconsent's eval log and a delay before each click (to watch it work).
  debugEvals: false,
  clickDelay: false,
  // Per-site choices (siteMode in lib.js): banners left alone (exceptions) or accepted (acceptSites); refuseSites
  // overrides a parent domain on either. Everywhere else: refused.
  exceptions: [],
  acceptSites: [],
  refuseSites: [],
  // Pay-wall sites set to "ask me" in the popup: wait for the popup there even in auto mode. On a wall site
  // acceptSites means "agree for me" (even in manual mode); see wallMode in lib.js.
  wallAskSites: [],
  // Consent-or-pay walls: 'auto' (default; 'manual' in store builds, see build.mjs --store) = accept (Souhlasím) automatically; 'manual' = detect, show a currency
  // badge, accept only when asked from the popup. Walls are never refused or hidden either way.
  walls: __WALLS_DEFAULT__,
  // autoconsent's own console logging, for diagnosing a site (canary: DEBUG=1).
  debug: false,
};
const DATA_REFRESH_MINUTES = 12 * 60;
const isWallRule = (name) => /^(cz-)?wall-/.test(name);
// autoconsent's code-based rules are compiled in and run whatever rules we pass. On a wall site they must be
// off, or e.g. the generic Sourcepoint rule claims Spiegel's wall frame before the wall rule sees its buttons.
// Names from node_modules/@duckduckgo/autoconsent/lib/cmps/*.ts (unit-tested against the installed version).
export const BUILTIN_CMPS = ['TrustArc-top', 'Cybotcookiebot', 'Sourcepoint-frame', 'consentmanager.net', 'Evidon',
  'Onetrust', 'Klaro', 'Uniconsent', 'Conversant', 'tiktok.com', 'Admiral'];
// Loop guard: if a site keeps re-showing its wall after we accepted, stop auto-accepting in that tab.
const WALL_AUTO_LIMIT = 2;
const WALL_AUTO_WINDOW_MS = 60000;
const wallLogKey = (tabId) => `wall-log-${tabId}`;
// cz-wall-seznam-teaser and cz-wall-seznam-page are one flow: count them together.
const wallFamily = (name) => name.replace(/^(cz-)?wall-/, '').split('-')[0];
async function wallLog(tabId) {
  const log = (await api.storage.session.get(wallLogKey(tabId)))[wallLogKey(tabId)] ?? [];
  return log.filter((e) => Date.now() - e.at < WALL_AUTO_WINDOW_MS);
}
const loops = (log, families) => families.some((f) => log.filter((e) => e.family === f).length >= WALL_AUTO_LIMIT);
// Reads and writes of the wall log go through serial() like setTab: the top frame and a wall iframe can report the
// same wall at once, and two overlapping read/append/writes would keep one entry (or read a stale count), letting the
// loop guard allow an extra auto-accept.
function isLooping(tabId, families) {
  return serial(wallLogKey(tabId), async () => loops(await wallLog(tabId), families));
}
// decide(looping) -> whether this wall is auto-accepted; if so it is logged in the same step as the check.
function checkAndLogAutoAccept(tabId, cmp, decide) {
  return serial(wallLogKey(tabId), async () => {
    const log = await wallLog(tabId);
    const looping = loops(log, [wallFamily(cmp)]);
    const accepting = await decide(looping);
    if (accepting) await api.storage.session.set({ [wallLogKey(tabId)]: [...log, { family: wallFamily(cmp), at: Date.now() }] });
    return { looping, accepting };
  });
}

// Settings and merged data are read for every frame's init; keep them for the worker's lifetime and drop them
// when storage changes (the listener below). Promises, so concurrent frames share one read. Treat as read-only.
let settingsCache;
let dataCache;
api.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings) settingsCache = null;
  if (changes.remoteData) dataCache = null;
});

// Per-site lists must be arrays: hostMatches on anything else throws and silently stops every frame's init.
const normalise = (s) => ({ ...s, exceptions: Array.isArray(s.exceptions) ? s.exceptions : [],
  acceptSites: Array.isArray(s.acceptSites) ? s.acceptSites : [], refuseSites: Array.isArray(s.refuseSites) ? s.refuseSites : [],
  wallAskSites: Array.isArray(s.wallAskSites) ? s.wallAskSites : [] });

function getSettings() {
  settingsCache ??= api.storage.local.get('settings').then(({ settings }) => normalise({ ...DEFAULT_SETTINGS, ...settings }));
  settingsCache.catch(() => { settingsCache = null; });
  return settingsCache;
}

// ---- data: bundled data.json merged with every rule list (D6) ----
// Inlined at build time (like the compact rules below): fetching data.json just after the worker woke delayed the
// first frame's initResp. The file is still in the build for the settings page.
let bundledData;
function getBundledData() {
  bundledData ??= JSON.parse(__BUNDLED_DATA__);
  return bundledData;
}

// remoteData = the rule lists already merged together (also read by the Shorts content script).
function getData() {
  dataCache ??= Promise.all([api.storage.local.get('remoteData'), getBundledData()])
    .then(([{ remoteData }, bundled]) => mergeData(bundled, validData(remoteData) ? remoteData : null));
  // A failed read must not stick for the worker's lifetime.
  dataCache.catch(() => { dataCache = null; });
  return dataCache;
}

// Wall rules' urlPatterns, compiled once per pattern instead of on every frame's init.
const patterns = new Map();
const pattern = (source = '') => {
  if (!patterns.has(source)) patterns.set(source, new RegExp(source));
  return patterns.get(source);
};

const ruleListUrls = (s) => [...new Set([...(s.dataUrls ?? []), s.dataUrl].filter(Boolean))];

// One refresh at a time, so two runs never race on remoteLists/remoteStatus. A call made while one runs (alarm,
// settings change, "update rules now") gets one more run after it, which reads the settings as they are by then.
let refreshing, queued;
function refreshRemoteData() {
  if (refreshing) return (queued ??= refreshing.catch(() => {}).then(() => { queued = undefined; return refreshRemoteData(); }));
  refreshing = doRefreshRemoteData().finally(() => { refreshing = undefined; });
  return refreshing;
}

async function refreshesDone() {
  while (refreshing ?? queued) await (queued ?? refreshing).catch(() => {});
}

async function doRefreshRemoteData() {
  const urls = ruleListUrls(await getSettings());
  const { remoteStatus = {}, remoteLists: previous } = await api.storage.local.get(['remoteStatus', 'remoteLists']);
  const fetched = {};
  for (const url of urls) {
    const result = await fetchRuleList(url);
    if (result.data) fetched[url] = result.data;
    remoteStatus[url] = ruleListStatus(remoteStatus[url], result);
  }
  for (const url of Object.keys(remoteStatus)) if (!urls.includes(url)) delete remoteStatus[url];
  const remoteLists = keepRemoteLists(urls, previous, fetched);
  const merged = urls.map((u) => remoteLists[u]).filter(Boolean).reduce((acc, d) => mergeData(acc, d), null);
  await api.storage.local.set({ remoteData: merged, remoteLists, remoteStatus,
    // kept for older settings pages / tests
    remoteDataStatus: urls.length ? { ok: Object.keys(fetched).length === urls.length, at: Date.now(), ...(merged && { generated: merged.generated }) } : undefined });
  // A reported site the new rules now cover: the popup and settings say it was fixed. Also runs after an update,
  // whose bundled data may be the fix (start() refreshes on install and update).
  const { reports = [] } = await api.storage.local.get('reports');
  const marked = markFixed(reports, mergeData(await getBundledData(), merged));
  if (marked.some((r, i) => r !== reports[i])) await api.storage.local.set({ reports: marked });
}

// ---- autoconsent rules ----
// Bundled, not fetched: reading a 270 KB extension file just after the worker wakes took 46 ms to 3.4 s, and the
// first frame's initResp (which starts prehide) waited on it. Parsing the string costs ~3 ms.
let compactRules;
function getCompactRules() {
  compactRules ??= quietNotices(JSON.parse(compactRulesText), __NOTICES__);
  return compactRules;
}

// Accept steps by rule name (build.mjs), for sites set to accept. Only the one rule a page needs is sent to it.
let builtInAcceptSteps;
async function acceptStepsFor(cmp) {
  if (BUILTIN_CMPS.includes(cmp)) return null; // in autoconsent's code, already in the page
  const own = (await getData()).consent.rules.find((r) => r.name === cmp);
  if (own) return own.optIn ?? [];
  builtInAcceptSteps ??= JSON.parse(__ACCEPT_STEPS__);
  return builtInAcceptSteps[cmp] ?? [];
}

// ---- per-tab status (session storage survives the worker being suspended) ----
// One read-modify-write at a time per key: frames of a tab report at once, and two overlapping writes would each start
// from the same old value, the later one dropping the other's fields.
const queues = new Map();
function serial(key, fn) {
  const run = (queues.get(key) ?? Promise.resolve()).then(fn, fn);
  const tail = run.catch(() => { /* the caller sees it */ });
  queues.set(key, tail);
  tail.then(() => { if (queues.get(key) === tail) queues.delete(key); });
  return run;
}
const tabKey = (tabId) => `tab-${tabId}`;
async function getTab(tabId) {
  return (await api.storage.session.get(tabKey(tabId)))[tabKey(tabId)] ?? {};
}
// patch may be a function of the current record (null = no change), to decide on the state it is merged into.
function setTab(tabId, patchOrFn, reset = false) {
  return serial(tabKey(tabId), async () => {
    const prev = await getTab(tabId);
    const patch = typeof patchOrFn === 'function' ? patchOrFn(prev) : patchOrFn;
    if (!patch) return prev;
    const next = { ...(reset ? {} : prev), ...patch };
    await api.storage.session.set({ [tabKey(tabId)]: next });
    await paintBadge(tabId, next);
    if ('consent' in patch) await showChip(tabId, prev, next, reset);
    return next;
  });
}

const chipKey = (tabId) => `chip-${tabId}`;
async function showChip(tabId, prev, next, reloaded) {
  const last = (await api.storage.session.get(chipKey(tabId)))[chipKey(tabId)];
  await i18nReady;
  const chip = chipFor(prev, next, last, Date.now(), reloaded);
  if (!chip || !next.host || !(await getSettings()).chip) return;
  await api.storage.session.set({ [chipKey(tabId)]: { host: next.host, consent: next.consent, text: chip.text, at: Date.now() } });
  // host: the tab may have moved on while this was awaited; the page shows the chip only if it is still that site.
  api.tabs.sendMessage(tabId, { type: 'chip', host: next.host, ...chip }, { frameId: 0 }).catch(() => { /* page gone */ });
}

async function paintBadge(tabId, state) {
  await i18nReady;
  const b = badgeFor(state);
  try {
    await api.action.setBadgeText({ tabId, text: b.text });
    await api.action.setBadgeBackgroundColor({ tabId, color: b.color });
    await api.action.setTitle({ tabId, title: b.title });
  } catch { /* tab closed */ }
}

// ---- counters (Settings → about); local only ----
function bump(patch, cmp, clicks = 0) {
  return serial('stats', () => bumpNow(patch, cmp, clicks));
}
async function bumpNow(patch, cmp, clicks) {
  const { stats = {} } = await api.storage.local.get('stats');
  for (const [k, v] of Object.entries(patch)) stats[k] = (stats[k] ?? 0) + v;
  if (cmp) {
    stats.byCmp ??= {};
    const row = (stats.byCmp[cmp] ??= { filled: 0, clicks: 0 });
    row.filled += 1;
    row.clicks += clicks;
  }
  stats.since ??= Date.now();
  await api.storage.local.set({ stats });
}

// "report this site" from the popup: kept locally so rules can be written for it later. rulesAtReport: the rules
// and wall entry that matched it then (markFixed in lib.js compares later rule lists against it).
async function report(tabId) {
  const tab = await api.tabs.get(tabId);
  const state = await getTab(tabId);
  const { reports = [] } = await api.storage.local.get('reports');
  const entry = { url: tab.url, host: new URL(tab.url).hostname, at: Date.now(), consent: state.consent ?? 'none', cmp: state.cmp ?? '',
    rulesAtReport: siteRules(await getData(), tab.url) };
  // Reporting the site again must not drop a send the user already approved that is still waiting to go out.
  const waiting = reports.find((r) => r.host === entry.host)?.sendPending;
  if (waiting) entry.sendPending = waiting;
  await api.storage.local.set({ reports: [entry, ...reports.filter((r) => r.host !== entry.host)].slice(0, 100) });
  return true;
}

// ---- Global Privacy Control (opt-in; see gpcRule in lib.js) ----
// Re-applied when settings or rule lists change. Queued: overlapping runs would register the script twice.
async function applyGpc() {
  const [s, data] = await Promise.all([getSettings(), getData()]);
  const on = s.gpc && s.consent;
  // A refuseSites override under an accepted or left-alone parent still gets no GPC: the exclusions cover subdomains.
  const skip = [...new Set([...(s.acceptSites ?? []), ...s.exceptions, ...data.consent.walls])];
  try {
    await api.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [GPC_RULE_ID], ...(on && { addRules: [gpcRule(skip)] }) });
  } catch (e) {
    console.warn('declutter: GPC header rule', e);
  }
  try {
    if ((await api.scripting.getRegisteredContentScripts({ ids: ['gpc'] })).length) await api.scripting.unregisterContentScripts({ ids: ['gpc'] });
    if (on) {
      await api.scripting.registerContentScripts([{ id: 'gpc', js: ['consent/gpc.js'], matches: ['<all_urls>'],
        excludeMatches: gpcExcludeMatches(skip), runAt: 'document_start', allFrames: true, world: 'MAIN' }]);
    }
  } catch (e) {
    console.warn('declutter: GPC script', e);
  }
}
let gpcQueue = Promise.resolve();
const queueGpc = () => (gpcQueue = gpcQueue.then(applyGpc, applyGpc));

async function applyShortsRedirect() {
  const { shorts } = await getSettings();
  await api.declarativeNetRequest.updateEnabledRulesets(
    shorts ? { enableRulesetIds: ['shorts'] } : { disableRulesetIds: ['shorts'] });
}

// ---- messages from the content scripts ----
// Frame 0's init per tab while it runs (set by the listener below). It records the tab's new host; a sub-frame
// message waits for it, or during a navigation it would read the previous site's host and get that site's choice.
const tabResets = new Map();
// A pay wall the guard found (pay-guard.js) stands until the user decides: a second rule, such as the one for the page
// around the wall's frame, or a popupFound that arrives late, has nothing to say.
const guardedWall = (tab) => tab.consent === 'wall' && !isWallRule(tab.cmp ?? '') && !tab.general; // one the refuser read gives way to a rule
function showWall(sender, cmp) {
  setTab(sender.tab.id, { ...FRESH_OUTCOME, consent: 'wall', cmp, wallFrame: sender.frameId ?? 0 });
  // A wall in a frame: the page around it may still hide that frame.
  api.tabs.sendMessage(sender.tab.id, { type: 'showBanner' }).catch(() => { /* tab closed */ });
}
// A refusal that takes the visitor to a page to log in, register or subscribe is none, and the site asks again on its next page:
// there it is not pressed again, by a rule or by the refuser. Kept for the browser session. Not when the person did something on
// the page in between (they may have wanted to log in), and not before the site has asked again.
const AWAY = 'refusal-led-away', AWAY_MS = 8000;
// Pressed on such a page already, it counts when that loads again and again by itself after each press (www.larazon.es: /login/, every 1.2 s).
const LOOP = 3, LOOP_MS = 60000;
const reloads = new Map(); // tab -> { host, times }: loads of such a page that came right after a press
const presses = new Map(); // tab -> { host, url, at }: the last refusal, until something else happens
const lastPress = new Map(); // the same, kept over page loads
const siteOf = (host = '') => { const p = host.split('.'); return p.slice(p.length > 2 && p.at(-1).length === 2 && p.at(-2).length < 4 ? -3 : -2).join('.'); }; // amp.x.es, www.x.es
let away = null; // hosts; loaded from session storage once
const awayHosts = async () => (away ??= new Set((await api.storage.session.get(AWAY))[AWAY] ?? []));
awayHosts();
function refusalPressed(sender) {
  const url = sender.tab.url || sender.url;
  if (!/^https?:/.test(url ?? '')) return;
  presses.set(sender.tab.id, { host: new URL(url).hostname, url, at: Date.now() });
  lastPress.set(sender.tab.id, presses.get(sender.tab.id));
  // Its frame may go away with the banner, and the look at what comes after it too: the page itself looks.
  api.tabs.sendMessage(sender.tab.id, { type: 'lookAfter' }, { frameId: 0 }).catch(() => { /* page gone */ });
  api.tabs.sendMessage(sender.tab.id, { type: 'watchTouch' }).catch(() => { /* page gone */ });
}
async function ledAway(tabId, url) {
  const press = presses.get(tabId);
  presses.delete(tabId);
  if (!press || Date.now() - press.at > AWAY_MS) return {};
  if (!asksAccount(url)) return { pressed: true }; // a site that only forgets the answer is no wall
  const loop = reloads.get(tabId)?.host === press.host ? reloads.get(tabId) : { host: press.host, times: [] };
  loop.times = [...loop.times.filter((t) => Date.now() - t < LOOP_MS), Date.now()];
  reloads.set(tabId, loop);
  if (loop.times.length < LOOP && asksAccount(press.url)) return { pressed: true };
  (await awayHosts()).add(press.host);
  await api.storage.session.set({ [AWAY]: [...away] });
  return { pressed: true, away: true };
}
// The site answered a refusal with "pay or accept": not a refusal, and in this browser session not pressed again where it was pressed.
// host: the page's; it is marked itself when it was the way to the settings that led there.
const pressedOn = (tabId, host) => { const p = lastPress.get(tabId); return p && Date.now() - p.at < 60000 && siteOf(p.host) === siteOf(host) ? p.host : ''; };
async function refusalLedToWall(tabId, host, counted) {
  (await awayHosts()).add(pressedOn(tabId, host) || host);
  await api.storage.session.set({ [AWAY]: [...away] });
  if (counted) await bump({ refused: -1 });
}
// After a refusal the site may put up its wall all the same, on this page or the next: then that is what the popup says.
async function wallAfter(msg, sender) {
  const tab = await getTab(sender.tab.id), settings = await getSettings();
  if (!isConsentWall(msg) || !tab.host || siteMode(tab.host, settings) !== 'refuse' || choiceMode(settings.categories) === 'accept') return false;
  let was = false, done = false;
  await setTab(sender.tab.id, (cur) => {
    done = !cur.consent || cur.consent === 'done';
    was = cur.consent === 'done' && !cur.cosmetic;
    return done ? { ...FRESH_OUTCOME, consent: 'wall', cmp: cur.cmp || GENERAL, general: true, wallFrame: sender.frameId ?? 0 } : null;
  });
  if (done) await refusalLedToWall(sender.tab.id, tab.host, was);
  return done;
}
// The first page after a refusal still tells Google "yes": then it was not taken, whatever the banner did. Looked at once.
async function signalsAfter(msg, sender) {
  const tabId = sender.tab.id;
  let was = false, later = false;
  await setTab(tabId, (cur) => {
    later = cur.consent === 'working';
    if (cur.consent !== 'done' || cur.cosmetic || cur.signals) return null;
    was = !!msg.yes;
    return was ? { consent: 'failed', storedYes: String(msg.yes).slice(0, 60), signals: true } : { signals: true };
  });
  if (was) await bump({ refused: -1 });
  return later ? 'later' : '';
}
const unlessGuarded = (patch) => (tab) => (guardedWall(tab) ? null : patch);
async function onConsentMessage(msg, sender) {
  const tabId = sender.tab.id;
  const frameId = sender.frameId ?? 0;
  const senderUrl = sender.url || `${sender.origin}/`;
  // The main frame knows its own URL; sub-frames use the host the main frame recorded, because
  // sender.tab.url can still be the previous page while a navigation is in flight.
  if (frameId !== 0) await tabResets.get(tabId);
  const tabHost = frameId === 0
    ? new URL(senderUrl).hostname
    : (await getTab(tabId)).host ?? new URL(sender.tab.url || senderUrl).hostname;

  switch (msg.type) {
    case 'init': {
      const [settings, data] = await Promise.all([getSettings(), getData()]);
      const wall = hostMatches(tabHost, data.consent.walls);
      const excepted = siteMode(tabHost, settings) === 'ignore';
      const accepting = siteMode(tabHost, settings) === 'accept';
      const prev = await getTab(tabId);
      // "Accept" on Seznam's/Mafra's bottom bar navigates to their consent page; accept there too.
      const wallRules = data.consent.rules.filter((r) => isWallRule(r.name));
      const families = wallRules.filter((r) => pattern(r.runContext?.urlPattern).test(senderUrl)).map((r) => wallFamily(r.name));
      const looping = wall && await isLooping(tabId, families);
      // Only for the wall family that was accepted (Seznam's page after Seznam's bar), never another wall reached meanwhile.
      const acceptPending = prev.acceptUntil > Date.now() && families.includes(prev.acceptFamily) && !looping;
      const reopenPending = prev.reopenUntil > Date.now();
      // refuse (all categories off) / accept (all on, or this site) / mix. The last two only look for the banner:
      // popupFound then sends that rule's accept steps, or applies the mix per CMP (else refuses).
      const mode = accepting ? 'accept' : choiceMode(settings.categories);
      // Accepting is under way in this frame and it loaded again: this page tells whether the banner is gone.
      let recheck = null, refused = false;
      if (frameId === 0) {
        // Many sites reload themselves after the choice is saved; keep showing that it was refused, marked as kept
        // (the popup says it happened before the reload).
        // Not after a switch to accept: that reload is meant to change the answer.
        const led = await ledAway(tabId, senderUrl);
        if (led.away && prev.consent === 'done' && !prev.cosmetic) await bump({ refused: -1 });
        refused = mode !== 'accept' && !wall && (prev.consent === 'done' && !prev.cosmetic && Date.now() - prev.doneAt < 5 * 60000 || prev.consent === 'working' && !!led.pressed) && siteOf(prev.host) === siteOf(tabHost);
        const kept = !led.away && ['done', 'acceptedSite', 'choice', 'accepted'].includes(prev.consent) && prev.host === tabHost && Date.now() - prev.doneAt < 60000
          ? { consent: prev.consent, cmp: prev.cmp, doneAt: prev.doneAt, cosmetic: prev.cosmetic, adapter: prev.adapter,
            clicks: prev.clicks, choiceFallback: prev.choiceFallback, general: prev.general, pressed: prev.pressed, signals: prev.signals, kept: true } : {};
        // Reloaded by the site right after the general refuser pressed "refuse", before it could see the banner go:
        // the new page decides whether it held (startGate's verify).
        const pending = mode !== 'accept' && prev.general && prev.consent === 'working' && prev.host === tabHost && Date.now() - prev.pressedAt < 15000
          ? { ...FRESH_OUTCOME, cmp: GENERAL, general: true, consent: 'working', pressed: prev.pressed, groups: prev.groups, clicks: 1, verify: true, since: Date.now() } : null;
        if (pending) watchStuck(tabId, pending.since);
        // A Short opened in the normal player is a new page load: keep the tab's count of those on the same site.
        // Read at write time (cur), so a redirect counted while this message was being handled is not lost.
        const next = await setTab(tabId, (cur) => ({ host: tabHost, ...(acceptPending && { acceptUntil: prev.acceptUntil, acceptFamily: prev.acceptFamily }),
          ...(reopenPending && { reopenUntil: prev.reopenUntil }), ...(excepted ? { consent: 'paused' } : reopenPending ? {} : pending ?? { ...kept, ...(mode === 'accept' && !wall && settings.consent && acceptAfterReload(cur, tabHost)) }),
          ...(cur.host === tabHost && cur.shortsRedirects && { shortsRedirects: cur.shortsRedirects }) }), true);
        if (next.accept?.pending) { recheck = next.cmp; watchStuck(tabId, next.since); }
      } else if (prev.consent === 'working' && prev.accept?.clicks?.[frameId]) recheck = prev.cmp;
      const logs = { lifecycle: settings.debug, rulesteps: settings.debug, detectionsteps: settings.debug, evals: settings.debugEvals, errors: true };
      // On a wall site only the wall rules run: nothing else on the page is refused, hidden or pre-hidden.
      // "ask me" (manual mode, or that site's own choice) detects the wall and waits for an optIn from the popup;
      // "agree for me" (auto mode, or that site's own choice) accepts at once.
      const config = wall
        ? { enabled: settings.consent && !excepted, autoAction: (wallMode(tabHost, settings) === 'agree' && !looping) || acceptPending ? 'optIn' : null,
          enablePrehide: false, enableCosmeticRules: false, enableGeneratedRules: false, disabledCmps: BUILTIN_CMPS,
          // Sourcepoint wall frames (Spiegel) sometimes render late; look for longer than the default 20 tries.
          detectRetries: 60, logs }
        : { enabled: settings.consent && !excepted, autoAction: mode === 'refuse' ? 'optOut' : null,
          disabledCmps: data.consent.disabledCmps, enablePrehide: settings.display !== 'show', enableCosmeticRules: true,
          // Top frame only: look for cookie-banner wording no rule matched (bannerSuspected). Detection only, no
          // clicks: heuristicMode stays off.
          enableHeuristicDetection: frameId === 0,
          visualTest: settings.clickDelay, logs };
      const rules = wall
        ? { autoconsent: wallRules }
        : {
          // Our Czech rules go first so they win over a generic rule for the same page.
          autoconsent: data.consent.rules.filter((r) => !isWallRule(r.name)),
          compact: filterCompactRules(getCompactRules(), { url: senderUrl, mainFrame: frameId === 0 }),
        };
      const general = !wall && config.enabled && settings.general && mode !== 'accept' && { verify: frameId === 0 && !!(await getTab(tabId)).verify, settings: !!settingsFrom(tabId, frameId, senderUrl, tabHost), debug: !!settings.debug };
      // page: for that page only. By now the tab may show the next one, which must not follow this one's settings.
      await api.tabs.sendMessage(tabId, { type: 'initResp', page: msg.page, rules, config, general, refused, signals: refused && !prev.signals }, { frameId });
      if (recheck) api.tabs.sendMessage(tabId, { type: 'recheckAccept', page: msg.page, cmp: recheck }, { frameId }).catch(() => { /* page gone */ });
      // Just switched to accept in the popup: ask the CMP's stored answer again, so autoconsent can accept it. Once.
      if (frameId === 0 && reopenPending && accepting && !wall && config.enabled) reopenBanner(tabId);
      break;
    }
    case 'eval': {
      let result = false;
      try {
        const [r] = await api.scripting.executeScript({
          target: { tabId, frameIds: [frameId] },
          world: 'MAIN',
          func: evalSnippets[msg.snippetId],
        });
        result = r?.result;
      } catch (e) {
        console.warn('declutter: eval failed', msg.snippetId, e);
      }
      await api.tabs.sendMessage(tabId, { id: msg.id, type: 'evalResp', result }, { frameId });
      break;
    }
    case 'popupFound':
      if (isWallRule(msg.cmp)) {
        // Mirrors the autoAction chosen at init: "agree for me" on this site (unless looping) or a pending accept.
        const settings = await getSettings();
        const { looping, accepting } = await checkAndLogAutoAccept(tabId, msg.cmp, async (looping) => {
          const { acceptUntil, acceptFamily } = await getTab(tabId);
          return (wallMode(tabHost, settings) === 'agree' && !looping) || (acceptUntil > Date.now() && acceptFamily === wallFamily(msg.cmp));
        });
        await setTab(tabId, accepting
          ? { ...FRESH_OUTCOME, consent: 'accepting', cmp: msg.cmp, wallFrame: frameId }
          : { ...FRESH_OUTCOME, consent: 'wall', cmp: msg.cmp, wallFrame: frameId, looping });
      } else {
        const since = Date.now();
        // A new banner: nothing of the previous answer (its time, clicks, adapter, kept mark) carries over.
        const now = await setTab(tabId, unlessGuarded({ ...FRESH_OUTCOME, consent: 'working', cmp: msg.cmp, since }));
        if (guardedWall(now)) break;
        watchStuck(tabId, since);
        const settings = await getSettings();
        const mode = siteMode(tabHost, settings) === 'accept' ? 'accept' : choiceMode(settings.categories);
        if (mode === 'accept') await startAccept(tabId, frameId, msg.cmp, msg.page);
        else if (mode === 'mix') await applyChoice(tabId, frameId, msg.cmp, settings.categories, msg.page);
      }
      break;
    case 'optOutResult':
    case 'optInResult':
      if (!msg.result) await setTab(tabId, unlessGuarded({ consent: 'failed', cmp: msg.cmp }));
      break;
    case 'notAnswered': { // the rule says it is done, but pressed no answer and the banner stands
      let was = false;
      await setTab(tabId, (cur) => { was = cur.consent === 'done' && cur.cmp === msg.cmp && !cur.general; return was ? { consent: 'failed' } : null; });
      if (was) await bump({ refused: -1 });
      break;
    }
    case 'autoconsentDone': {
      // A pay wall agreed to, or a banner refused; for a cosmetic rule, only hidden. Accepting reports acceptOutcome.
      const clicks = msg.totalClicks ?? 0;
      const now = await setTab(tabId, unlessGuarded(isWallRule(msg.cmp)
        ? { consent: 'accepted', cmp: msg.cmp, acceptUntil: 0, doneAt: Date.now(), clicks }
        : { consent: 'done', cmp: msg.cmp, doneAt: Date.now(), clicks, cosmetic: !!msg.isCosmetic }));
      if (guardedWall(now)) break;
      await bump({ clicks, ...(isWallRule(msg.cmp) ? { walls: 1 } : { refused: 1 }) }, msg.cmp, clicks);
      if (!isWallRule(msg.cmp) && !msg.isCosmetic) setTimeout(() => recheckStored(tabId, frameId, now.doneAt, groupsOf(msg)), STORED_AFTER_MS);
      break;
    }
    case 'acceptProgress': {
      // Pressed, or the steps are done: the banner gets its time to close from here.
      const since = Date.now();
      let watch = false;
      const next = await setTab(tabId, (tab) => {
        const watched = tab.accept?.watched ?? [];
        watch = frameId !== 0 && msg.acted && !watched.includes(frameId);
        const accept = { ...tab.accept, ...(watch && { watched: [...watched, frameId] }), clicks: { ...tab.accept?.clicks, [frameId]: msg.clicks }, acted: !!(tab.accept?.acted || msg.acted) };
        return tab.consent === 'acceptedSite' ? { accept } : { consent: 'working', cmp: msg.cmp, since, stuck: false, acceptFailed: '', accept };
      });
      if (next.since !== since) break;
      watchStuck(tabId, since);
      if (watch) watchFrame(tabId, frameId, msg.cmp);
      break;
    }
    case 'acceptOutcome':
      await finishAccept(tabId, frameId, msg);
      break;
    case 'report': {
      // Kept in session storage for the popup; nothing leaves the browser.
      await setTab(tabId, (tab) => !tab.banner && bannerSuspected(tab, msg, frameId === 0) ? { banner: 'suspected' } : null);
      break;
    }
    case 'autoconsentError':
      console.warn('declutter: autoconsent error', msg.details);
      break;
  }
}

// ---- accepting (a site set to accept, or every category on); the page's side is consent/accept.js ----
// Autoconsent found a banner and waits. Send that rule's accept steps. A rule without any (autoconsent wrote those
// for refusing only) cannot accept, and a banner that keeps coming back is left alone: both say so.
async function startAccept(tabId, frameId, cmp, page) {
  let steps = await acceptStepsFor(cmp);
  const state = await setTab(tabId, (tab) => {
    const tries = { ...tab.accept?.tries, [cmp]: (tab.accept?.tries?.[cmp] ?? 0) + 1 };
    const why = steps && !steps.length ? 'steps' : tries[cmp] > ACCEPT_LIMIT ? 'open' : '';
    // Accepted before, and the rule finds the banner on every page all the same (gov.uk's stays in the page, hidden):
    // left alone too, but "not accepted" would be untrue, so nothing is said.
    const silent = why === 'open' && tab.accept?.worked === cmp;
    return { accept: { ...tab.accept, at: Date.now(), tries, pending: false, watched: [], stopped: !!why }, acceptFailed: silent ? '' : why, ...(why && { consent: silent ? '' : 'failed', cmp }) };
  });
  if (state.accept.stopped) steps = [];
  await api.tabs.sendMessage(tabId, { type: 'accept', page, cmp, steps }, { frameId });
}
async function finishAccept(tabId, frameId, msg) {
  let first = false;
  const next = await setTab(tabId, (tab) => {
    first = msg.gone && !tab.accept?.counted;
    return acceptOutcome(tab, msg, frameId);
  });
  // A banner that was only hidden, or left by itself, is not counted as accepted.
  if (first && !next.cosmetic) await bump({ clicks: next.clicks, accepted: 1 }, msg.cmp, next.clicks);
}
// A banner in its own frame takes our script with it when the page removes it: the frame no longer being there is then
// the sign that it is gone. A frame that only loads something else is still there. Asked twice, to be sure.
async function watchFrame(tabId, frameId, cmp) {
  const { accept } = await getTab(tabId);
  for (let missing = 0, i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const now = await getTab(tabId);
    if (now.consent !== 'working' || now.accept?.at !== accept?.at) return; // answered, or another page
    const there = await api.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, func: () => true }).then((r) => !!r?.length, () => false);
    missing = there ? 0 : missing + 1;
    if (missing === 2) { await finishAccept(tabId, frameId, { cmp, gone: true }); return; }
  }
}

// ---- banners no rule knows (consent/general.js) ----
// The reader in a frame asks here before each step, so there is one answer per tab and a rule or a wall always wins.
const GENERAL = 'general';
const GENERAL_LIMIT = 3; // refusals per tab and site in GENERAL_LIMIT_MS: a banner that keeps coming back is left alone
const GENERAL_LIMIT_MS = 5 * 60000;
async function generalAllowed(host) {
  const [settings, data] = await Promise.all([getSettings(), getData()]);
  return !!host && settings.consent && settings.general && siteMode(host, settings) === 'refuse' && choiceMode(settings.categories) !== 'accept'
    && !hostMatches(host, data.consent.walls);
}
// Sites whose settings we opened without finding an answer there.
const SHUT = 'settings-without-answer', opening = new Map(); // tab -> { host, url, at }: whose settings we opened last
const PAGE_MS = 20000; // a page that comes this soon after may be those settings (autoscout24)
// The page we came from, when this one may be the settings our press opened.
function settingsFrom(tabId, frameId, url = '', host = '') {
  const from = opening.get(tabId);
  return frameId === 0 && from && Date.now() - from.at < PAGE_MS && siteOf(from.host) === siteOf(host) && url.split('#')[0] !== from.url ? from.url : null;
}
let shutHosts = null;
async function shutSettings(add) {
  shutHosts ??= new Set((await api.storage.session.get(SHUT))[SHUT] ?? []);
  if (add) { shutHosts.add(add); await api.storage.session.set({ [SHUT]: [...shutHosts] }); }
  return shutHosts;
}
// Nothing was found here by a rule: no state, an answer from before a reload, or our own.
// takeOver: a rule found the banner in this same frame and ended without pressing an answer (content.js says so).
const ruleGaveUp = (tab, msg) => !!msg.takeOver && (tab.consent === 'failed' || tab.consent === 'done' && !tab.cosmetic) && !tab.general && tab.cmp === msg.takeOver;
// What the page stored, read in the banner's frame and in the page around it (consent/outcome.js): a stored yes is never
// reported as a refusal.
async function saidYes(tabId, frameId, snapshot = false, was = '') {
  const found = await Promise.all([...new Set([0, frameId])].map((id) => api.scripting.executeScript({ target: { tabId, frameIds: [id] }, func: optionalGranted, args: [snapshot, was] })
    .then((r) => r?.[0]?.result ?? '', () => '')));
  return found.find(Boolean) ?? '';
}
const groupsOf = (msg) => (typeof msg.groups === 'string' ? msg.groups.slice(0, 2000) : '');
// The same a while after "refused" was said, a rule's too: some tools store the answer late.
const STORED_AFTER_MS = 3000;
async function recheckStored(tabId, frameId, doneAt, groups) {
  const yes = await saidYes(tabId, frameId, false, groups);
  if (!yes) return false;
  console.warn('declutter: stored as accepted', yes);
  let was = false;
  await setTab(tabId, (cur) => { was = cur.consent === 'done' && cur.doneAt === doneAt; return was ? { consent: 'failed', storedYes: yes } : null; });
  if (was) await bump({ refused: -1 });
  return true;
}
// In the page's own script world: presses the one link the content script marked (consent/press.js).
function pressMarked(mark) {
  const find = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.getAttribute('data-declutter-press') === mark) return el;
      const inner = el.shadowRoot && find(el.shadowRoot);
      if (inner) return inner;
    }
    return null;
  };
  const el = find(document);
  el?.removeAttribute('data-declutter-press');
  el?.click();
  return !!el;
}
const generalFree = (tab) => !tab.consent || tab.kept || (tab.general && !['failed', 'wall'].includes(tab.consent));
async function onGeneral(msg, sender) {
  const tabId = sender.tab.id, frameId = sender.frameId ?? 0;
  await tabResets.get(tabId);
  const tab = await getTab(tabId);
  const patch = async (fn) => { let done = false; await setTab(tabId, (cur) => { const p = fn(cur); done = !!p; return p; }); return done; };
  // The debug switch: why it said no, for the page's console.
  const no = async (where) => {
    if ((await getSettings()).debug) {
      const allowed = await generalAllowed(tab.host), cur = await getTab(tabId);
      api.tabs.sendMessage(tabId, { type: 'generalLog', why: `${where}: no. ${allowed ? '' : 'Switched off for this site. '}state ${cur.consent ?? 'none'}, by ${cur.cmp ?? '-'}${cur.general ? ' (refuser)' : ''}${cur.cosmetic ? ', hidden' : ''}${msg.takeOver ? `; asked to take over from ${msg.takeOver}` : ''}` }, { frameId }).catch(() => { /* page gone */ });
    }
    return false;
  };
  switch (msg.step) {
    case 'load': {
      // A rule refused here a moment ago: the reader comes to look for a wall, not to press.
      if (tab.consent === 'done' && !tab.general && !tab.cosmetic && pressedOn(tabId, tab.host) && !msg.takeOver && await generalAllowed(tab.host)) {
        await api.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, func: () => { globalThis.__declutterLookOnly = true; } });
        await api.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ['consent/general.js'] });
        return true;
      }
      if (!(generalFree(tab) || ruleGaveUp(tab, msg)) || !(await generalAllowed(tab.host))) return no('load');
      const from = settingsFrom(tabId, frameId, sender.url, tab.host);
      if (from) await api.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: (url) => { globalThis.__declutterSettingsPage = url; }, args: [from] });
      await api.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ['consent/general.js'] });
      return true;
    }
    case 'frames': // a rule of the page around it gave up on a banner that is drawn in a frame
      if (ruleGaveUp(tab, msg)) api.tabs.sendMessage(tabId, { type: 'takeOverFrame', cmp: msg.takeOver }).catch(() => { /* page gone */ });
      return true;
    case 'claim': {
      if (!(await generalAllowed(tab.host))) return no('claim');
      if ((await awayHosts()).has(tab.host)) { // its refusal leads to a login or subscribe page
        await patch((cur) => (generalFree(cur) || ruleGaveUp(cur, msg) ? { ...FRESH_OUTCOME, cmp: GENERAL, general: true, consent: 'wall', wallFrame: frameId } : null));
        return no('claim, refusing here led to a login or subscribe page');
      }
      const key = `${GENERAL}-${tabId}`;
      const count = await serial(key, async () => {
        const log = ((await api.storage.session.get(key))[key] ?? []).filter((e) => e.host === tab.host && Date.now() - e.at < GENERAL_LIMIT_MS);
        await api.storage.session.set({ [key]: [...log, { host: tab.host, at: Date.now() }] });
        return log.length;
      });
      const since = Date.now();
      const mix = choiceMode((await getSettings()).categories) === 'mix';
      const ok = await patch((cur) => (generalFree(cur) || ruleGaveUp(cur, msg) ? { ...FRESH_OUTCOME, cmp: GENERAL, general: true, since, groups: groupsOf(msg), counted: !!cur.counted || cur.consent === 'done', choiceFallback: mix,
        consent: count >= GENERAL_LIMIT ? 'failed' : 'working' } : null));
      if (!ok || count >= GENERAL_LIMIT) return no(count >= GENERAL_LIMIT ? 'claim, asked too often on this site' : 'claim');
      watchStuck(tabId, since);
      await saidYes(tabId, frameId, true);
      return true;
    }
    case 'opening': { // the way to the settings: not again on a site where it led to no answer, in this browser session
      const shut = await shutSettings();
      if (opening.get(tabId)?.host === tab.host) await shutSettings(tab.host); // it was opened, and the page went on without an answer
      opening.set(tabId, { host: tab.host, url: (sender.tab.url || sender.url || '').split('#')[0], at: Date.now() });
      return !shut.has(tab.host);
    }
    case 'pressed':
      opening.delete(tabId);
      refusalPressed(sender);
      // The banner's frame usually goes away with it, and its script too: then nobody is left to say so.
      if (frameId !== 0) setTimeout(() => frameLeft(tabId, frameId).catch(() => { /* tab closed */ }), 2500);
      return patch((cur) => (cur.general && cur.consent === 'working' ? { pressed: String(msg.label ?? '').slice(0, 60), pressedAt: Date.now() } : null));
    case 'done':
    case 'held': // after a reload: no banner came back
      return generalDone(tabId, (cur) => (msg.step === 'done' ? true : cur.verify), msg, frameId);
    case 'wall': { // accept or pay: nothing was pressed, or a refusal led there, here or on the page before
      const led = !!msg.led || !!pressedOn(tabId, tab.host);
      let was = '';
      const ok = (await generalAllowed(tab.host)) && await patch((cur) => { was = cur.consent === 'done' && !cur.cosmetic; return generalFree(cur) && (led || !cur.kept) || msg.after && was || ruleGaveUp(cur, msg) ? { ...FRESH_OUTCOME, cmp: GENERAL, general: true, consent: 'wall', wallFrame: frameId } : null; });
      if (ok && led) await refusalLedToWall(tabId, tab.host, was);
      return ok;
    }
    case 'check':
      return !tab.general || !(await recheckStored(tabId, frameId, tab.doneAt, tab.groups));
    case 'failed':
      opening.delete(tabId);
      if (msg.opened) await shutSettings(tab.host);
      return patch((cur) => (cur.general ? { consent: 'failed', clicks: msg.clicks ?? 0 } : null));
  }
  return false;
}
async function generalDone(tabId, when, { clicks = 1, saved } = {}, frameId = 0) {
  let first = false;
  const yes = await saidYes(tabId, frameId, false, (await getTab(tabId)).groups);
  if (yes) {
    console.warn('declutter: stored as accepted', yes);
    await setTab(tabId, (cur) => (cur.general && cur.consent === 'working' && when(cur) ? { consent: 'failed', clicks, storedYes: yes, verify: false } : null));
    return false;
  }
  await setTab(tabId, (cur) => {
    if (!cur.general || cur.consent !== 'working' || !when(cur)) return null;
    first = !cur.counted;
    return { consent: 'done', doneAt: Date.now(), clicks, saved: !!saved, counted: true, verify: false };
  });
  if (first) await bump({ clicks, refused: 1 }, GENERAL, clicks);
  return true;
}
async function frameLeft(tabId, frameId) {
  try {
    await api.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, func: () => true });
  } catch {
    await generalDone(tabId, () => true);
  }
}

// A banner still 'working' after STUCK_AFTER_MS was not answered: mark it failed so the badge turns red and the
// chip says so, without waiting for some other event to repaint. setTimeout covers the usual case; the alarm (Chrome
// fires them no sooner than 30 s) covers a worker suspended in between. since: only that same attempt.
const stuckAlarm = (tabId, since) => `stuck-${tabId}-${since}`;
function watchStuck(tabId, since) {
  setTimeout(() => markStuck(tabId, since), STUCK_AFTER_MS + 100);
  api.alarms.create(stuckAlarm(tabId, since), { when: since + Math.max(STUCK_AFTER_MS, 30000) });
}
async function markStuck(tabId, since) {
  api.alarms.clear(stuckAlarm(tabId, since));
  const state = await getTab(tabId);
  if (state.consent === 'working' && state.since === since) await setTab(tabId, { consent: 'failed', stuck: true, ...(state.accept && { acceptFailed: 'open' }) });
}

// "Your choice" with a mix of categories: autoconsent found a banner and waits (autoAction null). Apply the mix
// through the CMP's own API when there is an adapter; otherwise refuse everything, which is the safe side.
async function applyChoice(tabId, frameId, cmp, categories, page) {
  let adapter = '';
  try {
    const [r] = await api.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, world: 'MAIN', func: applyCategories, args: [categories, cmp] });
    adapter = r?.result ?? '';
  } catch (e) {
    console.warn('declutter: category adapter failed', cmp, e);
  }
  if (adapter) {
    await setTab(tabId, { consent: 'choice', cmp, adapter, doneAt: Date.now() });
    await bump({ choice: 1 }, cmp);
  } else {
    await setTab(tabId, { choiceFallback: true });
    await api.tabs.sendMessage(tabId, { type: 'optOut', page }, { frameId });
  }
}

// Popup: "Accept this wall" in manual mode. autoconsent in that frame is waiting for exactly this.
async function acceptWall(tabId) {
  const state = await getTab(tabId);
  if (state.consent !== 'wall' || state.general) return false; // no rule that could agree
  // Found by the guard on a refuse rule, not by a wall rule: accepted like a site set to accept.
  if (!isWallRule(state.cmp)) {
    const since = Date.now();
    await setTab(tabId, { consent: 'working', since });
    watchStuck(tabId, since);
    await startAccept(tabId, state.wallFrame ?? 0, state.cmp);
    return true;
  }
  // A bottom-bar rule only opens the consent page; let that page accept too (and nothing else later: same family only).
  await setTab(tabId, { consent: 'accepting',
    ...(state.cmp.endsWith('-teaser') && { acceptUntil: Date.now() + 30000, acceptFamily: wallFamily(state.cmp) }) });
  await api.tabs.sendMessage(tabId, { type: 'optIn' }, { frameId: state.wallFrame ?? 0 });
  return true;
}

// Popup: this site was just switched to accept. The reload that follows reopens the CMP's banner (DECLUTTER_REOPEN).
async function reopen(tabId) {
  settingsCache = null; // the reload may ask before storage.onChanged arrives here, and would still be refused
  await setTab(tabId, { reopenUntil: Date.now() + 30000 });
  return true;
}
async function reopenBanner(tabId) {
  try {
    await setTab(tabId, { reopenUntil: 0 });
    await api.scripting.executeScript({ target: { tabId, frameIds: [0] }, world: 'MAIN', func: declutterSnippets.DECLUTTER_REOPEN });
  } catch (e) {
    console.warn('declutter: reopen failed', e);
  }
}

// Popup: is this tab's site a pay wall? It then gets the wall control (agree for me / ask me / leave alone).
// The popup sends the tab's url it already has; tabs.get is only a fallback, and a tab without a url is no wall.
async function wallSite(tabId, msg = {}) {
  const url = msg.url ?? (await api.tabs.get(tabId)).url;
  if (!url) return false;
  return hostMatches(new URL(url).hostname, (await getData()).consent.walls);
}

// "send to developer": only when the user presses it in the popup, after seeing the address. Goes to an
// insert-only Supabase table (supabase/migrations); the publishable key can add rows, never read them.
const REPORTS_URL = 'https://wpsmgzihqgdmsrvzpcca.supabase.co/rest/v1/reports';
const REPORTS_KEY = 'sb_publishable_TxwGZ6G_q388MjPCCrFs6w_s9nu8hvC';
// url: the address the popup showed. If the tab has moved to another site since, send nothing (false).
// Otherwise the send is kept on the local report first (sendPending, see lib.js), then tried: true once it went
// out, 'pending' if it could not (offline, server down) and will be retried.
async function sendReport(tabId, { url }) {
  const tab = await api.tabs.get(tabId);
  if (!url || reportUrl(tab.url) !== url) return false;
  const state = await getTab(tabId);
  const host = new URL(tab.url).hostname;
  const pending = { url, at: Date.now(), body: { url, consent: state.consent ?? 'none', cmp: (state.cmp ?? '').slice(0, 60),
    version: api.runtime.getManifest().version, browser: __TARGET__ } };
  const { reports = [] } = await api.storage.local.get('reports');
  const entry = reports.find((r) => r.host === host) ?? { url: tab.url, host, at: pending.at, consent: pending.body.consent, cmp: state.cmp ?? '' };
  await api.storage.local.set({ reports: [{ ...entry, sendPending: pending }, ...reports.filter((r) => r.host !== host)].slice(0, 100) });
  return (await trySend(host, pending)) ? true : 'pending';
}

async function trySend(host, pending) {
  let result;
  try {
    const res = await fetch(REPORTS_URL, {
      method: 'POST',
      headers: { apikey: REPORTS_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(pending.body),
    });
    result = { ok: res.ok, reason: res.ok ? '' : `server answered ${res.status}` };
  } catch (e) {
    result = { ok: false, reason: `offline? ${e.message || e}` };
  }
  const { reports = [] } = await api.storage.local.get('reports');
  await api.storage.local.set({ reports: afterSend(reports, host, pending, result, Date.now()) });
  return result.ok;
}

// What went wrong (#18), picked after the send. The public key can only insert, so: a send still waiting carries the
// reason in its own row; one already sent gets a second row for the same site (scripts/reports.mjs joins them). The
// reason is also kept on the local report. true: noted (and sent or queued); false: not this tab's site, or unknown.
async function sendReason(tabId, { url, reason }) {
  const tab = await api.tabs.get(tabId);
  const state = await getTab(tabId);
  const word = reasonWord(reason, state.leakPath);
  if (!url || reportUrl(tab.url) !== url || !REASON_WORD.test(word)) return false;
  const host = new URL(tab.url).hostname;
  const { reports = [] } = await api.storage.local.get('reports');
  const entry = reports.find((r) => r.host === host);
  if (!entry) return false;
  const pending = entry.sendPending && { ...entry.sendPending, body: { ...entry.sendPending.body, reason: word } };
  await api.storage.local.set({ reports: reports.map((r) => (r.host === host ? { ...r, reason: word, ...(pending && { sendPending: pending }) } : r)) });
  if (pending || !entry.sentAt) return true;
  if (__TARGET__ === 'firefox' && !(await api.permissions.contains({ data_collection: ['browsingActivity'] }).catch(() => false))) return true;
  try {
    await fetch(REPORTS_URL, {
      method: 'POST',
      headers: { apikey: REPORTS_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ url, consent: entry.consent ?? 'none', cmp: (entry.cmp ?? '').slice(0, 60),
        version: api.runtime.getManifest().version, browser: __TARGET__, reason: word }),
    });
  } catch { /* the reason is optional: kept locally, not retried */ }
  return true;
}

// The 12 h data alarm and every popup open: try each send still waiting, give up on those a week old. One run at a
// time, so the alarm and a popup never send the same report twice.
let retrying = null;
function retrySends() {
  retrying ??= (async () => {
    const { reports = [] } = await api.storage.local.get('reports');
    const now = Date.now();
    const due = sendsDue(reports, now);
    if (due.length !== reports.filter((r) => r.sendPending).length) await api.storage.local.set({ reports: expireSends(reports, now) });
    // Firefox: sending a page address needs the optional data-collection permission; if it was taken back, wait.
    if (__TARGET__ === 'firefox' && !(await api.permissions.contains({ data_collection: ['browsingActivity'] }).catch(() => false))) return true;
    for (const r of due) await trySend(r.host, r.sendPending);
    return true;
  })().finally(() => { retrying = null; });
  return retrying;
}

function answerPayWall(msg, sender, sendResponse) {
  const host = /^https?:/.test(sender.tab.url ?? '') ? new URL(sender.tab.url).hostname : '';
  const buttons = [msg.label, ...msg.others], settings = classify(msg.label) === 'settings';
  // The rule took the button for subscribers for the refusal: not pressed, the refuser is next.
  if (!away.has(host) && isAccountButton(msg)) { sendResponse({ wall: false, account: true, opens: [], safe: [] }); return; }
  // On a page that is one to log in already, a link to such a page says nothing (netbank.nordea.dk).
  const wall = leadsToPay(msg) || !!msg.goes && asksAccount(msg.goes) && !asksAccount(sender.url ?? '') || away.has(host);
  if (wall) showWall(sender, msg.cmp); else if (!settings) refusalPressed(sender);
  sendResponse({ wall, opens: buttons.filter((label) => classify(label) === 'settings'), safe: wall ? [] : [...new Set([...buttons, ''])].filter((label) => !leadsToPay({ label, others: buttons.filter((o) => o !== label), text: msg.text })) });
}
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Popup / settings requests come from extension pages only. autoconsent's content script sends its own 'report'
  // (on every state update), which must not reach the popup's handler. Extension pages can be in a tab (tests), so
  // check the sender's URL, not sender.tab (falling back to it if a browser leaves sender.url out).
  const fromExtension = sender.url ? sender.url.startsWith(api.runtime.getURL('')) : !sender.tab;
  const popupRequest = { acceptWall, reopen, report, sendReport, sendReason, retrySends, wallSite }[msg.type];
  if (fromExtension && popupRequest) {
    popupRequest(msg.tabId, msg).then(sendResponse, () => sendResponse(false));
    return true;
  }
  if (fromExtension && msg.type === 'updateData') {
    // Answer once every queued refresh has run too: a list removed meanwhile queues one, and the settings page
    // re-reads storage on this answer, so answering after the older run alone shows the removed list again (#54).
    refreshRemoteData().then(refreshesDone).then(() => sendResponse(true), () => sendResponse(false));
    return true;
  }
  if (!sender.tab) return;
  if (msg.type === 'payWall') { // a rule is about to press its refusal (consent/pay-guard.js)
    // Answered at once if at all possible: the banner may close while the rule waits.
    if (!away) { awayHosts().then(() => answerPayWall(msg, sender, sendResponse)); return true; }
    answerPayWall(msg, sender, sendResponse);
    return;
  }
  if (msg.type === 'signals') { signalsAfter(msg, sender).then(sendResponse, () => sendResponse('')); return true; }
  if (msg.type === 'wallAfter') { wallAfter(msg, sender).then(sendResponse, () => sendResponse(false)); return true; }
  if (msg.type === 'touched') { presses.delete(sender.tab.id); lastPress.delete(sender.tab.id); return; }
  if (msg.type === 'answers') { sendResponse(!['other', 'settings'].includes(classify(String(msg.label)))); return; }
  if (msg.type === 'offersRefusal') { // may a rule hide this box? Not when it has a button that refuses
    const kinds = msg.labels.map((l) => classify(l));
    sendResponse(kinds.some((k) => k === 'reject' || k === 'nec' && kinds.includes('accept')) || kinds.includes('no') && kinds.includes('accept'));
    return;
  }
  if (msg.type === 'pressInPage') { // a "javascript:" link: the browser refuses it to our own script world
    api.scripting.executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] }, world: 'MAIN', func: pressMarked, args: [String(msg.mark)] })
      .then((r) => sendResponse(!!r?.[0]?.result), () => sendResponse(false));
    return true;
  }
  if (msg.type === 'payButton') { // the CMP's own pay button: its rule stops by itself. A site set to accept stays that.
    Promise.all([getTab(sender.tab.id), getSettings()]).then(([tab, s]) => {
      const wall = !!tab.host && siteMode(tab.host, s) === 'refuse' && choiceMode(s.categories) !== 'accept';
      if (wall) showWall(sender, msg.cmp);
      sendResponse({ wall });
    }, () => sendResponse({ wall: false }));
    return true;
  }
  if (msg.type === 'general') {
    onGeneral(msg, sender).then(sendResponse, (e) => { console.warn('declutter: general', msg.step, e); sendResponse(false); });
    return true;
  }
  if (msg.type === 'shortsLeak') {
    setTab(sender.tab.id, { shortsLeak: msg.count, leakPath: msg.path });
  } else if (msg.type === 'shortsHidden') {
    // count: this page's total so far; added: new since the last message; first: the page's first hidden short.
    setTab(sender.tab.id, { shortsHidden: msg.count });
    bump({ shortsHidden: msg.added, ...(msg.first && { shortsPages: 1 }) });
  } else if (msg.type === 'shortsRedirect') {
    bump({ shorts: 1 });
    setTab(sender.tab.id, (t) => ({ shortsRedirects: (t.shortsRedirects ?? 0) + 1 }));
  } else if (msg.type === 'shortsNav') {
    setTab(sender.tab.id, { shortsLeak: 0, shortsHidden: 0 });
  } else {
    const handled = onConsentMessage(msg, sender).catch((e) => console.warn('declutter:', msg.type, e));
    if (msg.type === 'init' && (sender.frameId ?? 0) === 0) {
      tabResets.set(sender.tab.id, handled);
      handled.then(() => { if (tabResets.get(sender.tab.id) === handled) tabResets.delete(sender.tab.id); });
    }
  }
});

api.tabs.onRemoved.addListener((tabId) => { lastPress.delete(tabId); presses.delete(tabId); opening.delete(tabId); });
api.tabs.onRemoved.addListener((tabId) => api.storage.session.remove([tabKey(tabId), chipKey(tabId), wallLogKey(tabId), `general-${tabId}`]));

api.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  // After the cache listener above, so a new wall list from a rule list is what applyGpc reads.
  if (changes.settings || changes.remoteData) queueGpc();
  if (!changes.settings) return;
  applyShortsRedirect();
  const urls = (x) => JSON.stringify(ruleListUrls(x ?? {}));
  if (urls(changes.settings.newValue) !== urls(changes.settings.oldValue)) refreshRemoteData();
});

api.alarms.onAlarm.addListener((a) => {
  if (a.name === 'data') {
    refreshRemoteData();
    retrySends().catch((e) => console.warn('declutter: retrying sends', e));
  }
  const m = a.name.match(/^stuck-(\d+)-(\d+)$/);
  if (m) markStuck(Number(m[1]), Number(m[2]));
});

async function start() {
  await applyShortsRedirect();
  await queueGpc();
  await i18nReady;
  // eslint-disable-next-line no-undef
  if (__UNINSTALL_URL__) api.runtime.setUninstallURL?.(__UNINSTALL_URL__.replace('/bye.html', lang() === 'en' ? '/bye.html' : `/${lang()}/bye.html`))?.catch?.(() => { /* not supported */ });
  if (!(await api.alarms.get('data'))) api.alarms.create('data', { periodInMinutes: DATA_REFRESH_MINUTES });
  await refreshRemoteData();
}
api.runtime.onInstalled.addListener(({ reason }) => {
  start();
  // Safari's container app already walks through setup; there a tab would open on every enable.
  if (reason === 'install' && __TARGET__ !== 'safari') api.tabs.create({ url: api.runtime.getURL('welcome/welcome.html') });
});
api.runtime.onStartup.addListener(start);

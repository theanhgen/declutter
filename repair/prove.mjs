// The visits that prove (or do not prove) a rule: a visitor who answers nothing, one who accepts, and one with the
// built extension. Each has a new profile and does the same: open, reload, a second page in a tab of its own.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { setSettings, tabState } from '../test/lib.mjs';
import { copyRepo } from './copy.mjs';
import { judge } from './judge.mjs';
import { address, ask, bannerSeen, open, pause, stored, top, unseen, visit, waitBanner } from './page.mjs';
import { writeFiles } from './rule.mjs';

// The built Chrome extension of the repo at root with some files changed. Works in a folder of its own, so build/ is
// not touched. Remote rule lists are off: only the rules in this build run.
export async function build(root, files = {}) {
  const { dir, drop } = copyRepo(root, 'repair-build-');
  writeFiles(dir, files);
  await promisify(execFile)(process.execPath, ['build.mjs', 'chrome'], { cwd: dir, env: { ...process.env, DECLUTTER_DATA_URL: '' } });
  return { ext: path.join(dir, 'build/chrome'), drop };
}

// Not a page to look for a banner on: signing in, paying, giving, writing to somebody, the policy itself.
const LEAVE = /log[-_]?(in|out)|sign[-_]?(in|up|out)|prihl|odhla|anmeld|zaloguj|logowan|connexion|inloggen|identif|regist|rejestr|auth|sso|passw|account|konto|ucet|compte|cuenta|mein[-_]|my[-_/]|profil|cart|basket|kosik|koszyk|warenkorb|panier|carrito|carrello|winkel(wagen|mand)|checkout|order|kasse|pokladna|bestell|payment|platb|support|wesprzyj|wspier|podpor|unterstu|spende|donat|dona(r|z)|daruj|soutenir|sostien|steun|subscri|subskry|abo(s|nn?|nnement|nament)?([-_/.]|$)|abonn|abonam|predplat|prenumer|suscri|premium|membership|mitglied|pricing|cennik|contact|kontakt|contatt|impressum|newsletter|terms|agb|regulamin|datenschutz|\.(pdf|zip|docx?|xlsx?|jpe?g|png|mp4|exe|dmg|xml)$|mailto|cookie|privacy|prywatn|soukromi|consent|gdpr/i;
const plainAscii = (t) => { let v = t; try { v = decodeURIComponent(t); } catch { /* as it is */ } return v.normalize('NFD').replace(/\p{M}/gu, ''); };
export const unfit = (url, home) => { try { const u = new URL(url), h = new URL(home); return u.host !== h.host || u.pathname !== h.pathname && LEAVE.test(plainAscii(u.pathname)); } catch { return true; } };
// Pages linked from the content before those in the menus, and those whose link says the same as its address before the rest.
export async function secondPages(page) {
  const all = await page.evaluate(() => [...document.querySelectorAll('a[href]')].slice(0, 3000).map((x) => ({ href: x.href, said: (x.innerText || x.getAttribute('aria-label') || '').slice(0, 80), menu: !!x.closest('header,nav,footer,[role=navigation],[role=banner],[role=contentinfo]'), inside: !!x.closest('main,article,[role=main]') }))).catch(() => []);
  const home = page.url(), rank = (x) => (x.inside ? 0 : x.menu ? 2 : 1);
  const good = all.filter((x) => /^https?:/.test(x.href) && new URL(x.href).pathname !== new URL(home).pathname && !unfit(x.href, home) && !LEAVE.test(plainAscii(x.said).trim().replace(/\s+/g, '-')));
  return [...new Set(good.sort((x, y) => rank(x) - rank(y)).map((x) => { const u = new URL(x.href); return u.origin + u.pathname; }))].slice(0, 4);
}
const HOLD = 2500, HOLD_LONG = 6000; // after an answer the page gets longer to take its banner away
// Was it the site that loaded, or a bot check or an error? '' when it was the site.
async function load(run, page, url) {
  const from = run.sent.length;
  const r = await visit(run, page, url);
  return unseen({ ...r, sent: run.sent.slice(from) }, await top(page, 'pageFacts'));
}
// A second page in a new tab: the first one that is the site itself; behind a bot check another one, at last the same page a little later.
async function another(run, none, home, pace) {
  let blocked = '';
  for (const url of [...(none.seconds ?? []), home]) {
    const tab = await run.ctx.newPage();
    if (blocked) await pause(3000 * pace);
    blocked = await load(run, tab, url);
    if (url === home) return { tab, url, blocked };
    // It led somewhere else: a log-in form, a page that asks for money.
    const elsewhere = !blocked && (unfit(tab.url(), url) || (await top(tab, 'pageFacts'))?.password);
    if (!blocked && !elsewhere) return { tab, url, blocked };
    await tab.close();
  }
}
// The same page again; behind a bot check once more a little later.
async function reload(run, page, url, pace) {
  let blocked = await load(run, page, url);
  if (blocked) { await pause(5000 * pace); blocked = await load(run, page, url); }
  return blocked;
}

const shot = async (page, file) => { if (file) await page.screenshot({ path: file, timeout: 15000 }).catch(() => {}); };
const sameFrame = (url, frames) => {
  const key = (u) => { try { const x = new URL(u); return x.hostname + x.pathname; } catch { return u; } };
  return frames.find((f) => f.url() === url) ?? frames.find((f) => key(f.url()) === key(url)) ?? frames.find((f) => { try { return f.parentFrame() && new URL(f.url()).hostname === new URL(url).hostname; } catch { return false; } });
};
const inFrame = async (page, found, fn, ...args) => {
  const frame = found.main ? page.mainFrame() : sameFrame(found.frameUrl, page.frames());
  return (await ask(page, fn, ...args)).find((r) => r.frame === frame)?.value;
};
// What was sent before the first press says nothing about the answer. The browser reports presses and requests on two ways, so what
// was sent just before still counts.
const sentBy = (run) => { const first = run.clicks[0]?.at ?? Infinity; return run.sent.map((r) => (r.at < first - 500 ? { ...r, early: true } : r)); };
const early = (out, why, evidence = {}) => ({ ...out, stop: why, ...evidence });

// The visitor who answers nothing. Also the first look at the site.
export async function visitNone(host, opts, dir) {
  const run = await open({ opts });
  try {
    const page = await run.ctx.newPage();
    const url = address(host, opts);
    let load = await visit(run, page, url);
    if (load.error) { await pause(2000); load = await visit(run, page, url); }
    const out = { url: page.url() };
    if (load.error && page.url() === 'about:blank' || /^chrome-error/.test(page.url())) return early(out, 'not loaded', { detail: load.error });
    const hit = await waitBanner(page, 13000 * opts.pace);
    await shot(page, path.join(dir, 'before.png'));
    if (!hit) {
      const views = (await ask(page, 'look')).map((r) => r.value);
      const facts = await top(page, 'pageFacts');
      return early(out, 'no refusable banner', { unseen: unseen({ ...load, sent: run.sent }, facts), login: !!facts?.password && facts.text < 1500 && facts.links < 15, landed: page.url(), views });
    }
    const found = { ...hit.value, main: hit.frame === page.mainFrame(), frameUrl: hit.frame.url() };
    Object.assign(out, { found, ms: hit.ms, health: await top(page, 'health'), seconds: await secondPages(page) });
    out.settle = Math.min(15000, hit.ms * 1.5 + Math.max(4000, 5000 * opts.pace)); // never shorter: a banner can come back later than it first came
    await reload(run, page, url, opts.pace);
    // The reloaded page and the second one side by side, for this visitor and for the one with the rule alike.
    const [afterReload, { tab, url: second }] = await Promise.all([bannerSeen(page, sig(found), out.settle, false, HOLD), another(run, out, url, opts.pace)]);
    out.afterReload = afterReload;
    // The page that could be seen comes first for the other visitors too.
    out.second = out.seconds.includes(second) ? second : null;
    if (out.second) out.seconds = [second, ...out.seconds.filter((u) => u !== second)];
    out.onSecond = await bannerSeen(tab, sig(found), out.settle, false, HOLD);
    return { ...out, clicks: run.clicks, sent: run.sent, stored: await stored(run, tab), known: await known(tab) };
  } finally { await run.close().catch(() => {}); }
}
// What a consent tool's own cookie allows (consent/outcome.js), in any frame.
const known = async (page) => (await ask(page, 'known')).map((r) => r.value).find(Boolean) ?? '';
const sig = (found) => ({ text: found.text, label: found.refuse.label });

// Opens the banner's settings to read the second layer. -> { settings, ways, slow }, the likeliest refusal first, or
// { stop } when there is none to go on with: 'none' (they opened, were read, and offer none) or 'unread'.
export async function visitSettings(host, opts, none, dir) {
  const run = await open({ opts });
  try {
    const page = await run.ctx.newPage(), url = address(host, opts);
    const first = async () => { await visit(run, page, url); return waitBanner(page, none.ms + 13000 * opts.pace, 1, unsure(none)); };
    if (!await first()) return { stop: 'unread' };
    const settings = await firstMatch(page, none.found, none.found.refuse);
    if (!settings) return { stop: 'unread' };
    const was = await inFrame(page, none.found, 'opened'), at = page.url();
    // Reads what opened. The page may not have been listening: pressed once more when nothing at all changed.
    const press = async (ms) => {
      await ask(page, 'before');
      await inFrame(page, none.found, 'press', settings);
      const end = Date.now() + ms;
      let slow = false, frame = null, ways = [];
      for (let tick = 0; Date.now() < end; tick++) {
        await pause(400);
        const all = (await ask(page, 'ways')).filter((r) => r.value.length);
        const now = await inFrame(page, none.found, 'opened');
        const moved = now && was && now.text !== was.text || page.url() !== at;
        const hit = all.find((r) => r.frame === frame) ?? all[0];
        // The same answer twice: what slides in is read when it stands still.
        if (hit && (moved || hit.frame !== page.mainFrame())) { if (frame === hit.frame && JSON.stringify(hit.value) === JSON.stringify(ways)) return { slow, frame, ways }; ({ frame, value: ways } = hit); }
        if (!moved && !hit && !slow && tick > 5 && await inFrame(page, none.found, 'matches', settings, none.found.refuse.label)) { slow = true; await inFrame(page, none.found, 'press', settings); }
      }
      return { slow, frame, ways };
    };
    const got = await press(8000);
    await shot(page, path.join(dir, 'settings.png'));
    if (got.ways.length) {
      const main = got.frame === page.mainFrame(), frameUrl = got.frame.url();
      const there = { main, frameUrl };
      // From the start once more: a selector must find its button again, and one that already finds something on the
      // first screen would press too early.
      if (await first()) {
        const all = got.ways.map((w) => w.refuse.selectors);
        const before = await Promise.all(all.map((x) => inFrame(page, there, 'present', x)));
        await press(8000);
        const after = await Promise.all(got.ways.map(async (w) => { const out = []; for (const x of w.refuse.selectors) out.push(await inFrame(page, there, 'matches', x, w.refuse.label)); return out; }));
        got.ways.forEach((w, i) => {
          const good = w.refuse.selectors.map((x, j) => ({ x, early: (before[i]?.[j] ?? 0) > 0, ok: !!after[i][j] })).filter((x) => x.ok).sort((x, y) => Number(x.early) - Number(y.early));
          w.refuse = { ...w.refuse, selectors: good.map((x) => x.x) };
          w.early = !!good[0]?.early;
        });
      }
      const ways = got.ways.filter((w) => w.refuse.selectors.length && !w.refuse.closed && !(w.early && !w.toggles?.length));
      if (ways.length) return { settings, slow: got.slow, main, frameUrl, ways };
    }
    const now = await inFrame(page, none.found, 'opened');
    const read = was && now && page.url() === at && now.text !== was.text && now.text.length > 40 && now.roles.length > 0 && !now.switches && now.roles.every((r) => ['yes', 'close', 'leaves'].includes(r));
    return { stop: read ? 'none' : 'unread', buttons: now?.buttons ?? [] };
  } finally { await run.close().catch(() => {}); }
}
const unsure = (none) => none.found.act === 'guess' || !!none.found.unsure;
// The first selector that finds the same button again in a new profile: ids made up per visit drop out here.
async function firstMatch(page, found, button) {
  for (const s of button.selectors) if (await inFrame(page, found, 'matches', s, button.label)) return s;
  return null;
}

// The visitor who accepts, to know what a yes looks like on this site. Without an accept button: every switch on, then
// save. via: { settings, accept, toggles, save }, when the only way to a yes is behind the settings.
export async function visitAccept(host, opts, none, via = null) {
  const run = await open({ opts });
  try {
    const page = await run.ctx.newPage();
    const url = address(host, opts);
    const load = await visit(run, page, url);
    if (!await waitBanner(page, none.ms + 13000 * opts.pace, 1, unsure(none))) return { stop: 'the banner did not show again in a new profile', unseen: unseen({ ...load, sent: run.sent }, await top(page, 'pageFacts')) };
    const { found } = none;
    const refuse = await firstMatch(page, found, found.refuse);
    const pick = via ?? { accept: found.accept, toggles: found.act === 'save' ? found.toggles : null, save: found.refuse };
    if (via) { await inFrame(page, found, 'press', via.settings); await pause(1500); }
    const button = pick.accept ?? (pick.toggles?.length ? pick.save : null);
    const accept = button && await firstMatch(page, found, button);
    if (!accept || !pick.accept && !(await inFrame(page, found, 'turnOn', pick.toggles.map((t) => t.selectors[0]).filter(Boolean)))) return { refuse, accept: null };
    await pause(300);
    const before = JSON.stringify(await stored(run, page));
    const gone = async () => !(await bannerSeen(page, sig(found), 300));
    await inFrame(page, found, 'press', accept);
    await pause(1500);
    let away = await gone(), mouse = false;
    // The page was not listening yet: once more. Still there: a press like a real mouse.
    for (const how of ['press', 'mouse']) {
      if (away || !await inFrame(page, found, 'matches', accept, button.label)) break;
      if (how === 'press') await inFrame(page, found, 'press', accept);
      else {
        const at = found.main && await inFrame(page, found, 'middle', accept);
        if (!at) break;
        mouse = true;
        await page.mouse.click(at.x, at.y).catch(() => {});
      }
      await pause(1500);
      away = await gone();
    }
    // Some pages store the answer only after a while.
    for (let i = 0; i < 8 && JSON.stringify(await stored(run, page)) === before; i++) await pause(500);
    away ||= await gone();
    await pause(1500 * opts.pace);
    const health = await top(page, 'health');
    await reload(run, page, url, opts.pace);
    const [back, { tab }] = await Promise.all([bannerSeen(page, sig(found), none.settle, false, HOLD_LONG), another(run, none, url, opts.pace).then(async (x) => { await pause(3000); return x; })]);
    return { refuse, accept: pick.accept && !via ? accept : null, compared: true, by: pick.accept ? button.label : 'every switch on, then saved', gone: away, mouse, back, health, clicks: run.clicks, sent: sentBy(run), stored: await stored(run, tab), known: await known(tab) };
  } finally { await run.close().catch(() => {}); }
}

// The visitor with the extension. The reload and the second page run with the extension switched off: a rule that only
// hides, or that answers again on every page, cannot pass for a stored refusal.
export async function visitRule(host, opts, none, ext, dir = null, deep = false) {
  const run = await open({ ext, opts });
  try {
    const page = await run.ctx.newPage();
    const url = address(host, opts);
    let loads = 0;
    // Every state the extension goes through: a page that loads again with the click wipes "working" before "done".
    await run.sw.evaluate(() => { globalThis.__states = []; chrome.storage.session.onChanged.addListener((c) => { for (const [k, v] of Object.entries(c)) if (/^tab-/.test(k) && v.newValue?.consent) globalThis.__states.push([v.newValue.consent, v.newValue.cmp]); }); });
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) loads++; });
    await visit(run, page, url);
    const began = loads;
    const end = Date.now() + none.ms + 16000;
    let state = null, quiet = 0;
    // Until the extension says how it went, or has pressed something and the page has been still for a while.
    while (Date.now() < end) {
      await pause(400);
      const now = await tabState(run.sw, page.url()).catch(() => null);
      if (now?.consent) state = now;
      if (['done', 'failed', 'wall'].includes(now?.consent)) break;
      if (run.clicks.length && Date.now() - run.clicks.at(-1).at > 7000) break;
      if (!now?.consent && !run.clicks.length && Date.now() > end - 16000 + 5000 * Math.max(0.5, opts.pace)) { if (++quiet > 1) break; }
    }
    await pause(1200);
    const out = { state: state?.consent ?? 'none', by: state?.cmp ?? '', cosmetic: !!state?.cosmetic, clicks: [...run.clicks], loads: loads - began,
      went: await run.sw.evaluate(() => globalThis.__states ?? []).catch(() => []) };
    out.gone = !(await bannerSeen(page, sig(none.found), 1500, deep, 1500));
    out.health = await top(page, 'health');
    await shot(page, dir && path.join(dir, 'after.png'));
    if (!out.clicks.length || !out.gone) return { ...out, sent: run.sent, stored: [] };
    await setSettings(run.sw, { consent: false });
    out.blocked = await reload(run, page, url, opts.pace);
    const next = another(run, none, url, opts.pace);
    const onNext = next.then(({ tab }) => bannerSeen(tab, sig(none.found), none.settle, deep, HOLD_LONG, out));
    onNext.catch(() => {}); // told below
    out.back = await bannerSeen(page, sig(none.found), none.settle, deep, HOLD_LONG, out);
    await shot(page, dir && path.join(dir, 'after-reload.png'));
    const { tab, blocked } = await next;
    out.blockedSecond = blocked;
    out.backOnSecond = await onNext;
    await shot(tab, dir && path.join(dir, 'second-page.png'));
    out.stored = await stored(run, tab);
    out.known = await known(tab);
    // Switched on again: the rule must find nothing left to do.
    await setSettings(run.sw, { consent: true });
    const before = run.clicks.length;
    await visit(run, page, url);
    await pause(2500 * Math.max(0.6, opts.pace));
    out.again = run.clicks.slice(before).map((c) => c.label);
    // It pressed once more: then what is stored now is what counts.
    if (out.again.length) Object.assign(out, { stored: await stored(run, page), known: await known(page) });
    return { ...out, sent: sentBy(run) };
  } finally { await run.close().catch(() => {}); }
}

// All checks a proposed (or existing) rule must pass. Every one must hold; `kind` says what sort of failure it is.
// more: { accept, run } of a second refusal and a second accept, for an answer that can only be read by contrast.
export function checks({ none, accept, run, labels, toggles = false, off = [], name, more = null }) {
  const list = [];
  const check = (what, ok, detail = '', id = '') => list.push({ what, ok: !!ok, detail: String(detail), ...(id && { id }) });
  const returns = !!(none.afterReload && none.onSecond);
  const canCompare = [accept, more?.accept ?? accept].every((a) => a.stored && a.gone && !a.back);
  let choice = canCompare && run.stored ? judge({ none, refused: more ? [run, more.run] : run, accepted: more ? [accept, more.accept] : accept, returns })
    : { verdict: 'unclear', sends: [], why: accept.compared && !accept.gone ? 'the banner stayed after the accept button was pressed, so there is nothing to compare with' : accept.compared && accept.back ? 'the banner came back after an accept, so there is nothing to compare with' : accept.compared ? 'accepting did not store anything to compare with' : 'the accept button was not found, so there is nothing to compare with', evidence: [], against: [], table: [] };
  // A banner that stays away by itself proves nothing by staying away: the stored answers must tell yes from no, twice.
  if (!returns && !more && choice.verdict === 'refused') choice = { ...choice, verdict: 'unclear', repeat: true, why: `${choice.why}, but that was seen only once` };
  const known = new Set(none.clicks.map((c) => c.label));
  const refused = run.clicks.filter((c) => c.label === labels.at(-1));
  const other = run.clicks.filter((c) => !labels.includes(c.label) && !known.has(c.label) && !off.includes(c.label) && !(toggles && (/^(checkbox|radio)$/.test(c.type) || /^(label|button|div|span)$/.test(c.tag) && c.label.length < 80 && c.type !== 'submit')));
  const once = none.afterReload ? 'not on the second page' : 'it shows only once by itself, so staying away proves nothing';
  check('without an answer the banner comes back, or the stored answers themselves tell a no from a yes', returns || choice.verdict === 'refused' && choice.contrast, returns ? '' : choice.verdict === 'refused' && choice.contrast ? `${once}; what is stored proves it` : once, 'returns');
  const said = run.state === 'done' && (!name || run.by === name);
  const cutOff = !said && name && run.state === 'none' && run.loads > 0 && run.went.length > 0 && run.went.every(([s, cmp]) => s === 'working' && cmp === name);
  check('the extension answered with this rule and says it is done', said || cutOff, cutOff ? `${name} pressed it, and the page loaded again before it could say so` : `${run.state}${run.by ? ` by ${run.by}` : ''}`);
  check('it was not merely hidden', !run.cosmetic && run.clicks.length > 0, run.cosmetic ? 'a rule that only hides' : '');
  check('the refuse button was pressed', refused.length > 0, refused.map((c) => `“${c.label}”`).join(', ') || `pressed: ${run.clicks.map((c) => `“${c.label}”`).join(', ') || 'nothing'}`);
  check('nothing else on the page was pressed', !other.length, other.map((c) => `“${c.label}” (${c.tag})`).join(', '));
  check('the banner is gone', run.gone);
  check('it stays gone after a reload with the extension switched off', run.back === false && !run.blocked, run.blocked ?? '');
  check('it stays gone on a second page in a new tab, extension off', run.backOnSecond === false && !run.blockedSecond, run.blockedSecond ?? '');
  // A page that keeps its answered banner around, for a moment or out of sight, gets the same refusal again. That changes
  // nothing: the checks above ran without the extension, and what is stored after this press is what is judged.
  const same = run.again?.every((l) => labels.includes(l) || off.includes(l));
  check('the rule finds nothing more to do on the next visit, or only refuses again', run.again && same, !run.again?.length ? '' : same ? 'the answered banner is still in the page, and the rule refuses there again' : `${run.again.length} more clicks`);
  const h = run.health, usable = h && !(h.locked && !(accept.health?.locked)) && !(h.covered && !accept.health?.covered) && h.host === none.health.host && h.path === none.health.path && h.text > 0.5 * (accept.health?.text ?? none.health.text) - 200;
  check('the page still works as it does after an accept', usable, usable ? '' : JSON.stringify(h ?? null));
  check('the stored choice is a refusal, and not what an accept stores', choice.verdict === 'refused', choice.why, 'choice');
  if (more) {
    const again = checks({ none, accept: more.accept, run: more.run, labels, toggles, off, name }).failed.filter((c) => !c.id);
    check('a second refusal in another new profile went the same way', !again.length, again.map((c) => c.what).join('; '));
  }
  // sends: every check holds, but the site tracks a visitor who refused. Its own doing, and never called proven.
  return { list, choice, ok: list.every((c) => c.ok), sends: choice.sends ?? [], failed: list.filter((c) => !c.ok) };
}

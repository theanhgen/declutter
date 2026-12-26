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

const LEAVE = /log[-_]?(in|out)|sign|prihla|odhla|regist|cart|kosik|checkout|account|\.(pdf|zip|docx?|xlsx?|jpe?g|png|mp4|exe|dmg|xml)$|mailto|cookie|privacy|consent|gdpr/i;
const secondPage = (page) => page.evaluate((src) => {
  const no = new RegExp(src, 'i');
  const a = [...document.querySelectorAll('a[href]')].map((x) => { try { return new URL(x.href); } catch { return null; } })
    .find((u) => u && u.host === location.host && /^http/.test(u.protocol) && u.pathname !== location.pathname && !no.test(u.pathname));
  return a ? a.origin + a.pathname : null;
}, LEAVE.source).catch(() => null);

const shot = async (page, file) => { if (file) await page.screenshot({ path: file, timeout: 15000 }).catch(() => {}); };
const sameFrame = (url, frames) => {
  const key = (u) => { try { const x = new URL(u); return x.hostname + x.pathname; } catch { return u; } };
  return frames.find((f) => f.url() === url) ?? frames.find((f) => key(f.url()) === key(url)) ?? frames.find((f) => { try { return f.parentFrame() && new URL(f.url()).hostname === new URL(url).hostname; } catch { return false; } });
};
const inFrame = async (page, found, fn, ...args) => {
  const frame = found.main ? page.mainFrame() : sameFrame(found.frameUrl, page.frames());
  return (await ask(page, fn, ...args)).find((r) => r.frame === frame)?.value;
};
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
    Object.assign(out, { found, ms: hit.ms, health: await top(page, 'health'), second: await secondPage(page) });
    out.settle = Math.min(15000, hit.ms * 1.5 + 5000); // never shorter: a banner can come back later than it first came
    await visit(run, page, url);
    out.afterReload = await bannerSeen(page, sig(found), out.settle);
    const tab = await run.ctx.newPage();
    await visit(run, tab, out.second ?? url);
    out.onSecond = await bannerSeen(tab, sig(found), out.settle);
    return { ...out, clicks: run.clicks, sent: run.sent, stored: await stored(run, tab), known: await known(tab) };
  } finally { await run.close().catch(() => {}); }
}
// What a consent tool's own cookie allows (consent/outcome.js), in any frame.
const known = async (page) => (await ask(page, 'known')).map((r) => r.value).find(Boolean) ?? '';
const sig = (found) => ({ text: found.text, label: found.refuse.label });

// Opens the banner's settings to read the second layer. { stop } when there is no refusal in it to go on with:
// 'none' (they opened, were read, and offer none) or 'unread'.
export async function visitSettings(host, opts, none, dir) {
  const run = await open({ opts });
  try {
    const page = await run.ctx.newPage();
    await visit(run, page, address(host, opts));
    if (!await waitBanner(page, none.ms + 13000 * opts.pace, 1, unsure(none))) return { stop: 'unread' };
    const settings = await firstMatch(page, none.found, none.found.refuse);
    if (!settings) return { stop: 'unread' };
    const was = await inFrame(page, none.found, 'opened'), url = page.url();
    await inFrame(page, none.found, 'press', settings);
    await pause(400);
    const hit = await waitBanner(page, 7000, 2);
    await shot(page, path.join(dir, 'settings.png'));
    // Its own refusal, or one only guessed at: the proof decides either way.
    const got = hit?.value.act === 'guess' ? hit.value.tries.find((t) => ['reject', 'save'].includes(t.act)) : hit?.value;
    if (got && ['reject', 'save'].includes(got.act)) return { settings, ...got, frameUrl: hit.frame.url(), main: hit.frame === page.mainFrame() };
    const now = await inFrame(page, none.found, 'opened');
    const read = was && now && page.url() === url && now.text !== was.text && now.text.length > 40 && now.roles.length > 0 && !now.switches && now.roles.every((r) => ['yes', 'close', 'leaves'].includes(r));
    return { stop: read ? 'none' : 'unread', buttons: now?.buttons ?? [] };
  } finally { await run.close().catch(() => {}); }
}
const unsure = (none) => none.found.act === 'guess' || !!none.found.unsure;
// The first selector that finds the same button again in a new profile: ids made up per visit drop out here.
async function firstMatch(page, found, button) {
  for (const s of button.selectors) if (await inFrame(page, found, 'matches', s, button.label)) return s;
  return null;
}

// The visitor who accepts, to know what a yes looks like on this site.
export async function visitAccept(host, opts, none, dir) {
  const run = await open({ opts });
  try {
    const page = await run.ctx.newPage();
    const url = address(host, opts);
    const load = await visit(run, page, url);
    if (!await waitBanner(page, none.ms + 13000 * opts.pace, 1, unsure(none))) return { stop: 'the banner did not show again in a new profile', unseen: unseen({ ...load, sent: run.sent }, await top(page, 'pageFacts')) };
    const { found } = none;
    const refuse = await firstMatch(page, found, found.refuse);
    const accept = found.accept && await firstMatch(page, found, found.accept);
    if (!accept) return { refuse, accept: null };
    await inFrame(page, found, 'press', accept);
    await pause(1500);
    let gone = !(await bannerSeen(page, sig(found), 300));
    // The page was not listening yet: once more.
    if (!gone && await inFrame(page, found, 'matches', accept, found.accept.label)) {
      await inFrame(page, found, 'press', accept);
      await pause(1500);
      gone = !(await bannerSeen(page, sig(found), 300));
    }
    await pause(1500 * opts.pace);
    const health = await top(page, 'health');
    await visit(run, page, url);
    const back = await bannerSeen(page, sig(found), none.settle);
    const tab = await run.ctx.newPage();
    await visit(run, tab, none.second ?? url);
    await pause(3000);
    return { refuse, accept, gone, back, health, clicks: run.clicks, sent: run.sent, stored: await stored(run, tab), known: await known(tab) };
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
      if (!now?.consent && !run.clicks.length && Date.now() > end - 11000) { if (++quiet > 1) break; }
    }
    await pause(1200);
    const out = { state: state?.consent ?? 'none', by: state?.cmp ?? '', cosmetic: !!state?.cosmetic, clicks: [...run.clicks], loads: loads - began,
      went: await run.sw.evaluate(() => globalThis.__states ?? []).catch(() => []) };
    out.gone = !(await bannerSeen(page, sig(none.found), 1500, deep));
    out.health = await top(page, 'health');
    await shot(page, dir && path.join(dir, 'after.png'));
    if (!out.clicks.length || !out.gone) return { ...out, sent: run.sent, stored: [] };
    await setSettings(run.sw, { consent: false });
    await visit(run, page, url);
    out.back = await bannerSeen(page, sig(none.found), none.settle, deep);
    await shot(page, dir && path.join(dir, 'after-reload.png'));
    const tab = await run.ctx.newPage();
    await visit(run, tab, none.second ?? url);
    out.backOnSecond = await bannerSeen(tab, sig(none.found), none.settle, deep);
    await shot(tab, dir && path.join(dir, 'second-page.png'));
    out.stored = await stored(run, tab);
    out.known = await known(tab);
    // Switched on again: the rule must find nothing left to do.
    await setSettings(run.sw, { consent: true });
    const before = run.clicks.length;
    await visit(run, page, url);
    await pause(2500);
    out.again = run.clicks.slice(before).length;
    return { ...out, sent: run.sent };
  } finally { await run.close().catch(() => {}); }
}

// All checks a proposed (or existing) rule must pass. Every one must hold; `kind` says what sort of failure it is.
export function checks({ none, accept, run, labels, toggles = false, name }) {
  const list = [];
  const check = (what, ok, detail = '') => list.push({ what, ok: !!ok, detail: String(detail) });
  const known = new Set(none.clicks.map((c) => c.label));
  const refused = run.clicks.filter((c) => c.label === labels.at(-1));
  const other = run.clicks.filter((c) => !labels.includes(c.label) && !known.has(c.label) && !(toggles && (/^(checkbox|radio)$/.test(c.type) || /^(label|button|div|span)$/.test(c.tag) && c.label.length < 80 && c.type !== 'submit')));
  check('without an answer the banner comes back (after a reload and on a second page)', none.afterReload && none.onSecond, none.afterReload ? none.onSecond ? '' : 'not on the second page' : 'it shows only once by itself, so staying away proves nothing');
  const said = run.state === 'done' && (!name || run.by === name);
  const cutOff = !said && name && run.state === 'none' && run.loads > 0 && run.went.length > 0 && run.went.every(([s, cmp]) => s === 'working' && cmp === name);
  check('the extension answered with this rule and says it is done', said || cutOff, cutOff ? `${name} pressed it, and the page loaded again before it could say so` : `${run.state}${run.by ? ` by ${run.by}` : ''}`);
  check('it was not merely hidden', !run.cosmetic && run.clicks.length > 0, run.cosmetic ? 'a rule that only hides' : '');
  check('the refuse button was pressed', refused.length > 0, refused.map((c) => `“${c.label}”`).join(', ') || `pressed: ${run.clicks.map((c) => `“${c.label}”`).join(', ') || 'nothing'}`);
  check('nothing else on the page was pressed', !other.length, other.map((c) => `“${c.label}” (${c.tag})`).join(', '));
  check('the banner is gone', run.gone);
  check('it stays gone after a reload with the extension switched off', run.back === false);
  check('it stays gone on a second page in a new tab, extension off', run.backOnSecond === false);
  check('the rule finds nothing more to do on the next visit', run.again === 0, run.again ? `${run.again} more clicks` : '');
  const h = run.health, usable = h && !(h.locked && !(accept.health?.locked)) && !(h.covered && !accept.health?.covered) && h.host === none.health.host && h.path === none.health.path && h.text > 0.5 * (accept.health?.text ?? none.health.text) - 200;
  check('the page still works as it does after an accept', usable, usable ? '' : JSON.stringify(h ?? null));
  const canCompare = accept.stored && accept.gone && !accept.back;
  const choice = canCompare && run.stored ? judge({ none, refused: run, accepted: accept }) : { verdict: 'unclear', sends: [], why: accept.accept ? 'accepting did not store anything to compare with' : 'the accept button was not found, so there is nothing to compare with', evidence: [], against: [], table: [] };
  check('the stored choice is a refusal, and not what an accept stores', choice.verdict === 'refused', choice.why);
  // sends: every check holds, but the site tracks a visitor who refused. Its own doing, and never called proven.
  return { list, choice, ok: list.every((c) => c.ok), sends: choice.sends ?? [], failed: list.filter((c) => !c.ok) };
}

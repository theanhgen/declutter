// Visiting a site for the repair line: a browser with a new profile, the reader in every frame, what the site stored,
// what it sent, and every click that happened on the page.
import * as esbuild from 'esbuild';
import path from 'node:path';
import { launch, root, setSettings } from '../test/lib.mjs';

let bundle;
async function readerCode() {
  bundle ??= esbuild.build({ entryPoints: [path.join(root, 'repair/reader.js')], bundle: true, write: false, format: 'iife', globalName: '__dlReader', target: 'chrome120' })
    .then((r) => `(() => { if (!window.__dl) { ${r.outputFiles[0].text}; window.__dl = __dlReader; } })()`);
  return bundle;
}
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// opts: { http, args, pace }: http and args are for local test sites; pace scales the waiting.
export async function open({ ext = null, opts, mobile = false }) {
  const go = () => launch({ extension: !!ext, ...(ext && { ext }), args: opts.args ?? [], mobile });
  const run = await go().catch(go);
  if (run.sw) await setSettings(run.sw, { general: false, chip: false });
  const clicks = [], sent = [];
  // Every click event, from anyone, as the page sees it. Closed shadow roots are only written down, not opened.
  await run.ctx.exposeBinding('__dlClick', (src, c) => { clicks.push({ ...c, at: Date.now(), frame: src.frame.url() }); }).catch(() => {});
  await run.ctx.addInitScript(() => {
    const tell = window.__dlClick;
    window.addEventListener('click', (e) => {
      const path = e.composedPath().filter((x) => x.nodeType === 1);
      const b = path.find((x) => x.matches('button,a,input,[role=button],[role=switch],[role=checkbox],label')) ?? path[0];
      if (!b) return;
      tell?.({ label: (b.innerText || b.value || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80), tag: b.localName, type: b.type ?? '', id: b.id, trusted: e.isTrusted });
    }, true);
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (o) { const r = attach.call(this, o); if (o?.mode === 'closed') Object.defineProperty(this, 'openOrClosedShadowRoot', { value: r, configurable: true }); return r; };
  });
  run.ctx.on('request', (r) => { sent.push({ at: Date.now(), method: r.method(), url: r.url(), body: r.postData()?.slice(0, 4000) ?? '', type: r.resourceType() }); });
  return { ...run, clicks, sent, opts };
}

export const address = (host, opts) => (/^https?:/.test(host) ? host : `${opts.http ? 'http' : 'https'}://${host}/`);
export async function visit(run, page, url) {
  let status = 0, error = '', challenged = false;
  try { const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }); status = r?.status() ?? 0; const h = r?.headers() ?? {}; challenged = !!(h['cf-mitigated'] || h['x-amzn-waf-action'] || h['x-datadome'] && status >= 400); } catch (e) { error = e.message.split('\n')[0]; }
  return { status, error, challenged };
}
// fn is an exported name of reader.js; runs in every frame. -> [{ frame, value }]
export async function ask(page, fn, ...args) {
  const code = await readerCode();
  const out = [];
  await Promise.all(page.frames().map(async (frame) => {
    const work = (async () => {
      const el = frame === page.mainFrame() ? null : await frame.frameElement().catch(() => null);
      if (el && !(await el.isVisible().catch(() => false))) return;
      await frame.evaluate(code);
      out.push({ frame, value: await frame.evaluate(([f, a]) => window.__dl[f](...a), [fn, args]) });
    })();
    await Promise.race([work.catch(() => {}), pause(6000)]);
  }));
  return out;
}
export const top = async (page, fn, ...args) => (await ask(page, fn, ...args)).find((r) => r.frame === page.mainFrame())?.value;

// Waits until a frame shows a banner with a way to refuse. -> { frame, value, ms } or null after `ms`. A banner that is
// only guessed at (reader.js, guesses) counts once nothing certain has come for a while; unsure: take it at once.
export async function waitBanner(page, ms, layer = 1, unsure = false) {
  const began = Date.now();
  let guessed = 0;
  for (;;) {
    const all = (await ask(page, 'look', layer)).filter((r) => r.value.act);
    const hit = all.filter((r) => r.value.act !== 'guess').sort((a, b) => Number(b.value.act === 'reject') - Number(a.value.act === 'reject'))[0];
    if (hit) {
      await pause(250); // still sliding in: read it once more
      const again = (await ask(page, 'look', layer)).find((r) => r.frame === hit.frame && r.value.act && r.value.act !== 'guess');
      if (again) return { ...again, ms: Date.now() - began };
    } else if (all.length) {
      guessed ||= Date.now();
      if (unsure || Date.now() - guessed > 3500) return { ...all[0], ms: guessed - began };
    } else guessed = 0;
    if (Date.now() - began > ms) return null;
    await pause(300);
  }
}
// Is the frame itself on the screen, in every page around it? If that cannot be told, yes.
async function frameThere(frame) {
  try {
    for (let f = frame; f.parentFrame(); f = f.parentFrame()) {
      const el = await f.frameElement();
      await f.parentFrame().evaluate(await readerCode());
      if (!(await el.evaluate((x) => window.__dl.reachable(x)))) return false;
    }
  } catch { /* gone, or not readable */ }
  return true;
}
// hold: it must stay on the screen that long. A page that takes its banner away once it has read the answer shows it for a moment (note.flash).
export async function bannerSeen(page, sig, ms, deep = false, hold = 0, note = {}) {
  const end = Date.now() + ms;
  let ok = 0, since = 0;
  for (;;) {
    const r = await ask(page, 'seen', sig, deep);
    if (r.length) ok++;
    let there = false;
    for (const x of r) if (x.value && !there) there = await frameThere(x.frame);
    if (there) { since ||= Date.now(); if (Date.now() - since >= hold) return true; } else { if (since) note.flash = true; since = 0; }
    if (Date.now() > end && !since) { if (!ok) throw new Error('the page could not be read'); return false; }
    await pause(400);
  }
}

// Everything the site keeps about this visitor that a browser can show.
export async function stored(run, page) {
  const cookies = (await run.ctx.cookies()).map((c) => ({ where: 'cookie', key: c.name, value: c.value, site: c.domain.replace(/^\./, ''), session: c.expires < 0 }));
  const own = await Promise.all(page.frames().map((f) => Promise.race([pause(4000).then(() => []), f.evaluate(async () => {
    const out = [];
    for (const [where, s] of [['localStorage', () => localStorage], ['sessionStorage', () => sessionStorage]]) {
      try { for (const key of Object.keys(s())) if (!key.startsWith('__dl')) out.push({ where, key, value: String(s()[key]).slice(0, 20000), site: location.hostname, session: where === 'sessionStorage' }); } catch { /* not allowed here */ }
    }
    if (typeof window.__tcfapi === 'function') {
      const d = await new Promise((res) => { setTimeout(() => res(null), 1500); try { window.__tcfapi('getTCData', 2, (x, ok) => res(ok ? x : null)); } catch { res(null); } });
      if (d?.purpose) out.push({ where: 'tcf', key: 'purposes', value: Object.entries(d.purpose.consents ?? {}).filter(([, v]) => v).map(([k]) => k).join('+') || 'none', site: location.hostname });
    }
    return out;
  }).catch(() => [])])));
  const all = new Map();
  for (const e of [...cookies, ...own.flat()]) all.set(`${e.where}|${e.site}|${e.key}`, e);
  return [...all.values()];
}

// Was the site itself there, or something in front of it? '' when it was. facts: reader.js, pageFacts. Never closes a
// report: "could not see the site" goes to a person.
const CHALLENGE = /challenges\.cloudflare\.com|cdn-cgi\/challenge-platform|_Incapsula_Resource|captcha-delivery\.com|datadome|perimeterx|px-c(dn|loud|aptcha)|hcaptcha\.com|recaptcha|awswaf|\/_sec\/(cp_challenge|verify)|kasada|\/ips\.js|geetest|arkoselabs|funcaptcha|friendlycaptcha|turnstile/i;
const BLOCKED = /just a moment|verify(ing)? (that )?you are (a )?human|are you a (robot|human)|not a robot|unusual (traffic|activity)|automated (access|requests)|ověřte, že (jste|nejste)|nejste robot|jste člověk|checking your browser|access (to this page )?(has been |is )?(denied|blocked)|attention required|captcha|kein roboter|robot (check|ou)|pardon our interruption|request (blocked|unsuccessful|could not be satisfied)|security check|enable javascript and cookies|bad gateway|service unavailable|temporarily unavailable|(something|etwas) went wrong|page (not found|cannot be displayed)|stránka nenalezena|not available in your (country|region)|reference (id|#)|ray id|under (maintenance|construction)|údržb/i;
export function unseen({ status = 0, challenged = false, sent = [] }, facts) {
  if (challenged) return 'a bot check stood in front of the site';
  if (status >= 400) return `the site answered with error ${status}`;
  if (!facts) return 'the page could not be read';
  if (facts.text < 1500 && BLOCKED.test(facts.words)) return 'a bot check or an error page stood in front of the site';
  if (facts.captcha && facts.text < 1500) return 'a bot check stood in front of the site';
  if (facts.picture && facts.controls > 2 && !facts.captcha) return '';
  if (facts.text < 900 && facts.links < 8 && !facts.password && sent.some((r) => CHALLENGE.test(r.url))) return 'a bot check without words stood in front of the site';
  if (facts.text < 200 && facts.links < 4 && !facts.password) return `the page was almost empty (${facts.text} characters)`;
  return '';
}

// One visit in one clean profile: load, (refuse | accept | do nothing), look at more pages, reload.
// Records what happened with time stamps and judges nothing.
import { cleanProfile, stateJs } from './browser.mjs';
import { answer, findBanner, isQuestion, isWall } from './banner.mjs';
import { engineConfig, isWallRule, rulesFor } from './rules.mjs';
import { site } from '../classify/lists.mjs';

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const soon = (p, ms, other = null) => Promise.race([Promise.resolve(p).catch(() => other), sleep(ms).then(() => other)]);

export const TIMING = {
  // Waits in ms. "quiet" ends a wait early once no request started for that long; "least" always passes.
  normal: { banner: 12000, before: 3500, settle: { least: 3500, most: 8000, quiet: 1500 }, page: { least: 7000, most: 10000, quiet: 1500 }, long: { least: 11000, most: 14000, quiet: 2000 }, load: 30000 },
  // For local test sites on a fast connection; the long look at one page stays as long as in "normal".
  local: { banner: 8000, before: 2000, settle: { least: 2000, most: 5000, quiet: 800 }, page: { least: 7000, most: 9000, quiet: 800 }, long: { least: 11000, most: 13000, quiet: 1000 }, load: 15000 },
};

const BLOCKED = /just a moment|attention required|access denied|verify(ing)? (you are|you're) (a )?human|are you a robot|unusual traffic|checking your browser|pardon our interruption|request blocked|captcha|overte, ze nejste robot/i;

export async function visit(browser, { url, mode, timing = TIMING.normal, locale, timezone, pages = null, shots = true }) {
  const ctx = await cleanProfile(browser, { locale, timezone });
  const v = { mode, url, startedAt: Date.now(), requests: [], initiators: [], cookieEvents: [], storageEvents: [], documents: [], pages: [], banner: null, answer: null, answeredAt: null, answeredPage: 0, hint: null, state: {}, shots: {}, errors: [], clicks: [], wall: false, blocked: null, bannerReturned: null };
  let timer = null;
  let step = 0; // which page view the browser is on
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);

    // ---- recording ----
    const engine = { popups: [], waiting: new Map() };
    await ctx.exposeBinding('__rpClicked', (_s, c) => { v.clicks.push({ ...c, page: step }); });
    await ctx.exposeBinding('__rpSend', async ({ frame }, m) => {
      const reply = (x) => frame.evaluate((y) => window.__rpReceive?.(y), x).catch(() => {});
      if (m.type === 'init') await reply({ type: 'initResp', rules: { autoconsent: rulesFor(m.url, !frame.parentFrame()) }, config: engineConfig });
      else if (m.type === 'popupFound') engine.popups.push({ cmp: m.cmp, frame, page: step });
      else if (m.type === 'optOutResult' || m.type === 'optInResult') { if (!m.result) engine.waiting.get(frame)?.({ ok: false }); }
      else if (m.type === 'autoconsentDone') engine.waiting.get(frame)?.({ ok: true, clicks: m.totalClicks, cmp: m.cmp });
    });
    engine.run = (frame, type) => new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), 20000);
      engine.waiting.set(frame, (r) => { clearTimeout(t); resolve(r); });
      frame.evaluate((y) => { window.__rpReceive?.({ type: y }); }, type).catch(() => resolve(null));
    });
    let lastRequest = Date.now();
    ctx.on('request', (q) => {
      lastRequest = Date.now();
      let frameUrl = ''; let sub = false;
      try { const f = q.frame(); frameUrl = f.url(); sub = Boolean(f.parentFrame()); } catch { /* service worker or closed frame */ }
      v.requests.push({ t: lastRequest, page: step, url: q.url().slice(0, 4000), type: q.resourceType(), method: q.method(), post: (q.postData() ?? '').slice(0, 2000) || undefined, frame: sub ? frameUrl.slice(0, 300) : undefined, nav: q.isNavigationRequest() && !sub || undefined });
    });
    page.on('websocket', (w) => v.requests.push({ t: Date.now(), page: step, url: w.url().slice(0, 2000), type: 'websocket', method: 'GET' }));
    page.on('dialog', (d) => { d.dismiss().catch(() => {}); });
    ctx.on('page', (p) => { if (p !== page) p.close().catch(() => {}); });
    const cdp = await ctx.newCDPSession(page);
    cdp.on('Network.requestWillBeSent', (e) => {
      const stack = [];
      for (let s = e.initiator?.stack; s && stack.length < 40; s = s.parent) for (const f of s.callFrames) stack.push({ url: f.url, line: f.lineNumber + 1 });
      v.initiators.push({ url: e.request.url.slice(0, 4000), page: step, type: e.initiator?.type, by: e.initiator?.url, line: e.initiator?.lineNumber === undefined ? undefined : e.initiator.lineNumber + 1, stack });
    });
    await cdp.send('Network.enable').catch(() => {});
    await cdp.send('Runtime.enable').catch(() => {});
    await cdp.send('Runtime.setAsyncCallStackDepth', { maxDepth: 12 }).catch(() => {});

    // Cookies of every domain, compared once a second and at every step.
    const jar = new Map(); let looking = Promise.resolve();
    const lookOnce = async () => {
      const now = Date.now();
      const list = await ctx.cookies().catch(() => null);
      if (!list) return;
      const seen = new Set();
      for (const c of list) {
        const k = `${c.name}|${c.domain}|${c.path}`; seen.add(k);
        const old = jar.get(k);
        if (!old || old.value !== c.value || Math.abs(old.expires - c.expires) > 1) {
          v.cookieEvents.push({ t: now, page: step, what: !old ? 'new' : old.value !== c.value ? 'changed' : 'renewed', name: c.name, domain: c.domain, value: c.value.slice(0, 200), expires: c.expires });
          jar.set(k, c);
        }
      }
      for (const k of [...jar.keys()]) if (!seen.has(k)) { const c = jar.get(k); jar.delete(k); v.cookieEvents.push({ t: now, page: step, what: 'removed', name: c.name, domain: c.domain, value: '', expires: 0 }); }
    };
    const look = () => { looking = looking.then(lookOnce); return looking; };
    const store = new Map();
    const lookStorage = async () => {
      const now = Date.now();
      const items = await soon(page.evaluate(() => { const o = []; for (const [w, s] of [['local', localStorage], ['session', sessionStorage]]) for (let i = 0; i < Math.min(s.length, 200); i++) o.push([w, s.key(i), String(s.getItem(s.key(i))).slice(0, 200)]); return o; }), 2000, null);
      if (!items) return;
      const have = new Set(items.map(([w, k]) => `${w}|${k}`));
      for (const key of [...store.keys()]) if (!have.has(key)) { store.delete(key); v.storageEvents.push({ t: now, page: step, what: 'removed', where: key.split('|')[0], name: key.slice(key.indexOf('|') + 1), value: '' }); }
      for (const [w, k, val] of items) if (store.get(`${w}|${k}`) !== val) { v.storageEvents.push({ t: now, page: step, what: store.has(`${w}|${k}`) ? 'changed' : 'new', where: w, name: k, value: val }); store.set(`${w}|${k}`, val); }
    };
    timer = setInterval(look, 1000);
    const wait = async ({ least, most, quiet }) => {
      const t0 = Date.now(); lastRequest = Math.max(lastRequest, t0 - quiet + 1);
      while (Date.now() - t0 < most) { await sleep(150); if (Date.now() - t0 >= least && Date.now() - lastRequest >= quiet) break; }
      await look(); await lookStorage();
    };
    const shot = async (name) => { if (shots) v.shots[name] = await soon(page.screenshot({ type: 'jpeg', quality: 60, timeout: 8000 }), 9000); };
    const go = async (to, referer) => {
      const r = await page.goto(to, { waitUntil: 'domcontentloaded', timeout: timing.load, ...(referer && { referer }) }).catch((e) => { v.errors.push(e.message.split('\n')[0]); return null; });
      const html = r ? await soon(r.text(), 5000, '') : '';
      v.documents.push({ page: step, url: page.url(), status: r?.status() ?? 0, html: html.slice(0, 1500000), headers: r ? { 'content-type': r.headers()['content-type'], 'content-security-policy': r.headers()['content-security-policy']?.slice(0, 500) } : {} });
      v.pages.push({ step, url: page.url(), t: Date.now(), status: r?.status() ?? 0 });
      return r;
    };
    const moves = async () => { // what a visitor does anyway; several sites wait for it before loading tags
      await soon((async () => { await page.mouse.move(300, 300); await page.mouse.move(640, 420, { steps: 4 }); await page.mouse.wheel(0, 900); await sleep(250); await page.mouse.wheel(0, 900); await sleep(150); await page.mouse.wheel(0, -1800); await page.keyboard.press('Shift'); })(), 4000);
    };

    // ---- first page ----
    let first = await go(url);
    if (!first && page.url() === 'about:blank') { await sleep(1500); first = await go(url); }
    const host = (() => { try { return new URL(page.url()).hostname; } catch { return ''; } })();
    v.finalUrl = page.url(); v.site = site(host);
    if (!first) { v.blocked = { why: 'the page did not load', detail: v.errors.at(-1) }; return v; }
    const t0 = Date.now(); let stirred = false; let banner = null;
    while (Date.now() - t0 < timing.banner) {
      banner = await findBanner(page);
      const popup = engine.popups.findLast((p) => p.page === step);
      if (banner && !isQuestion(banner) && !popup) { v.hint = { page: 0, text: banner.text.slice(0, 300), buttons: banner.buttons.map((b) => b.text) }; banner = null; }
      if (banner || popup) {
        await sleep(400); { const b = await findBanner(page); if (isQuestion(b)) banner = b; }
        banner ??= { frame: popup.frame, text: '', buttons: [], id: popup.cmp, score: 0 };
        break;
      }
      // Some banners appear only once the visitor moves. (Never after a banner showed: scrolling can count as consent.)
      if (!stirred && Date.now() - t0 > timing.banner * 0.6) { stirred = true; await moves(); }
      await sleep(300);
    }
    const cmp = engine.popups.findLast((p) => p.page === step)?.cmp ?? null;
    if (!banner) {
      const text = await soon(page.evaluate(() => `${document.title}\n${document.body?.innerText.slice(0, 1500) ?? ''}`), 3000, '');
      if (first.status() >= 400 || (BLOCKED.test(text) && text.length < 1500)) { v.blocked = { why: first.status() >= 400 ? `the site answered with error ${first.status()}` : 'a robot check stood in the way' }; await shot('first'); return v; }
    } else {
      v.banner = { t: Date.now(), text: banner.text, id: banner.id, inFrame: banner.inFrame, frameUrl: banner.inFrame ? banner.frame.url().slice(0, 200) : undefined, buttons: banner.buttons.map(({ text, kind }) => ({ text, kind })), rule: cmp };
      v.wall = isWall(banner, host, cmp);
    }
    v.state.before = await soon(page.evaluate(stateJs), 4000);
    const passed = Date.now() - v.startedAt;
    await wait({ least: Math.max(500, timing.before - Math.max(0, passed - 1500)), most: timing.before + 2000, quiet: 800 });
    await shot('first');
    if (v.wall) return v;

    // ---- the answer ----
    const respond = async (seen) => {
      const now = await findBanner(page); const fresh = isQuestion(now) ? now : seen;
      const at = Date.now();
      const a = await answer(page, mode, fresh, engine, look);
      v.answer = a;
      if (a.done) {
        // The moment that counts is the last press that gave the answer; a rule may have used the tool's own function.
        const presses = v.clicks.filter((c) => c.at >= at && c.page === step);
        v.answeredAt = presses.at(-1)?.at ?? a.pressed.at(-1)?.at ?? Date.now();
        a.presses = presses.map(({ at: t, text, kind }) => ({ at: t, text, kind }));
        v.answeredPage = step;
      }
      await wait(timing.settle);
      v.state.after = await soon(page.evaluate(stateJs), 4000);
      await shot('after');
    };
    // A banner that takes its time, or shows up only on a later page.
    const lateLook = async () => {
      const b = await findBanner(page);
      if (!b) return;
      if (!isQuestion(b)) { v.hint ??= { page: step, text: b.text.slice(0, 300), buttons: b.buttons.map((x) => x.text) }; return; }
      banner = b;
      v.banner = { t: Date.now(), page: step, late: true, text: b.text, id: b.id, inFrame: b.inFrame, buttons: b.buttons.map(({ text, kind }) => ({ text, kind })), rule: engine.popups.findLast((p) => p.page === step)?.cmp ?? null };
      v.wall = isWall(b, host, v.banner.rule);
      if (!v.wall && mode !== 'nothing') await respond(b);
    };
    if (banner && mode !== 'nothing') await respond(banner);
    else if (!banner) { await wait(timing.settle); await lateLook(); if (v.wall) return v; }

    // ---- more pages ----
    if (!pages) {
      const links = await soon(page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => /^https?:/.test(h))), 3000, []);
      pages = choosePages(links, page.url());
    }
    v.nextPages = pages;
    const from = page.url();
    const plan = [...pages, null]; // null = reload; the longest look is on the last new page
    for (const [i, to] of plan.entries()) {
      if (to || i === 0) { // leave first, so farewell messages of the old page are filed under the old page
        await page.goto('about:blank').catch(() => {}); await sleep(250); await look();
      }
      step++;
      if (to) await go(to, from);
      else if (i === 0) await go(from);
      else {
        const r = await page.reload({ waitUntil: 'domcontentloaded', timeout: timing.load }).catch((e) => { v.errors.push(e.message.split('\n')[0]); return null; });
        v.pages.push({ step, url: page.url(), t: Date.now(), status: r?.status() ?? 0, reload: true });
      }
      if (step === v.answeredPage + 1 && v.answeredAt) {
        await sleep(1200);
        const b = await findBanner(page);
        v.bannerReturned = Boolean(b && b.buttons.some((x) => x.kind === 'accept'));
      }
      if (mode !== 'nothing' && (v.answeredAt || !v.banner)) await moves();
      const last = i === Math.max(0, pages.length - 1);
      await wait(last ? (mode === 'nothing' ? timing.page : timing.long) : i === plan.length - 1 ? timing.settle : timing.page);
      if (!banner && i < plan.length - 1) { await lateLook(); if (v.wall) return v; }
    }
    v.state.end = await soon(page.evaluate(stateJs), 4000);
    await shot('end');
    v.cookies = (await ctx.cookies()).map((c) => ({ name: c.name, domain: c.domain, value: c.value.slice(0, 200), expires: c.expires }));
  } catch (e) {
    v.errors.push(e.message.split('\n')[0]);
    v.crashed = true;
  } finally {
    clearInterval(timer);
    v.finishedAt = Date.now();
    await soon(ctx.close(), 8000);
  }
  return v;
}

/** Up to two pages of the same site a visitor might open next; the same choice every time for the same links. */
export function choosePages(links, from) {
  const here = new URL(from);
  const home = site(here.hostname);
  const seen = new Set([here.pathname.replace(/\/$/, '')]);
  const list = [];
  for (const l of links) {
    let u; try { u = new URL(l); } catch { continue; }
    const p = u.pathname.replace(/\/$/, '');
    if (site(u.hostname) !== home || u.hostname !== here.hostname || seen.has(p)) continue;
    if (/\.(pdf|zip|jpe?g|png|docx?|xlsx?|xml|rss|mp4|exe)$|log(in|out)|sign.?(in|out|up)|odhlas|prihlas|cart|checkout|kosik|account|ucet|wp-admin|feed|cdn-cgi|download|privacy|cookie|gdpr|terms|legal|impressum|datenschutz|unsubscribe|\/go\/|redirect/i.test(p)) continue;
    seen.add(p);
    list.push({ url: u.origin + u.pathname + (u.search.length < 40 ? u.search : ''), score: (/produ|detail|shop|item|collection|categor|kategor|katalog|blog|article|clanek|news|about|o-nas|kontakt|contact/i.test(p) ? 2 : 0) + (p.split('/').length <= 3 ? 1 : 0) });
  }
  return list.map((x, i) => ({ ...x, i })).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, 2).map((x) => x.url);
}

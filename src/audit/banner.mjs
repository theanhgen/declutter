// Finds the consent banner and answers it the way a person would, then checks that the answer took effect.
import { isWallRule, wallHosts } from './rules.mjs';
import { hostIn } from '../classify/lists.mjs';
import { fold } from '../engine/words.mjs';

const walls = new Set(wallHosts);
const soon = (p, ms, other = null) => Promise.race([p.catch(() => other), new Promise((r) => { setTimeout(() => r(other), ms); })]);
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** The best visible banner over all frames: { frame, text, buttons: [{ i, text, kind }], ... } or null. */
export async function findBanner(page, opts = {}) {
  const found = await Promise.all(page.frames().map(async (frame) => {
    const r = await soon(frame.evaluate((o) => window.__rpFind?.find(o) ?? null, opts), 2500);
    if (!r?.banner) return null;
    if (frame.parentFrame()) {
      const el = await soon(frame.frameElement(), 800);
      if (!el || !(await soon(el.isVisible(), 800, false))) return null;
    }
    return { frame, inFrame: Boolean(frame.parentFrame()), ...r.banner };
  }));
  return found.filter(Boolean).sort((a, b) => b.score - a.score)[0] ?? null;
}

const FREE_OF_ADS = /without (ads|advertising|tracking)|ad.?free|bez reklam|ohne (werbung|tracking)|werbefrei|sans pub|sin publicidad|senza pubblicita|zonder advert|contentpass|pay or|abonn|predplat|subscri|suscri|abbona/;
/** Agree or pay: a button to subscribe, no button to refuse. */
export function isWall(banner, host, cmp) {
  if (cmp && isWallRule(cmp)) return true;
  if (!banner) return false;
  const has = (k) => banner.buttons.some((b) => b.kind === k);
  const text = fold(banner.text);
  if (has('pay') && !has('reject') && has('accept') && (banner.price || FREE_OF_ADS.test(text))) return true;
  // "Reject and subscribe" is a payment, not a refusal; finder.js already files it under pay.
  return Boolean(hostIn(host, walls)) && !has('reject') && has('accept');
}

async function press(banner, button) {
  const handle = await banner.frame.evaluateHandle((i) => window.__rpFind.buttons[i], button.i);
  const el = handle.asElement();
  if (!el) return null;
  // A real mouse press at the button; if something covers it, press it by script and say so.
  try { await el.click({ timeout: 2500 }); return 'mouse'; } catch { /* covered or moving */ }
  try { await el.evaluate((e) => e.click()); return 'script'; } catch { return null; }
}

const gone = async (page, ms = 6000) => {
  const end = Date.now() + ms;
  let clear = 0;
  while (Date.now() < end) {
    const b = await findBanner(page);
    // Second screens ("your choice was saved", a small settings tab) have no accept or reject button left.
    if (!b || !b.buttons.some((x) => x.kind === 'accept' || x.kind === 'reject')) { if (++clear >= 2) return true; } else clear = 0;
    await sleep(300);
  }
  return false;
};
const usable = (b) => !b.link;
const pick = (banner, kind) => banner.buttons.filter((b) => b.kind === kind && usable(b)).sort((a, b) => b.area - a.area)[0];

/**
 * mode: 'refuse' | 'accept'. engine: { popups: [{ cmp, frame }], run(frame, 'optOut'|'optIn') -> { ok, clicks, cmp } }
 * onBefore: called right before the deciding press.
 * -> { done, how, pressed, gone, layer, cmp, why }
 */
export async function answer(page, mode, banner, engine, onBefore) {
  const want = mode === 'refuse' ? 'reject' : 'accept';
  const out = { done: false, how: null, pressed: [], gone: false, layer: 0, why: null };
  const pressed = async (b, button) => {
    await onBefore();
    const way = await press(b, button);
    if (way) out.pressed.push({ text: button.text, kind: button.kind, way, at: Date.now() });
    return way;
  };

  // 1. A plainly labelled button on the first screen.
  const direct = pick(banner, want);
  if (direct && await pressed(banner, direct)) {
    out.layer = 1; out.how = 'button';
    out.gone = await gone(page);
    if (!out.gone) {
      // Some banners ask again ("are you sure?") or need a second press after they finish loading.
      const again = await findBanner(page); const b = again && pick(again, want);
      if (b && await pressed(again, b)) out.gone = await gone(page);
    }
    out.done = out.gone;
    if (out.done) return out;
    out.why = 'the banner stayed after the button was pressed';
  }

  // 2. A rule written for this consent tool.
  const popup = engine.popups.findLast((p) => !isWallRule(p.cmp));
  if (popup) {
    await onBefore();
    const r = await engine.run(popup.frame, mode === 'refuse' ? 'optOut' : 'optIn');
    out.cmp = popup.cmp;
    if (r?.ok) {
      out.gone = await gone(page);
      if (out.gone) return { ...out, done: true, how: 'rule', layer: out.layer || 2, clicks: r.clicks, why: null };
    }
  }

  // 3. The second screen: settings, then "reject all", or every switch off and save.
  if (mode === 'refuse') {
    const first = await findBanner(page) ?? banner;
    const settings = pick(first, 'settings');
    if (settings && await pressed(first, settings)) {
      await sleep(1500);
      for (let round = 0; round < 3; round++) {
        const second = await findBanner(page, { offscreen: true });
        if (!second) { await sleep(700); continue; }
        const reject = pick(second, 'reject');
        if (reject && await pressed(second, reject)) {
          out.gone = await gone(page, 4000);
          if (out.gone) return { ...out, done: true, how: 'settings', layer: 2, why: null };
          // The button may only have switched everything off; "save" follows below.
        }
        const now = await findBanner(page, { offscreen: true }) ?? second;
        const n = await soon(now.frame.evaluate(() => window.__rpFind.countSwitches()), 1500, 0);
        for (let i = 0; i < Math.min(n, 40); i++) {
          const h = (await now.frame.evaluateHandle((k) => window.__rpFind.switches[k] ?? null, i).catch(() => null))?.asElement();
          await h?.evaluate((e) => { if (e.checked || e.getAttribute('aria-checked') === 'true') (e.labels?.[0] ?? e).click(); if (e.checked) e.click(); }).catch(() => {});
        }
        const left = await soon(now.frame.evaluate(() => window.__rpFind.countSwitches()), 1500, 99);
        const save = pick(now, 'save');
        if (save && left === 0 && await pressed(now, save)) {
          out.gone = await gone(page, 4000);
          if (out.gone) return { ...out, done: true, how: 'switches', layer: 2, switchedOff: n, why: null };
        }
        await sleep(700);
      }
      out.why = 'the settings screen could not be completed';
    }
  }
  out.why ??= mode === 'refuse' ? 'the banner has no way to refuse that we could find' : 'no accept button could be pressed';
  if (mode === 'refuse' && !direct && !popup && !pick(banner, 'settings')) out.noRefuseOption = true;
  return out;
}

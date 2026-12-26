// Finds the consent banner and answers it the way a person would, then checks that the answer took effect.
import { isWallRule, wallHosts } from './rules.mjs';
import { hostIn } from '../classify/lists.mjs';
import { fold } from '../engine/words.mjs';

const walls = new Set(wallHosts);
const soon = (p, ms, other = null) => Promise.race([p.catch(() => other), new Promise((r) => { setTimeout(() => r(other), ms); })]);
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

// Runs in the page: our own finder and declutter's reader look at the same frame.
const lookBoth = ({ offscreen = false } = {}) => {
  const f = window.__rpFind?.find({ offscreen })?.banner ?? null;
  const r = window.__rpRead?.look() ?? null;
  return { f, r, check: f && window.__rpRead ? window.__rpRead.check(f.buttons.map((b) => b.text)) : null };
};
const REAL = new Set(['accept', 'reject', 'settings', 'save', 'pay']);
/** Two opinions on one frame make one banner. Where they differ on a refusal, the button is not pressed. */
export function merge({ f, r, check }) {
  if (f && check) {
    f.buttons = f.buttons.map((b, i) => ({ ...b, from: 'finder', kind: b.kind === 'reject' && (check.other || !['reject', 'no', 'nec'].includes(check.kinds[i])) ? 'maybe' : b.kind }));
    f.wall = check.wall;
  }
  // An example in an article is no question to the visitor.
  if (check?.other === 'page content') f = null;
  if (!r?.banner) return f ? unpaid(f) : null;
  const more = (f?.buttons ?? []).filter((b) => !r.banner.buttons.some((x) => x.text === b.text));
  // The reader found the banner but no safe refusal: a refusal only the finder is sure of may be pressed.
  const said = (b) => (f?.buttons ?? []).find((x) => x.text === b.text && x.kind === 'reject');
  const buttons = r.banner.buttons.map((b) => (!r.act && b.kind === 'maybe' && said(b) ? { ...b, kind: 'reject' } : b));
  // A refusal in a box the reader does not call a banner stays unpressed when the reader has its own answer.
  return unpaid({ ...r.banner, overlay: r.banner.overlay || f?.overlay, price: Boolean(f?.price), wall: r.wall ?? f?.wall ?? null, buttons: [...buttons, ...more.map((b) => (r.act && b.kind === 'reject' ? { ...b, kind: 'maybe' } : b))] });
}
const SUBSCRIBE = /subscri|souscri|suscri|abonn|abonel|\babos?\b|\bpass\b|\bpay\b|\bpur\b|bezahl|zahlen|\bpayer\b|\bpagar?\b|abbona|assina|predplat|zaplat|prenumer|prenumerat|subskry|elofizet|tilaa|tilaus|tegn abo/;
/** "Reject and subscribe" is a purchase, whatever else the words say. */
const unpaid = (b) => ({ ...b, buttons: b.buttons.map((x) => (['reject', 'save', 'settings', 'maybe'].includes(x.kind) && SUBSCRIBE.test(fold(x.text)) ? { ...x, kind: 'pay' } : x)) });
/** Does the box ask something we can read, or only look as if it might? */
export const isQuestion = (b) => Boolean(b?.buttons.some((x) => REAL.has(x.kind)));

/** The best visible banner over all frames: { frame, text, buttons: [{ i, from, text, kind }], ... } or null. */
export async function findBanner(page, opts = {}) {
  const found = await Promise.all(page.frames().map(async (frame) => {
    const seen = await soon(frame.evaluate(lookBoth, opts), 2500);
    const banner = seen && merge(seen);
    if (!banner) return null;
    if (frame.parentFrame()) {
      const el = await soon(frame.frameElement(), 800);
      if (!el || !(await soon(el.isVisible(), 800, false))) return null;
    }
    return { frame, inFrame: Boolean(frame.parentFrame()), ...banner };
  }));
  const rank = (b) => (b.act ? 100 : 0) + (isQuestion(b) ? 50 : 0) + b.score;
  return found.filter(Boolean).sort((a, b) => rank(b) - rank(a))[0] ?? null;
}

const FREE_OF_ADS = /without (ads|advertising|tracking)|ad.?free|bez reklam|ohne (werbung|tracking)|werbefrei|sans pub|sin publicidad|senza pubblicita|zonder advert|contentpass|pay or|abonn|predplat|subscri|suscri|abbona/;
/** Agree or pay: a button to subscribe, no button to refuse. */
export function isWall(banner, host, cmp) {
  if (cmp && isWallRule(cmp)) return true;
  if (!banner) return false;
  const has = (k) => banner.buttons.some((b) => b.kind === k);
  const text = fold(banner.text);
  // Subscribing named in the box, with a price or a button for it, or with no plain refusal beside it.
  if (has('accept') && SUBSCRIBE.test(text) && (banner.price || has('pay') || (!has('reject') && !has('settings') && FREE_OF_ADS.test(text)))) return true;
  if (banner.wall && !has('reject') && (has('accept') || has('pay')) && (banner.wall === 'wall' || !has('settings'))) return true;
  if (has('pay') && !has('reject') && has('accept') && (banner.price || FREE_OF_ADS.test(text))) return true;
  // "Reject and subscribe" is a payment, not a refusal; finder.js already files it under pay.
  return Boolean(hostIn(host, walls)) && !has('reject') && has('accept');
}

async function press(banner, button) {
  const handle = await banner.frame.evaluateHandle(({ i, from }) => (from === 'reader' ? window.__rpRead.els[i] : window.__rpFind.buttons[i]), { i: button.i, from: button.from });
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
const pick = (banner, kind) => banner.buttons.filter((b) => b.kind === kind && (b.chosen || usable(b))).sort((a, b) => (b.chosen ? 1 : 0) - (a.chosen ? 1 : 0) || b.area - a.area)[0];

/** The settings layer, in whichever frame it opened: { frame, act, button, ... } or null. */
async function secondLayer(page) {
  const all = await Promise.all(page.frames().map(async (frame) => {
    const r = await soon(frame.evaluate(() => window.__rpRead?.look({ layer: 2 }) ?? null), 3000);
    const button = r?.act && ['reject', 'save'].includes(r.act) && unpaid(r.banner).buttons.find((b) => b.chosen && b.kind !== 'pay');
    return button ? { frame, act: r.act, button, score: (r.act === 'reject' ? 100 : 0) + r.banner.score } : null;
  }));
  return all.filter(Boolean).sort((a, b) => b.score - a.score)[0] ?? null;
}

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

  // 1b. Switches or a choice of "all / only necessary" on the first screen, with one button to confirm.
  if (mode === 'refuse' && !direct && banner.act === 'save') {
    const r = await switchOffAndSave(page, banner, pick(banner, 'save'), pressed, out);
    if (r) return { ...out, ...r, layer: 1 };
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

  // 3. The second screen: settings, then "reject all", or every optional switch off and save.
  if (mode === 'refuse' && !out.unsure) {
    const first = await findBanner(page) ?? banner;
    const settings = pick(first, 'settings');
    if (settings && await pressed(first, settings)) {
      const end = Date.now() + 9000; let last = null;
      await sleep(500);
      while (Date.now() < end) {
        let second = await secondLayer(page);
        if (!second) { await sleep(500); continue; }
        // A panel sliding in: the same answer twice.
        await sleep(400);
        const again = await secondLayer(page);
        if (again?.act !== second.act || again.button.text !== second.button.text) continue;
        second = again;
        if (last === `${second.act}|${second.button.text}`) break; // pressed once already, without effect
        last = `${second.act}|${second.button.text}`;
        if (second.act === 'save') {
          const r = await switchOffAndSave(page, second, second.button, pressed, out);
          if (r) return { ...out, ...r, layer: 2 };
          break;
        }
        if (!(await pressed(second, second.button))) continue;
        out.gone = await gone(page, 2500);
        if (!out.gone) {
          // The button may only have switched everything off; then it still has to be saved.
          const i = await soon(second.frame.evaluate(() => window.__rpRead.saveAfter()), 1500, -1);
          if (i >= 0 && await pressed(second, { i, from: 'reader', text: 'save', kind: 'save' })) out.gone = await gone(page, 4000);
        }
        if (out.gone) return { ...out, done: true, how: 'settings', layer: 2, why: null };
      }
      out.why ??= 'the settings screen could not be completed';
    }
  }
  out.why ??= mode === 'refuse' ? 'the banner has no way to refuse that we could find' : 'no accept button could be pressed';
  if (mode === 'refuse' && !direct && !popup && !pick(banner, 'settings')) out.noRefuseOption = true;
  return out;
}

// Only when every optional switch can be read and then reads "off" is saving a refusal.
async function switchOffAndSave(page, where, save, pressed, out) {
  const off = await soon(where.frame.evaluate(() => window.__rpRead.off()), 4000);
  if (!off?.ok) { out.unsure = true; out.why = 'not every switch could be read or turned off'; return null; }
  await sleep(200);
  if (!save || !(await pressed(where, save))) return null;
  out.gone = await gone(page, 4500);
  if (!out.gone) { out.why = 'the banner stayed after the choice was saved'; return null; }
  return { done: true, how: 'switches', gone: true, switchedOff: off.turned, why: null };
}

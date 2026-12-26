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
  let status = 0, error = '';
  try { status = (await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }))?.status() ?? 0; } catch (e) { error = e.message.split('\n')[0]; }
  return { status, error };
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

// Waits until a frame shows a banner with a way to refuse. -> { frame, value, ms } or null after `ms`.
export async function waitBanner(page, ms, layer = 1) {
  const began = Date.now();
  for (;;) {
    const hit = (await ask(page, 'look', layer)).filter((r) => r.value.act).sort((a, b) => Number(b.value.act === 'reject') - Number(a.value.act === 'reject'))[0];
    if (hit) {
      await pause(250); // still sliding in: read it once more
      const again = (await ask(page, 'look', layer)).find((r) => r.frame === hit.frame && r.value.act);
      if (again) return { ...again, ms: Date.now() - began };
    }
    if (Date.now() - began > ms) return null;
    await pause(300);
  }
}
export async function bannerSeen(page, sig, ms, deep = false) {
  const end = Date.now() + ms;
  let ok = 0;
  for (;;) {
    const r = await ask(page, 'seen', sig, deep);
    if (r.length) ok++;
    if (r.some((x) => x.value)) return true;
    if (Date.now() > end) { if (!ok) throw new Error('the page could not be read'); return false; }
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

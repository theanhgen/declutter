// Pictures of the extension's own pages, with made-up data. node scripts/shots.mjs (after npm run build -- --test)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { start } from '../test/fake/server.mjs';
import { PORT } from '../test/fake/services.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const ext = path.resolve('build/test'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leave-')), server = await start();
const ctx = await chromium.launchPersistentContext(dir, { channel: 'chromium', headless: true, viewport: { width: 900, height: 900 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker'), id = new URL(sw.url()).host, base = `chrome-extension://${id}`;
fs.mkdirSync('shots', { recursive: true });
await sw.evaluate(() => {
  const d = (n) => new Date(Date.now() - n * 864e5).toISOString(), day = (n) => d(n).slice(0, 10);
  const x = (id, items, more) => ({ id, service: { id, name: id, hosts: [`${id}.localhost`], home: `http://${id}.localhost:4711/`, mail: '' }, country: 'DE', created: d(3), start: '', items: { cancel: { state: 'open' }, withdraw: { state: 'open' }, delete: { state: 'open' }, gdpr: { state: 'open' }, ...items }, proofs: [], letters: [], log: [{ at: d(3), what: 'started: end the subscription (steps version 1, not checked)' }], read: {}, ...more });
  return chrome.storage.local.set({ settings: { country: 'DE', lang: '', details: { name: 'Kim Muster', email: 'kim@example.org' } }, exits: {
    kinobox: x('kinobox', { cancel: { state: 'confirmed', said: 'Your subscription has been cancelled. You can watch until 31 January 2027.' }, gdpr: { state: 'requested', sent: day(3) } }),
    krant: x('krant', { gdpr: { state: 'requested', sent: day(40) }, cancel: { state: 'requested', sent: day(9) } }, { start: day(5) }) } });
});
const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const snap = async (url, name, w = 720) => { await p.setViewportSize({ width: w, height: 400 }); await p.goto('about:blank'); await p.goto(`${base}/${url}`); await p.waitForSelector('html[data-ready]'); await p.screenshot({ path: `shots/${name}.png`, fullPage: true }); };
const site = await ctx.newPage(); await site.goto(`http://krant.localhost:${PORT}/account`);
const tab = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.includes('krant')).id);
await snap(`popup/popup.html?tab=${tab}`, 'popup', 352); await snap('list/list.html', 'list'); await snap('list/list.html#krant', 'exit');
await snap('list/list.html#krant/late', 'letter-reminder'); await snap('list/list.html#krant/withdraw', 'letter-withdraw'); await snap('settings/settings.html', 'settings'); await snap('list/list.html?report=krant', 'report');
// The asking window at its real size.
await p.setViewportSize({ width: 440, height: 720 }); await p.goto(`${base}/run/run.html?exit=krant&goal=cancel&tab=${tab}`); await p.waitForSelector('html[data-ask=start]'); await p.screenshot({ path: 'shots/window-start.png' });
await p.getByRole('button', { name: /start on/ }).click(); await p.waitForSelector('html[data-ask=signin]'); await p.screenshot({ path: 'shots/window-signin.png' });
await p.emulateMedia({ colorScheme: 'dark' }); await snap(`popup/popup.html?tab=${tab}`, 'popup-dark', 352);
// The letter's own path: sent only when the person says so, and the month starts then.
await p.goto(`${base}/list/list.html#kinobox/withdraw`); await p.reload(); await p.waitForSelector('#mail');
const href = await p.getAttribute('#mail', 'href'); console.log('mail draft:', href.slice(0, 60));
const before = await sw.evaluate(async () => (await chrome.storage.local.get('exits')).exits.kinobox.items.withdraw.state);
await p.getByRole('button', { name: 'i have sent it today' }).click(); await p.waitForTimeout(300);
const after = await sw.evaluate(async () => (await chrome.storage.local.get('exits')).exits.kinobox.items.withdraw.state);
const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'export as a page' }).click()]);
console.log('letter state', before, '->', after, '; export', dl.suggestedFilename(), '; errors', errs.length, errs.slice(0, 3));
await ctx.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true });

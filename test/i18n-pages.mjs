// Every page of the extension in every language, at the width it is shown: nothing cut off, nothing outside its box, no
// overlapping words, no English left. Local only (no live sites).
//   npm run test:i18n [-- de fi …]     SHOTS=<dir> saves a picture of each page
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { LANGS } from '../extension/i18n.js';
import { launch, reporter, root } from './lib.mjs';

const { results, check } = reporter();
const only = process.argv.slice(2);
const langs = only.length ? only : LANGS;
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const words = (l) => JSON.parse(fs.readFileSync(path.join(root, `extension/i18n/${l}.json`), 'utf8'));
const EN = words('en');

const server = http.createServer((_, res) => { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><title>t</title><p>plain page'); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

// Runs in the page. Text that leaves the window or its own clipped box, and lines of text that cover each other.
const overflow = () => {
  const bad = [];
  const width = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > width) bad.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${width}`);
  const boxes = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.data.trim() || !n.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (/^(SCRIPT|STYLE)$/.test(n.parentElement.tagName)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 2 || r.height < 2) continue;
      if (r.right > width + 1 || r.left < -1) bad.push(`outside the window: "${n.data.trim().slice(0, 50)}"`);
      boxes.push([r, n]);
    }
    for (let e = n.parentElement; e && e !== document.body; e = e.parentElement) {
      if (getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) { bad.push(`cut off: "${n.data.trim().slice(0, 50)}"`); break; }
    }
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, an] = boxes[i], [b, bn] = boxes[j];
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (an !== bn && w > 2 && h > 5) bad.push(`overlap: "${an.data.trim().slice(0, 30)}" / "${bn.data.trim().slice(0, 30)}"`);
    }
  }
  return [...new Set(bad)];
};

for (const l of langs) {
  const T = words(l);
  const { ctx, sw, close } = await launch({ uiLang: l });
  try {
    const extId = new URL(sw.url()).host;
    const page = await ctx.newPage();
    await page.goto(url);
    await page.waitForTimeout(500);
    const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
    const problems = [];
    const view = await ctx.newPage();
    const look = async (name) => {
      problems.push(...(await view.evaluate(overflow)).map((b) => `${name}: ${b}`));
      if (shots) await view.screenshot({ path: path.join(shots, `${l}-${name}.png`), fullPage: true });
    };
    // The popup: its own width is 352px, in the states with the longest lines.
    await view.setViewportSize({ width: 352, height: 640 });
    const states = {
      plain: {},
      wall: { consent: 'wall', cmp: 'x', host: '127.0.0.1' },
      failed: { consent: 'failed', cmp: 'x', host: '127.0.0.1' },
      noAccept: { consent: 'failed', acceptFailed: 'steps', cmp: 'x', host: '127.0.0.1' },
      general: { consent: 'done', cmp: 'general', general: true, pressed: 'Alle nicht notwendigen Cookies ablehnen', host: '127.0.0.1', doneAt: Date.now(), clicks: 1 },
      refused: { consent: 'done', cmp: 'Cybotcookiebot', host: '127.0.0.1', doneAt: Date.now(), clicks: 2, shortsHidden: 12, shortsRedirects: 3, shortsLeak: 5, leakPath: '/results' },
      fallback: { consent: 'choice', adapter: 'fallback', host: '127.0.0.1' },
    };
    for (const [name, state] of Object.entries(states)) {
      await sw.evaluate(([id, s]) => chrome.storage.session.set({ [`tab-${id}`]: s }), [tabId, state]);
      await view.goto(`chrome-extension://${extId}/popup/popup.html?tab=${tabId}`);
      await view.waitForTimeout(400);
      if (name === 'plain') {
        const text = await view.locator('body').innerText();
        check(`${l} popup: speaks the language`, text.includes(T['popup.noBanner']) && (l === 'en' || !text.includes(EN['popup.noBanner'])), text.includes(T['popup.noBanner']) ? '' : text.slice(0, 200));
      }
      await look(`popup-${name}`);
    }
    // Settings: a phone-width window and a desktop one, every section.
    await sw.evaluate(async () => chrome.storage.local.set({ settings: { ...(await chrome.storage.local.get('settings')).settings, acceptSites: ['example.com'], refuseSites: ['shop.example.org'], exceptions: ['a-rather-long-name.example.net'] } }));
    for (const width of [390, 1000]) {
      await view.setViewportSize({ width, height: 900 });
      await view.goto(`chrome-extension://${extId}/options/options.html`);
      await view.waitForTimeout(300);
      const tabs = await view.locator('nav a[href^="#"]').count();
      for (let i = 0; i < Math.max(tabs, 1); i++) {
        if (tabs) await view.locator('nav a[href^="#"]').nth(i).click();
        await look(`settings-${width}-${i}`);
      }
      await view.goto(`chrome-extension://${extId}/welcome/welcome.html`);
      await view.waitForTimeout(300);
      if (l !== 'en') check(`${l} welcome at ${width}: speaks the language`, (await view.locator('h1').innerText()).includes(T['welcome.title']));
      await look(`welcome-${width}`);
    }
    check(`${l}: nothing cut off or overlapping`, !problems.length, problems.slice(0, 12).join(' · '));
  } finally { await close(); }
}
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);

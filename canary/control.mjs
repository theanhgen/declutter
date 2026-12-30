// The control: a local page with a OneTrust-shaped banner that declutter must refuse. No network and no site to
// change, so when it is slow, this Mac is, and a failing site says nothing about its rule.
import http from 'node:http';
import { tabState } from '../test/lib.mjs';

const PAGE = `<!doctype html><title>control</title><p>declutter canary control</p>
<div id="onetrust-consent-sdk"><div id="onetrust-banner-sdk" style="position:fixed;bottom:0;left:0;right:0;height:120px;background:#eee">
<p>We use cookies.</p><button id="onetrust-reject-all-handler">Reject all</button><button id="onetrust-accept-btn-handler">Accept all</button></div></div>
<script>for (const b of document.querySelectorAll('button')) b.onclick = () => document.getElementById('onetrust-banner-sdk').remove();</script>`;

// Measured 2026-12-24: 0.7 s normally, 1 to 2 s with the process throttled to background priority (sites still passed),
// 23 s to no answer when the Mac stalled.
export const SLOW_MS = 5000;

// Milliseconds from opening the page to the banner being recorded as refused; Infinity when it is not within timeout.
export async function controlTime(ctx, sw, timeout = 30000) {
  const server = http.createServer((_, res) => { res.setHeader('content-type', 'text/html'); res.end(PAGE); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const start = Date.now();
  let page;
  const answered = async () => {
    page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'domcontentloaded', timeout });
    while (Date.now() - start < timeout) {
      if ((await tabState(sw, page.url()))?.consent === 'done') return Date.now() - start;
      await page.waitForTimeout(100);
    }
    return Infinity;
  };
  // The race is for a browser that stops answering: evaluate() has no timeout of its own.
  let timer;
  const late = new Promise((r) => { timer = setTimeout(r, timeout, Infinity); });
  const ms = await Promise.race([answered().catch(() => Infinity), late]);
  clearTimeout(timer);
  await Promise.race([page?.close().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
  server.closeAllConnections();
  server.close();
  return ms;
}

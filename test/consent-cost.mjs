// What a page costs: the size of the messages the background sends to it, and the time from navigation to the page's
// load event and to the press on the banner. On refuse, on accept, and on a page without a banner. Local pages.
//   npm run build && node test/consent-cost.mjs [rounds]
//   DECLUTTER_EXT=<old build>/build/chrome node test/consent-cost.mjs    -> an older version
import http from 'node:http';
import { launch, setSettings } from './lib.mjs';

const rounds = Number(process.argv[2] ?? 30);
const page = (banner) => `<!doctype html><link rel=icon href="data:,"><title>t</title><body><p>page</p>${banner ? `<div id="cc-main"><div class="cm-wrapper"><div class="cm" style="position:fixed;bottom:0">
<p>We use cookies.</p><button class="cm__btn" data-role="necessary">Reject all</button><button class="cm__btn" data-role="all">Accept all</button></div></div></div>
<script>document.documentElement.classList.add('show--consent');for (const b of document.querySelectorAll('.cm__btn')) b.onclick = () => { window.pressedAt = performance.now(); document.getElementById('cc-main').remove(); };</script>` : ''}`;
const server = http.createServer((req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(page(req.url !== '/none')); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { ctx, sw, close } = await launch();
await setSettings(sw, { acceptSites: ['accept.localhost'], chip: false });
await sw.evaluate(() => {
  self.sizes = {};
  const real = chrome.tabs.sendMessage.bind(chrome.tabs);
  chrome.tabs.sendMessage = (id, msg, opts) => { (self.sizes[msg.type] ??= []).push(JSON.stringify(msg).length); return real(id, msg, opts); };
});
await new Promise((r) => setTimeout(r, 1000));
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const [name, host, path] of [['refuse', 'refuse.localhost', ''], ['accept', 'accept.localhost', ''], ['no banner, refuse', 'refuse.localhost', 'none'], ['no banner, accept', 'accept.localhost', 'none']]) {
  await sw.evaluate(() => { self.sizes = {}; });
  const load = [], press = [];
  for (let i = 0; i < rounds; i++) {
    const tab = await ctx.newPage(); // a fresh one: a tab that is asked again and again is left alone (ACCEPT_LIMIT)
    await tab.goto(`http://${host}:${server.address().port}/${path}`);
    if (!path) await tab.waitForFunction(() => window.pressedAt, null, { timeout: 3000 }).catch(() => {});
    const t = await tab.evaluate(() => ({ load: performance.getEntriesByType('navigation')[0].loadEventEnd, press: window.pressedAt }));
    load.push(t.load); if (t.press) press.push(t.press);
    await tab.waitForTimeout(1000);
    await tab.close();
  }
  const sizes = await sw.evaluate(() => self.sizes);
  const perPage = Object.entries(sizes).map(([type, list]) => `${type} ${list.reduce((a, b) => a + b, 0) / rounds | 0} B`).join(', ');
  console.log(`${name}: messages per page: ${perPage}; load ${median(load).toFixed(0)} ms; ${path ? '' : `pressed ${press.length}/${rounds}${press.length ? `, at ${median(press).toFixed(0)} ms` : ''}`} (medians of ${rounds})`);
}
await close();
server.close();

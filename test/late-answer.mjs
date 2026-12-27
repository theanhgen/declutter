// The background's answer for one page must never be used by the next page in the tab. The answer for the first page is
// held back here until the next one is open. Made-up pages only. node build.mjs chrome && node test/late-answer.mjs
//   DECLUTTER_EXT=<dir>  another build, e.g. an older version
import { launch, reporter, setSettings } from './lib.mjs';

const { results, check } = reporter();
const { ctx, sw, close } = await launch({});
const banner = `<!doctype html><link rel=icon href="data:,"><title>shop</title><script>window.pressed = [];</script><body><p>page</p>
<div id="abe-gdpr-banner"><div id="gdpr-banner-component" style="position:fixed;left:0;bottom:0;width:600px;height:90px;background:#eee">
<p>This site uses cookies to measure visits and show you advertising.</p>
<button id="gdpr-banner-component-decline-btn">Reject all</button><button id="gdpr-banner-component-consent-btn">Accept all</button></div></div>
<script>for (const b of document.querySelectorAll('button')) b.onclick = () => { record(b.textContent); document.getElementById('abe-gdpr-banner').remove(); };</script>`;
const log = [];
await ctx.exposeBinding('record', (_, x) => { log.push(x); });
await ctx.route('**/*', (route) => (/^https?:/.test(route.request().url())
  ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: new URL(route.request().url()).hostname === 'plain.test' ? '<!doctype html><link rel=icon href="data:,"><title>plain</title><p>no banner' : banner })
  : route.continue()));
await sw.evaluate(() => {
  const send = chrome.tabs.sendMessage.bind(chrome.tabs);
  globalThis.late = { on: false, held: 0 };
  chrome.tabs.sendMessage = async (id, msg, ...rest) => {
    if (msg?.type === 'initResp' && globalThis.late.on) {
      globalThis.late.on = false; globalThis.late.held += 1;
      await new Promise((r) => setTimeout(r, 1500));
    }
    return send(id, msg, ...rest);
  };
});
const answers = { accept: 'Accept all', refuse: 'Reject all', ignore: undefined };
const host = { accept: 'www.abebooks.com', refuse: 'www.abebooks.com', ignore: 'www.abebooks.com' };
for (const [mode, settings] of [['accept', { acceptSites: ['abebooks.com'], exceptions: [] }], ['ignore', { acceptSites: [], exceptions: ['abebooks.com'] }], ['refuse', { acceptSites: ['plain.test'], exceptions: [] }]]) {
  await setSettings(sw, { chip: false, ...settings });
  await new Promise((r) => setTimeout(r, 500));
  const page = await ctx.newPage();
  log.length = 0;
  const held = await sw.evaluate(() => { globalThis.late.on = true; return globalThis.late.held; });
  await page.goto('https://plain.test/');
  for (let i = 0; i < 50 && await sw.evaluate(() => globalThis.late.held) === held; i++) await page.waitForTimeout(20);
  await page.waitForTimeout(1250); // the held answer arrives just as the next page opens
  await page.goto(`https://${host[mode]}/`, { waitUntil: 'commit' });
  await page.waitForTimeout(4000);
  check(`the last page's answer comes late, this site is set to ${mode}: ${answers[mode] ? `only “${answers[mode]}” is pressed` : 'nothing is pressed'}`,
    answers[mode] ? log.length > 0 && log.every((x) => x === answers[mode]) : !log.length, log.join(', ') || 'no press');
  await page.close();
}
await close();
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
process.exit(results.every((r) => r.ok) ? 0 : 1);

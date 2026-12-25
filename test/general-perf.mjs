// What the general refuser costs: sizes, and the page's main-thread time with it on and off, on a small page and one of
// 3,000 blocks, without a banner, with a line about cookies, and on a page that never stops changing.
//   node build.mjs chrome && node test/general-perf.mjs [--runs 5] [--slow 4] [--pages 'small|3000 blocks']   (--slow: how many times slower the CPU is)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { launch, root, setSettings } from './lib.mjs';

const opt = (n, or) => (process.argv.includes(`--${n}`) ? Number(process.argv[process.argv.indexOf(`--${n}`) + 1]) : or);
const runs = opt('runs', 5), slow = opt('slow', 1);
const wanted = process.argv.includes('--pages') ? process.argv[process.argv.indexOf('--pages') + 1].split('|') : null;
for (const f of ['content.js', 'general.js']) {
  const b = fs.readFileSync(path.join(root, 'build/chrome/consent', f));
  console.log(`${f}: ${(b.length / 1024).toFixed(1)} KB, ${(zlib.gzipSync(b).length / 1024).toFixed(1)} KB gzipped`);
}
const block = (i) => `<div class="card c${i % 7}"><h3>Heading ${i}</h3><p>Some text of block ${i} with a <a href="/x${i}">link</a> and more words.</p><button>Buy ${i}</button></div>`;
const page = (n, more = '') => `<!doctype html><title>p</title><header>Shop</header><div id="app">${Array.from({ length: n }, (_, i) => block(i)).join('')}</div>${more}`;
const BAR = '<div style="position:fixed;bottom:0;left:0;right:0;background:#eee;padding:20px">We use cookies to improve your experience. <button>OK</button></div>';
const BUSY = '<script>let n=0;setInterval(()=>{const a=document.getElementById("app");a.children[n%a.children.length].className="card c"+n;n++;},50)</script>';
const PAGES = { small: page(20), 'small, notice': page(20, BAR), '3000 blocks': page(3000), '3000 blocks, notice': page(3000, BAR), '3000 blocks, busy': page(3000, BUSY), '3000 blocks, busy, notice': page(3000, BAR + BUSY) };

const { ctx, sw, close } = await launch();
await ctx.route((u) => /^https?:$/.test(u.protocol), (r) => {
  const body = PAGES[decodeURIComponent(new URL(r.request().url()).pathname.slice(1))];
  return body ? r.fulfill({ contentType: 'text/html; charset=utf-8', body }) : r.fulfill({ status: 404, body: '' });
});
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function measure(name, general) {
  await setSettings(sw, { general, chip: false });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Performance.enable');
  if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  const get = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value * 1000]));
  await p.addInitScript(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ entryTypes: ['longtask'] }); });
  await p.goto(`http://perf.test/${encodeURIComponent(name)}`);
  await p.waitForTimeout(400);
  const a = await get();
  await p.waitForTimeout(13600);
  const b = await get();
  await p.waitForTimeout(12000); // the window is over by now
  const c = await get();
  await p.waitForTimeout(4000);
  const d = await get();
  const long = await p.evaluate(() => Math.max(0, ...window.__long));
  await p.close();
  return { during: b.TaskDuration - a.TaskDuration, after: d.TaskDuration - c.TaskDuration, long };
}
console.log(`main-thread ms, median of ${runs}${slow > 1 ? `, CPU ${slow}x slower` : ''}`);
for (const name of wanted ?? Object.keys(PAGES)) {
  const r = { on: [], off: [] };
  for (let i = 0; i < runs; i++) for (const k of i % 2 ? ['on', 'off'] : ['off', 'on']) r[k].push(await measure(name, k === 'on'));
  const m = (k, f) => median(r[k].map((x) => x[f])).toFixed(0);
  console.log(`${name.padEnd(26)} first 14 s: off ${m('off', 'during')}, on ${m('on', 'during')} | a 4 s stretch after 26 s: off ${m('off', 'after')}, on ${m('on', 'after')} | longest task: off ${m('off', 'long')}, on ${m('on', 'long')}`);
}
await close();

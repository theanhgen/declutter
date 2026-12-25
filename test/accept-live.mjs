// Per-site accept on real sites: is the accept button pressed, is the banner gone, does it stay gone after a reload, and
// does declutter say so? Needs open network access, and an EU connection so that banners show.
//   npm run build && node test/accept-live.mjs sites.txt              -> one host per line (# comments), all set to accept
//   node test/accept-live.mjs www.example.com other.example.org       -> or hosts
//   node test/accept-live.mjs --refuse sites.txt                      -> the same sites left on refuse
//   DECLUTTER_EXT=<old build>/build/chrome node test/accept-live.mjs …  -> an older version on the same sites
// Writes dist/accept-live/<accept|refuse>-<time>/: results.json and a screenshot before the answer, after it, and after the reload.
import fs from 'node:fs';
import path from 'node:path';
import { launch, root, setSettings } from './lib.mjs';
import { acceptRules } from './accept-pages.mjs';
import { STATUS, statusKey } from '../extension/lib.js';

const args = process.argv.slice(2);
const refuse = args.includes('--refuse');
const hosts = [...new Set(args.filter((a) => !a.startsWith('--')).flatMap((a) => (fs.existsSync(a) ? fs.readFileSync(a, 'utf8').split('\n') : [a]))
  .map((l) => l.replace(/#.*/, '').trim().replace(/^https:\/\//, '').replace(/\/$/, '')).filter(Boolean))]; // http:// stays, for a page on this machine
if (!hosts.length) { console.error('usage: node test/accept-live.mjs [--refuse] <sites.txt | host …>'); process.exit(2); }
const out = path.join(root, 'dist/accept-live', `${refuse ? 'refuse' : 'accept'}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
fs.mkdirSync(out, { recursive: true });
const outcomeJs = fs.readFileSync(path.join(root, 'test/outcome.js'), 'utf8');
const upstream = new Set(acceptRules().map((r) => r.name));

// Every press an extension or script makes, before the page's own handlers; kept outside the page, so a reload loses none.
const watchPresses = () => addEventListener('click', (e) => {
  if (e.isTrusted) return;
  const el = e.composedPath()[0];
  window.declutterTestPress?.({ frame: location.hostname, text: (el.innerText || el.value || el.getAttribute?.('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 80), what: `${el.tagName?.toLowerCase()}#${el.id}.${el.getAttribute?.('class') ?? ''}`.slice(0, 160) });
}, true);

const results = [];
for (const [i, host] of hosts.entries()) {
  // A fresh browser per site: nothing carries over from another one.
  const { ctx, sw, close } = await launch();
  const r = { host, presses: [], statuses: [] };
  const shot = (page, name) => page.screenshot({ path: path.join(out, `${String(i + 1).padStart(2, '0')}-${host.replace(/[^\w.-]/g, '_')}-${name}.png`) }).catch(() => {});
  try {
    const name = host.replace(/^http:\/\//, '').split('/')[0].replace(/^www\./, '').split(':')[0];
    if (!refuse) await setSettings(sw, { acceptSites: [name] });
    await new Promise((x) => setTimeout(x, 1000));
    await ctx.exposeBinding('declutterTestPress', (_, p) => { r.presses.push(p); });
    await ctx.addInitScript(watchPresses);
    const page = await ctx.newPage();
    const state = () => sw.evaluate(async () => {
      const tabs = (await chrome.tabs.query({})).filter((t) => /^https?:/.test(t.url ?? ''));
      const id = Math.max(...tabs.map((t) => t.id));
      return (await chrome.storage.session.get(`tab-${id}`))[`tab-${id}`] ?? {};
    });
    const banners = async () => JSON.parse(await page.evaluate(outcomeJs)).banners;
    const settle = async (ms) => { // until declutter is done or time is up, noting every status it showed
      let s = {};
      for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(250)) {
        s = await state();
        const key = statusKey(s) ?? 'none';
        if (r.statuses.at(-1) !== key) r.statuses.push(key);
        if (['acceptedSite', 'done', 'hidden', 'notAccepted', 'failed', 'wall'].includes(key)) { await page.waitForTimeout(2000); break; }
      }
      return state();
    };
    await page.goto(/^http:/.test(host) ? host : `https://${host}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await shot(page, '1-loaded');
    const s = await settle(45000);
    r.rule = s.cmp; r.status = statusKey(s); r.label = STATUS[r.status]?.label ?? 'nothing'; r.clicks = s.clicks;
    r.throughPage = !!s.accept?.acted && !r.presses.length; // accepted by a function of the page: no press to see
    r.countsForTheCheck = upstream.has(s.cmp); // one of the rules with accept steps, not declutter's own or a built-in
    r.bannersAfter = await banners();
    await shot(page, '2-answered');
    const before = r.presses.length;
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(12000);
    r.bannersAfterReload = await banners();
    r.pressedAgain = r.presses.length - before;
    r.statusAfterReload = statusKey(await state());
    await shot(page, '3-reloaded');
    const gone = !r.bannersAfter.length;
    r.truthful = (r.status === (refuse ? 'done' : 'acceptedSite')) === gone;
    r.ok = r.status === (refuse ? 'done' : 'acceptedSite') && (before > 0 || r.throughPage) && gone && !r.bannersAfterReload.length && !r.pressedAgain;
  } catch (e) { r.ok = false; r.error = e.message.split('\n')[0]; }
  await close();
  results.push(r);
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${host}  rule ${r.rule ?? '-'}${r.countsForTheCheck ? '' : ' (not one of the rules under test)'}, says "${r.label ?? '-'}", pressed ${r.presses.map((p) => `"${p.text || p.what}"`).join(', ') || (r.throughPage ? 'nothing (answered through the page\'s own function)' : 'nothing seen')}`
    + `${r.bannersAfter?.length ? ', BANNER STILL THERE' : ''}${r.bannersAfterReload?.length ? ', BANNER BACK AFTER RELOAD' : ''}${r.pressedAgain ? ', pressed again after the reload' : ''}${r.truthful === false ? ', STATUS NOT TRUE' : ''}${r.error ? `, ${r.error}` : ''}`);
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
}
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed; look at the screenshots and the pressed buttons' names in ${out}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);

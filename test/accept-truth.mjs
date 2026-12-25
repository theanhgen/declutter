// Per-site accept, and what declutter says about it, on pages that answer in awkward ways: slow, not at all, by
// reloading, again and again. No live sites.
//   npm run test:truth
import http from 'node:http';
import { launch, reporter, setSettings, tabState } from './lib.mjs';
import { STATUS, statusKey } from '../extension/lib.js';

// orestbida's cookieconsent v3 (rule cookieconsent3) as the site's side; `mode` is how it takes the answer.
const banner = (mode) => `<!doctype html><link rel=icon href="data:,"><title>${mode}</title><body><main><p>page</p></main><script>
const mode = ${JSON.stringify(mode)}, answered = () => /choice=/.test(document.cookie);
window.presses = JSON.parse(sessionStorage.presses ?? '[]');
const box = () => document.getElementById('cc-main');
const close = () => box()?.remove();
function answer(e) {
  const role = e.target.dataset.role === 'all' ? 'accept' : 'reject';
  presses.push(role + (e.isTrusted ? ' by hand' : '')); sessionStorage.presses = JSON.stringify(presses);
  if (e.isTrusted) return close();
  if (mode === 'dead') return;
  if (mode === 'forgets') return location.reload();
  document.cookie = 'choice=' + role + '; path=/';
  if (mode === 'reload') return location.reload();
  if (mode === 'late-reload') return setTimeout(() => location.reload(), 3000);
  if (mode === 'slow') return setTimeout(close, 6000);
  if (mode === 'very-slow') return setTimeout(close, 18000);
  if (mode === 'button-only') return e.target.remove();
  if (mode === 'slides') return void (document.querySelector('.cm').style.transform = 'translateY(150vh)');
  if (mode === 'fades') return void (document.querySelector('.cm').style.opacity = 0);
  close();
}
if (!answered()) {
  document.documentElement.classList.add('show--consent');
  document.body.insertAdjacentHTML('beforeend', '<div id="cc-main"><div class="cm-wrapper"><div class="cm" role="dialog" aria-modal="true" style="position:fixed;bottom:0;left:0;width:500px;background:#eee"><p>We use cookies to measure visits and show you advertising that fits.</p><button class="cm__btn" data-role="necessary">Reject all</button><button class="cm__btn" data-role="all">Accept all</button></div></div></div>');
  for (const b of document.querySelectorAll('.cm__btn')) b.onclick = answer;
}
</script>`;
const server = http.createServer((req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(banner(req.url.slice(1))); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const { results, check } = reporter();
const { ctx, sw, close } = await launch();
const extId = new URL(sw.url()).host;
await setSettings(sw, { acceptSites: ['accept.localhost'] });
await new Promise((r) => setTimeout(r, 1000));

// Each mode on its own host, all at once: they mostly wait. said: every status in turn, with the seconds it came at.
async function visit(mode, site = 'accept', until = 5000, during) {
  const page = await ctx.newPage();
  const url = `http://${mode}.${site}.localhost:${port}/${mode}`;
  const began = Date.now(), said = [];
  await page.goto(url);
  let state = {};
  const look = async () => {
    state = (await tabState(sw, url)) ?? {};
    const key = statusKey(state);
    if (key && said.at(-1)?.key !== key) said.push({ key, at: (Date.now() - began) / 1000, open: await page.evaluate(() => !!document.getElementById('cc-main')).catch(() => null) });
  };
  while (Date.now() - began < until) { await look(); if (during) await during(page, state); await page.waitForTimeout(150); }
  await look();
  const presses = await page.evaluate(() => window.presses);
  const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup/popup.html?tab=${tabId}`);
  await popup.waitForTimeout(500);
  const text = await popup.locator('#status').innerText();
  await popup.close();
  const chip = await sw.evaluate(async (k) => (await chrome.storage.session.get(k))[k]?.text, `chip-${tabId}`);
  const badge = await sw.evaluate(async (id) => [await chrome.action.getBadgeText({ tabId: id }), await chrome.action.getTitle({ tabId: id })], tabId);
  return { page, url, mode, state, said, presses, popup: text, chip, badge, now: said.at(-1)?.key, detail: JSON.stringify({ said, presses, popup: text, chip }) };
}
const accepted = STATUS.acceptedSite.label, not = STATUS.notAccepted.label;
const neverSaidAccepted = (v) => !v.said.some((s) => s.key === 'acceptedSite');

const [plain, slow, verySlow, dead, buttonOnly, reload, lateReload, forgets, slides, fades, hand, refused] = await Promise.all([
  visit('plain'), visit('slow', 'accept', 10000), visit('very-slow', 'accept', 24000), visit('dead', 'accept', 19000),
  visit('button-only', 'accept', 19000), visit('reload', 'accept', 8000), visit('late-reload', 'accept', 10000), visit('forgets', 'accept', 12000),
  visit('slides'), visit('fades'),
  visit('dead', 'hand.accept', 22000, async (page, state) => { if (state.consent !== 'failed' || !(await page.locator('#cc-main').count())) return; await page.bringToFront(); await page.locator('[data-role=necessary]').click({ timeout: 3000 }); }),
  visit('plain', 'refuse'),
]);

check('accept: the accept button, once', plain.presses.join() === 'accept' && plain.now === 'acceptedSite', plain.detail);
check('accept: popup, chip and badge say "cookies accepted"', plain.popup.includes(accepted) && plain.chip === accepted && plain.badge[1].includes(accepted) && plain.badge[0] === '', plain.detail);
await plain.page.reload();
await plain.page.waitForTimeout(3000);
check('accept: still gone after a reload, nothing pressed again', await plain.page.evaluate(() => !document.getElementById('cc-main') && presses.length === 1), JSON.stringify(await tabState(sw, plain.url)));

check('slow (6 s): not a failure, and accepted only once it closed', slow.now === 'acceptedSite' && !slow.said.some((s) => /failed|notAccepted/.test(s.key)) && slow.said.at(-1).at >= 6 && !slow.said.at(-1).open, slow.detail);
check('very slow (18 s): "not accepted" is corrected when it closes', verySlow.said.map((s) => s.key).join() === 'working,notAccepted,acceptedSite' && verySlow.said.at(-1).at >= 18, verySlow.detail);
check('dead button: says "banner not accepted", never accepted', dead.now === 'notAccepted' && neverSaidAccepted(dead), dead.detail);
check('dead button: popup, chip and badge say so', dead.popup.includes(not) && dead.chip === not && dead.badge[0] === '!' && dead.badge[1].includes(not), dead.detail);
check('only the button goes: the banner is still there, not accepted', buttonOnly.now === 'notAccepted' && neverSaidAccepted(buttonOnly), buttonOnly.detail);
check('page reloads on the press: accepted', reload.now === 'acceptedSite' && reload.presses.join() === 'accept' && reload.popup.includes(accepted), reload.detail);
check('page reloads 3 s after the press: accepted, not before', lateReload.now === 'acceptedSite' && lateReload.said.at(-1).at >= 3 && lateReload.presses.join() === 'accept', lateReload.detail);
check('page forgets the answer and reloads: stops after 2 presses, says not accepted', forgets.presses.join() === 'accept,accept' && forgets.now === 'notAccepted' && neverSaidAccepted(forgets), forgets.detail);
check('banner slides out of the window: accepted', slides.now === 'acceptedSite' && slides.presses.join() === 'accept', slides.detail);
check('banner fades out: accepted', fades.now === 'acceptedSite' && fades.presses.join() === 'accept', fades.detail);
check('answered by hand after a failure: not claimed as accepted', hand.presses.join() === 'accept,reject by hand' && hand.now === 'notAccepted', hand.detail);
check('refuse elsewhere: refused as before', refused.presses.join() === 'reject' && refused.now === 'done' && refused.popup.includes(STATUS.done.label), refused.detail);
const stats = await sw.evaluate(async () => (await chrome.storage.local.get('stats')).stats);
check('counters: each accepted banner once, failures not at all', stats.accepted === 7 && stats.refused === 1, JSON.stringify(stats));

await close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);

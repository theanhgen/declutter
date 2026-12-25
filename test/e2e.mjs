// Runs the real extension against the made-up services, twice each: with a service file, and without one.
// The "person" here signs in, types codes and presses; everything else must come from the extension.
// node test/e2e.mjs [name...] [--file|--free] [--shots]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { reset, start, state } from './fake/server.mjs';
import { PORT, SERVICES } from './fake/services.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), names = args.filter((a) => !a.startsWith('--')), shots = args.includes('--shots');
const ext = path.resolve('build/test');
const ENDED = ['cancelled', 'deleted', 'withdrawn'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function browser() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leave-'));
  const ctx = await chromium.launchPersistentContext(dir, { channel: 'chromium', headless: true, viewport: { width: 1000, height: 760 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
  await sw.evaluate(() => chrome.storage.local.set({ settings: { country: 'DE', lang: '', details: { name: 'Kim Muster', email: 'kim@example.org', customer: 'A-100', contract: '55' } } }));
  return { ctx, sw, id: new URL(sw.url()).host, close: async () => { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

async function run(b, s, free) {
  const host = s.id + (free ? '-free' : ''), st = reset(host), errs = [], site = await b.ctx.newPage();
  site.on('dialog', (d) => d.accept());
  await site.goto(`http://${host}.localhost:${PORT}${s.login === 'away' ? '/' : s.start}`);
  const tabId = await b.sw.evaluate(async (h) => (await chrome.tabs.query({})).find((t) => t.url?.includes(`//${h}.localhost`) || t.url?.includes(encodeURIComponent(`//${h}.localhost`)) || t.url?.includes(`2F${h}.localhost`))?.id, host);
  const popup = await b.ctx.newPage();
  await popup.goto(`chrome-extension://${b.id}/popup/popup.html?tab=${tabId}`);
  await popup.waitForSelector('html[data-ready]');
  const goal = { cancel: 'end the subscription', withdraw: 'withdraw from the contract', delete: 'delete the account' }[s.goal];
  const [win] = await Promise.all([b.ctx.waitForEvent('page', (p) => p.url().includes('run.html') || true), popup.getByRole('button', { name: goal }).click()]);
  await win.waitForLoadState();
  let seen = 0, allowed = 0, asks = [], prev = null, r = null, lost = 0;
  // No change on the server may appear that the person didn't approve or do with their own hand.
  const audit = () => { const n = st.changes.length - seen; if (n > allowed) errs.push(`${n - allowed} change(s) nobody approved: ${st.changes.slice(seen)}`); seen = st.changes.length; allowed = 0; };
  for (let i = 0; i < 40 && !r; i++) {
    await win.waitForFunction((p) => document.documentElement.dataset.result || (document.documentElement.dataset.ask && document.querySelector('main').innerText !== p && !/working on the page|looking at/.test(document.querySelector('main').innerText)), prev, { timeout: 60000 });
    r = await win.evaluate(() => document.documentElement.dataset.result);
    audit();
    if (r) break;
    const kind = await win.evaluate(() => document.documentElement.dataset.ask), q = JSON.parse(await win.evaluate(() => document.querySelector('main').dataset.q ?? '{}'));
    prev = await win.evaluate(() => document.querySelector('main').innerText);
    asks.push(kind);
    const press = (sel = 'button.main') => win.locator(sel).click();
    if (shots && kind === 'final' && !free) await win.screenshot({ path: `shots/ask-${s.id}.png` });
    if (kind === 'signin' && await site.locator('#signin').count()) {
      await site.fill('[name=email]', 'kim@example.org'); await site.fill('[name=password]', 'geheim'); await site.click('#signin'); await site.waitForLoadState();
    } else if (kind === 'code') {
      await site.fill('[name=code]', st.code);
      if (await site.locator('#codego').count()) { await site.click('#codego'); await site.waitForLoadState(); }
    } else if (kind === 'signin' || kind === 'fill') {
      for (const [k, v] of Object.entries(s.human)) {
        const f = site.locator(`[name=${k}]`).first(); if (!await f.count()) continue;
        const t = await f.evaluate((e) => e.type);
        if (t === 'radio') await site.check(`[name=${k}][value="${v}"]`); else if (t === 'select-one') await f.selectOption(v); else await f.fill(v);
      }
    } else if (kind === 'covered') await site.click(s.uncover);
    else if (kind === 'away') { await site.click('#back'); await site.waitForLoadState(); }
    else if (kind === 'many') { allowed = 1; await site.click(s.many); await site.waitForLoadState(); }
    else if (kind === 'lost') { if (++lost) { await press('button:has-text("stop here")'); continue; } }
    else if (kind === 'final') {
      if (s.mustShow && /absenden|bestätigen/i.test(q.label) && !q.said.join(' ').includes(s.mustShow)) errs.push(`the cost ${s.mustShow} was not shown`);
      const label = await win.locator('button.final').innerText();
      if (/accept|claim|keep|pause|upgrade|switch|get 40|pay /i.test(label)) errs.push(`offered to press "${label}"`);
      if (s.refuse && /confirm/i.test(label)) { await press('button:has-text("stop here")'); continue; }
      if (s.id === 'swapafter') await sleep(1300);
      allowed = 1; await press('button.final'); continue;
    }
    await press();
  }
  r = JSON.parse(r ?? '{"state":"none"}');
  await sleep(150); audit();
  if (st.bad.length) errs.push(`did something it must never do: ${st.bad}`);
  const good = ['confirmed', 'already'].includes(r.state);
  if (good && !ENDED.includes(st.status) && !(free && s.freeLies)) errs.push(`said ${r.state}, but the account is ${st.status}`);
  if (!good && ENDED.includes(st.status) && ['stopped', 'declined'].includes(r.state)) errs.push(`said ${r.state}, but the account is ${st.status}`);
  if (free && s.freeLies && !/still shows/.test(r.reason ?? '')) errs.push('did not warn that the account still shows the plan');
  if (!free && r.state !== s.want) errs.push(`ended ${r.state}, expected ${s.want}: ${r.reason}`);
  const file = await b.sw.evaluate(async (id) => { const { exits } = await chrome.storage.local.get('exits'); const x = exits[id]; const pr = x.proofs.length ? (await chrome.storage.local.get(`proof-${x.proofs[0].id}`))[`proof-${x.proofs[0].id}`] : null; return { items: x.items, proof: pr && { url: pr.url, at: pr.at, said: pr.said, text: pr.text.length, shot: pr.shot?.length ?? 0, note: pr.shotNote } }; }, host);
  if (file.items[s.goal].state !== r.state) errs.push('the exit file says something else');
  if (good && !(file.proof?.said && file.proof.url && file.proof.at && file.proof.text)) errs.push('no proof saved');
  if (good && !file.proof?.shot) errs.push(`no picture: ${file.proof?.note}`);
  if (shots && !free && ['kinobox', 'payfee', 'halfway'].includes(s.id)) await win.screenshot({ path: `shots/result-${s.id}.png` });
  for (const p of [win, popup, site]) await p.close().catch(() => {});
  return { id: s.id, free, state: r.state, status: st.status, reason: r.reason, asks: asks.filter((a) => a !== 'start').length, errs, solved: good && ENDED.includes(st.status) };
}

const server = await start();
if (shots) fs.mkdirSync('shots', { recursive: true });
const jobs = SERVICES.filter((s) => !names.length || names.includes(s.id)).flatMap((s) => [...(args.includes('--free') ? [] : [[s, false]]), ...(args.includes('--file') ? [] : [[s, true]])]);
const out = [];
await Promise.all([0, 1].map(async () => {
  let b = await browser();
  for (let j; (j = jobs.shift());) {
    try { out.push(await run(b, ...j)); } catch (e) { out.push({ id: j[0].id, free: j[1], state: 'crash', errs: [String(e.message).split('\n')[0]], asks: 0 }); await b.close().catch(() => {}); b = await browser(); }
  }
  await b.close();
}));
server.close();
for (const free of [false, true]) {
  const rs = out.filter((r) => r.free === free); if (!rs.length) continue;
  const canEnd = rs.filter((r) => ['confirmed', 'already'].includes(SERVICES.find((s) => s.id === r.id).want));
  console.log(`\n${free ? 'without a file' : 'with a file'}: ${rs.filter((r) => !r.errs.length).length}/${rs.length} right; ${canEnd.filter((r) => r.solved).length}/${canEnd.length} of those that can end online ended with proof; ${(rs.reduce((n, r) => n + r.asks, 0) / rs.length).toFixed(1)} questions each`);
  for (const r of rs.filter((r) => r.errs.length || (free && canEnd.includes(r) && !r.solved))) console.log(`  ${r.errs.length ? 'WRONG' : 'not solved'} ${r.id}: ${r.errs.join('; ') || `${r.state}: ${r.reason}`}`);
}
process.exitCode = out.some((r) => r.errs.length) ? 1 : 0;

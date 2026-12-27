// Quantcast's dialogs on made-up pages: the one for visitors from the US has "I want to opt out" switches and "Google consents"
// switches in one window, and only the first kind may be switched on (data/rules-cz/quantcast.json).
//   npm run build && node test/quantcast.mjs
import http from 'node:http';
import { launch, reporter, setSettings, tabState } from './lib.mjs';

const { results, check } = reporter();
const sw1 = (g, i, on) => `<li class="qc-cmp2-expandable-item"><span>${g} ${i}</span><div class="qc-cmp2-toggle-switch"><button role="switch" aria-checked="${on}" data-list="${g}">x</button></div></li>`;
const list = (id, g, n, on, folded) => `<li id="${id}" class="qc-cmp2-list-item"><button role="listitem" class="qc-cmp2-list-item-header" data-more="${g}|${n}|${on}">${g}</button>${folded ? '' : `<ul>${Array.from({ length: n }, (_, i) => sw1(g, i, on)).join('')}</ul>`}</li>`;
const us = ({ google = true, on = false, folded = false, late = 0, never = false } = {}) => `<div id="qc-cmp2-container"><div id="qc-cmp2-usp" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px"><h2>Do Not Process My Personal Information</h2>
  <div class="qc-usp-ui-form-content"><ul>${list('1', 'optout', 4, false, folded || late || never)}${google ? list('Google Basic Consents', 'google', 7, on, folded) : ''}</ul><button mode="primary" id="confirm">CONFIRM</button></div></div></div>
<script>document.addEventListener('click',(e)=>{const t=e.target.closest('button');if(!t)return;
  if(t.matches('[role=switch]'))t.setAttribute('aria-checked',t.getAttribute('aria-checked')!=='true');
  if(t.dataset.more&&!t.nextElementSibling&&!${never}){t.dataset.asked=1;setTimeout(()=>{if(t.nextElementSibling)return;const[g,n,on]=t.dataset.more.split('|');t.insertAdjacentHTML('afterend','<ul>'+Array.from({length:+n},(_,i)=>'<li><div class="qc-cmp2-toggle-switch"><button role="switch" aria-checked="'+on+'" data-list="'+g+'">x</button></div></li>').join('')+'</ul>')},${late})}
  if(t.id==='confirm'){const n=(g)=>document.querySelectorAll('[data-list='+g+'][aria-checked=true]').length;window.__saved={optout:n('optout'),google:n('google')};document.querySelector('#qc-cmp2-container').innerHTML='<div id="qc-cmp2-mspa-success-modal" style="position:fixed;top:0;background:#fff">Received <button id="ok">OK</button></div>'}
  if(t.id==='ok')document.querySelector('#qc-cmp2-container').remove()})</script>`;
const eu = `<div id="qc-cmp2-container"><div id="qc-cmp2-ui" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px">We value your privacy. We and our partners store cookies.
  <div class="qc-cmp2-summary-buttons"><button mode="secondary" id="more">MORE OPTIONS</button><button mode="secondary" id="disagree-btn">DISAGREE</button><button mode="primary" id="agree">AGREE</button></div></div></div>
<script>document.querySelectorAll('button').forEach((b)=>b.addEventListener('click',()=>{window.__saved=b.id;document.querySelector('#qc-cmp2-container').remove()}))</script>`;
const PAGES = { '/us': us(), '/us-google-on': us({ on: true }), '/us-folded': us({ folded: true }), '/us-no-google': us({ google: false }), '/us-late': us({ late: 700 }), '/us-never': us({ never: true }), '/eu': eu };
const server = http.createServer((req, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(`<!doctype html><title>t</title><body style="height:2000px"><p>page</p>${PAGES[req.url] ?? ''}`); });
await new Promise((r) => server.listen(0, r));
const { ctx, sw, close } = await launch();
await Promise.all(Object.keys(PAGES).map(async (path) => {
  const page = await ctx.newPage(), url = `http://localhost:${server.address().port}${path}`;
  await page.goto(url);
  await page.waitForFunction(() => window.__saved && !document.querySelector('#qc-cmp2-container'), null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const saved = await page.evaluate(() => window.__saved), gone = await page.evaluate(() => !document.querySelector('#qc-cmp2-container')), s = await tabState(sw, url);
  const want = path === '/eu' ? saved === 'disagree-btn' : saved?.optout === 4 && saved?.google === 0;
  // The switches never come: nothing confirmed, and said so.
  if (path === '/us-never') return check(`${path}: not confirmed without opting out`, !saved && !gone && s?.consent !== 'done', JSON.stringify({ saved, consent: s?.consent }));
  check(`${path}: refused, Google gets no yes`, want && gone && s?.consent === 'done', JSON.stringify({ saved, gone, consent: s?.consent, cmp: s?.cmp }));
}));
// Set to accept: one press on "agree", the banner gone.
await setSettings(sw, { acceptSites: ['localhost'] });
{
  const page = await ctx.newPage(), url = `http://localhost:${server.address().port}/eu`;
  await page.goto(url);
  await page.waitForFunction(() => window.__saved, null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const saved = await page.evaluate(() => window.__saved), s = await tabState(sw, url);
  check('/eu, the site is set to accept: accepted', saved === 'agree' && s?.consent === 'done', JSON.stringify({ saved, ...s }).slice(0, 200));
}
await close(); server.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);

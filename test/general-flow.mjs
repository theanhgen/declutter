// The general refuser in the built extension, on made-up pages: who gets the last word (settings, sites, walls, rules),
// reloads, frames, banners that come back or do not go, and what the popup and chip say.
//   node build.mjs chrome && node test/general-flow.mjs
import { launch, reporter, setSettings, tabState } from './lib.mjs';
import { STATUS } from '../extension/lib.js';

const { results, check } = reporter();
const TEXT = 'We use cookies to improve your experience, analyse traffic and show personalised ads.';
const banner = (more = '') => `<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><p>${TEXT}</p>
  <button data-role="accept">Accept all</button><button data-role="reject">Reject all</button>${more}</div>`;
const LOG = `<script>window.__clicked=[];document.addEventListener('click',(e)=>{const r=e.target.closest('[data-role]')?.dataset.role;if(r)__clicked.push(r);});</script>`;
const GO = `<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject],[data-role=accept]'))document.getElementById('b1')?.remove();});</script>`;
const page = (body) => `<!doctype html><title>t</title>${LOG}<h1>Page</h1>${'<p>Text of the page.</p>'.repeat(30)}${body}`;
const PAGES = {
  '/plain': page(banner() + GO),
  '/none': page(''),
  // Saves the answer and loads itself again, as many sites do.
  '/reload': page(`<script>if(!document.cookie.includes('choice='))document.write(${JSON.stringify(banner())});
    document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]')){document.cookie='choice=no;path=/';location.reload();}});</script>`),
  // Loads itself again and has forgotten the answer.
  '/forgets': page(`${banner()}<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]')){sessionStorage.n=1+Number(sessionStorage.n||0);location.reload();}});</script>`),
  '/dead': page(banner()), // the button does nothing
  '/pointer': page(`${banner()}<script>document.querySelector('[data-role=reject]').addEventListener('pointerdown',()=>document.getElementById('b1').remove());</script>`),
  '/hides': page(`${banner()}<script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]'))document.getElementById('b1').style.transform='translateY(110%)';});</script>`),
  '/frame': page('<iframe id="b1" src="http://cmp.general.test/inner" style="position:fixed;bottom:0;left:0;width:100%;height:220px;border:0;z-index:99"></iframe><script>addEventListener("message",()=>document.getElementById("b1").remove())</script>'),
  '/inner': `<!doctype html>${LOG}<div><p>${TEXT}</p><button data-role="accept">Accept all</button><button data-role="reject">Reject all</button></div><script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role=reject]'))parent.postMessage('refused','*');});</script>`,
  '/onetrust': page(`<div id="onetrust-consent-sdk"><div id="onetrust-banner-sdk" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px"><p>${TEXT}</p><button id="onetrust-accept-btn-handler" data-role="accept">Accept all</button><button id="onetrust-reject-all-handler" data-role="reject">Reject all</button></div></div>
    <script>document.addEventListener('click',(e)=>{if(e.target.closest('[data-role]'))document.getElementById('onetrust-banner-sdk').remove();});</script>`),
};
// What the reader got wrong on live sites, each beside a real refusal it must find (or on a page with none).
const box = (inner, more = '') => page(`<div id="b1" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99">${inner}</div>${more}`);
const TEXTS = {
  en: TEXT, de: 'Wir verwenden Cookies, um Ihr Erlebnis zu verbessern, den Verkehr zu analysieren und personalisierte Werbung zu zeigen.',
  sl: 'Uporabljamo piškotke za analizo prometa in prikaz prilagojenih oglasov na tej spletni strani.', hu: 'Sütiket használunk a forgalom elemzésére és személyre szabott hirdetések megjelenítésére ezen a webhelyen.',
};
const b = (role, label, more = '') => `<button data-role="${role}" ${more}>${label}</button>`;
const SWITCHES = `<div id="b2" hidden><p>${TEXT}</p><p><label><input type="checkbox" checked disabled> Necessary</label></p>
  <p><label for="s1">Statistics</label><input type="checkbox" role="switch" id="s1" checked></p><p><label for="s2">Marketing</label><input type="checkbox" role="switch" id="s2" checked></p>
  ${b('row', 'Store and/or access information on a device')}${b('accept', 'Accept all')}${b('save', 'Save my choices')}</div>`;
const READER = {
  // <my-button>Reject all</my-button>: the word is outside, the button that is seen inside.
  slot: [box(`<cookie-box><p>${TEXT}</p><span slot="yes">Accept all</span><span slot="no">Reject all</span></cookie-box>`, `<script>
    const root=document.querySelector('cookie-box').attachShadow({mode:'open'});
    root.innerHTML='<div role="dialog" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px;z-index:99"><slot></slot><button id="y"><slot name="yes"></slot></button><button id="n"><slot name="no"></slot></button></div>';
    root.getElementById('y').onclick=()=>__clicked.push('accept');root.getElementById('n').onclick=()=>{__clicked.push('reject');document.getElementById('b1').remove();};</script>`), 'reject'],
  category: [box(`<p>${TEXTS.sl}</p>${b('category', 'Nekategorizirane')}${b('accept', 'Sprejmi vse')}`), ''],
  sentence: [box(`<h2>Wir verwenden Cookies</h2><p>${TEXTS.de}</p><p tabindex="0" data-role="sentence">Ihre Zustimmung können Sie jederzeit widerrufen</p>${b('accept', 'Alle akzeptieren')}`), ''],
  without: [box(`<p>${TEXTS.hu}</p>${b('accept', 'Összes elfogadása')}${b('reject', 'Folytatás a sütik elfogadása nélkül')}`, GO), 'reject'],
  purposes: [box(`<p>${TEXTS.de}</p><p><label><input type="checkbox" checked> Marketing</label></p>${b('row', 'Speichern von oder Zugriff auf Informationen auf einem Endgerät')}${b('row', '1. Információk mentése az eszközön')}${b('accept', 'Alle akzeptieren')}`), ''],
  switches: [box(`<div id="l1"><p>${TEXT}</p>${b('accept', 'Accept all')}${b('settings', 'Settings')}</div>${SWITCHES}`, `<script>document.addEventListener('click',(e)=>{const r=e.target.dataset.role;
    if(r==='settings'){document.getElementById('l1').hidden=true;document.getElementById('b2').hidden=false;}
    if(r==='save'){__clicked.push('on:'+document.querySelectorAll('[role=switch]:checked').length);document.getElementById('b1').remove();}});</script>`), 'settings,save,on:0'],
};
for (const [name, [html]] of Object.entries(READER)) PAGES[`/reader-${name}`] = html;
const { ctx, sw, close } = await launch();
await setSettings(sw, { general: true }); // off by default (D13)
await ctx.route((u) => /^https?:$/.test(u.protocol), (r) => {
  const body = PAGES[new URL(r.request().url()).pathname];
  return body ? r.fulfill({ contentType: 'text/html; charset=utf-8', body }) : r.fulfill({ status: 404, body: '' });
});
async function visit(path, { host = 'www.general.test', wait = 5000, until } = {}) {
  const p = await ctx.newPage();
  const url = `http://${host}${path}`;
  await p.goto(url);
  const end = Date.now() + wait;
  let state;
  do { await p.waitForTimeout(300); state = await tabState(sw, url); } while (Date.now() < end && !(until && state?.consent === until));
  const clicked = (await Promise.all(p.frames().map((f) => f.evaluate(() => window.__clicked ?? []).catch(() => [])))).flat();
  return { p, url, state: state ?? {}, clicked, there: await p.evaluate(() => { const b = document.getElementById('b1'); return !!b && b.getBoundingClientRect().top < innerHeight; }) };
}

let v = await visit('/plain', { until: 'done', wait: 15000 });
check('a banner no rule knows is refused', v.clicked.join() === 'reject' && !v.there, `${v.clicked}`);
check('the state says so, with the button that was pressed', v.state.consent === 'done' && v.state.general && v.state.pressed === 'Reject all', JSON.stringify(v.state));
await v.p.waitForTimeout(700);
const extId = new URL(sw.url()).host;
const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, v.url);
const pop = await ctx.newPage();
await pop.goto(`chrome-extension://${extId}/popup/popup.html?tab=${tabId}`);
await pop.waitForTimeout(600);
const words = await pop.locator('#status').innerText();
check('the popup names no rule and the button', words.includes(STATUS.general.label) && words.includes('pressed “Reject all”'), words.replace(/\n/g, ' / '));
await pop.close();
const chip = await sw.evaluate(async (id) => (await chrome.storage.session.get(`chip-${id}`))[`chip-${id}`]?.text, tabId);
check('the chip says it too', chip === STATUS.general.label, `${chip}`);
await v.p.close();

v = await visit('/none', { wait: 3000 });
check('a page without a banner: nothing recorded', !v.state.consent, JSON.stringify(v.state)); await v.p.close();

for (const [name, patch] of [['the switch is off', { general: false }], ['banners are off', { consent: false }], ['the site is set to accept', { acceptSites: ['general.test'] }],
  ['the site is left alone', { exceptions: ['general.test'] }], ['every category is allowed', { categories: { A: true, B: true, D: true, E: true, F: true, X: true } }]]) {
  await setSettings(sw, { general: true, consent: true, acceptSites: [], exceptions: [], categories: {}, ...patch });
  v = await visit('/plain', { wait: 4500 });
  check(`nothing is pressed when ${name}`, !v.clicked.length && v.there, `${v.clicked}`); await v.p.close();
}
await setSettings(sw, { general: true, consent: true, acceptSites: [], exceptions: [], categories: { A: true } });
v = await visit('/plain', { until: 'done', wait: 15000 });
check('a mix of categories: refused, and said to be refused altogether', v.clicked.join() === 'reject' && v.state.choiceFallback === true, JSON.stringify(v.state)); await v.p.close();
await setSettings(sw, { categories: {} });

const wall = await sw.evaluate(async () => (await (await fetch(chrome.runtime.getURL('data.json'))).json()).consent.walls[0]);
v = await visit('/plain', { host: `www.${wall}`, wait: 4500 });
check(`nothing is pressed on a pay-wall site (${wall})`, !v.clicked.length && v.there, `${v.clicked}`); await v.p.close();

v = await visit('/onetrust', { until: 'done', wait: 12000 });
await v.p.waitForTimeout(2500);
check('a banner a rule knows is the rule\'s: one press, by its name', v.state.cmp !== 'general' && v.clicked.join() === 'reject', `${v.state.cmp} ${v.clicked}`); await v.p.close();

v = await visit('/reload', { until: 'done', wait: 20000 });
check('a site that reloads itself after the answer: done, no banner', v.state.consent === 'done' && v.state.general && !v.there, JSON.stringify(v.state)); await v.p.close();
await sw.evaluate(() => chrome.storage.session.clear());
v = await visit('/forgets', { until: 'failed', wait: 40000 });
const presses = await v.p.evaluate(() => Number(sessionStorage.n || 0));
check('a site that forgets the answer: tried three times at most, then said to have failed', v.state.consent === 'failed' && presses <= 3, `${presses} presses, ${v.state.consent}`); await v.p.close();
await sw.evaluate(() => chrome.storage.session.clear());

v = await visit('/dead', { until: 'failed', wait: 20000 });
check('a button that does nothing: said to have failed, accept never tried', v.state.consent === 'failed' && !v.clicked.includes('accept'), `${v.state.consent} ${v.clicked}`); await v.p.close();
v = await visit('/pointer', { until: 'done', wait: 20000 });
check('a button that listens for the pointer', v.state.consent === 'done' && !v.there, `${v.state.consent}`); await v.p.close();
v = await visit('/hides', { until: 'done', wait: 20000 });
check('a banner that slides off the screen counts as gone', v.state.consent === 'done', `${v.state.consent}`); await v.p.close();
v = await visit('/frame', { until: 'done', wait: 20000 });
check('a banner in a frame from another site, removed with its frame', v.state.consent === 'done' && !v.there, JSON.stringify(v.state)); await v.p.close();

await sw.evaluate(() => chrome.storage.session.clear());
for (const [name, [, want]] of Object.entries(READER)) {
  v = await visit(`/reader-${name}`, { host: `${name}.general.test`, until: 'done', wait: want ? 15000 : 5000 });
  await v.p.waitForTimeout(300);
  check(`reader, ${name}: ${want ? 'refused' : 'nothing pressed'}`, v.clicked.join() === want, `${v.clicked} ${v.state.consent}`); await v.p.close();
}

await close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);

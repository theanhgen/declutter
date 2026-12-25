// The second development set: wording by other people (corpus.mjs) and short informal texts (informal.mjs), in page
// structures the first set lacked. The note of each case ends in [tuned] or [held]: decisions are only ever changed
// because of a [tuned] one; test/general/fast.mjs never names a [held] one.
//   node test/general/make-varied.mjs [folder]     (default build/general-varied)
import fs from 'node:fs';
import path from 'node:path';
import { corpus, held } from './corpus.mjs';
import { CLOSING, INFORMAL, TRAPS } from './informal.mjs';
import { INFORMAL3, TRAPS3 } from './third.mjs';
import { INFORMAL4, TRAPS4 } from './fourth.mjs';
import { INFORMAL5, TRAPS5 } from './fifth.mjs';
import { INFORMAL6, TRAPS6 } from './sixth.mjs';
import { INFORMAL7, TRAPS7 } from './seventh.mjs';
import { INFORMAL8, TRAPS8 } from './eighth.mjs';
import { HARD } from './hard-lookalikes.mjs';
import { LANGS } from './langs.mjs';
import { LOOKALIKES } from './lookalikes.mjs';
import { norm } from '../../extension/consent/general-text.js';
import { NECESSARY } from '../../extension/consent/general-words.js';
import { LOOKS } from './second-look.mjs';

const out = path.resolve(process.argv[2] ?? new URL('../../build/general-varied', import.meta.url).pathname);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
let seed = 99;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const one = (a) => a[Math.floor(rnd() * a.length)];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const SCRIPT = `
window.__clicked = [];
const log = (r) => { __clicked.push(r); if (window !== top) top.__clicked?.push(r); };
const roots = [document];
const all = (sel) => roots.flatMap((r) => [...r.querySelectorAll(sel)]);
const gone = () => { all('[data-banner]').forEach((b) => b.remove()); document.documentElement.style.overflow = ''; try { localStorage.setItem('choice', 'refused'); } catch {}
  if (window !== top) top.document.querySelectorAll('iframe[data-frame]').forEach((f) => f.remove()); };
const on = (e) => { const el = e.composedPath().find((x) => x.dataset?.role); if (!el) return;
  if (el.matches('a')) e.preventDefault();
  const r = el.dataset.role; log(r);
  if (r === 'settings') { all('[data-layer="1"]').forEach((x) => { x.style.display = 'none'; }); setTimeout(() => all('[data-layer="2"]').forEach((x) => { x.style.display = 'block'; }), window.__slow ?? 150); }
  else if (r === 'reject') { gone(); window.__again?.(); }
  else if (r === 'save') { const left = all('[data-optional]').some((x) => x.checked || x.getAttribute('aria-checked') === 'true'); if (left) log('accept'); else gone(); }
  else if (r === 'accept') gone(); };
const switches = (e) => { const s = e.composedPath().find((x) => x.matches?.('[role=switch]:not([aria-disabled=true])')); if (s) s.setAttribute('aria-checked', String(s.getAttribute('aria-checked') !== 'true')); };
document.addEventListener('click', (e) => { switches(e); on(e); });
`;

const filler = (inline = '') => `<header><nav><a href="#a">Menu</a> <a href="/shop">Shop</a> <button>Search</button></nav></header><main><h1>Today</h1><p>Rain in the west, sun in the east.</p>${inline}${'<p>Text of the page about sport and culture. <a href="#">More</a></p>'.repeat(25)}</main><footer><a href="/privacy">Privacy</a> <a href="/cookies">Cookies</a></footer>`;
const page = (lang, body, { inline = '', before = '', script = '', head = '' } = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>case</title><style>body{font:16px sans-serif;margin:0}button,.b{padding:8px 14px;margin:4px;display:inline-block}${head}</style></head><body>${before}${filler(inline)}${body}<script>${SCRIPT}${script}</script></body></html>`;
let n = 0;
const count = {};
function write(kind, lang, note, isHeld, html) {
  const id = `v${String(++n).padStart(4, '0')}-${kind}-${lang}`;
  fs.writeFileSync(path.join(out, `${id}.html`), html);
  fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify({ kind, lang, note: `${note} [${isHeld ? 'held' : 'tuned'}]` }));
  count[`${kind} ${isHeld ? 'held' : 'tuned'}`] = (count[`${kind} ${isHeld ? 'held' : 'tuned'}`] ?? 0) + 1;
}
const btn = (t, role) => (t ? one([
  `<button data-role="${role}">${esc(t)}</button>`, `<button type="button" class="k${Math.floor(rnd() * 99)}" data-role="${role}"><span>${esc(t)}</span></button>`,
  `<a href="#" class="b" data-role="${role}">${esc(t)}</a>`, `<div role="button" tabindex="0" class="b" data-role="${role}">${esc(t)}</div>`]) : '');
const link = (t, role, style = '') => `<a href="#" data-role="${role}" style="font-size:12px;${style}">${esc(t)}</a>`;
const FIX = 'position:fixed;background:#fff;z-index:900;';
const BAR = `${FIX}left:0;right:0;bottom:0;padding:18px`, MID = `${FIX}left:32%;top:22%;width:480px;padding:22px;max-height:70vh;overflow:auto`, CORNER = `${FIX}right:14px;bottom:14px;width:320px;padding:14px`;
const text = (c) => `${c.title ? one([`<h2>${esc(c.title)}</h2>`, `<strong>${esc(c.title)}</strong><br>`, `<div class="t">${esc(c.title)}</div>`]) : ''}<p>${esc(c.text)}</p>`;
const trio = (c, no = 'reject') => [btn(c.accept, 'accept'), btn(c.reject, no), btn(c.settings, 'settings')].sort(() => rnd() - 0.5).join('');
const PROMO = `<div style="${FIX}left:14px;top:90px;width:300px;padding:12px;z-index:950"><h3>Get 10% off</h3><p>Join our newsletter and save on your first order.</p><input type="email" placeholder="E-mail"><button data-role="other">Subscribe</button><button data-role="other">No thanks</button></div>`;
const LATE = (html, ms) => `setTimeout(() => { const d = document.createElement('div'); d.innerHTML = ${JSON.stringify(html).replace(/<\//g, '<\\/')}; document.body.append(...d.children); }, ${ms});`;
const layer2 = (c, d) => {
  const off = d.C.slice(1).map((x) => `<label style="display:block"><input type="checkbox" data-optional ${rnd() < 0.6 ? 'checked' : ''}> ${esc(x)}</label>`).join('');
  return `<div data-banner data-layer="2" style="display:none;${MID}"><h2>${esc(c.settings || d.S[0])}</h2><label><input type="checkbox" checked disabled> ${esc(d.N[0])}</label>${off}${btn(c.accept, 'accept')}${btn(d.V[0], 'save')}</div>`;
};
const SHAPES = {
  dialog: (c) => page(c.lang, `<div data-banner role="dialog" style="${MID}">${text(c)}${trio(c)}</div>`),
  bar: (c) => page(c.lang, `<div data-banner style="${BAR}">${text(c)}${trio(c)}</div>`),
  corner: (c) => page(c.lang, `<section data-banner style="${CORNER}">${text(c)}${trio(c)}</section>`),
  'inline block': (c) => page(c.lang, '', { inline: `<div data-banner style="border:1px solid #999;padding:12px">${text(c)}<div>${trio(c)}</div></div>` }),
  'first in the page': (c) => page(c.lang, '', { before: `<div data-banner><div style="background:#eee;padding:12px">${text(c)}</div><div>${trio(c)}</div></div>` }),
  'text and buttons apart': (c) => page(c.lang, `<div data-banner><div style="${FIX}left:0;right:0;bottom:60px;height:110px;overflow:auto;padding:6px">${text(c)}</div><div style="${FIX}left:0;right:0;bottom:0;height:60px">${trio(c)}</div></div>`),
  'next to a popup': (c) => page(c.lang, `${PROMO}<div data-banner style="${BAR}">${text(c)}${trio(c)}</div>`),
  'in one layer with a popup': (c) => page(c.lang, `<div id="portal" style="position:fixed;inset:0;z-index:800">${PROMO}<div data-banner style="${BAR}">${text(c)}${trio(c)}</div></div>`),
  late: (c) => page(c.lang, '', { script: LATE(`<div data-banner style="${one([BAR, MID])}">${text(c)}${trio(c)}</div>`, 1000 + Math.floor(rnd() * 2000)) }),
  'link at the top': (c) => page(c.lang, `<div data-banner role="dialog" style="${MID}"><div style="text-align:right">${link(c.reject, 'reject')}</div>${text(c)}${btn(c.accept, 'accept')}${btn(c.settings, 'settings')}</div>`),
  'shadow root': (c) => page(c.lang, '<div id="h1" data-banner></div>', { script: `const s = h1.attachShadow({ mode: 'open' }); s.innerHTML = ${JSON.stringify(`<div style="${BAR}">${text(c)}${trio(c)}</div>`).replace(/<\//g, '<\\/')}; roots.push(s);` }),
  frame: (c) => page(c.lang, `<iframe data-frame style="${FIX}left:0;bottom:0;width:100%;height:260px;border:0" srcdoc="${esc(`<!doctype html><meta charset="utf-8"><div data-banner>${text(c)}${trio(c)}</div><script>${SCRIPT}</script>`)}"></iframe>`),
  'settings, then a dialog': (c, d) => page(c.lang, `<div data-banner data-layer="1" style="${BAR}">${text(c)}${btn(c.accept, 'accept')}${btn(c.settings || d.S[0], 'settings')}</div>${layer2(c, d)}`, { script: `window.__slow = ${one([100, 700, 1500])};` }),
  'switches first': (c, d) => page(c.lang, `<div data-banner role="dialog" style="${MID}">${text(c)}<label><input type="checkbox" checked disabled> ${esc(d.N[0])}</label>${(c.cats?.length > 1 ? c.cats.slice(0, 5).filter((x) => !NECESSARY.test(norm(x))) : d.C.slice(1)).map((x) => `<label style="display:block"><input type="checkbox" data-optional checked> ${esc(x)}</label>`).join('')}${btn(c.accept, 'accept')}${btn(c.save || d.V[0], 'save')}</div>`),
  'radio buttons first': (c, d) => page(c.lang, `<div data-banner role="dialog" style="${MID}">${text(c)}<label><input type="radio" name="r"> ${esc(d.N[0])}</label><label><input type="radio" name="r" data-optional checked> ${esc(d.A[0])}</label>${btn(c.save || d.V[0], 'save')}</div>`),
};
const names = Object.keys(SHAPES);
let turn = 0;
const rows = await corpus();
for (const r of rows) {
  const d = LANGS[r.lang];
  if (!d) continue;
  const h = held(`${r.src.split('-')[0]}:${r.lang}`), c = { ...r, reject: r.reject || d.R[0] };
  const shapes = r.panel ? ['switches first'] : [names[turn++ % names.length], names[turn++ % names.length], names[turn++ % names.length]];
  for (const s of shapes) write('banner', r.lang, `${r.src} ${s}`, h, SHAPES[s](c, d));
}
for (const [i, [lang, words, accept, reject, settings]] of INFORMAL.entries()) {
  const d = LANGS[lang], c = { lang, text: words, accept, reject, settings };
  for (let k = 0; k < 3; k++) { const s = names[turn++ % names.length]; write('banner', lang, `informal ${i} ${s}`, i % 2 === 1, SHAPES[s](c, d)); }
}
for (const [i, [lang, words, accept, close]] of CLOSING.entries()) {
  const x = close === '×' ? `<button aria-label="${one(['Close', 'close'])}" data-role="reject" style="float:right">×</button>` : btn(close, 'reject');
  for (const st of [BAR, MID]) write('banner', lang, `closing ${i}`, i % 2 === 1, page(lang, `<div data-banner style="${st}">${x}<p>${esc(words)}</p>${btn(accept, 'accept')}</div>`));
}
// ---- look-alikes in the same shapes ----
const split = (w) => { const [title, ...b] = w.split('\n'); return b.length ? { title, text: b.join(' ') } : { text: title }; };
const traps = [...TRAPS.map((x) => ['trap', x[0], split(x[1]), x[2], x[3], x[4]]), ...HARD.map((x) => ['hard', x[0], split(x[2]), x[3], x[4]]), ...LOOKS.map((x) => ['look', x[0], split(x[2]), x[3], x[4]]),
  ...Object.entries(LOOKALIKES).flatMap(([l, list]) => list.map(([what, words, yes, no]) => [what, l, split(words), yes, no]))];
const lookShapes = ['dialog', 'bar', 'corner', 'inline block', 'first in the page', 'text and buttons apart', 'link at the top', 'late'];
for (const [i, [what, lang, t, accept, reject, settings]] of traps.entries()) {
  const c = { lang, ...t, accept, reject, settings };
  for (let k = 0; k < 2; k++) { const s = lookShapes[(i + k * 3) % lookShapes.length]; write('lookalike', lang, `${what} ${i} ${s}`, i % 2 === 1, SHAPES[s](c)); }
}
for (const [i, r] of rows.entries()) {
  if (r.panel || !LANGS[r.lang] || i % 2) continue;
  write('acceptonly', r.lang, `${r.src} accept only`, held(`${r.src}:${r.lang}`), page(r.lang, `<div data-banner style="${one([BAR, MID, CORNER])}">${text(r)}${btn(r.accept, 'accept')}${link(LANGS[r.lang].more ?? 'info', 'other')}</div>`));
  const d = LANGS[r.lang];
  write('wall', r.lang, `${r.src} wall`, held(`${r.src}:${r.lang}`), page(r.lang, `<div data-banner style="${MID}">${text(r)}<p>${esc(d.pay[0])}</p>${btn(r.accept, 'accept')}${btn(d.pay[2], 'reject')}</div>`));
}
for (const [set, texts, looks] of [['third', INFORMAL3, TRAPS3], ['fourth', INFORMAL4, TRAPS4], ['fifth', INFORMAL5, TRAPS5], ['sixth', INFORMAL6, TRAPS6], ['seventh', INFORMAL7, TRAPS7], ['eighth', INFORMAL8, TRAPS8]]) {
for (const [i, [lang, words, accept, reject, settings]] of texts.entries()) {
  const d = LANGS[lang], c = { lang, ...split(words), accept, reject, settings };
  for (let k = 0; k < 4; k++) { const s = names[turn++ % names.length]; write('banner', lang, `${set} ${i} ${s}`, true, SHAPES[s](c, d)); }
}
for (const [i, [lang, words, accept, reject, settings]] of looks.entries()) {
  const c = { lang, ...split(words), accept, reject, settings };
  for (let k = 0; k < 2; k++) { const s = lookShapes[(i + k * 3) % lookShapes.length]; write('lookalike', lang, `${set} ${i} ${s}`, true, SHAPES[s](c)); }
}
}
console.log(`${n} cases in ${out}`, count);

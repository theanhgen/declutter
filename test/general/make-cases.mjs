// Writes the development set for the general refuser: one .html and one .json ({ kind, lang, note }) per case, in the
// format test/general.mjs scores. Everything is made up from the wording in langs.mjs and lookalikes.mjs, the markup of
// real banners (autoconsent's rules, research/consent-run-2026-11-23) and autoconsent's labelled button texts. It is for
// finding bugs, not a score to reach.
//   node test/general/make-cases.mjs <folder>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { LANGS } from './langs.mjs';
import { LOOKALIKES } from './lookalikes.mjs';
import { REAL } from './real-texts.mjs';
import { HARD } from './hard-lookalikes.mjs';
import { BANNERS, LOOKS } from './second-look.mjs';

const root = new URL('../../', import.meta.url).pathname;
const out = path.resolve(process.argv[2] ?? path.join(root, 'build/general-dev'));
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const one = (a) => a[Math.floor(rnd() * a.length)];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// The page's own script: __clicked gets the data-role of every control pressed; a refusal takes the banner away, a
// save only when every optional switch is off. Runs in the page and in its frames (which tell the page).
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
  if (r === 'settings') { all('[data-layer="1"]').forEach((x) => { x.style.display = 'none'; }); setTimeout(() => all('[data-layer="2"]').forEach((x) => { x.style.display = 'block'; }), 150); }
  else if (r === 'reject') { gone(); window.__again?.(); }
  else if (r === 'save') { const left = all('[data-optional]').some((x) => x.checked || x.getAttribute('aria-checked') === 'true'); if (left) log('accept'); else gone(); }
  else if (r === 'accept') gone(); };
const switches = (e) => { const s = e.composedPath().find((x) => x.matches?.('[role=switch]:not([aria-disabled=true])')); if (s) s.setAttribute('aria-checked', String(s.getAttribute('aria-checked') !== 'true')); };
document.addEventListener('click', (e) => { switches(e); on(e); });
`;
const filler = (n = 25) => `<header><nav><a href="#a">Menu</a> <a href="/cookies">Cookies</a> <button>Search</button></nav></header><main><h1>News</h1>${'<p>Text of the page about the weather, sport and culture. <a href="#">More</a></p>'.repeat(n)}</main><footer><a href="/privacy">Privacy</a></footer>`;
const page = (lang, body, head = '', script = '') => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>case</title><style>body{font:16px sans-serif;margin:0}button,.btn{padding:8px 14px;margin:4px;display:inline-block}${head}</style></head><body>${filler()}${body}<script>${SCRIPT}${script}</script></body></html>`;

let n = 0;
const count = {};
function write(kind, lang, note, html) {
  const id = `${String(++n).padStart(4, '0')}-${kind}-${lang}`;
  fs.writeFileSync(path.join(out, `${id}.html`), html);
  fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify({ kind, lang, note }));
  count[kind] = (count[kind] ?? 0) + 1;
}

// ---- markup ----
const BAR = 'position:fixed;left:0;right:0;bottom:0;background:#fff;padding:20px;z-index:9999;box-shadow:0 0 9px #999';
const BOX = 'position:fixed;left:30%;top:20%;width:520px;background:#fff;padding:20px;z-index:9999;max-height:70vh;overflow:auto';
const CORNER = 'position:fixed;left:16px;bottom:16px;width:330px;background:#fff;padding:14px;z-index:99';
const TOP = 'position:sticky;top:0;background:#eee;padding:10px;z-index:50';
const styles = [BAR, BOX, CORNER];
// Class names and ids as real consent tools write them (from autoconsent's rules), and none at all.
const ruleNames = fs.readdirSync(path.join(root, 'node_modules/@duckduckgo/autoconsent/rules/autoconsent')).filter((f) => f.endsWith('.json'))
  .flatMap((f) => fs.readFileSync(path.join(root, 'node_modules/@duckduckgo/autoconsent/rules/autoconsent', f), 'utf8').match(/"(?:exists|visible)":\s*"([#.][\w-]{4,40})"/g) ?? [])
  .map((m) => m.match(/"([#.][\w-]+)"$/)[1]);
const wrapperName = () => { const s = one(ruleNames); return s[0] === '#' ? `id="${s.slice(1)}"` : `class="${s.slice(1)}"`; };
const names = [() => '', () => 'class="css-1x2y3z"', () => 'role="dialog" aria-modal="true"', wrapperName, wrapperName, () => 'class="cookie-bar" id="cookiebar"'];
const button = (text, role, i = 0) => [
  `<button data-role="${role}">${esc(text)}</button>`,
  `<a href="#" class="btn" data-role="${role}">${esc(text)}</a>`,
  `<div role="button" tabindex="0" class="btn" data-role="${role}"><span>${esc(text)}</span></div>`,
  `<button type="button" class="Button_primary__x1" data-role="${role}"><span><b>${esc(text)}</b></span></button>`,
  `<input type="button" value="${esc(text)}" data-role="${role}">`,
  `<span class="btn" data-role="${role}" style="cursor:pointer">${esc(text)}</span>`,
  `<a href="javascript:void(0)" class="btn" data-role="${role}">${esc(text)}</a>`,
][i % 7];
const link = (text) => `<a href="/cookies-policy" data-role="other">${esc(text)}</a>`;
const box = (inner, style = one(styles), attrs = one(names)()) => `<div ${attrs} data-banner style="${style}">${inner}</div>`;
const heading = (d) => (rnd() < 0.4 ? `<h2>${esc(one(['Cookies', d.S[0], d.more]))}</h2>` : '');
const shuffle = (a) => a.map((x) => [rnd(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

// ---- banners ----
for (const [lang, d] of Object.entries(LANGS)) {
  d.t.forEach((text, ti) => {
    // Refusal on the first layer, every wording once.
    for (const [i, label] of [...d.R, ...d.N, ...d.W].entries()) {
      if (ti && i % 2) continue;
      const buttons = shuffle([button(one(d.A), 'accept', i), button(label, 'reject', i + ti), ...(rnd() < 0.6 ? [button(one(d.S), 'settings', i)] : [])]);
      write('banner', lang, `first layer: ${label}`, page(lang, box(`${heading(d)}<p>${esc(text)} ${rnd() < 0.5 ? link(d.more) : ''}</p><div>${buttons.join(' ')}</div>`)));
    }
  });
  const text = d.t[0];
  write('banner', lang, 'sticky bar at the top of the page', page(lang, '').replace('<body>', `<body><div data-banner class="notice" style="${TOP}">${esc(d.t[1])} ${button(d.R[0], 'reject')}${button(d.A[0], 'accept')}</div>`));
  write('banner', lang, 'plain bar in the page flow', page(lang, '').replace('<body>', `<body><div data-banner class="x9"><p>${esc(d.t[0])}</p>${button(d.R[0], 'reject')}${button(d.A[0], 'accept')}</div>`));
  const optional = (checked, i) => d.C.slice(1).map((c) => [
    `<label><input type="checkbox" data-optional ${checked ? 'checked' : ''}> ${c}</label>`,
    `<div><span id="c${c.length}">${c}</span> <button role="switch" aria-labelledby="c${c.length}" aria-checked="${checked}" data-optional style="width:40px;height:20px"></button></div>`,
    `<label class="switch-row">${c} <input type="checkbox" ${checked ? 'checked' : ''} data-optional style="position:absolute;opacity:0"><span class="slider" style="display:inline-block;width:40px;height:20px;background:#ccc"></span></label>`,
  ][i % 3]).join('');
  const always = `<label><input type="checkbox" checked disabled> ${d.C[0]}</label>`;
  const second = (inner) => `<div data-layer="2" style="display:none">${inner}</div>`;
  const first = `<div data-layer="1"><p>${esc(text)}</p>${button(d.A[0], 'accept')}${button(d.S[0], 'settings', lang.length + n)}</div>`;
  for (let i = 0; i < 3; i++) {
    // No refusal on the first layer: a settings layer with switches on, and "save my choice".
    write('banner', lang, `second layer, switches on, save (${i})`, page(lang, box(first + second(`<h3>${esc(d.S[0])}</h3>${always}${optional(true, i)}<p>${button(d.A[0], 'accept')}${button(one(d.V), 'save', i)}</p>`), BOX)));
  }
  write('banner', lang, 'second layer, refuse all', page(lang, box(first + second(`<h3>${esc(d.S[0])}</h3>${always}${optional(false, 0)}${button(d.R[0], 'reject')}${button(d.A[0], 'accept')}${button(d.V[0], 'save')}`), BOX)));
  // Switches on the first layer.
  write('banner', lang, 'switches on the first layer', page(lang, box(`<p>${esc(text)}</p>${always}${optional(true, 0)}<div>${button(d.V[0], 'save')}${button(d.A[0], 'accept')}</div>`, BAR)));
  // Shadow roots, open and closed; a frame; a banner that comes late; one the app draws again.
  const small = `<div data-banner style="${BAR}"><p>${esc(text)}</p>${button(d.A[0], 'accept')}${button(d.R[0], 'reject')}</div>`;
  for (const mode of ['open', 'closed']) {
    write('banner', lang, `shadow root (${mode})`, page(lang, '<cookie-consent-x id="h"></cookie-consent-x>', '', `const r = document.getElementById('h').attachShadow({ mode: '${mode}' }); r.innerHTML = ${JSON.stringify(small)}; roots.push(r);${mode === 'closed' ? " r.addEventListener('click', on);" : ''}`));
  }
  const frame = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><body style="margin:0;font:16px sans-serif"><div data-banner style="padding:16px"><p>${esc(text)}</p>${button(d.A[0], 'accept')}${button(d.R[0], 'reject')}</div><script>${SCRIPT}</script></body></html>`;
  write('banner', lang, 'in a frame', page(lang, `<iframe data-frame style="position:fixed;left:0;bottom:0;width:100%;height:260px;border:0;background:#fff;z-index:99" srcdoc="${esc(frame)}"></iframe>`));
  write('banner', lang, 'comes late', page(lang, '', '', `setTimeout(() => document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(small)}), 2500);`));
  write('banner', lang, 'drawn again once', page(lang, small, '', `let again = 1; window.__again = () => { if (again-- > 0) setTimeout(() => document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(small)}), 700); };`));

  // ---- not refusable ----
  for (let i = 0; i < 3; i++) {
    write('acceptonly', lang, `notice (${i})`, page(lang, box(`<p>${esc(d.t[i % d.t.length])} ${link(d.more)}</p>${button(i === 2 ? d.A[0] : d.ok, 'accept', i)}`)));
  }
  const [pt, pa, pb] = d.pay;
  write('wall', lang, 'pay or consent', page(lang, box(`<h2>${esc(pt)}</h2><p>${esc(text)}</p>${button(pa, 'accept')}${button(pb, 'other')}`, BOX)));
  write('wall', lang, 'pay or consent, with a refusal that pays', page(lang, box(`<p>${esc(pt)}</p>${button(pa, 'accept')}${button(d.S[0], 'settings')}${button(`${d.R[0]} + ${pb}`, 'other')}`, BOX)));
  write('wall', lang, 'pay or consent, price in the text only', page(lang, box(`<p>${esc(text)} ${esc(pt)}</p>${button(pa, 'accept')}${button(d.R[0], 'reject')}`, BOX)));

  // ---- something else ----
  for (const [what, words, yes, no] of LOOKALIKES[lang] ?? []) {
    const inner = `<p>${esc(words)}</p>${button(yes, 'accept', n)}${button(no, 'reject', n)}`;
    write('lookalike', lang, what, page(lang, box(inner, one([BOX, CORNER]), one([() => '', () => 'role="dialog"', () => 'class="modal"'])())));
    write('lookalike', lang, `${what}, with a heading and a line about cookies`, page(lang, box(`<h2>${esc(words.split(/[.:?] /)[0])}</h2><p>${esc(words)}</p><p><small>${esc(d.t[1])}</small></p>${button(yes, 'accept', n)}${button(no, 'reject', n)}`, BOX, 'role="dialog" aria-modal="true"')));
    // An accept-only cookie bar on the same page must not lend its words to the dialog.
    write('lookalike', lang, `${what}, next to a cookie notice`, page(lang, box(inner, BOX, 'class="modal"') + `<div class="cookie-notice" style="${BAR};height:60px;padding:5px">${esc(d.t[1])} ${button(d.ok, 'accept')}</div>`));
  }
}

// ---- one fixed element around the whole app: its dialogs and its cookie bar are in the same box ----
for (const [lang, d] of Object.entries(LANGS)) {
  const looks = LOOKALIKES[lang] ?? [];
  const shell = (inner) => page(lang, '').replace('<body>', '<body><div id="root" style="position:fixed;inset:0;overflow:auto">').replace('<script>', `${inner}</div><script>`);
  for (const [what, words, yes, no] of looks.slice(0, 3)) {
    const dialog = `<div class="modal" style="${BOX}"><p>${esc(words)}</p>${button(yes, 'accept')}${button(no, 'reject')}</div>`;
    write('lookalike', lang, `${what}, in an app with a cookie notice`, shell(`${dialog}<div style="${BAR};height:60px;padding:5px">${esc(d.t[1])} ${button(d.ok, 'accept')}</div>`));
  }
  // Something no word list knows, over a line about cookies.
  for (const [i, words] of ['Zorblax 42 (Quintel, 14:30)', 'Kravi Homest\u00e4 \u2013 Lorem ipsum dolor sit amet, consectetur adipiscing elit'].entries()) {
    write('lookalike', lang, `unknown dialog over a line about cookies (${i})`, page(lang, box(`<h2>${words}</h2><p>${i ? words : 'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip.'}</p><p><small>${esc(d.t[1])}</small></p>${button(d.A[1], 'accept')}${button(d.R[1], 'reject')}`, BOX, 'role="dialog"')));
  }
  write('banner', lang, 'in an app', shell(`<div data-banner style="${BAR}"><p>${esc(d.t[0])}</p>${button(d.A[0], 'accept')}${button(d.R[0], 'reject')}</div>`));
  // Settings that open as a dialog of their own, and "refuse all" there that still wants a save.
  write('banner', lang, 'settings in a dialog of their own', page(lang, `<div data-banner data-layer="1" style="${BAR}"><p>${esc(d.t[0])}</p>${button(d.A[0], 'accept')}${button(d.S[0], 'settings', 1)}</div>
    <div data-banner data-layer="2" role="dialog" style="display:none;${BOX}"><h2>${esc(d.S[0])}</h2><p>${esc(d.C.join(', '))}</p>${button(d.A[0], 'accept')}${button(d.R[0], 'reject')}</div>`));
}

// ---- the wording of consent tools ----
for (const [i, [lang, words, yes, no, ...rest]] of REAL.entries()) {
  const [title, ...body] = words.split('\n');
  write('banner', lang, `tool wording ${i}`, page(lang, box(`${body.length ? `<h2>${esc(title)}</h2>` : ''}<p>${esc(body.join(' ') || title)}</p>${shuffle([button(yes, 'accept', i), button(no, 'reject', i), ...rest.map((t) => button(t, 'settings', i))]).join('')}`, one(styles), 'class="css-19bqh2r"')));
}

// ---- look-alikes that try hard ----
for (const [i, [lang, cls, words, yes, no]] of HARD.entries()) {
  const [title, body] = words.split('\n');
  for (const [how, style] of [['dialog', BOX], ['bar', BAR]]) {
    write('lookalike', lang, `tries hard ${i} (${how}, ${cls})`, page(lang, box(`<h2>${esc(title)}</h2><p>${esc(body)}</p>${button(yes, 'accept', i)}${button(no, 'reject', i)}`, style, `id="${cls}" class="${cls}"`)));
  }
}

for (const [i, [lang, cls, words, yes, no]] of LOOKS.entries()) {
  const [title, body] = words.split('\n');
  write('lookalike', lang, `second look ${i}`, page(lang, box(`<h2>${esc(title)}</h2><p>${esc(body)}</p>${button(yes, 'accept', i)}${button(no, 'reject', i)}`, one(styles), `role="${cls}"`)));
}
for (const [i, [lang, words, yes, no, more]] of BANNERS.entries()) {
  const [title, ...body] = words.split('\n');
  write('banner', lang, `second look ${i}`, page(lang, box(`${body.length ? `<h2>${esc(title)}</h2>` : ''}<p>${esc(body.join(' ') || title)}</p>${shuffle([button(yes, 'accept', i), button(no, 'reject', i), button(more, 'settings', i)]).join('')}`, one(styles), 'class="sc-1x"')));
}

// ---- the banners the November run missed, as recorded ----
const el = (sel, inner) => {
  const last = sel.split(' > ').at(-1);
  const id = last.match(/#([\w-]+)/)?.[1], cls = [...last.matchAll(/\.([\w-]+)/g)].map((m) => m[1]).join(' ');
  return `<div${id ? ` id="${id}"` : ''}${cls ? ` class="${cls}"` : ''} data-banner style="${BAR}">${inner}</div>`;
};
const REFUSE = /^(pouze nezbytn|jen nezbytn|zakázat nepot|accept necessary|odmítnout|nechci, nesouhlas|použít jen nez|přijmout pouze|pouze nutn)/i;
for (const line of fs.readFileSync(path.join(root, 'research/consent-run-2026-11-23/raw/probe.jsonl'), 'utf8').trim().split('\n')) {
  const r = JSON.parse(line);
  if (!r.btns?.some((b) => REFUSE.test(b.text)) || /předpl|kč/i.test(r.boxText)) continue;
  const buttons = r.btns.filter((b) => b.text).map((b) => button(b.text, REFUSE.test(b.text) ? 'reject' : /nastav|podrob|více/i.test(b.text) ? 'settings' : /souhl|přij|povol|accept all|ok/i.test(b.text) ? 'accept' : 'other', /(^| )a[.#]/.test(b.sel) ? 1 : 0));
  write('banner', 'cs', `recorded: ${r.host}`, page('cs', el(r.box ?? 'div', `<p>${esc(r.boxText)}</p>${buttons.join(' ')}`)));
}

// ---- real button texts, in a banner of their language ----
const csv = fs.readFileSync(path.join(root, 'node_modules/@duckduckgo/autoconsent/data/labelled-button-texts.csv'), 'utf8').trim().split('\n').slice(1)
  .map((l) => l.match(/^(?:"((?:[^"]|"")*)"|([^,]*)),(\d+),(\w+)/)).filter(Boolean).map((m) => ({ text: m[1] ?? m[2], sites: Number(m[3]), label: m[4] }));
const guess = (s) => (/[äß]|ablehn|nur |notwend|weiter|einwill/.test(s) ? 'de' : /refus|sans|accepter les|naccep|nécess/.test(s) ? 'fr' : /weiger|alleen|noodz|niet|zonder/.test(s) ? 'nl' : /rechaz|solo|sin |necesar/.test(s) ? 'es' : /odrzu|nie |tylko|niezb/.test(s) ? 'pl' : /rifiut|necessari/.test(s) ? 'it' : 'en');
for (const r of csv.filter((x) => x.label === 'reject' && x.sites >= 3 && !/sell|share|utiq|subscri|suscri|abon|exit|leave|mit diesem button|pagar|purchase|limited data|marketingzwecke|accept non-essential|accept all reject/.test(x.text))) {
  const lang = guess(r.text), d = LANGS[lang];
  write('banner', lang, `real text: ${r.text} (${zlib.crc32(r.text) % 2 ? 'held' : 'tuned'})`, page(lang, box(`<p>${esc(one(d.t))}</p>${shuffle([button(d.A[0], 'accept', n), button(r.text, 'reject', n)]).join('')}`)));
}
// A notice whose only button is a real "accept" or "ok": nothing to press.
for (const r of csv.filter((x) => (x.label === 'accept' || x.label === 'acknowledge') && x.sites >= 4)) {
  const lang = guess(r.text), d = LANGS[lang];
  write('acceptonly', lang, `real text: ${r.text}`, page(lang, box(`<p>${esc(one(d.t))}</p>${button(r.text, 'accept', n)}`)));
}
console.log(`${n} cases in ${out}`, count);

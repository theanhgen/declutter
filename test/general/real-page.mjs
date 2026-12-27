// Turns one line of real/*.jsonl back into a page: the box at its place, inside empty copies of what it sat in, over some
// text. Shadow roots and frames are made again. Pressing a button does what its label says (labels: see real.mjs).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

// In the page. Positions are the recorded ones; what stood in the flow is placed without a z-index, so it does not pass
// for something laid over the page. Links inside a sentence stay in the sentence.
function build(data) {
  const { box, label } = data;
  const w = window, top = w.top;
  w.__log = [];
  const say = (what, text) => { w.__log.push([what, String(text).slice(0, 60)]); };
  const norm = (s) => String(s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
  const all = (r) => [...r.querySelectorAll('*')];
  const rectOf = (el) => { const m = /^(-?[\d.]+),(-?[\d.]+),([\d.]+),([\d.]+)$/.exec(el.getAttribute('data-r') ?? ''); return m && m.slice(1).map(Number); };
  const place = (root, base) => {
    for (const el of [root, ...all(root)]) {
      const r = el.getAttribute('data-r');
      if (r === 'hidden') { el.style.display = 'none'; continue; }
      const own = rectOf(el);
      if (!own) continue;
      const pos = el.getAttribute('data-pos') || 'static';
      const inText = el !== root && pos === 'static' && el.matches('a,span,b,strong,label') && own[3] < 60
        && [...el.parentNode.childNodes].some((n) => n.nodeType === 3 && n.data.trim().length > 12);
      if (inText) continue;
      let up = el.parentElement, from = base;
      for (; up && el !== root; up = up.parentElement) { const p = up.style.position && rectOf(up); if (p) { from = p; break; } if (up === root) break; }
      const fixed = pos === 'fixed' || (el === root && pos === 'sticky');
      Object.assign(el.style, { position: fixed ? 'fixed' : 'absolute', boxSizing: 'border-box', margin: '0', padding: '0', width: `${own[2]}px`, height: `${own[3]}px`,
        left: `${own[0] - (fixed ? 0 : from[0])}px`, top: `${own[1] - (fixed ? 0 : from[1])}px`, zIndex: el.matches('button,a,input,[role=button]') ? '1' : '' });
    }
  };
  const put = (which, home) => {
    const t = document.createElement('template');
    t.innerHTML = which.html;
    const el = [...t.content.children].find((e) => e.tagName !== 'STYLE') ?? t.content.firstElementChild;
    const r = (which.style?.rect ?? '0,0,1400,900').split(',').map(Number);
    if (!rectOf(el)) el.setAttribute('data-r', r.join(','));
    if (!el.getAttribute('data-pos')) el.setAttribute('data-pos', which.style?.position ?? 'fixed');
    if (el.getAttribute('data-r') === 'hidden') el.setAttribute('data-r', r.join(','));
    if (el.tagName === 'BODY' || !el.tagName) return null;
    home.append(...t.content.childNodes);
    place(el, home.__base ?? [0, 0]);
    const z = Number(which.style?.z);
    if (z || el.style.position === 'fixed') el.style.zIndex = String(Math.min(z || 1, 2147483000));
    el.style.background = '#fff';
    return el;
  };
  let home = document.body;
  if (!data.framed) {
    for (const a of [...(box.ancestors ?? [])].reverse()) {
      const m = /^([a-z0-9-]+)(#[^\s.]+)?((?:\.\S+)?) (\w+) (-?[\d.]+),(-?[\d.]+),([\d.]+),([\d.]+)/.exec(a);
      if (!m || /^(body|html)$/.test(m[1])) continue;
      const el = document.createElement(m[1] === 'form' ? 'div' : m[1]);
      if (m[1] === 'dialog') { el.setAttribute('open', ''); el.style.cssText = 'border:0;padding:0;margin:0'; }
      if (m[2]) el.id = m[2].slice(1);
      if (m[3]) el.className = m[3].slice(1).split('.').join(' ');
      if (/fixed|absolute|sticky/.test(m[4])) {
        const b = home.__base ?? [0, 0];
        Object.assign(el.style, { position: m[4] === 'fixed' ? 'fixed' : 'absolute', left: `${m[5] - (m[4] === 'fixed' ? 0 : b[0])}px`, top: `${m[6] - (m[4] === 'fixed' ? 0 : b[1])}px`, width: `${m[7]}px`, height: `${m[8]}px` });
        el.__base = [Number(m[5]), Number(m[6])];
      } else el.__base = home.__base;
      home.append(el);
      home = el;
    }
    if (box.where === 'shadow') {
      const host = home === document.body ? document.body.appendChild(document.createElement('div')) : home;
      const base = host.__base;
      home = host.attachShadow({ mode: 'open' });
      home.__base = base;
    }
  }
  let now = put(box, home), layer = 1;
  w.__there = () => !!now?.isConnected;
  const kindOf = (texts, l) => {
    const has = (list) => (list ?? []).some((x) => texts.includes(norm(x)));
    if (l === 2) return has(label.second?.refuse) ? 'refuse' : has(label.second?.save) ? 'save' : 'other';
    return has(label.refuse) ? 'refuse' : has(label.save) ? 'save' : has(label.choices) ? 'choices' : 'other';
  };
  // Switches still on when the choices are saved. One is allowed: the necessary ones, often drawn as a switch.
  const on = () => {
    const box2 = now, opts = all(box2).filter((e) => e.matches('input[type=checkbox],[role=switch],[role=checkbox]') && !e.disabled && e.getAttribute('aria-disabled') !== 'true' && e.checkVisibility());
    return opts.filter((e) => (e.matches('input') ? e.checked : e.getAttribute('aria-checked') === 'true')).length;
  };
  w.addEventListener('click', (ev) => {
    const path = ev.composedPath().filter((e) => e.nodeType === 1);
    if (!now || !path.includes(now)) { if (path[0]?.closest?.('a,button')) say('page', path[0].textContent); return; }
    const inside = path.slice(0, path.indexOf(now));
    if (inside.some((e) => e.matches('a'))) ev.preventDefault();
    const toggle = inside.slice(0, 4).find((e) => e.matches('input[type=checkbox],input[type=radio],[role=switch],[role=checkbox],label'));
    if (toggle) {
      if (toggle.getAttribute('aria-checked')) toggle.setAttribute('aria-checked', String(toggle.getAttribute('aria-checked') !== 'true'));
      w.__toggles = (w.__toggles ?? 0) + 1;
      return;
    }
    const control = inside.find((e) => e.matches('button,a,[role=button],input')) ?? inside[0] ?? now;
    let texts = [], kind = 'other';
    for (const e of [control, ...inside.slice(inside.indexOf(control) + 1, inside.indexOf(control) + 3)]) {
      texts = [e.innerText, e.textContent, e.value, e.getAttribute('aria-label'), e.getAttribute('title')].map(norm).filter(Boolean);
      kind = kindOf(texts, layer);
      if (kind !== 'other') break;
    }
    const name = [control.innerText, control.getAttribute('aria-label'), control.value, control.className].find((t) => String(t ?? '').trim()) ?? '?';
    if (kind === 'save' && on() > 1) kind = 'saved with switches on';
    say(kind, name);
    if (kind === 'choices') {
      if (box.second?.html && layer === 1) { now.remove(); layer = 2; now = put(box.second, home); }
      return;
    }
    now.remove();
  }, true);
}

const words = '<p>Text of the page, about the weather, sport and culture. More text of the page.</p>'.repeat(30);
const doc = (lang, body, data) => `<!doctype html><html lang="${esc(lang || 'en')}"><head><meta charset="utf-8"><title>page</title></head><body style="margin:0">${body}<script>(${build})(${json(data)})</script></body></html>`;
// A shop's front page (label.busy): the screen full of tiles, each a few boxes deep and with buttons.
const tiles = `<div style="display:grid;grid-template-columns:repeat(12,1fr);gap:4px">${Array.from({ length: 144 }, (_, i) => `<div><div><div><div style="height:70px"><a href="#${i}">Lamp number ${i}</a> <button>Show lamp ${i}</button></div></div></div></div>`).join('')}</div>`;
export function pageOf(box, label, inner = false) {
  if (inner) return doc(box.lang, '', { box, label, framed: true });
  const text = label?.busy ? `<header><h1>Shop</h1></header>${tiles}` : `<header><h1>News</h1></header><main>${words}</main>`;
  if (box.where === 'frame') return `<!doctype html><html lang="${esc(box.lang || 'en')}"><head><meta charset="utf-8"><title>page</title></head><body style="margin:0">${text}<iframe title="consent" src="/${box.id}.inner.html" style="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:9999"></iframe></body></html>`;
  return doc(box.lang, text, { box, label });
}

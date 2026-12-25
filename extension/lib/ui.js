// Text only ever goes in as text: what a page said is never read as HTML.
export const $ = (id) => document.getElementById(id);
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k === 'class' ? e.className = v : k.startsWith('on') ? e.addEventListener(k.slice(2), v) : v === false || v == null ? 0 : v === true ? e.setAttribute(k, '') : e.setAttribute(k, v);
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
}
export const p = (text, cls) => el('p', { class: cls }, text);
export const row = (label, state, onclick, cls = '') => el(onclick ? 'button' : 'div', { class: `row ${cls}`, onclick, type: onclick ? 'button' : null }, el('span', { class: 'label' }, label), state != null && el('span', { class: 'state' }, state));
export const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).toLowerCase();
export function save(name, type, data) {
  const a = el('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

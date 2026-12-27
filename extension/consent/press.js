// A press on a link like <a href="javascript:refuse()">: made from a content script, the browser applies the extension's own
// content policy to it and does nothing. The background presses it in the page's world instead.
const api = globalThis.browser ?? globalThis.chrome;
// OneTrust's groups as they are before an answer, for the look at what was stored (outcome.js).
export const groupsNow = () => { try { return document.cookie.match(/(?:^|; )OptanonConsent=([^;]*)/)?.[1] ?? ''; } catch { return ''; } };
export const isScriptLink = (el) => { const href = el?.closest?.('a[href]')?.getAttribute('href') ?? ''; return /^\s*javascript:/i.test(href) && !/^\s*javascript:\s*(?:void\s*\(?\s*0?\s*\)?|false|undefined)?\s*;?\s*$/i.test(href); };
export async function pressLink(el) {
  const mark = Math.random().toString(36).slice(2);
  el.setAttribute('data-declutter-press', mark);
  const done = await api.runtime.sendMessage({ type: 'pressInPage', mark }).catch(() => false);
  if (!done) { el.removeAttribute('data-declutter-press'); el.click(); }
}
// The words of a button that has none in the page: drawn by its style, content: attr(default) (e-latts.lv). Not an icon font's sign.
export function drawnText(el) {
  let text = '';
  for (const e of [el, ...el.querySelectorAll?.('*') ?? []].slice(0, 12)) for (const side of ['::before', '::after']) {
    const c = getComputedStyle(e, side);
    if (c.display === 'none' || c.visibility !== 'visible' || !/^"/.test(c.content)) continue;
    text += ` ${[...c.content.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1')).join('')}`;
  }
  return /\p{L}{2}/u.test(text) ? text.trim() : '';
}

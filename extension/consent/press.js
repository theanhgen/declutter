// A press on a link like <a href="javascript:refuse()">: made from a content script, the browser applies the extension's own
// content policy to it and does nothing. The background presses it in the page's world instead.
const api = globalThis.browser ?? globalThis.chrome;
export const isScriptLink = (el) => { const href = el?.closest?.('a[href]')?.getAttribute('href') ?? ''; return /^\s*javascript:/i.test(href) && !/^\s*javascript:\s*(?:void\s*\(?\s*0?\s*\)?|false|undefined)?\s*;?\s*$/i.test(href); };
export async function pressLink(el) {
  const mark = Math.random().toString(36).slice(2);
  el.setAttribute('data-declutter-press', mark);
  const done = await api.runtime.sendMessage({ type: 'pressInPage', mark }).catch(() => false);
  if (!done) { el.removeAttribute('data-declutter-press'); el.click(); }
}

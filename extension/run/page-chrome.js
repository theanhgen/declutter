// The browser side of the engine: one tab, looked at and pressed through scripting.executeScript.
const api = globalThis.browser ?? globalThis.chrome;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function tabPage(tabId) {
  // null while the page is loading or may not be read.
  const call = async (m, ...args) => {
    try {
      await api.scripting.executeScript({ target: { tabId }, files: ['page/page.js'] });
      const [r] = await api.scripting.executeScript({ target: { tabId }, func: (name, a) => globalThis.__leave[name](...a), args: [m, args] });
      return r?.result ?? null;
    } catch { return null; }
  };
  const tab = () => api.tabs.get(tabId);
  return {
    url: async () => (await tab()).url ?? '',
    async look() { return (await tab()).status === 'complete' ? call('look') : null; },
    async goto(url) {
      await api.tabs.update(tabId, { url });
      for (let i = 0; i < 60; i++) { await sleep(150); const t = await tab(); if (t.status === 'complete' && !t.pendingUrl) return; }
    },
    async find(t, choice) {
      if (choice) return { choice: await call('hasChoice', t) };
      return (await call('find', t)) ?? { none: true };
    },
    // A press that opens a new page can end the script before it answers; that is a press, not an error.
    press: async (t, seen, url) => (await call('press', t, seen, url)) ?? { ok: true },
    fill: (t, v) => call('fill', t, v),
    choose: (t) => call('choose', t),
    unmark: () => call('unmark'),
    async proof(v, said) {
      const p = { at: new Date().toISOString(), url: v.url, title: v.title, said: said ?? '', text: v.text, shot: null, shotNote: '' };
      await call('unmark');
      Object.assign(p, await shoot(tabId));
      return p;
    },
  };
}

// A picture is only taken when the tab in front is the right one, before and after: never of another tab.
export async function shoot(tabId) {
  try {
    const front = async () => { const t = await api.tabs.get(tabId); return t.active ? t : null; };
    const t = await front();
    if (!t) return { shot: null, shotNote: 'the page was not in front' };
    const shot = await api.tabs.captureVisibleTab(t.windowId, { format: 'jpeg', quality: 72 });
    const u = await front();
    if (!u || u.url !== t.url) return { shot: null, shotNote: 'the page changed while the picture was taken' };
    return { shot, shotNote: '' };
  } catch { return { shot: null, shotNote: 'the browser allows a picture only from the toolbar button: open leave there and press "add a picture"' }; }
}

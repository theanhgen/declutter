// Runs in every frame of the page (page.evaluate): is something that asks about cookies visible, and what can one press?
// Independent of the extension, so it can judge any of them (compare.mjs).
export function probe(words) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = Object.fromEntries(Object.entries(words).map(([k, list]) => [k, new RegExp(`(^|[^\\p{L}])(${list.map(esc).join('|')})`, 'iu')]));
  const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
  const all = [];
  const walk = (root) => { for (const e of root.querySelectorAll('*')) { all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } };
  if (document.body) walk(document);
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 20 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  // In a frame of its own (Sourcepoint, consentmanager) the whole document is the banner.
  const framed = window !== window.top;
  const box = all.find((e) => {
    if (/^(HTML|HEAD|SCRIPT|STYLE|HEADER|NAV|FOOTER)$/.test(e.tagName) || (!framed && e.closest('header, nav, footer'))) return false;
    if (framed ? e !== document.body : !(/^(fixed|sticky)$/.test(getComputedStyle(e).position) || e.matches('dialog[open], [role=dialog], [role=alertdialog], [aria-modal=true]'))) return false;
    const text = clean(e.innerText);
    return text.length >= 40 && text.length < 6000 && shown(e) && re.cookie.test(text) && !!e.querySelector('button, a, [role=button], input[type=button], input[type=submit]');
  });
  // A selector that should survive the next deploy: an id, a data attribute or a readable class; not a hash.
  const steady = (s) => !!s && s.length < 60 && !/\d{3,}|__[\w-]{5}$|^(css|sc|jsx|svelte|emotion|chakra|mui)-|^[a-z]{1,3}$/i.test(s) && !/(?=.*\d)(?=.*[A-Z])[A-Za-z0-9_-]{6,}/.test(s);
  const own = (e) => {
    if (steady(e.id)) return `#${CSS.escape(e.id)}`;
    for (const a of ['data-testid', 'data-test', 'data-cy', 'data-qa', 'data-role', 'data-action', 'name']) { const v = e.getAttribute(a); if (steady(v)) return `[${a}="${CSS.escape(v)}"]`; }
    const c = [...e.classList].filter(steady).slice(0, 2);
    return c.length ? `${e.tagName.toLowerCase()}${c.map((x) => `.${CSS.escape(x)}`).join('')}` : null;
  };
  const only = (sel) => { try { return document.querySelectorAll(sel).length === 1; } catch { return false; } };
  const boxSel = box && !framed ? own(box) : null;
  const buttonSel = (b) => {
    const s = own(b);
    if (s && only(s)) return s;
    if (s && boxSel && only(`${boxSel} ${s}`)) return `${boxSel} ${s}`;
    const text = clean(b.innerText || b.value);
    return text && text.length < 60 && !/["']/.test(text) ? `xpath///${b.tagName.toLowerCase()}[normalize-space(.)="${text}"]` : null;
  };
  // "Reject and pay" is the way to the till, not a refusal.
  const kind = (t) => (re.refuse.test(t) && re.pay.test(t) ? 'pay' : re.refuse.test(t) ? 'refuse' : re.settings.test(t) ? 'settings' : re.pay.test(t) ? 'pay' : re.accept.test(t) || /^ok(ay)?[.!]?$/i.test(t) ? 'accept' : 'other');
  const buttons = [];
  if (box) {
    const inner = []; const deep = (r) => { for (const e of r.querySelectorAll('*')) { inner.push(e); if (e.shadowRoot) deep(e.shadowRoot); } }; deep(box);
    for (const b of inner.filter((e) => e.matches('button, a, [role=button], input[type=button], input[type=submit]'))) {
      const text = clean(b.innerText || b.value || b.getAttribute('aria-label')).slice(0, 80);
      if (text && b.checkVisibility()) buttons.push({ text, kind: kind(text), selector: b.getRootNode() === document ? buttonSel(b) : null });
    }
  }
  const has = (k) => { try { return typeof window[k] !== 'undefined'; } catch { return false; } };
  const cmps = { Cookiebot: 'Cookiebot', OneTrust: 'OneTrust', Didomi: 'Didomi', CookieConsent: 'CookieConsent', Usercentrics: 'UC_UI', tarteaucitron: 'tarteaucitron', klaro: 'klaro', CookieYes: 'getCkyConsent', consentmanager: 'cmp_id', Complianz: 'complianz', iubenda: '_iub', FundingChoices: 'googlefc', Axeptio: '_axcb', Sourcepoint: '_sp_' };
  return { framed, title: document.title.slice(0, 80), textLength: document.body?.innerText.length ?? 0,
    cmps: Object.entries(cmps).filter(([, k]) => has(k)).map(([n]) => n),
    box: box ? { selector: framed ? null : boxSel, unique: !!boxSel && only(boxSel), text: clean(box.innerText).slice(0, 200), shadow: box.getRootNode() !== document, buttons: buttons.slice(0, 15) } : null };
}

// The IAB consent record, where a site has one: what it now thinks the person said.
export const tcf = () => new Promise((resolve) => {
  if (typeof window.__tcfapi !== 'function') return resolve(null);
  const stop = setTimeout(() => resolve({ status: 'timeout' }), 3000);
  try {
    window.__tcfapi('getTCData', 2, (d, ok) => {
      clearTimeout(stop);
      const on = Object.values(d?.purpose?.consents ?? {}).filter(Boolean).length;
      resolve(ok && d ? { status: d.eventStatus, purposes: on } : { status: 'none' });
    });
  } catch { clearTimeout(stop); resolve({ status: 'error' }); }
});

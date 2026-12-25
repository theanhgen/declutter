// Runs in every frame of the audited page. Finds a visible consent banner the way a person would: a box with consent
// wording and at least one answer button. Knows nothing about particular consent tools.
(() => {
  if (window.__rpFind) return;
  const W = Object.fromEntries(Object.entries(__RP_WORDS__).map(([k, v]) => [k, new RegExp(v, 'iu')]));
  const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/đ/g, 'd').replace(/ı/g, 'i').replace(/æ/g, 'ae').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
  const kind = (text) => {
    const t = fold(text);
    if (!t || t.length > 90) return 'other';
    if (W.PAY.test(t)) return 'pay';
    if (/\b(newsletter|e-?mail|cart|kosik)\b/.test(t)) return 'other';
    if (W.REJECT.test(t)) return 'reject';
    if (W.SAVE.test(t)) return 'save';
    if (W.SETTINGS.test(t)) return 'settings';
    if (W.ACCEPT.test(t)) return 'accept';
    return 'other';
  };
  const parent = (e) => e.parentElement ?? (e.getRootNode() instanceof ShadowRoot ? e.getRootNode().host : null);
  const seen = (e, partly = false) => {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    if (!partly && (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth)) return false;
    for (let x = e; x; x = parent(x)) {
      const cs = getComputedStyle(x);
      if (cs.display === 'none' || Number(cs.opacity) < 0.05) return false;
      if (x === e && (cs.visibility === 'hidden' || cs.visibility === 'collapse')) return false;
    }
    return true;
  };
  const walk = function* (root) {
    const all = root.querySelectorAll('*');
    for (const e of all) { yield e; if (e.shadowRoot) yield* walk(e.shadowRoot); }
  };
  const BUTTON = 'button, a, [role="button"], input[type="button"], input[type="submit"], [onclick], [class*="btn" i], [class*="button" i], [data-role], span[tabindex], div[tabindex]';
  // A bare "x" or icon says nothing; its label for screen readers does.
  const label = (e) => { const t = (e.innerText || e.value || '').trim(); const spoken = e.getAttribute('aria-label') || e.title || ''; return ((/\p{L}{2}/u.test(t) ? t : spoken || t || e.textContent) ?? '').trim().replace(/\s+/g, ' '); };
  const textOf = (e) => (e.innerText ?? e.textContent ?? '') + [...e.querySelectorAll('*')].filter((x) => x.shadowRoot).map((x) => x.shadowRoot.textContent).join(' ');
  const overlay = (e) => {
    for (let x = e, i = 0; x && i < 12; x = parent(x), i++) {
      const cs = getComputedStyle(x);
      if (cs.position === 'fixed' || cs.position === 'sticky') return true;
      if (cs.position === 'absolute' && Number(cs.zIndex) > 50) return true;
      if (x.matches('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')) return true;
    }
    return false;
  };

  const find = ({ offscreen = false } = {}) => {
    const buttons = [];
    if (!document.body) return { banner: null };
    for (const e of walk(document.body)) {
      if (!e.matches(BUTTON)) continue;
      const text = label(e);
      if (!text || text.length > 90) continue;
      const k = kind(text);
      if (k === 'other' || !seen(e, offscreen)) continue;
      // The innermost element carrying the words is the button; drop wrappers around it.
      buttons.push({ e, text, kind: k });
    }
    const inner = buttons.filter((b) => !buttons.some((o) => o !== b && b.e.contains(o.e) && o.kind === b.kind));
    const boxes = new Map();
    const framed = window !== top;
    for (const b of inner) {
      if (!['accept', 'reject', 'settings', 'save', 'pay'].includes(b.kind)) continue;
      let box = null;
      for (let x = parent(b.e), i = 0; x && i < 14; x = parent(x), i++) {
        if (x === document.documentElement) break;
        const t = fold(textOf(x));
        if (t.length > 9000 && !framed) break;
        if (t.length >= 30 && W.CONSENT_TEXT.test(t)) { box = x; break; }
      }
      if (box) boxes.set(b, box);
    }
    // One banner = the smallest box holding most of the answer buttons.
    let best = null;
    for (const box of new Set(boxes.values())) {
      let full = box;
      // Buttons often sit beside the text: widen while the parent is still a small consent box with more buttons.
      for (let x = parent(box), i = 0; x && x !== document.documentElement && x !== document.body && i < 5; x = parent(x), i++) {
        const n = (el) => inner.filter((b) => el.contains(b.e) || el.shadowRoot?.contains(b.e)).length;
        if (textOf(x).length > 9000 && !framed) break;
        if (n(x) > n(full)) full = x;
      }
      const own = inner.filter((b) => full.contains(b.e));
      const kinds = new Set(own.map((b) => b.kind));
      const over = overlay(full);
      const answers = kinds.has('accept') || kinds.has('reject') || kinds.has('save');
      if (!answers) continue;
      const t = fold(textOf(full));
      // A box in the normal page flow (an article, a footer) counts only when it offers a real choice about cookies.
      const cookieWords = /cookie|consent|souhlas|suhlas|einwillig|consentement|zgod|samty|toestemm|traceurs|kakor|evast|sutik|kolacic|piskot|бисквит|куки/u.test(t);
      if (!over && !(framed && cookieWords) && !(cookieWords && kinds.has('accept') && (kinds.has('reject') || kinds.has('settings')) && t.length < 2500)) continue;
      if (/^(footer|nav|header)$/i.test(full.tagName) && !over) continue;
      const score = (over ? 4 : 0) + (cookieWords ? 3 : 0) + (kinds.has('accept') ? 2 : 0) + (kinds.has('reject') ? 2 : 0) + (kinds.has('settings') ? 1 : 0) - Math.min(3, t.length / 3000);
      if (score >= 6 && (!best || score > best.score)) best = { score, full, own, t, over };
    }
    if (!best) { window.__rpFind.buttons = []; window.__rpFind.box = null; return { banner: null }; }
    window.__rpFind.buttons = best.own.map((b) => b.e);
    window.__rpFind.box = best.full;
    return {
      banner: {
        text: textOf(best.full).replace(/\s+/g, ' ').trim().slice(0, 600), overlay: best.over, score: best.score,
        id: `${best.full.tagName.toLowerCase()}${best.full.id ? `#${best.full.id}` : ''}${typeof best.full.className === 'string' && best.full.className ? `.${best.full.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`,
        price: W.PRICE.test(best.t),
        buttons: best.own.map((b, i) => { const r = b.e.getBoundingClientRect(); return { i, text: b.text, kind: b.kind, area: Math.round(r.width * r.height), link: b.e.tagName === 'A' && /^https?:/.test(b.e.href) && !b.e.getAttribute('href').startsWith('#') && b.e.pathname !== location.pathname }; }),
      },
    };
  };
  // Second layer: every switch in the box that is on and can be changed.
  const switches = () => {
    const box = window.__rpFind.box ?? document.body;
    const on = [];
    for (const e of walk(box)) {
      if (e.matches('input[type="checkbox"]:checked:not(:disabled)')) on.push(e);
      else if (e.matches('[role="switch"][aria-checked="true"]:not([aria-disabled="true"]):not(:disabled), [role="checkbox"][aria-checked="true"]:not([aria-disabled="true"])')) on.push(e);
    }
    window.__rpFind.switches = on;
    return on.length;
  };
  Object.defineProperty(window, '__rpFind', { value: { find, countSwitches: switches, buttons: [], box: null, switches: [] }, enumerable: false });

  // Every click, with the words on it: the proof of what was pressed.
  addEventListener('click', (ev) => {
    const path = ev.composedPath?.() ?? [ev.target];
    const e = path.find((x) => x instanceof Element && x.matches(BUTTON)) ?? path[0];
    if (!(e instanceof Element)) return;
    window.__rpClicked?.({ at: Date.now(), text: label(e).slice(0, 90), kind: kind(label(e)), trusted: ev.isTrusted, id: e.id || '', cls: String(e.className?.baseVal ?? e.className ?? '').slice(0, 80) });
  }, true);
})();

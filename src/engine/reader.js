// Bundled into vendor/reader.js. Puts declutter's reader (which box is a cookie banner, what its buttons do, which
// switches are on) beside our own finder in every frame. It presses nothing except switches, and only in off().
import { allOff, classify, controls, decide, labelOf, read, toggles } from '../../vendor/declutter/general/general-decide.js';
import { candidates, floating, onScreen, parentOf, textOf } from '../../vendor/declutter/general/general-find.js';
import { COOKIE, PRIVACY, norm } from '../../vendor/declutter/general/general-text.js';
import { DEVICE, PURPOSES, TRACK } from '../../vendor/declutter/general/general-words.js';

if (!window.__rpRead) {
  const answers = ['accept', 'reject', 'nec', 'no', 'settings', 'save', 'pay'];
  const topic = (t) => COOKIE.test(t) || PRIVACY.test(t) && (DEVICE.test(t) || TRACK.test(t) || PURPOSES[0].test(t) || PURPOSES[1].test(t));
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`;
  const about = (r) => r.why === 'wall' || r.why === 'price' || r.score >= 0;
  // Laid over the page, or a notice of its own at the edge of it. An example banner inside an article is content.
  const over = (el) => { for (let x = el; x && x !== document.body; x = parentOf(x)) if (floating(x)) return true; return false; };
  const CONTENT = 'article,[role=article],main,[role=main],figure,pre,code,blockquote,footer,section[class*=content i]';
  const inside = (el) => { for (let x = el; x; x = parentOf(x)) if (x.matches?.(CONTENT)) return true; return false; };
  const notice = (el) => window !== top || over(el) || !inside(el);
  let from = null;

  // Everything on the page that could be asking about cookies, whether or not we know how to answer it.
  const asking = () => {
    const out = [];
    for (const c of candidates()) {
      if (/^(nav|header)$/i.test(c.el.tagName) || !notice(c.el)) continue;
      const t = norm(textOf(c.el)); if (!topic(t)) continue;
      const r = read(c.el, { isNamed: c.named, plain: c.plain });
      if (!about(r) || !r.buttons?.length) continue;
      const kinds = r.buttons.filter((b) => !b.leaves).map((b) => b.kind);
      // In the page's own flow only a real question counts, not a line with a link.
      if (c.floats || c.named && kinds.length ? kinds.some((k) => k !== 'other') || c.floats : kinds.includes('accept') && kinds.some((k) => ['reject', 'nec', 'no', 'settings', 'save'].includes(k))) out.push({ c, r });
    }
    return out;
  };
  const describe = (box, chosen, layer) => {
    const list = controls(box).filter((b) => answers.includes(b.kind) || b.el === chosen?.el);
    if (chosen && !list.some((b) => b.el === chosen.el)) list.push({ el: chosen.el, label: chosen.label, kind: 'close' });
    api.els = list.map((b) => b.el); api.box = box;
    const text = textOf(box, layer);
    return {
      id: name(box), text: text.replace(/\s+/g, ' ').trim().slice(0, 600), score: 0, overlay: true, price: false,
      buttons: list.map((b, i) => {
        const r = b.el.getBoundingClientRect(); const mine = b.el === chosen?.el;
        // "No" and a bare "necessary" count as a refusal only where decide() says so.
        const kind = mine ? chosen.act : ['nec', 'no'].includes(b.kind) ? 'maybe' : b.kind;
        return { i, from: 'reader', chosen: mine || undefined, text: (b.label || 'the closing cross').slice(0, 90), said: b.kind, kind, area: Math.round(r.width * r.height), link: Boolean(b.leaves) };
      }),
    };
  };
  // "If you close this, only the necessary ones are used": the cross is the refusal, however it is drawn.
  const cross = ({ r }) => {
    if (!r.closing || !r.about || r.score < 5) return null;
    const small = (el) => { const b = el.getBoundingClientRect(); return b.width > 3 && b.height > 3 && b.width < 70 && b.height < 70 && onScreen(el); };
    const isCross = (el) => classify(labelOf(el)) === 'close' || !labelOf(el) && /(^|[-_ ])(close|dismiss|cross)/i.test(`${el.getAttribute('class') ?? ''} ${el.id}`);
    const all = r.all.filter((el) => small(el) && isCross(el) && getComputedStyle(el).cursor === 'pointer');
    const outer = all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
    return outer.length === 1 ? { act: 'reject', el: outer[0], label: labelOf(outer[0]) || 'the closing cross', box: r.box, score: r.score } : null;
  };
  const api = {
    els: [], box: null,
    look({ layer = 1 } = {}) {
      // A settings layer in a frame of its own, or behind a banner only our finder saw: it opened after our press.
      const d = decide(layer, layer === 2 ? from ?? window.__rpFind?.box ?? document.body : null);
      if (d.act && (layer === 2 || notice(d.box))) { const banner = { ...describe(d.box, d, layer), score: 10 + d.score, act: d.act }; if (layer === 1) from = d.box; return { act: d.act, banner }; }
      if (layer === 2 || (d.act && !notice(d.box) && !asking().length)) return { act: null, why: d.act ? 'page content' : d.why };
      const seen = asking().sort((a, b) => b.r.score - a.r.score);
      const x = d.why === 'wall' ? null : seen.map(cross).find(Boolean);
      if (x) { from = x.box; return { act: 'reject', banner: { ...describe(x.box, x, 1), score: 10 + x.score, act: 'reject' } }; }
      const wall = seen.find((x) => x.r.why === 'wall' || x.r.why === 'price');
      const best = wall ?? seen[0];
      if (!best) return { act: null, why: d.why, asks: false };
      from = best.c.el;
      return { act: null, why: d.why, asks: true, wall: wall ? wall.r.why : null, banner: { ...describe(best.c.el, null, 1), score: Math.max(1, best.r.score), overlay: Boolean(best.c.floats) } };
    },
    // A second opinion on what our own finder saw: each label, and whether the box is about something else.
    check(texts) {
      const box = window.__rpFind?.box; const r = box ? read(box) : null;
      return { kinds: texts.map((t) => classify(t)), other: box && !notice(box) ? 'page content' : r && r.score < 0 && !['wall', 'price', 'form', 'cookies come last'].includes(r.why) ? r.why : null, wall: r && ['wall', 'price'].includes(r.why) ? r.why : null };
    },
    /** Second layer: every optional switch off. 'off' | 'unsure' */
    off: () => { const box = api.box; if (!box) return { ok: false, why: 'no box' }; const n = toggles(box).on; const ok = allOff(box); return { ok, turned: n, count: toggles(box).count }; },
    // Still the same refusal right before the press?
    same: (i) => { const el = api.els[i]; return Boolean(el?.isConnected) && !['accept', 'pay'].includes(classify(labelOf(el))); },
    saveAfter: () => { const box = api.box; if (!box?.isConnected) return -1; const s = toggles(box); if (s.unsure || !s.count || s.on) return -1; const b = controls(box).find((x) => x.kind === 'save' && !x.leaves); if (!b) return -1; api.els.push(b.el); return api.els.length - 1; },
  };
  Object.defineProperty(window, '__rpRead', { value: api, enumerable: false });
}

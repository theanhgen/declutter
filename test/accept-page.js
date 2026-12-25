// Runs inside the made-up pages of test/accept-rules.mjs. Builds a banner that a rule's selectors match, with every
// button either side of the rule knows about, and answers clicks the way a site would: only the accept button
// accepts. Which button that is, is decided here, from the button's own name (roleOf), not from what was run.
/* eslint-disable no-undef */
window.buildBanner = (spec) => {
  const problems = [];
  const parts = new Set(); // top-level pieces of the banner, hidden or removed when it is answered
  const buttons = []; // { el, sel, role }
  const before = { html: [...document.documentElement.attributes].map((a) => [a.name, a.value]), body: [...document.body.attributes].map((a) => [a.name, a.value]) };
  let banner = null; // where a selector with no place of its own goes

  // ---- CSS selectors -> elements ----
  const split = (s, sep) => { // top-level split, outside (), [] and quotes
    const out = ['']; let depth = 0, q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') { out[out.length - 1] += c + s[++i]; continue; }
      if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c;
      else if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--;
      else if (c === sep && !depth) { out.push(''); continue; }
      out[out.length - 1] += c;
    }
    return out.map((x) => x.trim()).filter(Boolean);
  };
  const unescape = (s) => s.replace(/\\([0-9a-f]{1,6}) ?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, '$1');
  function compounds(sel) { // 'a > b.c' -> [{ comb: '', text: 'a' }, { comb: '>', text: 'b.c' }]
    const out = []; let cur = '', comb = '', depth = 0, q = '';
    const push = () => { if (cur) { out.push({ comb, text: cur }); cur = ''; comb = ' '; } };
    for (let i = 0; i < sel.length; i++) {
      const c = sel[i];
      if (c === '\\') { cur += c + sel[++i]; continue; }
      if (q) { cur += c; if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") { q = c; cur += c; continue; }
      if (c === '(' || c === '[') depth++; if (c === ')' || c === ']') depth--;
      if (!depth && /\s/.test(c)) { push(); continue; }
      if (!depth && /[>+~]/.test(c)) { push(); comb = c; continue; }
      cur += c;
    }
    push();
    return out;
  }
  function simple(text) { // one compound -> { tag, id, classes, attrs, pseudos }
    const o = { tag: '', id: '', classes: [], attrs: [], pseudos: [] };
    const ident = String.raw`(?:\\[0-9a-fA-F]{1,6} ?|\\.|[\w-]|[^\x00-\x7f])+`;
    let s = text;
    while (s) {
      let m;
      if ((m = s.match(new RegExp(`^(\\*|${ident})`)))) o.tag = m[1] === '*' ? '' : unescape(m[1]);
      else if ((m = s.match(new RegExp(`^#(${ident})`)))) o.id = unescape(m[1]);
      else if ((m = s.match(new RegExp(`^\\.(${ident})`)))) o.classes.push(unescape(m[1]));
      else if ((m = s.match(/^\[\s*([\w:@\\-]+)\s*(?:([~|^$*]?=)\s*("(?:\\.|[^"])*"|'(?:\\.|[^'])*'|[^\]\s]+)\s*([is])?\s*)?\]/))) {
        o.attrs.push({ name: unescape(m[1]), op: m[2] ?? '', value: unescape((m[3] ?? '').replace(/^(["'])([\s\S]*)\1$/, '$2')) });
      } else if ((m = s.match(/^::?[a-z-]+/))) {
        let len = m[0].length, arg = '';
        if (s[len] === '(') {
          let depth = 0, q = '', i = len;
          for (; i < s.length; i++) {
            if (q) { if (s[i] === q) q = ''; continue; }
            if (/["']/.test(s[i])) q = s[i]; else if (s[i] === '(') depth++; else if (s[i] === ')' && !--depth) break;
          }
          arg = s.slice(len + 1, i); len = i + 1;
        }
        o.pseudos.push({ name: m[0].replace(/^:+/, ''), arg: arg.trim() });
        m = [s.slice(0, len)];
      } else throw new Error(`cannot parse ${text}`);
      s = s.slice(m[0].length);
    }
    return o;
  }
  function merge(o) { // :is(x, y) / :where(): take the first alternative's own requirements
    for (const p of o.pseudos.filter((x) => /^(is|where)$/.test(x.name))) {
      const inner = compounds(split(p.arg, ',')[0]);
      const m = simple(inner[inner.length - 1].text);
      o.tag ||= m.tag; o.id ||= m.id;
      o.classes.push(...m.classes); o.attrs.push(...m.attrs); o.pseudos.push(...m.pseudos);
    }
    return o;
  }
  function dress(el, o) {
    if (o.id) el.id = o.id;
    const byName = {};
    for (const a of o.attrs) (byName[a.name] ??= []).push(a);
    if (o.classes.length) byName.class ??= [];
    for (const [name, list] of Object.entries(byName)) {
      const has = el.getAttribute(name);
      const pick = (ops) => list.filter((a) => ops.includes(a.op)).map((a) => a.value);
      const exact = pick(['=']);
      const value = exact.length ? exact[0]
        : [...pick(['^=', '|=']), ...(has ? [has] : []), ...pick(['*=', '~=']), ...(name === 'class' ? o.classes : []), ...pick(['$='])];
      const glue = /^(class|style|aria-label|title)$/.test(name) ? ' ' : '';
      const text = Array.isArray(value) ? value.filter((v, i) => value.indexOf(v) === i).join(glue) : value;
      if (el.tagName === 'SCRIPT') el.type = 'text/plain'; // nothing on these pages is fetched
      el.setAttribute(name, name === 'class' && exact.length ? [exact[0], ...(o.classes.filter((c) => !exact[0].split(/\s+/).includes(c)))].join(' ') : text);
    }
    for (const p of o.pseudos) {
      if (p.name === 'checked') { if (el.type !== 'radio') el.type = 'checkbox'; el.setAttribute('checked', ''); el.checked = true; }
      if (p.name === 'disabled') el.setAttribute('disabled', '');
    }
  }
  const TAGS = { first: 'first-child', last: 'last-child' };
  function place(el, o) { // position pseudos, by adding plain siblings
    for (const { name, arg } of o.pseudos) {
      const same = /of-type/.test(name);
      const kids = () => [...el.parentElement.children].filter((k) => !same || k.tagName === el.tagName);
      const filler = () => mark(document.createElement(same ? el.tagName : 'i'));
      const n = /^\d+$/.test(arg) ? Number(arg) : arg === 'odd' ? 1 : arg === 'even' ? 2 : Number(arg.match(/\+\s*(\d+)$/)?.[1] ?? 1);
      if (/^nth-(child|of-type)$/.test(name)) while (kids().indexOf(el) + 1 < n) el.parentElement.insertBefore(filler(), el.parentElement.firstChild);
      if (/^nth-last-(child|of-type)$/.test(name)) while (kids().length - kids().indexOf(el) < n) el.parentElement.append(filler());
      if (/^(first-child|first-of-type)$/.test(name)) el.parentElement.prepend(el);
      if (name === TAGS.last || name === 'last-of-type') el.parentElement.append(el);
    }
  }
  const mark = (el) => { el.setAttribute('data-zz', ''); return el; };
  const placeFor = (root) => (root !== document ? (root.body ?? root) : banner ?? document.body);
  function make(o, parent, comb, ref) {
    const el = mark(document.createElement(o.tag || (/btn|button|accept|reject|agree|deny|close/i.test(o.id + o.classes) ? 'button' : 'div')));
    if (el.tagName === 'A') el.href = '#';
    dress(el, o);
    if (comb === '+') ref.after(el); else (comb === '~' ? ref.parentNode : parent).append(el);
    for (const p of o.pseudos.filter((x) => x.name === 'has')) {
      const rel = split(p.arg, ',')[0], lead = rel.match(/^[>+~]/)?.[0];
      const inner = compounds(lead ? rel.slice(1).trim() : rel);
      if (lead) inner[0].comb = lead;
      let at = el;
      for (const c of inner) at = make(merge(simple(c.text)), at, c.comb, at);
    }
    place(el, o);
    return el;
  }
  // The first element the selector matches in root, made if there is none. fresh: a new one even if there is.
  function css(sel, root, fresh) {
    if (!fresh && root.querySelector(sel)) return root.querySelector(sel);
    let why = '';
    for (let alt of split(sel, ',')) {
      try {
        alt += alt.includes('[') && !/\][^[]*$/.test(alt) ? ']' : ''; // left open, which browsers accept
        const cs = compounds(alt);
        let i = cs.length - (fresh ? 1 : 0), at = null;
        for (; i > 0; i--) {
          const prefix = cs.slice(0, i).map((c, k) => (k ? ` ${c.comb} ` : '') + c.text).join('');
          at = root.querySelector(prefix);
          if (at && !(at === document.documentElement && i > 1)) break;
        }
        if (!i) at = null;
        for (; i < cs.length; i++) {
          const o = merge(simple(cs[i].text));
          const own = i === 0 || at === document.documentElement ? { html: document.documentElement, body: document.body }[o.tag] ?? (o.pseudos.some((p) => p.name === 'root') ? document.documentElement : null) : null;
          if (own && root === document) { dress(own, o); at = own; continue; }
          const parent = !at ? placeFor(root) : at === document.documentElement ? document.body : at;
          if (!at && /^[+~]$/.test(cs[i].comb)) throw new Error('no anchor');
          at = make(o, parent, cs[i].comb, at);
          if (at.parentNode === document.body) parts.add(at);
        }
        if (at.matches(alt)) return at;
        why = `made ${at.outerHTML.slice(0, 160)}`;
      } catch (e) { why = e.message; }
    }
    throw new Error(`${sel}: ${why}`);
  }

  // ---- the XPath the rules use -> elements ----
  function xfind(xp, root) { return document.evaluate(xp, root, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue; }
  const xsplit = (s, word) => { // top-level split on ' and ' / ' or ' / '|'
    const out = ['']; let depth = 0, q = '';
    for (let i = 0; i < s.length; i++) {
      if (q) { if (s[i] === q) q = ''; } else if (/["']/.test(s[i])) q = s[i];
      else if (/[([]/.test(s[i])) depth++; else if (/[)\]]/.test(s[i])) depth--;
      else if (!depth && s.startsWith(word, i)) { out.push(''); i += word.length - 1; continue; }
      out[out.length - 1] += s[i];
    }
    return out.map((x) => x.trim());
  };
  const say = (el, text) => { if (!el.textContent.includes(text)) { const t = document.createTextNode(text); el.append(t); el.zzText = (el.zzText ?? '') + text; } };
  function xpred(el, p) {
    p = xsplit(xsplit(p, ' or ')[0], ' and ');
    if (p.length > 1) { p.forEach((x) => xpred(el, x)); return; }
    p = p[0];
    if (/^\(.*\)$/.test(p)) { xpred(el, p.slice(1, -1)); return; }
    const str = (x) => x?.replace(/^(["'])([\s\S]*)\1$/, '$2');
    const lit = String.raw`("[^"]*"|'[^']*')`;
    let m;
    if (/^not\(|^count\(/.test(p)) return;
    if ((m = p.match(/^\d+$/))) { while ([...el.parentElement.children].filter((k) => k.tagName === el.tagName).indexOf(el) + 1 < Number(p)) el.before(mark(document.createElement(el.tagName))); return; }
    if ((m = p.match(new RegExp(`^@([\\w-]+)\\s*=\\s*${lit}$`)))) { el.setAttribute(m[1], str(m[2])); return; }
    if ((m = p.match(new RegExp(`^contains\\(@([\\w-]+),\\s*${lit}\\)$`)))) { el.setAttribute(m[1], [el.getAttribute(m[1]), str(m[2])].filter(Boolean).join(m[1] === 'class' ? ' ' : '')); return; }
    if ((m = p.match(new RegExp(`^contains\\(concat\\(.*@class.*?,\\s*${lit}\\)$`)))) { el.className = `${el.className} ${str(m[1]).trim()}`.trim(); return; }
    if ((m = p.match(/^@([\w-]+)$/))) { el.setAttribute(m[1], ''); return; }
    if ((m = p.match(new RegExp(`${lit}\\)?$`))) && /^(contains|starts-with|normalize-space|translate|text)/.test(p)) { say(el, str(m[1])); return; }
    if (/^(\.\/\/|\w+|following-sibling::|preceding-sibling::)/.test(p)) { xsteps(p.replace(/^\.\/\//, '//'), el); return; }
    throw new Error(`xpath predicate ${p}`);
  }
  function xsteps(xp, from) { // from: element or document
    let at = from, s = xp, prefix = from === document ? '' : '.';
    while (s) {
      const m = s.match(/^(\/\/|\/)?((?:following|preceding)-sibling::)?([\w*]+)/);
      if (!m) throw new Error(`xpath ${s}`);
      let rest = s.slice(m[0].length); const preds = [];
      while (rest[0] === '[') {
        let depth = 0, q = '', i = 0;
        for (; i < rest.length; i++) {
          if (q) { if (rest[i] === q) q = ''; continue; }
          if (/["']/.test(rest[i])) q = rest[i]; else if (rest[i] === '[') depth++; else if (rest[i] === ']' && !--depth) break;
        }
        preds.push(rest.slice(1, i)); rest = rest.slice(i + 1);
      }
      const here = s.slice(0, s.length - rest.length);
      const scope = at === document ? '' : '.';
      const hit = xfind(scope + (/^\//.test(here) ? here : `/${here}`), at);
      if (hit) at = hit;
      else if (m[3] === 'body') at = document.body;
      else {
        const el = mark(document.createElement(m[3] === '*' ? 'div' : m[3]));
        const parent = at === document ? placeFor(document) : at;
        if (m[2]?.startsWith('following')) at.after(el); else if (m[2]) at.before(el); else parent.append(el);
        if (parent === document.body) parts.add(el);
        preds.forEach((p) => xpred(el, p));
        at = el;
      }
      s = rest; prefix = '';
    }
    return at;
  }
  function xpath(sel, root) {
    const xp = sel.slice(6);
    const hit = xfind(xp, root); // throws on an expression that is not XPath, as autoconsent does
    if (hit) return hit;
    const el = xsteps(xsplit(xp, '|')[0].replace(/^\.\/\//, '//'), root === document ? document : root);
    if (!xfind(xp, root)) throw new Error(`${sel.slice(0, 200)}: made ${el.outerHTML.slice(0, 160)}`);
    return xfind(xp, root);
  }

  // ---- autoconsent's selectors: a string, or a chain that goes through shadow roots and frames ----
  const inside = (el, next) => {
    if (el.tagName === 'IFRAME') return el.contentDocument;
    if (next.startsWith('xpath/')) return el; // XPath does not work in a shadow root, so no site it is for has one here
    if (!el.shadowRoot) { try { el.attachShadow({ mode: 'open' }); el.shadowRoot.innerHTML = STYLE; } catch { return el; } }
    return el.shadowRoot;
  };
  const one = (sel, root, fresh) => (sel.startsWith('xpath/') ? xpath(sel, root) : css(sel, root, fresh));
  function ensure(selector, fresh = false) {
    const chain = [selector].flat();
    let root = document, el = null;
    chain.forEach((s, i) => { el = one(s, root, fresh && i === chain.length - 1); if (i < chain.length - 1) root = inside(el, chain[i + 1]); });
    return el;
  }
  const query = (selector) => {
    let root = document, found = [];
    for (const s of [selector].flat()) {
      if (s.startsWith('xpath/')) { const e = xfind(s.slice(6), root); found = e ? [e] : []; } else found = [...root.querySelectorAll(s)];
      if (!found.length) return [];
      root = found[0].shadowRoot ?? found[0].contentDocument ?? found[0];
    }
    return found;
  };

  const STYLE = '<style>[data-zz]{display:block!important;min-width:24px;min-height:12px;visibility:visible}</style>';
  document.head.insertAdjacentHTML('beforeend', `${STYLE}<style>body>[data-zz]{position:fixed;left:0;bottom:0;width:600px;min-height:80px;background:#eee}</style>`);
  const attempt = (what, fn, fatal = true) => { try { return fn(); } catch (e) { if (fatal) problems.push(`${what}: ${e.message}`); return null; } };

  // Written out by hand (accept-pages.mjs HAND): the buttons say in data-role what they do.
  if (spec.html) {
    document.body.insertAdjacentHTML('beforeend', spec.html);
    for (const el of [...document.body.children].filter((x) => x.hasAttribute('data-part'))) parts.add(el);
    const note = (doc) => {
      for (const el of doc.querySelectorAll('[data-role]')) buttons.push({ el, sel: el.textContent.trim(), role: el.dataset.role });
      if (doc !== document) doc.addEventListener('click', (e) => onClick(e), true);
    };
    note(document);
    for (const f of document.querySelectorAll('iframe[srcdoc]')) f.addEventListener('load', () => note(f.contentDocument));
  } else {
  // 1. What the rule recognises the banner by.
  for (const c of spec.cookies) document.cookie = `${c}; path=/`;
  for (const s of spec.detect) attempt('detect', () => ensure(s));
  // The banner: the first visible piece that can hold buttons.
  banner = [...parts].find((p) => !/^(BUTTON|A|INPUT|SCRIPT|IMG|IFRAME)$/.test(p.tagName)) ?? null;
  if (!banner) { banner = mark(document.createElement('div')); document.body.append(banner); parts.add(banner); }
  if (!spec.bare) banner.prepend(mark(Object.assign(document.createElement('p'), { textContent: 'This site uses cookies.' })));
  // 2. The buttons of both answers, the accept side first; a selector shared by both is one button.
  for (const t of spec.targets) {
    const el = attempt(`button ${t.role}`, () => {
      const hit = attempt('', () => query(t.sel)[0], false);
      const taken = hit && buttons.some((b) => b.el === hit && b.role !== t.role);
      return ensure(t.sel, !!taken && typeof [t.sel].flat().at(-1) === 'string' && ![t.sel].flat().at(-1).startsWith('xpath/'));
    }, t.role === 'accept');
    if (!el || buttons.some((b) => b.el === el)) continue;
    buttons.push({ el, sel: t.sel, role: t.role });
    if (!el.textContent.trim()) el.append({ accept: 'Accept all', reject: 'Reject all', other: 'Settings' }[t.role]);
  }
  for (const s of spec.needed) attempt('needed', () => ensure(s));
  // 3. A reject button no rule knows, first in the banner where that does not move the others.
  const accepts = () => spec.targets.filter((t) => t.role === 'accept').every((t) => { const b = buttons.find((x) => x.sel === t.sel); return !b || query(t.sel)[0] === b.el; })
    && spec.detect.every((s) => query(s).length);
  const decoy = mark(Object.assign(document.createElement('button'), { textContent: 'Reject everything' }));
  const okBefore = accepts();
  banner.prepend(decoy);
  if (okBefore && !accepts()) banner.append(decoy);
  if (okBefore && !accepts()) document.body.append(decoy), parts.add(decoy);
  buttons.push({ el: decoy, sel: '(decoy)', role: 'reject' });
  for (const t of spec.targets.filter((x) => x.role === 'accept')) {
    const b = buttons.find((x) => x.sel === t.sel);
    if (b && query(t.sel)[0] !== b.el) problems.push(`button accept: ${JSON.stringify(t.sel)} finds another element first`);
  }
  }

  // ---- the site's side ----
  const rendered = (el) => {
    const r = el.getBoundingClientRect();
    if (!el.isConnected || !r.width || !r.height) return false;
    for (let e = el; e instanceof Element; e = e.parentElement) if (+getComputedStyle(e).opacity === 0) return false;
    return getComputedStyle(el).visibility !== 'hidden';
  };
  window.bannerOpen = () => (spec.hideOnly ? spec.detect.flatMap(query) : [...parts]).some(rendered);
  const close = () => {
    for (const p of parts) { if (spec.remove) p.remove(); else p.style.setProperty('display', 'none', 'important'); }
    for (const [key, el] of [['html', document.documentElement], ['body', document.body]]) {
      for (const a of [...el.attributes]) el.removeAttribute(a.name);
      for (const [n, v] of before[key]) el.setAttribute(n, v);
    }
    if (window !== window.top) window.parent.postMessage('answered', '*');
  };
  const answer = (role, how) => {
    window.record({ role, how });
    if (role === 'other') return;
    document.cookie = `choice=${role}; path=/`;
    setTimeout(close, spec.closeAfter);
  };
  window.siteApi = answer; // for the rules that answer through a page function (test/accept-rules.mjs APIS)
  const seen = new WeakSet();
  const onClick = (e) => {
    e.preventDefault();
    if (seen.has(e)) return;
    seen.add(e);
    const path = e.composedPath();
    const hit = path.map((n) => buttons.find((b) => b.el === n)).find(Boolean);
    answer(hit?.role ?? 'other', hit ? `click ${JSON.stringify(hit.sel)}` : `click on ${path[0].outerHTML?.slice(0, 120)}`);
  };
  document.addEventListener('click', onClick, true);
  for (const b of buttons) if (b.el.ownerDocument !== document) b.el.ownerDocument.addEventListener('click', onClick, true);
  return problems;
};

// Runs inside the page, in the extension's own isolated world. It looks, and it does the one thing it is told;
// what a label means and whether to press is decided in run/engine.js.
(() => {
  if (globalThis.__leave) return;
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim();
  const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const roots = () => {
    const out = [document], walk = (r) => { for (const e of r.querySelectorAll('*')) if (e.shadowRoot) { out.push(e.shadowRoot); walk(e.shadowRoot); } };
    walk(document); return out;
  };
  const query = (css) => roots().flatMap((r) => { try { return [...r.querySelectorAll(css)]; } catch { return []; } });
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : getComputedStyle(e).visibility !== 'hidden');
  };
  const PRESS = 'a[href], button, input[type=submit], input[type=button], input[type=image], [role=button], [role=link], [role=menuitem], summary';
  const FIELD = 'input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=image]):not([type=reset]), textarea, select';

  const nameOf = (e) => clean(e.matches('input') ? (e.value || e.alt) : e.innerText || e.textContent);
  const fieldName = (e) => {
    const by = e.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => e.getRootNode().getElementById?.(id)?.innerText).filter(Boolean).join(' ');
    return clean(by || e.getAttribute('aria-label') || [...(e.labels ?? [])].map((l) => l.innerText).join(' ') || e.placeholder || e.name);
  };
  const optionName = (e) => clean([...(e.labels ?? [])].map((l) => l.innerText).join(' ') || e.getAttribute('aria-label') || e.value);

  const describe = (e) => {
    const form = e.form ?? e.closest('form');
    const submits = !!form && (e.matches('input[type=submit], input[type=image]') || (e.tagName === 'BUTTON' && (e.type || 'submit') === 'submit'));
    return {
      label: nameOf(e), aria: clean(e.getAttribute('aria-label')), title: clean(e.title), tag: e.tagName.toLowerCase(),
      href: e.tagName === 'A' ? e.href : '', disabled: !!e.disabled || e.getAttribute('aria-disabled') === 'true',
      name: e.name || '', value: e.tagName === 'BUTTON' ? e.value : '',
      method: submits ? (e.getAttribute('formmethod') || form.method || 'get').toLowerCase() : '',
      action: submits ? (e.getAttribute('formaction') ? e.formAction : form.getAttribute('action') ? new URL(form.getAttribute('action'), location.href).href : location.href) : '',
      checked: form ? [...form.elements].filter((x) => x.type === 'checkbox' && x.checked && x.labels?.length).map(optionName) : [],
      // Text fields left empty though the form would go without them: a message box, for example.
      blank: submits ? [...form.elements].filter((x) => x.matches('textarea, input:not([type]), input[type=text]') && !x.value && visible(x)).map(fieldName) : [],
      missing: submits && !e.formNoValidate && !form.noValidate ? [...form.elements].filter((x) => x.willValidate && !x.checkValidity()).map(fieldName) : [],
    };
  };
  // An open dialog is where the page wants the answer; what lies under it is not reachable for a person either.
  const scope = () => query('dialog[open], [role=dialog], [role=alertdialog], [aria-modal=true]').filter(visible).pop();
  const inScope = (e, s) => !s || s.contains(e) || (e.getRootNode().host && s.contains(e.getRootNode().host));
  const pressables = () => { const s = scope(); return query(PRESS).filter((e) => visible(e) && inScope(e, s) && !e.closest('#leave-mark')); };
  const covered = (e) => {
    e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const r = e.getBoundingClientRect();
    let top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    while (top?.shadowRoot) { const t = top.shadowRoot.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!t || t === top) break; top = t; }
    // The page's own background around the button (an ancestor) can show through a gap in the text; that is not a cover.
    return !top || !(e === top || e.contains(top) || top.contains(e));
  };
  const text = () => {
    const s = scope(), parts = [s ? s.innerText : '', document.body?.innerText ?? '', ...roots().slice(1).map((r) => [...r.children].filter((c) => !c.matches('style, script')).map((c) => c.innerText).join('\n'))];
    return parts.filter(Boolean).join('\n').slice(0, 40000);
  };
  const isSecret = (e) => {
    const s = `${e.type} ${e.autocomplete} ${e.name} ${e.id} ${fieldName(e)}`.toLowerCase();
    return e.type === 'password' || e.type === 'file' || /one-time-code|cc-|\bcvv|\bcvc|card.?num|kartennummer|\biban\b|\botp\b|passw|passcode|kennwort|mot de passe|heslo|\bpin\b/.test(s);
  };
  const isCode = (e) => /one-time-code/.test(e.autocomplete ?? '') || /(^|\W|_)(code|otp|tan|2fa|kód|kod|codice|código|κωδικός|код)(\W|_|$)/i.test(`${e.name} ${e.id} ${fieldName(e)}`) && !/zip|post|promo|voucher|coupon|country/i.test(`${e.name} ${e.id} ${fieldName(e)}`);
  const isCard = (e) => /cc-(number|csc|exp)/.test(e.autocomplete ?? '') || /card.?num|kartennummer|\biban\b|\bcvv|\bcvc/i.test(`${e.name} ${e.id} ${fieldName(e)}`);

  const matches = (t) => {
    const want = (t.text ?? []).map(norm);
    const hit = (l) => !want.length || (l && want.some((w) => (t.contains ? norm(l).includes(w) : norm(l) === w)));
    const css = t.css ? new Set(query(t.css)) : null;
    let list = (t.role === 'field' ? query(FIELD).filter(visible) : pressables()).filter((e) => (!css || css.has(e))
      && (t.role === 'field' ? hit(fieldName(e)) : hit(nameOf(e)) || hit(e.getAttribute('aria-label'))));
    if (t.role === 'link') list = list.filter((e) => e.matches('a, [role=link]'));
    if (t.role === 'button') list = list.filter((e) => !e.matches('a[href]:not([role=button])'));
    // A button inside a link of the same words is one thing, not two.
    return list.filter((e) => !list.some((o) => o !== e && o.contains(e)));
  };
  const print = (e) => { const d = describe(e); return JSON.stringify([d.label, d.aria, d.tag, d.href, d.method, d.action, d.name, d.value, d.checked]); };
  const one = (t) => {
    const list = matches(t);
    if (!list.length) return { none: true };
    const prints = new Set(list.map(print));
    if (prints.size > 1) return { many: list.map((e) => describe(e).label).slice(0, 5) };
    return { e: list[0] };
  };
  const mark = (e) => {
    unmark(); if (!e) return;
    e.__leaveOutline = e.style.outline; e.style.setProperty('outline', '3px solid #c96575', 'important'); e.style.setProperty('outline-offset', '3px'); marked = e;
  };
  let marked;
  const unmark = () => { if (marked) { marked.style.outline = marked.__leaveOutline ?? ''; marked.style.outlineOffset = ''; marked = null; } };

  globalThis.__leave = {
    look() {
      const fields = query(FIELD).filter((e) => visible(e) || (['radio', 'checkbox'].includes(e.type) && [...(e.labels ?? [])].some(visible)));
      const radios = Object.groupBy ? Object.values(Object.groupBy(fields.filter((f) => f.type === 'radio'), (f) => f.name)) : [];
      return {
        url: location.href, title: document.title, lang: document.documentElement.lang || '', ready: document.readyState, text: text(),
        password: fields.some((e) => e.type === 'password' && !e.value), code: fields.some((e) => e.type !== 'password' && !e.value && isCode(e)),
        card: fields.some(isCard), frames: [...document.querySelectorAll('iframe')].filter((f) => visible(f) && f.getBoundingClientRect().height > 120).length,
        open: fields.filter((e) => !['checkbox', 'radio'].includes(e.type) && e.willValidate && !e.checkValidity()).map(fieldName),
        choices: radios.filter((g) => !g.some((r) => r.checked)).map((g) => g.map(optionName)),
        controls: pressables().slice(0, 400).map((e, i) => ({ i, ...describe(e), print: print(e) })).filter((c) => c.label || c.aria),
      };
    },
    find(t) {
      const r = one(t);
      if (!r.e) return r;
      const cov = covered(r.e);
      mark(r.e);
      return { ...describe(r.e), print: print(r.e), covered: cov };
    },
    // Looks again in the same instant as the press: if the button changed since the person saw it, nothing happens.
    press(t, seen, url) {
      if (location.href !== url) return { changed: 'the page address changed' };
      const r = one(t);
      if (!r.e) return { changed: r.many ? 'there is now more than one such button' : 'the button is gone' };
      if (print(r.e) !== seen) return { changed: 'the button or its form changed after you saw it' };
      if (r.e.disabled) return { changed: 'the button is switched off' };
      if (covered(r.e)) return { changed: 'something covers the button' };
      unmark(); r.e.click(); return { ok: true };
    },
    fill(t, value) {
      const r = one({ ...t, role: 'field' });
      if (!r.e) return r;
      if (isSecret(r.e) || isCard(r.e) || isCode(r.e)) return { secret: true };
      const e = r.e, proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : e.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement;
      Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(e, value);
      e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: e.value === value };
    },
    hasChoice(t) {
      const want = t.text.map(norm);
      return query('input[type=radio], input[type=checkbox]').some((e) => want.includes(norm(optionName(e))))
        || query('select').some((x) => [...x.options].some((o) => want.includes(norm(o.text))));
    },
    choose(t) {
      const want = t.text.map(norm);
      const radios = query('input[type=radio], input[type=checkbox]').filter((e) => want.includes(norm(optionName(e))));
      if (radios.length === 1) { if (!radios[0].checked) radios[0].click(); return { ok: radios[0].checked, label: optionName(radios[0]) }; }
      const opts = query('select').filter(visible).flatMap((s) => [...s.options].filter((o) => want.includes(norm(o.text))).map((o) => [s, o]));
      if (opts.length === 1) { const [s, o] = opts[0]; s.value = o.value; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); return { ok: s.value === o.value, label: o.text }; }
      return radios.length + opts.length ? { many: want } : { none: true };
    },
    unmark,
  };
})();

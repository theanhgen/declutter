import { api, getSettings, setSettings } from '../lib/store.js';
import { LANGS, langFor } from '../lib/letters.js';
import { DISCLAIMER, EU } from '../lib/rules.js';
import { $, el, p, row } from '../lib/ui.js';

(async () => {
  const s = await getSettings(), main = $('main'), names = new Intl.DisplayNames('en', { type: 'region' });
  const save = async () => { await setSettings(s); $('saved').textContent = 'saved in this browser'; };
  const field = (label, k, type = 'text') => el('label', { class: 'row' }, el('span', { class: 'label' }, label), el('input', { id: k, type, value: s.details[k] ?? '', autocomplete: 'off', oninput: (e) => { s.details[k] = e.target.value.trim(); save(); } }));
  const pick = (label, k, opts) => { const sel = el('select', { id: k, onchange: (e) => { s[k] = e.target.value; save(); } }, opts.map(([v, t]) => el('option', { value: v, selected: s[k] === v }, t))); return el('label', { class: 'row' }, el('span', { class: 'label' }, label), sel); };
  main.append(
    p('your details', 'loud'), p('used only to fill in forms and letters. they stay in this browser. never put a password or card number here; there is no place for one.'),
    field('name', 'name'), field('e-mail', 'email', 'email'), field('address', 'address'),
    el('section', {}, pick('country', 'country', [['', 'not set'], ...EU.map((c) => [c, names.of(c).toLowerCase()]).sort((a, b) => a[1].localeCompare(b[1]))]),
      pick('letters in', 'lang', [['', `the country's language${s.country ? ` (${LANGS[langFor(s.country)]})` : ''}`], ...Object.entries(LANGS)])),
    p('the letters were written by a machine and not yet read by native speakers. read them before you send one.', 'note'),
    el('p', { id: 'saved', role: 'status', class: 'note' }), el('hr'),
    row('delete everything leave has saved', null, async (e) => {
      const b = e.currentTarget;
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.firstChild.textContent = 'press again to delete all exits, proof and details'; return; }
      await api.storage.local.clear(); location.reload();
    }),
    el('hr'), p('nothing leaves your browser: no account, no usage data, no server of ours.'), p(DISCLAIMER, 'note'), p(`version ${__VERSION__}`, 'note'));
  document.documentElement.dataset.ready = '1';
})();

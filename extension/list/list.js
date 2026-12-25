import { api, deadlines, getExits, getProof, getSettings, isDone, ITEMS, log, removeExit, STATES, update } from '../lib/store.js';
import { byId } from '../lib/services.js';
import { DISCLAIMER, rulesFor } from '../lib/rules.js';
import { answerBy, isDay, today, withdrawBy } from '../lib/dates.js';
import { KINDS, langFor, LANGS, letter, mailto } from '../lib/letters.js';
import { $, day, el, p, row, save } from '../lib/ui.js';

const main = $('main');
const show = (...kids) => { main.replaceChildren(...kids.flat().filter(Boolean)); document.documentElement.dataset.ready = '1'; };
const word = (i) => (i.by === 'you' ? 'you marked it as done' : STATES[i.state]);

async function list() {
  const xs = Object.values(await getExits()).sort((a, b) => b.created.localeCompare(a.created));
  if (!xs.length) return show(p('no exits yet', 'loud'), p('open the site you want to leave, sign in, and press leave in the toolbar.'));
  show(xs.map((x) => { const d = deadlines(x)[0]; return el('section', {}, row(x.service.name, '›', () => { location.hash = x.id; }, 'main'),
    Object.entries(ITEMS).filter(([k]) => x.items[k].state !== 'open').map(([k, t]) => row(t, el('span', { class: isDone(x.items[k].state) ? 'state ok' : 'state' }, word(x.items[k])))),
    d && p(`${day(d.by)}: ${d.text}`, 'note')); }), el('hr'), row('export everything (json)', null, async () => save('leave-exits.json', 'application/json', JSON.stringify(await bundle(xs), null, 2))));
}

async function bundle(xs) { return { made: new Date().toISOString(), by: `leave ${__VERSION__}`, exits: await Promise.all(xs.map(async (x) => ({ ...x, proofs: await Promise.all(x.proofs.map(async (q) => ({ ...q, ...(await getProof(q.id)) }))) }))) }; }

async function one(id) {
  const x = (await getExits())[id];
  if (!x) return list();
  $('host').textContent = x.service.name;
  const s = await getSettings(), again = () => one(id);
  const set = async (k, v) => { await update(id, (y) => { y.items[k] = v; }); await log(id, `you set: ${ITEMS[k]}: ${v.by === 'you' ? 'done' : STATES[v.state]}`); again(); };
  const items = Object.entries(ITEMS).map(([k, t]) => {
    const i = x.items[k];
    return el('section', { id: `item-${k}` }, row(t, el('span', { class: isDone(i.state) ? 'state ok' : 'state' }, word(i))),
      i.said && p(i.said, 'quote'), i.reason && p(i.reason, 'note'),
      k === 'gdpr' && i.sent && p(`you sent it on ${day(i.sent)}. the answer is due by ${day(answerBy(i.sent))} if they got it that day (gdpr, article 12(3)).`),
      k !== 'delete' && !isDone(i.state) && row(i.state === 'requested' ? 'write again' : 'write a letter', '›', () => { location.hash = `${id}/${k}`; }),
      i.state !== 'open' && !isDone(i.state) && row('i have their confirmation', null, () => set(k, { ...i, state: 'confirmed', by: 'you', at: new Date().toISOString() })),
      i.state === 'open' && row("doesn't apply", null, () => set(k, { state: 'none', at: new Date().toISOString() })));
  });
  const due = deadlines(x);
  show(row('‹ all exits', null, () => { location.hash = ''; }), p(x.service.name, 'loud'),
    due.length ? el('div', { class: 'field' }, due.map((d) => el('div', {}, p(`${day(d.by)}: ${d.text}`), d.letter && el('a', { href: `#${id}/${d.letter}` }, 'open the reminder')))) : null,
    el('label', { class: 'row' }, el('span', { class: 'label' }, 'the contract began on'), el('input', { type: 'date', id: 'start', value: x.start, max: today(), onchange: async (e) => { if (e.target.value && !isDay(e.target.value)) return; await update(id, (y) => { y.start = e.target.value; }); again(); } })),
    x.start && withdrawBy(x.start) < today() && !isDone(x.items.withdraw.state) ? p(`the usual 14 days to withdraw ended on ${day(withdrawBy(x.start))}. they can be longer if you were not told about the right.`, 'note') : null,
    items,
    el('section', { id: 'proofs' }, el('p', { class: 'caption' }, 'saved proof'), x.proofs.length ? x.proofs.map((q) => row(`${new Date(q.at).toLocaleString('en-GB').toLowerCase()} · ${q.item}${q.shot ? ' · with picture' : ''}`, '›', async (e) => {
      const b = e.currentTarget, old = b.nextElementSibling;
      if (old?.dataset.proof) return old.remove();
      const f = await getProof(q.id);
      if (f) b.after(el('div', { 'data-proof': '1' }, p(f.url), f.said && p(f.said, 'quote'), f.shot ? el('img', { class: 'shot', src: f.shot, alt: 'picture of the page' }) : p(f.shotNote, 'note')));
    })) : p('none yet')),
    Object.keys(x.read ?? {}).length ? el('section', {}, el('p', { class: 'caption' }, 'read on the page'), Object.entries(x.read).map(([k, v]) => p(`${k}: ${v}`))) : null,
    el('section', {}, el('p', { class: 'caption' }, 'what happened'), x.log.map((l) => p(`${new Date(l.at).toLocaleString('en-GB').toLowerCase()}  ${l.what}`))),
    el('section', {}, el('p', { class: 'caption' }, 'what the law says, in general'), [...new Set(['cancel', 'withdraw', 'gdpr'].flatMap((g) => rulesFor(s.country || x.country, g, today())))].map((r) => el('div', {}, p(`${r.title}: ${r.text}`), el('p', { class: 'note' }, el('a', { href: r.url, target: '_blank', rel: 'noreferrer' }, r.law)))),
      s.country || x.country ? null : p('set your country in settings to see the rules for it.'), p(DISCLAIMER, 'note')),
    el('hr'),
    row('export as a page to print or keep', null, async () => save(`leave-${id}.html`, 'text/html', page((await bundle([x])).exits[0]))),
    row('export as data (json)', null, async () => save(`leave-${id}.json`, 'application/json', JSON.stringify(await bundle([x]), null, 2))),
    row("something didn't work", '›', () => { location.href = `list.html?report=${id}`; }),
    row('delete this exit and its proof', null, async (e) => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = '1'; b.firstChild.textContent = 'press again to delete it'; return; } await removeExit(id); location.hash = ''; }));
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const page = (x) => `<!doctype html><meta charset="utf-8"><title>exit file: ${esc(x.service.name)}</title><style>body{font:14px/1.5 ui-monospace,monospace;max-width:760px;margin:40px auto;padding:0 16px}img{max-width:100%;border:1px solid #ccc}pre{white-space:pre-wrap;background:#f6f6f6;padding:12px}</style>
<h1>exit file: ${esc(x.service.name)}</h1><p>made with leave ${esc(__VERSION__)} on ${esc(new Date().toISOString())}. times are utc.</p>
<ul>${Object.entries(ITEMS).map(([k, t]) => `<li>${esc(t)}: <b>${esc(word(x.items[k]))}</b>${x.items[k].said ? ` “${esc(x.items[k].said)}”` : ''}</li>`).join('')}</ul>
<h2>what happened</h2><ul>${x.log.map((l) => `<li>${esc(l.at)} ${esc(l.what)}</li>`).join('')}</ul>
<h2>letters</h2><ul>${x.letters.map((l) => `<li>${esc(l.at)} ${esc(KINDS[l.kind])}: you said you sent it</li><pre>${esc(l.subject)}\n\n${esc(l.body)}</pre>`).join('')}</ul>
<h2>proof</h2>${x.proofs.map((q) => `<h3>${esc(q.at)}</h3><p>${esc(q.url)}</p>${q.said ? `<p><b>“${esc(q.said)}”</b></p>` : ''}${/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(q.shot ?? '') ? `<img src="${q.shot}" alt="">` : ''}<pre>${esc(q.text)}</pre>`).join('')}<p>${esc(DISCLAIMER)}</p>`;

async function write(id, item) {
  const x = (await getExits())[id], s = await getSettings();
  if (!x) return list();
  const kind = KINDS[item] ? item : 'cancel', target = { late: 'gdpr', nudge: 'cancel' }[kind] ?? kind;
  const service = await byId(id, x), local = { to: service?.mail || x.service.mail || '', lang: s.lang || langFor(s.country || x.country) };
  const date = kind === 'withdraw' ? x.start : ['late', 'nudge'].includes(kind) ? x.items[target].sent ?? x.items[target].at?.slice(0, 10) : '';
  const subject = el('input', { id: 'subject', type: 'text' }), body = el('textarea', { id: 'body', 'aria-label': 'letter' }), to = el('input', { id: 'to', type: 'email', value: local.to, placeholder: 'their address, from their privacy or contact page' });
  const a = el('a', { class: 'row main', id: 'mail', href: '#' }, el('span', { class: 'label' }, 'open it in my mail app'));
  const link = () => { a.href = mailto(to.value.trim(), { subject: subject.value, body: body.value }); $('long')?.toggleAttribute('hidden', a.href.length < 2000); };
  const fill = () => { const l = letter(kind, local.lang, { service: x.service.name, date, details: s.details }); subject.value = l.subject; body.value = l.body; body.lang = local.lang; link(); };
  for (const f of [subject, body, to]) f.addEventListener('input', link);
  show(row('‹ back', null, () => { location.hash = id; }), p(`${KINDS[kind]}: ${x.service.name}`, 'loud'),
    el('label', { class: 'row' }, el('span', { class: 'label' }, 'language'), el('select', { id: 'lang', onchange: (e) => { local.lang = e.target.value; fill(); } }, Object.entries(LANGS).map(([k, v]) => el('option', { value: k, selected: k === local.lang }, v)))),
    el('label', { class: 'row' }, el('span', { class: 'label' }, 'to'), to), el('label', { class: 'row' }, el('span', { class: 'label' }, 'subject'), subject), el('div', { class: 'pad' }, body),
    p("fill in what is marked ____, here or in settings. read it before you send it.", "note"),
    a, el('p', { class: 'note', id: 'long', hidden: true }, 'this letter is long; some mail apps cut it off. if so, use copy.'),
    row('copy the letter', null, async (e) => { const b = e.currentTarget; await navigator.clipboard.writeText(`${subject.value}\n\n${body.value}`); b.firstChild.textContent = 'copied'; }),
    p('leave doesn\'t send anything. your mail app opens with a draft, and you send it.'),
    row('i have sent it today', null, async () => {
      await update(id, (y) => { y.letters.push({ kind, lang: local.lang, at: new Date().toISOString(), subject: subject.value, body: body.value });
        // A reminder doesn't restart the legal month.
        if (!['late', 'nudge'].includes(kind) && !isDone(y.items[target].state)) y.items[target] = { state: 'requested', sent: today(), at: new Date().toISOString() }; });
      await log(id, `you sent: ${KINDS[kind]}`); location.hash = id;
    }, 'main'), p(DISCLAIMER, 'note'));
  fill();
}

async function report(id) {
  const x = (await getExits())[id], service = await byId(id, x), goal = new URLSearchParams(location.search).get('goal');
  const lines = [`leave ${__VERSION__}`, `service: ${id}, steps version ${service?.version ?? 1}`, ...(x ? Object.entries(x.items).filter(([k, i]) => i.state !== 'open' && (!goal || k === goal)).map(([k, i]) => `${k}: ${i.state}${i.step ? `, step ${i.step}` : ''}${i.reason ? `\n  ${i.reason}` : ''}`) : []), '', 'what I expected:', ''];
  const t = el('textarea', { id: 'report', 'aria-label': 'report' }); t.value = lines.join('\n');
  const a = el('a', { class: 'row', id: 'mail', href: '#' }, el('span', { class: 'label' }, 'open it as a draft in my mail app'));
  const link = () => { a.href = mailto('', { subject: `leave: ${id}`, body: t.value }); }; t.addEventListener('input', link);
  show(p("something didn't work", 'loud'), p('this is all there is to send. nothing was sent. change or delete what you like, then copy it or open a draft.'), el('div', { class: 'pad' }, t),
    row('copy', null, async (e) => { const b = e.currentTarget; await navigator.clipboard.writeText(t.value); b.firstChild.textContent = 'copied'; }), a, row('back to the exits', null, () => { location.href = 'list.html'; }));
  link();
}

const route = () => {
  const r = new URLSearchParams(location.search).get('report');
  const [id, item] = decodeURIComponent(location.hash.slice(1)).split('/');
  $('host').textContent = '';
  if (r && !id) return report(r);
  return id ? (item ? write(id, item) : one(id)) : list();
};
addEventListener('hashchange', route); route();

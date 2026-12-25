import { addProof, api, getExits, getSettings, log, STATES, update } from '../lib/store.js';
import { byId } from '../lib/services.js';
import { DISCLAIMER, rulesFor } from '../lib/rules.js';
import { today } from '../lib/dates.js';
import { GOAL_WORDS, runFlow } from './engine.js';
import { tabPage } from './page-chrome.js';
import { $, el, p, row } from '../lib/ui.js';

const q = new URLSearchParams(location.search), exitId = q.get('exit'), goal = q.get('goal'), tabId = Number(q.get('tab'));
const main = $('main');
const show = (...kids) => main.replaceChildren(...kids.flat().filter(Boolean));
const front = () => api.tabs.update(tabId, { active: true }).catch(() => {});

// One question at a time. The site can't reach this window, so a press here is the person's.
function ask(x) {
  return new Promise((resolve) => {
    let done = false;
    const near = (x.context ?? []).filter((s) => !x.said.some((c) => s.includes(c)));
    const say = (a) => (e) => { if (done || !e.isTrusted) return; done = true; show(p('working on the page...', 'loud')); resolve(a); };
    const go = (label) => row(label, null, say('go'), 'main'), stop = row('stop here', null, say('stop'));
    const view = {
      signin: () => [p('sign in on the page yourself', 'loud'), p('type your password there, not here. leave never sees or keeps it. if the page asks for your password again to go on, type it and leave the last button to us.'), go("i'm signed in, go on")],
      code: () => [p('the page wants a code', 'loud'), p('type the code from your e-mail or phone into the page yourself.'), go('i typed it, go on')],
      fill: () => [p('the page wants something from you', 'loud'), p(x.fields.length ? `fill in on the page: ${x.fields.join(', ')}` : 'fill in or choose what the page asks for.'), p('you decide what to answer. leave makes nothing up.', 'note'), go('done, go on')],
      user: () => [p('your turn', 'loud'), p(x.say), go('done, go on')],
      covered: () => [p('something covers the page', 'loud'), p(`close what lies over "${x.label}" on the page, for example a cookie question.`), go('closed, go on')],
      away: () => [p(`the page is now at ${x.host}`, 'loud'), p('that is a different site, so leave does nothing there. finish there yourself, come back, then go on.'), go("i'm back, go on")],
      many: () => [p(`there are several buttons "${x.label}"`, 'loud'), p('leave can\'t know which one you mean. press the right one on the page yourself.'), go('i pressed it, go on')],
      lost: () => [p('no way on from here', 'loud'), p(`leave finds no button on this page that would ${GOAL_WORDS[goal]}. sign in if you aren't, or open the account or subscription page yourself, then go on.`), x.frames ? p('part of this page is inside a frame, which leave can\'t work in yet.') : null, go('i opened the right page, go on')],
      final: () => [
        p(x.link && !x.sure ? 'this may already end it' : 'the next press counts', 'loud'),
        el('div', { class: 'field', id: 'press' }, p(`leave will press "${x.label}"`), p(`on ${new URL(x.url).hostname}, to ${GOAL_WORDS[x.goal]}`)),
        x.effect && p(`what it does: ${x.effect}`),
        p(x.undo ? `can it be undone? ${x.undo}` : 'treat it as something that can\'t be undone.'),
        near.length ? el('div', {}, el('p', { class: 'caption' }, 'next to the button the page says'), near.map((s) => p(s, 'quote'))) : null,
        el('p', { class: 'caption' }, 'what it costs, and dates'),
        x.cost && p(x.cost),
        x.said.length ? x.said.map((s) => p(s, 'quote')) : p('the page names no price, fee or date here. leave can\'t tell you what it costs.'),
        x.checked.length ? p(`boxes ticked on this form: ${x.checked.join(', ')}`) : null,
        row(`yes, press "${x.label}"`, null, say('go'), 'final'),
      ],
    }[x.kind];
    show(...view(), stop);
    document.documentElement.dataset.ask = x.kind;
    main.dataset.q = JSON.stringify({ kind: x.kind, label: x.label, said: x.said, checked: x.checked, fields: x.fields });
    if (x.kind !== 'final') front();
  });
}

function result(r, country) {
  document.documentElement.dataset.ask = '';
  document.documentElement.dataset.result = JSON.stringify({ state: r.state, said: r.said, reason: r.reason });
  const good = r.state === 'confirmed' || r.state === 'already';
  const help = good ? [] : rulesFor(country, goal, today());
  show(p(STATES[r.state], 'loud'),
    r.said ? el('div', { class: 'field' }, el('p', { class: 'caption', style: 'padding:0' }, 'the site said'), p(r.said, 'quote')) : null,
    r.reason ? p(r.reason) : null,
    r.proof ? p(`saved as proof: the page's text, address and time${r.proof.shot ? ', and a picture' : `. no picture: ${r.proof.shotNote}`}.`) : null,
    r.state === 'confirmed' && goal !== 'delete' ? p('keep an eye on your bank account and the company\'s e-mail. the confirmation above is what the page said, not what they will do.', 'note') : null,
    help.length ? el('section', {}, el('p', { class: 'caption' }, 'what may help'), help.map((h) => p(`${h.title}: ${h.text} (${h.law})`)), p(DISCLAIMER, 'note')) : null,
    el('section', {},
      row('open the exit file', '›', () => api.tabs.create({ url: api.runtime.getURL(`list/list.html#${exitId}`) }), 'main'),
      !good && goal !== 'delete' ? row('write to them instead', '›', () => api.tabs.create({ url: api.runtime.getURL(`list/list.html#${exitId}/${goal}`) })) : null,
      good ? null : row("something didn't work", '›', () => api.tabs.create({ url: api.runtime.getURL(`list/list.html?report=${exitId}&goal=${goal}`) }))));
}

(async () => {
  const x = (await getExits())[exitId], service = await byId(exitId, x), settings = await getSettings();
  if (!x || !service || !GOAL_WORDS[goal]) return show(p('this exit no longer exists.', 'loud'));
  $('host').textContent = service.name;
  const origins = service.hosts.flatMap((h) => (/(^|\.)localhost$/.test(h) ? [`http://${h}/*`] : [`https://${h}/*`, `https://*.${h}/*`]));
  const go = async (e) => {
    if (!e.isTrusted) return;
    // Has to be asked in the press itself: the browser shows its own question for this one site.
    const ok = await api.permissions.request({ origins }).catch(() => false);
    if (!ok) return show(p('without that permission leave can\'t see the page.', 'loud'), p('you can still write to them.'), row('write a letter', '›', () => api.tabs.create({ url: api.runtime.getURL(`list/list.html#${exitId}/${goal}`) })));
    show(p('looking at the page...', 'loud'));
    await update(exitId, (y) => { y.items[goal] = { state: 'doing', at: new Date().toISOString() }; });
    await log(exitId, `started: ${GOAL_WORDS[goal]} (steps version ${service.version}, ${service.verified ? `checked ${service.verified.date}` : 'not checked'})`);
    const page = tabPage(tabId);
    const r = await runFlow({
      service, goal, page, ask, details: settings.details,
      note: async (n) => {
        if (n.log) await log(exitId, n.log);
        if (n.read) await update(exitId, (y) => Object.assign(y.read ??= {}, n.read));
        // Written before the press: if this window dies now, the file still says that something was pressed.
        if (n.pressed) { await log(exitId, `you approved: press "${n.pressed.label}" at ${n.pressed.url}`); await update(exitId, (y) => { y.items[goal] = { state: 'unsure', at: n.pressed.at }; }); }
      },
    });
    await page.unmark();
    if (r.proof) await addProof(exitId, goal, r.proof);
    await update(exitId, (y) => { y.items[goal] = { state: r.state, at: new Date().toISOString(), said: r.said ?? '', reason: r.reason ?? '', step: r.step, ...(r.state === 'requested' ? { sent: today() } : {}) }; });
    await log(exitId, `result: ${STATES[r.state]}${r.said ? ` ("${r.said}")` : ''}`);
    result(r, settings.country || x.country);
  };
  show(p(GOAL_WORDS[goal], 'loud'),
    p('leave works in your browser, on the page you see. it stops before anything that counts and shows you what the page says. it doesn\'t type passwords, pay, or accept offers to stay.'),
    row(`start on ${service.name}`, null, go, 'main'), row('not now', null, () => window.close()));
  document.documentElement.dataset.ask = 'start';
})();

import { addProof, api, deadlines, getExits, getSettings, isDone, ITEMS, openExit, STATES } from '../lib/store.js';
import { forUrl } from '../lib/services.js';
import { isVerified } from '../lib/validate.js';
import { shoot, tabPage } from '../run/page-chrome.js';
import { $, day, el, p, row } from '../lib/ui.js';

const GO = { cancel: 'end the subscription', withdraw: 'withdraw from the contract (14 days)', delete: 'delete the account' };
const open = (path) => { api.tabs.create({ url: api.runtime.getURL(path) }); window.close(); };

async function start(service, goal, tab) {
  const { country } = await getSettings();
  await openExit(service, country);
  const url = api.runtime.getURL(`run/run.html?exit=${service.id}&goal=${goal}&tab=${tab.id}`);
  // Beside the page, in a window the page can't see, cover or press. Phones have no such window: a tab there.
  try { await api.windows.create({ url, type: 'popup', width: 440, height: 760 }); } catch { await api.tabs.create({ url }); }
  window.close();
}

(async () => {
  const main = $('main');
  // tab= is for the tests: a popup opened as a page has no tab under it.
  const forced = Number(new URLSearchParams(location.search).get('tab'));
  const tab = forced ? await api.tabs.get(forced) : (await api.tabs.query({ active: true, currentWindow: true }))[0];
  const service = await forUrl(tab?.url), exits = await getExits(), x = service && exits[service.id];
  if (service) {
    $('host').textContent = service.name;
    const goals = Object.keys(GO);
    const ok = goals.filter((g) => isVerified(service, g));
    main.append(p(ok.length ? `steps checked on the live site on ${day(service.verified.date)}` : Object.keys(service.flows ?? {}).length ? 'the steps for this site were not checked yet. leave asks before every press that could count.' : 'no steps for this site yet. leave looks for the way by the words on the page, and asks before every press that could count.', 'note'));
    if (service.only) main.append(el('div', { class: 'field' }, p(service.only)));
    main.append(el('section', {}, el('p', { class: 'caption' }, 'leave this service'),
      goals.map((g) => { const s = x?.items[g].state; return row(GO[g], s && s !== 'open' ? (isDone(s) ? 'done' : STATES[s]) : '›', () => start(service, g, tab), 'main'); }),
      row('ask for my data and its erasure', x && x.items.gdpr.state !== 'open' ? STATES[x.items.gdpr.state] : '›', async () => { await openExit(service, (await getSettings()).country); open(`list/list.html#${service.id}/gdpr`); })));
    if (x) {
      const d = deadlines(x)[0];
      main.append(el('section', {}, el('p', { class: 'caption' }, 'this exit'), d && p(`${day(d.by)}: ${d.text}`),
        row('add a picture of this page as proof', null, async (e) => {
          const page = tabPage(tab.id), v = await page.look(), s = await shoot(tab.id);
          if (v) await addProof(x.id, 'page', { at: new Date().toISOString(), url: v.url, title: v.title, text: v.text, said: '', ...s });
          e.target.closest('button').replaceChildren(el('span', { class: 'label' }, v ? (s.shot ? 'saved' : `text saved. ${s.shotNote}`) : 'this page could not be read'));
        }),
        row('open the exit file', '›', () => open(`list/list.html#${x.id}`))));
    }
  } else main.append(p('open the site you want to leave, sign in there, then press this button again.', 'loud'));
  const n = Object.keys(exits).length;
  main.append(el('section', {}, row('all exits', n ? `${n} ›` : '›', () => open('list/list.html')), row('settings', '›', () => open('settings/settings.html')),
    service && row("something didn't work", '›', () => open(`list/list.html?report=${service.id}`))));
  document.documentElement.dataset.ready = '1';
})();

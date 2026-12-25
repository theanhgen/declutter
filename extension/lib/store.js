// The exit file: everything about leaving one service, kept in this browser only.
import { addDays, answerBy, daysUntil, today, withdrawBy } from './dates.js';
export const api = globalThis.browser ?? globalThis.chrome;

export const ITEMS = { cancel: 'subscription ended', withdraw: 'withdrawn within 14 days', delete: 'account deleted', gdpr: 'data: copy and erasure' };
// What each state is called, and whether it counts as finished. "requested" is not done.
export const STATES = {
  open: 'not started', doing: 'started, no result yet', declined: 'you stopped it', stopped: 'stopped, nothing ended', failed: 'the site reported a problem',
  unsure: 'pressed, not confirmed. check your account', requested: 'asked for, not confirmed yet', confirmed: 'confirmed by the company', already: 'was already done', none: 'does not apply',
};
export const isDone = (s) => ['confirmed', 'already', 'none'].includes(s);

const get = async (k, d) => (await api.storage.local.get(k))[k] ?? d;
export const getExits = () => get('exits', {});
export const getSettings = async () => ({ country: '', lang: '', details: {}, ...(await get('settings', {})) });
export const setSettings = (s) => api.storage.local.set({ settings: s });
export const getProof = (id) => get(`proof-${id}`, null);

// One writer at a time: the popup, the list and a running flow can all save.
const lock = (fn) => (globalThis.navigator?.locks ? navigator.locks.request('leave-store', fn) : fn());
export const update = (id, fn) => lock(async () => {
  const exits = await getExits();
  if (!exits[id]) return null;
  fn(exits[id]); await api.storage.local.set({ exits }); return exits[id];
});
export const openExit = (service, country) => lock(async () => {
  const exits = await getExits(), id = service.id;
  exits[id] ??= {
    id, service: { id, name: service.name, hosts: service.hosts, home: service.home, mail: service.mail ?? '' }, country: country ?? '', created: new Date().toISOString(),
    start: '', items: Object.fromEntries(Object.keys(ITEMS).map((k) => [k, { state: 'open' }])), proofs: [], letters: [], log: [], read: {},
  };
  await api.storage.local.set({ exits }); return exits[id];
});
export const removeExit = (id) => lock(async () => {
  const exits = await getExits();
  await api.storage.local.remove((exits[id]?.proofs ?? []).map((p) => `proof-${p.id}`));
  delete exits[id]; await api.storage.local.set({ exits });
});
export async function addProof(exitId, item, proof) {
  const id = crypto.randomUUID();
  await api.storage.local.set({ [`proof-${id}`]: proof });
  await update(exitId, (x) => x.proofs.push({ id, item, at: proof.at, url: proof.url, said: proof.said, shot: !!proof.shot }));
  return id;
}
export const log = (id, what) => update(id, (x) => { x.log.push({ at: new Date().toISOString(), what }); });

// What is still to come, soonest first. who: whose turn it is.
export function deadlines(x, day = today()) {
  const out = [], it = x.items;
  if (x.start && !isDone(it.withdraw.state) && it.withdraw.state !== 'requested') {
    const by = withdrawBy(x.start);
    if (daysUntil(by, day) >= 0 && !isDone(it.cancel.state)) out.push({ item: 'withdraw', by, who: 'you', text: 'last day to withdraw, if this contract can be withdrawn from' });
  }
  if (it.gdpr.state === 'requested' && it.gdpr.sent) {
    const by = answerBy(it.gdpr.sent), late = daysUntil(by, day) < 0;
    out.push({ item: 'gdpr', by, who: late ? 'you' : 'them', late, text: late ? 'the month for an answer is over. a reminder is ready' : 'the company must answer about your data by this day', letter: late ? 'late' : null });
  }
  for (const k of ['cancel', 'withdraw']) if (it[k].state === 'requested' && it[k].sent) {
    const by = addDays(it[k].sent, 7), late = daysUntil(by, day) < 0;
    out.push({ item: k, by, who: 'you', late, text: 'no confirmation yet? remind them (a week is our suggestion, not a legal limit)', letter: late && k === 'cancel' ? 'nudge' : null });
  }
  return out.sort((a, b) => a.by.localeCompare(b.by));
}

// Turns the record of one visit into observations, grouped per tracker. Decides nothing about the site as a whole.
import { CONSENT_COOKIE, judgeCookie, judgeStorage, looksLikeId } from '../classify/cookies.mjs';
import { site, whoIs } from '../classify/lists.mjs';
import { judgeRequest } from '../classify/requests.mjs';

const tokens = (value) => { let v = value; try { v = decodeURIComponent(value); } catch { /* raw */ } return v.split(/[^A-Za-z0-9_-]+/).filter((t) => t.length >= 10 && looksLikeId(t)); };

/**
 * When, seen from the visitor's answer, did something happen?
 * before: no answer yet | here: same page as the answer | later: a page opened after the answer
 */
const whenOf = (v, t, page) => (!v.answeredAt || t < v.answeredAt ? 'before' : page === v.answeredPage ? 'here' : 'later');

export function judgeVisit(v) {
  const out = [];
  // Identifiers this browser was holding, as they appeared.
  const idCookies = v.cookieEvents.filter((c) => c.what !== 'removed' && looksLikeId(c.value));
  const kept = idCookies.filter((c) => c.expires * 1000 - c.t > 864e5 && !CONSENT_COOKIE.test(c.name));
  const keptTokens = [...new Set([...kept.flatMap((c) => tokens(c.value)), ...v.storageEvents.filter((s) => s.where === 'local' && !CONSENT_COOKIE.test(s.name)).flatMap((s) => (s.value.length < 80 ? tokens(s.value) : []))])];
  const ctx = {
    pageSite: v.site, ids: keptTokens,
    // A lasting identifier cookie that belongs to this very host (not to the audited site).
    cookieAt: (host) => { const c = kept.find((x) => { const d = x.domain.replace(/^\./, ''); return (host === d || host.endsWith(`.${d}`)) && site(d) !== v.site && x.expires * 1000 - x.t > 7 * 864e5; }); return c && { name: c.name, days: Math.round((c.expires - c.t / 1000) / 86400) }; },
    hasId: (re) => idCookies.some((c) => re.test(c.name)) || v.storageEvents.some((s) => re.test(s.name) && looksLikeId(s.value)),
  };
  for (const r of v.requests) {
    if (r.nav) continue;
    const j = judgeRequest(r, ctx);
    if (j.class === 'own') continue;
    out.push({ ...j, kind: 'request', t: r.t, page: r.page, when: whenOf(v, r.t, r.page), url: r.url, type: r.type, frame: r.frame });
  }
  for (const c of v.cookieEvents) {
    if (c.what === 'removed') continue;
    const j = judgeCookie(c, v.site, c.t);
    if (j.class === 'unknown') continue;
    out.push({ ...j, kind: 'cookie', t: c.t, page: c.page, when: whenOf(v, c.t, c.page), name: c.name, domain: c.domain, value: c.value.slice(0, 12) + (c.value.length > 12 ? '...' : ''), what: c.what, days: c.expires > 0 ? Math.round((c.expires - c.t / 1000) / 86400) : 0 });
  }
  for (const s of v.storageEvents) {
    if (s.what === 'removed') continue;
    const j = judgeStorage(s.name, s.value);
    if (j.class !== 'must-not') continue;
    out.push({ ...j, kind: 'storage', t: s.t, page: s.page, when: whenOf(v, s.t, s.page), name: s.name, domain: v.site, where: s.where, value: s.value.slice(0, 12), what: s.what });
  }
  // A video player brings its maker's ad services along. That is a question about the embed, not about Reject.
  for (const [, list] of groupByVendor(out)) {
    const reqs = list.filter((x) => x.kind === 'request');
    if (reqs.length && reqs.every((x) => fromPlayer(x.frame))) for (const x of list) if (['must-not', 'unclear'].includes(x.class)) Object.assign(x, { class: 'unclear', weigh: false, reason: `${x.reason}; it comes from an embedded video player` });
  }
  return out.sort((a, b) => a.t - b.t);
}
const fromPlayer = (frame) => { try { return whoIs(new URL(frame).hostname).category === 'embed'; } catch { return false; } };

export function groupByVendor(items) {
  const m = new Map();
  for (const x of items) { if (!m.has(x.vendor)) m.set(x.vendor, []); m.get(x.vendor).push(x); }
  return m;
}

/**
 * Identifiers of tracking products that were set before the choice and are still in the browser at the end of the visit.
 * Only what the site itself could have deleted: its own cookies and storage. sure = belongs to one tracking product.
 */
export function leftInPlace(v, items) {
  if (!v.answeredAt || !v.cookies) return [];
  const stays = (x) => (x.kind === 'cookie'
    ? x.days >= 1 && v.cookies.some((c) => c.name === x.name && c.domain === x.domain && looksLikeId(c.value))
    : x.kind === 'storage' && x.where === 'local' && v.storageEvents.findLast((s) => s.where === 'local' && s.name === x.name)?.what !== 'removed');
  const own = (x) => x.kind === 'storage' || site(x.domain.replace(/^\./, '')) === v.site;
  const last = new Map();
  for (const x of items) if (x.when === 'before' && ['must-not', 'unclear'].includes(x.class) && x.kind !== 'request' && (x.class === 'must-not' || x.weigh) && stays(x)) last.set(`${x.kind}|${x.name}|${x.domain}`, { ...x, class: own(x) ? x.class : 'unclear', weigh: true });
  return [...last.values()];
}

/**
 * Trackers at work after a confirmed refusal: Map vendor -> { sure: [...], unsure: [...], left: [...] }.
 * On the page where the visitor answered, a tracker that was already running does not count: its script cannot be
 * unloaded, and what matters is whether it comes back on the next page.
 */
export function afterRefusal(v, items) {
  const active = new Set(items.filter((x) => x.when === 'before' && x.category !== 'tag-manager').map((x) => x.vendor));
  const relevant = items.filter((x) => x.when === 'later' || (x.when === 'here' && !active.has(x.vendor)));
  const out = new Map();
  for (const [vendor, list] of groupByVendor(relevant)) {
    const sure = list.filter((x) => x.class === 'must-not');
    const unsure = list.filter((x) => x.class === 'unclear' && x.weigh);
    if (sure.length || unsure.length) out.set(vendor, { sure, unsure, left: [], all: list });
  }
  for (const [vendor, list] of groupByVendor(leftInPlace(v, items))) {
    const g = out.get(vendor) ?? { sure: [], unsure: [], left: [], all: items.filter((x) => x.vendor === vendor) };
    g.left = list.filter((x) => x.class === 'must-not'); g.unsure.push(...list.filter((x) => x.class !== 'must-not').map((x) => ({ ...x, reason: `${x.reason}; set before the choice and still there after refusing` })));
    out.set(vendor, g);
  }
  return out;
}

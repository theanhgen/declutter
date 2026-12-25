// The whole check of one address: three visits side by side, a repeat when something is found, one careful verdict.
import crypto from 'node:crypto';
import { localeFor } from './browser.mjs';
import { TIMING, visit } from './visit.mjs';
import { afterRefusal, groupByVendor, judgeVisit } from './judge.mjs';
import { causeOf } from '../advise/cause.mjs';
import { fixFor } from '../advise/fix.mjs';
import { listInfo } from '../classify/lists.mjs';

export const VERSION = '0.1.0';
export const VERDICTS = ['honours', 'ignores', 'unclear', 'no-banner', 'wall'];
const iso = (t) => (t ? new Date(t).toISOString() : null);

/** Was the refusal really given? Only then may anything after it be held against the site. */
export function refusalProof(v) {
  const a = v.answer;
  if (!a?.done || !v.answeredAt) return { ok: false, why: a?.why ?? 'no answer was given' };
  const presses = a.presses?.length ? a.presses : a.pressed;
  const words = [...a.pressed, ...presses].filter((p) => p.kind === 'reject').map((p) => p.text);
  const saved = a.how === 'switches' && a.pressed.some((p) => p.kind === 'save');
  const state = v.state.after ?? {};
  const base = { pressed: [...new Set(presses.map((p) => p.text).filter(Boolean))], at: iso(v.answeredAt), bannerGone: a.gone, tool: state.tool ?? null, recorded: state.refused ?? null, recordedDetail: state.detail || null };
  // A button that plainly says "reject", pressed, and the banner went away: that is a refusal, whatever the tool noted.
  if (words.length && a.gone) return { ok: true, ...base };
  if (saved && a.gone && state.refused !== false) return { ok: true, ...base };
  // Without readable words, the consent tool itself has to say that everything optional is off.
  if (a.gone && state.refused === true) return { ok: true, ...base };
  return { ok: false, ...base, why: state.refused === false ? 'the consent tool noted something other than a full refusal' : 'we could not confirm that the refusal was taken' };
}

const strip = (x) => ({
  kind: x.kind, at: iso(x.t), page: x.page, class: x.class, reason: x.reason, ...(x.signal && { signal: x.signal }), ...(x.ref && { ref: x.ref }),
  ...(x.kind === 'request' ? { url: x.url.slice(0, 700), type: x.type, ...(x.frame && { frame: x.frame }) } : { name: x.name, domain: x.domain, value: x.value, days: x.days, what: x.what }),
});

const PLACE = (v, x) => {
  if (x.when === 'here') return `on the page where Reject was pressed, ${Math.max(0, (x.t - v.answeredAt) / 1000).toFixed(1)} s after it`;
  const p = v.pages.findLast((q) => q.step === x.page && q.t <= x.t + 30000) ?? v.pages.at(-1);
  const s = Math.max(0, (x.t - p.t) / 1000).toFixed(1);
  return `${p.reload ? 'after reloading' : 'on the next page,'} ${p.url} (${s} s after it opened)`;
};

const newestFirst = (list) => [...list].sort((a, b) => (a.kind === 'request' ? 0 : 1) - (b.kind === 'request' ? 0 : 1) || a.t - b.t);

function makeFinding(vendor, group, v, second, { phase }) {
  const sure = newestFirst(group.sure);
  const lead = sure[0];
  const site = { platform: platformOf(v), tool: v.state.after?.tool ?? v.state.before?.tool ?? null };
  const cause = causeOf(lead, v, group.all);
  const products = [...new Set(group.sure.map((x) => x.product))];
  return {
    id: crypto.createHash('sha256').update(`${phase}|${vendor}`).digest('hex').slice(0, 12),
    phase, vendor, product: products[0], category: lead.category,
    summary: phase === 'left-in-place' ? `${products[0]}: ${[...new Set(sure.map((x) => x.name))].join(', ')} was set before the choice and was left in place after Reject. We saw no full visit report to ${vendor} afterwards` : phase === 'after-refusal' ? `${products[0]}: ${lead.reason}, ${PLACE(v, lead)}` : `${products[0]}: ${lead.reason}, before the visitor had chosen anything`,
    firstSeenAt: iso(Math.min(...group.sure.map((x) => x.t))),
    pages: [...new Set(group.sure.map((x) => x.page))],
    timesSeen: group.sure.length, repeated: Boolean(second),
    repeatedAt: second ? iso(second.sure[0].t) : null,
    evidence: sure.slice(0, 12).map(strip),
    cause, fix: fixFor({ lead, group: group.all, cause, site, phase }),
  };
}

export function platformOf(v) {
  const html = v.documents[0]?.html ?? '';
  if (/cdn\.shopify\.com|Shopify\.theme/.test(html)) return 'Shopify';
  if (/\/wp-content\/|\/wp-includes\//.test(html)) return 'WordPress';
  if (/\/_next\/static/.test(html)) return 'Next.js';
  if (/static\.wixstatic\.com/.test(html)) return 'Wix';
  if (/squarespace\.com/.test(html)) return 'Squarespace';
  if (/Magento|\/static\/version\d+\/frontend/.test(html)) return 'Magento';
  if (/prestashop/i.test(html)) return 'PrestaShop';
  if (/shoptet/i.test(html)) return 'Shoptet';
  if (/webflow/i.test(html)) return 'Webflow';
  return null;
}

const summarise = (v, items) => ({
  mode: v.mode, startedAt: iso(v.startedAt), finishedAt: iso(v.finishedAt), requests: v.requests.length,
  answeredAt: iso(v.answeredAt), pages: v.pages.map((p) => ({ url: p.url, status: p.status, reload: p.reload || undefined })),
  trackers: [...groupByVendor(items.filter((x) => ['must-not', 'ping', 'loaded'].includes(x.class) || (x.class === 'unclear' && x.weigh)))].filter(([, l]) => l.some((x) => !['consent', 'needed', 'cdn'].includes(x.category)))
    .map(([vendor, list]) => ({ vendor, sent: list.filter((x) => x.class === 'must-not').length, limited: list.filter((x) => x.class === 'ping').length, loaded: list.filter((x) => x.class === 'loaded').length, unclear: list.filter((x) => x.class === 'unclear').length,
      before: list.filter((x) => x.when === 'before').length, after: list.filter((x) => x.when !== 'before').length })),
  cookies: (v.cookies ?? []).length, state: v.state, errors: v.errors.slice(0, 5),
});

/** Things worth showing that are no accusation: limited pings, loaded scripts, embeds, unknown hosts. */
function otherSeen(v, items, findings) {
  const named = new Set(findings.map((f) => f.vendor));
  const out = [];
  for (const [vendor, list] of groupByVendor(items.filter((x) => x.when !== 'before'))) {
    if (named.has(vendor)) continue;
    const order = ['must-not', 'unclear', 'ping', 'loaded', 'allowed'];
    const top = list.filter((x) => order.includes(x.class)).sort((a, b) => order.indexOf(a.class) - order.indexOf(b.class))[0];
    if (!top || (top.class === 'allowed' && top.kind === 'cookie')) continue;
    out.push({ vendor, product: top.product ?? vendor, category: top.category, class: top.class === 'must-not' ? 'unclear' : top.class, reason: top.class === 'must-not' ? 'was already running before the choice; not seen again on later pages' : top.reason, times: list.length, example: strip(top) });
  }
  return out;
}

/**
 * browser: from openBrowser(). onStep(text): progress.
 * -> { verdict, reason, findings, beforeChoice, otherSeen, refusal, visits, ... , raw: { visits, shots } }
 */
export async function audit(browser, url, { timing = browser.rpTest ? 'local' : 'normal', locale, timezone, shots = true, onStep = () => {} } = {}) {
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  const started = Date.now();
  const o = { url, timing: TIMING[timing], locale: locale ?? localeFor(new URL(url).hostname), timezone, shots };
  onStep('three visits: do nothing, refuse, accept');
  let [nothing, refuse, accept] = await Promise.all(['nothing', 'refuse', 'accept'].map((mode) => visit(browser, { ...o, mode })));
  const raw = [nothing, refuse, accept];
  const done = (verdict, code, reason, extra = {}) => {
    const items = judgeVisit(refuse);
    const f = extra.findings ?? [];
    return {
      version: VERSION, url, finalUrl: refuse.finalUrl ?? url, site: refuse.site ?? null, verdict, code, reason,
      startedAt: iso(started), finishedAt: iso(Date.now()), seconds: Math.round((Date.now() - started) / 100) / 10,
      findings: f, beforeChoice: extra.beforeChoice ?? [], unrepeated: extra.unrepeated ?? [], otherSeen: refuse.answeredAt ? otherSeen(refuse, items, f) : [],
      refusal: extra.refusal ?? null, effect: extra.effect ?? null,
      banner: refuse.banner ?? nothing.banner ?? accept.banner ?? null, consentTool: refuse.state.after?.tool ?? refuse.state.before?.tool ?? accept.state.after?.tool ?? null, platform: platformOf(refuse),
      bannerReturned: refuse.bannerReturned, visits: raw.map((v) => summarise(v, judgeVisit(v))),
      settings: { locale: o.locale, timezone: timezone ?? 'Europe/Prague', browser: `Chromium ${browser.version()}`, lists: listInfo.updated },
      limits: LIMITS, raw,
    };
  };

  // A tracker that fires before any answer is seen in all three visits; it must be in at least two to be reported.
  const early = () => {
    const per = raw.filter((v) => !v.blocked && v.banner).map((v) => { const items = judgeVisit(v); return { v, g: groupByVendor(items.filter((x) => x.class === 'must-not' && (x.when === 'before') && (x.page === 0 || v.mode === 'nothing'))), items }; });
    const count = new Map();
    for (const p of per) for (const k of p.g.keys()) count.set(k, [...(count.get(k) ?? []), p]);
    return [...count].filter(([, l]) => l.length >= 2).map(([vendor, l]) => makeFinding(vendor, { sure: l[0].g.get(vendor), all: l[0].items.filter((x) => x.vendor === vendor) }, l[0].v, { sure: l[1].g.get(vendor) }, { phase: 'before-choice' }));
  };

  if (refuse.blocked || (refuse.crashed && !refuse.answeredAt)) {
    onStep('trying the refusing visit again');
    refuse = await visit(browser, { ...o, mode: 'refuse' }); raw.push(refuse);
    if (refuse.blocked || refuse.crashed) return done('unclear', refuse.blocked ? 'blocked' : 'error', refuse.blocked ? `We could not look at the site: ${refuse.blocked.why}.` : 'The visit broke off before it was complete.');
  }
  const seenBanner = raw.filter((v) => v.banner);
  if (raw.some((v) => v.wall)) return done('wall', 'wall', 'The site asks visitors to agree or pay. It offers no plain refusal, so there is nothing to test.');
  if (!refuse.banner && seenBanner.length) {
    onStep('the banner did not show in the refusing visit; trying again');
    refuse = await visit(browser, { ...o, mode: 'refuse' }); raw.push(refuse);
    if (!refuse.banner) return done('unclear', 'banner-came-and-went', 'The consent banner showed in some visits and not in others.');
  }
  if (!refuse.banner) {
    const hint = raw.map((v) => v.hint).find(Boolean);
    if (hint) return done('unclear', 'question-not-read', `Something on the page looks like a question about cookies (${hint.buttons.slice(0, 4).map((b) => `"${b}"`).join(', ') || 'no button we could read'}), but we could not answer it, so a refusal could not be tested.`);
    // No question asked. What runs is listed, but there was no refusal it could ignore.
    const items = judgeVisit(refuse); const again = groupByVendor(judgeVisit(nothing).filter((x) => x.class === 'must-not'));
    const beforeChoice = [...groupByVendor(items.filter((x) => x.class === 'must-not'))].filter(([k]) => again.has(k)).map(([vendor, sure]) => makeFinding(vendor, { sure, all: items.filter((x) => x.vendor === vendor) }, refuse, { sure: again.get(vendor) }, { phase: 'before-choice' }));
    return done('no-banner', 'no-banner', 'No consent banner appeared, so there was nothing to refuse.', { beforeChoice });
  }

  let proof = refusalProof(refuse);
  if (!proof.ok && !refuse.answer?.noRefuseOption) {
    onStep('the refusal could not be confirmed; trying again');
    const again = await visit(browser, { ...o, mode: 'refuse' }); raw.push(again);
    const p2 = refusalProof(again);
    if (p2.ok) { refuse = again; proof = p2; }
  }
  const beforeChoice = early();
  if (!proof.ok) {
    return refuse.answer?.noRefuseOption
      ? done('unclear', 'no-refuse-button', 'The banner has no button to refuse that we could find, so a refusal could not be tested.', { beforeChoice, refusal: proof })
      : done('unclear', 'refusal-not-confirmed', `We could not confirm a refusal: ${proof.why}.`, { beforeChoice, refusal: proof });
  }

  // What differs between the accepting and the refusing visitor shows whether the button does anything at all.
  const sentAfter = (v) => new Set([...groupByVendor(judgeVisit(v).filter((x) => x.when !== 'before' && x.class === 'must-not')).keys()]);
  const effect = () => { const yes = accept.answeredAt ? sentAfter(accept) : null; const no = sentAfter(refuse); return yes && { afterAccept: [...yes], afterRefuse: [...no], stopped: [...yes].filter((k) => !no.has(k)) }; };

  const first = afterRefusal(refuse, judgeVisit(refuse));
  // For each tracker the stronger finding: it sent something, or else its identifier was left in place.
  const strong = (g) => (g?.sure.length ? { ...g, phase: 'after-refusal' } : g?.left.length ? { ...g, sure: g.left, phase: 'left-in-place' } : null);
  const suspects = [...first].map(([k, g]) => [k, strong(g)]).filter(([, g]) => g);
  const doubts = [...first].filter(([, g]) => !strong(g));
  if (suspects.length) {
    // Never report what was seen once: the same tracker must come back in a second clean browser.
    onStep('something was seen after refusing; checking it again in a new clean browser');
    const runs = [];
    for (let i = 0; i < 2; i++) {
      const v = await visit(browser, { ...o, mode: 'refuse', pages: refuse.nextPages, shots: false }); raw.push(v);
      if (refusalProof(v).ok && !v.crashed) runs.push(afterRefusal(v, judgeVisit(v)));
      if (runs.some((r) => suspects.some(([k, g]) => strong(r.get(k))?.phase === g.phase))) break;
    }
    const confirmed = suspects.map(([k, g]) => [k, g, runs.map((r) => strong(r.get(k))).find((s) => s?.phase === g.phase)]).filter(([, , s]) => s);
    if (confirmed.length) {
      const findings = confirmed.map(([k, g, s]) => makeFinding(k, g, refuse, s, { phase: g.phase }));
      const sent = findings.filter((f) => f.phase === 'after-refusal'); const left = findings.filter((f) => f.phase === 'left-in-place');
      const kept = left.length ? `Identifiers set before the choice were left in place: ${left.map((f) => `${f.product} (${[...new Set(f.evidence.map((e) => e.name))].slice(0, 3).join(', ')})`).join(', ')}.` : '';
      const n = sent.length;
      return done('ignores', n ? 'seen-after-refusal' : 'left-in-place', !n ? `After Reject was pressed, no tracker was seen sending data. ${kept} Seen again in a second clean browser.` : `After Reject was pressed, ${n === 1 ? 'one tracker' : `${n} trackers`} still sent data: ${sent.map((f) => f.product).join(', ')}. ${kept ? `${kept} ` : ''}Seen again in a second clean browser.`,
        { findings, beforeChoice, refusal: proof, effect: effect(), unrepeated: suspects.filter(([k]) => !confirmed.some(([c]) => c === k)).map(([k]) => k) });
    }
    return done('unclear', 'seen-once', `${suspects.map(([k]) => k).join(', ')} was seen once after refusing but not again, so we do not report it as a finding.`, { beforeChoice, refusal: proof, effect: effect(), unrepeated: suspects.map(([k]) => k) });
  }
  if (doubts.length) return done('unclear', 'cannot-tell', `After refusing, from outside we cannot tell whether visitors are still tracked. ${doubts.map(([k, g]) => `${k}: ${(g.unsure.find((x) => x.kind === 'request') ?? g.unsure[0]).reason}`).slice(0, 3).join('. ')}.`, { beforeChoice, refusal: proof, effect: effect() });
  const e = effect();
  return done('honours', e?.stopped.length ? 'stops' : 'nothing-seen', e?.stopped.length
    ? `After Reject was pressed, no tracker sent data. After Accept, ${e.stopped.join(', ')} did, so the button makes a difference.`
    : 'After Reject was pressed, no tracker sent data. None was seen after Accept either.', { beforeChoice, refusal: proof, effect: e });
}

export const LIMITS = [
  'A check covers the pages, the time and the browser named in it. Other pages, countries or visits can differ.',
  'Data that the site\'s own server passes on to others cannot be seen from a browser.',
  'This is a record of what was observed. It is not legal advice and does not say whether a law was broken.',
];

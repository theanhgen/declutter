// Turns what the reader found into a rule file, and checks a change against the repo's own limits (CLAUDE.md,
// D5/D8/D9) before it is ever run or shown to a person.
import fs from 'node:fs';
import path from 'node:path';
import { hostMatches, validData } from '../extension/lib.js';

export const read = (root, p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
export const rulesOf = (root) => fs.readdirSync(path.join(root, 'data/rules-cz')).filter((f) => f.endsWith('.json')).sort().map((file) => ({ file, rule: read(root, `data/rules-cz/${file}`) }));
export const isWall = (name) => /^(cz-)?wall-/.test(name);
export const cleanHost = (raw) => {
  let s = String(raw ?? '').trim();
  if (/^[a-z]+:/i.test(s) && !/^https?:/i.test(s)) return null;
  try { s = new URL(/^https?:/i.test(s) ? s : `https://${s}`).hostname; } catch { return null; }
  s = s.replace(/\.$/, '').toLowerCase();
  return /^([a-z0-9_]([a-z0-9_-]*[a-z0-9_])?\.)+[a-z0-9-]{2,}$/.test(s) && !/^[\d.]+$/.test(s) && !/\.(local|localhost|internal|lan|home|arpa)$/.test(s) ? s : null;
};
const quoted = (s) => s.replace(/[.\-]/g, (c) => (c === '.' ? '\\.' : c));
export const patternFor = (host) => `^https?://([a-z0-9-]+\\.)*${quoted(host.replace(/^www\./, ''))}/`;

// found: { refuse, accept, settings?, toggles?, frameUrl?, slow?, early? } with one selector chosen for each. slow: the
// page listens late. early: the refusal's selector already finds a button on the first screen, so the switches are waited for.
export function makeRule({ host, found, old, note, closing = true, names = [] }) {
  const base = host.replace(/^www\./, '');
  let name = old?.rule.name ?? base.replace(/\.[a-z]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  while (!old && names.includes(name)) name = `${name}-2`;
  const { refuse, accept, settings, toggles = [], frameUrl, slow, early } = found;
  const firstShown = settings ?? refuse;
  const gone = (sel) => ({ waitForVisible: sel, check: 'none', timeout: 5000 });
  const off = toggles.flatMap((t) => (t.choose ? [{ waitForThenClick: t.on }] : [{ click: t.on, all: true, optional: true }]));
  const optOut = [...(settings ? [...(slow ? [{ wait: 1500 }] : []), { waitForThenClick: settings }, ...(early ? [{ waitFor: toggles[0].any, timeout: 5000 }] : []), { waitForVisible: refuse, timeout: 5000 }] : slow ? [{ wait: 1500 }] : []), ...off, { waitForThenClick: refuse },
    ...(closing ? [gone(refuse), ...(settings ? [gone(settings)] : [])] : [])];
  return {
    name,
    _comment: note,
    runContext: frameUrl ? { urlPattern: framePattern(frameUrl), main: false, frame: true } : { urlPattern: patternFor(host) },
    detectCmp: [{ exists: firstShown }],
    detectPopup: [{ visible: firstShown }],
    optIn: [{ waitForThenClick: accept ?? firstShown }],
    optOut,
    test: [{ ...gone(firstShown), timeout: 3000 }],
  };
}
function framePattern(url) {
  const u = new URL(url);
  const first = u.pathname.split('/').filter(Boolean).slice(0, 2).filter((p) => /^[a-z0-9._-]{1,40}$/i.test(p) && !/\d{4,}/.test(p));
  return `^https?://${quoted(u.hostname)}/${first.map(quoted).join('/')}`;
}

const STEPS = new Set(['exists', 'visible', 'waitFor', 'waitForVisible', 'click', 'waitForThenClick', 'check', 'timeout', 'all', 'optional', 'retry', 'retryInterval', 'wait']);
// Reasons this change must not be proposed; [] when it is fine.
export function checkRule(rule, { data, others = [], closing = true }) {
  const bad = [];
  if (isWall(rule.name)) bad.push('a wall rule');
  if (others.includes(rule.name)) bad.push(`the name ${rule.name} is taken`);
  for (const k of ['detectCmp', 'detectPopup', 'optIn', 'optOut']) if (!Array.isArray(rule[k]) || !rule[k].length) bad.push(`${k} is empty`);
  for (const step of ['detectCmp', 'detectPopup', 'optIn', 'optOut', 'test'].flatMap((k) => rule[k] ?? [])) {
    for (const k of Object.keys(step)) if (!STEPS.has(k)) bad.push(`step "${k}" is not allowed (D8: rules carry no code, and hiding is not refusing)`);
  }
  if (rule.cosmetic || rule.prehideSelectors) bad.push('it hides things');
  const src = rule.runContext?.urlPattern;
  let re = null;
  try { re = new RegExp(src); } catch { bad.push('the address pattern does not compile'); }
  if (!src?.startsWith('^http')) bad.push('no address pattern');
  if (re) for (const w of data.walls) if ([w, `www.${w}`, `x.${w}`].some((h) => re.test(`https://${h}/`))) bad.push(`it covers the wall ${w} (D5, D9)`);
  const end = rule.optOut?.at(-1);
  if (closing && !(end?.waitForVisible && end.check === 'none')) bad.push('the refusal does not end with a check that the banner is gone');
  if (!validData({ schema: 1, generated: 'x', shorts: { hide: [], cards: [] }, consent: { walls: [], disabledCmps: [], rules: [rule] } })) bad.push('not a valid rule');
  return bad;
}
export const onWall = (host, data) => hostMatches(host, data.walls);

// change: { rule: { file, json }, site: { host, expect, note }, disable: name | null, skip: { host, reason, through } | null }
// -> { path: new text } for a copy of the repo at root.
export function filesOf(root, change) {
  const out = {};
  if (change.rule) out[`data/rules-cz/${change.rule.file}`] = `${JSON.stringify(change.rule.json, null, 2)}\n`;
  if (change.disable) {
    const c = read(root, 'data/consent.json');
    if (!c.disabledCmps.includes(change.disable)) { c.disabledCmps.push(change.disable); out['data/consent.json'] = `${JSON.stringify(c, null, 2)}\n`; }
  }
  if (change.site) {
    const s = read(root, 'canary/sites.json');
    const at = s.sites.findIndex((x) => x.host === change.site.host);
    if (at < 0) s.sites.push(change.site); else s.sites[at] = { ...s.sites[at], ...change.site };
    out['canary/sites.json'] = `${JSON.stringify(s, null, 1)}\n`;
  }
  if (change.skip) {
    const s = read(root, 'canary/reports-skip.json');
    s[change.skip.host] = { reason: change.skip.reason, through: change.skip.through };
    out['canary/reports-skip.json'] = `${JSON.stringify(s, null, 2)}\n`;
  }
  return out;
}
export function writeFiles(root, files) {
  for (const [p, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), text); }
}

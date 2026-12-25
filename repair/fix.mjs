// One reported site -> a proposed rule fix with proof, waiting for a person (D7). Never merges, pushes or publishes.
//   node repair/fix.mjs <host> [--out <folder>] [--reported <date>] [--browser <the reporter's>]
// Writes <out>/result.json, report.html, before/after pictures, and change/ (the files as they would be in the repo).
// Outcomes: proven | nothing (nothing to refuse, with evidence) | person (needs a person, with the reason).
// For local test sites: --http, --browser-arg <switch> (repeatable), --pace <0.3..1>.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, checks, visitAccept, visitNone, visitRule, visitSettings } from './prove.mjs';
import { address, ask, open, pause, visit } from './page.mjs';
import { reportPage } from './report.mjs';
import { checkRule, cleanHost, filesOf, makeRule, onWall, read, rulesOf, writeFiles } from './rule.mjs';

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOT_CHECKED = ['Safari: not checked. Everything here ran in Chromium; WebKit was not run', 'iPhone and iPad (layout, Safari’s site permission, its background page stopping)', 'visitors from another country or signed in', 'whether the refusal is still kept after days'];

export async function fix(raw, { out, root = repo, reported = '', browser = '', opts = {} } = {}) {
  const startedAt = new Date().toISOString();
  const host = cleanHost(raw);
  opts = { pace: 1, http: false, args: [], ...opts };
  const result = { host: host ?? String(raw).slice(0, 100), reported, startedAt, outcome: 'person', reason: '', why: '', checks: [], notChecked: [...NOT_CHECKED] };
  const day = startedAt.slice(0, 10);
  const dir = path.resolve(out ?? path.join(root, 'repair/out', `${(host ?? 'bad-address').replace(/[^a-z0-9.-]/g, '')}-${startedAt.replace(/[:.]/g, '-')}`));
  fs.mkdirSync(dir, { recursive: true });
  const end = (outcome, reason, more = {}) => {
    // "Fine in Chromium" says little about a report from Safari: 8 of the first 11 closed as "not reproduced" came from there.
    if (outcome === 'nothing' && /safari|ios|iphone/i.test(browser) && ['works', 'no banner'].includes(more.why)) {
      return end('person', `${reason}. But the report came from Safari, which was not checked: look at it on a Mac or an iPhone`, more);
    }
    Object.assign(result, more, { outcome, reason, endedAt: new Date().toISOString(), folder: dir });
    result.minutes = Math.round((Date.parse(result.endedAt) - Date.parse(startedAt)) / 600) / 100;
    if (outcome === 'nothing' && host) result.change = { skip: { host, reason: `${reason} (repair line, ${day}; checked in Chromium, Safari not checked)`, through: day } };
    if (outcome === 'person') delete result.change;
    if (result.change) { result.files = filesOf(root, result.change); writeFiles(path.join(dir, 'change'), result.files); }
    fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result, null, 1));
    fs.writeFileSync(path.join(dir, 'report.html'), reportPage(result));
    return result;
  };
  if (!host) return end('person', 'the report’s address is not a website address');
  const data = read(root, 'data/consent.json');
  const drops = [];
  try {
    // ---- the site as a new visitor ----
    const none = await visitNone(host, opts, dir);
    if (onWall(host, data)) return end(none.stop === 'not loaded' ? 'person' : 'nothing', none.stop === 'not loaded' ? 'the site did not load' : 'a pay-or-consent wall on the wall list: left alone by design (D5, D9)', { why: 'wall' });
    if (none.stop === 'not loaded') return end('person', `the site did not load: ${none.detail}`);
    if (none.stop) return await nothing(none);
    const landed = new URL(none.url).hostname;
    if (onWall(landed, data)) return end('nothing', `it leads to ${landed}, a pay-or-consent wall: left alone by design (D5, D9)`, { why: 'wall' });
    result.banner = { text: none.found.text, buttons: none.found.buttons, frame: none.found.main ? '' : none.found.frameUrl };
    if (none.found.refuse.closed) return end('person', 'the banner is in a closed shadow root, which a rule cannot reach (it would need code, D8)');
    if (!none.found.main && !/^https?:/.test(none.found.frameUrl)) return end('person', 'the banner is in a frame without an address of its own, so no rule can be limited to this site');

    const accept = await visitAccept(host, opts, none, dir);
    if (accept.stop) return end('person', accept.stop);

    // ---- the rules as they are now ----
    const now = await build(root);
    drops.push(now.drop);
    let labels = [none.found.refuse.label];
    const base = await visitRule(host, opts, none, now.ext);
    const sites = rulesOf(root).filter(({ rule }) => { try { const re = new RegExp(rule.runContext?.urlPattern ?? '$^'); return re.test(`https://${host}/`) && !re.test('https://nobody-has-this.example/') || rule.name === base.by && !!rule.runContext?.urlPattern && !re.test('https://nobody-has-this.example/'); } catch { return false; } });
    // Other sites on the daily check that the same rule serves: then it is not rewritten for this one.
    const shared = ({ rule }) => read(root, 'canary/sites.json').sites.some((s) => s.host.replace(/^www\./, '') !== host.replace(/^www\./, '') && new RegExp(rule.runContext.urlPattern).test(`https://${s.host}/`));
    const mine = sites.find(({ rule }) => rule.name === base.by) ?? sites.find(({ rule }) => !!rule.runContext.frame === !none.found.main) ?? null;
    const old = mine && !shared(mine) ? mine : null;
    const was = base.clicks.length ? checks({ none, accept, run: base, labels: [...labels, ...base.clicks.map((c) => c.label).filter((l) => labels.includes(l))] }) : null;
    result.before = { state: base.state, rule: base.by, clicked: base.clicks.map((c) => c.label) };
    result.why = !base.by ? (mine ? `the rule ${mine.rule.name} is for this site but no longer finds the banner` : 'no rule matched')
      : base.state === 'failed' ? `the rule ${base.by} matched, but its steps failed`
      : was?.choice.verdict === 'allowed' ? `the rule ${base.by} matched and made the site store a yes: ${was.choice.why}`
      : base.cosmetic ? `the rule ${base.by} only hides the banner` : base.back ? `the rule ${base.by} matched, but the banner came back after a reload`
      : base.state === 'done' && !base.gone ? `the rule ${base.by} says done, but the banner is still there` : `the rule ${base.by} matched (${base.state})`;
    if (was?.ok) return end('nothing', `already refused by the rule ${base.by}: the choice is stored and the banner stays gone`, { checks: was.list, choice: was.choice, why: 'works' });

    // ---- the rule ----
    const found = { accept: accept.accept, refuse: accept.refuse, ...(!none.found.main && { frameUrl: none.found.frameUrl }) };
    let deep = false;
    if (none.found.act === 'settings') {
      const second = await visitSettings(host, opts, none, dir);
      if (!second) return end('person', 'the refusal is not on the first screen, and the settings screen could not be read with certainty');
      if (second.refuse.closed || !second.refuse.selectors.length || second.main !== none.found.main) return end('person', 'the settings screen is somewhere a rule cannot reach');
      deep = true;
      labels = [none.found.refuse.label, second.refuse.label];
      found.settings = second.settings;
      found.refuse = second.refuse.selectors[0];
      found.toggles = switches(second.toggles);
    } else if (none.found.act === 'save') found.toggles = switches(none.found.toggles);
    if (!found.refuse) return end('person', 'the refuse button has nothing steady to find it by: it did not match again in a new profile');
    if (found.toggles === null) return end('person', 'the banner’s switches have nothing steady to find them by');

    const { rules } = { rules: rulesOf(root) };
    const builtIn = read(root, 'node_modules/@duckduckgo/autoconsent/rules/rules.json').autoconsent;
    const names = [...rules.map((r) => r.rule.name), ...builtIn.map((r) => r.name)];
    // An upstream rule for this very site that fails or misleads is switched off, as the repo does for others.
    const upstream = builtIn.find((r) => r.name === base.by && r.runContext?.urlPattern);
    const tries = [{ closing: true }];
    let last = null;
    for (let i = 0; i < tries.length && i < 3; i++) {
      const { closing, retry } = tries[i];
      const note = `${none.found.text.slice(0, 60).trim()}… Refuse is “${labels.at(-1)}”${found.settings ? ` behind “${labels[0]}”` : ''}. Written by the repair line for a user report, ${day}; before: ${result.why.slice(0, 160)}. Proven in Chromium: the refusal is stored, the banner stays gone; Safari not checked.${closing ? '' : ' No closing check: the page (or the banner’s frame) goes away with the click and would interrupt it.'}`;
      const rule = makeRule({ host, found, old, note, closing, names });
      if (retry) rule.optOut.filter((s) => s.waitForThenClick === found.refuse).forEach((s) => { s.retry = 2; });
      if (old && none.found.main && !old.rule.runContext.frame) rule.runContext = old.rule.runContext;
      let file = old?.file ?? `${rule.name}.json`;
      if (!old && rules.some((r) => r.file === file)) file = `${rule.name}-repair.json`;
      const bad = checkRule(rule, { data, others: names.filter((n) => n !== old?.rule.name), closing });
      if (bad.length) return end('person', `the rule breaks the repo’s limits: ${bad[0]}`);
      const change = { rule: { file, json: rule }, site: { host, expect: 'done', note: `user report${reported ? ` ${reported.slice(0, 10)}` : ''}; rule by the repair line ${day}` }, disable: upstream?.name ?? null, skip: null };
      const made = await build(root, filesOf(root, change));
      drops.push(made.drop);
      const run = await visitRule(host, opts, none, made.ext, dir, deep);
      const proof = checks({ none, accept, run, labels, toggles: !!found.toggles?.length, name: rule.name });
      last = { proof, change, run };
      if (proof.ok) {
        const session = run.stored.length && run.stored.filter((e) => proof.choice.evidence.some((t) => t.includes(e.key))).every((e) => e.session) && proof.choice.evidence.length;
        return end('proven', result.why, { change, checks: proof.list, choice: proof.choice, notChecked: [...result.notChecked, ...(old ? [`other sites the rewritten rule ${old.rule.name} may cover`] : []), ...(none.second ? [] : ['a second page: the site links to none, so the same page was opened in a new tab']), ...(session ? ['the site itself keeps this refusal only until the browser is closed'] : [])] });
      }
      // The click was made and the page or frame left with it, taking the closing check along.
      if (run.state !== 'done' && run.gone && run.clicks.length && closing) tries.push({ closing: false, retry });
      // The click came before the page was listening.
      else if (run.clicks.length && !run.gone && !retry && !deep) tries.push({ closing, retry: true });
    }
    const f = last.proof.failed;
    const first = f.find((c) => /stored choice/.test(c.what) && last.proof.choice.verdict === 'allowed') ?? f[0];
    return end('person', `a rule was tried but not proven. Failed: ${first.what}${first.detail ? ` (${first.detail})` : ''}`, { checks: last.proof.list, choice: last.proof.choice, tried: last.change.rule.json });
  } catch (e) {
    return end('person', `the repair line failed on this site: ${String(e.message ?? e).split('\n')[0].slice(0, 200)}`, { crashed: true });
  } finally { drops.forEach((d) => d()); }

  // No banner with a way to refuse: say why, and only say "nothing" on evidence.
  async function nothing(none) {
    const views = none.views ?? [];
    const evidence = { views: views.map((v) => ({ url: v.url, why: v.why, traces: v.traces, buttons: v.controls?.buttons })) };
    if (views.some((v) => v.why === 'wall' || v.why === 'price')) return end('nothing', 'a pay-or-consent wall: there is no free way to refuse, and walls are never refused (D5, D9). It is not on the wall list yet; adding it there is a person’s decision', { evidence, why: 'wall' });
    const only = views.map((v) => v.controls).find(Boolean);
    if (only && !only.kinds.some((k) => ['reject', 'nec', 'no', 'settings', 'save', 'pay'].includes(k))) return end('nothing', `the notice has no way to refuse, only: ${only.buttons.join(', ')}`, { evidence, why: 'accept only' });
    if (none.blocked) return end('person', none.blocked === 'login' ? 'the site shows a login page to a new visitor; what is behind it was not seen' : 'the site shows a bot check instead of its page', { evidence });
    if (none.status >= 400) return end('person', `the site answered with error ${none.status}`, { evidence });
    if (only || views.some((v) => v.traces.length)) return end('person', `something about cookies is on the page, but it is not certain what refuses it${only ? `: ${only.buttons.join(', ')}` : ''}`, { evidence });
    // Nothing at all: look once more, the size of a phone, before believing it.
    const phone = await open({ opts, mobile: true });
    try {
      const page = await phone.ctx.newPage();
      const load = await visit(phone, page, address(host, opts));
      await pause(9000 * opts.pace);
      await page.screenshot({ path: path.join(dir, 'phone.png'), timeout: 15000 }).catch(() => {});
      const again = (await ask(page, 'look')).map((r) => r.value);
      if (load.error || !again.length) return end('person', 'no banner on a desktop, and the phone-sized page did not load', { evidence });
      if (again.some((v) => v.act || v.traces.length)) return end('person', 'a banner shows on a phone-sized page only; a rule for it cannot be proven by the desktop checks', { evidence });
    } finally { await phone.close().catch(() => {}); }
    return end('nothing', 'no banner: a new visitor in Chromium saw none, on a desktop or a phone-sized page', { evidence, why: 'no banner' });
  }
}
function switches(list) {
  const out = [];
  for (const t of list ?? []) {
    const s = t.selectors[0];
    if (!s) return null;
    const on = [s].flat();
    if (on.at(-1).startsWith('xpath')) return null;
    const path = [...on.slice(0, -1), on.at(-1) + (t.choose ? '' : { input: ':checked', checked: '[aria-checked=true]', pressed: '[aria-pressed=true]' }[t.type])];
    out.push({ choose: t.choose, on: path.length === 1 ? path[0] : path });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args.splice(i, 2)[1]; };
  const extra = [];
  for (let v; (v = opt('browser-arg'));) extra.push(v);
  const out = opt('out'), reported = opt('reported'), browser = opt('browser'), pace = Number(opt('pace') ?? 1), root = opt('root');
  const http = args.includes('--http');
  const host = args.find((a) => !a.startsWith('--'));
  if (!host) { console.error('usage: node repair/fix.mjs <host> [--out <folder>] [--reported <date>]'); process.exit(2); }
  const r = await fix(host, { out, reported, browser, ...(root && { root: path.resolve(root) }), opts: { http, args: extra, pace } });
  console.log(`${r.host}: ${{ proven: 'PROVEN, waiting for approval', nothing: 'NOTHING TO REFUSE', person: 'NEEDS A PERSON' }[r.outcome]} (${r.minutes} min)\n  ${r.reason}`);
  for (const c of r.checks) console.log(`  ${c.ok ? 'ok ' : 'NO '} ${c.what}${c.detail ? ` (${c.detail.slice(0, 140)})` : ''}`);
  console.log(`  not checked: Safari, iPhone. ${path.join(r.folder, 'report.html')}`);
  process.exit({ proven: 0, nothing: 0, person: 3 }[r.outcome]);
}

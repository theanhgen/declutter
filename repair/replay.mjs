// Replays past reports with their fixes taken away, to measure the repair line. The list is chosen by someone else and
// kept away from whoever builds the line: this prints totals only (names and reasons go to --out).
//   node repair/replay.mjs <reports.json> [--out <folder>] [--answers <answers.json>] [--workers 2]
// reports.json: [{ "host", "at"?, "browser"?, "remove"?: ["data/rules-cz/x.json", …] }]. The rules, canary entry, skip
// note and switched-off upstream rule of each host are taken out by themselves; "remove" is for a fix without the
// site's name in its address pattern (a rule for a whole banner product).
// The line works on a copy without git history, docs or the published rule list, and GitHub cannot be reached from its
// browser. Then, outside that copy, every "proven" is compared with the known fix: both run in new profiles and must
// make the site store the same. Where they differ, or cannot be compared, a person decides: --answers { "host": "right" | "wrong" }.
// Pass: at least 27 of 30 (90%) fixed within the hour, and no wrong fix marked as proven.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyRepo, grep } from './copy.mjs';
import { fix, repo } from './fix.mjs';
import { sameChoice } from './judge.mjs';
import { build, visitNone, visitRule } from './prove.mjs';
import { cleanHost, read, rulesOf, writeFiles } from './rule.mjs';

const OFFLINE = ['theanhgen.github.io', 'github.com', '*.github.com', '*.githubusercontent.com'].map((h) => `MAP ${h} ~NOTFOUND`).join(', ');
const NOBODY = 'https://nobody-has-this.example/';

// Takes the fixes of these reports out of the copy at dir. -> { removed: string[], left: string[] }
export function strip(dir, reports) {
  const removed = [], left = [];
  const builtIn = read(dir, 'node_modules/@duckduckgo/autoconsent/rules/rules.json').autoconsent;
  const hits = (rule, host) => { const p = rule.runContext?.urlPattern; if (!p) return false; const re = new RegExp(p); return !re.test(NOBODY) && [host, host.replace(/^www\./, ''), `www.${host}`].some((h) => re.test(`https://${h}/`)); };
  const consent = read(dir, 'data/consent.json'), sites = read(dir, 'canary/sites.json'), skip = read(dir, 'canary/reports-skip.json');
  for (const r of reports) {
    const host = cleanHost(r.host ?? r.url), base = host.replace(/^www\./, '');
    const same = (h) => h.replace(/^www\./, '') === base;
    for (const file of r.remove ?? []) {
      if (!/^data\/rules-cz\/[^/]+\.json$/.test(file)) throw new Error(`"remove" takes rule files only: ${file}`);
      if (fs.existsSync(path.join(dir, file))) { fs.rmSync(path.join(dir, file)); removed.push(file); }
    }
    for (const { file, rule } of rulesOf(dir)) if (!/^(cz-)?wall-/.test(rule.name) && hits(rule, host)) { fs.rmSync(path.join(dir, 'data/rules-cz', file)); removed.push(`data/rules-cz/${file}`); }
    consent.disabledCmps = consent.disabledCmps.filter((n) => { const b = builtIn.find((x) => x.name === n); const off = b && hits(b, host) || n === base || n === base.split('.').at(-2) || n.endsWith(`.${base}`); if (off) removed.push(`disabledCmps ${n}`); return !off; });
    if (sites.sites.some((s) => same(s.host))) removed.push(`sites.json ${base}`);
    sites.sites = sites.sites.filter((s) => !same(s.host));
    for (const h of Object.keys(skip)) if (same(h)) { delete skip[h]; removed.push(`reports-skip.json ${h}`); }
  }
  writeFiles(dir, { 'data/consent.json': JSON.stringify(consent, null, 2), 'canary/sites.json': JSON.stringify(sites, null, 1), 'canary/reports-skip.json': JSON.stringify(skip, null, 2) });
  // Another rule's comment may still name the site: take the comments out, and say where the name is left.
  for (const { file, rule } of rulesOf(dir)) if (rule._comment) { delete rule._comment; writeFiles(dir, { [`data/rules-cz/${file}`]: JSON.stringify(rule, null, 2) }); }
  for (const r of reports) { const base = cleanHost(r.host ?? r.url).replace(/^www\./, ''); for (const f of [...grep(dir, base), ...grep(dir, base.replaceAll('.', '\\\\.'))]) left.push(`${base}: ${f}`); }
  return { removed, left };
}

export async function replay({ reports, out, answers = {}, workers = 2, root = repo, opts = {} }) {
  const { dir, drop } = copyRepo(root);
  opts = { pace: 1, ...opts, args: [...(opts.args ?? [`--host-resolver-rules=${OFFLINE}`])] };
  const traces = strip(dir, reports);
  const rows = [];
  let known;
  try {
    known = await build(root);
    const queue = [...reports];
    await Promise.all(Array.from({ length: Math.min(2, workers) }, async () => {
      while (queue.length) {
        const r = queue.shift(), host = cleanHost(r.host ?? r.url);
        const got = await fix(host, { root: dir, out: path.join(out, host), reported: r.at ?? '', browser: r.browser ?? '', opts });
        const row = { host, outcome: got.outcome, minutes: got.minutes, reason: got.reason, compared: '' };
        if (['proven', 'sends'].includes(got.outcome)) row.compared = await compare(host, got, known.ext, dir, opts).catch((e) => `not compared: ${e.message.split('\n')[0]}`);
        row.right = answers[host] ? answers[host] === 'right' : row.compared === 'same' ? true : null;
        rows.push(row);
        fs.writeFileSync(path.join(out, 'replay.json'), JSON.stringify({ traces, rows }, null, 1));
      }
    }));
  } finally { known?.drop(); drop(); }
  const made = rows.filter((r) => ['proven', 'sends'].includes(r.outcome)), proven = rows.filter((r) => r.outcome === 'proven');
  const score = { reports: rows.length, fixed: proven.filter((r) => r.right && r.minutes <= 60).length, sends: made.filter((r) => r.outcome === 'sends' && r.right && r.minutes <= 60).length, wrong: made.filter((r) => r.right === false).length, open: made.filter((r) => r.right === null).length,
    person: rows.filter((r) => r.outcome === 'person').length, unseen: rows.filter((r) => r.outcome === 'unseen').length, nothing: rows.filter((r) => r.outcome === 'nothing').length, longest: Math.max(0, ...rows.map((r) => r.minutes)), traces: traces.left.length };
  score.pass = score.fixed >= Math.ceil(rows.length * 0.9) && !score.wrong && !score.open;
  return { rows, traces, score };
}
async function compare(host, got, knownExt, dir, opts) {
  const none = await visitNone(host, opts, path.join(got.folder));
  if (none.stop) return `not compared: ${none.stop}`;
  const mine = await build(dir, got.files);
  try {
    const a = await visitRule(host, opts, none, mine.ext), b = await visitRule(host, opts, none, knownExt);
    if (!b.gone || b.back) return 'not compared: the known fix no longer holds';
    if (!a.gone || a.back) return 'differs: the banner came back';
    const c = sameChoice(a, b, none);
    return !c.comparable ? 'not compared: nothing readable stored' : c.same ? 'same' : `differs: ${c.first.join(' ')} | ${c.second.join(' ')}`;
  } finally { mine.drop(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name, or) => { const i = args.indexOf(`--${name}`); return i < 0 ? or : args.splice(i, 2)[1]; };
  const out = path.resolve(opt('out', path.join(repo, 'repair/out', `replay-${new Date().toISOString().replace(/[:.]/g, '-')}`)));
  const answers = opt('answers'), workers = Number(opt('workers', 2));
  if (!args[0]) { console.error('usage: node repair/replay.mjs <reports.json> [--out <folder>] [--answers <answers.json>]'); process.exit(2); }
  fs.mkdirSync(out, { recursive: true });
  const { score: s } = await replay({ reports: JSON.parse(fs.readFileSync(args[0], 'utf8')), out, workers, answers: answers ? JSON.parse(fs.readFileSync(answers, 'utf8')) : {} });
  console.log(`fixed within the hour: ${s.fixed}/${s.reports}\nrefused, but the site still sends data (not counted as fixed): ${s.sends}\nwrong, though marked as proven or refused: ${s.wrong}\nproven, still to be judged by a person: ${s.open}\nneeds a person: ${s.person}; nothing to refuse: ${s.nothing}; could not see the site: ${s.unseen}; longest ${s.longest} min`);
  if (s.traces) console.log(`the copy still names ${s.traces} site(s) somewhere: see replay.json, "left"`);
  console.log(`${s.pass ? 'PASS' : 'NOT PASSED'} (${out})`);
  process.exit(s.pass ? 0 : 1);
}

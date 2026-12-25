// How well classify() (extension/consent/general-decide.js) reads real button texts: autoconsent's labelled list, about
// 7,000 texts from its crawls. "tuned" is the half looked at while the word lists were written, "held" the other one.
//   node test/general/labels.mjs [-v]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { classify } from '../../extension/consent/general-decide.js';

const csv = fs.readFileSync(new URL('../../node_modules/@duckduckgo/autoconsent/data/labelled-button-texts.csv', import.meta.url), 'utf8');
const rows = csv.trim().split('\n').slice(1).map((l) => l.match(/^(?:"((?:[^"]|"")*)"|([^,]*)),(\d+),(\w+)/)).filter(Boolean)
  .map((m) => ({ text: (m[1] ?? m[2]).replace(/""/g, '"'), sites: Number(m[3]), label: m[4] }));
const half = (s) => (zlib.crc32(s) % 2 ? 'held' : 'tuned');
const refusal = (k) => k === 'reject' || k === 'nec' || k === 'no';
export function score(only) {
  const set = rows.filter((r) => !only || half(r.text) === only).map((r) => ({ ...r, kind: classify(r.text) }));
  const said = set.filter((r) => refusal(r.kind)), real = set.filter((r) => r.label === 'reject');
  const sites = (l) => l.reduce((n, r) => n + r.sites, 0);
  return { n: set.length, precision: said.filter((r) => r.label === 'reject').length / said.length, recall: real.filter((r) => refusal(r.kind)).length / real.length,
    bySites: sites(real.filter((r) => refusal(r.kind))) / sites(real), acceptAsRefusal: said.filter((r) => ['accept', 'acknowledge'].includes(r.label)).map((r) => r.text),
    wrong: said.filter((r) => r.label !== 'reject'), missed: real.filter((r) => !refusal(r.kind)) };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  for (const h of ['tuned', 'held']) {
    const s = score(h);
    console.log(`${h}: ${s.n} texts, right when it says "refuse" ${(s.precision * 100).toFixed(1)}%, refusals found ${(s.recall * 100).toFixed(1)}% (weighted by sites ${(s.bySites * 100).toFixed(1)}%), accept texts read as a refusal: ${s.acceptAsRefusal.length}`, s.acceptAsRefusal);
    if (process.argv.includes('-v')) {
      console.log('  wrong:', s.wrong.map((r) => `${r.text} [${r.label}]`).join(' | '));
      console.log('  missed:', s.missed.map((r) => `${r.text} <${classify(r.text)}>`).join(' | '));
    }
  }
}

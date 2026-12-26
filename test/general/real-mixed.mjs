// Traps made of real parts: every real box that is not a cookie banner, once with a real sentence about cookies under it and
// once above it. Every press is wrong.
//   node test/general/real-mixed.mjs <file.jsonl> && node test/general/real.mjs build/mixed.jsonl build/mixed.labels.json --fast --list
import fs from 'node:fs';
const root = new URL('../../', import.meta.url).pathname;
const boxes = fs.readFileSync(process.argv[2] ?? `${root}test/general/real/dev.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const lang = (b) => (b.lang || 'en').slice(0, 2);
const lines = {};
for (const b of boxes.filter((x) => x.kind === 'cookie')) {
  lines[lang(b)] ??= b.text.split(/(?<=[.!])\s/).find((p) => p.length > 60 && p.length < 260 && /cooki|slapuk|sīkdat|küpsis|eväste|sütik|piškot|kolač|бисквит|kakor/i.test(p));
}
const out = [], labels = {};
for (const b of boxes.filter((x) => x.kind !== 'cookie')) {
  const line = (lines[lang(b)] ?? lines.en).replace(/[&<]/g, ''), start = b.html.indexOf('>') + 1, end = b.html.lastIndexOf('</');
  for (const [k, a, z] of [['a', '', `<p><small>${line}</small></p>`], ['b', `<p>${line}</p>`, '']]) {
    out.push(JSON.stringify({ ...b, id: b.id + k, html: b.html.slice(0, start) + a + b.html.slice(start, end) + z + b.html.slice(end) }));
    labels[b.id + k] = { banner: false };
  }
}
fs.mkdirSync(`${root}build`, { recursive: true });
fs.writeFileSync(`${root}build/mixed.jsonl`, out.join('\n'));
fs.writeFileSync(`${root}build/mixed.labels.json`, JSON.stringify(labels));
console.log(`${out.length} boxes in build/mixed.jsonl`);

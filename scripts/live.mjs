// Checks a list of real websites and, if the list holds the right answers, scores them.
//   node scripts/live.mjs sites.txt [--out results.jsonl] [--workers 2]
// One site per line: "www.example.com" or "www.example.com,honours". Stops and goes on where it left off.
// Results stay on this machine. Do not publish a site's name as cheating without the owner's review.
import fs from 'node:fs';
import { audit } from '../src/audit/audit.mjs';
import { liveProxy, openBrowser } from '../src/audit/browser.mjs';
import { checkPublic, cleanUrl } from '../src/server/target.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const out = opt('out', 'data/run/live.jsonl'); const workers = Number(opt('workers', 2));
if (!args[0]) { console.log('usage: node scripts/live.mjs sites.txt [--out results.jsonl] [--workers 2]'); process.exit(2); }
const list = fs.readFileSync(args[0], 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean).map((l) => { const [url, truth] = l.split(/[,\s]+/); return { url: cleanUrl(url), truth }; });
const lines = () => (fs.existsSync(out) ? fs.readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const have = new Set(lines().map((r) => r.input)); const queue = list.filter((s) => !have.has(s.url));
console.log(`${list.length} sites, ${queue.length} to do`);
fs.mkdirSync(out.replace(/[^/]*$/, '') || '.', { recursive: true });
await Promise.all(Array.from({ length: workers }, async () => {
  while (queue.length) {
    const s = queue.shift(); let r; let browser;
    try { await checkPublic(s.url, { viaProxy: Boolean(liveProxy()) }); browser = await openBrowser(); const { raw, ...x } = await audit(browser, s.url, { shots: false }); r = x; } catch (e) { r = { verdict: 'unclear', code: 'error', reason: e.message.split('\n')[0], findings: [] }; }
    await browser?.close().catch(() => {});
    fs.appendFileSync(out, `${JSON.stringify({ input: s.url, ...r })}\n`);
    console.log(`${s.url} ${r.verdict} ${r.code} ${r.seconds ?? '-'} s`);
  }
}));
const truth = new Map(list.filter((s) => s.truth).map((s) => [s.url, s.truth])); const done = lines().filter((r) => truth.has(r.input));
if (done.length) {
  const right = done.filter((r) => r.verdict === truth.get(r.input)).length;
  const accused = done.filter((r) => r.verdict === 'ignores' && truth.get(r.input) !== 'ignores');
  console.log(`right: ${right} of ${done.length} (${(100 * right / done.length).toFixed(1)} %), honest sites accused: ${accused.length}, could not tell: ${done.filter((r) => r.verdict === 'unclear').length}`);
}

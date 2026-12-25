#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

process.removeAllListeners('warning'); // node:sqlite prints an "experimental" notice on some versions
process.on('warning', (w) => { if (!/SQLite/.test(w.message)) console.error(w.message); });

const HELP = `reject-proof - does a website's Reject button work?

  node cli.mjs audit <url> [--json] [--out folder] [--locale cs-CZ] [--timezone Europe/Prague] [--headed]
        A site on this machine works too: http://localhost:3000 or http://shop.localhost:3000.
        --test-port 8443 sends every host name to a local https server on that port (see test/sites).
  node cli.mjs serve [--port 8080] [--host 127.0.0.1]      dashboard, HTTP interface and daily checks
  node cli.mjs setup --agency "Name" --email you@example.com   first agency and login (password from RP_PASSWORD or typed)
  node cli.mjs due                                          run what is due now, then stop (for cron instead of serve)
  node cli.mjs verify [exported-record.json]                check the records in the data folder, or one exported file
  node cli.mjs demo                                         clearly marked demo agency, checked against local test shops

Settings (environment): RP_DATA (default ./data/run), RP_WORKERS (default 2), RP_ORIGIN (public address, https://...),
RP_PROXY (http://host:port for the audited visits), RP_TRUST_PROXY=1 (behind a reverse proxy), RP_NO_SANDBOX=1 (see README)`;

const [command, ...rest] = process.argv.slice(2);
const flags = {}; const words = [];
for (let i = 0; i < rest.length; i++) { const f = /^--([a-z-]+)(?:=(.*))?$/.exec(rest[i]); if (!f) words.push(rest[i]); else flags[f[1]] = f[2] ?? (['json', 'headed', 'no-shots'].includes(f[1]) || rest[i + 1] === undefined || rest[i + 1].startsWith('--') ? true : rest[++i]); }
const dataDir = path.resolve(process.env.RP_DATA ?? path.join(import.meta.dirname, 'data/run'));
const openStore = async () => new (await import('./src/store/db.mjs')).Store(dataDir);
const testPort = Number(flags['test-port'] ?? process.env.RP_TEST_PORT) || null; // every name is answered by the local test server

const askPassword = async () => {
  if (process.env.RP_PASSWORD) return process.env.RP_PASSWORD;
  if (!process.stdin.isTTY) throw new Error('Set RP_PASSWORD, or run this in a terminal to type the password.');
  process.stdout.write('Password (at least 10 characters): ');
  process.stdin.setRawMode(true); let s = '';
  for await (const c of process.stdin) for (const ch of c.toString()) { if (ch === '\r' || ch === '\n') { process.stdin.setRawMode(false); process.stdout.write('\n'); return s; } if (ch === '\u0003') process.exit(130); s = ch === '\u007f' ? s.slice(0, -1) : s + ch; }
  return s;
};

const commands = {
  async audit() {
    if (!words[0]) throw new Error('Give an address: node cli.mjs audit example.com --json');
    const [{ openBrowser, isLocal, liveProxy }, { audit }, { cleanUrl, checkPublic }] = await Promise.all([import('./src/audit/browser.mjs'), import('./src/audit/audit.mjs'), import('./src/server/target.mjs')]);
    const typed = /^https?:\/\//i.test(words[0]) ? words[0] : `https://${words[0]}`;
    const local = !testPort && URL.canParse(typed) && isLocal(new URL(typed).hostname);
    const url = local ? new URL(typed).href : cleanUrl(words[0]);
    if (!testPort && !local) await checkPublic(url, { viaProxy: Boolean(liveProxy()) });
    const browser = await openBrowser({ testPort, local, headed: Boolean(flags.headed) });
    let r;
    try { r = await audit(browser, url, { locale: flags.locale, timezone: flags.timezone, shots: Boolean(flags.out), onStep: (t) => { if (!flags.json) console.error(`... ${t}`); } }); } finally { await browser.close(); }
    const { raw, ...summary } = r;
    if (flags.out) {
      fs.mkdirSync(flags.out, { recursive: true });
      for (const [i, v] of raw.entries()) for (const [n, img] of Object.entries(v.shots)) if (img) fs.writeFileSync(path.join(flags.out, `${i}-${v.mode}-${n}.jpg`), img);
      fs.writeFileSync(path.join(flags.out, 'evidence.json'), JSON.stringify({ summary, visits: raw.map((v) => ({ ...v, shots: undefined })) }, null, 1));
    }
    if (flags.json) { console.log(JSON.stringify(summary, null, 2)); return; }
    console.log(`\n${summary.verdict.toUpperCase()}  ${summary.finalUrl}  (${summary.seconds} s)\n${summary.reason}`);
    for (const f of [...summary.findings, ...summary.beforeChoice]) console.log(`\n* ${f.summary}\n  Cause: ${f.cause.text}${f.cause.signal ? ` ${f.cause.signal.text}` : ''}\n  Fix: ${f.fix.title}\n${f.fix.steps.map((s, i) => `    ${i + 1}. ${s}`).join('\n')}`);
  },
  async serve() {
    const [{ createServer }, { Runner }] = await Promise.all([import('./src/server/http.mjs'), import('./src/server/runner.mjs')]);
    const store = await openStore(); const origin = process.env.RP_ORIGIN ?? null;
    const runner = new Runner(store, { testPort });
    const server = createServer(store, runner, { origin, secure: Boolean(origin?.startsWith('https:')), trustProxy: process.env.RP_TRUST_PROXY === '1' });
    const port = Number(flags.port ?? process.env.PORT ?? 8080); const host = flags.host ?? process.env.HOST ?? '127.0.0.1';
    await new Promise((ok, no) => { server.once('error', no); server.listen(port, host, ok); });
    console.log(`Dashboard: ${origin ?? `http://${host}:${port}`}   data: ${dataDir}`);
    if (!store.get('SELECT 1 FROM users')) console.log('No login exists yet. Run: node cli.mjs setup --agency "Your agency" --email you@example.com');
    runner.start();
    const stop = async () => { console.log('stopping; a running check is finished first'); server.close(); await runner.stop(); store.close(); process.exit(0); };
    process.once('SIGTERM', stop); process.once('SIGINT', stop);
  },
  async setup() {
    if (typeof flags.agency !== 'string' || typeof flags.email !== 'string') throw new Error('Usage: node cli.mjs setup --agency "Name" --email you@example.com');
    const store = await openStore(); const pass = await askPassword();
    store.tx(() => { const id = store.addAgency({ name: flags.agency }); store.addUser(id, flags.email, pass); });
    console.log(`Created "${flags.agency}" with login ${flags.email}.`); store.close(); process.stdin.unref?.();
  },
  async due() {
    const { Runner } = await import('./src/server/runner.mjs');
    const store = await openStore(); const runner = new Runner(store, { testPort });
    store.requeueBroken(); runner.tick();
    while (runner.active || store.get("SELECT 1 FROM jobs WHERE status = 'queued' AND not_before <= ?", Date.now())) { runner.pump(); await new Promise((r) => { setTimeout(r, 500); }); }
    store.close();
  },
  async verify() {
    const { verifyExport } = await import('./src/store/chain.mjs');
    if (words[0]) { const r = verifyExport(JSON.parse(fs.readFileSync(words[0], 'utf8'))); console.log(JSON.stringify(r, null, 2)); process.exitCode = r.ok ? 0 : 1; return; }
    const store = await openStore(); let bad = 0;
    for (const s of store.all('SELECT id, url FROM sites ORDER BY id')) { const r = store.verify(s.id); if (!r.ok) bad++; console.log(`${r.ok ? 'ok     ' : 'BROKEN '} ${s.url}  ${r.count} records, ${r.seals} seals${r.problems.map((p) => `\n         ${p.seq ? `record ${p.seq}` : p.day}: ${p.what}`).join('')}`); }
    store.close(); process.exitCode = bad ? 1 : 0;
  },
  async demo() { await (await import('./scripts/demo.mjs')).demo(dataDir); },
};
try {
  if (!commands[command]) { console.log(HELP); process.exitCode = command && command !== 'help' && command !== '--help' ? 2 : 0; } else await commands[command]();
} catch (e) { if (flags.json) console.log(JSON.stringify({ verdict: 'unclear', code: 'error', reason: e.message, findings: [] })); console.error(`Error: ${e.message}`); process.exitCode = 1; }

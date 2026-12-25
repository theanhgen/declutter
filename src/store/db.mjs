// Storage: one SQLite file plus a folder with the full evidence of every check.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { GENESIS, canonical, loadKey, recordHash, sealBody, sha256, verifyChain, verifySeal } from './chain.mjs';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS agencies (id INTEGER PRIMARY KEY, name TEXT NOT NULL, colour TEXT NOT NULL DEFAULT '#1f4b6e', contact TEXT NOT NULL DEFAULT '', logo BLOB, logo_type TEXT, demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE, email TEXT NOT NULL UNIQUE, pass TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS api_keys (hash TEXT PRIMARY KEY, agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE, label TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sites (id INTEGER PRIMARY KEY, agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE, url TEXT NOT NULL, host TEXT NOT NULL, client TEXT NOT NULL DEFAULT '', every TEXT NOT NULL DEFAULT 'day' CHECK (every IN ('day','week','never')), hour INTEGER NOT NULL DEFAULT 4, next_at INTEGER, demo INTEGER NOT NULL DEFAULT 0, site_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, UNIQUE (agency_id, url));
CREATE TABLE IF NOT EXISTS audits (id TEXT PRIMARY KEY, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, at TEXT NOT NULL, day TEXT NOT NULL, verdict TEXT NOT NULL, code TEXT NOT NULL, reason TEXT NOT NULL, findings INTEGER NOT NULL, seconds REAL, demo INTEGER NOT NULL DEFAULT 0, summary TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS audits_site ON audits (site_id, at);
CREATE TABLE IF NOT EXISTS records (site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, seq INTEGER NOT NULL, day TEXT NOT NULL, at TEXT NOT NULL, audit_id TEXT NOT NULL, prev TEXT NOT NULL, hash TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (site_id, seq));
CREATE TABLE IF NOT EXISTS seals (day TEXT PRIMARY KEY, prev TEXT NOT NULL, heads TEXT NOT NULL, hash TEXT NOT NULL, sig TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS changes (id INTEGER PRIMARY KEY, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, audit_id TEXT NOT NULL, at TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shares (token TEXT PRIMARY KEY, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, created_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'queued', step TEXT NOT NULL DEFAULT '', tries INTEGER NOT NULL DEFAULT 0, not_before INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT, error TEXT, audit_id TEXT);
`;
const now = () => new Date().toISOString();
const secret = (n = 24) => crypto.randomBytes(n).toString('base64url');

export class Store {
  constructor(dir) {
    fs.mkdirSync(path.join(dir, 'evidence'), { recursive: true, mode: 0o700 });
    this.dir = dir;
    this.db = new DatabaseSync(path.join(dir, 'reject-proof.db'));
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.db.exec(SCHEMA);
    this.key = loadKey(dir);
  }
  all(sql, ...p) { return this.db.prepare(sql).all(...p); }
  get(sql, ...p) { return this.db.prepare(sql).get(...p); }
  run(sql, ...p) { return this.db.prepare(sql).run(...p); }
  tx(f) { this.db.exec('BEGIN IMMEDIATE'); try { const r = f(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }
  close() { this.db.close(); }

  // ---- agencies, users ----
  addAgency({ name, colour = '#1f4b6e', contact = '', demo = false }) { return Number(this.run('INSERT INTO agencies (name, colour, contact, demo, created_at) VALUES (?,?,?,?,?)', name, colour, contact, demo ? 1 : 0, now()).lastInsertRowid); }
  addUser(agencyId, email, password) {
    if (String(password).length < 10) throw new Error('the password needs at least 10 characters');
    const salt = secret(12);
    this.run('INSERT INTO users (agency_id, email, pass) VALUES (?,?,?)', agencyId, email.trim().toLowerCase(), `${salt}:${crypto.scryptSync(password, salt, 32).toString('hex')}`);
  }
  login(email, password) {
    const u = this.get('SELECT * FROM users WHERE email = ?', String(email).trim().toLowerCase());
    // Same work for an unknown address, so the answer time does not tell which addresses exist.
    const [salt, hash] = (u?.pass ?? `none:${'0'.repeat(64)}`).split(':');
    const ok = crypto.timingSafeEqual(crypto.scryptSync(String(password), salt, 32), Buffer.from(hash, 'hex'));
    if (!u || !ok) return null;
    const token = secret(32);
    this.run('DELETE FROM sessions WHERE expires < ?', Date.now());
    this.run('INSERT INTO sessions VALUES (?,?,?)', sha256(token), u.id, Date.now() + 14 * 864e5);
    return token;
  }
  logout(token) { this.run('DELETE FROM sessions WHERE token = ?', sha256(token)); }
  agencyBySession(token) { return token ? this.get('SELECT a.* FROM sessions s JOIN users u ON u.id = s.user_id JOIN agencies a ON a.id = u.agency_id WHERE s.token = ? AND s.expires > ?', sha256(token), Date.now()) ?? null : null; }
  addApiKey(agencyId, label) { const k = `rp_${secret(24)}`; this.run('INSERT INTO api_keys VALUES (?,?,?,?)', sha256(k), agencyId, label, now()); return k; }
  agencyByKey(k) { return k ? this.get('SELECT a.* FROM api_keys k JOIN agencies a ON a.id = k.agency_id WHERE k.hash = ?', sha256(k)) ?? null : null; }

  // ---- sites ----
  addSite(agencyId, { url, client = '', every = 'day', hour = 4, demo = false }) {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`); u.hash = '';
    const r = this.run('INSERT INTO sites (agency_id, url, host, client, every, hour, next_at, demo, site_key, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', agencyId, u.href, u.hostname.replace(/^www\./, ''), client, every, hour, null, demo ? 1 : 0, secret(9), now());
    const id = Number(r.lastInsertRowid);
    this.plan(id);
    return id;
  }
  /** Next planned check: at the chosen hour (UTC), spread over the hour so sites do not all start together. */
  plan(siteId, from = Date.now()) {
    const s = this.get('SELECT * FROM sites WHERE id = ?', siteId);
    if (!s) return null;
    let next = null;
    if (s.every !== 'never' && !s.demo) {
      const d = new Date(from); d.setUTCHours(s.hour, (s.id * 7) % 60, 0, 0);
      while (d.getTime() <= from) d.setUTCDate(d.getUTCDate() + 1);
      if (s.every === 'week') { const last = this.get('SELECT at FROM audits WHERE site_id = ? ORDER BY at DESC LIMIT 1', siteId); while (last && d.getTime() - Date.parse(last.at) < 6.5 * 864e5) d.setUTCDate(d.getUTCDate() + 1); }
      next = d.getTime();
    }
    this.run('UPDATE sites SET next_at = ? WHERE id = ?', next, siteId);
    return next;
  }
  site(agencyId, id) { return this.get('SELECT * FROM sites WHERE id = ? AND agency_id = ?', Number(id) || 0, agencyId) ?? null; }
  sites(agencyId) {
    return this.all('SELECT * FROM sites WHERE agency_id = ? ORDER BY client COLLATE NOCASE, host', agencyId).map((s) => ({ ...s, last: this.lastAudit(s.id),
      days: this.days(s.id, 30), job: this.get("SELECT * FROM jobs WHERE site_id = ? AND status IN ('queued','running') ORDER BY id DESC LIMIT 1", s.id) ?? null }));
  }
  lastAudit(siteId) { return this.get('SELECT id, at, verdict, code, reason, findings, demo FROM audits WHERE site_id = ? ORDER BY at DESC LIMIT 1', siteId) ?? null; }
  audits(siteId, n = 100) { return this.all('SELECT id, at, day, verdict, code, reason, findings, seconds, demo FROM audits WHERE site_id = ? ORDER BY at DESC LIMIT ?', siteId, n); }
  audit(siteId, id) { const a = this.get('SELECT * FROM audits WHERE site_id = ? AND id = ?', siteId, id); return a ? { ...a, summary: JSON.parse(a.summary) } : null; }
  changes(siteId, n = 50) { return this.all('SELECT * FROM changes WHERE site_id = ? ORDER BY id DESC LIMIT ?', siteId, n); }
  /** The last verdict of each of the last n days (UTC); null where nothing was checked. */
  days(siteId, n, end = Date.now()) {
    const rows = new Map(this.all('SELECT day, verdict FROM audits WHERE site_id = ? AND day > ? ORDER BY at', siteId, new Date(end - n * 864e5).toISOString().slice(0, 10)).map((r) => [r.day, r.verdict]));
    return Array.from({ length: n }, (_, i) => { const day = new Date(end - (n - 1 - i) * 864e5).toISOString().slice(0, 10); return { day, verdict: rows.get(day) ?? null }; });
  }

  removeSite(id) {
    for (const a of this.all('SELECT id FROM audits WHERE site_id = ?', id)) fs.rmSync(path.join(this.dir, 'evidence', a.id), { recursive: true, force: true });
    this.run('DELETE FROM sites WHERE id = ?', id);
  }

  // ---- queue ----
  enqueue(siteId) {
    const open = this.get("SELECT id FROM jobs WHERE site_id = ? AND status IN ('queued','running')", siteId);
    return open ? open.id : Number(this.run('INSERT INTO jobs (site_id, created_at) VALUES (?,?)', siteId, now()).lastInsertRowid);
  }
  enqueueDue(t = Date.now()) {
    const due = this.all('SELECT id FROM sites WHERE next_at IS NOT NULL AND next_at <= ?', t);
    for (const { id } of due) { this.enqueue(id); this.plan(id, t); }
    return due.length;
  }
  nextJob() {
    return this.tx(() => {
      const j = this.get("SELECT j.*, s.url FROM jobs j JOIN sites s ON s.id = j.site_id WHERE j.status = 'queued' AND j.not_before <= ? ORDER BY j.id LIMIT 1", Date.now());
      if (j) this.run("UPDATE jobs SET status = 'running', started_at = ?, tries = tries + 1 WHERE id = ?", now(), j.id);
      return j ? { ...j, tries: j.tries + 1 } : null;
    });
  }
  requeueBroken() { this.run("UPDATE jobs SET status = 'queued', step = '' WHERE status = 'running'"); }

  // ---- results ----
  /** Saves a check, its evidence files, its dated record and what changed. at: only for demo data. */
  saveAudit(siteId, result, { demo = false, at = null } = {}) {
    const { raw = [], ...summary } = result;
    const id = crypto.randomUUID();
    const dir = path.join(this.dir, 'evidence', id);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const files = {};
    const write = (name, body) => { fs.writeFileSync(path.join(dir, name), body, { mode: 0o600 }); files[name] = sha256(body); };
    const shots = [];
    for (const [i, v] of raw.entries()) for (const [name, img] of Object.entries(v.shots ?? {})) if (img) { write(`${i}-${v.mode}-${name}.jpg`, img); shots.push({ file: `${i}-${v.mode}-${name}.jpg`, mode: v.mode, name }); }
    write('evidence.json.gz', zlib.gzipSync(JSON.stringify({ summary, visits: raw.map((v) => ({ ...v, shots: undefined })) })));
    summary.shots = shots; summary.id = id; summary.demo = demo || undefined;
    const when = at ?? summary.finishedAt; const day = when.slice(0, 10);
    const site = this.get('SELECT * FROM sites WHERE id = ?', siteId);
    const payload = canonical({ format: 1, demo: demo || undefined, site: site.url, check: id, startedAt: summary.startedAt, finishedAt: summary.finishedAt, verdict: summary.verdict, code: summary.code, reason: summary.reason,
      refusal: summary.refusal ? { at: summary.refusal.at, pressed: summary.refusal.pressed, confirmed: summary.refusal.ok } : null,
      findings: summary.findings.map((f) => ({ product: f.product, firstSeenAt: f.firstSeenAt, repeatedAt: f.repeatedAt, summary: f.summary })), beforeChoice: summary.beforeChoice.map((f) => f.product), settings: summary.settings, program: summary.version, files });
    return this.tx(() => {
      const prevAudit = this.get("SELECT * FROM audits WHERE site_id = ? AND code NOT IN ('blocked','error') ORDER BY at DESC LIMIT 1", siteId);
      this.run('INSERT INTO audits VALUES (?,?,?,?,?,?,?,?,?,?,?)', id, siteId, when, day, summary.verdict, summary.code, summary.reason, summary.findings.length, summary.seconds ?? null, demo ? 1 : 0, JSON.stringify(summary));
      const last = this.get('SELECT seq, hash FROM records WHERE site_id = ? ORDER BY seq DESC LIMIT 1', siteId);
      const rec = { seq: (last?.seq ?? 0) + 1, day, at: when, prev: last?.hash ?? GENESIS, payload };
      this.run('INSERT INTO records VALUES (?,?,?,?,?,?,?,?)', siteId, rec.seq, day, when, id, rec.prev, recordHash(rec), payload);
      for (const c of describeChanges(prevAudit && { ...prevAudit, summary: JSON.parse(prevAudit.summary) }, summary)) this.run('INSERT INTO changes (site_id, audit_id, at, kind, text) VALUES (?,?,?,?,?)', siteId, id, when, c.kind, c.text);
      return id;
    });
  }

  records(siteId) { return this.all('SELECT seq, day, at, audit_id, prev, hash, payload FROM records WHERE site_id = ? ORDER BY seq', siteId); }
  /** Seals a finished day once: the newest fingerprint of every site up to the end of it. */
  sealDay(day) {
    if (this.get('SELECT 1 FROM seals WHERE day = ?', day)) return false;
    const heads = Object.fromEntries(this.all('SELECT s.site_key k, (SELECT hash FROM records r WHERE r.site_id = s.id AND r.day <= ? ORDER BY seq DESC LIMIT 1) h FROM sites s', day).filter((r) => r.h).map((r) => [r.k, r.h]));
    if (!Object.keys(heads).length) return false;
    const prev = this.get('SELECT hash FROM seals ORDER BY day DESC LIMIT 1')?.hash ?? GENESIS;
    const body = sealBody({ day, prev, heads });
    this.run('INSERT INTO seals VALUES (?,?,?,?,?,?)', day, prev, JSON.stringify(heads), sha256(body), this.key.sign(body), now());
    return true;
  }
  /** Everything needed to check a site's history without this service. Other clients' entries in a seal stay as opaque keys. */
  exportProof(siteId) {
    const s = this.get('SELECT * FROM sites WHERE id = ?', siteId);
    return { site: s.url, siteKey: s.site_key, exportedAt: now(), publicKey: this.key.publicKey, records: this.records(siteId).map(({ audit_id, ...r }) => r),
      seals: this.all('SELECT * FROM seals ORDER BY day').map((x) => ({ day: x.day, prev: x.prev, heads: JSON.parse(x.heads), sig: x.sig })).filter((x) => x.heads[s.site_key]) };
  }
  verify(siteId) {
    const records = this.records(siteId);
    const r = verifyChain(records);
    for (const x of records) {
      const p = JSON.parse(x.payload);
      for (const [name, hash] of Object.entries(p.files ?? {})) {
        let body = null; try { body = fs.readFileSync(path.join(this.dir, 'evidence', x.audit_id, name)); } catch { /* reported below */ }
        if (!body) r.problems.push({ seq: x.seq, what: `evidence file ${name} is missing` });
        else if (sha256(body) !== hash) r.problems.push({ seq: x.seq, what: `evidence file ${name} was changed` });
      }
    }
    const key = this.get('SELECT site_key FROM sites WHERE id = ?', siteId)?.site_key; const known = new Set(records.map((x) => x.hash)); let seals = 0;
    for (const s of this.all('SELECT * FROM seals ORDER BY day')) {
      const heads = JSON.parse(s.heads); if (!heads[key]) continue; seals++;
      if (!verifySeal({ day: s.day, prev: s.prev, heads, sig: s.sig }, this.key.publicKey)) r.problems.push({ day: s.day, what: 'the daily seal has a wrong signature' });
      if (!known.has(heads[key])) r.problems.push({ day: s.day, what: 'the record sealed on this day is no longer in the chain' });
    }
    return { ...r, ok: !r.problems.length, seals };
  }

  // ---- sharing ----
  share(siteId) { const old = this.get('SELECT token FROM shares WHERE site_id = ? AND revoked = 0', siteId); if (old) return old.token; const t = secret(18); this.run('INSERT INTO shares VALUES (?,?,?,0)', t, siteId, now()); return t; }
  unshare(siteId) { this.run('UPDATE shares SET revoked = 1 WHERE site_id = ?', siteId); }
  shared(token) { return this.get('SELECT s.* FROM shares x JOIN sites s ON s.id = x.site_id WHERE x.token = ? AND x.revoked = 0', String(token)) ?? null; }
  shotPath(auditId, file) { return /^[0-9a-f-]{36}$/.test(auditId) && /^[a-z0-9-]+\.jpg$/.test(file) ? path.join(this.dir, 'evidence', auditId, file) : null; }
}

const WORD = { honours: 'Reject works', ignores: 'still tracks after Reject', unclear: 'could not tell', 'no-banner': 'no banner', wall: 'agree or pay' };
/** What is different from the check before. A check that could not look says nothing about fixes. */
export function describeChanges(prev, cur) {
  if (['blocked', 'error'].includes(cur.code)) return [];
  if (!prev) return [{ kind: 'first', text: `First check: ${WORD[cur.verdict]}.` }];
  const out = []; const a = prev.summary;
  if (a.verdict !== cur.verdict) out.push({ kind: 'verdict', text: `Result changed from "${WORD[a.verdict]}" to "${WORD[cur.verdict]}".` });
  const names = (l) => new Set((l ?? []).map((f) => f.product));
  const was = names(a.findings); const is = names(cur.findings);
  const left = names((cur.findings ?? []).filter((f) => f.phase === 'left-in-place'));
  for (const p of is) if (!was.has(p)) out.push({ kind: 'new', text: left.has(p) ? `New: identifiers of ${p} are left in place after Reject.` : `New: ${p} sends data after Reject.` });
  // "Gone" is only said when this check confirmed a refusal and looked properly.
  if (['honours', 'ignores'].includes(cur.verdict)) for (const p of was) if (!is.has(p)) out.push({ kind: 'fixed', text: `Gone: ${p} was not seen after Reject any more.` });
  if (a.consentTool && cur.consentTool && a.consentTool !== cur.consentTool) out.push({ kind: 'tool', text: `Consent tool changed from ${a.consentTool} to ${cur.consentTool}.` });
  return out;
}

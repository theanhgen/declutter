// The web service: dashboard, client reports and the HTTP interface.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import * as ui from './ui.mjs';
import { cleanUrl } from './target.mjs';

const css = fs.readFileSync(path.join(import.meta.dirname, 'app.css'));
const appJs = fs.readFileSync(path.join(import.meta.dirname, 'app.js'));
const MAX_BODY = 600 * 1024;
class Halt extends Error { constructor(status, message) { super(message); this.status = status; } }

export function createServer(store, runner, { origin = null, secure = false, trustProxy = false } = {}) {
  const tries = new Map(); // failed logins per address
  const body = (req) => new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > MAX_BODY) { reject(new Halt(413, 'That is too large.')); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8'))); req.on('error', reject);
  });
  const cookie = (req, name) => (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const every = (v) => (['day', 'week', 'never'].includes(v) ? v : 'day');
  const hour = (v) => Math.min(23, Math.max(0, Number.parseInt(v, 10) || 0));
  const siteData = (s) => { const last = store.audits(s.id, 1)[0]; return { changes: store.changes(s.id), days: store.days(s.id, 90), proof: store.verify(s.id), last }; };
  const publicSite = (s) => { const l = store.lastAudit(s.id); return { id: s.id, url: s.url, client: s.client, every: s.every, hour: s.hour, nextCheck: s.next_at ? new Date(s.next_at).toISOString() : null, last: l && { id: l.id, at: l.at, verdict: l.verdict, reason: l.reason, findings: l.findings } }; };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://service.invalid'); const p = url.pathname; const api = p.startsWith('/api/');
    const headers = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'", ...(secure && { 'strict-transport-security': 'max-age=31536000' }) };
    const send = (status, type, content, more = {}) => { res.writeHead(status, { ...headers, 'content-type': type, ...more }); res.end(req.method === 'HEAD' ? undefined : content); };
    const page = (x, status = 200) => send(status, 'text/html; charset=utf-8', String(x));
    const json = (x, status = 200, more) => send(status, 'application/json; charset=utf-8', `${JSON.stringify(x, null, 2)}\n`, more);
    const go = (to, more) => { res.writeHead(303, { ...headers, location: to, ...more }); res.end(); };
    const image = (file) => (file && fs.existsSync(file) ? send(200, 'image/jpeg', fs.readFileSync(file), { 'cache-control': 'private, max-age=3600' }) : send(404, 'text/plain', 'not found'));
    const logo = (a) => (a?.logo_type ? send(200, a.logo_type, Buffer.from(a.logo)) : send(404, 'text/plain', 'not found'));
    const sid = cookie(req, 'rp_session');
    const byKey = api ? store.agencyByKey(/^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1]) : null;
    const agency = byKey ?? store.agencyBySession(sid);
    try {
      if (!['GET', 'HEAD', 'POST', 'DELETE', 'PATCH'].includes(req.method)) throw new Halt(405, 'Not supported.');
      // A form on another website must not be able to act for someone who is logged in here.
      if (!['GET', 'HEAD'].includes(req.method) && !byKey) {
        const from = req.headers.origin; const fetchSite = req.headers['sec-fetch-site'];
        if ((from && from !== 'null' && new URL(from).host !== req.headers.host) || (fetchSite && !['same-origin', 'none'].includes(fetchSite))) throw new Halt(403, 'This came from another website.');
      }
      if (p === '/app.css') return send(200, 'text/css', css, { 'cache-control': 'public, max-age=300' });
      if (p === '/app.js') return send(200, 'text/javascript', appJs, { 'cache-control': 'public, max-age=300' });
      if (p === '/brand.css') return send(200, 'text/css', ui.brandCss(`#${url.searchParams.get('c') ?? ''}`), { 'cache-control': 'public, max-age=300' });
      if (p === '/health') return json({ ok: true, running: runner?.active ?? 0 });

      // ---- client report: open to whoever holds the link, read-only ----
      const r = /^\/r\/([\w-]{20,})(?:\/(logo|proof\.json|shots\/([0-9a-f-]{36})\/([a-z0-9-]+\.jpg)))?$/.exec(p);
      if (r) {
        const s = store.shared(r[1]); if (!s) throw new Halt(404, 'This report link is not active.');
        const a = store.get('SELECT * FROM agencies WHERE id = ?', s.agency_id);
        if (r[2] === 'logo') return logo(a);
        if (r[2] === 'proof.json') return json(store.exportProof(s.id), 200, { 'content-disposition': `attachment; filename="record-${s.host}.json"` });
        const d = siteData(s);
        if (r[3]) return d.last?.id === r[3] ? image(store.shotPath(r[3], r[4])) : send(404, 'text/plain', 'not found');
        return page(ui.reportPage(a, s, { ...d, audit: d.last ? store.audit(s.id, d.last.id).summary : null, token: r[1] }));
      }

      if (p === '/login') {
        if (req.method === 'GET') return agency ? go('/') : page(ui.loginPage());
        const who = (trustProxy && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress; const t = tries.get(who);
        if (t && t.n >= 8 && Date.now() - t.at < 9e5) return page(ui.loginPage('Too many tries. Wait a quarter of an hour.'), 429);
        const f = new URLSearchParams(await body(req)); const token = store.login(f.get('email') ?? '', f.get('password') ?? '');
        if (!token) { if (tries.size > 5000) tries.clear(); tries.set(who, { n: (t && Date.now() - t.at < 9e5 ? t.n : 0) + 1, at: Date.now() }); return page(ui.loginPage('Email or password is wrong.'), 401); }
        tries.delete(who);
        return go('/', { 'set-cookie': `rp_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1209600${secure ? '; Secure' : ''}` });
      }
      if (!agency) { if (api) throw new Halt(401, 'Send your key as "Authorization: Bearer rp_...".'); return go('/login'); }
      const siteOf = (id) => { const s = store.site(agency.id, id); if (!s) throw new Halt(404, 'There is no such site.'); return s; };

      // ---- HTTP interface ----
      if (api) {
        const input = async () => { const t = await body(req); if (!t) return {}; try { return JSON.parse(t); } catch { throw new Halt(400, 'The body is not valid JSON.'); } };
        if (p === '/api/pulse') return json({ state: store.all("SELECT j.id, j.status, j.step FROM jobs j JOIN sites s ON s.id = j.site_id WHERE s.agency_id = ? ORDER BY j.id DESC LIMIT 20", agency.id).map((j) => `${j.id}${j.status}${j.step}`).join('|') });
        if (p === '/api/sites' && req.method === 'GET') return json(store.all('SELECT * FROM sites WHERE agency_id = ? ORDER BY id', agency.id).map(publicSite));
        if (p === '/api/sites' && req.method === 'POST') {
          const b = await input();
          if (b.allowed !== true) throw new Halt(400, 'Send "allowed": true to state that you may check this site.');
          let u; try { u = cleanUrl(b.url); } catch (e) { throw new Halt(400, e.message); }
          if (store.get('SELECT 1 FROM sites WHERE agency_id = ? AND url = ?', agency.id, u)) throw new Halt(409, 'This site is already on your list.');
          const id = store.addSite(agency.id, { url: u, client: String(b.client ?? '').slice(0, 80), every: every(b.every), hour: hour(b.hour ?? 4) });
          const job = store.enqueue(id); runner?.pump();
          return json({ ...publicSite(store.site(agency.id, id)), job }, 201);
        }
        const m = /^\/api\/sites\/(\d+)(?:\/(check|audits|changes|proof|verify|share)(?:\/([0-9a-f-]{36}))?)?$/.exec(p);
        if (m) {
          const s = siteOf(m[1]); const [, , what, id] = m; const get = req.method === 'GET';
          if (!what && get) return json(publicSite(s));
          if (!what && req.method === 'PATCH') { const b = await input(); store.run('UPDATE sites SET client = ?, every = ?, hour = ? WHERE id = ?', String(b.client ?? s.client).slice(0, 80), every(b.every ?? s.every), hour(b.hour ?? s.hour), s.id); store.plan(s.id); return json(publicSite(store.site(agency.id, s.id))); }
          if (!what && req.method === 'DELETE') { store.removeSite(s.id); return json({ removed: true }); }
          if (what === 'check' && req.method === 'POST') { if (s.demo && !runner?.testPort) throw new Halt(409, 'Demo sites exist only on the test machine.'); const job = store.enqueue(s.id); runner?.pump(); return json({ job }, 202); }
          if (what === 'audits' && get && !id) return json(store.audits(s.id, 400));
          if (what === 'audits' && get) { const a = store.audit(s.id, id); if (!a) throw new Halt(404, 'There is no such check.'); return json(a.summary); }
          if (what === 'changes' && get) return json(store.changes(s.id, 400));
          if (what === 'proof' && get) return json(store.exportProof(s.id));
          if (what === 'verify' && get) return json(store.verify(s.id));
          if (what === 'share' && req.method === 'POST') return json({ path: `/r/${store.share(s.id)}` }, 201);
          if (what === 'share' && req.method === 'DELETE') { store.unshare(s.id); return json({ removed: true }); }
        }
        const j = /^\/api\/jobs\/(\d+)$/.exec(p);
        if (j && req.method === 'GET') { const x = store.get('SELECT j.id, j.site_id, j.status, j.step, j.error, j.audit_id FROM jobs j JOIN sites s ON s.id = j.site_id WHERE j.id = ? AND s.agency_id = ?', Number(j[1]), agency.id); if (!x) throw new Halt(404, 'There is no such job.'); return json(x); }
        throw new Halt(404, 'There is no such address.');
      }

      // ---- dashboard ----
      const overview = (o, status) => page(ui.overviewPage(agency, store.sites(agency.id), o), status);
      if (p === '/' ) return overview();
      if (p === '/logo') return logo(agency);
      if (p === '/logout' && req.method === 'POST') { store.logout(sid); return go('/login', { 'set-cookie': 'rp_session=; Path=/; Max-Age=0' }); }
      if (p === '/sites' && req.method === 'POST') {
        const f = new URLSearchParams(await body(req)); const lines = (f.get('urls') ?? '').split(/[\s,;]+/).filter(Boolean).slice(0, 200); const value = lines.join('\n');
        if (f.get('allowed') !== '1') return overview({ error: 'Please confirm that you may check these sites.', value }, 400);
        const good = []; const bad = [];
        for (const l of lines) { try { good.push(cleanUrl(l)); } catch (e) { bad.push(e.message); } }
        if (bad.length || !good.length) return overview({ error: bad.slice(0, 3).join(' ') || 'Type at least one address.', value }, 400);
        const fresh = [...new Set(good)].filter((u) => !store.get('SELECT 1 FROM sites WHERE agency_id = ? AND url = ?', agency.id, u));
        const ids = fresh.map((u) => store.addSite(agency.id, { url: u, client: (f.get('client') ?? '').slice(0, 80), every: every(f.get('every')), hour: hour(f.get('hour')) }));
        ids.forEach((id) => store.enqueue(id)); runner?.pump();
        return go(ids.length === 1 ? `/sites/${ids[0]}` : '/');
      }
      const m = /^\/sites\/(\d+)(?:\/(check|share|unshare|edit|remove|proof\.json))?$/.exec(p);
      if (m) {
        const s = siteOf(m[1]); const what = m[2];
        if (!what) {
          const d = siteData(s); const wanted = url.searchParams.get('check'); const id = wanted ?? d.last?.id; const a = id ? store.audit(s.id, id) : null;
          if (wanted && !a) throw new Halt(404, 'There is no such check.');
          return page(ui.sitePage(agency, s, { ...d, audit: a?.summary ?? null, newest: !a || a.id === d.last.id, audits: store.audits(s.id, 100), job: store.get("SELECT * FROM jobs WHERE site_id = ? AND status IN ('queued','running')", s.id), lastJob: store.get('SELECT * FROM jobs WHERE site_id = ? ORDER BY id DESC LIMIT 1', s.id),
            share: store.get('SELECT token FROM shares WHERE site_id = ? AND revoked = 0', s.id)?.token ?? null, origin: origin ?? `${secure ? 'https' : 'http'}://${req.headers.host}` }));
        }
        if (what === 'proof.json') return json(store.exportProof(s.id), 200, { 'content-disposition': `attachment; filename="record-${s.host}.json"` });
        if (req.method !== 'POST') throw new Halt(405, 'Not supported.');
        const f = new URLSearchParams(await body(req));
        if (what === 'check') { if (s.demo && !runner?.testPort) throw new Halt(409, 'This demo shop exists only on the test machine, so it cannot be checked again here.'); store.enqueue(s.id); runner?.pump(); }
        if (what === 'share') store.share(s.id);
        if (what === 'unshare') store.unshare(s.id);
        if (what === 'edit') { store.run('UPDATE sites SET client = ?, every = ?, hour = ? WHERE id = ?', (f.get('client') ?? '').slice(0, 80), every(f.get('every')), hour(f.get('hour')), s.id); store.plan(s.id); }
        if (what === 'remove') { if (f.get('sure') !== '1') throw new Halt(400, 'Tick the box to remove the site.'); store.removeSite(s.id); return go('/'); }
        return go(`/sites/${s.id}`);
      }
      const shot = /^\/shots\/(\d+)\/([0-9a-f-]{36})\/([a-z0-9-]+\.jpg)$/.exec(p);
      if (shot) { const s = siteOf(shot[1]); return store.audit(s.id, shot[2]) ? image(store.shotPath(shot[2], shot[3])) : send(404, 'text/plain', 'not found'); }
      if (p === '/settings') {
        const keys = () => store.all('SELECT label, created_at FROM api_keys WHERE agency_id = ?', agency.id);
        if (req.method === 'GET') return page(ui.settingsPage(agency, { keys: keys(), saved: url.searchParams.has('saved') }));
        const f = new URLSearchParams(await body(req)); const name = (f.get('name') ?? '').trim().slice(0, 80); const colour = f.get('colour') ?? '';
        if (!name || !/^#[0-9a-f]{6}$/i.test(colour)) return page(ui.settingsPage(agency, { keys: keys(), error: 'Give a name and a colour.' }), 400);
        store.run('UPDATE agencies SET name = ?, colour = ?, contact = ? WHERE id = ?', name, colour, (f.get('contact') ?? '').slice(0, 160), agency.id);
        if (f.get('nologo') === '1') store.run('UPDATE agencies SET logo = NULL, logo_type = NULL WHERE id = ?', agency.id);
        const l = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(f.get('logo') ?? '');
        if (l) {
          const b = Buffer.from(l[2], 'base64'); const real = b.subarray(0, 4).toString('hex') === '89504e47' ? 'image/png' : b.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg' : null;
          if (!real || b.length > 300 * 1024) return page(ui.settingsPage(agency, { keys: keys(), error: 'The logo must be a PNG or JPEG of at most 300 KB. The rest was saved.' }), 400);
          store.run('UPDATE agencies SET logo = ?, logo_type = ? WHERE id = ?', b, real, agency.id);
        }
        return go('/settings?saved');
      }
      if (p === '/settings/key' && req.method === 'POST') { const f = new URLSearchParams(await body(req)); const k = store.addApiKey(agency.id, (f.get('label') ?? 'key').slice(0, 60)); return page(ui.settingsPage(agency, { keys: store.all('SELECT label, created_at FROM api_keys WHERE agency_id = ?', agency.id), newKey: k })); }
      throw new Halt(404, 'There is no such page.');
    } catch (e) {
      const status = e instanceof Halt ? e.status : 500; if (status === 500) console.error(e);
      const text = status === 500 ? 'Something went wrong on our side.' : e.message;
      if (res.headersSent) return res.end();
      return api ? json({ error: text }, status) : page(ui.messagePage(p.startsWith('/r/') ? null : agency, status === 404 ? 'Not found' : 'That did not work', text), status);
    }
  });
  server.requestTimeout = 30000;
  return server;
}

// One local https server that answers for every test site and every tracker name.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { sites as allSites } from './sites.mjs';
import { packages, tarteFile } from './tools.mjs';
import { gtag, tracker } from './trackers.mjs';

function certificate() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-cert-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=reject-proof local tests', '-addext', 'subjectAltName=DNS:*.test', '-keyout', path.join(dir, 'k'), '-out', path.join(dir, 'c')], { stdio: 'ignore' });
  const out = { key: fs.readFileSync(path.join(dir, 'k')), cert: fs.readFileSync(path.join(dir, 'c')) };
  fs.rmSync(dir, { recursive: true });
  return out;
}

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const PAGES = { '/': 'Home', '/product/1': 'Wool blanket', '/blog/care': 'How to wash wool', '/about': 'About us' };

export function pageHtml(site, p) {
  const s = (code) => (code ? `<script>\n${code}\n</script>` : '');
  const wall = site.wall && `<div role="dialog" aria-modal="true" style="position:fixed;inset:0;background:#fffe;z-index:9999;padding:80px"><div class="consent-wall"><p>${site.wall[0]}</p><button onclick="this.closest('[role=dialog]').remove()">${site.wall[1]}</button> <button>${site.wall[2]}</button></div></div>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${PAGES[p] ?? 'Page'} - ${site.host}</title>
<meta name="viewport" content="width=device-width">
<script>window.__apply = (c) => { ${site.apply ?? ''} };</script>
${s(site.early)}
${site.tool?.head ?? ''}
${s(site.late)}
${s(site.on?.[p])}
<style>body{font:16px sans-serif;margin:0;padding:24px;min-height:2600px;max-width:900px}nav a{margin-right:16px}</style></head>
<body><nav>${Object.entries(PAGES).map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</nav>
<h1>${esc(PAGES[p] ?? 'Page')}</h1><p>${esc(site.what)}</p>
${site.body ?? ''}
${wall ?? ''}
<footer style="margin-top:2000px"><a href="/privacy">Privacy policy</a> This shop uses cookies as described in the policy.</footer>
</body></html>`;
}

/** -> { port, log: [{host, path}], close() } */
export async function serve({ port = 0, sites = allSites } = {}) {
  const byHost = new Map(sites.map((s) => [s.host, s]));
  const counters = new Map();
  const { key, cert } = certificate();
  const server = https.createServer({ key, cert }, (req, res) => {
    const host = (req.headers.host ?? '').split(':')[0];
    const url = new URL(req.url, `https://${host}`);
    const send = (r) => {
      const headers = { 'content-type': r.type ?? 'text/html; charset=utf-8', 'cache-control': 'no-store', ...(r.headers ?? {}) };
      res.writeHead(r.status ?? 200, headers); res.end(r.body ?? '');
    };
    req.resume();
    const from = (() => { try { return new URL(req.headers.referer ?? '').hostname; } catch { return ''; } })();
    const site = byHost.get(host) ?? byHost.get(from);
    // Files that belong to the consent tool of the site the visitor is on.
    const f = site && (site.tool?.files?.[`https://${host}${url.pathname}`] ?? (host === site.host ? site.tool?.files?.[url.pathname] ?? site.files?.[url.pathname] : null));
    if (f) return send(typeof f === 'string' ? { type: 'text/javascript', body: f } : f);
    if (host === 'cdn.jsdelivr.net' && packages[url.pathname]) { const [get, type] = packages[url.pathname]; return send({ type, body: get() }); }
    if (byHost.has(host)) {
      const s = byHost.get(host);
      if (s.status) return send({ status: s.status, body: '<title>Access denied</title><h1>Access denied</h1>' });
      if (url.pathname.startsWith('/tarteaucitron/')) { const b = tarteFile(url.pathname.slice(15)); return b ? send({ type: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript', body: b }) : send({ status: 404, body: '' }); }
      if (url.pathname === '/dice') { // shows the tracker in the first refusing visit only: visits are told apart by their first call without a choice
        const n = (counters.get(host) ?? 0) + (/site_cookie_choice=[^;]*false/.test(req.headers.cookie ?? '') && !/seen=1/.test(req.headers.cookie ?? '') ? 1 : 0);
        counters.set(host, n);
        return send({ type: 'text/plain', body: /site_cookie_choice=[^;]*false/.test(req.headers.cookie ?? '') && n === 1 ? '1' : '0', headers: { 'set-cookie': 'seen=1; Path=/' } });
      }
      if (url.pathname in PAGES) {
        const old = /_fbp=/.test(req.headers.cookie ?? '');
        return send({ body: pageHtml(s, url.pathname), headers: s.serverCookie && !old && url.pathname !== '/' ? { 'set-cookie': `_fbp=fb.1.${Date.now()}.${Math.floor(Math.random() * 1e10)}; Path=/; Max-Age=7776000; Secure; SameSite=Lax` } : {} });
      }
      if (/\/g\/collect$|matomo\.php$|monorail|\/api\//.test(url.pathname)) return send({ status: 204, type: 'text/plain', body: '' });
      return send({ status: 404, body: '' });
    }
    if (host === 'www.googletagmanager.com' && url.pathname === '/gtag/js' && site?.firstPartyGtag) return send(gtag('', `https://metrics.${site.host}`));
    if (/^metrics\./.test(host)) return send({ status: 204, type: 'text/plain', body: '' });
    const t = tracker(host, url, req, { containers: site?.gtm, flags: { pixelSends: site?.pixelSends } });
    return send(t ?? { status: 204, type: 'text/plain', body: '' });
  });
  await new Promise((r) => { server.listen(port, '127.0.0.1', r); });
  return { port: server.address().port, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
if (process.argv[1] === import.meta.filename) { const s = await serve({ port: 8443 }); console.log('test sites on port', s.port); }

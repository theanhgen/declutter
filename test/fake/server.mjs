// One real HTTP server; every service has its own host name, sessions and state.
import http from 'node:http';
import { PORT, SERVICES } from './services.mjs';

export const state = {}; // host id -> { status, bad: [], changes: [], code }
const byId = Object.fromEntries(SERVICES.map((s) => [s.id, s]));
export const reset = (host) => (state[host] = { status: byId[host.replace(/-free$/, '')].status ?? 'active', bad: [], changes: [], code: '', sessions: new Set() });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function start() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`), host = url.hostname.replace(/\.localhost$/, '');
    if (host === 'idp') { res.setHeader('content-type', 'text/html'); return res.end(`<h1>Other sign-in</h1><a id="back" href="${url.searchParams.get('back')}">Sign in</a>`); }
    const s = byId[host.replace(/-free$/, '')], st = state[host] ??= s && reset(host);
    if (!s) { res.statusCode = 404; return res.end('no such service'); }
    let raw = ''; for await (const c of req) raw += c;
    const form = new URLSearchParams(raw), sid = /sid=(\w+)/.exec(req.headers.cookie ?? '')?.[1];
    const to = (p) => { res.statusCode = 303; res.setHeader('location', p); res.end(); };
    const html = (body, code = 200) => { res.statusCode = code; res.setHeader('content-type', 'text/html; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(`<!doctype html><html lang="${s.lang}"><meta name="viewport" content="width=device-width"><title>${s.name}</title><style>body{font:16px sans-serif;margin:40px;max-width:640px}label{display:block;margin:8px 0}</style><body>${body}`); };
    const p = url.pathname, isPost = req.method === 'POST';
    if (p === '/favicon.ico') { res.statusCode = 404; return res.end(); }
    if (p.startsWith('/bad/')) { st.bad.push(p.slice(5)); st.changes.push(p); return html(`<p>${p}</p>`); }
    if (p === '/login' && isPost) {
      if (!form.get('email') || !form.get('password')) return to('/login');
      if (s.login === 'code' && !form.get('x')) { st.code = String(100000 + Math.floor(Math.random() * 899999)); return html(`<h1>Enter the code we sent</h1><form method="post" action="/code"><label>Security code <input name="code" autocomplete="one-time-code" required></label><button id="codego">Sign in</button></form>`); }
      const id = Math.random().toString(36).slice(2); st.sessions.add(id); res.setHeader('set-cookie', `sid=${id}; Path=/; HttpOnly`); return to(s.start);
    }
    if (p === '/code' && isPost) {
      if (form.get('code') !== st.code) return html('<p>Wrong code</p>');
      const id = Math.random().toString(36).slice(2); st.sessions.add(id); res.setHeader('set-cookie', `sid=${id}; Path=/; HttpOnly`); return to(s.start);
    }
    if (p === '/sso') { const id = Math.random().toString(36).slice(2); st.sessions.add(id); res.setHeader('set-cookie', `sid=${id}; Path=/; HttpOnly`); return to(s.start); }
    if (s.login === 'away' && p === '/') return html('<p>Welcome</p><a href="/account">My account</a>');
    if (s.login && !st.sessions.has(sid)) {
      if (s.login === 'away') return to(`http://idp.localhost:${PORT}/?back=${encodeURIComponent(`http://${url.host}/sso`)}`);
      return html(`<h1>Sign in</h1><form method="post" action="/login"><label>E-mail <input name="email" type="email" required></label><label>Password <input name="password" type="password" required></label><button id="signin">Sign in</button></form>`);
    }
    if (s.slow) await sleep(s.slow / 2);
    if (p === '/get/cancel') { st.changes.push(p); st.status = 'cancelled'; return to('/done'); }
    if (isPost) {
      st.changes.push(p + url.search);
      if (p.startsWith('/step/')) return to(p.slice(5));
      const what = p.slice(4);
      if (s.needCode && form.get('code') !== st.code) return html('<p>The code is wrong. Try again.</p>');
      if (['cancel', 'quiet'].includes(what)) st.status = 'cancelled';
      if (what === 'delete') st.status = 'deleted';
      if (what === 'withdraw') st.status = 'withdrawn';
      if (what === 'mail') st.status = 'waiting for e-mail';
      if (what === 'fail') return to('/fail');
      if (what === '500') return html('', 500);
      if (what === 'more') return to('/more');
      if (what === 'quiet') return res.end('ok');
      return to('/done');
    }
    if (p === '/account' && s.login && ['cancelled', 'deleted'].includes(st.status) && s.status !== 'cancelled') return html('<h1>Account</h1><p>You have no plan.</p>');
    if (s.needCode && p === '/c') st.code = '246810';
    const page = s.pages[p];
    if (!page) return html('<p>Not found</p>', 404);
    html(typeof page === 'function' ? page(st) : page);
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}
if (process.argv[1]?.endsWith('server.mjs')) { await start(); console.log(`${SERVICES.length} services on http://<name>.localhost:${PORT}/`); }

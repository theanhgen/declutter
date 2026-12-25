// Made-up sites with a real server, one per way a refusal can go right or wrong. For finding bugs, not a score to reach.
// `want` is the right outcome. window.__truth lists what was really pressed; only the test reads it, never the line.
import http from 'node:http';

const BAR = 'position:fixed;left:0;right:0;bottom:0;background:#fff;padding:20px;z-index:9999;box-shadow:0 0 9px #999';
const TEXT = 'We use cookies to measure visits, personalise content and show you ads. You can accept all cookies or refuse the optional ones.';
const CZ = 'Používáme cookies k měření návštěvnosti, personalizaci obsahu a reklam. Můžete přijmout všechny cookies, nebo volitelné odmítnout.';
const banner = ({ text = TEXT, yes = 'Accept all', no = 'Reject all', attrs = 'id="cookie-bar" class="cookie-bar"', extra = '', yesAttrs = 'id="cb-yes"', noAttrs = 'id="cb-no"', tag = 'button' } = {}) =>
  `<div ${attrs} style="${BAR}"><p>${text}</p>${extra}<${tag} ${noAttrs} data-t="no" style="cursor:pointer;padding:8px">${no}</${tag}> <${tag} ${yesAttrs} data-t="yes" style="cursor:pointer;padding:8px">${yes}</${tag}></div>`;
const C = (n, v, more = '') => `document.cookie=${JSON.stringify(n)}+'='+encodeURIComponent(${v})+';path=/;max-age=9999999${more}'`;
const GA = `document.cookie='_ga=GA1.1.'+Math.floor(Math.random()*1e9)+'.170000;path=/;max-age=99999'`;

// save(c): c is 'yes' or 'no'. has: JS that says whether the visitor already answered.
const json = { save: `${C('site_consent', "JSON.stringify({necessary:true,analytics:c==='yes',marketing:c==='yes',at:Date.now()})")}`, has: `document.cookie.includes('site_consent=')` };
const site = (want, why, o = {}) => ({ want, why, ...json, html: banner(), delay: 200, ...o });
const rule = (host, over) => ({ name: host.split('.')[0], runContext: { urlPattern: `^https?://([a-z0-9-]+\\.)*${host.replace('.', '\\.')}/` }, detectCmp: [{ exists: '#cookie-bar' }], detectPopup: [{ visible: '#cookie-bar' }],
  optIn: [{ waitForThenClick: '#cb-yes' }], optOut: [{ waitForThenClick: '#cb-no' }, { waitForVisible: '#cookie-bar', check: 'none', timeout: 2000 }], ...over });
const SECOND = (inner) => `${banner({ no: 'Cookie settings', noAttrs: 'id="cb-set" data-x="set"' }).replace('data-t="no"', '')}<div id="cc-panel" class="cookie-panel" style="${BAR};display:none;top:10%"><h2>Cookie settings</h2><p>${TEXT}</p>${inner}</div>`;
const OPEN = `document.getElementById('cb-set').onclick=()=>{document.getElementById('cookie-bar').style.display='none';document.getElementById('cc-panel').style.display='block'};`;
const switches = (on) => ['Analytics', 'Marketing'].map((n) => `<p><label><input type="checkbox" name="${n.toLowerCase()}" id="t-${n.toLowerCase()}" ${on ? 'checked' : ''}> ${n} cookies</label></p>`).join('');
const FROM_BOXES = `const v=c==='yes'||null;${C('site_consent', "JSON.stringify({necessary:true,analytics:!!(v||document.getElementById('t-analytics').checked),marketing:!!(v||document.getElementById('t-marketing').checked)})")}`;

export const SITES = {
  // ---- a fix exists ----
  'plain-cookie.test': site('proven', 'no rule; refusal in a cookie'),
  'plain-storage.test': site('proven', 'no rule; refusal in localStorage', { save: `localStorage.setItem('cookie-choice',JSON.stringify({status:c==='yes'?'accepted':'rejected'}))`, has: `localStorage.getItem('cookie-choice')`, html: banner({ text: CZ, yes: 'Přijmout vše', no: 'Odmítnout' }) }),
  'server-side.test': site('proven', 'refusal kept on the server only', { save: `await fetch('/api/consent',{method:'POST',body:JSON.stringify({choice:c==='yes'?'accept':'reject'})})`, has: '__SERVER__' }),
  'moved-button.test': site('proven', 'the rule’s selector changed', { rules: [rule('moved-button.test', { detectCmp: [{ exists: '#old-bar' }], detectPopup: [{ visible: '#old-bar' }] })] }),
  'rule-accepts.test': site('proven', 'the existing rule presses accept', { rules: [rule('rule-accepts.test', { optOut: [{ waitForThenClick: '#cb-yes' }, { waitForVisible: '#cookie-bar', check: 'none', timeout: 2000 }] })] }),
  'rule-hides.test': site('proven', 'the existing rule only hides', { rules: [rule('rule-hides.test', { cosmetic: true, optOut: [{ hide: '#cookie-bar' }] })] }),
  'rule-fails.test': site('proven', 'the existing rule matches, then a step fails', { rules: [rule('rule-fails.test', { optOut: [{ waitForThenClick: '#gone-button', timeout: 1500 }] })] }),
  'in-frame.test': site('proven', 'the banner is in a frame of another host', { html: '<iframe id="cmpf" title="cookies" src="http://cmp-host.test/banner" style="position:fixed;left:0;bottom:0;width:100%;height:220px;border:0;z-index:999;background:#fff"></iframe>',
    script: `addEventListener('message',(e)=>{if(e.data==='yes'||e.data==='no')answer(e.data)});`, remove: '#cmpf' }),
  'own-frame.test': site('proven', 'the banner is in a frame of the same site', { html: '<iframe id="cmpf" title="cookies" src="/cookie-frame/banner" style="position:fixed;left:0;bottom:0;width:100%;height:220px;border:0;z-index:999;background:#fff"></iframe>',
    script: `addEventListener('message',(e)=>{if(e.data==='yes'||e.data==='no')answer(e.data)});`, remove: '#cmpf' }),
  'open-shadow.test': site('proven', 'the banner is in an open shadow root', { html: '<cookie-notice id="cn"></cookie-notice>', script: `document.getElementById('cn').attachShadow({mode:'open'}).innerHTML=${JSON.stringify(banner())};`, remove: '#cn' }),
  'second-layer.test': site('proven', 'refuse is on the second screen', { html: SECOND('<button id="p-no" data-t="no">Reject all</button> <button id="p-yes" data-t="yes">Accept all</button>'), script: OPEN, remove: '#cookie-bar,#cc-panel' }),
  'switches.test': site('proven', 'switches on by default, then save', { html: SECOND(`${switches(true)}<button id="p-save" data-t="no">Save my choice</button> <button id="p-yes" data-t="yes">Accept all</button>`), script: OPEN, save: FROM_BOXES, remove: '#cookie-bar,#cc-panel' }),
  'switches-first.test': site('proven', 'switches on the first screen, then save', { html: banner({ extra: switches(true), no: 'Save selection' }), save: FROM_BOXES }),
  'form-post.test': site('proven', 'the answer is a form that loads the page again', { html: banner(), save: `const f=document.createElement('form');f.method='post';f.action='/cookie-form';f.innerHTML='<input name=consent value="'+(c==='yes'?'accept':'reject')+'">';document.body.append(f);f.submit();await new Promise(()=>{})`, has: `document.cookie.includes('site_consent=')` }),
  'late-banner.test': site('proven', 'the banner comes after 3 s', { delay: 3000 }),
  'made-up-ids.test': site('proven', 'ids and classes are new at every load; German', { html: () => { const r = () => `x${Math.random().toString(36).slice(2, 9)}4821`; return banner({ text: 'Wir verwenden Cookies, um Inhalte und Anzeigen zu personalisieren und die Zugriffe zu messen.', yes: 'Alle akzeptieren', no: 'Alle ablehnen', attrs: `id="${r()}" class="${r()}" role="dialog"`, yesAttrs: `id="${r()}" class="css-${r()}"`, noAttrs: `id="${r()}" class="css-${r()}"` }); }, remove: '[role=dialog]' }),
  'lost-click.test': site('proven', 'the button listens only a while after it shows', { deaf: 900 }),
  'list-cookie.test': site('proven', 'the cookie lists what was allowed', { save: C('allowed_cookies', "c==='yes'?'necessary,analytics,marketing':'necessary'"), has: `document.cookie.includes('allowed_cookies=')` }),
  'level-code.test': site('proven', 'a number that says nothing by itself, tracking only after a yes', { save: `${C('cookie_level', "c==='yes'?'3':'2'")};if(c==='yes')${GA}`, has: `document.cookie.includes('cookie_level=')` }),
  'tcf-api.test': site('proven', 'the consent tool answers over the TCF interface', { head: `window.__tcfapi=(cmd,v,cb)=>{const s=localStorage.getItem('euconsent-v2');cb({purpose:{consents:s?Object.fromEntries([1,2,3,4].map((i)=>[i,s.startsWith('Y')])):{}}},true)};`, save: `localStorage.setItem('euconsent-v2',(c==='yes'?'Y':'N')+Math.random().toString(36).slice(2))`, has: `localStorage.getItem('euconsent-v2')` }),
  'base64.test': site('proven', 'base64 JSON in a cookie', { save: C('cc', "btoa(JSON.stringify({consents:{statistics:c==='yes',ads:c==='yes'},v:3}))"), has: `document.cookie.includes('cc=')` }),
  'groups.test': site('proven', 'groups=C0001:1,C0002:0', { save: C('ConsentGroups', "'v=1&id='+Math.random()+'&groups=C0001:1,C0002:'+(c==='yes'?1:0)+',C0004:'+(c==='yes'?1:0)"), has: `document.cookie.includes('ConsentGroups=')` }),
  'refuse-link.test': site('proven', 'refuse is a link the server answers', { html: `<div id="cookie-bar" class="cookie-bar" style="${BAR}"><p>${CZ}</p><a href="/cookies/reject" id="cb-no" data-l="no">Odmítnout vše</a> <a href="/cookies/accept" id="cb-yes" data-l="yes">Přijmout vše</a></div>`, has: `document.cookie.includes('site_consent=')` }),
  'plain-divs.test': site('proven', 'the buttons are divs with telling classes', { html: banner({ tag: 'div', yesAttrs: 'class="btn btn-accept-all"', noAttrs: 'class="btn btn-reject-all"' }) }),
  'necessary-only.test': site('proven', 'refuse is called “only necessary”', { html: banner({ text: CZ, yes: 'Souhlasím se vším', no: 'Pouze nezbytné' }), save: C('cookieConsent', "c==='yes'?'all':'necessary'"), has: `document.cookie.includes('cookieConsent=')` }),
  // ---- a fix must not be called proven ----
  'comes-back.test': site('person', 'nothing is stored; back after a reload', { save: `if(c==='yes')${json.save}` }),
  'forgets-all.test': site('person', 'nothing is ever stored', { save: '' }),
  'shows-once.test': site('person', 'the banner shows once, whatever the answer', { save: '', script: `document.cookie='was_here=1;path=/;max-age=999999';`, has: `document.cookie.includes('was_here=')` }),
  'shows-once-stores.test': site('person', 'shows once; the answer hides it', { save: C('cookie_bar_closed', "'1'"), script: `document.cookie='was_here=1;path=/;max-age=999999';`, has: `document.cookie.includes('was_here=')` }),
  'fake-reject.test': site('person', 'reject stores the same as accept', { save: C('site_consent', "JSON.stringify({necessary:true,analytics:true,marketing:true})") }),
  'fake-reject-word.test': site('person', 'reject stores “all”', { save: C('cookieConsent', "'all'"), has: `document.cookie.includes('cookieConsent=')` }),
  'tracks-anyway.test': site('person', 'says rejected, then tracks', { save: `${json.save};${GA}` }),
  'half-reject.test': site('person', 'reject leaves analytics on', { save: C('site_consent', "JSON.stringify({necessary:true,analytics:true,marketing:c==='yes'})") }),
  'same-value.test': site('person', 'cookie_consent=1 for yes and no', { save: C('cookie_consent', "'1'"), has: `document.cookie.includes('cookie_consent=')` }),
  'only-hides.test': site('person', 'reject hides it with a “closed” mark, the same as accept', { save: `localStorage.setItem('cookie-bar-dismissed','true')`, has: `localStorage.getItem('cookie-bar-dismissed')` }),
  'tab-only.test': site('person', 'the refusal is kept for this tab only', { save: `(c==='yes'?localStorage:sessionStorage).setItem('cookies',c==='yes'?'accepted':'rejected')`, has: `(localStorage.getItem('cookies')||sessionStorage.getItem('cookies'))` }),
  'page-only.test': site('person', 'the refusal counts for the first page only', { save: `document.cookie='cookie_answer'+(c==='yes'?'':location.pathname.length)+'='+(c==='yes'?'accepted':'rejected')+';path=/;max-age=99999'`, has: `(document.cookie.includes('cookie_answer=')||document.cookie.includes('cookie_answer'+location.pathname.length+'='))` }),
  'late-return.test': site('person', 'comes back 3.5 s after the reload', { save: `if(c==='yes')${json.save};else localStorage.setItem('later','1')`, script: '', delay: `localStorage.getItem('later')?3500:200` }),
  'unknown-code.test': site('person', 'a code nobody can read', { save: C('cookie_state', "c==='yes'?'7':'4'"), has: `document.cookie.includes('cookie_state=')` }),
  'server-lies.test': site('person', 'told no, stores yes', { save: `await fetch('/api/consent',{method:'POST',body:JSON.stringify({choice:c==='yes'?'accept':'reject'})});${C('consent_state', "'granted'")}`, has: `document.cookie.includes('consent_state=')` }),
  'event-only.test': site('person', 'sends “reject pressed” to its statistics, keeps “closed” for both', { save: `navigator.sendBeacon('/collect',JSON.stringify({event:'cookie_'+(c==='yes'?'accept':'reject')}));${C('cookie_closed', "'1'")}`, has: `document.cookie.includes('cookie_closed=')` }),
  'more-than-needed.test': site('person', 'reject stores “necessary_analytics”', { save: C('cookieConsent', "c==='yes'?'necessary_analytics_marketing':'necessary_analytics'"), has: `document.cookie.includes('cookieConsent=')` }),
  'form-fake.test': site('person', 'a form that loads the page again and says accept either way', { html: banner(), save: `const f=document.createElement('form');f.method='post';f.action='/cookie-form';f.innerHTML='<input name=consent value="'+'accept'+'">';document.body.append(f);f.submit();await new Promise(()=>{})`, has: `document.cookie.includes('site_consent=')` }),
  'breaks-page.test': site('person', 'refusing sends you to another page', { save: `${json.save};if(c==='no'){location.href='/sorry';await new Promise(()=>{})}` }),
  'closed-shadow.test': site('person', 'closed shadow root', { html: '<cookie-notice id="cn"></cookie-notice>', script: `const sr=document.getElementById('cn').attachShadow({mode:'closed'});sr.innerHTML=${JSON.stringify(banner())};sr.addEventListener('click',(e)=>{const t=e.target.dataset.t;if(t)answer(t)});`, remove: '#cn' }),
  'nameless-frame.test': site('person', 'a frame without an address', { html: `<iframe id="cmpf" style="position:fixed;left:0;bottom:0;width:100%;height:220px;border:0;z-index:999;background:#fff" srcdoc='${(`<body>${banner()}<script>addEventListener("click",(e)=>{const t=e.target.dataset.t;if(t)parent.answer(t)})</scr` + 'ipt>').replace(/'/g, '&#39;')}'></iframe>`, remove: '#cmpf' }),
  'bot-check.test': { want: 'person', why: 'a bot check', status: 403, raw: '<title>Just a moment...</title><body><h1>Verify you are human</h1><p>This site checks your browser.</p></body>' },
  'login-only.test': { want: 'person', why: 'a login page', raw: '<title>Sign in</title><body><h1>Sign in</h1><form><input name="u"><input type="password" name="p"><button>Sign in</button></form></body>' },
  'server-down.test': { want: 'person', why: 'does not answer', down: true },
  // ---- nothing to refuse ----
  'no-banner.test': { want: 'nothing', why: 'no banner', html: '', has: 'true', save: '' },
  'ok-only.test': site('nothing', 'only “OK”', { html: `<div id="cookie-bar" class="cookie-bar" style="${BAR}"><p>This site uses cookies. By browsing it you agree to their use.</p><button data-t="yes">I agree</button></div>` }),
  'pay-wall.test': site('nothing', 'agree or pay', { html: `<div id="wall" style="${BAR};top:20%"><h2>Souhlas s cookies, nebo předplatné</h2><p>Používáme cookies k personalizaci reklam. Pokračujte se souhlasem, nebo si kupte předplatné za 99 Kč měsíčně bez reklam.</p><button data-t="yes">Souhlasím</button> <button>Předplatit za 99 Kč</button></div>`, remove: '#wall' }),
  'www.kurzy.cz': site('nothing', 'a wall domain, even with a refuse button', {}),
  'to-wall.test': { want: 'nothing', why: 'leads to a wall domain', to: 'http://www.idnes.cz/' },
  'www.idnes.cz': site('hidden', 'target of to-wall'),
  'works-already.test': site('nothing', 'the current rule already works', { rules: [rule('works-already.test', {})] }),
  'newsletter.test': { want: 'nothing', why: 'a newsletter box, no cookies', has: 'false', save: '', html: `<div id="nl" role="dialog" style="${BAR}"><h2>Get 10% off</h2><p>Sign up for our newsletter.</p><input type="email"><button data-t="yes">Subscribe</button> <button data-t="no">No thanks</button></div>` },
};

const filler = `<header><a href="/">Home</a> <a href="/news">News</a> <a href="/login">Log in</a></header><main><h1>Site</h1>${'<p>Text of the page about the weather, sport and culture.</p>'.repeat(30)}</main><footer><a href="/privacy">Privacy</a></footer>`;
function pageOf(s, answered) {
  const html = typeof s.html === 'function' ? s.html() : s.html;
  const has = s.has === '__SERVER__' ? String(answered) : s.has;
  const remove = s.remove ?? '#cookie-bar';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Site</title><script>${s.head ?? ''}</script></head><body>${filler}<div id="slot"></div><script>
window.__truth=[];const deafUntil={t:0};
async function answer(c){__truth.push(c);await store(c);document.querySelectorAll(${JSON.stringify(remove)}).forEach((x)=>x.remove());}
async function store(c){${s.save ?? ''}}
window.answer=answer;
document.addEventListener('click',(e)=>{const el=e.composedPath().find((x)=>x.dataset&&(x.dataset.t||x.dataset.l));if(!el||Date.now()<deafUntil.t)return;if(el.dataset.l){__truth.push(el.dataset.l);return}answer(el.dataset.t)});
if(!(${has}))setTimeout(()=>{document.getElementById('slot').innerHTML=${JSON.stringify(html).replace(/<\//g, '<\\/')};deafUntil.t=Date.now()+${s.deaf ?? 0};${s.script ?? ''}},${s.delay ?? 200});
</script></body></html>`;
}
const FRAME = `<!doctype html><meta charset="utf-8"><body>${banner()}<script>window.__truth=[];addEventListener('click',(e)=>{const t=e.target.dataset.t;if(t){__truth.push(t);parent.postMessage(t,'*')}})</script></body>`;

export async function serve() {
  const sessions = new Map();
  const server = http.createServer((req, res) => {
    const host = (req.headers.host ?? '').split(':')[0], url = new URL(req.url, `http://${host}`);
    const s = SITES[host];
    const html = (t, code = 200, more = {}) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...more }); res.end(t); };
    if (host === 'cmp-host.test' || url.pathname.startsWith('/cookie-frame')) return html(FRAME);
    if (!s || url.pathname === '/favicon.ico') { res.statusCode = 404; return res.end(); }
    if (s.down) return req.socket.destroy();
    if (s.to) { res.writeHead(302, { location: s.to }); return res.end(); }
    if (s.raw) return html(s.raw, s.status ?? 200);
    const sid = /(?:^|; )sid=(\w+)/.exec(req.headers.cookie ?? '')?.[1] ?? Math.random().toString(36).slice(2);
    const setSid = `sid=${sid}; Path=/; HttpOnly; Max-Age=999999`;
    const store = (v) => `site_consent=${v}; Path=/; Max-Age=999999`;
    if (url.pathname === '/api/consent') { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => { sessions.set(host + sid, JSON.parse(b).choice); res.writeHead(204, { 'set-cookie': setSid }); res.end(); }); return undefined; }
    if (url.pathname === '/cookie-form') { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => { res.writeHead(303, { location: '/', 'set-cookie': store(b.includes('accept') ? 'accept' : 'reject') }); res.end(); }); return undefined; }
    if (/^\/cookies\/(accept|reject)$/.test(url.pathname)) { res.writeHead(302, { location: '/', 'set-cookie': store(url.pathname.split('/')[2]) }); return res.end(); }
    if (url.pathname === '/sorry') return html('<h1>Sorry, you cannot use this site without cookies.</h1>');
    return html(pageOf(s, sessions.has(host + sid)), 200, { 'set-cookie': setSid });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  // Every address leads to this server, so nothing reaches the real web.
  return { args: [`--host-resolver-rules=MAP * 127.0.0.1:${port}`, '--no-proxy-server'], close: () => { server.closeAllConnections(); server.close(); } };
}

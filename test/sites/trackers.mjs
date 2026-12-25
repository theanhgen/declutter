// Local stand-ins for tracking services, answering on the real host names (the browser sends every name to this
// machine). They behave like the real ones where it matters: which address is called, which cookies are set, and what
// consent mode does. No code of the real services is used.
const js = (body) => ({ type: 'text/javascript', body });
const gif = (headers = {}) => ({ type: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'), headers });
const rnd = () => Math.random().toString(36).slice(2, 12) + Math.floor(Math.random() * 1e9);
const lasting = '; Path=/; Max-Age=33696000; SameSite=None; Secure';

const helpers = `const ck=(n,v,d)=>{document.cookie=n+'='+v+'; path=/; max-age='+(d*86400)+'; SameSite=Lax'};
const get=(n)=>(document.cookie.match(new RegExp('(?:^|; )'+n+'=([^;]*)'))||[])[1];
const id=()=>Math.floor(Math.random()*2e9)+'.'+Math.floor(Date.now()/1000);
const px=(u)=>{new Image().src=u};`;

// gtag.js: consent mode v2, GA4 (G-) and Google Ads (AW-)
const gtag = (tid, first) => js(`(()=>{${helpers}
const ics=((window.google_tag_data=window.google_tag_data||{}).ics=window.google_tag_data.ics||{entries:{}}).entries;
const types=['ad_storage','analytics_storage','ad_user_data','ad_personalization'];
const val=(t)=>{const e=ics[t];return !e?null:e.update!==undefined?e.update:e.default};
const L=(t)=>{const e=ics[t];if(!e)return'l';const f=(x)=>x===undefined?'-':x?'g':'d';return({'d-':'p','dd':'q','dg':'r','g-':'t','gd':'u','gg':'v','-d':'m','-g':'n'})[f(e.default)+f(e.update)]||'l'};
const signal=()=>{const any=types.some(t=>ics[t]);const n=(t)=>val(t)===null?'1':val(t)?'1':'0';
 return any?'&gcs=G1'+n('ad_storage')+n('analytics_storage')+'&gcd=13'+types.map(L).join('3')+'5':'&gcd=13l3l3l3l1'};
const cfg=window.__gtagIds=window.__gtagIds||[];
const hit=(t,ev)=>{ if(t.startsWith('G-')){ const ok=val('analytics_storage')!==false; let cid=ok&&get('_ga'); if(cid)cid=cid.replace('GA1.1.',''); if(ok&&!cid){cid=id();ck('_ga','GA1.1.'+cid,400);ck('_ga_'+t.slice(2),'GS2.1.s'+Date.now()+'$o1',400)}
   navigator.sendBeacon(${JSON.stringify(first ?? 'https://region1.google-analytics.com')}+'/g/collect?v=2&tid='+t+'&cid='+(cid||id())+signal()+'&en='+ev+'&dl='+encodeURIComponent(location.href)); }
 else { const ok=val('ad_storage')!==false; if(ok&&!get('_gcl_au'))ck('_gcl_au','1.1.'+id(),90);
   px('https://googleads.g.doubleclick.net/pagead/viewthroughconversion/'+t.replace('AW-','')+'/?random='+Date.now()+signal()+'&url='+encodeURIComponent(location.href)); } };
const run=(a)=>{ if(a[0]==='consent'){for(const[k,v]of Object.entries(a[2]||{})){if(!types.includes(k))continue;(ics[k]=ics[k]||{})[a[1]]=v==='granted'} if(a[1]==='update')cfg.forEach(t=>hit(t,'consent_update'))}
 if(a[0]==='config'){cfg.push(a[1]);setTimeout(()=>hit(a[1],'page_view'),50)} if(a[0]==='event')cfg.forEach(t=>hit(t,a[1])) };
if(!window.__gtagOn){window.__gtagOn=1;const dl=window.dataLayer=window.dataLayer||[];const q=[...dl];const push=dl.push.bind(dl);dl.push=(x)=>{const r=push(x);if(x&&x.length!==undefined)run(x);return r};q.forEach(x=>x&&x.length!==undefined&&run(x))}
})();`);

const fbevents = js(`(()=>{${helpers}
let revoked=false;const ids=[];const send=(ev)=>{if(revoked||!ids.length)return; if(!get('_fbp'))ck('_fbp','fb.0.'+Date.now()+'.'+Math.floor(Math.random()*1e18),90);
 ids.forEach(i=>px('https://www.facebook.com/tr/?id='+i+'&ev='+ev+'&dl='+encodeURIComponent(location.href)+'&fbp='+get('_fbp')))};
const run=(a)=>{ if(a[0]==='consent'){revoked=a[1]==='revoke';} if(a[0]==='init')ids.push(a[1]); if(a[0]==='track')send(a[1]) };
const q=(window.fbq&&window.fbq.queue)||[];window.fbq=function(){run(arguments)};q.forEach(run)})();`);

export const FB = (id) => `!function(f,n){if(f.fbq)return;n=f.fbq=function(){n.queue.push(arguments)};n.queue=[];var t=document.createElement('script');t.async=true;t.src='https://connect.facebook.net/en_US/fbevents.js';document.head.appendChild(t)}(window);`
  + `fbq('init','${id}');fbq('track','PageView');`;
export const GTAG = (id) => `window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${id}');(function(s){s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=${id}';document.head.appendChild(s)})(document.createElement('script'));`;
export const LOAD = (src) => `(function(s){s.async=true;s.src='${src}';document.head.appendChild(s)})(document.createElement('script'));`;
export const GTM = (id) => `(function(w,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':Date.now(),event:'gtm.js'});var j=document.createElement('script');j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;document.head.appendChild(j)})(window,'dataLayer','${id}');`;
export const TRACK = {
  hotjar: LOAD('https://static.hotjar.com/c/hotjar-3141592.js?sv=6'), tiktok: LOAD('https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=C4TEST'),
  clarity: LOAD('https://www.clarity.ms/tag/abcd1234'), uet: LOAD('https://bat.bing.com/bat.js'), linkedin: LOAD('https://snap.licdn.com/li.lms-analytics/insight.min.js'),
  adnet: LOAD('https://ib.adnxs.com/seg/tag.js'),
};

// containers: { 'GTM-X': 'code run by the container' }
export function tracker(host, url, req, { containers = {}, flags }) {
  const p = url.pathname;
  const has = (n) => new RegExp(`(^|; )${n}=`).test(req.headers.cookie ?? '');
  if (host === 'www.googletagmanager.com') {
    if (p === '/gtag/js') return gtag(url.searchParams.get('id'));
    if (p === '/gtm.js') return js(`/* container */(()=>{${containers[url.searchParams.get('id')] ?? ''}})();`);
    if (p === '/ns.html') return { type: 'text/html', body: '' };
  }
  if (/google-analytics\.com$/.test(host)) return { status: 204, type: 'text/plain', body: '' };
  if (host === 'googleads.g.doubleclick.net') return gif(url.searchParams.get('gcs')?.startsWith('G10') ? { 'set-cookie': `test_cookie=CheckForPermission; Domain=.doubleclick.net; Path=/; Max-Age=900; SameSite=None; Secure` } : has('IDE') ? {} : { 'set-cookie': `IDE=AHWqTU${rnd()}${rnd()}; Domain=.doubleclick.net${lasting}` });
  if (host === 'securepubads.g.doubleclick.net') return { type: 'text/plain', body: '{}', headers: { 'set-cookie': 'test_cookie=CheckForPermission; Domain=.doubleclick.net; Path=/; Max-Age=900; SameSite=None; Secure', 'access-control-allow-origin': '*' } };
  if (host === 'connect.facebook.net') return fbevents;
  if (host === 'www.facebook.com') return gif();
  if (host === 'static.hotjar.com') return js(`(()=>{${helpers} if(!get('_hjSessionUser_3141592'))ck('_hjSessionUser_3141592',btoa('{"id":"'+crypto.randomUUID()+'"}').replace(/=/g,''),365);fetch('https://content.hotjar.io/?site_id=3141592&gzip=1',{method:'POST',mode:'no-cors',body:'{}'})})();`);
  if (host === 'content.hotjar.io') return { type: 'text/plain', body: 'ok' };
  if (host === 'www.clarity.ms') return js(`(()=>{${helpers} if(!window.__clarityNoCookies){ck('_clck',Math.random().toString(36).slice(2)+'^2^g0i^0^1234',365)} navigator.sendBeacon('https://k.clarity.ms/collect','{}')})();`);
  if (host === 'k.clarity.ms') return { status: 204, type: 'text/plain', body: '' };
  if (host === 'analytics.tiktok.com') return p.endsWith('.js') ? js(`(()=>{${helpers} if(!get('_ttp'))ck('_ttp',crypto.randomUUID().replace(/-/g,'').slice(0,26),390);fetch('https://analytics.tiktok.com/api/v2/pixel',{method:'POST',mode:'no-cors',body:JSON.stringify({event:'Pageview'})})})();`) : { type: 'text/plain', body: '' };
  if (host === 'bat.bing.com') return p === '/bat.js' ? js(`(()=>{${helpers} const c=(window.uetq||[]).filter(x=>x&&x.consent).pop();const a=c?c.consent:'';if(a!=='D'&&!get('_uetvid'))ck('_uetvid',crypto.randomUUID().replace(/-/g,''),390);px('https://bat.bing.com/action/0?ti=5550001&Ver=2&evt=pageLoad'+(a?'&asc='+a:'')+'&rn='+Math.random())})();`) : gif();
  if (host === 'snap.licdn.com') return js('new Image().src="https://px.ads.linkedin.com/collect?v=2&fmt=js&pid=99887&time="+Date.now();');
  if (host === 'px.ads.linkedin.com') return gif(has('li_sugr') ? {} : { 'set-cookie': `li_sugr=${crypto.randomUUID()}; Domain=.linkedin.com${lasting}` });
  if (host === 'plausible.io') return p === '/api/event' ? { status: 202, type: 'text/plain', body: 'ok', headers: { 'access-control-allow-origin': '*' } } : js('navigator.sendBeacon("https://plausible.io/api/event",JSON.stringify({n:"pageview",u:location.href}));');
  if (host === 'c.seznam.cz') return p.startsWith('/js/') ? js('window.rc={retargetingHit:(o)=>{new Image().src="https://c.seznam.cz/retargeting?id="+o.rtgId+"&consent="+o.consent+"&url="+encodeURIComponent(location.href)}};(window.rcq||[]).forEach(o=>rc.retargetingHit(o));') : gif(url.searchParams.get('consent') === '1' ? { 'set-cookie': `sid=id=${rnd()}|t=${Date.now()}; Domain=.seznam.cz${lasting}` } : {});
  if (host === 'ib.adnxs.com') return p === '/seg/tag.js' ? js(`(()=>{let u=localStorage.getItem('partner_uid');if(!u){u=crypto.randomUUID();localStorage.setItem('partner_uid',u)} fetch('https://ib.adnxs.com/prebid/x?u='+u,{mode:'no-cors'})})();`) : { type: 'text/plain', body: '{}' };
  if (/^www\.youtube(-nocookie)?\.com$/.test(host)) return { type: 'text/html', body: '<body style="background:#000;color:#fff">video player<script>new Image().src="https://googleads.g.doubleclick.net/pagead/id?x=1"</script></body>', headers: host.includes('nocookie') ? {} : { 'set-cookie': [`VISITOR_INFO1_LIVE=${rnd()}; Domain=.youtube.com${lasting}`, `YSC=${rnd()}; Domain=.youtube.com; Path=/; SameSite=None; Secure`] } };
  if (host === 'js.stripe.com') return js(`(()=>{${helpers} ck('__stripe_mid',crypto.randomUUID(),365);fetch('https://m.stripe.com/6',{method:'POST',mode:'no-cors',body:'x'})})();`);
  if (host === 'www.google.com' && p === '/recaptcha/api.js') return js('fetch("https://www.google.com/recaptcha/api2/clr?k=1",{method:"POST",mode:"no-cors"});');
  if (host === 'www.google.com') return { type: 'text/plain', body: '', headers: { 'set-cookie': `_GRECAPTCHA=09A${rnd()}${rnd()}; Path=/recaptcha; Max-Age=15552000; SameSite=None; Secure` } };
  if (host === 'browser.sentry-cdn.com') return js('fetch("https://o1.ingest.sentry.io/api/1/envelope/",{method:"POST",mode:"no-cors",body:"{}"});');
  if (host === 'widget.intercom.io') return js(`(()=>{${helpers} ck('intercom-id-abc',crypto.randomUUID(),270);fetch('https://api-iam.intercom.io/messenger/web/ping',{method:'POST',mode:'no-cors',body:'app=abc'})})();`);
  if (host === 'ad.example-network.test') return gif({ 'set-cookie': `uid=${rnd()}; Path=/; Max-Age=33696000; SameSite=None; Secure` });
  if (host === 'embed.partner-widget.test') return { type: 'text/html', body: `<body>reviews<script>${FB('777000777')}</script></body>` };
  if (host === 'cdn.shopify.com' && p.includes('web-pixels')) return js(flags.pixelSends ? `${FB('424242')}` : '/* app pixel, sandboxed: loaded, collects nothing without consent */');
  return null;
}
export { gtag, js };

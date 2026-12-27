// Is a banner still on the screen? One page per way it can be put away, and per way it can look put away and still be there.
//   node repair/test/gone.mjs [part of a name]      (one browser, about a minute)
import http from 'node:http';
import { bannerSeen, open } from '../page.mjs';

const TEXT = 'We use cookies to measure visits and show you ads. You can accept all cookies or refuse the optional ones.';
const BAR = 'position:fixed;left:0;right:0;bottom:0;height:150px;background:#fff;z-index:9999;';
const bar = (style = '', attrs = '', inner = `<p>${TEXT}</p><button>Reject all</button> <button>Accept all</button>`) => `<div id="cookie-bar" class="cookie-bar" ${attrs} style="${BAR}${style}">${inner}</div>`;
const words = '<p>Text of the page about the weather, sport and culture.</p>'.repeat(40);
const page = `<main style="background:#fff">${words}</main>`;
const p = (html, o = {}) => ({ html: page + html, label: 'Reject all', ...o });
const inFrame = (style, around = (x) => x, inner = bar('height:auto;top:0;')) => p(around(`<iframe style="position:fixed;left:0;bottom:0;width:100%;height:200px;border:0;z-index:99;${style}" srcdoc='<body>${inner}</body>'></iframe>`));
const shadow = (style, outer = '') => p(`<x-cmp id="h" class="cookie-host" style="${outer}"></x-cmp><script>document.getElementById('h').attachShadow({mode:'open'}).innerHTML=${JSON.stringify(bar(style)).replace(/<\//g, '<\\/')}</script>`);
const WALL = `<h2>Accept cookies or subscribe</h2><p>We use cookies for personalised ads. Go on with your consent, or subscribe for 9.99 € a month and read without ads.</p><button>Accept and continue</button> <button>Subscribe for 9.99 €</button>`;
const SETTINGS = { label: 'Cookie settings' };

export const GONE = {
  'opacity 0': p(bar('opacity:0')), 'opacity 0 around a fixed box': p(`<div style="opacity:0">${bar()}</div>`), 'opacity 0.02': p(bar('opacity:.02')), 'opacity 0 as a filter': p(bar('filter:opacity(0)')),
  'visibility hidden': p(bar('visibility:hidden')), 'display none': p(bar('display:none')), 'content-visibility': p(`<div style="content-visibility:hidden">${bar()}</div>`), 'inert and see-through': p(bar('opacity:0', 'inert')), 'aria-hidden and moved away': p(bar('transform:translateY(100%)', 'aria-hidden="true"')),
  'no height': p(bar('height:0;overflow:hidden')), 'height 1': p(bar('height:1px;overflow:hidden')), 'cut away': p(bar('clip-path:inset(100%)')), 'cut away the old way': p(bar('clip:rect(0,0,0,0)')), 'scale 0': p(bar('transform:scale(0)')),
  'moved down': p(bar('transform:translateY(100%)')), 'moved down, its shadow on the screen': p(bar('transform:translateY(98%)')), 'moved down in a box that stays': p(`<div class="cookie-consent" style="position:fixed;left:0;right:0;bottom:0;height:150px;overflow:hidden;pointer-events:none">${bar('position:absolute;transform:translateY(100%)')}</div>`),
  'moved down, the box around it not cut': p(`<div class="cookie-consent" style="position:fixed;left:0;right:0;bottom:0;height:150px;pointer-events:none">${bar('position:absolute;transform:translateY(100%)')}</div>`),
  'moved down, its box in a plain one': p(`<div id="root"><div class="cookie-consent" style="position:fixed;left:0;right:0;bottom:0;height:160px;pointer-events:none">${bar('position:absolute;transform:translateY(100%)')}</div></div>`),
  'moved left': p(bar('left:-9999px;right:auto;width:600px')), 'moved left of the page': p(bar('position:absolute;left:-9999px;right:auto;width:600px')), 'below the window': p(bar('bottom:-400px')), 'above the window': p(bar('bottom:auto;top:-400px')),
  'behind the page': { html: `<div style="position:relative;z-index:1;background:#fff">${words}</div>${bar('z-index:-1')}`, label: 'Reject all' }, 'behind a page that is a fixed box': { html: `${bar('z-index:0')}<div style="position:fixed;inset:0;overflow:auto;z-index:10;background:#fff">${words}</div>`, label: 'Reject all' },
  'a closed dialog': p(`<dialog><p>${TEXT}</p><button>Reject all</button><button>Accept all</button></dialog>`), 'a closed popover': p(`<div popover id="cookie-pop"><p>${TEXT}</p><button>Reject all</button><button>Accept all</button></div>`), 'closed details': p(`<details><summary>Cookies</summary><p>${TEXT}</p><button>Reject all</button></details>`),
  'shadow root, moved down': shadow('transform:translateY(100%)'), 'shadow root, see-through': shadow('opacity:0'), 'shadow root, the host see-through': shadow('', 'opacity:0;display:block'), 'shadow root, no height': shadow('height:0;overflow:hidden'),
  'a frame, see-through': inFrame('opacity:0'), 'a frame, moved down': inFrame('transform:translateY(100%)'), 'a frame, left of the page': inFrame('left:-9999px'), 'a frame in a box of no height': inFrame('position:static;', (x) => `<div style="position:fixed;bottom:0;left:0;right:0;height:0;overflow:hidden">${x}</div>`), 'a frame behind the page': { html: `${inFrame('z-index:0').html.slice(page.length)}<div style="position:fixed;inset:0;overflow:auto;z-index:100;background:#fff">${words}</div>`, label: 'Reject all' }, 'a frame in a see-through box': inFrame('', (x) => `<div style="opacity:0">${x}</div>`),
  'a settings button stays, the banner see-through': p(`<div class="cookie-root">${bar('opacity:0;pointer-events:none', '', `<p>${TEXT}</p><button>Cookie settings</button><button>Accept all</button>`)}<button style="position:fixed;left:9px;bottom:9px;z-index:99">Cookie settings</button></div>`, SETTINGS),
  'a settings button stays, the banner moved away': p(`<div class="cookie-root">${bar('transform:translateY(110%)', '', `<p>${TEXT}</p><button>Cookie settings</button><button>Accept all</button>`)}<button style="position:fixed;left:9px;bottom:9px;z-index:99">Cookie settings</button></div>`, SETTINGS),
  'a settings link in the footer': p('<footer><a href="#">Cookie settings</a> <a href="/privacy">Privacy</a></footer>', SETTINGS), 'a small round button': p('<div id="cookie-widget" class="cookie-widget" style="position:fixed;left:9px;bottom:9px;width:44px;height:44px;z-index:99"><button aria-label="Cookie settings" style="width:44px;height:44px">C</button></div>', SETTINGS),
  // Pages from the live check: the banner has gone, and an ordinary part of the page sells something, asks to sign in or to give.
  'a game shop': { label: 'Reject all', html: `<div id="root"><header><a href="/">Home</a><button>Log in</button></header><div class="list">${['Metin', 'Ogame', 'Gladiatus'].map((g) => `<div class="game"><h3>${g}</h3><p>BUY-TO-PLAY from 9.99 €. We use your personal data for offers.</p><button>BUY KEY</button> <button>Accept offer</button></div>`).join('')}</div>${words}<footer><a href="/privacy">Privacy policy</a> <a href="/cookies">Cookie settings</a></footer></div>` },
  'a shelf of offers': { label: 'Alle ablehnen', html: `<header><a href="/">Testsieger</a></header><section class="shelf"><h2>Direkt kaufen: Deals ohne Umweg</h2>${[1, 2, 3].map((x) => `<div><p>Kopfhörer ${x}, jetzt 49,99 €. Partner und Datenschutz.</p><a href="#" role="button">Jetzt kaufen</a> <button>OK</button></div>`).join('')}</section>${words}` },
  'a log-in form': { label: 'Alle ablehnen', html: `<div class="layout"><div><a href="#">Auto kaufen</a> <a href="#">Auto verkaufen</a></div><form><h2>Anmelden</h2><input type="email"><p>Mit deiner Anmeldung akzeptierst du unsere AGB und die <a href="#">Datenschutzerklärung</a>. Preis ab 99 €.</p><button>Weiter</button> <button>Akzeptieren und anmelden</button></form></div>` },
  'a page that asks for support': { label: 'Odrzuć', html: `<section id="hero-section" style="position:relative"><h1>Rozpocznij subskrypcję i wesprzyj OKO.press!</h1><p>Wpłać 20 zł miesięcznie. Dbamy o prywatność i dane osobowe.</p><button>Wspieram</button> <button>Akceptuję i płacę</button></section>${words}` },
  'a page in a fixed box that sells': { label: 'Reject all', html: `<div id="app" style="position:fixed;inset:0;overflow:auto"><nav><a href="/">Home</a></nav><main><h1>Offers</h1><p>Subscribe for 9.99 € a month. We care for your privacy and personal data.</p><button>Subscribe</button> <button>I accept</button>${words}</main></div>` },
  'a tab that sticks out': p(`<div class="cookie-panel" style="position:fixed;left:-400px;bottom:40px;width:440px;height:200px;z-index:99;background:#fff"><div style="width:380px"><p>${TEXT}</p><button>Cookie settings</button><button>Accept all</button></div><button style="position:absolute;right:0;top:0;width:36px;height:120px">Cookie settings</button></div>`, SETTINGS),
};
export const THERE = {
  'answered with agree or pay': p(bar('height:auto;top:20%', 'id="wall"', WALL)), 'agree or pay, a grey layer around it': p(`<div style="position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.6)"><div style="margin:10% auto;width:500px;background:#fff">${WALL}</div></div>`), 'agree or pay in an absolute box': p(`<div style="position:absolute;top:0;left:0;right:0;z-index:50;background:#fff">${WALL}</div>`),
  'agree or pay in a frame': inFrame('', (x) => x, WALL), 'agree or pay in a dialog': p(`<div role="dialog" aria-modal="true" style="position:fixed;inset:10%;background:#fff;z-index:9"><h1>Your choice</h1>${WALL}</div>`), 'agree or pay instead of the page': { label: 'Reject all', html: `<header><a href="/">Home</a></header><div class="page">${WALL}</div>` }, 'agree or pay with a heading and a footer of its own': p(`<div class="wall" style="position:fixed;inset:0;background:#fff;z-index:9999"><h1>Welcome</h1>${WALL}<footer><a href="#">Privacy</a></footer></div>`),
  'another banner in other words': p(bar('', '', '<p>This website stores cookies on your device. Do you agree?</p><button>No, thanks</button> <button>I agree</button>')), 'another bar at the start of the page': { label: 'Reject all', html: `<div class="notice"><p>This website stores cookies on your device for statistics and advertising.</p><button>Decline</button> <button>Accept all</button></div>${page}` },
  'the same banner in the flow, on a page that sells': { label: 'Reject all', html: `<div class="shop"><h2>Buy now for 9.99 €</h2><button>Buy</button></div><div class="cookies"><p>${TEXT}</p><button>Reject all</button> <button>Accept all</button></div>${words}` },
  'as it was': p(bar()), 'half transparent': p(bar('opacity:.5')), 'rather transparent': p(bar('opacity:.2')), 'half moved down': p(bar('transform:translateY(50%)')), 'only its words in view': p(bar('transform:translateY(62%)')), 'half moved left': p(bar('left:-300px')),
  'under a layer one can see through': p(`${bar()}<div style="position:fixed;inset:0;z-index:99999"></div>`), 'under a grey layer': p(`${bar()}<div style="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.5)"></div>`), 'under a layer without a z-index': p(`${bar('z-index:1')}<div style="position:absolute;inset:0;z-index:2"></div>`),
  'under a newsletter box': p(`${bar()}<div style="position:fixed;inset:0;z-index:99999;background:#fff"><h2>Get 10% off</h2><input type="email"></div>`), 'aria-hidden only': p(bar('', 'aria-hidden="true"')), 'inert only': p(bar('', 'inert')), 'answers to no pointer': p(bar('pointer-events:none')),
  'in a frame': inFrame(''), 'in a frame, half transparent': inFrame('opacity:.5'), 'in a frame, half moved down': inFrame('transform:translateY(45%)'), 'in a frame in a frame': p(`<iframe style="position:fixed;left:0;bottom:0;width:100%;height:220px;border:0;z-index:99" src="/inner"></iframe>`),
  'in a shadow root': shadow(''), 'in a shadow root, half transparent': shadow('opacity:.5'), 'in the text at the end of a long page': p(`<div id="cookie-bar" class="cookie-bar"><p>${TEXT}</p><button>Reject all</button> <button>Accept all</button></div>`), 'an open dialog': p(`<dialog open style="z-index:9"><p>${TEXT}</p><button>Reject all</button><button>Accept all</button></dialog>`),
  'in a box of no height that cuts nothing': p(`<div style="position:fixed;bottom:0;left:0;right:0;height:0;overflow:hidden">${bar()}</div>`), 'only the way to the settings': p(bar('', '', `<p>${TEXT}</p><button>Cookie settings</button>`), SETTINGS), 'fixed in a moved box': p(`<div style="transform:translateX(10px);position:fixed;inset:0">${bar()}</div>`),
};

const some = process.argv.slice(2).join(' ');
const list = [...Object.entries(GONE).map(([n, x]) => [n, x, false]), ...Object.entries(THERE).map(([n, x]) => [n, x, true])].filter(([n]) => n.includes(some));
const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  const i = /^\/(\d+)$/.exec(req.url)?.[1];
  res.end(`<!doctype html><meta charset="utf-8"><title>x</title><body>${i ? list[i][1].html : req.url === '/inner' ? `<iframe style="width:100%;height:200px;border:0" srcdoc='<body>${bar('height:auto;top:0;')}</body>'></iframe>` : ''}</body>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const run = await open({ opts: { http: true, args: ['--no-proxy-server'] } });
let bad = 0;
try {
  const tab = await run.ctx.newPage();
  for (const [i, [name, x, want]] of list.entries()) {
    await tab.goto(`http://127.0.0.1:${server.address().port}/${i}`);
    const sig = { text: x.html.includes('Accept all') || x.html.includes('/inner') ? `${TEXT} ${x.label} Accept all` : `${TEXT}`, label: x.label };
    const got = await bannerSeen(tab, sig, 0) || !want && await bannerSeen(tab, sig, 0, true);
    if (got !== want) { bad++; console.log(`WRONG  ${name}: said ${got ? 'still there' : 'gone'}`); if (process.env.SHOT) await tab.screenshot({ path: `${process.env.SHOT}/${i}.png` }); }
  }
} finally { await run.close().catch(() => {}); server.closeAllConnections(); server.close(); }
console.log(`${list.length - bad} of ${list.length} right (${Object.keys(GONE).length} ways to be gone, ${Object.keys(THERE).length} ways to be still there)`);
process.exit(bad ? 1 : 0);

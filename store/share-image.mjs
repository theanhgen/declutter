// Draws site/images/share.png (1200x630), the picture links to the site show. The same in every language: the name and
// two struck-out words everyone meets in English. Run after changing the logo or the colours: node store/share-image.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const b64 = (p) => fs.readFileSync(path.join(root, p)).toString('base64');
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
  @font-face { font-family: M; font-weight: 100 800; font-stretch: 75% 112.5%; src: url(data:font/woff2;base64,${b64('site/fonts/martian-mono-latin.woff2')}) }
  body { margin: 0; height: 630px; box-sizing: border-box; padding: 0 110px; display: flex; flex-direction: column; justify-content: center; gap: 56px;
    background: #f7f7f7; color: #1a1a1a; font: 400 44px M; font-stretch: 100% }
  .name { display: flex; align-items: center; gap: 36px; font-size: 104px; letter-spacing: -5px }
  .gone { display: flex; gap: 48px; color: #737373 }
  s { text-decoration-thickness: 5px; text-decoration-color: #c96575 }
</style><div class="name"><img src="data:image/svg+xml;base64,${b64('site/images/d.svg')}" width="120" height="120">declutter</div>
<div class="gone"><s>shorts</s><s>cookie banners</s></div>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(root, 'site/images/share.png') });
await browser.close();
console.log('wrote site/images/share.png');

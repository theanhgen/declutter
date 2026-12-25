// Pictures of the demo dashboard at laptop and phone width: node scripts/screens.mjs http://127.0.0.1:8080 docs/screenshots
import { chromium } from 'playwright';
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium' });
for (const [name, width, height] of [['laptop', 1366, 850], ['phone', 390, 844]]) {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage();
  p.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text()); });
  await p.goto(`${base}/login`); await p.fill('[name=email]', 'demo@example.com'); await p.fill('[name=password]', 'demo-password'); await p.click('button.main');
  const snap = async (n) => { const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) console.log(`${name} ${n}: ${wide}px too wide`); await p.screenshot({ path: `${out}/${name}-${n}.png`, fullPage: true }); };
  await p.waitForSelector('.sites'); await snap('sites');
  await p.click('text=cheat-gtm-meta.test'); await p.waitForSelector('.verdict'); await snap('site');
  if (await p.locator('text=Create client report link').count()) await p.click('text=Create client report link');
  await p.click('.share a.button'); await p.waitForSelector('.verdict'); await snap('report');
  if (name === 'laptop') await p.pdf({ path: `${out}/report.pdf`, format: 'A4', printBackground: true });
  await p.goto(`${base}/settings`); await snap('settings');
}
await b.close();

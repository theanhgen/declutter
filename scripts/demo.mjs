// Demo data: a made-up agency whose "clients" are the local test shops. Everything is flagged demo in the database and
// labelled on every page. Today's checks are real runs against the local shops; the days before are filled in from them.
import fs from 'node:fs';
import { audit } from '../src/audit/audit.mjs';
import { openBrowser } from '../src/audit/browser.mjs';
import { Store } from '../src/store/db.mjs';
import { serve } from '../test/sites/server.mjs';
import { sites } from '../test/sites/sites.mjs';

const SHOPS = [['cheat-gtm-meta.test', 'cheat'], ['cheat-default-granted.test', 'broke'], ['honest-home-cs.test', 'fixed'], ['honest-cookiebot-cm.test', 'ok'], ['honest-wp-complianz.test', 'ok'], ['cheat-second-page.test', 'cheat'], ['odd-ad-request.test', 'ok'], ['wall-pay-de.test', 'ok']];
export async function demo(dir) {
  if (fs.existsSync(`${dir}/reject-proof.db`)) throw new Error(`${dir} already holds data. Point RP_DATA at an empty folder for the demo.`);
  const store = new Store(dir); const srv = await serve({ sites });
  const password = 'demo-password';
  const agency = store.addAgency({ name: 'Demo agency', colour: '#0b6e66', contact: 'demo@example.com', demo: true });
  store.addUser(agency, 'demo@example.com', password);
  const browser = await openBrowser({ testPort: srv.port });
  const run = async (host) => { console.log(`checking ${host}`); return audit(browser, `https://${host}/`); };
  try {
    for (const [host, story] of SHOPS) {
      const id = store.addSite(agency, { url: `https://${host}/`, client: 'Demo client', demo: true });
      const today = await run(host);
      const other = story === 'fixed' ? await run('cheat-only-closes.test') : story === 'broke' ? await run('honest-cc3.test') : null;
      for (let back = story === 'ok' ? 45 : 60; back >= 1; back--) {
        const at = new Date(Date.now() - back * 864e5); at.setUTCHours(4, id * 7, 11, 0);
        const past = other && back > (story === 'fixed' ? 21 : 9) ? other : today;
        const move = at.getTime() - Date.parse(past.finishedAt);
        const shifted = JSON.parse(JSON.stringify({ ...past, raw: undefined }), (_, v) => (typeof v === 'string' && /^20\d\d-\d\d-\d\dT[\d:.]+Z$/.test(v) ? new Date(Date.parse(v) + move).toISOString() : v));
        store.saveAudit(id, { ...shifted, url: today.url, finalUrl: today.finalUrl, site: today.site }, { demo: true, at: at.toISOString() });
      }
      store.saveAudit(id, today, { demo: true });
    }
    for (let back = 60; back >= 1; back--) store.sealDay(new Date(Date.now() - back * 864e5).toISOString().slice(0, 10));
  } finally { await browser.close(); await srv.close(); store.close(); }
  console.log(`\nDemo ready in ${dir}. Start it with: RP_DATA=${dir} node cli.mjs serve\nLog in with demo@example.com / ${password} (demo only)`);
}

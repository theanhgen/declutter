// Browser start-up shared by the auditor, the CLI and the service.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { WORDS } from '../engine/words.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const LOCALE = { cz: 'cs-CZ', sk: 'sk-SK', de: 'de-DE', at: 'de-AT', ch: 'de-CH', fr: 'fr-FR', be: 'nl-BE', nl: 'nl-NL', es: 'es-ES', it: 'it-IT', pt: 'pt-PT', pl: 'pl-PL', se: 'sv-SE', dk: 'da-DK', no: 'nb-NO', fi: 'fi-FI', hu: 'hu-HU', ro: 'ro-RO', hr: 'hr-HR', si: 'sl-SI', gr: 'el-GR', bg: 'bg-BG', uk: 'en-GB', ie: 'en-IE', us: 'en-US' };
export const localeFor = (host) => LOCALE[host.split('.').pop()] ?? 'en-GB';

export const liveProxy = () => process.env.RP_PROXY || process.env.HTTPS_PROXY || process.env.https_proxy || null;
export const isLocal = (host) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$|\.localhost$/.test(host);
/**
 * testPort: all host names are answered by a local server on this port, nothing leaves the machine.
 * local: the audited site itself runs on this machine (command line only, never offered by the web service).
 */
export async function openBrowser({ testPort = null, local = false, proxy = liveProxy(), headed = false } = {}) {
  const args = ['--disable-blink-features=AutomationControlled', '--no-first-run', '--disable-background-networking'];
  if (testPort) args.push(`--host-resolver-rules=MAP * 127.0.0.1:${testPort}`, '--no-proxy-server');
  else if (local) args.push('--no-proxy-server');
  // An audited page must not be able to reach the machine or the network this service runs in.
  else args.push('--host-resolver-rules=MAP localhost ~NOTFOUND, MAP *.localhost ~NOTFOUND, MAP *.local ~NOTFOUND, MAP *.internal ~NOTFOUND, MAP 127.* ~NOTFOUND, MAP 169.254.* ~NOTFOUND, MAP 10.* ~NOTFOUND, MAP 192.168.* ~NOTFOUND');
  // Pages under audit are strangers' code: Chromium's own sandbox stays on. It cannot start as root, so run the service
  // as a normal user (the Dockerfile does). RP_NO_SANDBOX=1 is only for a container used for nothing else.
  const wanted = !testPort && !local && process.env.RP_NO_SANDBOX !== '1';
  const root = process.getuid?.() === 0;
  // Some prepared machines wrap the headless shell so that its sandbox stays on even for root.
  const wrapped = fs.existsSync(path.join(process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/nonexistent', 'keep-sandbox-on'));
  if (wanted && root && !wrapped) throw new Error('Chromium cannot start its sandbox as root. Run this as a normal user, or set RP_NO_SANDBOX=1 inside a container used for nothing else.');
  const browser = await chromium.launch({ headless: !headed, args, chromiumSandbox: wanted && !root, ...(wanted && root ? {} : { channel: 'chromium' }), ...(proxy && !testPort && !local && { proxy: { server: proxy } }) });
  browser.rpTest = Boolean(testPort || local);
  return browser;
}

// Banners in closed shadow roots would be invisible to us; in an audited page every root is opened.
const openAll = "const at=Element.prototype.attachShadow;Element.prototype.attachShadow=function attachShadow(i){return at.call(this,i&&i.mode==='closed'?{...i,mode:'open'}:i)};";
const initScript = [openAll, read('vendor/declutter/open-shadow.js'), read('src/engine/finder.js').replace('__RP_WORDS__', () => JSON.stringify(WORDS)), read('vendor/reader.js'), read('vendor/engine.js')].map((s) => `try{(()=>{${s}\n})()}catch(e){}`).join('\n');
export const stateJs = `(${read('src/engine/state.js').replace(/^(\/\/.*\n)+/, '').trim().replace(/;$/, '')})()`;

/** A clean profile: own cookies, storage and cache, nothing carried over. */
export async function cleanProfile(browser, { locale = 'en-GB', timezone = 'Europe/Prague' } = {}) {
  const v = browser.version();
  const ctx = await browser.newContext({
    userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v.split('.')[0]}.0.0.0 Safari/537.36`,
    viewport: { width: 1366, height: 850 }, locale, timezoneId: timezone, ignoreHTTPSErrors: browser.rpTest === true,
  });
  await ctx.addInitScript({ content: initScript });
  return ctx;
}

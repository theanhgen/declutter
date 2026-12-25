// Works out how a tracker got onto the page, from who started the request, who started that script, and so on up to the
// page's own HTML. Says "likely": the chain is what the browser reported, not a look into the site's admin.
import { whoIs } from '../classify/lists.mjs';

const GTM = /googletagmanager\.com\/gtm\.js\?(?:.*&)?id=(GTM-[A-Z0-9]+)/;
const same = (a, b) => a.split('#')[0] === b.split('#')[0];
const file = (u) => { try { const x = new URL(u); return x.hostname + x.pathname; } catch { return u; } };

export function trace(url, v, page) {
  const scripts = new Map(); const lines = []; const seen = new Set(); const queue = [url]; let embedded = null;
  const docs = v.pages.map((p) => p.url).concat(v.documents.map((d) => d.url));
  const isDoc = (u) => docs.some((d) => same(d, u));
  const records = (u) => v.initiators.filter((i) => i.url === u && i.page === page).concat(v.initiators.filter((i) => i.url === u && i.page !== page)).slice(0, 1);
  while (queue.length && seen.size < 60) {
    const u = queue.shift();
    if (seen.has(u)) continue; seen.add(u);
    for (const r of records(u)) {
      const callers = [...r.stack, ...(r.by ? [{ url: r.by, line: r.line }] : [])];
      for (const c of callers) {
        if (!c.url || /^(pptr|debugger|chrome|playwright|__)/.test(c.url)) continue;
        if (isDoc(c.url)) { lines.push({ line: c.line, of: u, parser: r.type === 'parser' }); continue; }
        if (!scripts.has(c.url)) { scripts.set(c.url, { url: c.url, line: c.line, for: u }); queue.push(c.url); }
      }
    }
  }
  if (!seen.size || (!scripts.size && !lines.length)) embedded = v.requests.find((r) => r.url === url && r.frame)?.frame ?? null;
  return { scripts: [...scripts.values()], lines, embedded };
}

/** Line of the consent tool in the page's HTML, to tell "before" from "after" it. */
export function consentToolLine(html) {
  const rows = html.split('\n');
  for (const [i, row] of rows.entries()) {
    const src = /<script[^>]+src=["']([^"']+)/i.exec(row)?.[1];
    if (src) { try { if (whoIs(new URL(src, 'https://x.invalid/').hostname).category === 'consent') return i + 1; } catch { /* odd address */ } }
    if (/cookie-?(consent|banner|law|notice|script)|cookieconsent|cmplz|cookiebot|onetrust|didomi|usercentrics|klaro|tarteaucitron|iubenda|borlabs|consent-?manager|id=["'][^"']*(cookie|consent)/i.test(row) && !/window\.dataLayer/.test(row)) return i + 1;
  }
  return null;
}

const shopify = (u) => /cdn\.shopify\.com\/extensions\/|\/apps\/|shopifycloud\/web-pixels|\/web-pixels/.exec(u);
export function causeOf(lead, v, list = []) {
  // A cookie does not tell who set it; follow a request or script of the same company instead.
  const req = lead.kind === 'request' ? lead : list.find((x) => x.kind === 'request' && x.page === lead.page) ?? list.find((x) => x.kind === 'request');
  const doc = v.documents.findLast((d) => d.page <= lead.page) ?? v.documents[0];
  const html = doc?.html ?? '';
  const g = v.state.after?.google ?? v.state.end?.google; const cmds = v.state.after?.consentCommands ?? [];
  const signal = lead.signal === 'granted' ? {
    code: 'consent-mode-granted',
    text: cmds.some((c) => c.command === 'default' && Object.values(c).includes('granted')) && !cmds.some((c) => c.command === 'update')
      ? 'Google consent mode starts as "granted" and the refusal never changes it.'
      : 'The tag was told consent is "granted" although the visitor refused.', google: g ?? undefined,
  } : lead.signal === 'missing' && /Google|Microsoft/.test(lead.vendor) ? { code: 'consent-mode-missing', text: 'The request carries no consent signal, so consent mode is not set up or starts after this tag.' } : null;
  const out = (code, text, more = {}) => ({ code, text, ...more, ...(signal && { signal }) });
  if (!req) return out('own-server', `The ${lead.product} cookie appeared without a matching request from the page. It was most likely set by the site's own server or by a script bundled into the site.`);

  const t = trace(req.url, v, req.page);
  const chain = t.scripts.map((s) => file(s.url)).slice(0, 8);
  const more = { chain };
  if (lead.serverSide) more.serverSide = new URL(req.url).hostname;
  const gtm = t.scripts.map((s) => GTM.exec(s.url)?.[1]).find(Boolean) ?? GTM.exec(req.url)?.[1];
  if (gtm) return out('gtm', `Google Tag Manager container ${gtm} fires this tag without waiting for consent.`, { ...more, container: gtm });
  if (t.embedded) return out('embedded', `It comes from embedded content (${file(t.embedded)}), which the consent tool does not hold back.`, { ...more, frame: t.embedded });
  for (const s of t.scripts) {
    const wp = /\/wp-content\/(plugins|themes)\/([^/]+)\//.exec(s.url);
    if (wp) return out('plugin', `The WordPress ${wp[1] === 'plugins' ? 'plugin' : 'theme'} "${wp[2]}" adds this tag itself, outside the consent tool.`, { ...more, plugin: wp[2], file: file(s.url) });
    if (shopify(s.url)) return out('shopify-app', `A Shopify app or pixel adds this tag (${file(s.url)}).`, { ...more, file: file(s.url) });
  }
  const bannerAt = consentToolLine(html);
  // Of the page's own lines in the chain, the one that loaded the tracker's own script says most.
  const rows = html.split('\n');
  const parsed = t.lines.filter((l) => l.line > 0 && l.line <= rows.length);
  const line = (parsed.find((l) => l.parser) ?? parsed.at(-1))?.line;
  const own = t.scripts.find((s) => { try { return new URL(s.url).hostname === new URL(doc.url).hostname; } catch { return false; } });
  if (own && !(parsed.length && parsed.every((l) => l.of !== own.url))) return out('site-script', `The site's own script ${file(own.url)} (line ${own.line}) starts this tag without checking the visitor's choice.`, { ...more, file: file(own.url), line: own.line });
  if (line) {
    const where = bannerAt ? (line < bannerAt ? 'before' : 'after') : null;
    return out('hard-coded', `The tag is written into the page's HTML at line ${line}${where === 'before' ? `, before the consent tool starts (line ${bannerAt})` : ''}, so it runs whatever the visitor chooses.`, { ...more, line, bannerLine: bannerAt, where, code: 'hard-coded', html: rows[line - 1].trim().slice(0, 240) });
  }
  if (lead.serverSide) return out('server-side', `The site's own server address ${more.serverSide} takes in the measurement and passes it on.`, more);
  return out('unknown', 'We could not trace which part of the site adds this tag.', more);
}

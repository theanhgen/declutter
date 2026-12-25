// Asks the consent tool on the page what it recorded. Runs in the main frame. Returns { tool, refused, detail, google }.
// refused: true = everything optional is off, false = something optional is on, null = cannot tell.
async () => {
  const cookies = Object.fromEntries(document.cookie.split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); let v = c.slice(i + 1); try { v = decodeURIComponent(v); } catch { /* raw */ } return [c.slice(0, i), v]; }));
  const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
  const found = [];
  const say = (tool, on, detail) => found.push({ tool, refused: on === null ? null : on.length === 0, on: on ?? [], detail });
  const keys = (o, not = /necess|essential|required|functional_storage|security/i) => Object.keys(o ?? {}).filter((k) => (o[k] === true || o[k] === 'granted' || o[k] === 'allow' || o[k] === 'yes' || o[k]?.enabled === true) && !not.test(k));
  const safe = async (f) => { try { await f(); } catch { /* tool not ready */ } };

  await safe(() => { const c = window.Cookiebot; if (c?.consent) say('Cookiebot', c.hasResponse || c.declined || c.consented ? ['preferences', 'statistics', 'marketing'].filter((k) => c.consent[k]) : null, `hasResponse=${c.hasResponse}`); });
  await safe(() => { const v = cookies.OptanonConsent; if (window.OneTrust || v) { const g = /groups=([^&]*)/.exec(v ?? '')?.[1] ?? ''; const on = g.split(',').filter((x) => /:1$/.test(x)).map((x) => x.split(':')[0]).filter((x) => !/^(C0001|1|BG\d*)$/.test(x)); say('OneTrust', cookies.OptanonAlertBoxClosed && g ? on : null, `groups=${g}`); } });
  await safe(() => { const d = window.Didomi; if (d?.getUserConsentStatusForAll) { const s = d.getUserConsentStatusForAll(); const answered = !(d.shouldConsentBeCollected?.() ?? d.shouldUserStatusBeCollected?.() ?? false); say('Didomi', answered ? s.purposes.enabled : null, `enabled=${s.purposes.enabled.length} disabled=${s.purposes.disabled.length}`); } });
  await safe(() => { const u = window.UC_UI; if (u?.isInitialized?.() && u.getServicesBaseInfo) { const on = u.getServicesBaseInfo().filter((s) => s.consent?.status && !s.isEssential && s.categorySlug !== 'essential').map((s) => s.name); say('Usercentrics', u.isConsentRequired?.() ? null : on, `services on: ${on.length}`); } });
  await safe(() => { const v = cookies['cookieyes-consent']; if (v) { const o = Object.fromEntries(v.split(',').map((x) => x.split(':'))); say('CookieYes', o.action || o.consent ? keys(o, /necess|essential|consent|action|consentid|lastRenewed|rev/i) : null, v.slice(0, 160)); } });
  await safe(() => { const m = Object.keys(cookies).filter((k) => /^cmplz_(statistics|marketing|preferences|functional)/.test(k)); if (m.length) say('Complianz', cookies.cmplz_banner_status === 'dismissed' || m.length ? m.filter((k) => cookies[k] === 'allow' && !/functional/.test(k)) : null, m.map((k) => `${k}=${cookies[k]}`).join(' ')); });
  await safe(() => { const v = json(cookies.cc_cookie) ?? json(localStorage.getItem('cc_cookie')); if (v && Array.isArray(v.categories)) say('CookieConsent (orestbida)', v.categories.filter((k) => !/necess|essential/i.test(k)), `categories=${v.categories}`); });
  await safe(() => { const v = json(cookies.klaro) ?? json(localStorage.getItem('klaro')); if (v && typeof v === 'object') say('Klaro', keys(v), JSON.stringify(v).slice(0, 160)); });
  await safe(() => { const v = cookies.cookieconsent_status; if (v) say('Cookie Consent (Osano)', v === 'deny' ? [] : v === 'allow' ? ['all'] : null, `status=${v}`); });
  await safe(() => { const v = cookies.tarteaucitron; if (v) say('tarteaucitron', [...v.matchAll(/!([^=!]+)=(true|false|wait)/g)].filter((m) => m[2] === 'true').map((m) => m[1]), v.slice(0, 160)); });
  await safe(() => { const v = json(cookies.CookieScriptConsent); if (v?.action) say('CookieScript', v.action === 'reject' ? [] : String(v.categories ?? '').replace(/[[\]"]/g, '').split(',').filter((k) => k && !/strict|necess/i.test(k)), `action=${v.action}`); });
  await safe(() => { const k = Object.keys(cookies).find((x) => /^_iub_cs-(?!.*(-uspr|-granular))/.test(x)); const v = json(cookies[k]); if (v) say('iubenda', v.purposes ? Object.keys(v.purposes).filter((p) => v.purposes[p] && p !== '1') : v.consent === false ? [] : v.consent === true ? ['all'] : null, JSON.stringify(v).slice(0, 160)); });
  await safe(() => { const v = json(cookies['borlabs-cookie']); if (v?.consents) say('Borlabs Cookie', Object.keys(v.consents).filter((k) => k !== 'essential' && v.consents[k]?.length), Object.keys(v.consents).join(',')); });
  await safe(() => { const v = json(cookies.axeptio_cookies); if (v) say('Axeptio', keys(v, /^\$\$/), JSON.stringify(v).slice(0, 160)); });
  await safe(() => { const v = window.Shopify?.customerPrivacy?.currentVisitorConsent?.(); if (v && (v.marketing || v.analytics)) say('Shopify customer privacy', ['marketing', 'analytics', 'preferences', 'sale_of_data'].filter((k) => v[k] === 'yes'), JSON.stringify(v)); });
  await safe(async () => {
    if (typeof window.__tcfapi !== 'function') return;
    const d = await new Promise((res) => { setTimeout(() => res(null), 1500); window.__tcfapi('getTCData', 2, (x, ok) => res(ok ? x : null)); });
    if (!d) return;
    const on = Object.entries(d.purpose?.consents ?? {}).filter(([, v]) => v).map(([k]) => `purpose ${k}`);
    say('IAB TCF', d.eventStatus === 'cmpuishown' ? null : on, `event=${d.eventStatus} cmpId=${d.cmpId} consented=${on.length}`);
  });
  // Google consent mode as Google's own tag keeps it on the page.
  let google = null;
  await safe(() => { const e = window.google_tag_data?.ics?.entries; if (!e) return; google = {}; for (const k of ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization']) if (e[k]) google[k] = { default: e[k].default === undefined ? null : !!e[k].default, update: e[k].update === undefined ? null : !!e[k].update }; });
  const dl = [];
  await safe(() => { for (const x of window.dataLayer ?? []) if (x?.[0] === 'consent') dl.push({ command: x[1], ...Object.fromEntries(Object.entries(x[2] ?? {}).filter(([k]) => /storage|user_data|personalization/.test(k))) }); });
  const best = found.find((f) => f.refused !== null) ?? found[0] ?? null;
  return { tool: best?.tool ?? null, refused: best?.refused ?? null, on: best?.on ?? [], detail: best?.detail ?? '', all: found, google, consentCommands: dl.slice(0, 12) };
}

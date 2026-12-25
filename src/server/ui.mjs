// Pages of the dashboard and the client report. Server-rendered; every value goes through html`` which escapes it.
import { LIMITS } from '../audit/audit.mjs';

class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(esc).join('') : v === null || v === undefined || v === false ? '' : String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));
export const html = (s, ...v) => new Safe(s.reduce((a, x, i) => a + x + (i < v.length ? esc(v[i]) : ''), ''));

export const VERDICT = {
  honours: { word: 'Reject works', mark: '✓', cls: 'ok' },
  ignores: { word: 'Still tracks after Reject', mark: '✕', cls: 'bad' },
  unclear: { word: 'Could not tell', mark: '?', cls: 'maybe' },
  'no-banner': { word: 'No banner', mark: '–', cls: 'none' },
  wall: { word: 'Agree or pay', mark: '–', cls: 'none' },
};
const fmt = (iso, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(iso));
export const date = (iso) => fmt(iso, { day: 'numeric', month: 'short', year: 'numeric' });
const time = (iso) => `${fmt(iso, { hour: '2-digit', minute: '2-digit' })} UTC`;
const stamp = (iso) => `${date(iso)}, ${time(iso)}`;
const exact = (iso) => `${iso.slice(11, 23)} UTC`;
const badge = (v) => { const x = VERDICT[v]; return x ? html`<span class="badge ${x.cls}"><i aria-hidden="true">${x.mark}</i>${x.word}</span>` : html`<span class="badge none"><i aria-hidden="true">·</i>Not checked yet</span>`; };

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (hex) => { const [r, g, b] = rgb(hex).map((c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** The agency's colour as given for areas, and a darker one where it has to carry text on white. */
export function brandCss(hex) {
  const c = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#1f4b6e';
  let t = c; for (let i = 0; i < 20 && 1.05 / (lum(t) + 0.05) < 4.8; i++) t = `#${rgb(t).map((x) => Math.round(x * 0.88).toString(16).padStart(2, '0')).join('')}`;
  return `:root{--brand:${c};--brand-text:${t};--on-brand:${1.05 / (lum(c) + 0.05) >= 4.5 ? '#fff' : '#10181f'}}`;
}

export function layout({ title, agency, body, nav = true, report = false, refresh = null, here = '' }) {
  return html`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">
<link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/brand.css?c=${(agency?.colour ?? '#1f4b6e').slice(1)}">
<link rel="icon" href="data:,"><script src="/app.js" defer></script></head>
<body class="${report ? 'report' : ''}"${refresh ? html` data-watch="${refresh}"` : ''}>
<header class="top"><div class="wrap">
${agency ? html`<a class="who" href="${report ? '#' : '/'}">${agency.logo_type ? html`<img src="${report ? `${report}/logo` : '/logo'}" alt="">` : ''}<b>${agency.name}</b></a>` : html`<b class="who">Reject check</b>`}
${nav && agency ? html`<nav><a href="/"${here === 'sites' ? html` aria-current="page"` : ''}>Sites</a><a href="/settings"${here === 'settings' ? html` aria-current="page"` : ''}>Settings</a><form method="post" action="/logout"><button class="plain">Log out</button></form></nav>` : ''}
</div></header>
<main class="wrap">${body}</main></body></html>`;
}

export const loginPage = (error) => layout({ title: 'Log in', nav: false, body: html`<form class="card narrow" method="post" action="/login"><h1>Log in</h1>
${error ? html`<p class="alert" role="alert">${error}</p>` : ''}
<label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="main">Log in</button></form>` });
export const messagePage = (agency, title, text) => layout({ title, agency, nav: Boolean(agency), body: html`<h1>${title}</h1><p>${text}</p><p><a href="/">Back to all sites</a></p>` });

const strip = (days, label) => html`<span class="strip" role="img" aria-label="${label}">${days.map((d) => html`<i class="d ${d.verdict ? VERDICT[d.verdict].cls : 'gap'}" title="${date(d.day)}: ${d.verdict ? VERDICT[d.verdict].word : 'not checked'}"></i>`)}</span>`;
const stripLabel = (days) => { const n = (v) => days.filter((d) => d.verdict === v).length; return `Last ${days.length} days: Reject worked on ${n('honours')}, still tracked on ${n('ignores')}, could not tell on ${n('unclear')}, not checked on ${n(null)}`; };
const legend = html`<p class="legend"><span><i class="d ok"></i>Reject works</span><span><i class="d bad"></i>Still tracks</span><span><i class="d maybe"></i>Could not tell</span><span><i class="d none"></i>No banner, or agree or pay</span><span><i class="d gap"></i>Not checked</span></p>`;
const demoNote = (what) => html`<p class="demo"><b>Demo data.</b> ${what}</p>`;

export function overviewPage(agency, sites, { error, value = '' } = {}) {
  const bad = sites.filter((s) => s.last?.verdict === 'ignores').length; const ok = sites.filter((s) => s.last?.verdict === 'honours').length;
  const order = { ignores: 0, unclear: 1, undefined: 2, 'no-banner': 3, wall: 4, honours: 5 };
  const list = [...sites].sort((a, b) => (order[a.last?.verdict] ?? 2) - (order[b.last?.verdict] ?? 2) || a.host.localeCompare(b.host));
  return layout({ title: `Sites - ${agency.name}`, agency, here: 'sites', refresh: sites.some((s) => s.job) ? '/api/pulse' : null, body: html`
${agency.demo ? demoNote('These sites are made-up shops on this computer. None of them is a customer.') : ''}
<div class="headline"><h1>${!sites.length ? 'Add your first client site' : bad ? `${bad} of ${sites.length} ${sites.length === 1 ? 'site' : 'sites'} still ${bad === 1 ? 'tracks' : 'track'} visitors after Reject` : ok ? 'No site was seen sending data after Reject' : `${sites.length} ${sites.length === 1 ? 'site' : 'sites'}, nothing confirmed yet`}</h1></div>
${sites.length ? html`<table class="sites"><thead><tr><th>Site</th><th>Result</th><th>Last 30 days</th><th>Last check</th></tr></thead><tbody>
${list.map((s) => html`<tr><td data-l="Site"><a class="site" href="/sites/${s.id}">${s.host}</a>${s.client ? html`<small>${s.client}</small>` : ''}</td>
<td data-l="Result">${badge(s.last?.verdict)}${s.last?.verdict === 'ignores' ? html`<small>${s.last.findings} ${s.last.findings === 1 ? 'tracker' : 'trackers'}</small>` : ''}</td>
<td data-l="Last 30 days">${strip(s.days, stripLabel(s.days))}</td>
<td data-l="Last check">${s.job ? html`<span class="busy">${s.job.status === 'running' ? s.job.step || 'checking' : 'waiting'}</span>` : s.last ? date(s.last.at) : '–'}${s.next_at ? html`<small>next ${date(new Date(s.next_at).toISOString())}, ${time(new Date(s.next_at).toISOString())}</small>` : ''}</td></tr>`)}
</tbody></table>${legend}` : ''}
<form class="card" method="post" action="/sites" id="add"><h2>Add sites</h2>
${error ? html`<p class="alert" role="alert">${error}</p>` : ''}
<label>Addresses, one per line<textarea name="urls" rows="3" required placeholder="www.example.com">${value}</textarea></label>
<div class="row"><label>Client name (optional)<input name="client" maxlength="80"></label>
<label>Check<select name="every"><option value="day">every day</option><option value="week">every week</option><option value="never">only when I ask</option></select></label>
<label>At about<select name="hour">${Array.from({ length: 24 }, (_, h) => html`<option value="${h}"${h === 4 ? html` selected` : ''}>${String(h).padStart(2, '0')}:00 UTC</option>`)}</select></label></div>
<label class="tick"><input type="checkbox" name="allowed" value="1" required> I look after these sites or have the owner's permission to check them.</label>
<button class="main">Add and check now</button></form>` });
}

// ---- parts shared by the agency's page and the client report ----
const CELL = { sent: ['sent data', 'bad'], unclear: ['unclear', 'maybe'], limited: ['limited message', 'soft'], loaded: ['loaded only', 'soft'], none: ['nothing', 'zero'] };
const cellOf = (t) => (!t ? 'none' : t.sent ? 'sent' : t.unclear ? 'unclear' : t.limited ? 'limited' : 'loaded');
function visitsTable(a) {
  const last = (mode) => a.visits.findLast((v) => v.mode === mode && v.pages.length > 1) ?? a.visits.findLast((v) => v.mode === mode);
  const cols = [['nothing', 'Did not answer'], ['refuse', 'Pressed Reject'], ['accept', 'Pressed Accept']].map(([m, l]) => ({ m, l, v: last(m) }));
  const vendors = [...new Set(cols.flatMap((c) => c.v?.trackers.map((t) => t.vendor) ?? []))];
  if (!vendors.length) return html`<p>No tracking service was contacted in any of the three visits.</p>`;
  const inFinding = new Set(a.findings.map((f) => f.vendor));
  const rank = (n) => (inFinding.has(n) ? 0 : cols.some((c) => cellOf(c.v?.trackers.find((t) => t.vendor === n)) === 'sent') ? 1 : 2);
  vendors.sort((x, y) => rank(x) - rank(y) || x.localeCompare(y));
  return html`<div class="scroll"><table class="visits"><thead><tr><th>Service</th>${cols.map((c) => html`<th>${c.l}</th>`)}</tr></thead><tbody>
${vendors.map((n) => html`<tr><th scope="row">${n}</th>${cols.map((c) => {
    const t = c.v?.trackers.find((x) => x.vendor === n); let k = cellOf(t);
    // Same measure as the verdict: in the refusing visit only what came after the refusal and was confirmed counts as sent.
    let note = '';
    if (c.m === 'refuse' && k === 'sent' && !inFinding.has(n)) { k = c.v.answeredAt ? 'loaded' : 'sent'; if (c.v.answeredAt) note = 'before the answer only'; }
    return html`<td class="${CELL[k][1]}">${note ? html`sent <small>${note}</small>` : CELL[k][0]}</td>`;
  })}</tr>`)}</tbody></table></div>
<p class="note">"Limited message" is a request that says the visitor refused, or counting without an identifier. "Loaded only" means a script was fetched and nothing was seen being sent.</p>`;
}
const evidenceTable = (f) => html`<details><summary>Evidence: ${f.evidence.length}${f.timesSeen > f.evidence.length ? ` of ${f.timesSeen}` : ''} ${f.timesSeen === 1 ? 'entry' : 'entries'}</summary><ul class="evidence">${f.evidence.map((e) => html`<li><time>${exact(e.at)}</time> ${e.kind === 'request' ? html`<code>${e.url}</code>` : html`${e.kind === 'cookie' ? 'Cookie' : 'Stored value'} <code>${e.name}=${e.value}</code> on ${e.domain}${e.days ? `, kept ${e.days} days` : ''}`}<small>${e.reason}</small></li>`)}</ul></details>`;
const finding = (f, fixes) => html`<article class="finding"><h3>${f.product}</h3>
<p>${f.evidence[0].kind === 'request' ? 'We saw this request' : 'We saw this cookie'} ${f.phase === 'after-refusal' ? 'after pressing Reject' : f.phase === 'left-in-place' ? 'before the choice, and it was still there after Reject' : 'before any answer was given'}, first at <time>${stamp(f.firstSeenAt)}</time>${f.repeated ? html` and again in a second clean browser at <time>${time(f.repeatedAt)}</time>` : ''}.</p>
<p class="muted">${f.summary}.</p>
${fixes ? html`<div class="fix"><h4>Likely cause</h4><p>${f.cause.text}${f.cause.signal ? ` ${f.cause.signal.text}` : ''}</p><h4>${f.fix.title}</h4><ol>${f.fix.steps.map((s) => html`<li>${s}</li>`)}</ol>${f.fix.snippet ? html`<pre><code>${f.fix.snippet}</code></pre>` : ''}
<details><summary>Check it by hand</summary><ol>${f.fix.check.map((s) => html`<li>${s}</li>`)}</ol></details></div>` : ''}${evidenceTable(f)}</article>`;

function result(a, { fixes = true, shots }) {
  const v = VERDICT[a.verdict]; const r = a.refusal;
  return html`<section class="verdict ${v.cls}"><i aria-hidden="true">${v.mark}</i><div><h2>${a.code === 'left-in-place' ? 'Tracking identifiers left in place' : v.word}</h2><p>${a.reason}</p>
<p class="muted">Checked ${stamp(a.finishedAt)} with ${a.settings.browser} set to ${a.settings.locale}.</p></div></section>
${r?.ok ? html`<p class="proof">Pressed ${r.pressed.map((t, i) => html`${i ? ', then ' : ''}<q>${t}</q>`)} at <time>${exact(r.at)}</time>. The banner closed${r.recorded === true ? ` and ${r.tool} noted a refusal` : ''}.${a.bannerReturned ? ' On the next page the banner asked again, so the site did not remember the answer.' : ''}</p>` : ''}
${a.findings.length ? html`<section><h2>${a.code === 'left-in-place' ? 'Left in place after Reject' : 'Seen after Reject'}</h2>${a.findings.map((f) => finding(f, fixes))}</section>` : ''}
${a.beforeChoice.length ? html`<section><h2>${a.verdict === 'no-banner' ? 'Trackers without asking' : 'Sent before any answer'}</h2><p>${a.verdict === 'no-banner' ? 'The site showed no banner. These services were contacted all the same.' : 'Separate from the Reject button: these ran while the banner was still open.'}</p>
${a.beforeChoice.filter((f) => !a.findings.some((g) => g.vendor === f.vendor)).map((f) => finding(f, fixes))}
${a.beforeChoice.some((f) => a.findings.some((g) => g.vendor === f.vendor)) ? html`<p>Also before the answer: ${a.beforeChoice.filter((f) => a.findings.some((g) => g.vendor === f.vendor)).map((f) => f.product).join(', ')} (see above; the same fix covers both).</p>` : ''}</section>` : ''}
<section><h2>Three visits side by side</h2>${visitsTable(a)}</section>
${a.otherSeen.length ? html`<details class="other"><summary>Also seen after Reject, not counted against the site (${a.otherSeen.length})</summary><ul>${a.otherSeen.map((o) => html`<li><b>${o.product}</b>: ${o.reason}</li>`)}</ul></details>` : ''}
${a.shots?.length ? html`<section><h2>Screenshots</h2><div class="shots">${a.shots.filter((s) => ['0-nothing-first.jpg', '1-refuse-first.jpg', '1-refuse-after.jpg', '1-refuse-end.jpg'].includes(s.file)).slice(-3).map((s) => html`<figure><a href="${shots}/${s.file}"><img src="${shots}/${s.file}" alt=""></a><figcaption>${{ first: 'Before the answer', after: 'After Reject', end: 'Last page, after Reject' }[s.name]}</figcaption></figure>`)}</div></section>` : ''}`;
}

const history = (days, n) => html`${strip(days, stripLabel(days))}${legend}<p class="note">${n} ${n === 1 ? 'check' : 'checks'} on record.</p>`;
const changesList = (changes) => (changes.length ? html`<ul class="changes">${changes.map((c) => html`<li class="${c.kind}"><time>${date(c.at)}</time><span>${c.text}</span></li>`)}</ul>` : html`<p>Nothing has changed since the first check.</p>`);
const proofBox = (proof) => html`<p>${proof.ok ? html`Checked just now: all ${proof.count} records follow from one another and match their evidence${proof.seals ? `, and ${proof.seals} daily ${proof.seals === 1 ? 'seal is' : 'seals are'} valid` : ''}.` : html`<strong>This history does not add up: ${proof.problems[0].seq ? `record ${proof.problems[0].seq} ` : ''}${proof.problems[0].what}.</strong>`}</p>
<p>Newest fingerprint: <code class="hash">${proof.head}</code></p><p class="note">Every record contains the fingerprint of the one before it. Keep this number, or a printed report: if an older record is ever changed, a later report can no longer lead to it.</p>`;

export function sitePage(agency, s, { audit, audits, changes, days, proof, job, lastJob, share, origin, newest = true }) {
  return layout({ title: `${s.host} - ${agency.name}`, agency, here: 'sites', refresh: job ? '/api/pulse' : null, body: html`
${s.demo ? demoNote('A made-up shop. The history before today was filled in to show how a longer record looks.') : ''}
<p class="crumb"><a href="/">All sites</a></p>
<div class="headline"><div><h1>${s.host}</h1><p class="muted">${s.client ? `${s.client} · ` : ''}${{ day: `checked every day at about ${String(s.hour).padStart(2, '0')}:00 UTC`, week: 'checked every week', never: 'checked when you ask' }[s.every]}</p></div>
<div class="actions">${job ? html`<span class="busy" role="status">${job.status === 'running' ? `Checking: ${job.step || 'starting'}` : job.step || 'Waiting for a free browser'}</span>` : html`<form method="post" action="/sites/${s.id}/check"><button class="main">Check now</button></form>`}
${share ? '' : html`<form method="post" action="/sites/${s.id}/share"><button>Create client report link</button></form>`}</div></div>
${lastJob?.status === 'failed' ? html`<p class="alert" role="alert">The last check did not finish: ${lastJob.error}</p>` : ''}
${share ? html`<div class="share"><label>Client report, open to anyone with this link<input readonly value="${origin}/r/${share}" data-copy></label><div class="actions"><a class="button" href="/r/${share}">Open</a><form method="post" action="/sites/${s.id}/unshare"><button>Turn link off</button></form></div></div>` : ''}
${!newest ? html`<p class="alert soft">You are looking at an older check. <a href="/sites/${s.id}">Show the newest</a></p>` : ''}
${audit ? result(audit, { shots: `/shots/${s.id}/${audit.id}` }) : html`<p>${job ? 'The first check is on its way. It takes about a minute.' : 'This site has not been checked yet.'}</p>`}
${audits.length ? html`<section><h2>Last 90 days</h2>${history(days, proof.count)}</section>
<section><h2>What changed</h2>${changesList(changes)}</section>
<section><h2>Record</h2>${proofBox(proof)}<p><a class="button" href="/sites/${s.id}/proof.json">Download the record with its proof</a></p>
<details><summary>All checks</summary><table class="plainlist"><tbody>${audits.map((a) => html`<tr><td><a href="/sites/${s.id}?check=${a.id}">${stamp(a.at)}</a></td><td>${VERDICT[a.verdict].word}</td><td>${a.findings || ''}</td></tr>`)}</tbody></table></details></section>` : ''}
<details class="card"><summary>Change or remove this site</summary><form method="post" action="/sites/${s.id}/edit"><label>Client name<input name="client" value="${s.client}" maxlength="80"></label>
<div class="row"><label>Check<select name="every">${[['day', 'every day'], ['week', 'every week'], ['never', 'only when I ask']].map(([k, l]) => html`<option value="${k}"${s.every === k ? html` selected` : ''}>${l}</option>`)}</select></label>
<label>At about<select name="hour">${Array.from({ length: 24 }, (_, h) => html`<option value="${h}"${h === s.hour ? html` selected` : ''}>${String(h).padStart(2, '0')}:00 UTC</option>`)}</select></label></div><button>Save</button></form>
<form method="post" action="/sites/${s.id}/remove"><label class="tick"><input type="checkbox" name="sure" value="1" required> Remove the site together with its whole history. This cannot be undone.</label><button class="danger">Remove site</button></form></details>` });
}

export function reportPage(agency, s, { audit, changes, days, proof, token }) {
  return layout({ title: `Cookie choice report: ${s.host}`, agency, nav: false, report: `/r/${token}`, body: html`
${s.demo ? demoNote('A made-up shop, shown as an example of a report.') : ''}
<div class="headline"><div><h1>Does Reject work on ${s.host}?</h1><p class="muted">Report by ${agency.name}${s.client ? ` for ${s.client}` : ''}, ${date(new Date().toISOString())}</p></div><div class="actions noprint"><button data-print>Print or save as PDF</button></div></div>
${audit ? result(audit, { shots: `/r/${token}/shots/${audit.id}` }) : html`<p>The first check has not finished yet.</p>`}
${audit ? html`<section><h2>Last 90 days</h2>${history(days, proof.count)}</section><section><h2>What changed</h2>${changesList(changes)}</section>
<section><h2>Proof of this record</h2>${proofBox(proof)}<p class="noprint"><a href="/r/${token}/proof.json">Download the record</a></p></section>` : ''}
<section class="small"><h2>How to read this</h2><p>Three clean browsers opened the site: one did not answer the cookie banner, one pressed Reject, one pressed Accept. Each then opened further pages and reloaded. A finding is listed only if a second clean browser saw it too.</p><ul>${LIMITS.map((l) => html`<li>${l}</li>`)}</ul>
${agency.contact ? html`<p>Questions: ${agency.contact}</p>` : ''}</section>` });
}

export const settingsPage = (agency, { error, saved, keys, newKey }) => layout({ title: `Settings - ${agency.name}`, agency, here: 'settings', body: html`<h1>Settings</h1>
${error ? html`<p class="alert" role="alert">${error}</p>` : ''}${saved ? html`<p class="done" role="status">Saved.</p>` : ''}
<form class="card" method="post" action="/settings"><h2>Your name on reports</h2><label>Agency name<input name="name" required maxlength="80" value="${agency.name}"></label>
<label>Contact line for clients<input name="contact" maxlength="160" value="${agency.contact}"></label>
<label>Colour<span class="colour"><input type="color" name="colour" value="${agency.colour}"></span></label>
<label>Logo (PNG or JPEG, up to 300 KB)<input type="file" accept="image/png,image/jpeg" data-logo><input type="hidden" name="logo" value=""></label>${agency.logo_type ? html`<label class="tick"><input type="checkbox" name="nologo" value="1"> Remove the logo</label>` : ''}
<button class="main">Save</button></form>
<form class="card" method="post" action="/settings/key"><h2>Keys for the HTTP interface</h2>${newKey ? html`<p class="done">New key, shown once: <code class="hash">${newKey}</code></p>` : ''}
${keys.length ? html`<ul>${keys.map((k) => html`<li>${k.label}, created ${date(k.created_at)}</li>`)}</ul>` : ''}<label>What is it for?<input name="label" required maxlength="60"></label><button>Create key</button></form>` });

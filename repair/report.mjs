// The page a person reads before approving: what was wrong, the pictures, the stored choice, what was not checked.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const NAMES = { proven: 'Proven: the refusal is stored and the banner stays gone', nothing: 'Nothing to refuse', person: 'Needs a person', sends: 'Refused; the site still sends data', unseen: 'Could not see the site' };
export const CSS = `body{font:16px/1.5 system-ui,sans-serif;max-width:920px;margin:0 auto;padding:16px;color:#1d1d1f;background:#fff}h1{font-size:24px;margin:8px 0}h2{font-size:18px;margin:28px 0 8px}
.tag{display:inline-block;padding:2px 10px;border-radius:12px;font-weight:600;background:#eee}.proven{background:#d9f2df;color:#0b5a23}.person,.sends,.unseen{background:#fde8c8;color:#7a4300}.nothing{background:#e5e7ee;color:#30384d}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border:1px solid #ddd;padding:4px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}img{width:100%;border:1px solid #ccc}
.pics{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}figure{margin:0}figcaption{font-size:14px;color:#555}li.no{color:#a01313;font-weight:600}pre{background:#f5f5f7;padding:12px;overflow:auto;font-size:13px}button{font:inherit;font-weight:600;padding:12px 22px;border-radius:10px;border:0;margin:6px 8px 6px 0;cursor:pointer}.yes{background:#0b6b2b;color:#fff}.no-b{background:#e8e8ed;color:#1d1d1f}
@media(prefers-color-scheme:dark){body{background:#161617;color:#f2f2f4}pre{background:#242426}td,th{border-color:#444}figcaption{color:#bbb}}`;
const PICS = [['before.png', 'Before: a new visitor'], ['settings.png', 'The banner’s settings'], ['after.png', 'After the refusal'], ['after-reload.png', 'Reloaded, extension off'], ['second-page.png', 'Second page, extension off'], ['phone.png', 'Phone-sized']];

export function reportBody(r, base = '') {
  const shown = { proven: PICS.slice(0, 5), nothing: [PICS[0], PICS[5]], sends: PICS.slice(0, 5), unseen: [PICS[0], PICS[5]], person: r.checks?.length ? PICS.slice(0, 5) : [PICS[0], PICS[5]] }[r.outcome];
  return `<h1>${esc(r.host)}</h1><p><span class="tag ${esc(r.outcome)}">${esc(NAMES[r.outcome])}</span> ${r.minutes ?? '?'} min</p>
<p>${r.outcome === 'proven' ? `<b>What was wrong:</b> ${esc(r.why)}` : esc(r.reason)}</p>
${r.outcome === 'sends' ? '<p><b>Not proven clean:</b> the refusal is stored and the banner stays gone, but the site tracks a visitor who refused all the same. That is the site’s doing; a rule cannot stop it.</p>' : ''}${r.unsure ? `<p>The button “${esc(r.unsure)}” was a guess; the checks below are what speaks for it.</p>` : ''}
<h2>Pictures</h2><div class="pics">${shown.map(([f, t]) => `<figure><img src="${base}${f}" alt="${esc(t)}" onerror="this.parentNode.remove()"><figcaption>${esc(t)}</figcaption></figure>`).join('')}</div>
${r.checks?.length ? `<h2>Checks</h2><ul>${r.checks.map((c) => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '' : 'Failed: '}${esc(c.what)}${c.detail ? ` <small>(${esc(c.detail)})</small>` : ''}</li>`).join('')}</ul>` : ''}
${r.choice ? `<h2>What the site stored</h2><p>${esc(r.choice.why)}</p><ul>${[...r.choice.evidence, ...r.choice.against].map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
${r.choice.table.length ? `<table><tr><th>Saved or sent</th><th>No answer</th><th>Accept</th><th>Our refusal</th></tr>${r.choice.table.map((t) => `<tr><td>${esc(t.what)}</td><td>${esc(t.none.slice(0, 80))}</td><td>${esc(t.accept.slice(0, 80))}</td><td>${esc(t.refuse.slice(0, 80))}</td></tr>`).join('')}</table>` : ''}` : ''}
${r.banner ? `<h2>The banner</h2><p>${esc(r.banner.text.slice(0, 400))}</p><p>Buttons: ${esc(r.banner.buttons.join(', '))}</p>` : ''}
<h2>Not checked</h2><ul>${r.notChecked.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
${r.change ? `<h2>The change</h2>${r.change.rule ? `<p>data/rules-cz/${esc(r.change.rule.file)}</p><pre>${esc(JSON.stringify(r.change.rule.json, null, 2))}</pre>` : ''}${r.change.disable ? `<p>Switches off autoconsent’s own rule “${esc(r.change.disable)}” (data/consent.json)</p>` : ''}<pre>${esc(JSON.stringify(r.change.site ?? r.change.skip, null, 1))}</pre>` : ''}`;
}
export const reportPage = (r) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(r.host)}: ${esc(NAMES[r.outcome])}</title><style>${CSS}</style><body>${reportBody(r)}</body></html>`;

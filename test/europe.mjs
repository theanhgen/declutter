// The country runner and the comparison (europe/) on local pages: no live sites.
//   npm run test:europe
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { compare } from '../europe/compare.mjs';
import { runCountry } from '../europe/run.mjs';
import { reporter } from './lib.mjs';

const { results, check } = reporter();
const text = 'Lorem ipsum dolor sit amet. '.repeat(80);
// Answers are kept, so a banner stays gone after a click; __tcfapi tells what the site recorded.
const banner = (id, words, buttons) => `<div id="${id}" role="dialog" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:20px">${words} ${buttons.map(([bid, label, on]) => `<button id="${bid}" onclick="answer(${on})">${label}</button>`).join(' ')}</div>
<script>let said = null; const answer = (n) => { if (n === null) return; said = n; document.getElementById('${id}').remove(); };
window.__tcfapi = (_, __, f) => f({ eventStatus: said === null ? 'cmpuishown' : 'useractioncomplete', purpose: { consents: said ? { 1: true, 2: true } : { 1: false } } }, true);</script>`;
const PAGES = {
  de: banner('hinweis-box', 'Wir und unsere Partner verwenden Cookies, um Inhalte und Anzeigen zu personalisieren.', [['knopf-ja', 'Alle akzeptieren', 1], ['knopf-nein', 'Alle ablehnen', 0]]),
  fi: banner('ilmoitus-laatikko', 'Käytämme evästeitä sivuston kehittämiseen ja mainonnan kohdentamiseen.', [['nappi-ok', 'Hyväksy kaikki', 1], ['nappi-ei', 'Vain välttämättömät', 0]]),
  bg: banner('saobshtenie', 'Този сайт използва бисквитки, за да показва реклами според интересите ви.', [['buton-da', 'Приемам всички', 1], ['buton-ne', 'Отказвам', 0]]),
  pl: banner('okno-zgody', 'Ta strona używa plików cookie i podobnych technologii w celach reklamowych.', [['guzik-tak', 'Akceptuję wszystkie', 1], ['guzik-ust', 'Ustawienia', null]]),
  fr: banner('mur-choix', 'Nous utilisons des cookies pour financer notre journal. Choisissez.', [['bouton-oui', 'Accepter et continuer', 1], ['bouton-abo', "S'abonner pour 2 €", null]]),
  plain: '<nav style="position:sticky;top:0;height:60px">Our cookie recipes and privacy <a href="#x">accept cookies page</a></nav>',
};
const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><title>t</title><p>${text}</p><p id="lang"></p><script>document.getElementById('lang').textContent = navigator.language + ' ' + Intl.DateTimeFormat().resolvedOptions().timeZone</script>${PAGES[req.headers.host.split('.')[0]] ?? ''}`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const at = (name) => `${name}.localhost:${server.address().port}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'declutter-europe-'));
const quiet = () => {};

try {
  const run = await runCountry('de', Object.keys(PAGES).map(at), { wait: 3000, scheme: 'http', out: path.join(tmp, 'de'), tryDrafts: true, log: quiet });
  const got = Object.fromEntries(run.results.map((r) => [r.host.split('.')[0], r]));
  for (const l of ['de', 'fi', 'bg']) {
    check(`${l}: missed, with a draft that then refuses it`, got[l].result === 'missed' && got[l].withDraft === 'refused', `${got[l].result} ${got[l].withDraft} ${got[l].noDraft ?? ''}`);
  }
  check('pl: missed, no refuse button on the first layer, so no draft', got.pl.result === 'missed' && !got.pl.draft && /settings/.test(got.pl.noDraft ?? ''), `${got.pl.result} ${got.pl.noDraft}`);
  check('fr: a wall, never a draft', got.fr.result === 'wall' && !got.fr.draft, got.fr.result);
  check('plain page that talks about cookies: no banner', got.plain.result === 'none', got.plain.result);

  // Three stand-ins for rivals: one refuses, one accepts, one only hides.
  const fake = (name, js) => {
    const ext = path.join(tmp, name);
    fs.mkdirSync(ext);
    fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify({ manifest_version: 3, name, version: '1', background: { service_worker: 'sw.js' }, content_scripts: [{ matches: ['<all_urls>'], js: ['c.js'], run_at: 'document_end' }] }));
    fs.writeFileSync(path.join(ext, 'sw.js'), '');
    fs.writeFileSync(path.join(ext, 'c.js'), js);
    return { name, ext };
  };
  const c = await compare('de', ['de', 'fi', 'plain'].map(at), [
    fake('refuser', "document.querySelector('#knopf-nein, #nappi-ei')?.click()"),
    fake('accepter', "document.querySelector('#knopf-ja, #nappi-ok')?.click()"),
    fake('hider', "const d = document.querySelector('[role=dialog]'); if (d) d.style.display = 'none'"),
  ], { rounds: 1, wait: 1500, scheme: 'http', log: quiet });
  check('comparison: only sites with a banner count', c.counted === 2, `${c.counted}`);
  check('comparison: refusing, accepting and hiding are told apart', c.table.refuser.refused === 2 && c.table.accepter.accepted === 2 && c.table.hider.unanswered === 2, JSON.stringify(c.table));
} finally { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);

// The banners the refuser missed in the large exam (docs/live/dom/exam16), played back: the first screen, a press on the right button, then
// the second screen where one was recorded. For each file it is written down what has to come out:
//   refused   the refusal was pressed (or everything switched off and saved)
//   opened    the settings were opened, and the recording ends there
//   left      nothing is pressed, on purpose: why stands beside it
//   stuck     the settings were opened, and what they hold is left on purpose
//   node test/general/exam16.mjs [--ext dir] [--fast] [--busy] [--only 07]
// --busy: over a page full of buttons, such as a shop's, instead of a few lines of text.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(new URL('../../', import.meta.url).pathname), dir = `${root}/docs/live/dom/exam16`;
const args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
// [what comes out, the refusals, the ways to the settings, on the second screen: refusals, buttons that save]
const WANT = {
  '01': ['refused', ['Mit erforderlichen Einstellungen fortfahren'], ['Einstellungen anzeigen'], ['Mit erforderlichen Einstellungen fortfahren']],
  '02': ['refused', [], ['Nastavenie'], [], ['Potvrdiť moje voľby']],
  '03': ['opened', [], ['Gestisci Opzioni']],
  '04': ['refused', ['Отказвам'], ['Настройки']],
  '05': ['refused', [], ['Evästeasetukset'], [], ['Tallenna asetukset']],
  '06': ['opened', [], ['Pielāgot']],
  '07': ['refused', ['ODRZUCAM'], []],
  '08': ['opened', [], ['Cookies beheren']],
  '09': ['refused', [], ['Muokkaa valintoja'], ['Jatka välttämättömillä']],
  10: ['refused', [], ['Muokkaa valintoja'], ['Jatka välttämättömillä']],
  11: ['opened', [], ['Einstellungen oder ablehnen']],
  12: ['refused', [], ['Manage'], ['Reject All'], ['Save Preference']],
  13: ['stuck', [], ['Предпочитания'], []],
  14: ['opened', [], ['EINSTELLUNGEN ODER ABLEHNEN'], [], []], // the recording of the second screen ends before its buttons; the names of its groups are not to be pressed
  15: ['refused', [], ['Ustawienia zaawansowane', 'ustawień zaawansowanych'], [], ['Zapisz']],
  16: ['refused', [], ['Nastavit cookie', 'Nastavení'], ['Odmítnout vše'], ['Uložit nastavení']],
  17: ['refused', [], ['Configuración de cookies'], [], ['Confirmar mis preferencias']],
  18: ['opened', [], ['Meer opties']],
  19: ['refused', [], ['Персонализация'], [], ['Позволи избора']],
  20: ['opened', [], ['Mer information →']],
  21: ['opened', [], ['Haldan seadeid']],
  22: ['refused', [], ['Muokkaa'], ['Kiellä']],
  23: ['refused', [], ['Postavke privatnosti'], ['Samo strogo potrebni']],
  24: ['opened', [], ['Privacy instellingen']],
  25: ['opened', [], ['Paramètres']],
  26: ['refused', ['AFSLÅ ALLE'], []],
  27: ['refused', ['ΑΠΟΚΛΕΙΣΜΟΣ COOKIES ΤΡΙΤΩΝ'], []],
  28: ['opened', [], ['Valdyti pasirinkimą']],
  29: ['refused', ['Odbij sve'], ['Prikaži detalje']],
  30: ['refused', ['Continua senza accettare'], ['Mostra finalità']],
  31: ['refused', ['ODMIETNUŤ VŠETKO'], ['ZOBRAZIŤ PODROBNOSTI']],
  32: ['refused', [], ['Mehr über die genutzten Cookies erfahren'], ['NUR ESSENTIELLE COOKIES AKZEPTIEREN']],
  33: ['refused', [], ['RÉGLAGES'], ['Tout Refuser']],
};
// What the recorder left out, put back from what it kept: a box folded away is empty in the first recording and full in the second
// (32), the tab's own box was taken for hidden (09, 10), and a long screen ends before its last buttons (15).
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function rebuild(d, folded) {
  const { first, second } = d;
  const fold = folded && /<div [^>]*id="([\w-]+)" data-r="hidden"><\/div>/.exec(first.html);
  const open = fold && second.html.indexOf(`id="${fold[1]}"`);
  if (open > 0) {
    const doc = second.html.slice(second.html.indexOf('>', open) + 1);
    first.html = first.html.replace(fold[0], () => fold[0].replace('</div>', `${doc.replace(/ data-r="[^"]*"| data-pos="[^"]*"/g, '')}</div>`));
  }
  for (const s of [first, second]) {
    if (!s) continue;
    const has = s.html.replace(/<[^>]+>/g, ' ').toLowerCase(), gone = s.buttons.filter((b) => b.tag === 'button' && !b.role && b.text && !has.includes(b.text.toLowerCase()));
    const row = gone.map((b, i) => `<button data-r="${420 + (i % 3) * 190},${600 + Math.floor(i / 3) * 34},180,30" data-pos="static">${esc(b.text)}</button>`).join('');
    const panel = /(<span role="tabpanel"[^>]*) data-r="hidden">/.exec(s.html);
    if (panel) s.html = s.html.replace(panel[0], () => `${panel[1]}><p>${esc(s.text.slice(0, 1500))}</p>${row}`);
    else if (gone.length && s.html.length > 15000) s.html += row.replace(/^/, `</div></div></div><div data-r="400,590,600,50" data-pos="fixed">`) + '</div>';
  }
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exam16-')), labels = {}, lines = [], off = new Set();
for (const [n, [, refuse, choices, refuse2 = [], save2 = []]] of Object.entries(WANT)) {
  const nr = n.padStart(2, '0'), d = JSON.parse(fs.readFileSync(`${dir}/${nr}.json`, 'utf8'));
  if (only && !`${nr} ${d.host}`.includes(only)) continue;
  if (d.ruleOff) off.add(d.ruleOff); // the exam tried the refuser with this rule switched off
  rebuild(d, nr === '32');
  lines.push(JSON.stringify({ ...d.first, id: `x${nr}`, host: d.host, lang: d.lang, country: d.country, kind: 'cookie', rule: null, ...(d.second && { second: d.second }) }));
  labels[`x${nr}`] = { banner: true, busy: args.includes('--busy'), refuse, choices, second: { refuse: refuse2, save: save2 } };
}
fs.writeFileSync(`${tmp}/a.jsonl`, lines.join('\n'));
fs.writeFileSync(`${tmp}/l.json`, JSON.stringify(labels));
const pass = args.filter((a, i) => a !== '--only' && a !== '--busy' && args[i - 1] !== '--only');
execFileSync(process.execPath, [`${root}/test/general/real.mjs`, `${tmp}/a.jsonl`, `${tmp}/l.json`, '--json', `${tmp}/o.json`, '--wait', '14000', ...(off.size ? ['--off', [...off].join()] : []), ...pass], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
const got = JSON.parse(fs.readFileSync(`${tmp}/o.json`, 'utf8')).sort((a, b) => a.id.localeCompare(b.id));
const NAMES = { refused: 'refused', 'opened, end of the recording': 'opened', opened: 'stuck', alone: 'left', WRONG: 'WRONG' };
let bad = 0;
for (const r of got) {
  const want = WANT[r.id.slice(1)]?.[0] ?? WANT[Number(r.id.slice(1))][0], is = NAMES[r.got];
  if (is !== want) bad++;
  console.log(`${is === want ? 'PASS ' : 'FAIL '} ${r.id.slice(1)} ${r.host}: ${is}${is === want ? '' : `, not ${want}`}  ${r.log.map((x) => x.join(':')).join(', ')}${is === want && !process.env.WHY ? '' : `  | ${r.trail ?? `${r.state} ${r.by}`}`}`);
}
fs.rmSync(tmp, { recursive: true });
console.log(`${got.length - bad}/${got.length} passed`);
process.exit(bad ? 1 : 0);

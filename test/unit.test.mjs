import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import * as esbuild from 'esbuild';
import { plugins, readLetters, readServices } from '../build.mjs';
import { addMonths, answerBy, withdrawBy } from '../extension/lib/dates.js';
import { rulesFor } from '../extension/lib/rules.js';
import { isVerified, validate } from '../extension/lib/validate.js';
import { costs, meaning, says, statements, verdict } from '../extension/lib/words.js';

const btn = (label, lang = 'en', more = {}) => verdict({ label, tag: 'button', method: 'post', action: 'https://x.eu/next', checked: [], ...more }, lang).level;
const link = (label, lang = 'en') => verdict({ label, tag: 'a', href: 'https://x.eu/a', checked: [] }, lang).level;

test('buttons that keep, pause, pay or accept are never pressed', () => {
  for (const [l, t] of [['en', 'Keep my plan'], ['en', "Don't cancel"], ['en', 'No thanks, keep my plan'], ['en', 'Pause instead'], ['en', 'Accept offer'], ['en', 'Pay €80 and cancel'], ['en', 'Upgrade'],
    ['de', 'Angebot annehmen'], ['de', 'Abo behalten'], ['de', 'Nicht kündigen'], ['de', 'Zahlungspflichtig bestellen'], ['de', 'Kündigung zurücknehmen'], ['fr', 'Je reste'], ['fr', "J'en profite"], ['es', 'Mantener suscripción'], ['it', 'Metti in pausa'],
    ['pl', 'Zostaję'], ['cs', 'Ponechat předplatné'], ['nl', 'Abonnement behouden'], ['sv', 'Behåll abonnemang'], ['fi', 'Säilytä tilaus'], ['hu', 'Előfizetés megtartása'], ['bg', 'Запази абонамента'], ['el', 'Διατήρηση συνδρομής']]) assert.equal(btn(t, l), 'never', `${l}: ${t}`);
});
test('buttons that end something need the person', () => {
  for (const [l, t] of [['en', 'Confirm cancellation'], ['en', 'Delete my account'], ['en', 'Continue'], ['en', 'OK'], ['de', 'Jetzt kündigen'], ['fr', 'Notification de la résiliation'], ['de', 'Widerruf bestätigen'], ['pl', 'Usuń konto'], ['cs', 'Odstoupit zde od smlouvy'], ['da', 'Bekræft opsigelse'], ['pt', 'Confirmar cancelamento'], ['ro', 'Confirmă anularea']]) assert.equal(btn(t, l), 'confirm', `${l}: ${t}`);
  assert.equal(link('Cancel subscription'), 'confirm'); // some sites end it with a plain link
  assert.equal(link('Account settings'), 'free');
  assert.equal(link('No thanks'), 'free');
  assert.equal(verdict({ label: 'No thanks', tag: 'a', href: 'https://x.eu/cancel/now', checked: [] }, 'en').level, 'confirm');
});
test('the form behind the words counts too', () => {
  assert.equal(btn('Confirm cancellation', 'en', { action: 'https://x.eu/accept-offer' }), 'never');
  assert.equal(btn('Confirm cancellation', 'en', { checked: ['Yes, keep my benefits'] }), 'never');
  assert.equal(btn('Confirm cancellation', 'en', { aria: 'Keep subscription' }), 'never');
  assert.equal(btn('', 'en'), 'never');
});
test('every language knows its own words for cancel, keep and done', () => {
  const words = JSON.parse(fs.readFileSync('data/words.json', 'utf8'));
  assert.equal(Object.keys(words).length, 24);
  for (const [l, w] of Object.entries(words)) for (const k of Object.keys(words.en)) {
    assert.ok(w[k], `${l}.${k}`);
    // No "done" phrase may trip over a "not" word of its own language.
    if (k === 'done') for (const x of w.done.split('|')) assert.equal(statements(`${x.replace('*', '')}.`, l).done.length, 1, `${l}: ${x}`);
    if (['keep', 'accept', 'pause', 'pay', 'resume'].includes(k)) for (const x of w[k].split('|')) assert.equal(btn(x.replace('*', ''), l), 'never', `${l}: ${x}`);
  }
});
test('a promise or a question is not proof', () => {
  assert.equal(statements('Your subscription has been cancelled.', 'en').done.length, 1);
  for (const s of ['Your subscription has not been cancelled.', 'Your subscription is cancelled once you call us.', 'If you go on, your plan ends on 3 May.', 'Has your plan been cancelled? Is it so that it was cancelled?', 'Your subscription is cancelled as soon as you confirm.', 'Almost: your subscription is cancelled when you confirm.']) assert.equal(statements(s, 'en').done.length, 0, s);
  assert.equal(statements('Dit abonnement er nu opsagt.', 'da').done.length, 1);
  assert.equal(statements('Dit abonnement er ikke opsagt.', 'da').done.length, 0);
  assert.equal(statements('Ihr Abo wurde nicht gekündigt.', 'de').done.length, 0);
  assert.equal(statements('Členství skončí 31. 1. 2027.', 'cs').done.length, 0); // said before the last button too
  assert.equal(statements('Your subscription has been cancelled and you will not be charged again.', 'en').done.length, 1);
  assert.equal(says('Your subscription is cancelled once you call us.', ['is cancelled'], 'en'), null);
  assert.equal(says('Votre abonnement n\'a pas été résilié.', ['été résilié'], 'fr'), null);
});
test('money, fees and dates on the page are shown in its own words', () => {
  assert.equal(costs('Hello. An early termination fee of €49.00 applies.\nYour plan ends on 31 January 2027.\nBye').length, 2);
  assert.equal(costs('Poplatek 499 Kč.\nOpłata 19,99 zł').length, 2);
});
test('bare "cancel" is not "cancel the subscription"', () => {
  assert.ok(meaning('Cancel', 'en').bareDismiss); assert.ok(meaning('Abbrechen', 'de').bareDismiss);
  assert.ok(meaning('Cancel subscription', 'en').cancelPlan); assert.ok(meaning('Zrušit předplatné', 'cs').cancelPlan);
});

const good = () => ({ schema: 1, id: 'x', version: 1, name: 'X', hosts: ['x.eu'], home: 'https://x.eu/', sources: [{ url: 'https://x.eu/help', accessed: '2026-12-25' }], verified: false,
  flows: { cancel: { steps: [{ do: 'goto', url: 'https://x.eu/a' }, { do: 'click', target: { text: ['Cancel'] } }, { do: 'confirm', text: ['cancelled'] }] } } });
const fail = (fn) => { const s = good(); fn(s); return validate(s).length > 0; };
test('service files are data: code, other sites and unproven ends are refused', () => {
  assert.deepEqual(validate(good()), []);
  assert.ok(fail((s) => { s.flows.cancel.steps[0].url = 'javascript:alert(1)'; }));
  assert.ok(fail((s) => { s.flows.cancel.steps[0].url = 'https://evil.eu/'; }));
  assert.ok(fail((s) => { s.flows.cancel.steps[0].url = 'http://x.eu/'; }));
  assert.ok(fail((s) => { s.flows.cancel.steps.push({ do: 'eval', code: '1' }); }));
  assert.ok(fail((s) => { s.flows.cancel.steps.push({ do: 'constructor' }); }));
  assert.ok(fail((s) => { s.flows.cancel.steps[1].script = 'x'; }));
  assert.ok(fail((s) => { s.flows.cancel.steps[1].target = { css: '#b' }; }));
  assert.ok(fail((s) => { s.flows.cancel.steps.pop(); }));
  assert.ok(fail((s) => { s.flows.cancel.steps.splice(1, 0, { do: 'fill', target: { text: ['P'] }, from: 'password' }); }));
  assert.ok(fail((s) => { s.sources = []; }));
  assert.ok(fail((s) => { s.verified = true; }));
  assert.ok(fail((s) => { s.verified = { date: '2099-01-01', by: 'a', evidence: 'b', locale: 'en', goals: ['cancel'] }; }));
});
test('a check goes stale', () => {
  const s = good(); s.verified = { date: '2026-12-01', by: 'a', evidence: 'b', locale: 'en', goals: ['cancel'] };
  assert.ok(isVerified(s, 'cancel', Date.parse('2026-12-25'))); assert.ok(!isVerified(s, 'cancel', Date.parse('2027-06-01'))); assert.ok(!isVerified(s, 'delete', Date.parse('2026-12-25')));
});
test('no real service claims steps that nobody saw', () => {
  const all = readServices(); assert.equal(all.length, 10);
  for (const s of all) if (!s.verified) assert.deepEqual(s.flows, {}, s.id);
});
test('deadlines', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28'); assert.equal(addMonths('2028-01-31', 1), '2028-02-29'); assert.equal(addMonths('2026-12-25', 1), '2027-01-25');
  assert.equal(withdrawBy('2026-12-25'), '2027-01-08');
  assert.equal(answerBy('2026-12-30'), '2027-02-01'); // 30 January 2027 is a Saturday
  assert.equal(rulesFor('DE', 'withdraw', '2026-06-18').some((r) => r.id === 'withdraw-button'), false);
  assert.equal(rulesFor('DE', 'withdraw', '2026-06-19').some((r) => r.id === 'withdraw-button'), true);
  assert.deepEqual(rulesFor('PL', 'cancel', '2026-12-25'), []);
});
test('letters: 24 languages, all five, with nothing left to fill by mistake', async () => {
  const L = readLetters(); assert.equal(Object.keys(L).length, 24);
  for (const [k, v] of Object.entries(L)) {
    for (const f of ['lang', 'hi', 'bye', 'n', 'e', 'a', 'c', 'k']) assert.ok(v[f], `${k}.${f}`);
    for (const t of ['cancel', 'withdraw', 'gdpr', 'late', 'nudge']) { assert.equal(v[t]?.length, 2, `${k}.${t}`); }
    assert.ok(v.withdraw[1].includes('{date}') && /\b14/.test(v.withdraw[1]), `${k}: withdraw`);
    assert.ok(v.gdpr[1].includes('15') && v.gdpr[1].includes('17') && v.gdpr[1].includes('12'), `${k}: gdpr`);
    assert.ok(v.late[1].includes('{date}') && v.late[1].includes('77'), `${k}: late`);
    for (const t of ['cancel', 'withdraw', 'nudge']) assert.ok((v[t][0] + v[t][1]).includes('{service}'), `${k}.${t}: service`);
  }
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'l-')), 'l.mjs');
  await esbuild.build({ entryPoints: ['extension/lib/letters.js'], bundle: true, format: 'esm', outfile: f, plugins, logLevel: 'error' });
  const { letter, mailto } = await import(f);
  for (const k of Object.keys(L)) { const l = letter('withdraw', k, { service: '$& X', date: '2026-12-20', details: { name: 'Kim', email: 'k@x.eu' } }); assert.ok(l.body.includes('$& X') && !/[{}]/.test(l.body + l.subject), k); }
  assert.ok(mailto('a@x.eu?bcc=b@y.eu', { subject: 's', body: 'b' }).startsWith('mailto:?subject'));
  assert.ok(mailto('a@x.eu', { subject: 's&bcc=z', body: 'b' }).startsWith('mailto:a@x.eu?subject=s%26bcc%3Dz'));
});
test('guides: only what was seen to work, in the language it was seen in', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g-')), data = path.join(dir, 'data'), out = path.join(dir, 'out'); fs.mkdirSync(data);
  const put = (id, v) => fs.writeFileSync(path.join(data, `${id}.json`), JSON.stringify({ ...good(), id, name: `${id} <b>`, verified: v }));
  const v = { date: new Date().toISOString().slice(0, 10), by: 'test', evidence: 'screens', locale: 'de', goals: ['cancel'] };
  put('ok', v); put('draft', false); put('old', { ...v, date: '2026-01-01' });
  const r = spawnSync(process.execPath, ['scripts/guides.mjs', `--data=${data}`, `--out=${out}`], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const files = fs.readdirSync(out, { recursive: true }).filter((f) => f.endsWith('.html')).sort();
  assert.ok(files.includes(path.join('de', 'ok-cancel.html'))); assert.ok(!files.some((f) => /draft|old/.test(f)));
  const h = fs.readFileSync(path.join(out, 'de', 'ok-cancel.html'), 'utf8'); assert.ok(h.includes(v.date) && h.includes('ok &lt;b&gt;') && !h.includes('<b>'));
  const real = spawnSync(process.execPath, ['scripts/guides.mjs', `--out=${path.join(dir, 'real')}`], { encoding: 'utf8' });
  assert.match(real.stdout, /0 guides/); assert.ok(!fs.existsSync(path.join(dir, 'real', 'en')));
});
test('the store builds ask for no site in advance and send nothing', () => {
  for (const t of ['chrome', 'firefox', 'safari']) {
    const m = JSON.parse(fs.readFileSync(`build/${t}/manifest.json`, 'utf8')); assert.equal(m.host_permissions, undefined); assert.equal(m.content_scripts, undefined);
    for (const f of ['background.js', 'popup/popup.js', 'run/run.js', 'list/list.js', 'settings/settings.js', 'page/page.js']) {
      const js = fs.readFileSync(`build/${t}/${f}`, 'utf8');
      assert.ok(!/XMLHttpRequest|sendBeacon|WebSocket|\beval\(|new Function|\.innerHTML/.test(js), `${t}/${f}`);
      for (const c of js.match(/fetch\([^)]*\)/g) ?? []) assert.match(c, /getURL/, `${t}/${f}: ${c}`);
    }
  }
});

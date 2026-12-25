import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { buttonKind } from '../../src/engine/words.mjs';

const WORDS = {
  reject: ['Reject all', 'Decline', 'Only necessary cookies', 'Continue without accepting', 'Accept only essential', 'No, thanks', 'Odmítnout vše', 'Pouze nezbytné', 'Povolit jen nutné', 'Pokračovat bez souhlasu →', 'Odmietnuť všetko', 'Alle ablehnen', 'Nur notwendige Cookies', 'Nur technisch notwendige Cookies akzeptieren', 'Weiter ohne Einwilligung', 'Tout refuser', 'Continuer sans accepter', 'Rechazar todas', 'Solo las necesarias', 'Rifiuta tutti', 'Rejeitar', 'Alles weigeren', 'Alleen noodzakelijke cookies', 'Odrzuć wszystkie', 'Tylko niezbędne', 'Avvisa alla', 'Endast nödvändiga', 'Afvis alle', 'Kun nødvendige', 'Hylkää kaikki', 'Elutasítom', 'Respinge tot', 'Odbij sve', 'Zavrni vse', 'Απόρριψη όλων', 'Отхвърляне', 'Reddet', 'I do not accept', 'Necessary cookies only'],
  accept: ['Accept all', 'Allow all cookies', 'OK', 'Got it', 'I agree', 'Přijmout vše', 'Souhlasím', 'Povolit vše', 'Prijať všetko', 'Alle akzeptieren', 'Zustimmen', 'Einverstanden', 'Tout accepter', "J'accepte", 'Aceptar todas', 'Accetta tutti', 'Aceitar', 'Alles accepteren', 'Akkoord', 'Akceptuję wszystkie', 'Godkänn alla', 'Tillad alle', 'Hyväksy kaikki', 'Elfogadom', 'Accept toate', 'Prihvati sve', 'Sprejmi vse', 'Αποδοχή όλων', 'Приемам', 'Kabul et'],
  settings: ['Cookie settings', 'Manage preferences', 'Customise', 'Nastavení', 'Podrobné nastavení', 'Einstellungen', 'Paramétrer', 'Personnaliser mes choix', 'Configurar', 'Personalizza', 'Instellingen aanpassen', 'Ustawienia', 'Beállítások'],
  save: ['Save choices', 'Confirm my choices', 'Accept selected', 'Uložit nastavení', 'Auswahl speichern', 'Enregistrer mes choix', 'Guardar', 'Salva', 'Opslaan', 'Zapisz'],
  pay: ['Subscribe now', 'Předplatit bez reklam', 'Jetzt abonnieren', "Refuser et s'abonner", 'Suscribirse', 'Abbonati'],
  other: ['', 'Add to cart', 'Privacy policy', 'Search', 'Read more', 'Sign up for the newsletter', 'Home', 'Wool blanket', 'Kontakt'],
};
for (const [kind, list] of Object.entries(WORDS)) test(`buttons: ${kind}`, () => { for (const t of list) assert.equal(buttonKind(t), kind, t); });

test('finder.js uses the same order as words.mjs', () => {
  const order = (s) => [...s.matchAll(/(?:W|re)\.(PAY|REJECT|SAVE|SETTINGS|ACCEPT)\.test\(t\)\) return/g)].map((m) => m[1]).join();
  const read = (f) => fs.readFileSync(new URL(`../../src/engine/${f}`, import.meta.url), 'utf8');
  assert.equal(order(read('finder.js')), order(read('words.mjs')));
  assert.equal(order(read('finder.js')), 'PAY,REJECT,SAVE,SETTINGS,ACCEPT');
});

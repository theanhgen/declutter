import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leadsToPay } from '../extension/consent/pay-words.js';

const others = ['Accept all', 'Settings'];
test('a button that means paying is the paid side', () => {
  for (const label of ['Rechazar y pagar', "Refuser et s'abonner", 'RIFIUTA E ABBONATI', 'Ablehnen und Abo kaufen', 'Weigeren en betalen', 'Odmítnout a předplatit', 'Reject and subscribe'])
    assert.equal(leadsToPay({ label, others, text: '' }), true, label);
});
test('ordinary refusals are not', () => {
  for (const label of ['Reject all', 'Continue without accepting', 'Continuer sans accepter', 'Ohne Abo weiterlesen', 'Continue without subscribing', 'Nur notwendige Cookies', 'Tout refuser', 'Settings', 'Rechazar', '×', ''])
    assert.equal(leadsToPay({ label, others, text: 'We use cookies to analyse traffic and show ads.' }), false, label);
});
test('a price or a newsletter in the banner is no wall by itself', () => {
  const says = (text, more = []) => leadsToPay({ label: 'Reject all', others: [...others, ...more], text });
  assert.equal(says('We use cookies. Subscribe to our newsletter and get €10 off!'), false);
  assert.equal(says('We use cookies. Orders over €50 ship free.'), false);
  assert.equal(says('Accept cookies, or read without ads with a subscription for €3 per month.'), true);
  assert.equal(says('Accept cookies, or read without ads with a subscription for €3 per month.', ['Subscribe']), false); // three choices
  assert.equal(says('Accept cookies, or read without ads with a subscription for €3 per month.', ['Already subscribed? Log in']), true);
});
test('a free refusal on offer: no wall, whatever the text says about subscriptions', () => {
  const tied = 'Accept cookies, or read without ads with a subscription for €3 per month.', aside = 'We use cookies to show ads. You can also take out an ad-free subscription for €3 per month.';
  for (const label of ['Continue without accepting', 'Continuer sans accepter', 'Weiter ohne Einwilligung', 'Only necessary cookies']) for (const text of [tied, aside]) assert.equal(leadsToPay({ label, others, text }), false, label);
  assert.equal(leadsToPay({ label: 'Reject all', others, text: aside }), false);
  assert.equal(leadsToPay({ label: 'Reject all', others, text: tied }), true);
  assert.equal(leadsToPay({ label: 'Reject all', others, text: 'Accept cookies and read for free.\nOr subscribe for €3 per month.' }), true);
  assert.equal(leadsToPay({ label: 'Reject and subscribe', others: [...others, 'Continue without accepting'], text: aside }), true);
  // The free one is a link inside the sentence.
  assert.equal(leadsToPay({ label: 'Settings', others: ['Accept all', 'Subscribe'], links: ['Continue without accepting'], text: aside }), false);
  assert.equal(leadsToPay({ label: 'Settings', others: ['Accept all', 'Subscribe'], links: ['reject'], text: aside }), true);
});
test('a button with a price is the paid side', () => {
  assert.equal(leadsToPay({ others: ['Allen zustimmen', 'Ohne Werbetracking für 3.99 € / Monat', 'Login'], text: '', byFunction: true }), true);
  assert.equal(leadsToPay({ others: ['Allen zustimmen', 'Ablehnen', 'Ohne Werbetracking für 3.99 € / Monat'], text: '', byFunction: true }), false);
});
test('the settings of a pay wall are no way to refuse; those of an ordinary banner are', () => {
  const press = (o) => leadsToPay({ label: 'Settings', text: 'We use cookies.', others: o });
  assert.equal(press(['Accept all', 'Subscribe']), true);
  assert.equal(press(['Accept all', 'Subscribe', 'Reject all']), false);
  assert.equal(press(['Accept all', 'Subscribe to our newsletter']), false);
  assert.equal(press(['Accept all']), false);
  // Read as a whole, when the rule is already in the settings layer or refuses by a function of the page.
  assert.equal(leadsToPay({ others: ['Accept all', 'Settings', 'Subscribe'], text: '', byFunction: true }), true);
  assert.equal(leadsToPay({ others: ['Accept all', 'Reject all', 'Subscribe'], text: '', byFunction: true }), false);
  assert.equal(leadsToPay({ others: ['Subscribe', 'Log in'], text: '', byFunction: true }), false);
});
test('a press without words next to accept and subscribe', () => {
  assert.equal(leadsToPay({ label: '', others: ['Accept all', 'Subscribe'], text: '' }), true);
  assert.equal(leadsToPay({ label: '', others: ['Accept all', 'Subscribe', 'Reject all'], text: '' }), false);
  assert.equal(leadsToPay({ label: '', others: ['Accept all', 'Subscribe to our newsletter'], text: '' }), false);
});
test('refusing one partner next to "refuse and pay" is no way out', () => {
  const text = 'Usamos cookies para mostrar publicidad personalizada.';
  for (const label of ['rechazar Utiq ahora', 'rechazar Zyntrax ahora', 'Refuser Zyntrax', 'Zyntrax ablehnen']) {
    assert.equal(leadsToPay({ label, others: ['Aceptar', 'Rechazar y Pagar 0.50€'], text }), true, label);
    assert.equal(leadsToPay({ label: 'Configurar', others: ['Aceptar', 'Rechazar y pagar', label], text }), true, label);
  }
  assert.equal(leadsToPay({ label: 'Continuar sin aceptar', others: ['Aceptar', 'Rechazar y pagar'], text }), false);
});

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

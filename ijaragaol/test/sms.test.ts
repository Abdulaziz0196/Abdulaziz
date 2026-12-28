import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smsAmounts, smsIncoming } from '../server/sms.ts';

test('parses incoming transfer amounts', () => {
  assert.equal(smsIncoming('Perevod: +10 047.00 UZS HUMOCARD *1234. Balans: 52 000.00 UZS'), 10047);
  assert.equal(smsIncoming('Пополнение карты *1234: 15 023,00 UZS'), 15023);
  assert.equal(smsIncoming("Kirim +5 011 so'm. Karta *9999"), 5011);
});
test('ignores purchases and withdrawals', () => {
  assert.equal(smsIncoming('Оплата 10 047.00 UZS Korzinka'), null);
  assert.equal(smsIncoming('Pokupka: 10 047.00 UZS'), null);
  assert.equal(smsIncoming('hello'), null);
});
test('amount normalisation', () => {
  assert.deepEqual(smsAmounts('+10 047.00 UZS'), [10047]);
  assert.deepEqual(smsAmounts('1,250,000.00 UZS'), [1250000]);
});
test('humo bot style markers', () => {
  assert.equal(smsIncoming('➕ 20 000.00 UZS\n💳 HUMOCARD *1234'), 20000);
  assert.equal(smsIncoming('➖ 20 000.00 UZS\n💳 HUMOCARD *1234'), null);
});

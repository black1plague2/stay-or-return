import assert from 'node:assert/strict';
import test from 'node:test';
import { borrowedEquivalent, parseNumberEntry, readNumber, shortMoney } from '../web/lib/money.js';

test('recognizes valid grouping, decimal points, currency signs and Hindi digits', () => {
  for (const [entry, value] of [
    ['1,234.56', 1234.56],
    [' ₹12,00,000 ', 1200000],
    ['1 500.25', 1500.25],
    ['12\u202f34\u202f567', 1234567],
    ['1.500.000', 1500000],
    ['₹ १,५०,०००.२५', 150000.25],
    ['०.९२५', 0.925],
    ['11.5 %', 11.5],
    ['-$ 48.6', -48.6],
  ]) assert.equal(readNumber(entry), value, entry);
});

test('one grouping sized separator requires a choice', () => {
  for (const text of ['1.500', '1,500', '₹१.५००', '१,५००']) {
    assert.deepEqual(parseNumberEntry(text), { choices: [1.5, 1500] }, text);
    assert.equal(readNumber(text), null);
  }
  assert.deepEqual(parseNumberEntry('-12.345'), { choices: [-12.345, -12345] });
});

test('malformed grouping and decimal commas remain unaccepted', () => {
  for (const entry of ['1,23', '12,3,456', '1,2,3', '0,925', '1.234,56',
    '1 5', '1.2.3', '12k', '$1₹', '1e9', '']) assert.equal(readNumber(entry), null, entry);
});

test('lakh and crore are spelled out and the dollar equivalent uses full digits', () => {
  assert.equal(shortMoney(8180000, 'INR'), '₹81.8 lakh');
  assert.equal(shortMoney(21000000, 'INR'), '₹2.1 crore');
  assert.equal(borrowedEquivalent({ currency: 'home', borrowedUsd: 90868 }, 'INR', 90), '$90,868');
  assert.equal(borrowedEquivalent({ currency: 'usd', borrowed: 200000 }, 'INR', 105), '₹2.1 crore');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { botBets, outcome, payout, readDice, total, validBets } from '../shared/baucua.js';
import { MAX_BET, NOTES } from '../shared/rules.js';

test('trúng mấy mặt ăn bấy nhiêu lần, trật thì mất tiền cửa đó', () => {
  const cua = [0, 0, 0, 0, 50000, 0];
  assert.equal(payout(cua, [4, 1, 2]), 50000);
  assert.equal(payout(cua, [4, 4, 2]), 100000);
  assert.equal(payout(cua, [4, 4, 4]), 150000);
  assert.equal(payout(cua, [0, 1, 2]), -50000);
  assert.equal(payout([10000, 20000, 0, 0, 0, 30000], [1, 1, 3]), 0); // +40k bầu, −10k nai, −30k tôm
});

test('chỉ nhận đủ sáu cửa, tiền tròn 10k, tổng trong mức', () => {
  assert.ok(validBets([10000, 0, 0, 0, 0, 0]));
  assert.ok(validBets([0, 0, 0, 0, 0, MAX_BET]));
  for (const bad of [null, 5, 'abcdef', {}, [], [10000], [0, 0, 0, 0, 0, 0], [-10000, 20000, 0, 0, 0, 0], [5000, 5000, 0, 0, 0, 0],
    ['10000', 0, 0, 0, 0, 0], [NaN, 10000, 0, 0, 0, 0], [MAX_BET, NOTES[0], 0, 0, 0, 0], [10000, 0, 0, 0, 0, 0, 0]]) assert.ok(!validBets(bad), JSON.stringify(bad));
});

test('đọc kết quả', () => {
  assert.equal(readDice([4, 1, 4]), '2 Cua, 1 Bầu');
  assert.equal(readDice([5, 5, 5]), 'Bão Tôm');
  assert.equal(outcome([10000, 0, 0, 0, 10000, 0], [4, 1, 4]), 'Trúng 2 Cua');
  assert.equal(outcome([10000, 0, 0, 0, 0, 0], [4, 1, 4]), 'Trật lất');
});

test('máy luôn đặt hợp lệ', () => {
  for (let i = 0; i < 500; i++) { const b = botBets((n) => Math.floor(Math.random() * n)); assert.ok(validBets(b), String(b)); assert.ok(total(b) > 0); }
});

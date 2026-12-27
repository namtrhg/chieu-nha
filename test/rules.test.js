import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, nextBanker, validBet, rankOf } from '../shared/rules.js';

const R = { A: 1, T: 10, J: 11, Q: 12, K: 13 };
const h = (s) => s.split(' ').map((x) => 'btcr'.indexOf(x[1]) * 13 + (R[x[0]] || +x[0]) - 1);
const B = GAMES.bacay, X = GAMES.xidach;

test('3 cây: điểm, sáp, bộ bài 36 lá', () => {
  assert.equal(B.evaluate(h('9b 8t 4c')).points, 1);
  assert.equal(B.evaluate(h('9b 8t 3c')).points, 10);
  assert.equal(B.evaluate(h('9b 9t 9c')).label, 'Sáp 9');
  assert.equal(B.deck.length, 36);
  assert.ok(B.deck.every((c) => rankOf(c) <= 9));
});
test('3 cây: so bài và hệ số', () => {
  assert.equal(B.duel(h('2b 2t 2c'), h('Ar 9b 9c')), 3);
  assert.equal(B.duel(h('5r Ab At'), h('9b 8b 3t')), -2);
  assert.equal(B.duel(h('2r 3b 4b'), h('9c 9t Ac')), 1); // cùng 9 điểm, rô thắng cơ
  assert.equal(B.duel(h('Ar 3b 5b'), h('9r 8b 2b')), 1); // Át rô lớn nhất
});
test('xì dách: cách tính Át', () => {
  const p = (s) => X.evaluate(h(s)).points;
  assert.equal(p('Ab 5b'), 16);
  assert.equal(p('Ab 5b 5t'), 21);
  assert.equal(p('Ab Tb 9t'), 20);
  assert.equal(p('Ab At 9c'), 21);
  assert.equal(p('Ab 5b 5t 4c'), 15); // 4 lá: Át chỉ là 1
  assert.equal(p('Kb Qb 5t'), 25);
});
test('xì dách: thứ bậc bài và hệ số', () => {
  assert.equal(X.duel(h('Ab At'), h('Ac Kb')), 3);
  assert.equal(X.duel(h('Ab Kt'), h('7c 7b 7t')), 2);
  assert.equal(X.duel(h('Ab Kt'), h('At Tb')), 0);
  assert.equal(X.duel(h('2b 2t 3c 4c 5c'), h('Kb Jb')), 2);
  assert.equal(X.duel(h('2b 2t 3c 4c 5c'), h('2r 2c 3b 3t 4b')), -2); // ngũ linh ít điểm hơn thắng
  assert.equal(X.duel(h('Kb Qb 5t'), h('Kc Qc 5r')), 0); // cùng quắc thì hoà
  assert.equal(X.duel(h('Kb Qb 5t'), h('8c 7c')), -1);
  assert.equal(X.duel(h('Kb 8b'), h('Kc 8c')), 0);
});
test('ai làm cái ván sau', () => {
  const g = (game, b, x) => nextBanker(game, 'B', [{ id: 'B', cards: h(b) }, { id: 'x', cards: h(x) }]);
  assert.equal(g('bacay', '9r 9b Ab', '8b 9t 3c'), 'x');
  assert.equal(g('bacay', '9r 9b Ab', '8b 9t 2c'), 'B');
  assert.equal(g('xidach', '9r 9b', 'Ab Kb'), 'x');
  assert.equal(g('xidach', 'At Kt', 'Ab Kb'), 'B');
  assert.equal(g('xidach', '9r 9b', 'Ab Kb 5c'), 'B');
});
test('mức cược hợp lệ', () => {
  for (const ok of [10000, 130000, 5000000]) assert.ok(validBet(ok));
  for (const bad of [0, -10000, 15000, 1.5, 5010000, '10000', null, NaN]) assert.ok(!validBet(bad));
});

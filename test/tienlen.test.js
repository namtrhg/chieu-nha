import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../shared/rules.js';
import { TienLen, beats, combo, dealSize, moves, rotValue, suggest, whiteWin } from '../shared/tienlen.js';

const R = { A: 1, T: 10, J: 11, Q: 12, K: 13 };
const h = (s) => s.split(' ').map((x) => 'btcr'.indexOf(x[1]) * 13 + (R[x[0]] || +x[0]) - 1);
const on = (a, b) => beats(combo(h(a)), combo(h(b)));
const total = (g) => [...g.pays.values()].reduce((a, b) => a + b, 0);

test('nhận dạng bộ bài', () => {
  const type = (s) => combo(h(s))?.type ?? null;
  assert.equal(type('3b'), 'single');
  assert.equal(type('3b 3c'), 'pair');
  assert.equal(type('3b 3c 3r'), 'triple');
  assert.equal(type('3b 3c 3r 3t'), 'quad');
  assert.equal(type('3b 4c 5r'), 'run');
  assert.equal(type('Qb Kc Ar'), 'run');
  assert.equal(type('3b 3c 4b 4c 5b 5c'), 'pairs');
  for (const bad of ['3b 4b', 'Kb Ac 2r', 'Ab 2c 3r', '3b 3c 4b 4c', '3b 3c 4b 5b', 'Kb Kc Ab Ac 2b 2c']) assert.equal(type(bad), null, bad);
  assert.equal(combo([]), null);
  assert.equal(combo([1, 1]), null);
});

test('chặn và chặt', () => {
  assert.ok(on('3c', '3r') && !on('3b', '3t'));       // cơ > rô > tép > bích
  assert.ok(on('2b', 'Ac') && on('4b 4t', '3r 3c'));
  assert.ok(!on('4b 5b 6b 7b', '3b 4t 5t'));           // sảnh khác số lá
  assert.ok(on('3b 3c 4b 4c 5b 5c', '2c'));            // 3 đôi thông chặt 1 heo
  assert.ok(!on('3b 3c 4b 4c 5b 5c', '2c 2r'));
  assert.ok(on('3b 3c 3r 3t', '2c 2r') && on('3b 3c 3r 3t', '9b 9c Tb Tc Jb Jc'));
  assert.ok(on('3b 3c 4b 4c 5b 5c 6b 6c', 'Ab Ac Ar At'));
  assert.ok(!on('3b 3c 3r 3t', 'Ac') && !on('3b 3c 3r 3t', '2b 2c 2r'));
});

test('tới trắng và thối', () => {
  assert.equal(whiteWin(h('2b 2t 2c 2r 3b 4b 5b 7b 8b 9b Tb Jb Kb')), 'Tứ quý 2');
  assert.equal(whiteWin(h('3b 4b 5b 6b 7b 8b 9b Tb Jb Qb Kb Ab Ac')), 'Sảnh rồng');
  assert.equal(whiteWin(h('3b 3c 5b 5c 7b 7c 9b 9c Jb Jc Kb Kc 2b')), '6 đôi');
  assert.equal(whiteWin(h('3b 3c 5b 5c 7b 7c 9b 9c Jb Jc Kb Qc 2b')), null);
  assert.equal(rotValue(h('2b 2c 3b')), 3);
  assert.equal(rotValue(h('3b 3c 3r 3t')), 4);
});

test('chặt heo: người bị chặt cuối trả cả phần dồn', () => {
  const g = new TienLen([['a', h('2c 3b 9b')], ['b', h('4b 4t 5b 5t 6b 6t 9t')], ['c', h('8b 8t 8c 8r 9c')]], 'a');
  assert.ok(g.play('a', h('3b')).chop === null);
  assert.ok(g.play('b', h('9t')).error === undefined);
  assert.ok(g.play('c', h('9c')).error === undefined);
  assert.ok(g.play('a', h('2c')).error === undefined);
  assert.equal(g.play('b', h('4b 4t 5b 5t 6b 6t')).chop, '3 đôi thông'); // hết bài, về nhất
  assert.equal(g.play('c', h('8b 8t 8c 8r')).chop, 'tứ quý 8');    // chặt chồng, về nhì → hết ván
  assert.ok(g.over);
  assert.deepEqual(g.ranks, ['b', 'c', 'a']);
  assert.deepEqual([...g.pays.entries()], [['a', -1], ['b', 1 - 5], ['c', 5]]);
});

test('cóng: chưa ra lá nào khi có người về nhất', () => {
  const g = new TienLen([['a', h('3b')], ['b', h('4b 2c')], ['c', h('5b 6b')]], 'a');
  g.play('a', h('3b'));
  assert.ok(g.over);
  assert.deepEqual(g.frozen, ['b', 'c']);
  assert.deepEqual([...g.pays.values()], [8, -5, -3]); // b thối thêm heo cơ
  assert.equal(g.label('b'), 'Cóng, thối');
});

test('nước sai bị từ chối', () => {
  const g = new TienLen([['a', h('3b 4b 7c')], ['b', h('5b 6b 9c')]]);
  assert.ok(g.play('b', h('5b')).error);
  assert.ok(g.play('a', h('4b')).error); // phải có 3 bích
  assert.ok(g.pass('a').error);
  assert.ok(g.play('a', h('5b')).error);
  assert.ok(g.play('a', 'x').error);
});

test('máy đánh 3000 ván: luôn kết thúc, đúng luật, tổng tiền bằng 0', () => {
  for (let n = 0; n < 3000; n++) {
    const deck = [...GAMES.tienlen.deck];
    for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, 2 + (n % 5));
    const g = new TienLen(ids.map((id) => [id, deck.splice(0, dealSize(ids.length))]));
    let steps = 0;
    while (!g.over) {
      assert.ok(++steps < 400, 'ván không kết thúc');
      const id = g.turn, hand = g.hands.get(id);
      const cards = suggest(hand, g.trick?.cards, g.must, n % 2 === 0);
      const r = cards ? g.play(id, cards) : g.pass(id);
      assert.equal(r.error, undefined);
    }
    assert.equal(total(g), 0);
    if (!g.white) assert.equal(g.ranks.length + g.frozen.length, g.order.length);
    assert.ok(g.order.every((id) => g.label(id)));
  }
});

test('6 người: ăn thua theo thứ tự về, tên hạng đủ', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  // mỗi người còn 2 lá lẻ: vòng đầu ai cũng ra một lá, rồi lần lượt về từ f
  const g = new TienLen(ids.map((id, i) => [id, h(`${3 + i}b ${3 + i}r`)]), 'a');
  ids.forEach((id, i) => assert.equal(g.play(id, h(`${3 + i}b`)).error, undefined));
  while (!g.over) { const id = g.turn; assert.equal((g.trick ? g.pass(id) : g.play(id, g.hands.get(id))).error, undefined); }
  assert.deepEqual(g.ranks.map((id) => g.pays.get(id)), [3, 2, 1, -1, -2, -3]);
  assert.deepEqual(g.ranks.map((id) => g.label(id)), ['Nhất', 'Nhì', 'Ba', 'Tư', 'Năm', 'Bét']);
});

test('gợi ý không bao giờ bỏ lượt khi được đánh trước', () => {
  assert.ok(suggest(h('2c'), null));
  assert.equal(moves(h('3b 4b'), h('2c')).length, 0);
});

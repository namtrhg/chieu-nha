import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TyPhu, CELLS, CARDS, WARD, START_CASH, SALARY, BAIL, ROUNDS, buildCost, rentOf, botMove } from '../shared/typhu.js';

/** Xúc xắc và bài xếp sẵn: dice(2, 3) gieo ra hai và ba, card(deck, chữ) rút đúng lá đó. */
function table(n = 2) {
  const queue = [];
  const game = new TyPhu(['a', 'b', 'c', 'd'].slice(0, n), (max) => { assert.ok(queue.length, 'hết số xếp sẵn'); const v = queue.shift(); assert.ok(v < max); return v; });
  const dice = (x, y) => queue.push(x - 1, y - 1);
  const card = (deck, find) => queue.push(CARDS[deck].findIndex((c) => c.text.includes(find)));
  return { game, dice, card };
}
const money = (game) => game.order.reduce((s, id) => s + game.cash.get(id), 0);

test('bàn cờ: 28 ô, bốn góc, 16 quán chia 8 nhóm, mỗi nhóm hai quán', () => {
  assert.equal(CELLS.length, 28);
  assert.deepEqual([0, 7, 14, 21].map((i) => CELLS[i].type), ['start', 'ward', 'yard', 'gotoward']);
  const streets = CELLS.filter((c) => c.type === 'street');
  assert.equal(streets.length, 16);
  for (let g = 0; g < 8; g++) assert.equal(streets.filter((c) => c.group === g).length, 2);
});

test('gieo, mua, người sau ghé trả tiền', () => {
  const { game, dice } = table();
  dice(2, 3); assert.ok(game.roll('a'));
  assert.equal(game.pos.get('a'), 5);
  assert.equal(game.step, 'buy');
  assert.equal(game.roll('a'), false, 'đang chờ mua thì chưa gieo tiếp');
  assert.ok(game.buy('a'));
  assert.equal(game.cash.get('a'), START_CASH - 100);
  assert.equal(game.turn, 'b');
  dice(2, 3); game.roll('b');
  assert.equal(game.cash.get('b'), START_CASH - 10);
  assert.equal(game.cash.get('a'), START_CASH - 90);
  assert.equal(game.turn, 'a');
  assert.equal(game.round, 2);
});

test('không phải lượt mình thì không làm gì được', () => {
  const { game } = table();
  assert.equal(game.roll('b'), false);
  assert.equal(game.buy('b'), false);
  assert.equal(game.build('b', 1), false);
  assert.equal(game.bail('b'), false);
});

test('trọn nhóm thì tiền ghé gấp đôi, cơi tầng thì tăng mạnh, mỗi lượt một tầng', () => {
  const { game, dice } = table();
  game.owner[5] = 'a';
  assert.equal(rentOf(game.owner, game.level, 5), 10);
  assert.equal(game.canBuild('a', 5), false, 'chưa trọn nhóm');
  game.owner[6] = 'a';
  assert.equal(rentOf(game.owner, game.level, 5), 20);
  assert.ok(game.build('a', 5));
  assert.equal(rentOf(game.owner, game.level, 5), 50);
  assert.equal(game.cash.get('a'), START_CASH - buildCost(5));
  assert.equal(game.build('a', 6), false, 'lượt này cơi rồi');
  dice(1, 2); game.roll('a'); game.skip('a');
  dice(1, 2); game.roll('b'); game.skip('b');
  assert.ok(game.build('a', 6));
});

test('hai bến cùng chủ thì thu nhiều hơn', () => {
  const { game } = table();
  game.owner[9] = 'a';
  assert.equal(rentOf(game.owner, game.level, 9), 40);
  game.owner[23] = 'a';
  assert.equal(rentOf(game.owner, game.level, 9), 120);
});

test('gieo đôi được gieo tiếp, đôi ba lần liền thì lên phường', () => {
  const { game, dice } = table();
  game.pos.set('a', 4);
  dice(2, 2); game.roll('a'); // ô 8
  game.skip('a');
  assert.equal(game.turn, 'a');
  dice(1, 1); game.roll('a'); // ô 10
  game.skip('a');
  assert.equal(game.turn, 'a');
  dice(3, 3); game.roll('a');
  assert.equal(game.pos.get('a'), WARD);
  assert.ok(game.jail.has('a'));
  assert.equal(game.turn, 'b');
});

test('đi qua cổng làng thì lãnh tiền, tiền phạt dồn sân đình ai ghé thì hốt', () => {
  const { game, dice } = table();
  game.pos.set('a', 26);
  dice(2, 4); game.roll('a'); // tới ô 4: tiền điện
  assert.equal(game.cash.get('a'), START_CASH + SALARY - 100);
  assert.equal(game.pot, 100);
  game.pos.set('b', 9);
  dice(2, 3); game.roll('b'); // tới ô 14
  assert.equal(game.cash.get('b'), START_CASH + 100);
  assert.equal(game.pot, 0);
});

test('lên phường: gieo trượt hai lần, lần ba nộp phạt rồi đi', () => {
  const { game, dice } = table();
  game.pos.set('a', 19);
  dice(1, 1); game.roll('a'); // ô 21: lên phường, đôi cũng không được gieo tiếp
  assert.equal(game.pos.get('a'), WARD);
  assert.equal(game.turn, 'b');
  for (let i = 0; i < 2; i++) {
    game.turn = 'a';
    dice(1, 2); game.roll('a');
    assert.equal(game.pos.get('a'), WARD);
    assert.equal(game.turn, 'b');
  }
  game.turn = 'a';
  dice(1, 2); game.roll('a');
  assert.equal(game.pos.get('a'), 10);
  assert.equal(game.cash.get('a'), START_CASH - BAIL);
  assert.equal(game.jail.has('a'), false);
});

test('đóng phạt trước rồi gieo, hoặc gieo đôi thì ra khỏi tốn tiền', () => {
  const { game, dice } = table();
  game.pos.set('a', WARD); game.jail.set('a', 0);
  assert.ok(game.bail('a'));
  assert.equal(game.cash.get('a'), START_CASH - BAIL);
  dice(1, 2); game.roll('a');
  assert.equal(game.pos.get('a'), 10);

  game.pos.set('b', WARD); game.jail.set('b', 0); game.turn = 'b'; game.step = 'roll';
  dice(1, 1); game.roll('b');
  assert.equal(game.pos.get('b'), 9);
  assert.equal(game.cash.get('b'), START_CASH);
  if (game.step === 'buy') game.skip('b');
  assert.equal(game.turn, 'a', 'vừa ra phường thì không gieo tiếp');
});

test('thiếu tiền thì bán tầng rồi bán quán nửa giá; vẫn thiếu thì phá sản, trả hết cho chủ quán', () => {
  const { game, dice } = table(3);
  game.owner[26] = game.owner[27] = 'a';
  game.level[27] = 3;
  game.owner[1] = 'b';
  game.cash.set('b', 100);
  game.turn = 'b';
  game.pos.set('b', 24);
  dice(1, 2); game.roll('b');
  assert.deepEqual(game.out, ['b']);
  assert.equal(game.owner[1], null);
  assert.equal(game.cash.get('b'), 0);
  assert.equal(game.cash.get('a'), START_CASH + 100 + 30, 'được cả tiền mặt lẫn tiền bán quán');
  assert.equal(game.turn, 'c');
  assert.equal(game.over, false);
});

test('chỉ còn một người thì xong ván', () => {
  const { game } = table(2);
  game.quit('a');
  assert.ok(game.over);
  assert.deepEqual(game.ranks(), ['b', 'a']);
});

test('người đang tới lượt bỏ ván thì qua lượt, quán trả về cho làng', () => {
  const { game, dice } = table(3);
  dice(2, 3); game.roll('a'); game.buy('a');
  game.turn = 'a'; game.step = 'roll';
  game.quit('a');
  assert.equal(game.owner[5], null);
  assert.equal(game.turn, 'b');
  assert.equal(game.over, false);
});

test(`hết ${ROUNDS} vòng thì so gia tài`, () => {
  const { game } = table(2);
  game.owner[27] = 'b';
  game.round = ROUNDS; game.turn = 'b';
  game.endTurn();
  assert.ok(game.over);
  assert.equal(game.ranks()[0], 'b');
  assert.equal(game.roll('a'), false);
});

test('lá bài: tiến lùi, chạy về cổng, mỗi người mừng tiền', () => {
  let t = table(3);
  t.dice(1, 1); t.card('tin', 'lùi 3'); t.game.roll('a'); // ô 2 lùi về ô 27
  assert.equal(t.game.pos.get('a'), 27);
  assert.equal(t.game.cash.get('a'), START_CASH, 'đi lùi qua cổng không được lãnh');
  assert.equal(t.game.step, 'buy');

  t = table(3);
  t.dice(1, 1); t.card('tin', 'cổng làng'); t.game.roll('a');
  assert.equal(t.game.pos.get('a'), 0);
  assert.equal(t.game.cash.get('a'), START_CASH + SALARY);
  assert.equal(t.game.turn, 'a', 'gieo đôi nên còn gieo tiếp');

  t = table(3);
  t.game.pos.set('a', 8);
  t.dice(1, 2); t.card('hui', 'Sinh nhật'); t.game.roll('a');
  assert.equal(t.game.cash.get('a'), START_CASH + 60);
  assert.equal(money(t.game), START_CASH * 3);
});

test('máy tự chơi trăm ván không kẹt, tiền không âm, lần nào cũng tới hồi kết', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (let k = 0; k < 100; k++) {
    const game = new TyPhu(['a', 'b', 'c', 'd', 'e', 'f'].slice(0, 2 + (k % 5)), rnd);
    let steps = 0;
    while (!game.over) {
      assert.ok(++steps < 2000, 'ván không chịu kết thúc');
      const m = botMove(game), id = game.turn;
      assert.ok(game[m.a](id, m.cell), `nước ${m.a} bị từ chối`);
      for (const q of game.order) assert.ok(game.cash.get(q) >= 0);
      game.owner.forEach((who) => assert.ok(who == null || game.alive(who)));
    }
    assert.equal(game.ranks().length, game.order.length);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createGame } from '../server.js';
import { Room, DEFAULT_TIMES } from '../room.js';
import { BRIBE, THUG, HEAT, PANDA, TABLE_FAR, WALK_FAR, WALK_NEAR, facesAt, grandHand, kindly, pandaResult, throwsAt, penClamp, penPoint, toPen } from '../shared/fun.js';
import { isFull } from '../shared/rules.js';
import { payout } from '../shared/baucua.js';
import { TienLen, tlSort } from '../shared/tienlen.js';

const times = { bet: 400, peek: 600, play: 600, dealer: 600, turn: 300, shake: 400, door: 100, deal: 10, result: 150, grace: 150, bye: 60, keep: 400, botBet: [5, 20], botShow: [10, 40], gossip: 5, botAct: [3, 10], botFun: [5, 20], toss: 120, gang: 1000, gangRest: 60000, emote: 120, jump: 200, kick: 150, zap: 150, face: 400, undo: 60, rebet: 200, check: 50, jail: 300 };
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const isFace = ([id, pic, text] = [], who, mood) => assert.ok(id === who && PANDA[mood].some((f) => f[0] === pic && f[1] === text), `cần ${mood}, có ${text}`);

async function client(url, join) {
  const ws = new WebSocket(url);
  await once(ws, 'open');
  const c = { ws, log: [], state: null, send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    c.log.push(m);
    if (m.t === 'state') c.state = m;
    if (m.t === 'book') c.book = m;
    if (m.t === 'joined') Object.assign(c, { code: m.code, token: m.token });
  });
  c.until = async (fn) => {
    for (let i = 0; i < 800; i++) { if (fn(c)) return; await new Promise((r) => setTimeout(r, 10)); }
    throw new Error('hết giờ chờ: ' + fn);
  };
  c.send(join);
  return c;
}
async function setup(t) {
  const g = createGame({ times });
  g.server.listen(0);
  await once(g.server, 'listening');
  t.after(() => { for (const r of [...g.rooms.values()]) r.destroy(); g.wss.clients.forEach((w) => w.terminate()); g.server.close(); });
  return { g, port: g.server.address().port, url: `ws://localhost:${g.server.address().port}` };
}

test('hai người chơi trọn ván, bài đối thủ được giấu', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code.toLowerCase(), name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'betting');
  for (const c of [a, b]) c.send({ t: 'bet', amount: 50000 });
  await a.until((c) => c.state.phase === 'peek');
  await b.until((c) => c.state.phase === 'peek');
  for (const c of [a, b]) {
    for (const p of c.state.players) p.id === c.state.me ? assert.equal(p.hands[0].cards.length, 3) : assert.equal(p.hands[0].cards, null);
  }
  a.send({ t: 'show' }); b.send({ t: 'show' });
  await a.until((c) => c.state.phase === 'result');
  await a.until((c) => c.book.rows.length === 2);
  assert.equal(sum(a.book.rows.map((r) => r.net)), 0);
  assert.equal(a.book.history.length, 1);
  assert.ok(a.state.players.every((p) => p.hands[0].cards && p.hands[0].label));
  const r = a.state.round;
  await a.until((c) => c.state.phase === 'betting' && c.state.round === r + 1);
});

test('mất mạng rồi vào lại giữ nguyên chỗ; hết hạn thì bị xoá', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const id = a.state.me;
  a.ws.terminate();
  const a2 = await client(url, { t: 'resume', code: a.code, token: a.token });
  await a2.until((c) => c.state);
  assert.equal(a2.state.me, id);
  a2.ws.terminate();
  await a2.until(() => g.rooms.size === 0);
});

test('người mất kết nối bị gỡ khỏi bàn, quay lại vẫn đúng người đúng sổ', async (t) => {
  const { g, url, port } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', open: true, name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  const id = b.state.me, room = g.rooms.get(a.code);
  room.book.set(id, { id, name: 'Bình', bot: false, net: 70000, wins: 1, losses: 0, streak: 1 });
  b.ws.terminate();
  await a.until((c) => c.state.players.some((p) => !p.online));
  assert.equal((await (await fetch(`http://localhost:${port}/rooms`)).json())[0].people, 1, 'sảnh chỉ đếm người còn kết nối');
  await a.until((c) => c.state.players.length === 1);
  const b2 = await client(url, { t: 'resume', code: a.code, token: b.token });
  await b2.until((c) => c.state?.players.length === 2);
  assert.equal(b2.state.me, id);
  assert.equal(b2.state.players.find((p) => p.id === id).net, 70000);
  // tự bấm rời bàn thì thôi, không vào lại bằng thẻ cũ
  b2.send({ t: 'leave' });
  await a.until((c) => c.state.players.length === 1);
  const b3 = await client(url, { t: 'resume', code: a.code, token: b.token });
  await b3.until((c) => c.log.some((m) => m.t === 'error' && m.gone));
});

test('đóng tab thì gỡ nhanh; cả bàn cùng rớt thì bàn còn đó nhưng không ai bị xếp vào', async (t) => {
  const { g, url } = await setup(t);
  g.rooms.clear();
  const a = await client(url, { t: 'join', mode: 'create', open: true, name: 'An' });
  await a.until((c) => c.code);
  const room = g.rooms.get(a.code);
  Object.assign(room.times, { grace: 5000 });
  t.after(() => { room.times.grace = 150; });
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  b.ws.close(1001);
  await a.until((c) => c.state.players.length === 1);
  a.ws.close(1001);
  await a.until(() => !room.host.ws);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(room.players.length, 1, 'chưa hết hạn giữ bàn');
  const c = await client(url, { t: 'join', mode: 'quick', name: 'Cúc' });
  await c.until((x) => x.code);
  assert.notEqual(c.code, a.code);
  await c.until(() => !g.rooms.has(a.code));
});

test('rớt giữa ván bị gỡ rồi quay lại trước khi hết ván thì cầm lại bài cũ', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'betting');
  for (const c of [a, b]) c.send({ t: 'bet', amount: 50000 });
  await b.until((c) => c.state.phase === 'peek');
  const hand = b.state.players.find((p) => p.id === b.state.me).hands[0].cards;
  b.ws.close(1001);
  await a.until((c) => c.state.players.some((p) => p.left));
  const b2 = await client(url, { t: 'resume', code: a.code, token: b.token });
  await b2.until((c) => c.state);
  const me = b2.state.players.find((p) => p.id === b.state.me);
  assert.deepEqual([me.left, me.online, me.hands[0].cards], [false, true, hand]);
  assert.equal(g.rooms.get(a.code).players.length, 2);
});

test('chơi với máy nhiều ván, người thoát giữa ván không làm kẹt bàn', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((c) => c.code);
  for (let i = 0; i < 11; i++) a.send({ t: 'addBot' });
  await a.until((c) => c.state.players.length === 12);
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'peek');
  b.send({ t: 'leave' });
  for (let r = 0; r < 3; r++) {
    await a.until((c) => c.state.phase === 'betting');
    a.send({ t: 'bet', amount: 10000 });
    await a.until((c) => c.state.phase !== 'betting');
  }
  assert.equal(a.state.players.length, 11);
});

test('xì dách: chơi nhiều ván, giấu bài, sổ luôn cân bằng 0', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An', game: 'xidach' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  for (let i = 0; i < 3; i++) a.send({ t: 'addBot' });
  await a.until((c) => c.state.players.length === 5);
  assert.equal(a.state.game, 'xidach');
  // mỗi khi trạng thái đổi: An tự chơi, Bình để hết giờ; đồng thời kiểm tra không lộ bài
  const seen = new Set();
  a.ws.on('message', () => {
    const s = a.state, me = s.players.find((p) => p.id === s.me);
    seen.add(s.phase);
    for (const p of s.players) if (p !== me) for (const h of p.hands) if (!h.shown) assert.equal(h.cards, null);
    if (s.phase === 'betting' && !me.bet) a.send({ t: 'bet', amount: 30000, doors: 3 });
    if (s.phase === 'play') for (const hand of [0, 1, 2]) a.send({ t: 'stand', hand });
    if (s.phase === 'dealer' && s.bankerId === s.me) for (const p of s.players) for (const hand of [0, 1, 2]) a.send({ t: 'check', id: p.id, hand });
  });
  b.ws.on('message', () => { if (b.state?.phase === 'betting') b.send({ t: 'bet', amount: 20000 }); });
  a.send({ t: 'start' });
  await a.until((c) => (c.book?.history.length ?? 0) >= 2);
  assert.ok(seen.has('play'));
  for (const h of a.book.history) assert.equal(sum(Object.values(h.deltas)), 0);
  assert.equal(sum(a.book.rows.map((r) => r.net)), 0);
});

// bàn xì dách đang tới lượt cái, bài và chồng bài định sẵn
function dealerTable(t, { bot = false, boss, others, deck, times: own = DEFAULT_TIMES }) {
  const room = new Room('TEST', { game: 'xidach', times: own, onEmpty() {} });
  t.after(() => room.destroy());
  const ws = () => ({ readyState: 0, close() {} });
  const cai = room.add({ name: 'cai', bot, ws: bot ? null : ws() });
  const con = others.map((_, i) => room.add({ name: `con${i}`, ws: ws() }));
  const tay = (cards) => ({ cards, done: true, shown: false, checked: false, delta: 0 });
  room.bankerId = cai.id;
  cai.inRound = true; cai.hands = [tay(boss)];
  con.forEach((p, i) => Object.assign(p, { inRound: true, bet: 10000, hands: others[i].map(tay) }));
  room.deck = deck;
  room.phase = 'play';
  return { room, cai, con };
}

test('xì dách: cái quắc hay đủ 5 lá vẫn mở từng người, không rút thêm được', (t) => {
  const quac = dealerTable(t, { boss: [9, 5], others: [[[9 + 13, 7]], [[9 + 26, 8]]], deck: [2, 10] }); // 16, rút J
  quac.room.endPlay();
  quac.room.hit(quac.cai);
  quac.room.hit(quac.cai);
  assert.equal(quac.cai.hands[0].cards.length, 3);
  assert.equal(quac.room.phase, 'dealer');
  quac.room.checkOne(quac.cai, quac.con[1].id, 0);
  assert.deepEqual(quac.con.map((p) => [p.hands[0].shown, p.delta]), [[false, 0], [true, 10000]]);
  quac.room.checkOne(quac.cai, quac.con[0].id, 0);
  assert.equal(quac.room.phase, 'result');

  const nam = dealerTable(t, { boss: [1, 14, 27, 2], others: [[[9, 7]], [[22, 8]]], deck: [15, 40] }); // 2 2 2 3 2: ngũ linh 11
  nam.room.endPlay();
  nam.room.checkOne(nam.cai, nam.con[0].id, 0);
  assert.equal(nam.con[0].hands[0].checked, false); // 9 điểm, chưa đủ 15
  nam.room.hit(nam.cai);
  nam.room.hit(nam.cai);
  assert.equal(nam.cai.hands[0].cards.length, 5);
  nam.room.checkOne(nam.cai, nam.con[0].id, 0);
  assert.equal(nam.con[0].delta, -20000);
  nam.room.autoDealer(); // hết giờ: không rút lá thứ sáu
  assert.equal(nam.cai.hands[0].cards.length, 5);
  assert.equal(nam.room.phase, 'result');
});

// bàn xì dách đang rút: ngồi theo thứ tự [cái, người rút, người xem], ghi lại mọi tin từng người nhận
function drawTable(t, cards, deck, more = {}) {
  const room = new Room('TEST', { game: 'xidach', times: DEFAULT_TIMES, onEmpty() {}, ...more });
  t.after(() => room.destroy());
  const logs = [[], [], []];
  const [cai, rut, xem] = ['cai', 'rut', 'xem'].map((id, i) => room.add({
    id, token: id, name: id, bot: more.bot === id, ws: more.bot === id ? null : { readyState: 1, close() {}, send: (m) => logs[i].push({ ...JSON.parse(m), left: 0 }) },
  }));
  const tay = (c) => ({ cards: [...c], done: false, shown: false, checked: false, against: null, delta: 0 });
  room.bankerId = cai.id;
  for (const p of [cai, rut, xem]) Object.assign(p, { inRound: true, bet: p === cai ? 0 : 10000, hands: [tay(p === rut ? cards : [9, 6])] });
  room.deck = [...deck];
  room.phase = 'play';
  logs.forEach((l) => l.splice(0));
  return { room, cai, rut, xem, logs, hand: rut.hands[0] };
}

test('xì dách: vừa quắc, đúng 21 hay rút an toàn thì máy người khác nhận y hệt nhau', (t) => {
  // cùng cầm 12, cùng rút một lá rồi úp: 22, 21, 17
  const [quac, du, an] = [[9 + 13], [8 + 13], [4 + 13]].map((deck) => {
    const x = drawTable(t, [9, 1], deck);
    x.room.hit(x.rut);
    x.after = structuredClone(x.logs);
    assert.deepEqual([x.hand.cards.length, x.hand.done], [3, false], 'phải để chủ bài tự úp');
    x.room.stand(x.rut);
    assert.equal(x.hand.done, true);
    return x;
  });
  assert.deepEqual([quac, du, an].map((x) => x.room.eval(x.hand).label), ['Quắc 22', '21 điểm', '17 điểm']);
  for (const x of [quac, du]) for (const i of [0, 2]) {
    assert.ok(x.after[i].length);
    assert.deepEqual(x.after[i], an.after[i], 'ngay sau khi rút');
    assert.deepEqual(x.logs[i], an.logs[i], 'sau khi úp');
  }
  assert.notDeepEqual(quac.after[1], an.after[1]); // chính chủ thì phải biết
  assert.ok(!JSON.stringify([quac.logs[0], quac.logs[2]]).includes('Quắc'));
});

test('xì dách: hết được rút thì bấm rút không ăn thua, bấm úp hay hết giờ mới xong', (t) => {
  const quac = drawTable(t, [9, 1], [3, 9 + 13]);
  quac.room.hit(quac.rut);
  const n = quac.logs[2].length;
  quac.room.hit(quac.rut); // đã quắc: không thêm lá, cũng không báo gì cho ai
  assert.deepEqual([quac.hand.cards.length, quac.logs[2].length], [3, n]);
  quac.room.endPlay();     // hết giờ
  assert.deepEqual([quac.hand.cards.length, quac.hand.done, quac.room.phase], [3, true, 'dealer']);

  const nam = drawTable(t, [0, 13, 1, 14], [7, 26]); // át át 2 2 rồi át: 5 lá mới 7 điểm
  nam.room.stand(nam.rut);
  assert.equal(nam.hand.done, false, 'chưa đủ tuổi mà còn rút được thì chưa cho úp');
  nam.room.hit(nam.rut);
  nam.room.hit(nam.rut);
  assert.deepEqual([nam.hand.cards.length, nam.hand.done], [5, false]);
  nam.room.stand(nam.rut);
  assert.equal(nam.hand.done, true);

  const du = drawTable(t, [9, 8], [5, 1 + 13]); // 19, liều rút trúng 2 thành 21, tham rút nữa thì quắc
  du.room.hit(du.rut);
  assert.equal(du.hand.done, false);
  du.room.hit(du.rut);
  assert.equal(du.room.eval(du.hand).label, 'Quắc 27');

  const quen = drawTable(t, [9, 1], [4, 3]); // 12, quên luôn: máy rút giùm tới khi đủ 16 rồi úp
  quen.room.endPlay();
  assert.deepEqual([quen.room.eval(quen.hand).label, quen.hand.done], ['16 điểm', true]);
});

test('xì dách: máy quắc cũng úp chậm một nhịp như lúc rút an toàn', async (t) => {
  for (const deck of [[9 + 13], [4 + 13]]) {
    const x = drawTable(t, [9, 1], deck, { bot: 'rut', times: { ...DEFAULT_TIMES, botAct: [5, 10] } });
    x.room.botPlay(x.rut);
    for (let i = 0; i < 200 && !x.hand.done; i++) await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(x.logs[2].map((m) => m.players[1].hands[0]).map((h) => [h.count, h.done]), [[3, false], [3, true]]);
  }
});

test('xì dách: máy làm cái cũng mở bài từng người một', async (t) => {
  const { room, con } = dealerTable(t, { bot: true, boss: [9, 9 + 13], others: [[[9 + 26, 7], [6, 8]], [[9 + 39, 8]], [[7 + 13, 8 + 13]]], deck: [], times: { ...times, dealer: 5000, result: 5000 } });
  const seen = [], old = room.broadcast;
  room.broadcast = function () { seen.push(con.filter((p) => p.hands.every((h) => h.checked)).length); return old.call(this); };
  room.endPlay();
  for (let i = 0; i < 300 && room.phase === 'dealer'; i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(room.phase, 'result');
  assert.deepEqual([...new Set(seen)], [0, 1, 2, 3]);
});

test('xì dách: cái xét từng nhà rồi rút tiếp, tiền đã xét không đổi', () => {
  const room = new Room('TEST', { game: 'xidach', times: DEFAULT_TIMES, onEmpty() {} });
  const [cai, x, y] = ['cai', 'x', 'y'].map((name) => room.add({ name, ws: { readyState: 0, close() {} } }));
  room.bankerId = cai.id;
  for (const p of [cai, x, y]) p.inRound = true;
  x.bet = y.bet = 10000;
  const tay = (...cards) => ({ cards, done: true, shown: false, checked: false, delta: 0 });
  cai.hands = [tay(9, 4)]; // 10 + 5 = 15
  x.hands = [tay(9 + 13, 5), tay(9, 6)]; // 16 và 17
  y.hands = [tay(9 + 26, 9 + 39)]; // 20
  room.deck = [5 + 13]; // lá 6 → cái 21
  room.phase = 'play';
  room.endPlay();
  assert.equal(room.phase, 'dealer');
  for (const bad of ['length', -1, 2, null, 0.5]) room.checkOne(cai, x.id, bad);
  assert.equal(x.delta, 0);
  room.checkOne(cai, x.id, 0);
  assert.equal(x.delta, 10000);
  assert.equal(room.phase, 'dealer');
  room.hit(cai);
  room.stand(cai); // không còn lối xét cả bàn một lượt
  assert.equal(room.phase, 'dealer');
  room.checkOne(cai, y.id, 0);
  assert.equal(room.phase, 'dealer');
  assert.equal(x.hands[1].shown, false);
  room.checkOne(cai, x.id, 1);
  assert.equal(room.phase, 'result');
  assert.deepEqual([x.hands.map((h) => h.delta), y.delta, cai.delta], [[10000, -10000], -10000, 10000]);
  room.destroy();
});

test('3 cây: đủ 12 người thì chia vừa hết 36 lá, người thứ 13 không vào được', () => {
  const room = new Room('TEST', { times: DEFAULT_TIMES, onEmpty() {} });
  room.add({ name: 'An', ws: { readyState: 0, close() {} } });
  for (let i = 0; i < 11; i++) room.addBot();
  assert.equal(new Set(room.players.map((p) => p.look)).size, 12);
  assert.equal(new Set(room.players.map((p) => p.name)).size, 12);
  assert.equal(room.add({ name: 'Dư' }), null);
  room.newRound();
  room.players.forEach((p) => room.bet(p, 10000));
  room.deal();
  assert.equal(new Set(room.players.flatMap((p) => p.hands[0].cards)).size, 36);
  room.destroy();
});

test('xì dách: 12 người đặt đủ 3 cửa vẫn đủ bài, chỉ số cửa bậy không làm gì', () => {
  const room = new Room('TEST', { game: 'xidach', times: DEFAULT_TIMES, onEmpty() {} });
  for (let i = 0; i < 12; i++) room.add({ name: `n${i}`, ws: { readyState: 0, close() {} } });
  for (let n = 0; n < 40; n++) {
    room.newRound();
    const con = room.players.filter((p) => p.id !== room.bankerId);
    con.forEach((p) => room.bet(p, 10000, 3));
    room.deal(); // khỏi đợi mấy giây cho đổi cược
    if (room.phase === 'result') continue; // cái có xì dách
    assert.ok(con.every((p) => p.hands.length === 3));
    for (const bad of ['length', -1, 9, {}]) { room.hit(con[0], bad); room.stand(con[0], bad); }
    con.forEach((p) => p.hands.forEach((h, k) => {
      while (!h.done && !isFull(h.cards)) room.hit(p, k); // rút tới khi hết được rút
      room.stand(p, k);
    }));
    if (room.phase === 'dealer') room.autoDealer();
    assert.equal(room.phase, 'result');
    assert.ok(room.players.every((p) => p.hands.every((h) => h.cards.every(Number.isInteger))));
    assert.equal(sum(room.players.map((p) => p.delta)), 0);
  }
  room.destroy();
});

test('tiến lên: người và máy chơi qua mạng, giấu bài, sổ cân bằng 0', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An', game: 'tienlen' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.code);
  for (let i = 0; i < 3; i++) a.send({ t: 'addBot' });
  a.send({ t: 'setStake', amount: 50000 });
  await a.until((c) => c.state.players.length === 5 && c.state.stake === 50000);
  a.ws.on('message', () => {
    const s = a.state, me = s.players.find((p) => p.id === s.me);
    for (const p of s.players) if (p !== me) for (const h of p.hands) if (!h.shown) assert.equal(h.cards, null);
    if (s.phase === 'betting' && !me.bet) { a.send({ t: 'bet', amount: 10000 }); a.send({ t: 'bet', amount: 50000 }); }
    if (s.phase === 'turn' && s.tl.turn === s.me) {
      for (const cards of ['x', null, [99], [me.hands[0].cards[0], me.hands[0].cards[0]]]) a.send({ t: 'play', cards });
      a.send(s.tl.trick ? { t: 'pass' } : { t: 'play', cards: [me.hands[0].cards[0]] });
    }
  });
  b.ws.on('message', () => { if (b.state?.phase === 'betting') b.send({ t: 'bet', amount: 50000 }); });
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'turn');
  assert.equal(a.state.players.filter((p) => p.inRound).length, 5);
  const dealt = a.state.players.find((p) => p.id === a.state.me).hands[0].cards;
  assert.deepEqual(dealt, tlSort(dealt), 'bài chia về phải xếp sẵn');
  b.send({ t: 'leave' });
  for (let i = 0; i < 6 && !((a.book?.history.length ?? 0) >= 2); i++) await a.until((c) => (c.book?.history.length ?? 0) >= 2).catch(() => {});
  assert.ok(a.book.history.length >= 2);
  for (const h of a.book.history) {
    assert.equal(sum(Object.values(h.deltas)), 0);
    assert.ok(Object.values(h.deltas).every((d) => d % 50000 === 0));
  }
});

test('tiến lên: quá 6 người thì ngồi luân phiên', () => {
  const room = new Room('TEST', { game: 'tienlen', times: DEFAULT_TIMES, onEmpty() {} });
  for (let i = 0; i < 9; i++) room.add({ name: `n${i}`, ws: { readyState: 0, close() {} } });
  room.newRound();
  const first = room.active.map((p) => p.id);
  assert.equal(first.length, 6);
  room.newRound();
  assert.ok(room.players.filter((p) => !first.includes(p.id)).every((p) => p.inRound));
  room.destroy();
});

test('tiến lên: chia theo số người, không trùng lá', () => {
  for (const [n, size] of [[2, 13], [4, 13], [5, 10], [6, 8]]) {
    const room = new Room('TEST', { game: 'tienlen', times: DEFAULT_TIMES, onEmpty() {} });
    for (let i = 0; i < n; i++) room.add({ name: `n${i}`, ws: { readyState: 0, close() {} } });
    room.newRound();
    for (const p of room.active) room.bet(p, room.stake);
    const hands = room.active.map((p) => p.hands[0].cards);
    assert.deepEqual(hands.map((c) => c.length), Array(n).fill(size));
    assert.equal(new Set(hands.flat()).size, n * size);
    room.destroy();
  }
});

test('tiến lên: chặt xong mà vòng đóng ngay vẫn báo được, có kèm tiếng', (t) => {
  const room = new Room('TEST', { game: 'tienlen', times: DEFAULT_TIMES, onEmpty() {} });
  t.after(() => room.destroy());
  const got = [];
  for (const name of 'ABC') room.add({ name, ws: { readyState: 1, send: (m) => got.push(JSON.parse(m)), close() {} } });
  const [a, b, c] = room.players;
  const quad = [5, 18, 31, 44]; // tứ quý 6
  room.tl = new TienLen([[a.id, [1]], [b.id, [3, 4]], [c.id, [...quad, 8]]], a.id);
  [b, c].forEach((p) => room.tl.moved.add(p.id));
  room.phase = 'turn';
  for (const p of room.players) Object.assign(p, { inRound: true, bet: 10000, hands: [{ cards: room.tl.hands.get(p.id) }] });
  room.play(a, [1]); // ra heo, về nhất
  room.pass(b);
  room.play(c, quad);
  assert.equal(room.tl.trick, null);
  assert.equal(room.tl.turn, c.id);
  assert.deepEqual(got.findLast((m) => m.t === 'notice'), { t: 'notice', text: 'C chặt bằng tứ quý 6!', fx: 'chop', say: true });
  const faces = got.filter((m) => m.t === 'panda').slice(-3); // ba máy, mỗi máy một tin
  for (const m of faces) isFace(m.list[0], c.id, 'chat');
  assert.deepEqual(faces, Array(3).fill(faces[0]));
});

test('đổi cược: rút lại được tới khi chia bài, cả bàn đặt xong thì chờ một chút', async (t) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ws = () => ({ readyState: 0, close() {} });
  const room = new Room('TEST', { game: 'xidach', times, onEmpty() {} });
  t.after(() => room.destroy());
  for (const name of ['a', 'b', 'c']) room.add({ name, ws: ws() });
  room.start();
  const cai = room.banker, [x, y] = room.players.filter((p) => p !== cai);
  room.bet(x, 50000, 3);
  room.bet(y, 10000);
  assert.ok(room.soon);
  assert.equal(room.phase, 'betting');
  room.unbet(cai); // cái không có cược để đổi
  assert.ok(room.soon);
  room.unbet(x);
  assert.deepEqual([x.bet, x.doors, room.soon], [0, 1, null]);
  await wait(100); // quá giờ chờ cũ mà vẫn chưa chia
  assert.equal(room.phase, 'betting');
  room.bet(x, 20000, 2);
  assert.ok(room.soon);
  await wait(100);
  assert.ok(['play', 'result'].includes(room.phase), room.phase); // cái được chia xì dách thì có kết quả ngay
  assert.deepEqual([x.bet, x.hands.length], [20000, 2]);
  room.unbet(x); // chia rồi thì thôi
  assert.equal(x.bet, 20000);
});

test('đổi cược sát giờ: được thêm giờ đúng một lần', (t) => {
  const room = new Room('TEST', { game: 'bacay', times: DEFAULT_TIMES, onEmpty() {} });
  t.after(() => room.destroy());
  for (const name of ['a', 'b', 'c']) room.add({ name, ws: { readyState: 0, close() {} } });
  room.start();
  const x = room.players.find((p) => p !== room.banker);
  const left = () => room.deadline - Date.now();
  room.bet(x, 50000);
  room.dealIn(1000, room.total);
  room.unbet(x);
  assert.ok(left() > 9000);
  room.bet(x, 50000);
  room.dealIn(1000, room.total);
  room.unbet(x);
  assert.ok(left() <= 1000);
});

test('không đặt cược thì nghỉ ván, không bị ghi sổ', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((c) => c.code);
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'betting');
  await a.until((c) => c.state.phase === 'waiting');
  assert.equal(a.book.rows.length, 0);
});

test('file tĩnh: phục vụ đúng, không lộ file ngoài', async (t) => {
  const { port } = await setup(t);
  const get = async (p) => (await fetch(`http://localhost:${port}${p}`)).status;
  assert.equal(await get('/shared/rules.js'), 200);
  assert.equal(await get('/vendor/three/three.module.js'), 200);
  assert.equal(await get('/server.js'), 404);
  assert.equal(await get('/shared/..%2fserver.js'), 404);
});

test('tin nhắn rác không làm sập server', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, null);
  a.ws.send('{{{'); a.ws.send('[]'); a.send({ t: 'join', mode: 'code', code: { x: 1 }, name: {} });
  await a.until((c) => c.log.some((m) => m.t === 'error'));
});

test('healthz, nén gzip, không lộ file ngoài thư mục công khai', async (t) => {
  const { port } = await setup(t);
  const base = `http://localhost:${port}`;
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  const page = await fetch(base);
  assert.equal(page.headers.get('content-encoding'), 'gzip');
  assert.match(await page.text(), /Chiếu Nhà/);
  const pic = await fetch(`${base}/panda/hai.jpg`);
  assert.deepEqual(['content-type', 'content-encoding', 'cache-control'].map((h) => pic.headers.get(h)), ['image/jpeg', null, 'public, max-age=86400']);
  const plain = await fetch(base, { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(plain.headers.get('content-encoding'), null);
  for (const p of ['/server.js', '/package.json', '/..%2fserver.js', '/shared/..%2f..%2fserver.js'])
    assert.equal((await fetch(base + p)).status, 404, p);
});

test('tắt máy chủ: báo người chơi, đóng kết nối và dừng hẳn', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  a.send({ t: 'addBot' });
  const gone = once(a.ws, 'close');
  const stopped = once(g.server, 'close');
  g.shutdown();
  const [code] = await gone;
  await stopped;
  assert.equal(code, 1012);
  assert.ok(a.log.some((m) => m.t === 'notice' && /cập nhật/.test(m.text)));
  assert.equal(g.rooms.size, 0);
});

test('ném đồ: cả bàn đều thấy, món lạ, tự ném mình hay ném dồn dập thì bỏ qua', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  const thrown = (c) => c.log.filter((m) => m.t === 'throw');
  const me = a.state.me, you = b.state.me;
  a.send({ t: 'throw', id: me, item: 'dep' });
  a.send({ t: 'throw', id: you, item: 'constructor' });
  a.send({ t: 'throw', id: 'không có', item: 'dep' });
  a.send({ t: 'throw' });
  a.send({ t: 'throw', id: you, item: 'dep' });
  a.send({ t: 'throw', id: you, item: 'trung' }); // chưa hết giãn cách
  b.send({ t: 'throw', id: me, item: 'hoa' });     // người khác thì ném được
  await a.until((c) => thrown(c).length === 2);
  await b.until((c) => thrown(c).length === 2);
  assert.deepEqual(new Set(thrown(b).map((m) => m.item)), new Set(['dep', 'hoa']));
  await new Promise((r) => setTimeout(r, 150));
  a.send({ t: 'throw', id: you, item: 'trung' });
  await b.until((c) => thrown(c).some((m) => m.item === 'trung'));
});

test('ném hội đồng: ba người khác nhau mới tính, xong thì nghỉ', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.code);
  const rest = [];
  for (const name of ['B', 'C', 'D']) rest.push(await client(url, { t: 'join', mode: 'code', code: a.code, name }));
  await a.until((c) => c.state?.players.length === 4);
  const gangs = (c) => c.log.filter((m) => m.t === 'gang'), thrown = (c) => c.log.filter((m) => m.t === 'throw');
  const pause = () => new Promise((r) => setTimeout(r, 150));
  const [b, c, d] = rest, to = a.state.me;
  b.send({ t: 'throw', id: to, item: 'dep' }); c.send({ t: 'throw', id: to, item: 'dep' });
  await pause();
  b.send({ t: 'throw', id: to, item: 'dep' }); // vẫn chỉ là hai người
  await a.until((x) => thrown(x).length === 3);
  assert.equal(gangs(a).length, 0);
  d.send({ t: 'throw', id: to, item: 'mamtom' });
  await a.until((x) => gangs(x).length === 1);
  assert.deepEqual(gangs(a)[0], { t: 'gang', to, item: 'mamtom' });
  await pause();
  for (const x of rest) x.send({ t: 'throw', id: to, item: 'dep' });
  await a.until((x) => thrown(x).length === 7);
  await pause();
  assert.equal(gangs(a).length, 1);
});

test('động tác: cả bàn thấy, tên lạ và bấm dồn dập bị bỏ qua', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((c) => c.state?.players.length === 2);
  for (const kind of ['constructor', null, ['mua'], 'mua', 'leu']) a.send({ t: 'emote', kind });
  await new Promise((r) => setTimeout(r, 150));
  a.send({ t: 'emote', kind: 'khoc' });
  const seen = (c) => c.log.filter((m) => m.t === 'emote').map((m) => [m.id, m.kind]);
  await b.until((c) => seen(c).length === 2);
  assert.deepEqual(seen(b), [[a.state.me, 'mua'], [a.state.me, 'khoc']]);
});

test('mặt emoji: cả bàn thấy, người vào sau cũng thấy, null là về mặt thật, tên lạ bị bỏ qua', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.state);
  const id = a.state.me, mask = (c) => c.state?.players.find((p) => p.id === id)?.mask;
  assert.equal(mask(a), null);
  a.send({ t: 'mask', kind: 'kinh' });
  await a.until((c) => mask(c) === 'kinh');
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((c) => mask(c) === 'kinh');
  for (const kind of ['constructor', ['gian'], 7, undefined]) a.send({ t: 'mask', kind });
  a.send({ t: 'chat', text: 'xong' });
  await b.until((c) => c.log.some((m) => m.t === 'chat' && m.text === 'xong'));
  assert.equal(mask(b), 'kinh');
  a.send({ t: 'mask', kind: null });
  await b.until((c) => mask(c) === null);
});

test('nón: bật tắt được, cả bàn và người vào sau đều thấy, giá trị lạ bị bỏ qua', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.state);
  const id = a.state.me, hat = (c) => c.state?.players.find((p) => p.id === id)?.hat;
  assert.equal(hat(a), false); // mặc định đầu trần
  a.send({ t: 'hat', on: true });
  await a.until((c) => hat(c) === true);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((c) => hat(c) === true);
  for (const on of [1, 'true', null, undefined]) a.send({ t: 'hat', on });
  a.send({ t: 'chat', text: 'xong' });
  await b.until((c) => c.log.some((m) => m.t === 'chat' && m.text === 'xong'));
  assert.equal(hat(b), true);
  a.send({ t: 'hat', on: false });
  await b.until((c) => hat(c) === false);
});

test('món cầm trên tay: người khác thấy, người vào sau cũng thấy, món lạ bị bỏ qua', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.state);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((c) => c.state?.players.length === 2);
  const id = a.state.me, holds = (c) => c.log.filter((m) => m.t === 'hold').map((m) => [m.id, m.item]);
  for (const item of ['constructor', null, ['dep'], 'dep', 'dep', 'chao']) a.send({ t: 'hold', item });
  await b.until((c) => holds(c).length === 2);
  assert.deepEqual([holds(b), holds(a)], [[[id, 'dep'], [id, 'chao']], []]);
  const c = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'C' });
  await c.until((x) => x.state);
  assert.equal(c.state.players.find((p) => p.id === id).hold, 'chao');
});

test('đi dạo: chỉ người không vào ván, cả bàn thấy, ván mới vẫn đi tiếp, không lộ bài', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.code);
  const [b, c] = await Promise.all(['B', 'C'].map((name) => client(url, { t: 'join', mode: 'code', code: a.code, name })));
  await a.until((x) => x.state.players.length === 3);
  await c.until((x) => x.state?.players.length === 3);
  const id = c.state.me, walks = (x) => x.log.filter((m) => m.t === 'walk').map((m) => [m.id, m.to]);
  const jumps = (x) => x.log.filter((m) => m.t === 'jump').length, at = (x) => x.state.players.find((p) => p.id === id).walk;
  c.send({ t: 'jump' }); // đang ngồi thì không nhảy
  c.send({ t: 'walk', at: .25, r: 6 });
  c.send({ t: 'jump' }); c.send({ t: 'jump' }); // bấm liên tục chỉ tính một
  await a.until((x) => jumps(x) === 1);
  assert.deepEqual(walks(a), [[id, [.25, 6]]]);
  g.rooms.get(a.code).bankerId = a.state.me;
  a.send({ t: 'start' });
  await c.until((x) => x.state.phase === 'betting');
  assert.deepEqual([at(c), c.state.players.find((p) => p.id === id).inRound], [[.25, 6], false]); // ván mới không kéo người đi dạo về
  c.send({ t: 'walk', at: null });
  await a.until((x) => walks(x).length === 2);
  b.send({ t: 'skip' }); // không ai đặt thì về chờ, bắt đầu lại
  await a.until((x) => x.state.phase === 'waiting' || x.state.round > 1);
  a.send({ t: 'start' });
  await c.until((x) => x.state.phase === 'betting' && x.state.players.find((p) => p.id === id).inRound); // về ghế rồi thì có phần
  c.send({ t: 'walk', at: .5, r: 7 }); // đang trong ván thì không được đi
  c.send({ t: 'jump' });
  c.send({ t: 'skip' });
  b.send({ t: 'bet', amount: 10000 });
  await c.until((x) => x.state.phase === 'peek');
  for (const [v, r] of [['0.3', 6], [null, 6], [.4, null], [.4, 'xa'], [.4], [1.75, 0], [-.1, 1e9], [.9, 1e6]]) c.send({ t: 'walk', at: v, r });
  await a.until((x) => walks(x).length === 4);
  assert.deepEqual(walks(a).slice(2), [[id, [.75, WALK_NEAR]], [id, [.9, WALK_FAR]]]); // ngoài phòng hay trên bàn thì kéo về, gửi trùng thì thôi
  assert.deepEqual([walks(c), jumps(c), jumps(a)], [[], 0, 1]);
  assert.deepEqual(g.rooms.get(a.code).viewFor(g.rooms.get(a.code).players[0]).players.find((p) => p.id === id).walk, [.9, WALK_FAR]); // người vào sau cũng thấy
  assert.ok(c.state.players.every((p) => p.hands.every((h) => h.shown || h.cards === null)));
});

test('nhảy lên bàn: chỉ đổi chỗ đứng, ván đang chơi không suy suyển', async (t) => {
  const { url, g } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((x) => x.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((x) => x.code);
  a.send({ t: 'start' });
  await a.until((x) => x.state.phase === 'betting');
  const c = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'C' }); // vào giữa ván nên ngồi ngoài
  await c.until((x) => x.state?.players.length === 3);
  await a.until((x) => x.state.players.length === 3);
  const room = g.rooms.get(a.code), id = c.state.me, walks = (x) => x.log.filter((m) => m.t === 'walk').map((m) => [m.id, m.to]);
  const table = () => { const v = room.viewFor(room.players[0]); v.players.forEach((p) => { delete p.walk; }); delete v.left; return JSON.stringify([v, room.deadline]); };
  const before = table(), states = a.log.filter((m) => m.t === 'state').length;
  c.send({ t: 'walk', at: .2, r: 1, top: true });
  c.send({ t: 'walk', at: .3, r: 9, top: true });    // không ra quá mép bàn
  c.send({ t: 'walk', at: .3, r: 1, top: 'có' });    // không phải true thì vẫn là dưới sàn
  a.send({ t: 'walk', at: .2, r: 1, top: true });    // đang trong ván thì không được lên
  await a.until((x) => walks(x).length === 3);
  assert.deepEqual(walks(a), [[id, [.2, 1]], [id, [.3, TABLE_FAR]], [id, [.3, WALK_NEAR]]]);
  assert.deepEqual(walks(c), []);
  assert.equal(table(), before);
  assert.equal(a.log.filter((m) => m.t === 'state').length, states); // không phát lại trạng thái ván
});

test('đá: phải đang đi dạo, đủ gần mới trúng, xa thì cả bàn thấy đá hụt', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  const c = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'C' });
  await a.until((x) => x.state.players.length === 3);
  await c.until((x) => x.state?.players.length === 3);
  const kicks = (x) => x.log.filter((m) => m.t === 'kick').map((m) => [m.from, m.to]), wait = () => new Promise((r) => setTimeout(r, 190));
  const [A, B, C] = a.state.players.map((p) => p.id);
  a.send({ t: 'kick', id: B }); // đang ngồi thì không đá được
  await wait();
  a.send({ t: 'walk', at: 0, r: 6 });
  a.send({ t: 'kick', id: B }); // còn ở ghế mình: hụt
  a.send({ t: 'kick', id: B }); // bấm liên tục chỉ tính một
  await wait();
  a.send({ t: 'walk', at: 1 / 3, r: 6 }); // sau lưng B
  a.send({ t: 'kick', id: B });
  await wait();
  c.send({ t: 'walk', at: 2 / 3, r: 6.5 }); // C đi vòng tới cùng chỗ B, đo theo ghế của C
  c.send({ t: 'kick', id: A });
  await wait();
  for (const id of [A, 'lạ', null, {}]) { a.send({ t: 'kick', id }); await wait(); }
  await b.until((x) => kicks(x).length === 7);
  assert.deepEqual(kicks(b), [[A, null], [A, B], [C, A], ...Array(4).fill([A, null])]);
  assert.deepEqual(kicks(a), kicks(b));
});

test('chích điện: phải đang đi dạo, với xa hơn chân đá, chờ sạc, ngoài tầm thì hụt', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  const c = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'C' });
  await a.until((x) => x.state.players.length === 3);
  await c.until((x) => x.state?.players.length === 3);
  const got = (x, kind) => x.log.filter((m) => m.t === kind).map((m) => [m.from, m.to]), wait = () => new Promise((r) => setTimeout(r, 190));
  const [A, B] = a.state.players.map((p) => p.id);
  a.send({ t: 'zap', id: B }); // đang ngồi thì không chích được
  await wait();
  a.send({ t: 'walk', at: 0, r: 6 });
  a.send({ t: 'zap', id: B }); // còn ở ghế mình: hụt
  a.send({ t: 'zap', id: B }); // chưa sạc xong
  await wait();
  a.send({ t: 'walk', at: 1 / 3, r: 8.6 }); // cách B 4,25: chân đá không tới, súng điện tới
  a.send({ t: 'kick', id: B });
  a.send({ t: 'zap', id: B });
  await wait();
  for (const id of [A, 'lạ', null, {}]) { a.send({ t: 'zap', id }); await wait(); }
  await b.until((x) => got(x, 'zap').length === 6);
  assert.deepEqual(got(b, 'zap'), [[A, null], [A, B], ...Array(4).fill([A, null])]);
  assert.deepEqual(got(a, 'zap'), got(b, 'zap'));
  assert.deepEqual(got(c, 'kick'), [[A, null]]);
  isFace([B, ...b.log.find((m) => m.t === 'zap' && m.to === B).panda], B, 'giat');
});

test('mặt gấu trúc: máy chủ chọn ảnh và câu, cả bàn nhận y hệt nhau', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((x) => x.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((x) => x.state?.players.length === 2);
  let c = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'C' });
  await c.until((x) => x.state?.players.length === 3);
  const [A, B, C] = c.state.players.map((p) => p.id), rest = () => new Promise((r) => setTimeout(r, 450));
  // mặt đi theo ba loại tin: panda (đứng riêng), throw và kick (hiện lúc trúng)
  const faces = (x) => x.log.flatMap((m) => (m.t === 'panda' ? m.list : m.panda ? [[m.to || m.from, ...m.panda]] : []));
  const step = async (act, who, mood) => {
    const n = faces(b).length;
    await act();
    await b.until((x) => faces(x).length > n);
    isFace(faces(b)[n], who, mood);
  };
  await b.until((x) => faces(x).length === 2);
  isFace(faces(b)[0], B, 'vao'); isFace(faces(b)[1], C, 'vao');

  await step(() => a.send({ t: 'throw', id: B, item: 'dep' }), B, 'dau');
  c.send({ t: 'throw', id: B, item: 'mamtom' }); // dồn dập: đồ vẫn bay, mặt cũ để yên cho kịp đọc
  await b.until((x) => x.log.some((m) => m.item === 'mamtom'));
  assert.equal(b.log.find((m) => m.item === 'mamtom').panda, undefined);
  await step(() => b.send({ t: 'throw', id: A, item: 'hoa' }), A, 'yeu');
  await rest();
  a.send({ t: 'walk', at: 0, r: 6 });
  await step(() => a.send({ t: 'kick', id: B }), A, 'hut');
  await rest();
  a.send({ t: 'walk', at: 1 / 3, r: 6 });
  await step(() => a.send({ t: 'kick', id: B }), B, 'vang');
  await step(() => c.ws.terminate(), C, 'lag');
  await step(async () => { c = await client(url, { t: 'resume', code: a.code, token: c.token }); }, C, 've');

  await c.until((x) => x.state);
  a.send({ t: 'start' });
  await a.until((x) => x.state.phase === 'betting');
  for (const x of [a, b, c]) x.send({ t: 'bet', amount: 50000 });
  await a.until((x) => x.state.phase === 'peek');
  for (const x of [a, b, c]) x.send({ t: 'show' });
  await b.until((x) => x.state.phase === 'result');
  const moods = pandaResult(b.state.players), late = (x) => x.log.filter((m) => m.t === 'panda' && m.late).flatMap((m) => m.list);
  await b.until((x) => late(x).length === moods.length);
  moods.forEach(([id, mood], i) => isFace(late(b)[i], id, mood));

  const seen = faces(b);
  await a.until((x) => faces(x).length > seen.length); // A vào trước nên có thêm mặt lúc A vào bàn
  assert.deepEqual(faces(a).slice(1, seen.length + 1), seen);
});

test('tiến lên: còn 1 lá hay sắp hết giờ thì cả bàn thấy mặt gấu trúc', async (t) => {
  const room = new Room('TEST', { game: 'tienlen', times, onEmpty() {} });
  t.after(() => room.destroy());
  const got = [[], []];
  got.forEach((log, i) => room.add({ name: 'AB'[i], ws: { readyState: 1, send: (m) => log.push(JSON.parse(m)), close() {} } }));
  const [a, b] = room.players, faces = (log) => log.filter((m) => m.t === 'panda').flatMap((m) => m.list);
  room.tl = new TienLen([[a.id, [2, 3]], [b.id, [4, 5]]], a.id);
  room.phase = 'turn';
  for (const p of room.players) Object.assign(p, { inRound: true, bet: 10000, hands: [{ cards: room.tl.hands.get(p.id) }] });
  room.play(a, [2]);
  isFace(faces(got[1])[0], a.id, 'gianh');
  for (let i = 0; i < 100 && faces(got[1]).length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  isFace(faces(got[1])[1], b.id, 'ngu');
  assert.deepEqual(faces(got[0]).slice(0, 2), faces(got[1]).slice(0, 2));
});

test('người thua đậm nhất bị phạt tới hết ván sau, sổ vẫn cân', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((c) => c.state?.players.length === 2);
  a.send({ t: 'start' });
  for (let k = 0; k < 2; k++) {
    await a.until((c) => c.state.phase === 'betting');
    await b.until((c) => c.state.phase === 'betting');
    const before = a.state.players.map((p) => p.punish);
    if (k) assert.equal(before.filter(Boolean).length, 1);
    for (const c of [a, b]) c.send({ t: 'bet', amount: 50000 });
    await a.until((c) => c.state.phase === 'peek');
    assert.deepEqual(a.state.players.map((p) => p.punish), before);
    await b.until((c) => c.state.phase === 'peek');
    a.send({ t: 'show' }); b.send({ t: 'show' });
    await a.until((c) => c.state.phase === 'result');
    for (const p of a.state.players) assert.equal(!!p.punish, p.delta < 0);
    assert.equal(sum(a.state.players.map((p) => p.delta)), 0);
  }
});

test('ném máy thì máy phản ứng; máy không ném nhau vô tận', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.state);
  a.send({ t: 'addBot' }); a.send({ t: 'addBot' });
  await a.until((c) => c.state.players.some((p) => p.bot));
  const bot = a.state.players.find((p) => p.bot).id;
  for (let i = 0; i < HEAT.max - 1 && !a.log.some((m) => m.t === 'throw' && m.from === bot && m.to === a.state.me); i++) {
    a.send({ t: 'throw', id: bot, item: 'cachua' });
    await new Promise((r) => setTimeout(r, 150));
  }
  assert.ok(a.log.some((m) => m.t === 'throw' && m.from === bot));
  assert.ok(a.log.filter((m) => m.t === 'throw').every((m) => m.from === a.state.me || m.to === a.state.me));
});

test('sảnh chỉ liệt kê bàn công khai còn người', async (t) => {
  const { g, port, url } = await setup(t);
  const rooms = async () => {
    const r = await fetch(`http://localhost:${port}/rooms`);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    return r.json();
  };
  assert.deepEqual(await rooms(), []);
  const hidden = await client(url, { t: 'join', mode: 'create', name: 'Kín' });
  const open = await client(url, { t: 'join', mode: 'create', name: 'Mở', game: 'tienlen', open: true });
  await hidden.until((c) => c.code);
  await open.until((c) => c.code);
  assert.deepEqual(await rooms(), [{ code: open.code, game: 'tienlen', host: 'Mở', playing: false, people: 1, bots: 0, seats: 6, full: false }]);

  for (let i = 0; i < 5; i++) open.send({ t: 'addBot' });
  await open.until((c) => c.state.players.length === 6);
  const [r] = await rooms();
  assert.deepEqual([r.people, r.bots, r.full], [1, 5, true]);

  open.send({ t: 'leave' });
  for (let i = 0; i < 100 && g.rooms.has(open.code); i++) await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(await rooms(), []);
});

test('tin sai kiểu không làm sập máy chủ, trang dò được đường truyền', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'ping' });
  await a.until((c) => c.log.some((m) => m.t === 'pong'));
  const bad = { toString: 1 };
  a.send({ t: 'resume', code: bad, token: bad });
  a.send({ t: 'join', mode: 'code', code: bad });
  await a.until((c) => c.log.filter((m) => m.t === 'error').length === 2);
  a.send({ t: 'join', mode: 'create', name: bad, game: bad });
  await a.until((c) => c.state);
  assert.match(a.state.players[0].name, /^Khách /);
  for (const m of [{ t: 'setGame', game: bad }, { t: 'chat', text: bad }, { t: 'throw', id: bad, item: bad }, { t: 'emote', kind: bad }, { t: 'mask', kind: bad }, { t: 'mask' }, { t: 'hat', on: bad }, { t: 'hold', item: bad }, { t: 'walk', at: bad, r: bad }, { t: 'walk', at: .1, r: bad }, { t: 'walk' }, { t: 'jump', id: bad }, { t: 'setStake', amount: bad }]) a.send(m);
  a.send({ t: 'chat', text: 'còn sống' });
  await a.until((c) => c.log.some((m) => m.t === 'chat' && m.text === 'còn sống'));
});

test('tên trò lạ lúc vào bàn không làm sập máy chủ', async (t) => {
  const { g, url, port } = await setup(t);
  const odd = [['xidach\u200b', 'xidach'], ['tien\u0000len', 'tienlen'], [' bacay\n', 'bacay'], ...['BACAY', 'poker', 'constructor', '__proto__', 'toString', '', 7, null, true, [], ['xidach'], {}, { toString: 1 }].map((x) => [x, 'bacay'])];
  for (const [game, want] of odd) for (const mode of ['create', 'quick']) {
    const c = await client(url, { t: 'join', mode, open: true, name: 'An', game });
    await c.until((x) => x.state);
    assert.deepEqual([c.state.game, c.state.nextGame], [want, want], JSON.stringify(game));
    const res = await fetch(`http://localhost:${port}/rooms`);
    assert.equal(res.status, 200);
    assert.deepEqual((await res.json()).map((r) => r.game), [want]);
    // chơi luôn một ván: tên lạ mà lọt vào bàn thì chết ở đây
    if (mode === 'create') {
      c.send({ t: 'addBot' }); c.send({ t: 'start' });
      await c.until((x) => x.state.phase === 'betting');
    }
    c.send({ t: 'leave' });
    for (let i = 0; i < 100 && g.rooms.size; i++) await new Promise((r) => setTimeout(r, 10));
    c.ws.terminate();
  }
  assert.equal((await fetch(`http://localhost:${port}/healthz`)).status, 200);
});

test('bàn nào hỏng thì chỉ bàn đó đóng, bàn khác chơi tiếp', async (t) => {
  const { g, url, port } = await setup(t);
  const logged = t.mock.method(console, 'error', () => {}).mock; // hỏng cố ý, khỏi in ra
  const open = async (name) => {
    const c = await client(url, { t: 'join', mode: 'create', open: true, name });
    c.send({ t: 'addBot' });
    await c.until((x) => x.state?.players.length === 2);
    return c;
  };
  const broken = () => { throw new Error('hỏng'); };
  const closed = (c) => c.until((x) => x.log.some((m) => m.t === 'error' && m.gone) && !g.rooms.has(x.code));
  const good = await open('Lành');
  good.send({ t: 'start' });

  // hỏng trong hẹn giờ của ván
  const a = await open('An');
  Object.assign(g.rooms.get(a.code), { deal: broken });
  a.send({ t: 'start' });
  await closed(a);

  // hỏng lúc có người rớt mạng: người còn lại được báo
  const b = await open('Bình');
  const b2 = await client(url, { t: 'join', mode: 'code', code: b.code, name: 'Chi' });
  await b2.until((c) => c.state?.players.length === 3);
  Object.assign(g.rooms.get(b.code), { checkProgress: broken });
  b2.ws.terminate();
  await closed(b);

  // hỏng lúc sảnh hỏi danh sách: các bàn khác vẫn hiện
  const c = await open('Dung');
  g.rooms.get(c.code).nextGame = 'lạ';
  const res = await fetch(`http://localhost:${port}/rooms`);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).map((r) => r.host), ['Lành']);
  await closed(c);

  assert.equal(logged.callCount(), 3);
  assert.ok(logged.calls.every((x) => /^Bàn [A-Z0-9]{4} gặp lỗi/.test(x.arguments[0])), 'nhật ký phải ghi rõ bàn nào');
  const r = good.state.round;
  await good.until((x) => x.state.round > r || x.state.phase === 'result' || x.state.phase === 'waiting');
  assert.ok(g.rooms.has(good.code));
  good.send({ t: 'chat', text: 'vẫn chơi' });
  await good.until((x) => x.log.some((m) => m.t === 'chat' && m.text === 'vẫn chơi'));
});

test('mức đùa: chủ bàn bật Mặn thì mới ném được món bậy, hạ xuống là hết', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.state);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  const to = a.state.me, flew = () => a.log.filter((m) => m.t === 'throw').map((m) => m.item);
  // món bị chặn không tính vào giờ nghỉ, nên cái dép gửi ngay sau đó vẫn bay
  const tries = async (item, ok) => {
    const n = flew().length;
    b.send({ t: 'throw', id: to, item }); b.send({ t: 'throw', id: to, item: 'dep' });
    await a.until(() => flew().length > n);
    assert.equal(flew()[n], ok ? item : 'dep', item);
    await new Promise((r) => setTimeout(r, times.toss + 40));
  };
  const spice = async (level) => { a.send({ t: 'setSpice', level }); await b.until((c) => c.state.spice === level); };

  assert.equal(a.state.spice, 1);
  await tries('cut', false);
  await tries('saurieng', true);
  b.send({ t: 'setSpice', level: 2 }); // không phải chủ bàn
  for (const level of [-1, 3, 1.5, '2', null, {}, [2]]) a.send({ t: 'setSpice', level });
  await tries('cut', false);
  assert.equal(a.state.spice, 1);
  await spice(2);
  await tries('cut', true);
  await spice(0);
  await tries('saurieng', false);
  assert.equal(b.log.filter((m) => m.t === 'notice' && /Mức đùa/.test(m.text)).length, 2);
});

test('mức đùa: món cầm trên tay cũng theo mức, hạ mức thì món vượt mức rời tay', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.state);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await a.until((c) => c.state.players.length === 2 && b.state);
  const seen = () => a.log.filter((m) => m.t === 'hold').map((m) => m.item), held = () => a.state.players.find((p) => p.id === b.state.me).hold;
  const spice = async (level) => { a.send({ t: 'setSpice', level }); await a.until((c) => c.state.spice === level); };

  for (const item of ['cut', 'chao']) b.send({ t: 'hold', item });
  await a.until(() => seen().length);
  assert.deepEqual(seen(), ['chao']);
  await spice(2);
  assert.equal(held(), 'chao');
  b.send({ t: 'hold', item: 'cut' });
  await a.until(() => seen().length === 2);
  await spice(1);
  assert.equal(held(), null);
});

test('mức đùa: máy trả đũa và mặt gấu trúc không vượt mức của bàn', (t) => {
  const room = new Room('TEST', { times: DEFAULT_TIMES, onEmpty() {} });
  t.after(() => room.destroy());
  for (const level of [2, 0, 1]) {
    room.setSpice(level);
    const back = new Set(Array.from({ length: 600 }, () => room.revenge()));
    assert.deepEqual([...back].sort(), throwsAt(level).filter((k) => !kindly(k)).sort());
    for (const mood of Object.keys(PANDA)) {
      const allowed = facesAt(mood, level).map((f) => f.slice(0, 2).join('|')).sort();
      const seen = Array.from({ length: allowed.length }, () => room.face(mood));
      assert.ok(seen.every((f) => f.length === 2));
      assert.deepEqual(seen.map((f) => f.join('|')).sort(), allowed, `${mood} ở mức ${level}: xoay hết một vòng mới lặp`);
    }
  }
});

test('bầu cua: đặt nhiều cửa, cái mở bát, tiền khớp luật, chuyền cái', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', game: 'baucua', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  const c = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Chi' });
  await a.until((x) => x.state?.players.length === 3);
  a.send({ t: 'start' });
  for (const x of [a, b, c]) await x.until((y) => y.state.phase === 'betting');
  const all = [a, b, c], boss = all.find((x) => x.state.me === a.state.bankerId), kids = all.filter((x) => x !== boss);
  boss.send({ t: 'bet', bets: [10000, 0, 0, 0, 0, 0] }); // cái không được đặt
  kids[0].send({ t: 'bet', amount: 50000 });             // cược kiểu trò khác thì bỏ qua
  kids[0].send({ t: 'bet', bets: [5000, 5000, 0, 0, 0, 0] });
  kids[0].send({ t: 'bet', bets: [10000, 20000, 0, 0, 0, 50000] });
  kids[1].send({ t: 'bet', bets: [0, 0, 0, 0, 100000, 0] });
  await a.until((x) => x.state.phase === 'shake');
  assert.equal(a.state.dice, null); // chưa mở bát thì không ai có kết quả
  assert.equal(a.state.players.find((p) => p.id === boss.state.me).bet, 0);
  assert.equal(a.state.players.find((p) => p.id === kids[0].state.me).bet, 80000);
  const at = Date.now();
  kids[0].send({ t: 'open' }); // không phải cái thì không mở được
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(a.state.phase, 'shake');
  boss.send({ t: 'open' });
  await a.until((x) => x.state.phase === 'result');
  assert.ok(Date.now() - at < times.shake, 'cái bấm là mở, không chờ hết giờ');
  const s = a.state;
  assert.equal(s.dice.length, 3);
  for (const p of s.players) if (p.id !== s.bankerId) { assert.equal(p.delta, payout(p.bets, s.dice)); assert.ok(p.hands[0].label); }
  assert.equal(sum(s.players.map((p) => p.delta)), 0);
  assert.notEqual(s.nextBankerId, s.bankerId);
  await a.until((x) => x.state.phase === 'betting' && x.state.round === s.round + 1);
  assert.equal(a.state.bankerId, s.nextBankerId);
  assert.equal(a.state.dice, null);
  assert.ok(a.state.players.every((p) => p.bets === null));
});

test('bầu cua: cái không mở hoặc rời bàn thì bát vẫn mở', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', game: 'baucua', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  a.send({ t: 'start' });
  const bet = async () => {
    for (const x of [a, b]) await x.until((y) => y.state.phase === 'betting');
    const [boss, kid] = a.state.me === a.state.bankerId ? [a, b] : [b, a];
    kid.send({ t: 'bet', bets: [0, 10000, 0, 0, 0, 0] });
    await kid.until((x) => x.state.phase === 'shake');
    return [boss, kid];
  };
  const [, kid] = await bet();
  await kid.until((x) => x.state.phase === 'result'); // hết giờ
  const [boss2, kid2] = await bet();
  boss2.send({ t: 'leave' });
  await kid2.until((x) => x.state.phase === 'result');
  assert.equal(sum(kid2.state.players.map((p) => p.delta)), 0);
});

test('đi dạo: chưa đủ hai người ngồi ghế thì ván mới chưa bắt đầu', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'A' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await a.until((x) => x.state.players.length === 2);
  b.send({ t: 'walk', at: .5, r: 6 });
  await a.until((x) => x.log.some((m) => m.t === 'walk'));
  a.send({ t: 'start' });
  a.send({ t: 'chat', text: 'xong' });
  await a.until((x) => x.log.some((m) => m.t === 'chat'));
  const room = g.rooms.get(a.code);
  assert.deepEqual([room.phase, room.round, room.players[1].walk], ['waiting', 0, [.5, 6]]);
  b.send({ t: 'walk', at: null });
  await a.until((x) => x.log.filter((m) => m.t === 'walk').length === 2);
  a.send({ t: 'start' });
  await b.until((x) => x.state.phase === 'betting');
});

const spam = async (from, id, n) => { for (let i = 0; i < n; i++) { from.send({ t: 'throw', id, item: 'dep' }); await new Promise((r) => setTimeout(r, times.toss + 15)); } };
const thrownBy = (c, id) => c.log.filter((m) => m.t === 'throw' && m.from === id).length;
const isIn = (c, id) => c.state.players.find((p) => p.id === id);

test('ném quá tay lúc bàn đang chờ: nhắc trước, rồi bị bắt; không đủ người thì hết giờ được thả và ván tự mở', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await a.until((c) => c.state?.players.length === 2);
  await b.until((c) => c.state);
  const A = a.state.me, B = b.state.me;
  await spam(a, B, HEAT.max - 1);
  const warned = (c) => c.log.filter((m) => m.t === 'notice' && m.fx === 'whistle').length;
  assert.equal(warned(a), 1);
  assert.equal(warned(b), 0);
  assert.equal(isIn(a, A).jail, false);
  a.send({ t: 'throw', id: B, item: 'dep' });
  await b.until((c) => c.log.some((m) => m.t === 'arrest' && m.id === A) && isIn(c, A).jail);
  a.send({ t: 'start' });
  a.send({ t: 'walk', at: .3, r: 7 });
  await a.until((c) => c.state.phase === 'betting'); // thả xong ván tự mở
  assert.equal(isIn(a, A).jail, false);
  assert.equal(isIn(a, A).walk, null);
  assert.ok(isIn(a, A).inRound);
  assert.equal(thrownBy(b, A), HEAT.max);
});

test('ném quá tay khi đang có tiền trong ván: chơi nốt, nghỉ đúng ván sau rồi vào lại', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  const d = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Dũng' });
  await a.until((c) => c.state?.players.length === 3);
  const room = g.rooms.get(a.code);
  room.times = { ...room.times, bet: 60000, peek: 60000, result: 400 };
  const A = a.state.me, B = b.state.me, all = [a, b, d];
  const bet = () => { for (const c of all) c.send({ t: 'bet', amount: 10000 }); };
  const show = () => { for (const c of all) c.send({ t: 'show' }); };
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'betting');
  bet();
  await a.until((c) => c.state.phase === 'peek');
  const first = a.state.round;
  await spam(a, B, HEAT.max);
  await b.until((c) => isIn(c, A).wanted);
  assert.ok(isIn(b, A).inRound && !isIn(b, A).jail); // tiền còn trong ván
  await spam(a, B, 1);
  assert.equal(thrownBy(b, A), HEAT.max);
  show();
  await b.until((c) => c.state.phase === 'result' && isIn(c, A).jail);
  assert.notEqual(a.book.rows.find((r) => r.id === A), undefined);
  await b.until((c) => c.state.phase === 'betting' && c.state.round === first + 1);
  assert.ok(!isIn(b, A).inRound && isIn(b, A).jail);
  bet();
  await b.until((c) => c.state.phase === 'peek');
  show();
  await b.until((c) => c.state.phase === 'betting' && c.state.round === first + 2);
  assert.ok(isIn(b, A).inRound && !isIn(b, A).jail);
});

test('đang đặt cược mà chưa đặt thì bị bắt ngay, ván này nghỉ, ván sau được thả', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const room = g.rooms.get(a.code);
  for (const name of ['Bình', 'Dũng']) await client(url, { t: 'join', mode: 'code', code: a.code, name });
  await a.until((c) => c.state?.players.length === 3);
  room.times = { ...room.times, bet: 60000 };
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'betting');
  const [x, y] = room.players.filter((p) => p.id !== room.bankerId);
  for (let i = 0; i < HEAT.max; i++) room.heat(x);
  assert.equal(x.jail, room.round);
  assert.equal(x.inRound, false);
  assert.equal(room.phase, 'betting');
  room.bet(y, 10000);
  for (let i = 0; i < HEAT.max; i++) room.heat(y); // đặt rồi thì chơi nốt
  assert.ok(y.wanted && y.inRound && !y.jail);
});

test('chuộc thân khỏi du côn: phải đang lời đủ; được thả thì mất 500k, sổ vẫn cân', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await a.until((c) => c.state?.players.length === 2);
  const room = g.rooms.get(a.code), x = room.players[0];
  room.times = { ...room.times, jail: 60000 };
  const row = (net) => ({ id: x.id, name: 'An', bot: false, net, wins: 1, losses: 0, streak: 1 });
  room.bribe(x); // không bị gì thì không mất tiền
  for (let i = 0; i < HEAT.max; i++) room.heat(x);
  room.book.set(x.id, row(BRIBE - 1000));
  a.send({ t: 'bribe' });
  await a.until((c) => c.log.some((m) => m.t === 'notice' && /đủ tiền/.test(m.text)));
  assert.ok(x.jail);
  assert.equal(room.book.get(x.id).net, BRIBE - 1000);
  room.book.set(x.id, row(BRIBE));
  a.send({ t: 'bribe' });
  await a.until((c) => c.book?.rows.some((r) => r.id === THUG) && !isIn(c, x.id).jail);
  assert.equal(room.book.get(x.id).net, 0);
  assert.equal(room.book.get(THUG).net, BRIBE);
  assert.deepEqual(a.book.history.at(-1).deltas, { [x.id]: -BRIBE, [THUG]: BRIBE });
  room.bribe(x); // thả rồi thì không trừ thêm
  assert.equal(room.book.get(THUG).net, BRIBE);
  x.wanted = true; // đang bị canh cũng đút được
  room.book.set(x.id, row(BRIBE * 2));
  room.bribe(x);
  assert.equal(x.wanted, false);
  assert.equal(room.book.get(x.id).net, BRIBE);
  assert.equal(room.book.get(THUG).net, BRIBE * 2);
});

test('trong chuồng đi lại được nhưng không lọt ra ngoài song; ra ngoài chuồng thì thôi', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await a.until((c) => c.state?.players.length === 2);
  const room = g.rooms.get(a.code), x = room.players[0];
  room.times = { ...room.times, jail: 60000 };
  a.send({ t: 'pace', x: 1, z: 0 }); // không bị nhốt thì bỏ qua
  for (let i = 0; i < HEAT.max; i++) room.heat(x);
  assert.equal(x.pen, null);
  a.send({ t: 'pace', x: 99, z: -99 });
  await b.until((c) => c.log.some((m) => m.t === 'pace' && m.id === x.id));
  assert.deepEqual(x.pen, penClamp(99, -99));
  assert.deepEqual(toPen(...penPoint(...x.pen)).map((v) => Math.round(v * 100) / 100), x.pen);
  assert.deepEqual(room.viewFor(room.players[1]).players[0].pen, x.pen);
  room.free(() => true);
  assert.equal(room.viewFor(room.players[1]).players[0].pen, null);
});

test('góc hút thuốc: chỉ khi đang đi dạo, về ghế là dập', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  const A = a.state.me;
  a.send({ t: 'smoke', on: true });
  a.send({ t: 'smoke', on: 'yes' });
  a.send({ t: 'walk', at: .4, r: 9 });
  await b.until((c) => c.log.some((m) => m.t === 'walk'));
  assert.equal(isIn(b, A).smoke, false);
  a.send({ t: 'smoke', on: true });
  await b.until((c) => isIn(c, A).smoke);
  a.send({ t: 'walk', at: null });
  await b.until((c) => !isIn(c, A).smoke);
});

test('ô tô đồ chơi: chỉ lên được khi đang đi dạo dưới sàn; lên bàn hay về ghế là bỏ xe', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  const A = a.state.me, x = g.rooms.get(a.code).players[0];
  const rest = () => new Promise((r) => setTimeout(r, times.jump + 30)); // chờ qua nhịp chống bấm liên tục
  a.send({ t: 'car', on: true }); // còn ngồi ghế
  a.send({ t: 'car', on: 'yes' });
  a.send({ t: 'walk', at: .4, r: 9 });
  await b.until((c) => c.log.some((m) => m.t === 'walk'));
  assert.equal(isIn(b, A).car, false);
  a.send({ t: 'car', on: true });
  await b.until((c) => isIn(c, A).car);
  a.send({ t: 'walk', at: .4, r: 1, top: true });
  await b.until((c) => !isIn(c, A).car);
  await rest();
  a.send({ t: 'car', on: true }); // đang đứng trên bàn
  a.send({ t: 'walk', at: .5, r: 9 });
  await b.until((c) => c.log.filter((m) => m.t === 'walk').length === 3);
  assert.equal(x.car, false);
  a.send({ t: 'car', on: true });
  await b.until((c) => isIn(c, A).car);
  a.send({ t: 'walk', at: null });
  await b.until((c) => !isIn(c, A).car);
});

test('chích điện trúng người cũng tính như ném: nhiều quá thì bị bắt và vô sổ đen', async (t) => {
  const { g, url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await a.until((c) => c.state?.players.length === 2);
  const room = g.rooms.get(a.code), x = room.players[0];
  const B = b.state.me;
  room.times = { ...room.times, jail: 60000, zap: 0 };
  a.send({ t: 'walk', at: 0, r: WALK_NEAR });
  await b.until((c) => c.log.some((m) => m.t === 'walk'));
  for (let i = 0; i < HEAT.max; i++) room.zap(x, 'không có ai'); // chích hụt thì không tính
  assert.equal(x.jail, 0);
  x.walk = [.5, WALK_NEAR]; // đứng ngay trước mặt Bình
  for (let i = 0; i < HEAT.max - 1; i++) room.zap(x, B);
  assert.equal(x.jail, 0);
  room.zap(x, B);
  assert.ok(x.jail);
  assert.equal(x.walk, null);
  await b.until((c) => c.state.mugs?.length);
  const [mug] = b.state.mugs;
  assert.deepEqual([mug.name, mug.nem, mug.chich, mug.lan, mug.bribed], ['An', 0, HEAT.max, 1, false]);
  room.book.set(x.id, { id: x.id, name: 'An', bot: false, net: BRIBE, wins: 1, losses: 0, streak: 1 });
  room.bribe(x);
  assert.equal(room.mugs[0].bribed, true);
  for (let i = 0; i < HEAT.max; i++) room.heat(x);
  assert.deepEqual([room.mugs.length, room.mugs[0].lan, room.mugs[0].nem, room.mugs[0].bribed], [1, 2, HEAT.max, false]);
});

const fast = { ...times, turn: 12, result: 5000 };
const seat = (room, names) => names.map((name) => {
  const got = [];
  room.add({ name, ws: { readyState: 1, send: (m) => got.push(JSON.parse(m)), close() {} } });
  return { got, p: room.players.at(-1), state: () => got.findLast((m) => m.t === 'state') };
});
const until = async (fn, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 5))) if (fn()) return;
  throw new Error('hết giờ chờ: ' + fn);
};
function typhuTable(t, names, roomTimes = fast) {
  const room = new Room('TEST', { game: 'typhu', times: roomTimes, onEmpty() {} });
  t.after(() => room.destroy());
  const seats = seat(room, names);
  room.newRound();
  for (const s of seats) room.bet(s.p, room.stake);
  return { room, seats };
}

test('cờ tỉ phú: chơi trọn ván, người nhất ăn cược của từng người, sổ cân', async (t) => {
  const { room, seats: [a] } = typhuTable(t, ['An', 'Bình', 'Chi']);
  assert.equal(room.phase, 'roll');
  assert.equal(a.state().cty.order.length, 3);
  await until(() => room.phase === 'result'); // không ai bấm: hết giờ tự gieo, không tự mua
  const net = [...room.book.values()].map((r) => r.net);
  assert.equal(sum(net), 0);
  assert.equal(Math.max(...net), room.stake * 2);
  assert.ok(a.state().players.every((p) => /xu|Phá sản/.test(p.hands[0].label)));
});

test('cờ tỉ phú: chỉ người tới lượt đi được, lệnh lạ bị bỏ qua', (t) => {
  const { room } = typhuTable(t, ['An', 'Bình'], DEFAULT_TIMES);
  const turn = room.players.find((p) => p.id === room.cty.turn), other = room.players.find((p) => p !== turn);
  room.ctyDo(other, 'roll');
  for (const a of ['toString', 'constructor', 'bust', 'endTurn', 'quit']) room.ctyDo(turn, a);
  room.ctyDo(turn, 'build', '1');
  assert.equal(room.cty.moves, 0);
  assert.equal(room.players.length, 2);
  room.ctyDo(turn, 'roll');
  assert.equal(room.cty.moves, 1);
});

test('cờ tỉ phú: rời bàn đúng lượt thì ván đi tiếp, người rời vẫn trả cược', (t) => {
  const { room } = typhuTable(t, ['An', 'Bình', 'Chi'], DEFAULT_TIMES);
  const gone = room.players.find((p) => p.id === room.cty.turn);
  room.leave(gone);
  assert.notEqual(room.cty.turn, gone.id);
  assert.equal(room.phase, 'roll');
  room.leave(room.players.find((p) => p.id === room.cty.turn));
  assert.equal(room.phase, 'result'); // còn một người: thắng luôn
  assert.equal(sum([...room.book.values()].map((r) => r.net)), 0);
  assert.equal(room.book.get(gone.id).net, -room.stake);
});

test('cờ tỉ phú: người tới lượt rớt mạng thì máy gieo hộ', async (t) => {
  const { room } = typhuTable(t, ['An', 'Bình'], { ...fast, turn: 200 });
  const p = room.players.find((q) => q.id === room.cty.turn);
  p.ws = null;
  room.checkProgress();
  await until(() => room.cty.moves > 0, 160);
});

test('cờ tỉ phú: qua mạng, bàn 6 chỗ, gieo xong máy khách thấy quân đi', async (t) => {
  const { url, port } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An', game: 'typhu', open: true });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await b.until((c) => c.state?.players.length === 2);
  const list = await (await fetch(`http://localhost:${port}/rooms`)).json();
  assert.equal(list.rooms?.[0]?.seats ?? list[0].seats, 6);
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'betting');
  for (const c of [a, b]) c.send({ t: 'bet', amount: a.state.stake });
  await a.until((c) => c.state.phase === 'roll' && c.state.cty);
  await b.until((c) => c.state.phase === 'roll' && c.state.cty);
  const mover = a.state.cty.turn === a.state.me ? a : b;
  mover.send({ t: 'co', a: 'roll' });
  await a.until((c) => c.state.cty.moves === 1);
  assert.ok(a.state.cty.path.via.length > 0);
  assert.equal(a.state.cty.dice.length, 2);
});

test('SEO: phục vụ robots, sitemap, ảnh xem trước; link mời không bị canonical về trang chủ', async (t) => {
  const { port } = await setup(t);
  const get = (p) => fetch(`http://localhost:${port}${p}`);
  for (const [p, type] of [['/robots.txt', /^text\/plain/], ['/sitemap.xml', /^application\/xml/], ['/og.jpg', /^image\/jpeg/], ['/apple-touch-icon.png', /^image\/png/]]) {
    const res = await get(p);
    assert.equal(res.status, 200, p);
    assert.match(res.headers.get('content-type'), type, p);
  }
  assert.match((await get('/')).headers.get('link'), /rel="canonical"/);
  assert.equal((await get('/?ban=ABCD')).headers.get('link'), null);
  const html = await (await get('/?ban=ABCD')).text();
  assert.ok(!/rel="canonical"|og:url/.test(html), 'thẻ trong HTML sẽ kéo link mời về trang chủ');
  for (const tag of ['og:title', 'og:description', 'og:image', 'twitter:card']) assert.ok(html.includes(tag), tag);
  assert.equal(JSON.parse(html.split('application/ld+json">')[1].split('</script>')[0]).name, 'Chiếu Nhà');
});

test('thần bài nhập: chỉ 3 cây và xì dách, không lộ bài, ván mới thì hết', () => {
  const table = (game, spirit) => {
    const room = new Room('TEST', { game, times: { ...DEFAULT_TIMES, spirit }, onEmpty() {} });
    const ws = () => ({ readyState: 0, close() {} });
    const me = room.add({ name: 'An', ws: ws() });
    const you = room.add({ name: 'Bình', ws: ws() });
    room.newRound();
    for (const p of room.active) if (p.id !== room.bankerId) p.bet = 10000;
    room.deal();
    return { room, me, you };
  };
  for (const game of ['bacay', 'xidach']) {
    const { room, me, you } = table(game, 1);
    const view = room.viewFor(me);
    assert.ok([me.id, you.id].includes(view.spirit), game);
    assert.equal(room.viewFor(you).spirit, view.spirit, 'cả bàn thấy cùng một người');
    const other = view.players.find((p) => p.id === you.id).hands[0];
    if (!other.shown) assert.equal(other.cards, null);
    room.toWaiting();
    assert.equal(room.viewFor(me).spirit, null);
    room.destroy();
  }
  for (const [game, spirit] of [['tienlen', 1], ['bacay', 0]]) {
    const { room, me } = table(game, spirit);
    assert.equal(room.viewFor(me).spirit, null, game);
    room.destroy();
  }
  assert.deepEqual([[0, 1, 3], [2, 3, 1], [0, 13, 26]].map((c) => grandHand('bacay', c)), [false, true, true]);
  assert.deepEqual([[0, 12], [9, 8], [9, 6]].map((c) => grandHand('xidach', c)), [true, true, false]);
});

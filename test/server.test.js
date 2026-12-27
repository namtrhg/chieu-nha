import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createGame } from '../server.js';
import { Room, DEFAULT_TIMES } from '../room.js';

const times = { bet: 400, peek: 600, play: 600, dealer: 600, result: 150, grace: 150, botBet: [5, 20], botShow: [10, 40], botAct: [3, 10] };
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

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
    for (let i = 0; i < 300; i++) { if (fn(c)) return; await new Promise((r) => setTimeout(r, 10)); }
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
    for (const p of c.state.players) p.id === c.state.me ? assert.equal(p.cards.length, 3) : assert.equal(p.cards, null);
  }
  a.send({ t: 'show' }); b.send({ t: 'show' });
  await a.until((c) => c.state.phase === 'result');
  await a.until((c) => c.book.rows.length === 2);
  assert.equal(sum(a.book.rows.map((r) => r.net)), 0);
  assert.equal(a.book.history.length, 1);
  assert.ok(a.state.players.every((p) => p.cards && p.label));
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

test('chơi với máy nhiều ván, người thoát giữa ván không làm kẹt bàn', async (t) => {
  const { url } = await setup(t);
  const a = await client(url, { t: 'join', mode: 'create', name: 'An' });
  await a.until((c) => c.code);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'B' });
  await b.until((c) => c.code);
  for (let i = 0; i < 7; i++) a.send({ t: 'addBot' });
  await a.until((c) => c.state.players.length === 8);
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'peek');
  b.send({ t: 'leave' });
  for (let r = 0; r < 3; r++) {
    await a.until((c) => c.state.phase === 'betting');
    a.send({ t: 'bet', amount: 10000 });
    await a.until((c) => c.state.phase !== 'betting');
  }
  assert.equal(a.state.players.length, 7);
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
    for (const p of s.players) if (p !== me && !p.shown) assert.equal(p.cards, null);
    if (s.phase === 'betting' && !me.bet) a.send({ t: 'bet', amount: 30000 });
    if (s.phase === 'play' || s.phase === 'dealer') a.send({ t: 'stand' });
  });
  b.ws.on('message', () => { if (b.state?.phase === 'betting') b.send({ t: 'bet', amount: 20000 }); });
  a.send({ t: 'start' });
  await a.until((c) => (c.book?.history.length ?? 0) >= 2);
  assert.ok(seen.has('play'));
  for (const h of a.book.history) assert.equal(sum(Object.values(h.deltas)), 0);
  assert.equal(sum(a.book.rows.map((r) => r.net)), 0);
});

test('xì dách: cái xét từng nhà rồi rút tiếp, tiền đã xét không đổi', () => {
  const room = new Room('TEST', { game: 'xidach', times: DEFAULT_TIMES, onEmpty() {} });
  const [cai, x, y] = ['cai', 'x', 'y'].map((name) => room.add({ name, ws: { readyState: 0, close() {} } }));
  room.bankerId = cai.id;
  for (const p of [cai, x, y]) p.inRound = true;
  x.bet = y.bet = 10000;
  cai.cards = [9, 4]; // 10 + 5 = 15
  x.cards = [9 + 13, 5]; // 16
  y.cards = [9 + 26, 9 + 39]; // 20
  x.done = y.done = true;
  room.deck = [5 + 13]; // lá 6 → cái 21
  room.phase = 'play';
  room.endPlay();
  assert.equal(room.phase, 'dealer');
  room.checkOne(cai, x.id);
  assert.equal(x.delta, 10000);
  assert.equal(room.phase, 'dealer');
  room.hit(cai);
  room.stand(cai);
  assert.deepEqual([x.delta, y.delta, cai.delta], [10000, -10000, 0]);
  room.destroy();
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

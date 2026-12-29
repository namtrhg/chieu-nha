import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createGame } from '../server.js';
import { Race, MAX_ITEMS, RACE_TICKS } from '../shared/race/race.js';
import { botKeys, newBrain } from '../shared/race/bot.js';
import { KEY, SPEED, newRunner, solidAt, step } from '../shared/race/physics.js';
import { MAPS, MAP_IDS, randomMap } from '../shared/race/maps.js';
import { CHECKPOINTS, FINISH_X, TILE_DELAY, TILE_GONE, rollerAt } from '../shared/race/track.js';

/** Số ngẫu nhiên lặp lại được. */
function seeded(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const BOXES = MAPS.pho.boxes, TILES = MAPS.pho.tiles;
const world = (map = MAPS.pho) => ({ map, tiles: new Map(), slimes: [] });
const run = (r, keys, ticks, w = world(), from = 1) => {
  const events = [];
  for (let n = from; n < from + ticks; n++) events.push(...step(r, keys, n, w));
  return events;
};
const entrants = (count) => Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `P${i}`, look: i }));
/** Ván đã qua đếm ngược, mỗi người đứng cách xa nhau trên sân xuất phát. */
function started(count, opts) {
  const race = new Race(entrants(count), { rng: seeded(1), countdown: 0, ...opts });
  [...race.racers.values()].forEach((p, i) => Object.assign(p.r, { x: 2 + (i % 2) * 6, y: -5 + Math.floor(i / 2) * 3 }));
  return race;
}
const press = (race, id, k, a = null) => race.input(id, { s: race.racers.get(id).seq + 1, k, a });

test('chạy có đà, buông phím thì dừng, giữ Shift thì nhanh hơn nhưng hết hơi', () => {
  const r = newRunner(0, 0);
  step(r, KEY.right, 1, world());
  assert.ok(r.vx > 0 && r.vx < SPEED, 'tăng tốc dần chứ không vọt ngay');
  run(r, KEY.right, 8);
  assert.equal(r.vx, SPEED);
  run(r, 0, 8);
  assert.equal(r.vx, 0);
  run(r, KEY.right | KEY.sprint, 8);
  assert.ok(r.vx > SPEED);
  run(r, KEY.right | KEY.sprint, 60);
  assert.equal(r.tired, true);
});

test('nhảy qua được hố ở đường tắt, đi bộ thì rơi và sống lại ở cổng gần nhất', () => {
  const walker = Object.assign(newRunner(58, -4.3), { cp: 1 });
  const events = run(walker, KEY.right, 80);
  assert.ok(events.includes('fall') && events.includes('respawn'));
  assert.ok(Math.abs(walker.x - CHECKPOINTS[0].spawn.x) < 12, 'sống lại ở cổng 1');

  const jumper = Object.assign(newRunner(56, -4.3), { cp: 1 });
  const w = world();
  for (let n = 1; n < 26; n++) step(jumper, KEY.right | (jumper.x > 59.4 && jumper.z === 0 ? KEY.jump : 0), n, w);
  assert.ok(jumper.x > 62.3 && jumper.fall === 0, `qua hố, đang ở x=${jumper.x}`);
});

test('giữ phím nhảy không tự nhảy liên tục', () => {
  const r = newRunner(4, 0);
  const events = run(r, KEY.jump, 40);
  assert.equal(events.filter((e) => e === 'jump').length, 1);
});

test('cổng phải qua lần lượt: ở xa phía trước vẫn không tính nhảy cóc', () => {
  const r = newRunner(169.8, 0);
  run(r, KEY.right, 3);
  assert.equal(r.cp, 0);
  const first = newRunner(43.8, 0);
  assert.ok(run(first, KEY.right, 3).includes('checkpoint'));
  assert.equal(first.cp, 1);
  const cheat = Object.assign(newRunner(FINISH_X - .2, 0), { cp: 3 });
  run(cheat, KEY.right, 3);
  assert.equal(cheat.done, false);
});

test('ô sàn sập sau khi bị dẫm rồi mọc lại', () => {
  const w = world(), [x0, y0] = TILES[0];
  w.tiles.set(0, 100);
  assert.ok(solidAt(w, x0 + 1, y0 + 1, 100 + TILE_DELAY - 1));
  assert.ok(!solidAt(w, x0 + 1, y0 + 1, 100 + TILE_DELAY));
  assert.ok(solidAt(w, x0 + 1, y0 + 1, 100 + TILE_DELAY + TILE_GONE));
});

test('trong lúc đếm ngược không ai nhúc nhích; tin cũ, tin bậy, gửi dồn đều vô ích', () => {
  const race = new Race(entrants(2), { rng: seeded(2), countdown: 10 });
  const me = race.racers.get('p0'), x = me.r.x;
  for (let i = 0; i < 9; i++) { press(race, 'p0', KEY.right); race.tick(); }
  assert.equal(me.r.x, x);
  race.input('p0', { s: 1, k: KEY.left });
  race.input('p0', { s: 999, k: 'right' });
  race.input('p0', { s: 1000, k: 4096 });
  race.input('ai-đó', { s: 1, k: 1 });
  assert.equal(me.queue.length, 0);

  const honest = started(1), flood = started(1);
  for (let i = 0; i < 20; i++) {
    press(honest, 'p0', KEY.right);
    for (let j = 0; j < 10; j++) press(flood, 'p0', KEY.right);
    honest.tick(); flood.tick();
  }
  assert.equal(flood.racers.get('p0').r.x, honest.racers.get('p0').r.x);
});

test('nhặt hộp được đồ, túi chỉ chứa hai món', () => {
  const race = started(2), p = race.racers.get('p0');
  for (let i = 0; i < 4; i++) {
    Object.assign(p.r, BOXES[i], { vx: 0, vy: 0 });
    race.tick();
  }
  assert.equal(p.items.length, MAX_ITEMS);
  assert.ok(race.boxes[0] > race.n && race.boxes[1] > race.n);
  assert.equal(race.boxes[2], 0, 'túi đầy thì hộp còn nguyên');
});

test('vỏ chuối chỉ trượt người giẫm đầu tiên, và không bị dồn đòn ngay sau đó', () => {
  const race = started(3), [a, b, c] = ['p0', 'p1', 'p2'].map((id) => race.racers.get(id));
  Object.assign(a.r, { x: 6, y: 0, face: 0 });
  a.items = ['banana'];
  press(race, 'p0', KEY.use); race.tick();
  assert.equal(race.traps.length, 1);
  Object.assign(a.r, { x: 10, y: 0 });
  Object.assign(b.r, { x: race.traps[0].x, y: 0 });
  race.tick();
  assert.ok(b.r.slip > 0);
  assert.equal(race.traps.length, 0);
  assert.equal(a.hits, 1);

  race.traps.push({ id: 99, kind: 'banana', x: b.r.x, y: b.r.y, r: .75, owner: c.id, born: 0, until: 999 });
  race.tick();
  assert.equal(race.traps.length, 1, 'đang được yên nên chuối thứ hai không ăn');
});

test('bom nổ trễ, hất người đứng gần', () => {
  const race = started(2), a = race.racers.get('p0'), b = race.racers.get('p1');
  Object.assign(a.r, { x: 2, y: 0 });
  Object.assign(b.r, { x: 7.5, y: 0 });
  a.items = ['bomb'];
  press(race, 'p0', KEY.use, 0); race.tick();
  assert.equal(race.bombs.length, 1);
  assert.equal(b.r.stun, 0);
  press(race, 'p0', 0);
  for (let i = 0; i < 16; i++) race.tick();
  assert.ok(b.r.x > 8.5, `bị hất tới x=${b.r.x}`);
  assert.equal(b.hurt, 1);
  assert.equal(a.hurt, 0);
});

test('vũng nhầy làm chậm, tăng tốc làm nhanh', () => {
  const slow = Object.assign(newRunner(2, 0), {}), w = world();
  w.slimes.push({ x: 4, y: 0, r: 8 });
  run(slow, KEY.right, 12, w);
  assert.ok(slow.vx < SPEED * .6);
  const fast = Object.assign(newRunner(2, 0), { boost: 30 });
  run(fast, KEY.right, 12);
  assert.ok(fast.vx > SPEED * 1.3);
});

test('xếp hạng: ai về trước đứng trước, chưa về thì theo cổng rồi tới quãng đường', () => {
  const race = started(4);
  const [a, b, c, d] = ['p0', 'p1', 'p2', 'p3'].map((id) => race.racers.get(id));
  for (const [p, x, y] of [[a, FINISH_X - .1, -2], [b, FINISH_X - .25, 2]]) Object.assign(p.r, { x, y, cp: 4, vx: SPEED });
  Object.assign(c.r, { x: 100, y: 7, cp: 2 });
  Object.assign(d.r, { x: 120, y: 7, cp: 2 });
  press(race, 'p0', KEY.right); press(race, 'p1', KEY.right);
  race.tick(); race.tick();
  const { rows } = race.results();
  assert.deepEqual(rows.map((r) => r.id), ['p0', 'p1', 'p3', 'p2']);
  assert.deepEqual(rows.slice(0, 2).map((r) => r.points), [100, 80]);
  assert.ok(rows[0].time > 0 && rows[2].time === null);
  assert.ok(rows[2].points > rows[3].points && rows[2].points <= 30);
});

test('hết 90 giây thì dừng hẳn; người rớt hay rời không làm kẹt ván', () => {
  const race = started(3);
  race.drop('p1');
  race.leave('p2');
  for (let i = 0; i < RACE_TICKS - 1; i++) race.tick();
  assert.equal(race.over, false);
  race.tick();
  assert.equal(race.over, true);
  const n = race.n;
  race.tick();
  assert.equal(race.n, n);
  assert.equal(race.results().rows.length, 3);

  const empty = started(2);
  empty.leave('p0'); empty.leave('p1');
  empty.tick();
  assert.equal(empty.over, true);
});

for (const map of Object.values(MAPS)) {
  test(`${map.name}: chỗ sống lại có sàn, 12 người máy đa số về đích trong 90 giây`, () => {
    for (const c of CHECKPOINTS) {
      assert.ok(solidAt(world(map), c.spawn.x, c.spawn.y, 0), `chỗ sống lại x=${c.spawn.x} bị hổng`);
      assert.ok(map.bumpers.every((b) => Math.hypot(b.x - c.spawn.x, b.y - c.spawn.y) > b.r + 1), 'nấm đứng ngay chỗ sống lại');
      assert.ok(map.rollers.every((o) => Math.abs(o.x - c.spawn.x) > o.r + 1), 'xe chạy ngang chỗ sống lại');
    }
    for (const l of map.routes) {
      for (const path of [l.main, l.cut ?? l.main]) assert.ok(path.every(([x], i) => i === 0 || x > path[i - 1][0]), 'mốc của người máy phải tiến dần');
    }
    let finished = 0, total = 0;
    for (const seed of [3, 4, 5]) {
      const rng = seeded(seed);
      const race = new Race(entrants(12), { rng, map });
      const brains = new Map([...race.racers.keys()].map((id) => [id, newBrain(rng)]));
      while (!race.over) {
        for (const p of race.racers.values()) race.input(p.id, { s: p.seq + 1, ...botKeys(race, p, brains.get(p.id), rng) });
        race.tick();
        assert.equal(race.snapshot().m, map.id);
      }
      const { rows } = race.results();
      finished += rows.filter((r) => r.time !== null).length;
      total += rows.length;
      assert.ok(rows.every((r) => r.time === null || r.time > 20), 'không ai về nhanh bất thường');
    }
    assert.ok(finished / total > .7, `chỉ ${finished}/${total} về đích`);
  });
}

test('lò xo nào cũng đưa người qua được khe, kể cả khi không giữ Shift', () => {
  for (const map of Object.values(MAPS)) {
    for (const spring of map.springs) {
      for (const keys of [KEY.right, KEY.right | KEY.sprint]) {
        const r = newRunner(spring.x - 2, spring.y), w = world(map);
        const events = [];
        // chạy tới lúc chạm đất lần đầu sau khi bật thì thôi
        for (let n = 1; n < 45 && !(events.includes('spring') && r.z === 0 && !events.slice(-1).includes('spring')); n++) events.push(...step(r, keys, n, w));
        assert.ok(events.includes('spring') && !events.includes('fall') && r.fall === 0 && r.x > spring.x + 4, `${map.name}: lò xo x=${spring.x}, đáp ở ${r.x}`);
      }
    }
  }
});

test('xe chạy ngang tông văng, nhảy đúng lúc thì qua đầu; nấm nảy hất ngược; băng thì trượt', () => {
  const o = MAPS.pho.rollers[0];
  const n = 1, at = rollerAt(o, n);
  const hit = newRunner(at.x, at.y), flying = Object.assign(newRunner(at.x, at.y), { z: 1.5, vz: 2 });
  assert.ok(step(hit, 0, n, world()).includes('crash') && hit.stun > 0);
  assert.ok(!step(flying, 0, n, world()).includes('crash'));

  const bumper = MAPS.hoicho.bumpers[0];
  const bounced = Object.assign(newRunner(bumper.x - 1.2, bumper.y), { vx: SPEED });
  assert.ok(run(bounced, KEY.right, 3, world(MAPS.hoicho)).includes('boing'));
  assert.ok(bounced.vx < 0);

  const skate = Object.assign(newRunner(20, 0), { vx: SPEED }), walk = Object.assign(newRunner(4, 0), { vx: SPEED });
  run(skate, 0, 6, world(MAPS.tuyet));
  run(walk, 0, 6, world(MAPS.tuyet));
  assert.equal(walk.vx, 0);
  assert.ok(skate.vx > 4, 'buông phím trên băng vẫn còn trôi');
});

test('chọn đường ngẫu nhiên không lặp lại đường vừa chạy', () => {
  const rng = seeded(9);
  let last = null;
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const id = randomMap(last, rng);
    assert.notEqual(id, last);
    seen.add(last = id);
  }
  assert.equal(seen.size, MAP_IDS.length);
});

// ---------- qua mạng thật ----------
const times = { tick: 5, countdown: 20, raceTicks: 200, finished: 40, podium: 20000, result: 9000, grace: 150, bye: 60, keep: 400, botFun: [5, 20] };

async function client(url, join) {
  const ws = new WebSocket(url);
  await once(ws, 'open');
  const c = { ws, state: null, race: null, snaps: 0, send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 'state') c.state = m;
    if (m.t === 'race') { c.race = m; c.snaps++; }
    if (m.t === 'joined') Object.assign(c, { code: m.code, token: m.token });
  });
  c.until = async (fn) => {
    for (let i = 0; i < 800; i++) { if (fn(c)) return; await new Promise((r) => setTimeout(r, 5)); }
    throw new Error('hết giờ chờ: ' + fn);
  };
  c.send(join);
  return c;
}
const at = (c, id) => c.race.p.find((row) => row[0] === id);

test('phòng đua qua mạng: sẵn sàng, đếm ngược, chạy, rớt rồi vào lại, bảng kết quả, chơi lại, về sảnh', async (t) => {
  const g = createGame({ times });
  g.server.listen(0);
  await once(g.server, 'listening');
  t.after(() => { for (const r of [...g.rooms.values()]) r.destroy(); g.wss.clients.forEach((w) => w.terminate()); g.server.close(); });
  const url = `ws://localhost:${g.server.address().port}`;

  const a = await client(url, { t: 'join', mode: 'create', name: 'An', game: 'chaos' });
  await a.until((c) => c.code && c.state);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await a.until((c) => c.state.players.length === 2);
  assert.equal(a.state.game, 'chaos');
  assert.equal(a.state.mapChoice, 'random');
  b.send({ t: 'setMap', map: 'cho' }); // không phải chủ bàn thì thôi
  a.send({ t: 'setMap', map: '__proto__' });
  a.send({ t: 'setMap', map: 'tuyet' });
  await b.until((c) => c.state.mapChoice === 'tuyet');
  b.send({ t: 'ready', on: true });
  await a.until((c) => c.state.players.some((p) => p.name === 'Bình' && p.ready));
  a.send({ t: 'addBot' });
  await a.until((c) => c.state.players.length === 3);

  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'countdown' && c.race);
  await a.until((c) => c.state.phase === 'racing');
  const me = a.state.me, x = at(a, me)[1];
  let s = 0;
  const typing = setInterval(() => a.send({ t: 'ri', s: ++s, k: KEY.right }), 5);
  await a.until((c) => at(c, me)[1] > x + 2);
  await b.until((c) => at(c, me)[1] > x + 2); // người kia cũng thấy
  clearInterval(typing);
  assert.equal(a.race.m, 'tuyet');
  assert.ok(a.race.me.ack > 0);
  assert.equal(b.race.me.ack, -1, 'phần riêng của ai người nấy nhận');

  // máy khách không tự khai được vị trí
  a.send({ t: 'ri', s: ++s, k: 0, x: 500, place: 1, r: { x: 500 } });
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(at(a, me)[1] < 40);

  b.ws.terminate();
  const b2 = await client(url, { t: 'resume', code: a.code, token: b.token });
  await b2.until((c) => c.race && c.race.me);
  assert.equal(b2.state.phase, 'racing');

  await a.until((c) => c.state.phase === 'result');
  assert.equal(a.state.race.rows.length, 3);
  assert.ok(a.state.race.rows.every((r) => r.total === r.points));
  assert.equal(a.state.players.find((p) => p.id === me).score, a.state.race.rows.find((r) => r.id === me).total);

  b2.send({ t: 'lobby' }); // chỉ chủ bàn mới cho cả phòng về sảnh
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'countdown');
  await a.until((c) => c.state.phase === 'result');
  a.send({ t: 'lobby' });
  await a.until((c) => c.state.phase === 'waiting');
  assert.equal(a.state.race, null);
  assert.ok(a.state.players.filter((p) => !p.bot).every((p) => !p.ready));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createGame } from '../server.js';
import { GpRace, gridSlot } from '../shared/gp/race.js';
import { gpBotKeys, newDriver } from '../shared/gp/bot.js';
import { KEY, MAX_COINS, ROCKET, TOP, driftLevel, heightOf, newCar, step } from '../shared/gp/car.js';
import { ITEMS } from '../shared/gp/items.js';
import { CIRCUIT_IDS, locate, pointAt, randomCircuit, trackById } from '../shared/gp/track.js';
import { createSplits, nextCorner } from '../public/gp/timing.js';

/** Số ngẫu nhiên lặp lại được. */
function seeded(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const entrants = (count) => Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `P${i}`, look: i }));

function onStraight(track) {
  const at = pointAt(track, 0, 0);
  const car = newCar(at.x, at.y, at.h, at.i);
  return car;
}
const drive = (car, k, ticks, track, opts = { live: true }) => {
  for (let i = 0; i < ticks; i++) step(car, { k, a: null }, track, opts);
  return car;
};

test('đường đua: khép kín, đủ rộng, không tự cắt, biểu tốc độ có điểm phanh', () => {
  for (const id of CIRCUIT_IDS) {
    const t = trackById(id);
    assert.ok(t.length > 1800 && t.length < 3000, id);
    for (let i = 0; i < t.n; i++) {
      const a = t.samples[i], b = t.samples[(i + 1) % t.n];
      assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 3, `${id}: đứt ở mẫu ${i}`);
      assert.ok(1 / Math.max(1e-6, Math.abs(a.k)) > 18, `${id}: cua gắt quá ở mẫu ${i}`);
      assert.ok(a.speed > 10 && a.speed < 110, `${id}: tốc độ đường đẹp lạ ở mẫu ${i}`);
    }
    for (let i = 0; i < t.n; i += 5) for (let j = i + 60; j < t.n; j += 5) {
      if ((i - j + t.n) % t.n < 60) continue;
      const a = t.samples[i], b = t.samples[j];
      assert.ok(Math.hypot(b.x - a.x, b.y - a.y) > 30, `${id}: hai đoạn chồng nhau ${i}/${j}`);
    }
    const p = pointAt(t, 500, 4), back = locate(t, p.x, p.y, p.i);
    assert.ok(Math.abs(back.s - 500) < 1.5 && Math.abs(back.d - 4) < .3, id);
    assert.ok(CIRCUIT_IDS.includes(randomCircuit(id)) && randomCircuit(id) !== id);
  }
});

test('xe: đạp ga thì lên số, phanh thì đứng lại, đèn đỏ thì chưa được chạy', () => {
  const t = trackById('vinh');
  const car = onStraight(t), x = car.x, y = car.y;
  drive(car, KEY.gas, 20, t, { live: false });
  assert.ok(Math.hypot(car.x - x, car.y - y) < .1, 'chưa tắt đèn đã nhúc nhích');
  drive(car, KEY.gas, 80, t);
  assert.ok(car.u > TOP * .9 && car.gear >= 6, `4 giây mới được ${car.u} m/s, số ${car.gear}`);
  const fast = car.u;
  drive(car, KEY.brake, 20, t);
  assert.ok(car.u < fast - 20, `phanh 1 giây chỉ còn ${car.u}`);
});

test('xe: cùng một chuỗi phím thì máy khách đoán ra đúng như máy chủ', () => {
  const t = trackById('doi');
  const a = onStraight(t), b = onStraight(t);
  const rand = seeded(5);
  for (let i = 0; i < 300; i++) {
    const k = KEY.gas | (rand() < .3 ? KEY.left : 0) | (rand() < .3 ? KEY.right : 0) | (rand() < .4 ? KEY.drift : 0);
    step(a, { k, a: null }, t, { live: true });
    step(b, { k, a: null }, t, { live: true });
  }
  assert.deepEqual(a, b);
  assert.ok([a.x, a.y, a.h, a.u, a.v, a.r].every(Number.isFinite));
});

test('chặng đua: lưới sau vạch, máy đua chạy trọn một vòng rồi xếp hạng', () => {
  const race = new GpRace(entrants(6), { map: 'vinh', countdown: 20, laps: 1 });
  const slots = [...race.racers.values()].map((p) => p.car.s).sort((a, b) => b - a);
  assert.deepEqual(slots, Array.from({ length: 6 }, (_, i) => gridSlot(race.track, i).s));
  const brains = new Map([...race.racers.keys()].map((id, i) => [id, newDriver(seeded(i + 1))]));
  const seen = new Set();
  for (let n = 0; n < 4000 && !race.over; n++) {
    for (const [id, brain] of brains) race.input(id, { s: ++brain.seq, ...gpBotKeys(race, race.racers.get(id), brain) });
    race.tick();
    if (n % 2 === 0) for (const e of race.snapshot().ev) seen.add(e[0]);
  }
  assert.ok(race.over);
  const { rows, records } = race.results();
  assert.equal(rows.length, 6);
  assert.ok(rows.every((r) => r.time > 35 && r.time < 120), JSON.stringify(rows.map((r) => r.time)));
  assert.deepEqual(rows.map((r) => r.time), rows.map((r) => r.time).sort((a, b) => a - b));
  assert.equal(rows[0].points, 100);
  assert.ok(seen.has('finish'));
  assert.ok(records.speed.kmh > 160);
});

test('chặng đua: phím rác bị bỏ, chưa qua nửa vòng thì không ăn gian được vòng', () => {
  const race = new GpRace(entrants(1), { map: 'doi', countdown: 0, laps: 1 });
  const p = race.racers.get('p0');
  race.input('p0', { s: 'x', k: 1 });
  race.input('p0', { s: 1, k: {} });
  race.input('p0', null);
  race.input('lạ', { s: 2, k: 1 });
  assert.equal(p.queue.length, 0);
  race.input('p0', { s: 3, k: 1, a: 99 });
  assert.equal(p.queue[0].a, 1);
  // qua vạch, lùi lại, rồi qua lần nữa
  p.car.s = race.track.length - 1; race.count(p, race.track.length - 2);
  p.car.s = 1; race.count(p, race.track.length - 1);
  assert.equal(p.lap, 1);
  p.car.s = race.track.length - 1; race.count(p, 1);
  assert.equal(p.lap, 0);
  p.car.s = 1; race.count(p, race.track.length - 1);
  assert.equal(p.lap, 1);
  assert.equal(p.place, null);
  p.car.s = 1; race.count(p, race.track.length - 1); // chưa chạy quá nửa vòng
  assert.equal(p.lap, 1);
});

/** Giữ xe đứng nguyên một chỗ trong lúc chạy vật lý, để thử drift mà không đâm rào. */
function pinned(car, input, ticks, track) {
  const at = { x: car.x, y: car.y, h: car.h, i: car.i, s: car.s, d: car.d }, events = [];
  for (let i = 0; i < ticks; i++) {
    events.push(...step(car, input, track, { live: true }));
    Object.assign(car, at);
  }
  return events;
}
/** Đặt xe của một người vào đúng chỗ trên đường. */
const put = (race, p, s, d = 0, u = 30) => Object.assign(p.car, pointAt(race.track, s, d), { s, d, u });

test('drift: nhấn thì nhún, giữ đủ lâu rồi buông thì được bứt tốc theo ba cấp, nhấp một cái thì không', () => {
  const t = trackById('vinh');
  const car = drive(onStraight(t), KEY.gas, 60, t);
  const keys = { k: KEY.gas | KEY.right | KEY.drift, a: null };
  assert.ok(pinned(car, keys, 1, t).includes('hop') && heightOf(car) > 0, 'chưa nhún');
  pinned(car, keys, 7, t);
  assert.ok(car.drift === 1 && car.slide && heightOf(car) === 0, 'chưa vào drift');
  const quick = { ...car };
  assert.ok(!pinned(quick, { k: KEY.gas, a: null }, 1, t).includes('turbo'));
  assert.equal(quick.turbo, 0);
  const got = [];
  for (let i = 0; i < 50; i++) { pinned(car, keys, 1, t); if (driftLevel(car) !== got.at(-1)) got.push(driftLevel(car)); }
  assert.deepEqual(got, [0, 1, 2, 3]);
  assert.ok(pinned(car, { k: KEY.gas, a: null }, 1, t).includes('turbo'));
  assert.ok(car.turbo > 1.4 && !car.drift);
});

test('bục nhảy: lao qua thì bay, bấm DRIFT trên không là làm trò, chạm đất được bứt', () => {
  for (const id of CIRCUIT_IDS) {
    const t = trackById(id);
    for (const jump of t.jumps) {
      for (const trick of [false, true]) {
        const at = pointAt(t, jump.s - 3, 0);
        const car = Object.assign(newCar(at.x, at.y, at.h, at.i), { s: jump.s - 3, u: 35 });
        const events = [];
        let high = 0;
        for (let i = 0; i < 30; i++) {
          events.push(...step(car, { k: KEY.gas | (trick && i === 6 ? KEY.drift : 0), a: null }, t, { live: true }));
          high = Math.max(high, heightOf(car));
        }
        assert.ok(events.includes('jump') && high > 1.5 && car.air === 0, `${id} ${jump.s}: ${events} ${high}`);
        assert.equal(events.includes('trick'), trick, `${id}: ${events}`);
        assert.equal(events.includes('land'), !trick);
      }
    }
  }
});

test('xuất phát tên lửa: bấm ga đúng lúc thì bứt, giữ từ sớm thì chết máy, không bấm thì thôi', () => {
  const t = trackById('vinh');
  const start = (held) => {
    const car = onStraight(t), events = [];
    for (let i = 60; i > 0; i--) step(car, { k: i <= held ? KEY.gas : 0, a: null }, t, { live: false });
    for (let i = 0; i < 16; i++) events.push(...step(car, { k: KEY.gas, a: null }, t, { live: true }));
    return { car, events };
  };
  const plain = start(0), rocket = start(Math.round((ROCKET[0] + ROCKET[1]) / 2)), early = start(ROCKET[1] + 10);
  assert.deepEqual(plain.events, []);
  assert.ok(rocket.events.includes('rocket') && rocket.car.u > plain.car.u + 8, `${rocket.car.u} so với ${plain.car.u}`);
  assert.ok(early.events.includes('stall') && early.car.u < 1, `${early.car.u}`);
});

test('vạch tăng tốc đẩy xe đi; bị quay mòng mòng thì phím không ăn', () => {
  for (const id of CIRCUIT_IDS) {
    const t = trackById(id), pad = t.pads[0];
    const car = Object.assign(newCar(0, 0, 0, 0), pointAt(t, pad.s - 2, pad.d), { s: pad.s - 2, d: pad.d, u: 30 });
    assert.ok(step(car, { k: KEY.gas, a: null }, t, { live: true }).includes('pad'), id);
    assert.ok(car.turbo > 0);
  }
  const t = trackById('vinh');
  const car = drive(onStraight(t), KEY.gas, 40, t);
  const h = car.h, u = car.u;
  car.spin = 1.1;
  drive(car, KEY.gas | KEY.left, 15, t);
  assert.ok(car.u < u - 15 && Math.abs(car.h - h) < .05);
});

test('xu: chạy qua thì nhặt, mỗi xu chạy nhanh hơn một chút, ăn đòn thì rơi', () => {
  const race = new GpRace(entrants(1), { map: 'vinh', countdown: 0 });
  race.n = 100;
  const [a] = race.active(), coin = race.track.coins[0];
  put(race, a, coin.s, coin.d);
  race.takeCoins(race.active());
  race.takeCoins(race.active());
  assert.equal(a.car.coins, 1);
  assert.equal(race.snapshot().cx[0], '0');
  race.n += 121;
  assert.equal(race.snapshot().cx[0], '1');
  a.car.coins = MAX_COINS;
  race.n++;
  race.takeCoins(race.active());
  assert.equal(a.car.coins, MAX_COINS);
  race.zap(a, null, 'dua');
  assert.equal(a.car.coins, MAX_COINS - 3);
  const t = race.track;
  const poor = drive(onStraight(t), KEY.gas, 100, t), rich = drive(Object.assign(onStraight(t), { coins: MAX_COINS }), KEY.gas, 100, t);
  assert.ok(rich.u > poor.u + 4, `${rich.u} so với ${poor.u}`);
});

test('hộp quà: chạy qua thì được một món, hộp biến mất rồi mọc lại', () => {
  const race = new GpRace(entrants(2), { map: 'vinh', countdown: 0, random: seeded(3) });
  const [a] = race.active(), box = race.track.boxes[0];
  race.n = -100;
  assert.ok(!race.snapshot().bx.includes('0'), 'đang đếm đèn mà hộp đã biến mất');
  race.n = 1;
  put(race, a, box.s, box.d);
  race.pickUp(race.active());
  assert.ok(ITEMS[a.item] && race.own(a.id).item === a.item);
  const got = a.item;
  race.use(a);
  assert.equal(a.item, got, 'hộp chưa quay xong mà đã dùng được');
  const snap = race.snapshot();
  assert.equal(snap.bx[0], '0');
  assert.equal(snap.bx.length, race.track.boxes.length);
  assert.deepEqual(snap.ev.map((e) => e[0]), ['pickup']);
  race.n += 61;
  assert.equal(race.snapshot().bx[0], '1');
});

test('đồ chọc nhau: vỏ dưa, dép bay, loa phường; nón bảo hiểm đỡ được', () => {
  const fresh = () => {
    const race = new GpRace(entrants(2), { map: 'vinh', countdown: 0 });
    race.n = 100;
    const [a, b] = race.active();
    a.lap = b.lap = 1;
    return { race, a, b };
  };
  const types = (race) => race.snapshot().ev.map((e) => e[0]);

  { // vỏ dưa thả sau đuôi, ai cán thì quay; bấm giữ chỉ dùng một lần
    const { race, a, b } = fresh();
    put(race, a, 200); put(race, b, 120);
    a.item = 'dua';
    race.input(a.id, { s: 1, k: KEY.item });
    race.tick();
    assert.ok(!a.item && race.objects.length === 1);
    a.item = 'non';
    race.input(a.id, { s: 2, k: KEY.item });
    race.tick();
    assert.equal(a.item, 'non', 'giữ phím mà dùng thêm món nữa');
    const peel = race.objects[0];
    put(race, b, peel.s, peel.d);
    race.stepObjects(race.active());
    assert.ok(b.car.spin > 0 && a.zaps === 1 && !race.objects.length);
    assert.ok(types(race).includes('hit:dua'));
  }
  { // có nón thì đỡ được một lần
    const { race, a, b } = fresh();
    put(race, a, 100); put(race, b, 140);
    b.item = 'non'; race.use(b);
    a.item = 'loa'; race.use(a);
    assert.ok(!b.car.slow && !b.car.shield && !a.zaps);
    assert.ok(types(race).includes('block'));
  }
  { // chùm ớt dùng được ba lần
    const { race, a } = fresh();
    a.item = 'ot3'; a.uses = ITEMS.ot3.uses;
    for (let i = 3; i > 0; i--) { assert.equal(a.item, 'ot3'); a.car.turbo = 0; race.use(a); assert.ok(a.car.turbo > 1); }
    assert.equal(a.item, null);
  }
  { // cà phê đậm: không ăn đòn, tông ai người đó văng
    const { race, a, b } = fresh();
    put(race, a, 100); put(race, b, 102);
    a.item = 'cf'; race.use(a);
    race.zap(a, b, 'dep');
    assert.ok(!a.car.spin);
    race.collide(race.active());
    assert.ok(b.car.spin > 0 && !a.car.spin && a.zaps === 1);
    assert.ok(types(race).includes('hit:cf'));
  }
  { // loa chỉ làm chậm người đang chạy trước
    const { race, a, b } = fresh();
    put(race, a, 100); put(race, b, 140);
    b.item = 'loa'; race.use(b);
    assert.ok(!a.car.slow);
    a.item = 'loa'; race.use(a);
    assert.ok(b.car.slow > 0 && !b.car.spin);
  }
  { // dép lượn tới xe phía trước, kể cả khi nó chạy lệch làn
    const { race, a, b } = fresh();
    put(race, a, 100); put(race, b, 160, 4);
    a.item = 'dep'; race.use(a);
    for (let i = 0; i < 60 && race.objects.length; i++) { race.n++; race.stepObjects(race.active()); }
    assert.ok(b.car.spin > 0 && !a.car.spin);
    assert.ok(types(race).includes('hit:dep'));
  }
});

test('máy đua chùng lại khi dẫn xa, người chơi thì không bị chỉnh tốc độ', () => {
  const race = new GpRace([{ ...entrants(1)[0] }, { id: 'may', name: 'Máy', look: 1, bot: true }], { map: 'doi', countdown: 0 });
  const me = race.racers.get('p0'), bot = race.racers.get('may');
  me.lap = bot.lap = 1;
  put(race, me, 100); put(race, bot, 300);
  assert.ok(race.pace(bot) < 1);
  assert.equal(race.pace(me), 1);
  put(race, bot, 110);
  assert.equal(race.pace(bot), 1);
});

test('bấm giờ từng đoạn: tím, xanh, vàng và chênh lệch so với vòng tốt nhất', () => {
  const splits = createSplits(900), seen = [];
  let t = 0;
  // mỗi vòng một tốc độ đều: 30 m/s, rồi nhanh hơn, rồi chậm hơn
  for (const [lap, speed] of [[1, 30], [2, 36], [3, 25]]) {
    for (let s = 0; s < 900; s += speed / 20) {
      const done = splits.pass('toi', lap, s, t, true);
      if (done) seen.push(done);
      if (lap === 2 && Math.abs(s - 450) < speed / 40) assert.ok(splits.delta('toi', s, t) < -2, 'vòng nhanh hơn phải ra số âm');
      if (lap === 3 && Math.abs(s - 450) < speed / 40) assert.ok(splits.delta('toi', s, t) > 4, 'vòng chậm hơn phải ra số dương');
      t += .05;
    }
  }
  assert.deepEqual(seen.map((d) => d.sector), [0, 1, 2, 0, 1, 2, 0, 1]);
  assert.deepEqual(seen.slice(3, 6).map((d) => d.kind), ['best', 'best', 'best']);
  assert.equal(seen[7].kind, 'slow');
  assert.ok(Math.abs(seen[4].time - 300 / 36) < .1);
  // tải lại trang giữa vòng thì không bịa ra giờ đoạn
  const late = createSplits(900);
  assert.equal(late.pass('toi', 2, 500, 40, true), null);
  assert.equal(late.pass('toi', 2, 601, 43, true), null);
});

test('báo khúc cua: đúng hướng, đúng tốc độ, không báo khúc đang đứng trong đó', () => {
  for (const id of CIRCUIT_IDS) {
    const track = trackById(id);
    let found = 0;
    for (let s = 0; s < track.length; s += 10) {
      const next = nextCorner(track, s);
      if (!next) continue;
      found++;
      assert.ok(next.dist >= 0 && next.dist <= 220, id);
      assert.ok(next.kmh > 40 && next.kmh < 230, id);
      assert.equal(Math.sign(track.samples[pointAt(track, s + next.dist + 1).i].k) > 0, next.right, `${id}: sai hướng ở ${s}`);
    }
    assert.ok(found > 20, id);
  }
});

// ---------- qua mạng thật ----------
const times = { tick: 5, gpCountdown: 20, gpTicks: 160, finished: 40, podium: 20000, result: 9000, grace: 150, bye: 60, keep: 400, botFun: [5, 20], emote: 1 };

async function client(url, join) {
  const ws = new WebSocket(url);
  await once(ws, 'open');
  const c = { ws, state: null, race: null, emotes: [], send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 'state') c.state = m;
    if (m.t === 'race') c.race = m;
    if (m.t === 'emote') c.emotes.push([m.id, m.kind]);
    if (m.t === 'joined') Object.assign(c, { code: m.code, token: m.token });
  });
  c.until = async (fn) => {
    for (let i = 0; i < 800; i++) { if (fn(c)) return; await new Promise((r) => setTimeout(r, 5)); }
    throw new Error('hết giờ chờ: ' + fn);
  };
  c.send(join);
  return c;
}

test('phòng Đua Công Thức qua mạng: chọn đường, thêm máy, đua, cà khịa giữa chặng, bảng kết quả', async (t) => {
  const g = createGame({ times });
  g.server.listen(0);
  await once(g.server, 'listening');
  t.after(() => { for (const r of [...g.rooms.values()]) r.destroy(); g.wss.clients.forEach((w) => w.terminate()); g.server.close(); });
  const url = `ws://localhost:${g.server.address().port}`;

  const a = await client(url, { t: 'join', mode: 'create', name: 'An', game: 'congthuc' });
  await a.until((c) => c.code && c.state);
  const b = await client(url, { t: 'join', mode: 'code', code: a.code, name: 'Bình' });
  await a.until((c) => c.state.players.length === 2);
  assert.equal(a.state.game, 'congthuc');
  a.send({ t: 'setMap', map: 'tuyet' }); // đường của Chaos Race thì không nhận
  a.send({ t: 'setMap', map: 'doi' });
  await b.until((c) => c.state.mapChoice === 'doi');
  b.send({ t: 'ready', on: true });
  await a.until((c) => c.state.players.some((p) => p.name === 'Bình' && p.ready));
  a.send({ t: 'addBot' });
  await a.until((c) => c.state.players.length === 3);
  a.send({ t: 'start' });
  await a.until((c) => c.state.phase === 'racing' && c.race);
  assert.equal(a.race.m, 'doi');
  assert.equal(a.race.p.length, 3);
  const me = a.state.me, row = () => a.race.p.find((r) => r[0] === me), x = row()[1], y = row()[2];
  let s = 0;
  const typing = setInterval(() => a.send({ t: 'ri', s: ++s, k: KEY.gas }), 5);
  t.after(() => clearInterval(typing));
  await a.until(() => Math.hypot(row()[1] - x, row()[2] - y) > 3);
  a.send({ t: 'emote', kind: 'khoc' });
  await b.until((c) => c.emotes.some(([id, kind]) => id === me && kind === 'khoc'));
  await a.until((c) => c.state.phase === 'result');
  clearInterval(typing);
  assert.equal(a.state.race.rows.length, 3);
  a.send({ t: 'lobby' });
  await a.until((c) => c.state.phase === 'waiting');
  a.send({ t: 'setGame', game: 'chaos' }); // đổi trò thì đường đã chọn không còn hợp lệ
  await a.until((c) => c.state.game === 'chaos');
  assert.equal(a.state.mapChoice, 'random');
});

/** Chạy một vòng chỉ với trợ lái; push là phím trái phải người chơi giữ. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createGame } from '../server.js';
import { GpRace, gridSlot } from '../shared/gp/race.js';
import { gpBotKeys, newDriver } from '../shared/gp/bot.js';
import { KEY, newCar, step } from '../shared/gp/car.js';
import { CIRCUIT_IDS, locate, pointAt, randomCircuit, trackById } from '../shared/gp/track.js';
import { createSplits, nextCorner } from '../public/gp/timing.js';
import { brakeHelp, createSteerHelp } from '../public/gp/assist.js';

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
  assert.ok(car.u > 45 && car.gear >= 4, `4 giây mới được ${car.u} m/s, số ${car.gear}`);
  const fast = car.u;
  drive(car, KEY.brake, 20, t);
  assert.ok(car.u < fast - 20, `phanh 1 giây chỉ còn ${car.u}`);
});

test('xe: cùng một chuỗi phím thì máy khách đoán ra đúng như máy chủ', () => {
  const t = trackById('doi');
  const a = onStraight(t), b = onStraight(t);
  const rand = seeded(5);
  for (let i = 0; i < 300; i++) {
    const k = KEY.gas | (rand() < .3 ? KEY.left : 0) | (rand() < .3 ? KEY.right : 0) | (rand() < .1 ? KEY.boost : 0);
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
  assert.ok(rows.every((r) => r.time > 30 && r.time < 120), JSON.stringify(rows.map((r) => r.time)));
  assert.deepEqual(rows.map((r) => r.time), rows.map((r) => r.time).sort((a, b) => a - b));
  assert.equal(rows[0].points, 100);
  assert.ok(seen.has('finish'));
  assert.ok(records.speed.kmh > 200);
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

test('cánh chủ động tự mở trên đoạn thẳng; chế độ vượt chỉ có khi được cấp quyền', () => {
  const t = trackById('vinh');
  const plain = drive(onStraight(t), KEY.gas, 80, t);
  assert.ok(plain.aero && !plain.ovt);
  assert.equal(drive({ ...plain }, KEY.brake, 1, t).aero, false, 'đạp phanh mà cánh còn mở');
  assert.equal(drive({ ...plain }, KEY.gas | KEY.overtake, 1, t).ovt, false, 'không bám ai mà vẫn vượt được');
  const env = { live: true, ovt: true };
  const boosted = drive({ ...plain }, KEY.gas | KEY.overtake, 1, t, env);
  drive(boosted, KEY.gas, 19, t, env); // bấm một lần là giữ
  assert.ok(boosted.ovt);
  assert.ok(boosted.u > drive({ ...plain }, KEY.gas, 20, t).u + .3, 'được thêm điện mà không nhanh hơn');
  assert.equal(drive(boosted, KEY.brake, 1, t, env).ovt, false);
});

test('chặng đua: bám dưới một giây từ vòng 2 thì được quyền vượt, giữ thêm một lúc rồi hết', () => {
  const race = new GpRace(entrants(2), { map: 'vinh', countdown: 0 });
  const [a, b] = race.active();
  const put = (p, s) => Object.assign(p.car, { s, d: 0, u: 60 });
  put(a, 100); put(b, 140);
  race.air(race.active());
  assert.equal(a.charge, 0, 'vòng 1 đã được vượt');
  a.lap = b.lap = 2;
  race.air(race.active());
  assert.ok(a.charge > 0 && race.own(a.id).ovt);
  assert.equal(b.charge, 0, 'xe dẫn đầu không được');
  put(b, 400);
  for (let i = 0; i < 59; i++) race.air(race.active());
  assert.equal(a.charge, 1);
  race.air(race.active());
  assert.equal(race.own(a.id).ovt, false);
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
function assistedLap(map, push) {
  const race = new GpRace(entrants(1), { map, countdown: 0, laps: 1 });
  const me = race.racers.get('p0'), pilot = createSteerHelp();
  let seq = 0, off = 0, walls = 0;
  while (!me.place && race.n < 3000) {
    const { a, reset } = pilot.drive(race.track, me.car, push(race.n));
    const k = brakeHelp(race.track, me.car, KEY.gas | (reset ? KEY.reset : 0), true);
    race.input('p0', { s: ++seq, k, a });
    race.tick();
    walls += race.snapshot().ev.filter((e) => e[0] === 'wall').length;
    if (me.car.off > 1) off++;
  }
  return { done: !!me.place, off: off / race.n, walls };
}

test('trợ lái: không đụng phím vẫn chạy trọn vòng trên đường', () => {
  for (const map of CIRCUIT_IDS) {
    const run = assistedLap(map, () => 0);
    assert.ok(run.done && run.off < .05 && run.walls === 0, `${map}: ${JSON.stringify(run)}`);
  }
});

test('trợ lái: giữ rịt một bên cũng không lao vào rào', () => {
  for (const map of CIRCUIT_IDS) for (const side of [-1, 1]) {
    const run = assistedLap(map, () => side);
    assert.ok(run.done && run.off < .2 && run.walls <= 2, `${map} ${side}: ${JSON.stringify(run)}`);
  }
});

test('trợ lái: bấm trái phải thì xe dạt đúng bên, buông thì trôi về đường đẹp', () => {
  const track = trackById('vinh');
  const lineGap = (car) => car.d - track.samples[car.i].line;
  const race = new GpRace(entrants(1), { map: 'vinh', countdown: 0 });
  const car = race.racers.get('p0').car, pilot = createSteerHelp();
  let seq = 0;
  const go = (push, ticks) => {
    for (let i = 0; i < ticks; i++) {
      const { a } = pilot.drive(track, car, push);
      race.input('p0', { s: ++seq, k: KEY.gas, a });
      race.tick();
    }
  };
  Object.assign(car, pointAt(track, 40), { s: 40, d: 0 });
  go(0, 20);
  const before = lineGap(car);
  go(1, 25);
  const pushed = lineGap(car);
  assert.ok(pushed - before > 1.5, `dạt được ${pushed - before}`);
  go(0, 90);
  assert.ok(Math.abs(lineGap(car)) < Math.abs(pushed) / 2, `còn lệch ${lineGap(car)}`);
});

test('trợ lái: quay ngược đầu hai giây thì xin đặt lại xe', () => {
  const track = trackById('doi');
  const at = pointAt(track, 300);
  const car = newCar(at.x, at.y, at.h + Math.PI, at.i);
  car.s = 300;
  const pilot = createSteerHelp();
  let asked = 0;
  for (let i = 0; i < 60; i++) if (pilot.drive(track, car, 0).reset) asked++;
  assert.equal(asked, 1);
});

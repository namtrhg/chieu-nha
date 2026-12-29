// Vật lý chạy đua, dùng chung: máy chủ quyết thật, máy khách chạy đúng hàm này để đoán trước cho đỡ trễ.
import { CHECKPOINTS, FINISH_X, START, TICK, TILE_DELAY, TILE_GONE, barTip, brickLeft, inRect, moverRect, rollerAt, sliderRect } from './track.js';

/** @typedef {import('./track.js').Rect} Rect */

export const KEY = { up: 1, down: 2, left: 4, right: 8, jump: 16, sprint: 32, use: 64 };
export const RADIUS = .45;
export const SPEED = 6.2;
export const SPRINT = 8.2;
const BOOST = 1.45, SLOW = .5;
const ACCEL = 38, AIR_ACCEL = 14, SLIP_ACCEL = 3, FRICTION = 30, STUN_FRICTION = 8;
const ICE_ACCEL = 9, ICE_FRICTION = 3;
const JUMP_SPEED = 8.5, GRAVITY = 28;
const SPRING_SPEED = 13, SPRING_RUN = 7.6; // lò xo bắn lên cao và luôn đẩy tới đủ để qua khe
const STAMINA_DRAIN = TICK / 2.5, STAMINA_FILL = TICK / 4;
export const FALL_TICKS = 16;
export const SAFE_TICKS = 30; // sống lại xong được yên chừng này
const EDGE = .12; // thò chân ra mép một chút vẫn chưa rơi

/**
 * Trạng thái một người đua. Mọi số đếm ngược tính bằng tick.
 * @typedef {{
 *   x: number, y: number, z: number, vx: number, vy: number, vz: number, face: number,
 *   stun: number, slip: number, boost: number, inv: number, haz: number, fall: number,
 *   cp: number, stamina: number, tired: boolean, slow: boolean, sprinting: boolean, prev: number, done: boolean
 * }} Runner
 */
/**
 * Sân của một ván: đường đua, ô sàn đã bị dẫm (ô → tick dẫm) và các vũng nhầy.
 * @typedef {{ map: import('./track.js').Track, tiles: Map<number, number>, slimes: { x: number, y: number, r: number }[] }} World
 */

/** @returns {Runner} */
export function newRunner(x = START.x, y = START.y) {
  return { x, y, z: 0, vx: 0, vy: 0, vz: 0, face: 0, stun: 0, slip: 0, boost: 0, inv: 0, haz: 0, fall: 0, cp: 0, stamina: 1, tired: false, slow: false, sprinting: false, prev: 0, done: false };
}

/** Ô sàn này đang còn đó không. @param {World} world @param {number} i @param {number} n */
export function tileSolid(world, i, n) {
  const t = world.tiles.get(i);
  return t === undefined || n < t + TILE_DELAY || n >= t + TILE_DELAY + TILE_GONE;
}

/** Dưới chân (x, y) ở tick n có gì để đứng không. @param {World} world @param {number} x @param {number} y @param {number} n */
export function solidAt(world, x, y, n) {
  const { map } = world;
  if (map.floors.some((r) => inRect(r, x, y, EDGE))) return true;
  if (map.movers.some((m) => inRect(moverRect(m, n), x, y, EDGE))) return true;
  return map.tiles.some((r, i) => inRect(r, x, y) && tileSolid(world, i, n));
}

/** Đẩy người ra khỏi tường hình chữ nhật. @param {Runner} r @param {Rect} w */
function pushOut(r, w) {
  const nx = Math.max(w[0], Math.min(w[2], r.x)), ny = Math.max(w[1], Math.min(w[3], r.y));
  const dx = r.x - nx, dy = r.y - ny, d = Math.hypot(dx, dy);
  if (d >= RADIUS) return;
  if (d > 1e-6) {
    const out = (RADIUS - d) / d;
    r.x += dx * out; r.y += dy * out;
    const into = (r.vx * dx + r.vy * dy) / d;
    if (into < 0) { r.vx -= into * dx / d; r.vy -= into * dy / d; }
    return;
  }
  // tâm lọt hẳn vào trong (bị tường trượt ép): đẩy ra cạnh gần nhất
  const sides = [r.x - w[0], w[2] - r.x, r.y - w[1], w[3] - r.y];
  const k = sides.indexOf(Math.min(...sides));
  if (k === 0) { r.x = w[0] - RADIUS; r.vx = 0; } else if (k === 1) { r.x = w[2] + RADIUS; r.vx = 0; } else if (k === 2) { r.y = w[1] - RADIUS; r.vy = 0; } else { r.y = w[3] + RADIUS; r.vy = 0; }
}

/** @param {number} px @param {number} py @param {number} ax @param {number} ay @param {number} bx @param {number} by */
function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

/** Thanh quay có quất trúng điểm này ở tick n không. @param {import('./track.js').Bar} b @param {number} x @param {number} y @param {number} n */
export function barHits(b, x, y, n) {
  const tip = barTip(b, n);
  return segmentDistance(x, y, b.x, b.y, tip.x, tip.y) < RADIUS + .22 || Math.hypot(x - tip.x, y - tip.y) < RADIUS + b.head;
}

/** Thứ đang chạy ngang đường có tông trúng điểm này ở tick n không. @param {import('./track.js').Roller} o @param {number} x @param {number} y @param {number} n */
export function rollerHits(o, x, y, n) {
  const at = rollerAt(o, n);
  return Math.hypot(x - at.x, y - at.y) < RADIUS + o.r;
}

/** Hất một người đi. @param {Runner} r @param {number} dx @param {number} dy @param {number} speed @param {number} up @param {number} stun */
export function knock(r, dx, dy, speed, up, stun) {
  const d = Math.hypot(dx, dy) || 1;
  r.vx = dx / d * speed; r.vy = dy / d * speed; r.vz = up;
  r.stun = Math.max(r.stun, stun);
}

/** Phím đang giữ thành hướng đi. @param {number} keys */
export function direction(keys) {
  const x = (keys & KEY.right ? 1 : 0) - (keys & KEY.left ? 1 : 0), y = (keys & KEY.down ? 1 : 0) - (keys & KEY.up ? 1 : 0);
  const d = Math.hypot(x, y);
  return d ? { x: x / d, y: y / d } : { x: 0, y: 0 };
}

/**
 * Đưa một người đua đi tới đúng một tick. Trả về những chuyện vừa xảy ra để phát tiếng, vẽ bụi.
 * @param {Runner} r @param {number} keys @param {number} n tick đang tính @param {World} world @returns {string[]}
 */
export function step(r, keys, n, world) {
  /** @type {string[]} */
  const events = [];
  const { map } = world;
  const pressed = keys & ~r.prev;
  r.prev = keys;

  if (r.fall > 0) {
    r.z -= .35;
    if (--r.fall === 0) {
      const at = r.cp ? CHECKPOINTS[r.cp - 1].spawn : START;
      Object.assign(r, { x: at.x, y: at.y, z: 0, vx: 0, vy: 0, vz: 0, stun: 0, slip: 0, boost: 0, inv: SAFE_TICKS, haz: SAFE_TICKS, stamina: 1, tired: false });
      events.push('respawn');
    }
    return events;
  }

  const move = r.stun > 0 || r.done ? { x: 0, y: 0 } : direction(keys);
  const moving = !!(move.x || move.y);
  r.sprinting = moving && !!(keys & KEY.sprint) && !r.tired && r.stamina > 0;
  r.stamina = Math.max(0, Math.min(1, r.stamina + (r.sprinting ? -STAMINA_DRAIN : STAMINA_FILL)));
  if (r.stamina === 0) r.tired = true;
  else if (r.stamina >= .25) r.tired = false;

  const grounded = r.z <= 0;
  const icy = grounded && map.ice.some((i) => inRect(i, r.x, r.y));
  const friction = icy ? ICE_FRICTION : FRICTION;
  r.slow = grounded && world.slimes.some((s) => Math.hypot(r.x - s.x, r.y - s.y) < s.r);
  const top = (r.sprinting ? SPRINT : SPEED) * (r.boost > 0 ? BOOST : 1) * (r.slow ? SLOW : 1);

  /** Kéo vận tốc về phía (tx, ty), mỗi giây đổi nhiều nhất `rate`. @param {number} tx @param {number} ty @param {number} rate */
  const ease = (tx, ty, rate) => {
    const dx = tx - r.vx, dy = ty - r.vy, d = Math.hypot(dx, dy), max = rate * TICK;
    if (d <= max) { r.vx = tx; r.vy = ty; } else { r.vx += dx / d * max; r.vy += dy / d * max; }
  };
  if (r.done) ease(0, 0, FRICTION);
  else if (r.stun > 0) { if (grounded) ease(0, 0, icy ? ICE_FRICTION : STUN_FRICTION); }
  else if (r.slip > 0) { if (moving) ease(move.x * top, move.y * top, SLIP_ACCEL); }
  else if (moving) {
    // đang bay thì giữ đà: bẻ lái được chứ không bị hãm lại giữa chừng
    const pace = grounded ? top : Math.max(top, Math.hypot(r.vx, r.vy));
    ease(move.x * pace, move.y * pace, !grounded ? AIR_ACCEL : icy ? ICE_ACCEL : ACCEL);
  }
  else if (grounded) ease(0, 0, friction);
  if (moving && r.slip === 0) r.face = Math.atan2(move.y, move.x);
  else if (r.slip > 0) r.face += .7; // trượt vỏ chuối thì xoay mòng mòng

  if (pressed & KEY.jump && grounded && r.stun === 0 && r.slip === 0 && !r.done) { r.vz = JUMP_SPEED; events.push('jump'); }
  if (r.z > 0 || r.vz > 0) {
    r.vz -= GRAVITY * TICK;
    r.z += r.vz * TICK;
    if (r.z <= 0) { r.z = 0; r.vz = 0; events.push('land'); }
  }

  const fromX = r.x;
  if (r.z <= 0) {
    for (const belt of map.belts) if (inRect(belt.rect, r.x, r.y)) { r.x += belt.vx * TICK; r.y += belt.vy * TICK; }
    for (const m of map.movers) { // đứng trên sàn di động thì đi theo nó
      const was = moverRect(m, n - 1);
      if (inRect(was, r.x, r.y, EDGE)) r.x += moverRect(m, n)[0] - was[0];
    }
    if (map.pads.some((p) => inRect(p, r.x, r.y))) {
      if (r.boost < 20) events.push('pad');
      r.boost = Math.max(r.boost, 24);
    }
  }
  r.x += r.vx * TICK;
  r.y += r.vy * TICK;

  for (const w of map.walls) pushOut(r, w);
  for (const s of map.sliders) pushOut(r, sliderRect(s, n));
  for (const b of map.bumpers) { // nấm nảy: chạm vào là văng ngược ra
    const dx = r.x - b.x, dy = r.y - b.y, d = Math.hypot(dx, dy), reach = RADIUS + b.r;
    if (d >= reach || r.z > 1) continue;
    const ux = d > 1e-6 ? dx / d : -1, uy = d > 1e-6 ? dy / d : 0;
    r.x = b.x + ux * reach; r.y = b.y + uy * reach;
    if (r.haz > 0 || r.done) continue;
    knock(r, ux, uy, 10, 4, 4);
    r.haz = 8;
    events.push('boing');
  }
  for (const b of map.bars) { // cái trụ ở tâm cũng chắn đường
    const dx = r.x - b.x, dy = r.y - b.y, d = Math.hypot(dx, dy);
    if (d < RADIUS + .4 && d > 1e-6) { r.x = b.x + dx / d * (RADIUS + .4); r.y = b.y + dy / d * (RADIUS + .4); }
  }

  if (r.haz === 0 && !r.done) {
    for (const b of map.bars) {
      if (r.haz > 0 || (b.low && r.z > .7) || !barHits(b, r.x, r.y, n)) continue;
      // văng theo chiều thanh đang quay
      const radial = Math.atan2(r.y - b.y, r.x - b.x), side = radial + Math.sign(b.w) * Math.PI / 2;
      knock(r, Math.cos(side) + Math.cos(radial) * .35, Math.sin(side) + Math.sin(radial) * .35, 11, 5, 11);
      r.haz = 14;
      events.push('bonk');
    }
    for (const o of map.rollers) { // nhảy đúng nhịp thì qua đầu được
      if (r.haz > 0 || r.z > .7 || !rollerHits(o, r.x, r.y, n)) continue;
      const at = rollerAt(o, n), way = Math.sign(o.to - o.from);
      knock(r, (r.x - at.x) * 1.4, way, 10, 5, 12);
      r.haz = 16;
      events.push('crash');
    }
    for (const b of map.bricks) {
      if (r.haz > 0 || r.z > 1 || brickLeft(b, n) !== 0 || Math.hypot(r.x - b.x, r.y - b.y) > b.r) continue;
      knock(r, r.x - b.x || 1, r.y - b.y, 6, 2, 18);
      r.haz = 24;
      events.push('brick');
    }
  }

  if (r.z <= 0 && !r.done && map.springs.some((s) => Math.hypot(r.x - s.x, r.y - s.y) < s.r)) {
    r.vz = SPRING_SPEED;
    r.z = .01;
    if (r.stun === 0) r.vx = Math.max(r.vx, SPRING_RUN);
    events.push('spring');
  }

  if (r.z <= 0 && !solidAt(world, r.x, r.y, n)) {
    r.fall = FALL_TICKS;
    r.vx *= .3; r.vy *= .3;
    events.push('fall');
    return events;
  }
  if (r.z <= 0) {
    map.tiles.forEach((rect, i) => {
      if (!inRect(rect, r.x, r.y)) return;
      const t = world.tiles.get(i);
      if (t === undefined || n >= t + TILE_DELAY + TILE_GONE) { world.tiles.set(i, n); events.push('crack'); }
    });
  }

  // cổng phải qua lần lượt, đi tắt kiểu gì cũng không nhảy cóc được
  const gate = CHECKPOINTS[r.cp];
  if (gate && fromX < gate.x && r.x >= gate.x) { r.cp++; events.push('checkpoint'); }
  if (!r.done && r.cp === CHECKPOINTS.length && r.x >= FINISH_X) { r.done = true; events.push('finish'); }

  for (const key of /** @type {const} */ (['stun', 'slip', 'boost', 'inv', 'haz'])) if (r[key] > 0) r[key]--;
  return events;
}

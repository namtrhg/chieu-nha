// Xe kart, dùng chung cho máy chủ (quyết) và trình duyệt (đoán trước xe mình).
// Không mô phỏng lốp: xe quay theo tay lái, tự mình cầm. Nhấn DRIFT thì nhún một cái, giữ thì văng đuôi ôm cua gắt hơn
// và tích cú bứt ba cấp; lao qua bục thì bay, bấm DRIFT trên không là làm trò, chạm đất được bứt; ăn xu thì chạy nhanh hơn.
import { HALF, KERB, locate, pointAt } from './track.js';

export const KEY = { gas: 1, brake: 2, left: 4, right: 8, item: 32, reset: 64, drift: 128 };
export const TICK = .05;
const SUB = 5, DT = TICK / SUB;
export const TOP = 44; // m/s khi chỉ giữ ga
export const MAX_COINS = 10;
const COIN_TOP = .6, TURBO_TOP = 15, STAR_TOP = 9, TOW_TOP = 4; // phần cộng thêm vào tốc độ trần
const ACCEL = 24, TURBO_PUSH = 38, BRAKE = 40, COAST = 5;
export const DRIFT_LEVELS = [.6, 1.3, 2.2]; // giữ drift chừng này giây thì được cú bứt cấp 1, 2, 3
const MINI_TURBO = [0, .6, 1, 1.6]; // giây bứt tốc theo cấp
const DRIFT_BASE = 1.6, DRIFT_GAIN = 1.1; // rad/s: drift quay từ BASE - GAIN tới BASE + GAIN
export const HOP = .24, FLIGHT = .8; // giây ở trên không: nhún khi vào drift, bay khi lao qua bục
/** Bấm ga lúc đếm đèn: số nhịp đã giữ khi đèn tắt nằm trong khoảng này thì xuất phát tên lửa, giữ sớm quá thì chết máy. */
export const ROCKET = [3, 30];
const STALL = .9;
export const GEAR_TOP = [11, 16, 21, 26, 32, 38, 46, 70]; // số chỉ để tiếng máy nghe cho sướng
export const MAX_RPM = 12500;

export const rpmOf = (u, gear) => Math.max(4200, Math.min(MAX_RPM, MAX_RPM * Math.abs(u) / GEAR_TOP[gear - 1]));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (from, to, by) => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));

/** Đánh hết lái thì quay được bao nhiêu rad/s. */
export const turnRate = (u) => Math.min(Math.abs(u) / 7, 2.1 - .2 * clamp((Math.abs(u) - 30) / 30, 0, 1));
/** Đang drift thì quay bao nhiêu; into: -1..1, đánh lái thuận theo cú drift tới đâu. */
const driftYaw = (into) => DRIFT_BASE + DRIFT_GAIN * into;
/** Muốn quay yaw rad/s thì cần gạt lái phải ở đâu (máy đua dùng). */
export const steerFor = (car, yaw) => (car.drift
  ? car.drift * clamp((yaw * car.drift - DRIFT_BASE) / DRIFT_GAIN, -1, 1)
  : clamp(yaw / Math.max(.2, turnRate(car.u)), -1, 1));
export const driftLevel = (car) => (!car.drift ? 0 : DRIFT_LEVELS.filter((at) => car.charge >= at).length);
/** Đang cách mặt đường mấy mét (chỉ để vẽ và để đồ dưới đất bay hụt). */
export const heightOf = (car) => (car.air > 0 ? car.peak * Math.sin(Math.PI * (1 - car.air / car.span)) : 0);

export const newCar = (x, y, h, i) => ({
  x, y, h, u: 0, v: 0, r: 0, st: 0, gear: 1, i, s: 0, d: 0,
  brake: 0, gas: 0, drift: 0, charge: 0, off: 0, slide: 0, hit: 0, wait: 0, coins: 0,
  dk: 0, rev: 0, air: 0, span: 0, peak: 0, trick: 0, // phím drift nhịp trước, số nhịp đã giữ ga lúc đếm đèn, và chuyện đang bay
  turbo: 0, spin: 0, slow: 0, shield: 0, star: 0, stall: 0, // số giây còn lại của từng trạng thái
});

/** Dưới bánh là gì: 0 nhựa, 1 gờ, 2 cỏ, 3 sỏi. cap: ra ngoài thì chỉ còn chạy được mấy phần tốc độ. */
function surface(car, track) {
  const p = track.samples[car.i], out = Math.abs(car.d) - HALF;
  if (out <= .3) return { off: 0, cap: 1 };
  if (p.kerb && out <= KERB) return { off: 1, cap: 1 };
  if (car.d > 0 ? p.gravelR : p.gravelL) return { off: 3, cap: .48 };
  return { off: 2, cap: .56 };
}

/** Buông drift: giữ đủ lâu thì được bứt một đoạn. */
function endDrift(car, reward, events) {
  const level = driftLevel(car);
  if (reward && level) { car.turbo = Math.max(car.turbo, MINI_TURBO[level]); events.push('turbo'); }
  car.drift = 0;
  car.charge = 0;
}

/** Đèn vừa tắt: xét xem bấm ga lúc nào. */
function start(car, events) {
  if (car.rev > ROCKET[1]) { car.stall = STALL; events.push('stall'); }
  else if (car.rev >= ROCKET[0]) { car.turbo = 1.3; car.u = 14; events.push('rocket'); }
  car.rev = 0;
}

/**
 * Chạy một nhịp 1/20 giây. input: { k: phím đang giữ, a: góc lái kiểu cần gạt -1..1 hoặc null }.
 * env: { tow: đang núp gió 0..1, live: đã xuất phát, pace: hệ số tốc độ của máy đua }. Trả về danh sách chuyện vừa xảy ra.
 */
export function step(car, input, track, env = {}) {
  const events = [];
  const live = env.live !== false;
  if (!live) car.rev = input.k & KEY.gas ? car.rev + 1 : 0;
  else if (car.rev) start(car, events);
  const stunned = car.spin > 0; // ăn đòn đang quay mòng mòng thì phím không ăn
  const k = !live || stunned ? 0 : input.k | 0;
  const analog = typeof input.a === 'number' && live && !stunned ? clamp(input.a, -1, 1) : null;
  const steer = analog ?? ((k & KEY.right ? 1 : 0) - (k & KEY.left ? 1 : 0));
  car.gas = k & KEY.gas ? 1 : 0;
  car.brake = k & KEY.brake ? 1 : 0;
  const press = k & KEY.drift && !car.dk; // vừa mới bấm, không phải đang giữ
  car.dk = k & KEY.drift ? 1 : 0;
  if (car.wait > 0) car.wait--;
  car.hit = Math.max(0, car.hit - 1);
  for (const timer of ['turbo', 'spin', 'slow', 'shield', 'star', 'stall']) car[timer] = Math.max(0, car[timer] - TICK);

  if (press) {
    if (car.air > 0 && car.span > HOP) car.trick = 1;
    else if (car.air <= 0 && car.u > 14) { car.air = car.span = HOP; car.peak = .45; events.push('hop'); }
  }
  const flying = car.air > 0 && car.span > HOP;
  if (stunned) endDrift(car, false, events);
  else if (car.drift) { if (!(k & KEY.drift) || car.u < 14) endDrift(car, car.u >= 14, events); }
  else if (!flying && k & KEY.drift && Math.abs(steer) > .25 && car.u > 18) { car.drift = Math.sign(steer); car.charge = 0; }

  if (k & KEY.reset && !car.wait && (Math.abs(car.u) < 12 || car.off > 1)) {
    const at = pointAt(track, car.s);
    Object.assign(car, { x: at.x, y: at.y, h: at.h, u: 0, v: 0, r: 0, st: 0, gear: 1, wait: 60, d: 0, off: 0, i: at.i, drift: 0, charge: 0, turbo: 0, air: 0 });
    events.push('reset');
  }

  for (let n = 0; n < SUB; n++) {
    // phím bấm chỉ có hai nấc nên tay lái xoay dần, buông thì trả nhanh hơn
    const rate = analog !== null ? 12 : steer === 0 || Math.sign(steer) !== Math.sign(car.st) ? 12 : 7;
    car.st = approach(car.st, steer, rate * DT);
    const ground = surface(car, track), jumping = car.air > 0 && car.span > HOP;
    car.off = jumping ? 0 : ground.off;

    if (car.gear < 8 && car.u > GEAR_TOP[car.gear - 1] * .965) car.gear++;
    else if (car.gear > 1 && car.u < GEAR_TOP[car.gear - 2] * .86) car.gear--;

    // lực dọc: đẩy tới tốc độ trần, quá trần thì ghìm lại
    const speed = Math.abs(car.u), rushing = car.turbo > 0 || car.star > 0;
    let top = (TOP + COIN_TOP * car.coins + (car.turbo > 0 ? TURBO_TOP : 0) + (car.star > 0 ? STAR_TOP : 0) + TOW_TOP * (env.tow || 0)) * (env.pace ?? 1);
    if (car.off > 1 && !rushing) top *= ground.cap; // đang bứt tốc thì cắt cỏ cũng được
    if (car.slow > 0) top *= .6;
    if (car.spin > 0) top = 9;
    const push = car.stall > 0 ? 0 : (car.gas ? ACCEL : 0) + (car.turbo > 0 ? TURBO_PUSH : 0) + (car.star > 0 ? ACCEL / 2 : 0);
    let du = push && car.u < top ? push * (1 - .55 * clamp(car.u / top, 0, 1)) : 0;
    if (car.u > top) du = -Math.min(45, (car.u - top) * 2.2 + 4);
    if (car.brake && !jumping) du = car.u > .4 ? -BRAKE : !car.gas && car.u > -8 ? -6 : 0;
    else if (!push && car.u <= top && speed > .05) du -= COAST * Math.sign(car.u);
    // ôm cua gắt mà không drift thì hụt ga một chút
    if (!car.drift && car.u > 30) du -= 4 * Math.abs(car.st) * clamp((car.u - 30) / 20, 0, 1);
    const before = car.u;
    car.u += du * DT;
    if (car.brake && before > 0 && car.u < 0) car.u = 0;
    if (!push && !car.brake && speed < .5) car.u = 0;

    // hướng: mũi xe quay theo tay lái, khi drift thì thân xe nằm chéo so với đường đang đi; đang bay thì chỉ lượn được chút
    const yaw = car.spin > 0 ? 0
      : car.drift ? car.drift * driftYaw(car.st * car.drift) * clamp(car.u / 30, 0, 1)
        : car.st * turnRate(car.u) * Math.sign(car.u || 1) * (jumping ? .35 : 1);
    car.r += (yaw - car.r) * Math.min(1, DT * 14);
    car.v += ((car.drift ? -car.drift * car.u * .18 : 0) - car.v) * Math.min(1, DT * (car.drift ? 8 : 10));
    car.slide = car.drift || car.spin > 0 ? 1 : 0;

    car.h += car.r * DT;
    const cos = Math.cos(car.h), sin = Math.sin(car.h);
    car.x += (car.u * cos - car.v * sin) * DT;
    car.y += (car.u * sin + car.v * cos) * DT;

    if (car.drift && car.u > 18 && car.off < 2 && car.air <= 0) car.charge += DT * (.75 + .35 * Math.max(0, car.st * car.drift));

    const at = locate(track, car.x, car.y, car.i);
    car.i = at.i; car.s = at.s; car.d = at.d;
    fly(car, events);
    pads(car, track, events);
    jumps(car, track, events);
    wall(car, track, events);
  }
  return events;
}

/** Đang trên không thì đếm ngược tới lúc chạm đất; đã làm trò thì chạm đất được bứt. */
function fly(car, events) {
  if (car.air <= 0) return;
  car.air -= DT;
  if (car.air > 1e-9) return;
  const jumped = car.span > HOP;
  car.air = 0;
  if (!jumped) return;
  if (car.trick) { car.turbo = Math.max(car.turbo, .9); events.push('trick'); }
  else events.push('land');
  car.trick = 0;
}

const behindOf = (car, track, s) => ((car.s - s + track.length * 1.5) % track.length) - track.length / 2;

/** Lao qua mép bục thì bay lên. */
function jumps(car, track, events) {
  if (car.u < 18 || (car.air > 0 && car.span > HOP) || Math.abs(car.d) > HALF) return;
  for (const jump of track.jumps) {
    const along = behindOf(car, track, jump.s);
    if (along < -.5 || along > 1.5) continue;
    car.air = car.span = FLIGHT;
    car.peak = 2.6 * clamp(car.u / TOP, .6, 1.2);
    car.trick = 0;
    car.drift = 0;
    car.charge = 0;
    events.push('jump');
  }
}

/** Chạy qua vạch tăng tốc thì được đẩy đi một đoạn. */
function pads(car, track, events) {
  if (car.u < 10 || (car.air > 0 && car.span > HOP)) return;
  for (const pad of track.pads) {
    if (Math.abs(behindOf(car, track, pad.s)) > 4 || Math.abs(car.d - pad.d) > 2.8) continue;
    if (car.turbo < .4) events.push('pad');
    car.turbo = Math.max(car.turbo, .9);
  }
}

/** Đụng rào: nảy ra, mất ít tốc độ, mũi xe được xoay xuôi theo đường. */
function wall(car, track, events) {
  const p = track.samples[car.i];
  const limit = (car.d > 0 ? p.wallR : p.wallL) - 1.1;
  if (Math.abs(car.d) <= limit) return;
  const side = Math.sign(car.d), push = Math.abs(car.d) - limit;
  car.x -= p.nx * side * push; car.y -= p.ny * side * push;
  car.d = side * limit;
  const cos = Math.cos(car.h), sin = Math.sin(car.h);
  let vx = car.u * cos - car.v * sin, vy = car.u * sin + car.v * cos;
  const into = (vx * p.nx + vy * p.ny) * side;
  if (into <= 0) return;
  vx -= p.nx * side * into * 1.2; vy -= p.ny * side * into * 1.2;
  const keep = Math.max(.72, 1 - into * .012);
  vx *= keep; vy *= keep;
  const along = vx * p.tx + vy * p.ty;
  const want = Math.atan2(p.ty, p.tx) + (along < 0 ? Math.PI : 0);
  car.h += Math.atan2(Math.sin(want - car.h), Math.cos(want - car.h)) * Math.min(.6, into * .045);
  const c = Math.cos(car.h), s = Math.sin(car.h);
  car.u = vx * c + vy * s; car.v = (-vx * s + vy * c) * .5; car.r *= .4;
  if (into > 8) { car.drift = 0; car.charge = 0; }
  if (into > 4 && !car.hit) { car.hit = 8; events.push('wall'); }
}

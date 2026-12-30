// Xe đua kiểu giải trí, dùng chung cho máy chủ (quyết) và trình duyệt (đoán trước xe mình).
// Không mô phỏng lốp: xe quay theo tay lái, giữ DRIFT thì văng đuôi ôm cua gắt hơn và tích cú bứt, có nitro và vạch tăng tốc.
import { HALF, KERB, locate, pointAt } from './track.js';

export const KEY = { gas: 1, brake: 2, left: 4, right: 8, boost: 16, item: 32, reset: 64, drift: 128 };
export const TICK = .05;
const SUB = 5, DT = TICK / SUB;
export const TOP = 72; // m/s khi chỉ giữ ga
const NITRO_TOP = 18, TURBO_TOP = 16, TOW_TOP = 6; // phần cộng thêm vào tốc độ trần
const ACCEL = 34, NITRO_PUSH = 22, TURBO_PUSH = 30, BRAKE = 55, COAST = 5;
export const DRIFT_LEVELS = [.6, 1.4]; // giữ drift chừng này giây thì được cú bứt cấp 1, cấp 2
const MINI_TURBO = [0, .7, 1.3]; // giây bứt tốc theo cấp
export const GEAR_TOP = [17, 25, 33, 41, 50, 60, 73, 96]; // số chỉ để tiếng máy nghe cho sướng
export const MAX_RPM = 12500;

export const rpmOf = (u, gear) => Math.max(4200, Math.min(MAX_RPM, MAX_RPM * Math.abs(u) / GEAR_TOP[gear - 1]));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (from, to, by) => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));

/** Đánh hết lái thì quay được bao nhiêu rad/s. */
export const turnRate = (u) => Math.min(Math.abs(u) / 9, 1.6 - .3 * clamp((Math.abs(u) - 40) / 40, 0, 1));
/** Đang drift thì quay bao nhiêu; into: -1..1, đánh lái thuận theo cú drift tới đâu. */
const driftYaw = (into) => 1.25 + .95 * into;
/** Muốn quay yaw rad/s thì cần gạt lái phải ở đâu (máy đua và trợ lái dùng). */
export const steerFor = (car, yaw) => (car.drift
  ? car.drift * clamp((yaw * car.drift - 1.25) / .95, -1, 1)
  : clamp(yaw / Math.max(.2, turnRate(car.u)), -1, 1));
export const driftLevel = (car) => (!car.drift ? 0 : car.charge >= DRIFT_LEVELS[1] ? 2 : car.charge >= DRIFT_LEVELS[0] ? 1 : 0);

export const newCar = (x, y, h, i) => ({
  x, y, h, u: 0, v: 0, r: 0, st: 0, gear: 1, i, s: 0, d: 0,
  brake: 0, gas: 0, boost: false, nitro: .5, drift: 0, charge: 0, off: 0, slide: 0, hit: 0, wait: 0,
  turbo: 0, spin: 0, slow: 0, shield: 0, // số giây còn lại của từng trạng thái
});

/** Dưới bánh là gì: 0 nhựa, 1 gờ, 2 cỏ, 3 sỏi. cap: ra ngoài thì chỉ còn chạy được mấy phần tốc độ. */
function surface(car, track) {
  const p = track.samples[car.i], out = Math.abs(car.d) - HALF;
  if (out <= .3) return { off: 0, cap: 1 };
  if (p.kerb && out <= KERB) return { off: 1, cap: 1 };
  if (car.d > 0 ? p.gravelR : p.gravelL) return { off: 3, cap: .48 };
  return { off: 2, cap: .58 };
}

/** Buông drift: giữ đủ lâu thì được bứt một đoạn. */
function endDrift(car, reward, events) {
  const level = driftLevel(car);
  if (reward && level) { car.turbo = Math.max(car.turbo, MINI_TURBO[level]); events.push('turbo'); }
  car.drift = 0;
  car.charge = 0;
}

/**
 * Chạy một nhịp 1/20 giây. input: { k: phím đang giữ, a: góc lái kiểu cần gạt -1..1 hoặc null }.
 * env: { tow: đang núp gió 0..1, live: đã xuất phát, pace: hệ số tốc độ của máy đua }. Trả về danh sách chuyện vừa xảy ra.
 */
export function step(car, input, track, env = {}) {
  const events = [];
  const stunned = car.spin > 0; // ăn đòn đang quay mòng mòng thì phím không ăn
  const k = env.live === false || stunned ? 0 : input.k | 0;
  const analog = typeof input.a === 'number' && env.live !== false && !stunned ? clamp(input.a, -1, 1) : null;
  const steer = analog ?? ((k & KEY.right ? 1 : 0) - (k & KEY.left ? 1 : 0));
  car.gas = k & KEY.gas ? 1 : 0;
  car.brake = k & KEY.brake ? 1 : 0;
  car.boost = !!(k & KEY.boost) && car.nitro > .02 && car.u > 8;
  if (car.wait > 0) car.wait--;
  car.hit = Math.max(0, car.hit - 1);
  for (const timer of ['turbo', 'spin', 'slow', 'shield']) car[timer] = Math.max(0, car[timer] - TICK);

  if (stunned) endDrift(car, false, events);
  else if (car.drift) { if (!(k & KEY.drift) || car.u < 15) endDrift(car, car.u >= 15, events); }
  else if (k & KEY.drift && Math.abs(steer) > .25 && car.u > 20) { car.drift = Math.sign(steer); car.charge = 0; }

  if (k & KEY.reset && !car.wait && (Math.abs(car.u) < 14 || car.off > 1)) {
    const at = pointAt(track, car.s);
    Object.assign(car, { x: at.x, y: at.y, h: at.h, u: 0, v: 0, r: 0, st: 0, gear: 1, wait: 60, d: 0, off: 0, i: at.i, drift: 0, charge: 0, turbo: 0 });
    events.push('reset');
  }

  for (let n = 0; n < SUB; n++) {
    // phím bấm chỉ có hai nấc nên tay lái xoay dần, buông thì trả nhanh hơn
    const rate = analog !== null ? 10 : steer === 0 || Math.sign(steer) !== Math.sign(car.st) ? 9 : 5;
    car.st = approach(car.st, steer, rate * DT);
    const ground = surface(car, track);
    car.off = ground.off;

    if (car.gear < 8 && car.u > GEAR_TOP[car.gear - 1] * .965) car.gear++;
    else if (car.gear > 1 && car.u < GEAR_TOP[car.gear - 2] * .86) car.gear--;

    // lực dọc: đẩy tới tốc độ trần, quá trần thì ghìm lại
    const speed = Math.abs(car.u), rushing = car.boost || car.turbo > 0;
    let top = (TOP + (car.boost ? NITRO_TOP : 0) + (car.turbo > 0 ? TURBO_TOP : 0) + TOW_TOP * (env.tow || 0)) * (env.pace ?? 1);
    if (ground.off > 1) top *= rushing ? .82 : ground.cap; // đang bứt tốc thì cắt cỏ cũng được
    if (car.slow > 0) top *= .6;
    if (car.spin > 0) top = 12;
    const push = (car.gas ? ACCEL : 0) + (car.boost ? NITRO_PUSH : 0) + (car.turbo > 0 ? TURBO_PUSH : 0);
    let du = push && car.u < top ? push * (1 - .55 * clamp(car.u / top, 0, 1)) : 0;
    if (car.u > top) du = -Math.min(45, (car.u - top) * 2.2 + 4);
    if (car.brake) du = car.u > .4 ? -BRAKE : !car.gas && car.u > -8 ? -6 : 0;
    else if (!push && car.u <= top && speed > .05) du -= COAST * Math.sign(car.u);
    // ôm cua gắt mà không drift thì hụt ga một chút
    if (!car.drift && car.u > 30) du -= 7 * Math.abs(car.st) * clamp((car.u - 30) / 40, 0, 1);
    const before = car.u;
    car.u += du * DT;
    if (car.brake && before > 0 && car.u < 0) car.u = 0;
    if (!push && !car.brake && speed < .5) car.u = 0;

    // hướng: mũi xe quay theo tay lái, khi drift thì thân xe nằm chéo so với đường đang đi
    const yaw = car.spin > 0 ? 0
      : car.drift ? car.drift * driftYaw(car.st * car.drift) * clamp(car.u / 30, 0, 1)
        : car.st * turnRate(car.u) * Math.sign(car.u || 1);
    car.r += (yaw - car.r) * Math.min(1, DT * 14);
    car.v += ((car.drift ? -car.drift * car.u * .2 : 0) - car.v) * Math.min(1, DT * (car.drift ? 8 : 10));
    car.slide = car.drift || car.spin > 0 ? 1 : 0;

    car.h += car.r * DT;
    const cos = Math.cos(car.h), sin = Math.sin(car.h);
    car.x += (car.u * cos - car.v * sin) * DT;
    car.y += (car.u * sin + car.v * cos) * DT;

    // nitro: đốt khi giữ, đầy lại nhờ drift, núp gió và một ít theo thời gian
    if (car.boost) car.nitro = Math.max(0, car.nitro - DT / 3.2);
    else car.nitro = Math.min(1, car.nitro + DT * (.012 + (car.drift && car.off < 2 ? .2 : 0) + .1 * (env.tow || 0)));
    if (car.drift && car.u > 20 && car.off < 2) car.charge += DT * (.75 + .25 * Math.max(0, car.st * car.drift));

    const at = locate(track, car.x, car.y, car.i);
    car.i = at.i; car.s = at.s; car.d = at.d;
    pads(car, track, events);
    wall(car, track, events);
  }
  return events;
}

/** Chạy qua vạch tăng tốc thì được đẩy đi một đoạn. */
function pads(car, track, events) {
  if (car.u < 10) return;
  for (const pad of track.pads) {
    const along = ((car.s - pad.s + track.length * 1.5) % track.length) - track.length / 2;
    if (Math.abs(along) > 4 || Math.abs(car.d - pad.d) > 2.8) continue;
    if (car.turbo < .5) events.push('pad');
    car.turbo = Math.max(car.turbo, 1);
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

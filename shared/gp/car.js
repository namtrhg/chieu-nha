// Vật lý xe công thức, dùng chung cho máy chủ (quyết) và trình duyệt (đoán trước xe mình).
// Mô hình "xe đạp" hai cầu: lốp trượt theo góc, lực ép tăng theo tốc độ, phanh và ga ăn vào phần bám còn lại.
import { DOWNFORCE, G, GRIP, HALF, KERB, locate, onStraight, pointAt } from './track.js';

export const KEY = { gas: 1, brake: 2, left: 4, right: 8, boost: 16, overtake: 32, reset: 64 };
export const TICK = .05;
const SUB = 10, DT = TICK / SUB;
const MASS = 798, INERTIA = 1100;
const FRONT = 1.9, REAR = 1.6, BASE = FRONT + REAR; // khoảng cách từ trọng tâm tới hai cầu
const POWER = 700e3, BOOST_POWER = 115e3, OVERTAKE_POWER = 100e3, DRAG = .9, BRAKE = 56;
export const GEAR_TOP = [23, 34, 45, 55, 65, 75, 85, 99]; // m/s ở vòng tua tối đa của từng số
export const MAX_RPM = 12500;

/** Góc bánh trước lớn nhất: càng nhanh đánh được càng ít, vừa tới giới hạn bám. */
export const steerLock = (u) => Math.min(.34, BASE * GRIP * (G + DOWNFORCE * u * u) / Math.max(1, u * u) + .045);
export const rpmOf = (u, gear) => Math.max(4200, Math.min(MAX_RPM, MAX_RPM * Math.abs(u) / GEAR_TOP[gear - 1]));

export const newCar = (x, y, h, i) => ({
  x, y, h, u: 0, v: 0, r: 0, st: 0, gear: 1, cut: 0, bat: 1, i, s: 0, d: 0,
  brake: 0, gas: 0, boost: false, aero: false, ovt: false, off: 0, slide: 0, hit: 0, wait: 0,
});

const approach = (from, to, by) => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));
/** Mỗi cầu: lực ngang theo góc trượt (bão hoà), phần bám đã dùng để tăng tốc hay phanh thì bớt đi. */
function tyre(alpha, load, fx) {
  const peak = load, left = Math.sqrt(Math.max(.3 * peak * peak, peak * peak - fx * fx));
  return -left * Math.sin(1.4 * Math.atan(12 * alpha));
}

function surface(car, track) {
  const p = track.samples[car.i], out = Math.abs(car.d) - HALF;
  if (out <= .3) return { grip: 1, drag: 0, off: 0 };
  if (p.kerb && out <= KERB) return { grip: .94, drag: .4, off: 1 };
  if (car.d > 0 ? p.gravelR : p.gravelL) return { grip: .48, drag: 7 + Math.abs(car.u) * .09, off: 3 };
  return { grip: .58, drag: 2.5 + Math.abs(car.u) * .03, off: 2 };
}

/**
 * Chạy một nhịp 1/20 giây. input: { k: phím đang giữ, a: góc lái kiểu cần gạt -1..1 hoặc null }.
 * env: { ovt: được dùng chế độ vượt, tow: đang núp gió 0..1, live: đã xuất phát }. Trả về danh sách chuyện vừa xảy ra.
 */
export function step(car, input, track, env = {}) {
  const events = [];
  const k = env.live === false ? 0 : input.k | 0;
  const analog = typeof input.a === 'number' && env.live !== false ? Math.max(-1, Math.min(1, input.a)) : null;
  const steer = analog ?? ((k & KEY.right ? 1 : 0) - (k & KEY.left ? 1 : 0));
  car.gas = k & KEY.gas ? 1 : 0;
  car.brake = k & KEY.brake ? 1 : 0;
  car.boost = !!(k & KEY.boost) && car.bat > .02 && car.gas > 0 && car.u > 12;
  // chế độ vượt: bám đủ sát thì bấm một lần là có thêm điện, tới khi đạp phanh hay hết quyền
  if (k & KEY.overtake && env.ovt && !car.brake) car.ovt = true;
  if (!env.ovt || car.brake) car.ovt = false;
  // cánh chủ động: xe nào cũng tự mở trên đoạn thẳng, phanh hay ra ngoài đường thì đóng
  car.aero = env.live !== false && !car.brake && car.u > 30 && car.off < 2 && onStraight(track, car.s);
  if (car.wait > 0) car.wait--;
  if (k & KEY.reset && !car.wait && (Math.abs(car.u) < 14 || car.off > 1)) {
    const at = pointAt(track, car.s);
    Object.assign(car, { x: at.x, y: at.y, h: at.h, u: 0, v: 0, r: 0, st: 0, gear: 1, wait: 60, d: 0, off: 0, i: at.i });
    events.push('reset');
  }
  car.hit = Math.max(0, car.hit - 1);

  for (let n = 0; n < SUB; n++) {
    // phím bấm chỉ có hai nấc nên tay lái xoay dần, buông thì trả nhanh hơn
    const rate = analog !== null ? 9 : steer === 0 || Math.sign(steer) !== Math.sign(car.st) ? 7 : 3.2;
    car.st = approach(car.st, steer, rate * DT);
    const delta = car.st * steerLock(Math.abs(car.u));
    const ground = surface(car, track);
    car.off = ground.off;

    // hộp số tự động
    if (car.cut > 0) car.cut -= DT;
    if (car.gear < 8 && car.u > GEAR_TOP[car.gear - 1] * .965) { car.gear++; car.cut = .05; events.push('up'); }
    else if (car.gear > 1 && car.u < GEAR_TOP[car.gear - 2] * .86) { car.gear--; events.push('down'); }

    const u = car.u, speed = Math.abs(u);
    const down = MASS * DOWNFORCE * u * u;
    const loadF = (MASS * G * REAR / BASE + down * .45) * GRIP * ground.grip;
    const loadR = (MASS * G * FRONT / BASE + down * .55) * GRIP * ground.grip * 1.07;

    // lực dọc
    let driveR = 0, brakeF = 0, brakeR = 0, reverse = 0;
    if (car.gas && car.cut <= 0) {
      const power = POWER + (car.boost ? BOOST_POWER : 0) + (car.ovt ? OVERTAKE_POWER : 0);
      driveR = Math.min(power / Math.max(8, speed), loadR * 1.2); // chống quay bánh (tăng tốc thì tải dồn ra sau nên ăn hơn ôm cua)
    }
    if (car.brake) {
      if (u > .4) {
        const force = Math.min(MASS * BRAKE, (loadF + loadR) * .93); // chống bó cứng
        brakeF = force * .57; brakeR = force * .43;
      } else if (!car.gas) reverse = u > -7 ? -MASS * 5 : 0;
    }
    const drag = DRAG * u * speed * (car.aero ? .8 : 1) * (1 - .3 * (env.tow || 0));
    const rolling = speed > .05 ? (MASS * (.18 + ground.drag)) * Math.sign(u) : 0;

    // lực ngang
    const forward = Math.max(4, speed);
    const slipF = Math.atan2(car.v + FRONT * car.r, forward) - delta * Math.sign(u || 1);
    const slipR = Math.atan2(car.v - REAR * car.r, forward);
    const fyF = tyre(slipF, loadF, brakeF), fyR = tyre(slipR, loadR, Math.max(brakeR, driveR * .45));

    let du = (driveR - brakeF - brakeR - drag - rolling + reverse - fyF * Math.sin(delta)) / MASS + car.v * car.r;
    car.u += du * DT;
    if (car.brake && u > 0 && car.u < 0) car.u = 0;
    if (!car.gas && !car.brake && speed < .5) car.u = 0;

    car.v += ((fyF * Math.cos(delta) + fyR) / MASS - u * car.r) * DT;
    car.r += (FRONT * fyF * Math.cos(delta) - REAR * fyR) / INERTIA * DT;

    // chậm quá thì lốp coi như lăn không trượt
    const blend = Math.max(0, Math.min(1, (speed - 4) / 6));
    if (blend < 1) {
      car.r = car.r * blend + (car.u * Math.tan(delta) / BASE) * (1 - blend);
      car.v *= 1 - (1 - blend) * .2;
    }
    // hỗ trợ giữ thăng bằng: đuôi văng quá đà thì kéo lại
    const beta = Math.atan2(car.v, forward);
    if (Math.abs(beta) > .1) { car.r *= 1 - 3 * DT; car.v *= 1 - 4 * DT; }
    car.slide = Math.min(1, Math.max(0, (Math.max(Math.abs(slipF), Math.abs(slipR)) - .09) * 9) * blend);

    car.h += car.r * DT;
    const cos = Math.cos(car.h), sin = Math.sin(car.h);
    car.x += (car.u * cos - car.v * sin) * DT;
    car.y += (car.u * sin + car.v * cos) * DT;

    if (car.boost) car.bat = Math.max(0, car.bat - DT / 7);
    else car.bat = Math.min(1, car.bat + DT * (car.brake && speed > 15 ? .16 : .018));

    const at = locate(track, car.x, car.y, car.i);
    car.i = at.i; car.s = at.s; car.d = at.d;
    wall(car, track, events);
  }
  return events;
}

/** Đụng rào: đẩy ra, mất phần tốc độ đâm vào rào, mũi xe được xoay xuôi theo đường. */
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
  vx -= p.nx * side * into * 1.25; vy -= p.ny * side * into * 1.25;
  const keep = Math.max(.55, 1 - into * .022);
  vx *= keep; vy *= keep;
  const along = vx * p.tx + vy * p.ty;
  const want = Math.atan2(p.ty, p.tx) + (along < 0 ? Math.PI : 0);
  car.h += Math.atan2(Math.sin(want - car.h), Math.cos(want - car.h)) * Math.min(.5, into * .03);
  const c = Math.cos(car.h), s = Math.sin(car.h);
  car.u = vx * c + vy * s; car.v = (-vx * s + vy * c) * .5; car.r *= .4;
  if (into > 3 && !car.hit) { car.hit = 8; events.push('wall'); }
}

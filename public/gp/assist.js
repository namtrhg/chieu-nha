// Trợ lái cho dễ chơi: xe tự ôm cua theo đường đẹp, người chơi chỉ đẩy nó dạt sang trái hay phải.
// Chạy ở máy người chơi và đi qua đúng cửa cần lái như tay cầm, nên máy chủ và vật lý không đổi.
import { KEY, TICK, steerFor } from '../../shared/gp/car.js';
import { HALF, pointAt } from '../../shared/gp/track.js';

const SHIFT = 7; // mét dạt ngang mỗi giây khi giữ trái hay phải
const REACH = HALF - 1.2;
const SETTLE = 160; // chạy chừng này mét thì xe tự trôi gần về đường đẹp
const CAREFUL = .95; // có trợ lái thì phanh sớm hơn một chút: thả tay vẫn chạy được, người biết drift thì nhanh hơn

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Trợ phanh: nhìn biểu tốc độ phía trước, quá tay thì nhả ga đạp phanh hộ. */
export function brakeHelp(track, car, k, steering = false) {
  if (car.u < 18) return k;
  let want = Infinity;
  for (const ahead of [2, 6 + car.u * .12]) want = Math.min(want, track.samples[pointAt(track, car.s + ahead).i].speed);
  if (steering) want *= CAREFUL;
  const room = want * (k & KEY.drift ? 1.55 : 1.15); // đang drift thì ôm được cua nhanh hơn nhiều
  if (car.u > room + 1.5) return (k & ~(KEY.gas | KEY.boost)) | KEY.brake;
  return car.u > room ? k & ~(KEY.gas | KEY.boost) : k;
}

export function createSteerHelp() {
  let bias = null, stuck = 0; // bias: đang lệch khỏi đường đẹp bao nhiêu mét
  return {
    reset() { bias = null; stuck = 0; },
    /** push: -1..1, người chơi muốn dạt bên nào. racing: đã xuất phát. Trả về cần lái, có cần đặt lại xe, và có nên nhả drift (đã hết cua). */
    drive(track, car, push, racing = true) {
      const look = 7 + Math.max(0, car.u) * .25;
      const here = pointAt(track, car.s), road = track.samples[here.i];
      bias ??= car.d - road.line;
      if (push) bias += push * SHIFT * TICK;
      else bias *= Math.exp(-Math.max(0, car.u) * TICK / SETTLE);

      const at = pointAt(track, car.s + look);
      const line = track.samples[at.i].line;
      const offset = clamp(line + bias, -REACH, REACH);
      bias = offset - line; // giữ mãi một bên thì cũng không dồn thêm
      const aim = pointAt(track, car.s + look, offset);
      const angle = wrap(Math.atan2(aim.y - car.y, aim.x - car.x) - car.h - Math.atan2(car.v, Math.max(5, car.u)));
      const dist = Math.hypot(aim.x - car.x, aim.y - car.y) || 1;
      const yaw = 2.3 * Math.max(5, car.u) * Math.sin(angle) / dist;
      // quay ngang hay quay ngược thì đánh hết lái về phía đường
      const a = Math.abs(angle) > 1.6 ? Math.sign(angle) : clamp(steerFor(car, yaw) + push * .1, -1, 1);

      // đứng ì hay quay ngược hai giây liền thì đặt lại xe lên đường
      stuck = racing && (car.u < 4 || Math.abs(wrap(road.h - car.h)) > 2) ? stuck + 1 : 0;
      const reset = stuck > 40;
      if (reset) { stuck = 0; bias = null; }
      return { a, reset, ease: !!car.drift && yaw * car.drift < .25 };
    },
  };
}

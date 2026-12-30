// Máy đua cùng: bám đường đẹp, phanh theo biểu tốc độ, né xe trước mặt. Đi qua đúng cửa bấm phím như người, không đi tắt vật lý.
import { KEY, steerLock } from './car.js';
import { pointAt } from './track.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Mỗi máy một tính: tay nghề (hệ số tốc độ) và thói quen lệch khỏi đường đẹp. */
export const newDriver = (random = Math.random) => ({
  seq: 0, skill: .9 + random() * .08, lean: (random() - .5) * 1.4, pass: 0, stuck: 0,
});

export function gpBotKeys(race, me, brain) {
  const { track } = race, car = me.car;
  if (race.n < 0) return { k: 0, a: 0 };
  const look = 7 + car.u * .3;
  const at = pointAt(track, car.s + look), p = track.samples[at.i];

  // xe trước mặt chậm hơn thì dạt sang bên còn trống, sát quá mà chưa tránh được thì nhả ga chờ
  let dodge = 0, follow = 1e9;
  for (const other of race.racers.values()) {
    if (other === me || other.left) continue;
    const ahead = ((other.car.s - car.s + track.length / 2) % track.length + track.length) % track.length - track.length / 2;
    const side = other.car.d - car.d;
    if (ahead > -3 && ahead < 14 + car.u * .3 && Math.abs(side) < 3.2 && other.car.u < car.u + 3) {
      dodge = other.car.d > p.line ? -3.4 : 3.4;
      if (ahead > 0 && ahead < 5 + car.u * .1 && Math.abs(side) < 2.3) follow = Math.min(follow, other.car.u + (ahead - 5));
    }
  }
  brain.pass += (dodge - brain.pass) * .15;
  const offset = Math.max(-5.6, Math.min(5.6, p.line + brain.lean + brain.pass));
  const aim = pointAt(track, car.s + look, offset);

  const angle = wrap(Math.atan2(aim.y - car.y, aim.x - car.x) - car.h - Math.atan2(car.v, Math.max(5, car.u)));
  const dist = Math.hypot(aim.x - car.x, aim.y - car.y) || 1;
  const delta = Math.atan(3.5 * 2 * Math.sin(angle) / dist) * 1.25;
  const a = Math.max(-1, Math.min(1, delta / steerLock(Math.abs(car.u))));

  let want = Math.max(8, follow);
  for (const ahead of [2, 8 + car.u * .12]) want = Math.min(want, track.samples[pointAt(track, car.s + ahead).i].speed * brain.skill);
  let k = 0;
  if (car.u < want) k |= KEY.gas;
  else if (car.u > want + 2) k |= KEY.brake;
  if (want - car.u > 14 && car.bat > .25) k |= KEY.boost;
  k |= KEY.overtake;
  // kẹt (đâm rào, quay ngang) thì xin đặt lại lên đường
  brain.stuck = car.u < 3 || Math.abs(wrap(p.h - car.h)) > 2 ? brain.stuck + 1 : 0;
  if (race.n > 100 && brain.stuck > 40) { k |= KEY.reset; brain.stuck = 0; }
  return { k, a };
}

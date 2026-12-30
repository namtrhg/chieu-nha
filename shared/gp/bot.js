// Máy đua cùng: bám đường đẹp, drift khi cua gắt, né xe trước mặt, biết dùng đồ, làm trò khi bay, canh ga lúc xuất phát. Đi qua đúng cửa bấm phím như người, không đi tắt vật lý.
// Chỉ biết món đồ của chính nó và vị trí các xe, như người đang nhìn màn.
import { HOP, KEY, steerFor, turnRate } from './car.js';
import { pointAt } from './track.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Mỗi máy một tính: tay nghề (hệ số tốc độ) và thói quen lệch khỏi đường đẹp. */
export const newDriver = (random = Math.random) => ({
  seq: 0, skill: .9 + random() * .08, lean: (random() - .5) * 1.4, pass: 0, stuck: 0, held: 0,
  revAt: 3 + Math.floor(random() * 36), // bấm ga lúc còn chừng này nhịp; canh sớm quá thì chết máy như người
});

export function gpBotKeys(race, me, brain) {
  const { track } = race, car = me.car;
  if (race.n <= 0) return { k: race.n >= -brain.revAt ? KEY.gas : 0, a: 0 };
  const look = 7 + car.u * .25;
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
  const offset = Math.max(-6.4, Math.min(6.4, p.line + brain.lean + brain.pass));
  const aim = pointAt(track, car.s + look, offset);

  const angle = wrap(Math.atan2(aim.y - car.y, aim.x - car.x) - car.h - Math.atan2(car.v, Math.max(5, car.u)));
  const dist = Math.hypot(aim.x - car.x, aim.y - car.y) || 1;
  const yaw = 2.3 * Math.max(5, car.u) * Math.sin(angle) / dist; // cần quay bao nhiêu rad/s để tới điểm ngắm
  const a = Math.abs(angle) > 1.6 ? Math.sign(angle) : steerFor(car, yaw);

  let want = Math.max(8, follow);
  for (const ahead of [2, 8 + car.u * .12]) want = Math.min(want, track.samples[pointAt(track, car.s + ahead).i].speed * brain.skill * 1.3);
  let k = 0;
  if (car.u < want) k |= KEY.gas;
  else if (car.u > want + 3) k |= KEY.brake;
  // cua gắt hơn mức lái thường thì drift, thẳng lại thì buông để ăn cú bứt
  if (car.drift ? yaw * car.drift > .6 : car.u > 22 && Math.abs(yaw) > turnRate(car.u) * .7) k |= KEY.drift;
  // đang bay qua bục thì nhả ra bấm lại một cái để làm trò
  if (car.air > 0 && car.span > HOP && !car.trick) k = car.dk ? k & ~KEY.drift : k | KEY.drift;
  const straight = Math.abs(yaw) < .35 && !car.drift;

  // dùng đồ: nghĩ một chút rồi mới bấm, dép thì đợi có xe phía trước, vỏ dưa thì đợi có xe bám sau
  brain.held = me.item && race.n >= me.roll ? brain.held + 1 : 0;
  if (brain.held > 12) {
    let front = false, back = false;
    for (const other of race.racers.values()) {
      if (other === me || other.left || other.place) continue;
      const gap = race.gap(car.s, other.car.s);
      if (gap > 4 && gap < 140) front = true;
      if (gap < -3 && gap > -35) back = true;
    }
    const now = { ot: straight, ot3: straight, dep: front, dua: back }[me.item] ?? true;
    if (now || brain.held > 130) { k |= KEY.item; brain.held = 0; }
  }
  // kẹt (đâm rào, quay ngang) thì xin đặt lại lên đường
  // hai máy chen nhau thì cứ nhích được vài m/s mà không thoát, nên ngưỡng chậm phải cao hơn lúc đứng hẳn
  brain.stuck = !(car.spin > 0) && (car.u < 6 || Math.abs(wrap(p.h - car.h)) > 2) ? brain.stuck + 1 : 0;
  if (race.n > 100 && brain.stuck > 40) { k |= KEY.reset; brain.stuck = 0; }
  return { k, a };
}

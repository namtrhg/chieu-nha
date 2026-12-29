// Người máy: chạy theo mốc, nhảy khi trước mặt là hố, canh thanh quay, ném đồ khi có người trong tầm.
// Chỉ nhìn những gì người chơi cũng nhìn thấy, và đi đứng bằng đúng bộ phím như người.
import { TICK, brickLeft } from './track.js';
import { KEY, RADIUS, SPEED, barHits, rollerHits, solidAt } from './physics.js';

/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./race.js').Racer} Racer */
/** @typedef {{ cuts: boolean[], skill: number, stuck: number, best: number, wait: number, use: number, seq: number }} Brain */

/** @param {() => number} rng @returns {Brain} */
export function newBrain(rng = Math.random) {
  return { cuts: Array.from({ length: 5 }, () => rng() < .4), skill: .5 + rng() * .5, stuck: 0, best: 0, wait: 0, use: 0, seq: 0 };
}

/** Chặng đang chạy và mốc kế tiếp. @param {import('./track.js').Track['routes']} routes @param {Brain} brain @param {number} x */
function target(routes, brain, x) {
  const leg = routes.findIndex((l) => x < l.to);
  const i = leg < 0 ? routes.length - 1 : leg;
  const path = (brain.cuts[i] && routes[i].cut) || routes[i].main;
  return path.find(([px]) => px > x + .35) ?? routes[i + 1]?.main[0] ?? path[path.length - 1];
}

/** Tám hướng gần nhất với vectơ (dx, dy). @param {number} dx @param {number} dy */
function keysToward(dx, dy) {
  const d = Math.hypot(dx, dy) || 1, x = dx / d, y = dy / d;
  return (x > .38 ? KEY.right : x < -.38 ? KEY.left : 0) | (y > .38 ? KEY.down : y < -.38 ? KEY.up : 0);
}

/**
 * Bộ phím của máy cho tick kế tiếp.
 * @param {Race} race @param {Racer} me @param {Brain} brain @param {() => number} [rng] @returns {{ k: number, a: number | null }}
 */
export function botKeys(race, me, brain, rng = Math.random) {
  const { r } = me, n = race.n + 1, { map } = race;
  if (n <= 0 || r.done || r.fall > 0) { brain.stuck = 0; return { k: 0, a: null }; }

  // kẹt lâu (tường trượt, bị chen) thì đi ngang một lúc; rơi hoài ở đường tắt thì thôi đi đường tắt
  if (r.x > brain.best + .5) { brain.best = r.x; brain.stuck = 0; } else brain.stuck++;
  if (r.x < brain.best - 6) { brain.best = r.x; brain.stuck = 0; if (rng() < .5) brain.cuts = brain.cuts.map(() => false); }

  const [tx, ty] = target(map.routes, brain, r.x);
  let k = keysToward(tx - r.x, ty - r.y);
  // nấm nảy ngay trước mặt thì lách sang một bên
  const to = Math.hypot(tx - r.x, ty - r.y) || 1, hx = (tx - r.x) / to, hy = (ty - r.y) / to;
  const block = map.bumpers.find((b) => {
    const along = (b.x - r.x) * hx + (b.y - r.y) * hy, aside = (b.x - r.x) * -hy + (b.y - r.y) * hx;
    return along > 0 && along < b.r + 1.6 && Math.abs(aside) < b.r + RADIUS + .15;
  });
  if (block) {
    const side = (block.x - r.x) * -hy + (block.y - r.y) * hx > 0 ? -1 : 1;
    k = keysToward(hx * .5 - hy * side, hy * .5 + hx * side);
  }
  if (brain.stuck > 45) {
    k = keysToward(brain.stuck % 90 < 68 ? .2 : 1, brain.stuck % 180 < 90 ? 1 : -1);
    if (brain.stuck > 260) brain.stuck = 0;
  }

  const mx = (k & KEY.right ? 1 : 0) - (k & KEY.left ? 1 : 0), my = (k & KEY.down ? 1 : 0) - (k & KEY.up ? 1 : 0);
  const len = Math.hypot(mx, my) || 1, ux = mx / len, uy = my / len;
  const solid = (/** @type {number} */ d, /** @type {number} */ at = n) => solidAt(race.world, r.x + ux * d, r.y + uy * d, at);
  let jump = false, wait = false;

  if (r.z <= 0 && (mx || my) && !solid(.8)) {
    // hết sàn phía trước: bên kia chắc chắn còn chỗ đáp thì nhảy, không thì đứng chờ sàn
    if ([2.2, 2.8, 3.4].some((d) => solid(d, n + 8) && solid(d, n + 14))) jump = true;
    else { brain.stuck = Math.min(brain.stuck, 30); return { k: 0, a: null }; }
  }

  // nhìn trước vài tick xem thanh quay có quất vào chỗ mình sắp đứng
  for (const bar of map.bars) {
    if (Math.abs(r.x - bar.x) > bar.len + 2.5 || Math.abs(r.y - bar.y) > bar.len + 2.5) continue;
    if (bar.low) {
      if (brain.skill > .6 && barHits(bar, r.x + ux * .9, r.y + uy * .9, n + 3)) jump = true;
    } else if (!barHits(bar, r.x, r.y, n)) {
      for (let k2 = 2; k2 <= 12; k2 += 2) if (barHits(bar, r.x + ux * SPEED * TICK * k2, r.y + uy * SPEED * TICK * k2, n + k2)) wait = true;
    }
  }
  // xe, thùng, bóng tuyết băng ngang: đang ngoài tầm mà đi tiếp sẽ đụng thì đứng chờ nó qua
  if (brain.skill > .6) {
    for (const o of map.rollers) {
      if (Math.abs(r.x - o.x) > o.r + 3 || rollerHits(o, r.x, r.y, n)) continue;
      for (let k2 = 2; k2 <= 10; k2 += 2) if (rollerHits(o, r.x + ux * SPEED * TICK * k2, r.y + uy * SPEED * TICK * k2, n + k2)) wait = true;
    }
  }
  if (brain.skill > .7 && map.bricks.some((b) => brickLeft(b, n) < 8 && Math.hypot(r.x + ux * 1.6 - b.x, r.y + uy * 1.6 - b.y) < b.r && Math.hypot(r.x - b.x, r.y - b.y) > b.r)) wait = true;

  if (wait && brain.stuck < 90) return { k: 0, a: null };
  if (jump && !(r.prev & KEY.jump)) k |= KEY.jump;
  if (r.stamina > (r.sprinting ? .1 : .6) && solid(3.5) && brain.skill > .55) k |= KEY.sprint;

  // dùng đồ: chờ một nhịp ngẫu nhiên rồi mới bấm, cho giống người
  let aim = null;
  const item = me.items[0];
  if (item && me.cool === 0 && ++brain.use > 14 + (1 - brain.skill) * 40) {
    const others = race.active().filter((p) => p !== me && !p.r.done && p.r.fall === 0);
    let go = false;
    if (item === 'boost') go = solid(4) && solid(7);
    else if (item === 'bomb') {
      const mark = others.find((p) => { const d = Math.hypot(p.r.x - r.x, p.r.y - r.y); return d > 3.2 && d < 6.8 && p.r.x >= r.x - 1; });
      if (mark) { go = true; aim = Math.atan2(mark.r.y - r.y, mark.r.x - r.x); }
    } else go = others.some((p) => r.x - p.r.x > .5 && r.x - p.r.x < 6 && Math.abs(r.y - p.r.y) < 3);
    if (go || brain.use > 120) { k |= KEY.use; brain.use = 0; }
  }
  return { k, a: aim };
}

// Một ván đua, máy chủ giữ toàn bộ: vị trí, va chạm, đồ đạc, bẫy, cổng kiểm tra, đồng hồ, thứ hạng.
// Máy khách chỉ gửi phím đang giữ; không có đường nào để tự khai vị trí hay điểm.
import { MAPS } from './maps.js';
import { CHECKPOINTS, FINISH_X, TICK, TILE_DELAY, TILE_GONE } from './track.js';
import { KEY, SAFE_TICKS, knock, newRunner, solidAt, step } from './physics.js';

/** @typedef {import('./physics.js').Runner} Runner */
/** @typedef {'banana' | 'bomb' | 'slime' | 'boost'} Item */
/** @typedef {{ id: string, name: string, look: number, bot?: boolean }} Entrant */
/**
 * @typedef {Entrant & {
 *   r: Runner, keys: number, aim: number | null, queue: { s: number, k: number, a: number | null }[], seq: number, ack: number,
 *   items: Item[], cool: number, gone: boolean, left: boolean, finishTick: number | null, place: number | null,
 *   falls: number, hits: number, hurt: number, used: number, wasUse: boolean
 * }} Racer
 */
/** @typedef {{ id: number, kind: 'banana' | 'slime', x: number, y: number, r: number, owner: string, born: number, until: number }} Trap */
/** @typedef {{ id: number, x0: number, y0: number, x: number, y: number, born: number, at: number, owner: string }} Bomb */
/** @typedef {[type: string, id: string | null, x: number, y: number, other?: string]} RaceEvent */

export const TICKS_PER_SECOND = 20;
export const RACE_TICKS = 90 * TICKS_PER_SECOND;
export const COUNTDOWN_TICKS = 5 * TICKS_PER_SECOND;
export const ITEMS = /** @type {Item[]} */ (['banana', 'bomb', 'slime', 'boost']);
export const MAX_ITEMS = 2;
export const USE_COOLDOWN = 16;
export const BOMB_THROW = 5, BOMB_RADIUS = 2.6; // máy khách dùng để vẽ vòng điểm rơi
const BOX_BACK = 100, BOMB_FUSE = 14, SLIME_TICKS = 120, BANANA_TICKS = 600;
const MAX_TRAPS = 24;
const POINTS = [100, 80, 65];
/** Vận may theo thứ hạng: người tụt lại dễ được đồ đuổi kịp, người dẫn chủ yếu được bẫy. */
const ODDS = {
  lead: { banana: .4, slime: .35, bomb: .15, boost: .1 },
  mid: { banana: .25, slime: .25, bomb: .25, boost: .25 },
  back: { banana: .1, slime: .15, bomb: .35, boost: .4 },
};

const round = (/** @type {number} */ v) => Math.round(v * 100) / 100;

export class Race {
  /** @param {Entrant[]} entrants @param {{ rng?: () => number, countdown?: number, ticks?: number, map?: import('./track.js').Track }} [opts] */
  constructor(entrants, { rng = Math.random, countdown = COUNTDOWN_TICKS, ticks = RACE_TICKS, map = MAPS.pho } = {}) {
    this.rng = rng;
    this.map = map;
    this.n = -countdown;
    this.ticks = ticks;
    this.over = false;
    this.finished = 0;
    this.nextId = 1;
    /** @type {Trap[]} */ this.traps = [];
    /** @type {Bomb[]} */ this.bombs = [];
    /** @type {RaceEvent[]} */ this.events = [];
    this.boxes = map.boxes.map(() => 0); // tick hộp đồ có lại
    /** @type {import('./physics.js').World} */ this.world = { map, tiles: new Map(), slimes: [] };
    // xáo chỗ đứng cho công bằng, xếp hai hàng
    const spots = entrants.map((_, i) => i);
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    /** @type {Map<string, Racer>} */ this.racers = new Map();
    entrants.forEach((e, i) => {
      const k = spots[i];
      this.racers.set(e.id, {
        ...e, r: newRunner(k % 2 ? 2.6 : 5, -5 + Math.floor(k / 2) * 2), keys: 0, aim: null, queue: [], seq: -1, ack: -1,
        items: [], cool: 0, gone: false, left: false, finishTick: null, place: null, falls: 0, hits: 0, hurt: 0, used: 0, wasUse: false,
      });
    });
  }

  /** Phím người chơi gửi lên. Chỉ nhận số thứ tự tăng dần, mỗi tick tiêu đúng một tin nên gửi dồn cũng không chạy nhanh hơn. @param {string} id @param {{ s?: unknown, k?: unknown, a?: unknown }} msg */
  input(id, msg) {
    const p = this.racers.get(id);
    const { s, k, a } = msg;
    if (!p || p.left || typeof s !== 'number' || !Number.isInteger(s) || s <= p.seq || typeof k !== 'number' || !Number.isInteger(k) || k < 0 || k > 127) return;
    p.seq = s;
    p.queue.push({ s, k, a: typeof a === 'number' && Number.isFinite(a) ? a : null });
    if (p.queue.length > 4) p.queue.shift();
  }

  /** Rớt mạng: nhân vật đứng yên chờ. @param {string} id */
  drop(id) { const p = this.racers.get(id); if (p) { p.gone = true; p.keys = 0; p.queue = []; } }

  /** Vào lại: máy khách mới đếm số thứ tự lại từ đầu. @param {string} id */
  rejoin(id) { const p = this.racers.get(id); if (p && !p.left) { p.gone = false; p.seq = p.ack = -1; p.queue = []; p.keys = 0; } }

  /** Rời hẳn: thôi mô phỏng, kết quả vẫn giữ tên. @param {string} id */
  leave(id) { const p = this.racers.get(id); if (p) { p.gone = p.left = true; p.keys = 0; p.queue = []; } }

  /** @param {string} type @param {Racer | null} p @param {{ x: number, y: number }} at @param {string} [other] */
  emit(type, p, at, other) {
    this.events.push(other === undefined ? [type, p?.id ?? null, round(at.x), round(at.y)] : [type, p?.id ?? null, round(at.x), round(at.y), other]);
  }

  /** Người còn đang chạy (chưa về, chưa bỏ). */
  active() { return [...this.racers.values()].filter((p) => !p.left); }

  tick() {
    if (this.over) return;
    const n = ++this.n;
    const going = n > 0;
    this.world.slimes = this.traps.filter((t) => t.kind === 'slime');
    for (const [i, t] of this.world.tiles) if (n >= t + TILE_DELAY + TILE_GONE) this.world.tiles.delete(i);
    const live = this.active();
    /** @type {Racer[]} */
    const arrived = [];

    for (const p of live) {
      // mạng giật làm tin dồn lại thì bỏ bớt tin cũ, không để trễ dần
      while (p.queue.length > 2) p.queue.shift();
      const next = p.queue.shift();
      if (next) { p.keys = next.k; p.aim = next.a; p.ack = next.s; }
      const keys = going && !p.gone ? p.keys : 0;
      for (const e of step(p.r, keys, n, this.world)) {
        if (e === 'finish') { p.finishTick = n; arrived.push(p); continue; }
        if (e === 'fall') p.falls++;
        this.emit(e, p, p.r);
      }
      const use = !!(keys & KEY.use);
      if (use && !p.wasUse) this.use(p);
      p.wasUse = use;
      if (p.cool > 0) p.cool--;
    }

    // cùng về trong một tick thì ai vượt vạch xa hơn đứng trước
    for (const p of arrived.sort((a, b) => b.r.x - a.r.x)) {
      p.place = ++this.finished;
      this.emit('finish', p, p.r, String(p.place));
    }

    if (going) {
      this.collide(live);
      this.explode();
      this.pickUp(live);
      this.stepTraps(live);
    }
    this.traps = this.traps.filter((t) => n < t.until);

    if (n >= this.ticks || (going && this.active().every((p) => p.r.done || p.gone)) || !this.active().length) this.over = true;
  }

  /** Người húc người. @param {Racer[]} live */
  collide(live) {
    const bodies = live.filter((p) => !p.r.done && p.r.fall === 0);
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        let dx = b.r.x - a.r.x, dy = b.r.y - a.r.y, d = Math.hypot(dx, dy);
        if (d >= .9 || Math.abs(a.r.z - b.r.z) > .8) continue;
        if (d < 1e-4) { dx = this.rng() - .5; dy = this.rng() - .5; d = Math.hypot(dx, dy); }
        const nx = dx / d, ny = dy / d, apart = (.9 - d) / 2;
        a.r.x -= nx * apart; a.r.y -= ny * apart;
        b.r.x += nx * apart; b.r.y += ny * apart;
        const va = a.r.vx * nx + a.r.vy * ny, vb = b.r.vx * nx + b.r.vy * ny, closing = va - vb;
        if (closing <= 0) continue;
        const rammer = va > -vb ? a : b, target = rammer === a ? b : a, sign = rammer === a ? 1 : -1;
        if (closing > 6 && rammer.r.sprinting && target.r.inv === 0) {
          knock(target.r, nx * sign, ny * sign, 8.5, 3, 7);
          target.r.inv = SAFE_TICKS;
          rammer.r.vx *= .4; rammer.r.vy *= .4;
          rammer.hits++; target.hurt++;
          this.emit('ram', target, target.r, rammer.id);
        } else {
          const push = closing * .8;
          a.r.vx -= nx * push; a.r.vy -= ny * push;
          b.r.vx += nx * push; b.r.vy += ny * push;
          if (closing > 3) this.emit('bump', target, target.r);
        }
      }
    }
  }

  /** Dùng món đầu túi. @param {Racer} p */
  use(p) {
    if (this.n <= 0 || p.cool > 0 || !p.items.length || p.r.done || p.r.fall > 0 || p.r.stun > 0) return;
    const item = /** @type {Item} */ (p.items.shift());
    p.cool = USE_COOLDOWN;
    p.used++;
    const { r } = p, fx = Math.cos(r.face), fy = Math.sin(r.face);
    if (item === 'boost') {
      r.boost = 50;
    } else if (item === 'bomb') {
      const a = p.aim ?? r.face;
      this.bombs.push({ id: this.nextId++, x0: r.x, y0: r.y, x: r.x + Math.cos(a) * BOMB_THROW, y: r.y + Math.sin(a) * BOMB_THROW, born: this.n, at: this.n + BOMB_FUSE, owner: p.id });
    } else {
      // đặt phía sau lưng; sau lưng là vực thì đặt ngay dưới chân
      const back = item === 'banana' ? 1.2 : 2;
      let x = r.x - fx * back, y = r.y - fy * back;
      if (!solidAt(this.world, x, y, this.n)) { x = r.x; y = r.y; }
      const banana = item === 'banana';
      this.traps.push({ id: this.nextId++, kind: item, x, y, r: banana ? .75 : 1.8, owner: p.id, born: this.n, until: this.n + (banana ? BANANA_TICKS : SLIME_TICKS) });
      if (this.traps.length > MAX_TRAPS) this.traps.shift();
    }
    this.emit(`use:${item}`, p, r);
  }

  explode() {
    for (const b of this.bombs.filter((x) => x.at <= this.n)) {
      this.emit('boom', null, b, b.owner);
      const owner = this.racers.get(b.owner);
      for (const p of this.active()) {
        const d = Math.hypot(p.r.x - b.x, p.r.y - b.y);
        if (d > BOMB_RADIUS || p.r.done || p.r.fall > 0 || p.r.inv > 0) continue;
        knock(p.r, p.r.x - b.x || 1, p.r.y - b.y, 13 * (1 - d / BOMB_RADIUS * .4), 7, 14);
        p.r.inv = SAFE_TICKS;
        p.hurt++;
        if (owner && owner !== p) owner.hits++;
        this.emit('blasted', p, p.r, b.owner);
      }
    }
    this.bombs = this.bombs.filter((b) => b.at > this.n);
  }

  /** Thứ hạng hiện tại của từng người, 0 là đang dẫn. */
  standing() {
    return [...this.racers.values()].sort((a, b) => this.compare(a, b));
  }

  /** @param {Racer} a @param {Racer} b */
  compare(a, b) {
    if (a.place || b.place) return (a.place ?? Infinity) - (b.place ?? Infinity);
    // chưa về: qua nhiều cổng hơn đứng trên, rồi tới ai gần cổng kế hơn
    const gate = (/** @type {Racer} */ p) => (CHECKPOINTS[p.r.cp]?.x ?? FINISH_X) - p.r.x;
    return b.r.cp - a.r.cp || gate(a) - gate(b);
  }

  /** @param {Racer} p @returns {Item} */
  roll(p) {
    const order = this.standing().filter((q) => !q.left), rank = order.indexOf(p), share = order.length > 1 ? rank / (order.length - 1) : .5;
    const odds = share < .34 ? ODDS.lead : share > .66 ? ODDS.back : ODDS.mid;
    let at = this.rng();
    for (const item of ITEMS) if ((at -= odds[item]) < 0) return item;
    return 'boost';
  }

  /** @param {Racer[]} live */
  pickUp(live) {
    this.map.boxes.forEach((box, i) => {
      if (this.boxes[i] > this.n) return;
      const p = live.find((q) => q.items.length < MAX_ITEMS && !q.r.done && q.r.fall === 0 && !q.gone && q.r.z < 1.2 && Math.hypot(q.r.x - box.x, q.r.y - box.y) < .9);
      if (!p) return;
      const item = this.roll(p);
      p.items.push(item);
      this.boxes[i] = this.n + BOX_BACK;
      this.emit('pickup', p, box, item);
    });
  }

  /** @param {Racer[]} live */
  stepTraps(live) {
    this.traps = this.traps.filter((t) => {
      if (t.kind !== 'banana') return true;
      const p = live.find((q) => !q.r.done && q.r.fall === 0 && q.r.z < .15 && q.r.inv === 0
        && (q.id !== t.owner || this.n >= t.born + 20) && Math.hypot(q.r.x - t.x, q.r.y - t.y) < t.r);
      if (!p) return true;
      p.r.slip = 22;
      p.r.inv = SAFE_TICKS;
      p.hurt++;
      const owner = this.racers.get(t.owner);
      if (owner && owner !== p) owner.hits++;
      this.emit('slip', p, p.r, t.owner);
      return false;
    });
  }

  /** Trạng thái chung gửi cho cả phòng, kèm chuyện đã xảy ra từ lần gửi trước. */
  snapshot() {
    const events = this.events;
    this.events = [];
    return {
      t: 'race',
      n: this.n,
      m: this.map.id,
      p: this.active().map((p) => {
        const r = p.r;
        const flags = (r.fall ? 1 : 0) | (r.stun ? 2 : 0) | (r.slip ? 4 : 0) | (r.boost ? 8 : 0) | (r.inv ? 16 : 0) | (r.done ? 32 : 0) | (p.gone ? 64 : 0) | (r.slow ? 128 : 0) | (r.sprinting ? 256 : 0);
        return [p.id, round(r.x), round(r.y), round(r.z), round(r.vx), round(r.vy), round(r.face), flags, r.cp, p.place ?? 0];
      }),
      bx: this.boxes.map((at) => (at > this.n ? '0' : '1')).join(''),
      tr: this.traps.map((t) => [t.id, t.kind, round(t.x), round(t.y), t.r]),
      tl: [...this.world.tiles],
      bm: this.bombs.map((b) => [b.id, round(b.x0), round(b.y0), round(b.x), round(b.y), b.born, b.at]),
      ev: events,
    };
  }

  /** Phần riêng của một người: đủ để máy họ đoán tiếp từ đúng chỗ máy chủ đang đứng. @param {string} id */
  own(id) {
    const p = this.racers.get(id);
    return p && !p.left ? { ack: p.ack, r: p.r, items: p.items, cool: p.cool } : null;
  }

  /** Bảng xếp hạng cuối ván, kèm điểm và mấy kỷ lục cho vui. */
  results() {
    const rows = this.standing().map((p, i) => {
      const progress = Math.max(0, Math.min(1, p.r.x / FINISH_X));
      return {
        id: p.id, name: p.name, look: p.look, bot: !!p.bot, left: p.left, rank: i + 1,
        time: p.finishTick === null ? null : round(p.finishTick * TICK), progress: round(progress), cp: p.r.cp,
        points: p.place ? POINTS[i] ?? Math.max(30, 50 - (i - 3) * 4) : Math.round(30 * progress),
        falls: p.falls, hits: p.hits, hurt: p.hurt, used: p.used,
      };
    });
    /** @param {'falls' | 'hits' | 'hurt'} key */
    const most = (key) => {
      const best = rows.reduce((a, b) => (b[key] > a[key] ? b : a), rows[0]);
      return best && best[key] > 0 ? { id: best.id, name: best.name, count: best[key] } : null;
    };
    return { rows, records: { falls: most('falls'), hits: most('hits'), hurt: most('hurt') } };
  }
}

// Một chặng Đua Công Thức trên máy chủ: xuất phát đèn, đếm vòng, va chạm, núp gió, chế độ vượt, xếp hạng.
// Cùng bộ hàm với Race của Chaos Race (input, tick, snapshot, own, results, drop...) nên phòng dùng chung một đường.
import { TICK, newCar, step } from './car.js';
import { LAPS, pointAt, trackById } from './track.js';

export const GP_COUNTDOWN = 130; // nhịp: 1,5s giới thiệu đường, 5 đèn đỏ, tắt đèn là chạy
export const GP_TICKS = 5 * 60 * 20;
export const FINISH_GRACE = 30 * 20; // người đầu về đích thì những người còn lại có chừng này
const INPUT_QUEUE = 4;
const OVERTAKE_HOLD = 60; // nhịp: vừa vượt qua thì vẫn còn điện thêm chừng này
const RADIUS = 1.05, NOSE = 1.45; // mỗi xe là hai vòng tròn, trước và sau
const POINTS = [100, 75, 55];
const round = (v) => Math.round(v * 100) / 100;

/** Ô xuất phát thứ i: so le hai bên, sau vạch. */
export const gridSlot = (track, i) => ({ s: track.length - 9 - i * 7, d: i % 2 ? 3.2 : -3.2 });

export class GpRace {
  constructor(entrants, { map, countdown = GP_COUNTDOWN, ticks = GP_TICKS, laps = LAPS } = {}) {
    this.track = typeof map === 'string' || !map?.samples ? trackById(map?.id ?? map) : map;
    this.map = { id: this.track.id, name: this.track.name };
    this.laps = laps;
    this.n = -countdown;
    this.ticks = ticks;
    this.over = false;
    this.events = [];
    this.fastest = null;
    this.topSpeed = null;
    this.firstAt = null;
    this.racers = new Map();
    // bốc thăm vị trí xuất phát
    const order = [...entrants];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    order.forEach((e, i) => {
      const slot = gridSlot(this.track, i), at = pointAt(this.track, slot.s, slot.d);
      const car = newCar(at.x, at.y, at.h, at.i);
      car.s = slot.s; car.d = slot.d;
      this.racers.set(e.id, {
        ...e, car, queue: [], last: { k: 0, a: null }, ack: 0, seen: 0, left: false, gone: false,
        lap: 0, place: null, finishTick: null, lapFrom: 0, lapTime: null, best: null, half: true, top: 0, hits: 0, charge: 0, tow: 0,
      });
    });
  }

  active() { return [...this.racers.values()].filter((p) => !p.left); }

  input(id, m) {
    const p = this.racers.get(id);
    if (!p || p.left || !Number.isSafeInteger(m?.s) || m.s <= p.seen || !Number.isSafeInteger(m.k)) return;
    p.seen = m.s;
    p.queue.push({ s: m.s, k: m.k & 127, a: Number.isFinite(m.a) ? Math.max(-1, Math.min(1, m.a)) : null });
    if (p.queue.length > INPUT_QUEUE) p.queue.shift();
  }

  drop(id) { const p = this.racers.get(id); if (p) { p.gone = true; p.queue.length = 0; p.last = { k: 0, a: null }; } }

  /** Tải lại trang thì số thứ tự phím đếm lại từ đầu. */
  rejoin(id) { const p = this.racers.get(id); if (p) { p.gone = false; p.seen = 0; p.ack = 0; p.queue.length = 0; } }

  leave(id) { const p = this.racers.get(id); if (p) { p.left = true; p.queue.length = 0; } }

  emit(type, p, other) { this.events.push([type, p.id, round(p.car.x), round(p.car.y), other]); }

  /** Quãng đường đã đi, tính từ vạch xuất phát; trên lưới là số âm. */
  progress(p) { return (p.lap - 1) * this.track.length + p.car.s; }

  tick() {
    if (this.over) return;
    this.n++;
    const live = this.n > 0;
    const cars = this.active();
    for (const p of cars) {
      const next = p.queue.shift();
      if (next) { p.last = next; p.ack = next.s; }
      if (p.queue.length > 2) p.queue.shift();
      const before = p.car.s;
      // về đích rồi thì xe tự chạy chậm dần, mất mạng thì buông ga
      const input = p.place ? { k: p.car.u > 25 ? 2 : p.car.u < 18 ? 1 : 0, a: this.cruise(p) } : p.last;
      for (const event of step(p.car, input, this.track, { live, ovt: p.charge > 0, tow: p.tow })) if (event === 'wall' || event === 'reset') this.emit(event, p);
      if (live) this.count(p, before);
    }
    this.collide(cars);
    this.air(cars);
    if (!live) return;
    const running = cars.filter((p) => !p.place && !p.gone);
    if (!cars.length || !running.length || this.n >= this.ticks || (this.firstAt !== null && this.n - this.firstAt >= FINISH_GRACE)) this.over = true;
  }

  /** Góc lái giữ xe đã về đích đi giữa đường. */
  cruise(p) {
    const at = pointAt(this.track, p.car.s + 18, 0);
    const angle = Math.atan2(at.y - p.car.y, at.x - p.car.x) - p.car.h;
    return Math.max(-1, Math.min(1, Math.atan2(Math.sin(angle), Math.cos(angle)) * 2.5));
  }

  /** Qua vạch thì cộng vòng; lùi qua vạch thì trừ lại. Phải đi quá nửa vòng mới được tính vòng mới. */
  count(p, before) {
    const { length } = this.track, s = p.car.s;
    if (s > length * .4 && s < length * .6) p.half = true;
    p.top = Math.max(p.top, p.car.u);
    if (p.top === p.car.u && p.car.u > (this.topSpeed?.speed ?? 0)) this.topSpeed = { id: p.id, speed: p.car.u };
    if (before > length * .75 && s < length * .25) {
      const first = p.lap === 0;
      if (!first && !p.half) return;
      p.lap++;
      p.half = false;
      // thời điểm cắt vạch, chính xác hơn một nhịp
      const now = (this.n - Math.min(1, s / Math.max(1, p.car.u * TICK))) * TICK;
      if (!first && !p.place) {
        p.lapTime = now - p.lapFrom;
        if (p.best === null || p.lapTime < p.best) p.best = p.lapTime;
        if (!this.fastest || p.lapTime < this.fastest.time) { this.fastest = { id: p.id, time: p.lapTime }; if (p.lap > 2) this.emit('fastest', p); }
        this.emit('lap', p, p.lap);
      }
      if (!p.place) p.lapFrom = first ? 0 : now;
      if (p.lap > this.laps && !p.place) {
        p.place = 1 + [...this.racers.values()].filter((q) => q.place).length;
        p.finishTick = now;
        this.firstAt ??= this.n;
        this.emit('finish', p, p.place);
      }
    } else if (before < length * .25 && s > length * .75 && p.lap > 0) { p.lap--; p.half = true; }
  }

  collide(cars) {
    const ends = (c) => [1, -1].map((side) => [c.x + Math.cos(c.h) * NOSE * side, c.y + Math.sin(c.h) * NOSE * side]);
    const speed = (c) => [c.u * Math.cos(c.h) - c.v * Math.sin(c.h), c.u * Math.sin(c.h) + c.v * Math.cos(c.h)];
    const set = (c, [vx, vy]) => { c.u = vx * Math.cos(c.h) + vy * Math.sin(c.h); c.v = -vx * Math.sin(c.h) + vy * Math.cos(c.h); };
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i].car, b = cars[j].car;
        if (Math.abs(a.x - b.x) > 6 || Math.abs(a.y - b.y) > 6) continue;
        let hit = null, deep = 0;
        for (const [ax, ay] of ends(a)) for (const [bx, by] of ends(b)) {
          const d = Math.hypot(bx - ax, by - ay), over = RADIUS * 2 - d;
          if (over > deep) { deep = over; hit = [(bx - ax) / (d || 1), (by - ay) / (d || 1)]; }
        }
        if (!hit) continue;
        const [nx, ny] = hit;
        a.x -= nx * deep / 2; a.y -= ny * deep / 2; b.x += nx * deep / 2; b.y += ny * deep / 2;
        const va = speed(a), vb = speed(b), closing = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * ny;
        if (closing <= 0) continue;
        const push = closing * .65;
        set(a, [va[0] - nx * push, va[1] - ny * push]);
        set(b, [vb[0] + nx * push, vb[1] + ny * push]);
        // hai bánh chạm nhau thì lắc đuôi một chút
        const twist = closing * .02;
        a.r += (nx * Math.sin(a.h) - ny * Math.cos(a.h)) * twist;
        b.r -= (nx * Math.sin(b.h) - ny * Math.cos(b.h)) * twist;
        if (closing > 4 && !a.hit && !b.hit) {
          a.hit = b.hit = 8;
          cars[i].hits++; cars[j].hits++;
          this.emit('crash', cars[i], cars[j].id);
        }
      }
    }
  }

  /** Núp gió (xe trước che) và quyền dùng chế độ vượt (cách xe trước dưới 1 giây, từ vòng 2). */
  air(cars) {
    const { length } = this.track;
    for (const p of cars) {
      let tow = 0, close = false;
      for (const q of cars) {
        if (q === p) continue;
        const gap = ((q.car.s - p.car.s) % length + length) % length;
        if (gap > 3 && gap < 40 && Math.abs(q.car.d - p.car.d) < 3) tow = Math.max(tow, Math.min(1, (40 - gap) / 25));
        if (gap > 0 && gap < Math.max(12, p.car.u)) close = true;
      }
      p.tow = round(tow);
      if (close && p.lap >= 2) p.charge = OVERTAKE_HOLD;
      else if (p.charge) p.charge--;
    }
  }

  /** Người đã về đích xếp theo thứ tự cán vạch, còn lại theo quãng đường. */
  standing() {
    return [...this.racers.values()].sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || (a.left ? 1 : 0) - (b.left ? 1 : 0) || this.progress(b) - this.progress(a));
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
        const c = p.car;
        const flags = (c.brake ? 1 : 0) | (c.boost || c.ovt ? 2 : 0) | (c.aero ? 4 : 0) | (c.off > 1 ? 8 : 0) | (c.slide > .35 ? 16 : 0) | (p.place ? 32 : 0) | (p.gone ? 64 : 0) | (c.gas ? 128 : 0);
        return [p.id, round(c.x), round(c.y), round(c.h), round(c.u), round(c.st), flags, p.lap, round(c.s), c.gear, p.place ?? 0];
      }),
      ev: events,
    };
  }

  /** Phần riêng của một người: đủ để máy họ đoán tiếp từ đúng chỗ máy chủ đang đứng. */
  own(id) {
    const p = this.racers.get(id);
    return p && !p.left ? { ack: p.ack, car: p.car, ovt: p.charge > 0, tow: p.tow, from: round(p.lapFrom), lapTime: p.lapTime, best: p.best } : null;
  }

  /** Bảng xếp hạng cuối chặng, kèm điểm và mấy kỷ lục. */
  results() {
    const total = this.laps * this.track.length;
    const rows = this.standing().map((p, i) => {
      const progress = Math.max(0, Math.min(1, this.progress(p) / total));
      return {
        id: p.id, name: p.name, look: p.look, bot: !!p.bot, left: p.left, rank: i + 1,
        time: p.finishTick === null ? null : round(p.finishTick), progress: round(progress), best: p.best === null ? null : round(p.best),
        points: p.place ? POINTS[i] ?? Math.max(30, 50 - (i - 3) * 4) : Math.round(30 * progress),
      };
    });
    const named = (r, extra) => r && this.racers.has(r.id) ? { name: this.racers.get(r.id).name, ...extra } : null;
    const rough = [...this.racers.values()].sort((a, b) => b.hits - a.hits)[0];
    return {
      rows,
      records: {
        fastest: named(this.fastest, { time: this.fastest && round(this.fastest.time) }),
        speed: named(this.topSpeed, { kmh: this.topSpeed && Math.round(this.topSpeed.speed * 3.6) }),
        hits: rough?.hits ? { name: rough.name, count: rough.hits } : null,
      },
    };
  }
}

// Tiến lên miền Nam — dùng chung cho server (trọng tài, máy chơi) và trình duyệt (gợi ý, kiểm tra nước đánh).
import { rankOf, suitOf } from './rules.js';

// Hạng 3 < 4 < … < K < A < 2 (0..12), chất bích < tép < rô < cơ.
const SUIT = [0, 1, 3, 2];
export const tlRank = (c) => (rankOf(c) + 10) % 13;
export const tlPower = (c) => tlRank(c) * 4 + SUIT[suitOf(c)];
export const tlSort = (cards) => [...cards].sort((a, b) => tlPower(a) - tlPower(b));
const TWO = 12;
const NAMES = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'Át', '2'];

/** Nhận dạng bộ bài: { type, len, top, rank, label } hoặc null nếu không hợp lệ. */
export function combo(cards) {
  const list = tlSort(cards), n = list.length;
  if (!n || new Set(list).size !== n) return null;
  const ranks = list.map(tlRank), top = tlPower(list[n - 1]), rank = ranks[n - 1];
  const make = (type, len, label) => ({ type, len, top, rank, label });
  if (ranks.every((r) => r === ranks[0])) {
    return make(['single', 'pair', 'triple', 'quad'][n - 1], 1, `${['', 'đôi ', 'ba con ', 'tứ quý '][n - 1]}${NAMES[rank]}`);
  }
  if (rank === TWO) return null; // 2 không nằm trong sảnh hay đôi thông
  if (n >= 3 && ranks.every((r, i) => r === ranks[0] + i)) return make('run', n, `sảnh ${n} lá đến ${NAMES[rank]}`);
  if (n >= 6 && n % 2 === 0 && ranks.every((r, i) => r === ranks[0] + (i >> 1))) return make('pairs', n / 2, `${n / 2} đôi thông`);
  return null;
}

const isTwos = (c) => c.rank === TWO && (c.type === 'single' || c.type === 'pair');
const isBomb = (c) => c.type === 'quad' || c.type === 'pairs';

/** Bộ a có chặn được bộ b không. */
export function beats(a, b) {
  if (a.type === b.type && a.len === b.len) return a.top > b.top;
  const four = a.type === 'pairs' && a.len >= 4;
  if (isTwos(b)) return a.type === 'quad' || four || (b.type === 'single' && a.type === 'pairs');
  if (b.type === 'pairs' && b.len === 3) return a.type === 'quad' || four;
  return b.type === 'quad' && four;
}

/** Giá trị (số lần cược) khi bộ này bị chặt hoặc bị thối. */
const twosValue = (cards) => cards.filter((c) => tlRank(c) === TWO).reduce((s, c) => s + (suitOf(c) >= 2 ? 2 : 1), 0);
const comboValue = (c, cards) => (isTwos(c) ? twosValue(cards) : c.type === 'quad' ? 4 : c.len === 3 ? 3 : 5);

const groups = (cards) => {
  const g = Array.from({ length: 13 }, () => []);
  for (const c of tlSort(cards)) g[tlRank(c)].push(c);
  return g;
};
const longestPairs = (g) => {
  let best = 0, run = 0;
  for (let r = 0; r < TWO; r++) best = Math.max(best, run = g[r].length >= 2 ? run + 1 : 0);
  return best;
};
export function rotValue(cards) {
  const g = groups(cards), len = longestPairs(g);
  const quads = g.slice(0, TWO).filter((x) => x.length === 4).length * 4;
  return twosValue(cards) + Math.max(quads, len >= 4 ? 5 : len === 3 ? 3 : 0);
}

/** Tới trắng: tên bộ bài thắng ngay khi vừa chia, hoặc null. */
export function whiteWin(cards) {
  const g = groups(cards);
  if (g[TWO].length === 4) return 'Tứ quý 2';
  if (g.slice(0, TWO).every((x) => x.length)) return 'Sảnh rồng';
  if (longestPairs(g) >= 5) return '5 đôi thông';
  if (g.reduce((s, x) => s + (x.length >> 1), 0) >= 6) return '6 đôi';
  return null;
}

const choose = (list, k) => (k === 0 ? [[]] : list.flatMap((c, i) => choose(list.slice(i + 1), k - 1).map((rest) => [c, ...rest])));

/** Mọi nước đánh hợp lệ, yếu trước mạnh sau. `trick` là bộ đang nằm trên bàn, `must` là lá bắt buộc phải có. */
export function moves(cards, trick = null, must = null) {
  const g = groups(cards), out = [];
  g.forEach((x) => { for (let k = 1; k <= x.length; k++) out.push(...choose(x, k)); });
  for (let a = 0; a < TWO; a++) {
    // Các lá trong giữa lấy chất nhỏ nhất, chỉ lá lớn nhất mới quyết định thắng thua.
    for (let b = a; b < TWO && g[b].length; b++) {
      if (b - a >= 2) for (const top of g[b]) out.push([...g.slice(a, b).map((x) => x[0]), top]);
    }
    for (let b = a; b < TWO && g[b].length >= 2; b++) {
      if (b - a >= 2) for (const top of choose(g[b], 2)) out.push([...g.slice(a, b).flatMap((x) => x.slice(0, 2)), ...top]);
    }
  }
  const on = trick && combo(trick);
  return out.map((list) => ({ cards: list, c: combo(list) }))
    .filter((m) => (must == null || m.cards.includes(must)) && (!on || beats(m.c, on)))
    .sort((x, y) => isBomb(x.c) - isBomb(y.c) || x.c.top - y.c.top || x.cards.length - y.cards.length);
}

/** Số lá bị xé lẻ khỏi bộ lớn hơn khi đánh nước này. */
function torn(m, g) {
  const used = new Map();
  for (const c of m.cards) used.set(tlRank(c), (used.get(tlRank(c)) || 0) + 1);
  let cost = 0;
  for (const [r, n] of used) if (g[r].length > n) cost += g[r].length === 4 ? 6 : g[r].length - n;
  return cost;
}

/** Nước đánh cho máy và nút Gợi ý. Trả về các lá, hoặc null nếu nên bỏ lượt. `danger`: có người sắp hết bài. */
export function suggest(cards, trick = null, must = null, danger = false) {
  const all = moves(cards, trick, must);
  if (!all.length) return null;
  const whole = all.find((m) => m.cards.length === cards.length);
  if (whole) return whole.cards;
  const g = groups(cards);
  if (!trick) {
    const low = tlSort(cards)[0];
    const calm = all.filter((m) => !isBomb(m.c) && m.c.rank !== TWO);
    if (danger) { // đừng nhả lá lẻ nhỏ cho người sắp về
      const multi = calm.filter((m) => m.cards.length > 1).sort((a, b) => b.cards.length - a.cards.length)[0];
      if (multi) return multi.cards;
      if (must == null) return all.filter((m) => m.c.type === 'single').at(-1).cards;
    }
    const pick = calm.filter((m) => m.cards.includes(low)).sort((a, b) => (b.cards.length - torn(b, g) * 1.5) - (a.cards.length - torn(a, g) * 1.5))[0];
    return (pick || all[0]).cards;
  }
  const on = combo(trick);
  const price = (m) => m.c.top / 4 + torn(m, g) * 3 + (m.c.rank === TWO ? 9 : 0);
  const best = all.filter((m) => !isBomb(m.c) || isTwos(on) || isBomb(on)).sort((a, b) => price(a) - price(b))[0];
  if (!best) return danger ? all[0].cards : null;
  const cheap = danger || cards.length <= 6 || isBomb(best.c) || price(best) < 16;
  return cheap ? best.cards : null;
}

const PLACE = { 1: [0], 2: [1, -1], 3: [1, 0, -1], 4: [2, 1, -1, -2], 5: [2, 1, 0, -1, -2], 6: [3, 2, 1, -1, -2, -3] };
export const RANK_NAMES = ['Nhất', 'Nhì', 'Ba', 'Tư', 'Năm']; // người cuối luôn là Bét
/** Một bộ bài chia đều: 4 người trở xuống 13 lá, 5 người 10 lá, 6 người 8 lá. */
export const dealSize = (players) => Math.min(13, Math.floor(52 / players));
const FLAT = 3; // cóng và tới trắng: mỗi người trả nhất 3 lần cược

/** Một ván: chỉ giữ luật, không biết gì về mạng hay đồng hồ. */
export class TienLen {
  /** dealt: [[id, các lá], …] theo thứ tự ngồi; leader: người về nhất ván trước, nếu còn trong bàn. */
  constructor(dealt, leader = null) {
    this.order = dealt.map(([id]) => id);
    this.hands = new Map(dealt.map(([id, cards]) => [id, tlSort(cards)]));
    this.pays = new Map(this.order.map((id) => [id, 0]));
    this.notes = new Map(this.order.map((id) => [id, []]));
    this.moved = new Set();
    this.passed = new Set();
    this.ranks = [];   // về theo thứ tự
    this.frozen = [];  // cóng
    this.trick = null; // { cards, by, pot, debtor }
    this.over = false;
    this.white = null;
    this.must = null;
    if (this.hands.has(leader)) this.turn = leader;
    else {
      this.must = tlSort(dealt.flatMap(([, cards]) => cards))[0];
      this.turn = this.order.find((id) => this.hands.get(id).includes(this.must));
    }
    for (const id of this.after(this.turn, true)) {
      const name = whiteWin(this.hands.get(id));
      if (!name) continue;
      this.white = { id, name };
      this.ranks = [id];
      for (const q of this.order) if (q !== id) this.pay(q, id, FLAT);
      this.over = true;
      this.turn = null;
      break;
    }
  }

  /** Vòng quanh bàn bắt đầu sau id (hoặc từ id). */
  after(id, self = false) {
    const i = this.order.indexOf(id) + (self ? 0 : 1);
    return this.order.map((_, k) => this.order[(i + k) % this.order.length]).slice(0, self ? undefined : -1);
  }
  pay(from, to, times) {
    this.pays.set(from, this.pays.get(from) - times);
    this.pays.set(to, this.pays.get(to) + times);
  }
  alive(id) { return this.hands.get(id).length > 0 && !this.frozen.includes(id); }

  /** Trả về { error } hoặc { chop }: tên bộ vừa dùng để chặt, không chặt thì null. */
  play(id, cards) {
    if (this.over || id !== this.turn) return { error: 'Chưa đến lượt bạn' };
    const hand = this.hands.get(id);
    const c = Array.isArray(cards) && cards.every((x) => hand.includes(x)) && combo(cards);
    if (!c) return { error: 'Bộ bài này không đánh được' };
    if (this.must != null && !cards.includes(this.must)) return { error: 'Lượt đầu phải có lá nhỏ nhất' };
    const prev = this.trick, on = prev && combo(prev.cards);
    if (on && !beats(c, on)) return { error: 'Bài này không chặn được' };
    const chop = !!on && isBomb(c) && (isTwos(on) || isBomb(on));
    this.must = null;
    this.moved.add(id);
    this.hands.set(id, hand.filter((x) => !cards.includes(x)));
    // Chặt chồng: người bị chặt cuối cùng trả hết phần dồn lại.
    this.trick = { cards: tlSort(cards), by: id, label: c.label, pot: chop ? prev.pot + comboValue(on, prev.cards) : 0, debtor: chop ? prev.by : null };
    if (!this.hands.get(id).length) this.finished(id);
    if (!this.over) this.advance(id);
    return { chop: chop ? c.label : null };
  }

  pass(id) {
    if (this.over || id !== this.turn || !this.trick) return { error: 'Bạn đang được đánh trước' };
    this.passed.add(id);
    this.advance(id);
    return {};
  }

  advance(from) {
    const owner = this.trick.by;
    const next = this.after(from).find((id) => id !== owner && this.alive(id) && !this.passed.has(id));
    if (next) { this.turn = next; return; }
    this.closeTrick();
    this.turn = this.after(owner, true).find((id) => this.alive(id));
  }

  closeTrick() {
    const t = this.trick;
    if (t?.pot) {
      this.pay(t.debtor, t.by, t.pot);
      this.notes.get(t.by).push('chặt');
      this.notes.get(t.debtor).push('bị chặt');
    }
    this.trick = null;
    this.passed.clear();
  }

  finished(id) {
    this.ranks.push(id);
    if (this.ranks.length === 1) this.frozen = this.order.filter((q) => !this.moved.has(q));
    const rest = this.order.filter((q) => this.alive(q));
    if (rest.length > 1) return;
    const first = this.ranks[0];
    const last = this.trick;
    this.closeTrick();
    this.lastTrick = last;
    this.ranks.push(...rest);
    this.ranks.forEach((q, i) => this.pays.set(q, this.pays.get(q) + PLACE[this.ranks.length][i]));
    for (const q of this.frozen) this.pay(q, first, FLAT);
    for (const q of [...rest, ...this.frozen]) {
      const v = rotValue(this.hands.get(q));
      if (v) { this.pay(q, first, v); this.notes.get(q).push('thối'); }
    }
    this.over = true;
    this.turn = null;
  }

  /** Nhãn kết quả: "Nhất", "Bét, thối", "Cóng"… */
  label(id) {
    if (this.white) return this.white.id === id ? `Tới trắng: ${this.white.name}` : 'Thua trắng';
    const i = this.ranks.indexOf(id);
    const place = this.frozen.includes(id) ? 'Cóng' : i < 0 ? '' : i && i === this.ranks.length - 1 && this.over ? 'Bét' : RANK_NAMES[i];
    return [place, ...this.notes.get(id)].filter(Boolean).join(', ');
  }
}

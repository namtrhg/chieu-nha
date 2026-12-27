// Chọn tiếng cho từng tình huống trên bàn. Chỉ đọc trạng thái, không đụng gì tới DOM hay loa.
import { GAMES } from './rules.js';
import { combo, tlRank } from './tienlen.js';

const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

/** Câu nói nhanh; có `fx` thì cả bàn cùng nghe tiếng. */
export const QUICK = [
  { text: 'Há há há!', fx: 'laugh' }, { text: 'Bủm!', fx: 'fart' }, { text: 'Te tò te…', fx: 'trombone' }, { text: 'Ụt ịt!', fx: 'oink' },
  { text: 'Cốc đầu nè!', fx: 'bonk' }, { text: 'Ba đùm chát!', fx: 'rimshot' }, { text: 'Hay lắm!', fx: 'cheer' }, { text: 'Im re vậy?', fx: 'crickets' },
  { text: 'Nặn đi!' }, { text: 'Đen thôi, đỏ quên đi' }, { text: 'Nhanh lên nào' }, { text: 'Nhà cái run chưa?' },
];
export const chatSound = (text) => QUICK.find((q) => q.text === text)?.fx;

/** Vừa nặn xong một tay bài (3 cây, xì dách). */
export function handSound(game, cards) {
  const h = GAMES[game].evaluate(cards);
  if (h.bust) return 'fart';
  if (h.special || h.kind === 2) return 'cheer'; // sáp, 10 điểm, xì dách, xì bàng, ngũ linh
  if (game === 'bacay' && h.points === 1) return 'fart';
  return null;
}

/** Tiến lên: chuyện vừa xảy ra giữa hai trạng thái. Chặt heo thì máy chủ báo riêng. */
export function moveSounds(prev, s) {
  if (prev?.phase !== 'turn' || s.phase !== 'turn' || prev.round !== s.round) return [];
  const list = [], was = prev.tl.trick, now = s.tl.trick;
  if (now && String(now.cards) !== String(was?.cards)) {
    const c = combo(now.cards);
    if (tlRank(now.cards[0]) === 12 && c?.type !== 'quad') list.push('oink'); // ra heo
  }
  if (s.tl.passed.length > prev.tl.passed.length) list.push('squeak');
  const count = (state, id) => state.players.find((p) => p.id === id)?.hands[0]?.count;
  for (const p of s.players) {
    const n = p.hands[0]?.count, before = count(prev, p.id);
    if (n === 1 && before > 1) list.push('whistle');
    if (n === 0 && before > 0) list.push(p.id === s.me ? 'cheer' : 'boing');
  }
  return list;
}

/** Tiếng khi hiện kết quả ván, theo ăn thua của chính mình. */
export function resultSound(s, rnd = Math.random) {
  const m = s.players.find((p) => p.id === s.me);
  if (!m?.inRound) return null;
  if (!m.delta) return 'crickets';
  const bets = s.players.filter((p) => p.inRound && p.bet).map((p) => p.bet);
  const big = Math.abs(m.delta) >= 3 * (m.bet || Math.min(...bets));
  if (m.delta > 0) return big ? 'cheer' : pick(['win', 'win', 'rimshot'], rnd);
  if (/thối/.test(m.hands[0].label)) return 'oink';
  return big ? 'laugh' : pick(['trombone', 'trombone', 'fall', 'boing'], rnd);
}

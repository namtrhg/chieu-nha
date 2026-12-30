// Luật chơi — dùng chung cho server và trình duyệt.
// Lá bài là số nguyên 0..51: hạng = c % 13 + 1 (1 = Át, 11 J, 12 Q, 13 K), chất = floor(c / 13).
// Chất tăng dần: bích < tép < cơ < rô.
export const rankOf = (c) => (c % 13) + 1;
export const suitOf = (c) => Math.floor(c / 13);
export const MAX_PLAYERS = 12; // bộ 36 lá của 3 cây chia vừa đủ 12 người
const ALL = Array.from({ length: 52 }, (_, i) => i);

// ---------- 3 cây ----------
const cardPower = (c) => suitOf(c) * 10 + (rankOf(c) === 1 ? 10 : rankOf(c));
function evalBaCay(cards) {
  const ranks = cards.map(rankOf);
  const points = ranks.reduce((a, b) => a + b, 0) % 10 || 10;
  const sap = ranks.every((r) => r === ranks[0]);
  return {
    points, sap,
    score: sap ? 100000 + (ranks[0] === 1 ? 10 : ranks[0]) : points * 100 + Math.max(...cards.map(cardPower)),
    mult: sap ? 3 : points === 10 ? 2 : 1,
    special: sap || points === 10,
    label: sap ? `Sáp ${ranks[0] === 1 ? 'Át' : ranks[0]}` : `${points} điểm`,
  };
}

// ---------- xì dách ----------
export const PLAYER_MIN = 16; // con phải đủ 16 mới được dằn
export const DEALER_MIN = 15; // cái phải đủ 15 mới được xét bài
export const MAX_CARDS = 5;
export const MAX_DOORS = 3;   // số cửa tối đa một người được đặt

function evalXiDach(cards) {
  const ranks = cards.map(rankOf);
  const aces = ranks.filter((r) => r === 1).length;
  if (cards.length === 2) {
    if (aces === 2) return { points: 21, kind: 4, mult: 3, special: true, bust: false, label: 'Xì bàng' };
    if (aces === 1 && ranks.some((r) => r >= 10)) return { points: 21, kind: 3, mult: 2, special: true, bust: false, label: 'Xì dách' };
  }
  let sums = [ranks.filter((r) => r !== 1).reduce((a, r) => a + Math.min(r, 10), 0)];
  // Át tính 1, 10 hoặc 11 khi có tối đa 3 lá; từ 4 lá trở lên chỉ tính 1
  const aceValues = cards.length <= 3 ? [1, 10, 11] : [1];
  for (let i = 0; i < aces; i++) sums = sums.flatMap((s) => aceValues.map((v) => s + v));
  const ok = sums.filter((s) => s <= 21);
  const points = ok.length ? Math.max(...ok) : Math.min(...sums);
  if (points > 21) return { points, kind: 0, mult: 1, special: false, bust: true, label: `Quắc ${points}` };
  if (cards.length === MAX_CARDS) return { points, kind: 2, mult: 2, special: false, bust: false, label: `Ngũ linh ${points}` };
  return { points, kind: 1, mult: 1, special: false, bust: false, label: `${points} điểm` };
}

function duelXiDach(player, banker) {
  const p = evalXiDach(player), b = evalXiDach(banker);
  let diff = p.kind - b.kind;
  if (!diff && p.kind === 1) diff = p.points - b.points;
  if (!diff && p.kind === 2) diff = b.points - p.points; // cùng ngũ linh: ít điểm hơn thắng
  return diff > 0 ? p.mult : diff < 0 ? -b.mult : 0;
}

/** duel(con, cái): số lần tiền cược con được (+) hoặc mất (−). */
export const GAMES = {
  bacay: {
    name: '3 cây', role: 'Chương', deck: ALL.filter((c) => rankOf(c) <= 9), deal: 3,
    evaluate: evalBaCay,
    duel(player, banker) {
      const p = evalBaCay(player), b = evalBaCay(banker);
      return p.score > b.score ? p.mult : -b.mult;
    },
    rank: (h) => h.score,
  },
  xidach: {
    name: 'Xì dách', role: 'Cái', deck: ALL, deal: 2,
    evaluate: evalXiDach, duel: duelXiDach,
    rank: (h) => h.kind,
  },
  // Luật chi tiết nằm ở tienlen.js
  tienlen: { name: 'Tiến lên', role: '', deck: ALL, deal: 13, seats: 6 },
  // Trò không dùng bài: dice là lắc xúc xắc đặt cửa (baucua.js), board là đi quân trên bàn cờ (typhu.js)
  baucua: { name: 'Bầu cua', role: 'Cái', dice: true },
  chaos: { name: 'Chaos Race', role: '', race: true },
  congthuc: { name: 'Đua Công Thức', role: '', race: true },
  typhu: { name: 'Cờ tỉ phú', role: '', board: true, seats: 6 },
};

/** Bài đặc biệt lớn nhất bàn (3 cây: 10 điểm/sáp; xì dách: xì dách/xì bàng) được làm cái ván sau. */
export function nextBanker(game, bankerId, hands) {
  const { evaluate, rank } = GAMES[game];
  let best = null;
  for (const { id, cards } of hands) {
    const h = evaluate(cards.slice(0, GAMES[game].deal));
    if (!h.special || (game === 'xidach' && cards.length > 2)) continue;
    // bằng nhau thì cái đang cầm được giữ
    if (!best || rank(h) > best.r || (rank(h) === best.r && id === bankerId)) best = { id, r: rank(h) };
  }
  return best ? best.id : bankerId;
}

// ---------- tiền ----------
export const NOTES = [10000, 20000, 50000, 100000, 200000, 500000];
export const STAKES = NOTES;           // mức cược chung của bàn không có cái
export const MAX_BET = 5000000;
export const validBet = (n) => Number.isInteger(n) && n >= NOTES[0] && n <= MAX_BET && n % NOTES[0] === 0;

/** Cái được mở bài nhà con khi đủ 15, hoặc đã cầm 5 lá không rút được nữa. */
export const canCheck = (cards) => cards.length >= MAX_CARDS || GAMES.xidach.evaluate(cards).points >= DEALER_MIN;

/** Quắc hoặc đã cầm 5 lá: hết được rút. */
export const isFull = (cards) => cards.length >= MAX_CARDS || GAMES.xidach.evaluate(cards).bust;

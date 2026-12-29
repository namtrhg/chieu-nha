// Luật bầu cua: đặt tiền lên sáu cửa, lắc ba xúc xắc. Trúng mấy mặt ăn bấy nhiêu lần tiền cửa đó, trật thì mất tiền cửa đó.
import { NOTES, validBet } from './rules.js';

export const FACES = ['Nai', 'Bầu', 'Gà', 'Cá', 'Cua', 'Tôm']; // thứ tự ô trên bàn: hàng trên rồi hàng dưới

export const total = (bets) => bets.reduce((a, b) => a + b, 0);
/** Tiền từng cửa: đủ sáu số, cửa nào cũng tròn 10k, tổng không quá mức một ván. */
export const validBets = (bets) => Array.isArray(bets) && bets.length === FACES.length
  && bets.every((n) => Number.isInteger(n) && n >= 0 && n % NOTES[0] === 0) && validBet(total(bets));

const count = (dice, face) => dice.filter((d) => d === face).length;
/** Lời lỗ của một người đặt sau khi mở bát. */
export const payout = (bets, dice) => bets.reduce((sum, bet, face) => sum + bet * (count(dice, face) || -1), 0);

/** Câu gọn để dán dưới tên: trúng cửa nào. */
export function outcome(bets, dice) {
  const hit = FACES.flatMap((name, face) => (bets[face] && count(dice, face) ? [`${count(dice, face)} ${name}`] : []));
  return hit.length ? `Trúng ${hit.join(', ')}` : 'Trật lất';
}
/** Ba mặt vừa ra, đọc gọn: "2 Cua, 1 Bầu", "Bão Cua". */
export function readDice(dice) {
  const all = FACES.flatMap((name, face) => (count(dice, face) ? [[count(dice, face), name]] : [])).sort((a, b) => b[0] - a[0]);
  return all.length === 1 ? `Bão ${all[0][1]}` : all.map(([n, name]) => `${n} ${name}`).join(', ');
}

/** Máy đặt bừa một tới ba cửa. rnd(n): số nguyên 0..n−1. */
export function botBets(rnd) {
  const bets = Array(FACES.length).fill(0);
  for (let i = 1 + rnd(3); i > 0; i--) bets[rnd(FACES.length)] = NOTES[rnd(3)];
  return bets;
}

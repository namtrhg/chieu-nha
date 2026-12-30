// Đồ nhặt trong hộp quà. Ai đang tụt lại thì dễ ra đồ mạnh, ai đang dẫn thì chủ yếu ra đồ thủ.

export const ITEMS = {
  ot: { name: 'Ớt hiểm', icon: '🌶️', hint: 'bứt tốc' },
  dep: { name: 'Dép bay', icon: '🩴', hint: 'ném xe phía trước' },
  dua: { name: 'Vỏ dưa', icon: '🍉', hint: 'thả lại phía sau' },
  non: { name: 'Nón bảo hiểm', icon: '⛑️', hint: 'đỡ một đòn' },
  loa: { name: 'Loa phường', icon: '📢', hint: 'mọi xe phía trước chậm lại' },
};

const ODDS = {
  lead: { dua: .45, non: .3, ot: .2, dep: .05 },
  mid: { ot: .3, dep: .35, dua: .15, non: .15, loa: .05 },
  back: { ot: .4, dep: .3, loa: .2, non: .1 },
};

/** share: 0 đang dẫn, 1 đang bét. r: số ngẫu nhiên 0..1. */
export function rollItem(share, r) {
  const odds = share < .34 ? ODDS.lead : share > .66 ? ODDS.back : ODDS.mid;
  for (const [item, chance] of Object.entries(odds)) if ((r -= chance) < 0) return item;
  return 'ot';
}

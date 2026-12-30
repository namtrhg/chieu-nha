// Đồ nhặt trong hộp quà. Ai đang tụt lại thì dễ ra đồ mạnh, ai đang dẫn thì chủ yếu ra đồ thủ.

export const ITEMS = {
  ot: { name: 'Ớt hiểm', icon: '🌶️', hint: 'bứt tốc' },
  ot3: { name: 'Chùm ớt', icon: '🌶️', hint: 'bứt tốc ba lần', uses: 3 },
  dep: { name: 'Dép bay', icon: '🩴', hint: 'ném xe phía trước' },
  dua: { name: 'Vỏ dưa', icon: '🍉', hint: 'thả lại phía sau' },
  non: { name: 'Nón bảo hiểm', icon: '⛑️', hint: 'đỡ một đòn' },
  cf: { name: 'Cà phê đậm', icon: '☕', hint: 'bất tử, chạy nhanh, tông ai người đó văng' },
  loa: { name: 'Loa phường', icon: '📢', hint: 'mọi xe phía trước chậm lại' },
  xu: { name: 'Túi xu', icon: '💰', hint: 'thêm 3 xu' },
};

const ODDS = {
  lead: { dua: .4, xu: .25, non: .2, ot: .1, dep: .05 },
  mid: { ot: .25, dep: .3, dua: .15, non: .1, ot3: .15, loa: .05 },
  back: { ot3: .35, cf: .2, dep: .2, loa: .15, ot: .1 },
};

/** share: 0 đang dẫn, 1 đang bét. r: số ngẫu nhiên 0..1. */
export function rollItem(share, r) {
  const odds = share < .34 ? ODDS.lead : share > .66 ? ODDS.back : ODDS.mid;
  for (const [item, chance] of Object.entries(odds)) if ((r -= chance) < 0) return item;
  return 'ot';
}

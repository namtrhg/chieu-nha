// Chọn tiếng cho từng tình huống trên bàn. Chỉ đọc trạng thái, không đụng gì tới DOM hay loa.
import { GAMES } from './rules.js';
import { combo, tlRank } from './tienlen.js';

const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

/** Câu nói nhanh; có `fx` thì cả bàn cùng nghe tiếng. */
export const QUICK = [
  { text: 'Há há há!', fx: 'laugh' }, { text: 'Bủm!', fx: 'fart' }, { text: 'Te tò te…', fx: 'trombone' }, { text: 'Ụt ịt!', fx: 'oink' },
  { text: 'Cốc đầu nè!', fx: 'bonk' }, { text: 'Ba đùm chát!', fx: 'rimshot' }, { text: 'Hay lắm!', fx: 'cheer' }, { text: 'Im re vậy?', fx: 'crickets' },
  { text: 'Get out!', fx: 'getout' }, { text: 'Phaaaa!', fx: 'fahh' }, { text: 'Gay!', fx: 'gay' },
  { text: 'Đập bàn!', fx: 'slam' }, { text: 'Dzô dzô!', fx: 'clink' },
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
  return big ? 'laugh' : pick(['trombone', 'fahh', 'fall', 'boing'], rnd);
}

// ---------- ném đồ, máy chọc ghẹo, MC ----------
/** Đồ ném được; hình và tiếng nằm ở public/props.js. */
export const THROWS = {
  dep: 'Dép', cachua: 'Cà chua', trung: 'Trứng', hoa: 'Hoa', bia: 'Bia', cut: 'Cứt',
  duahau: 'Dưa hấu', banhkem: 'Bánh kem', saurieng: 'Sầu riêng', mamtom: 'Mắm tôm', ca: 'Cá', ga: 'Gà',
  chao: 'Chảo', gach: 'Gạch', bongnuoc: 'Bóng nước', giay: 'Giấy', tim: 'Tim', tien: 'Tiền',
};
/** Món máy ném khi trả đũa. */
export const REVENGE = ['dep', 'cachua', 'trung', 'cut', 'duahau', 'banhkem', 'saurieng', 'mamtom', 'ca', 'ga', 'chao', 'gach', 'bongnuoc', 'giay'];

const BOT_LINES = {
  win: ['Ăn rồi, tối nay có phở!', 'Hay không bằng hên', 'Cho xin ít lộc nha', 'Dễ như ăn kẹo', 'Há há há!', 'Tiền về, tiền về!'],
  lose: ['Ơ kìa…', 'Bài gì kỳ vậy trời', 'Thôi, mai ăn mì gói', 'Ván này nháp thôi', 'Ai mượn chia bài vậy?', 'Te tò te…', 'Đen như mực luôn'],
  hit: ['Á đau!', 'Ai ném đó?', 'Mới gội đầu mà!', 'Chờ đó nha!', 'Trúng mắt tui rồi', 'Áo này mới mua đó!'],
  stink: ['Thúi quá trời!', 'Ẹ, ai chơi dơ vậy?', 'Trời ơi, mới tắm xong!', 'Bịt mũi lại bà con ơi!'],
  love: ['Trời ơi, ngại quá', 'Cảm ơn nha!', 'Dzô dzô!', 'Thương quá đi'],
  chopped: ['Heo của tui!', 'Trời ơi con heo!', 'Nuôi heo cả ván đó…', 'Ác quá vậy!'],
};
export const botLine = (mood, rnd = Math.random) => pick(BOT_LINES[mood], rnd);
/** Hình phạt cho người thua đậm nhất ván, mang tới hết ván sau; không đụng tới tiền. */
export const PUNISH = { lonoi: 'Lọ nồi', nonrach: 'Nón rách', muiheo: 'Mũi heo' };
/** Ai bị phạt: thua nhiều tiền nhất; bằng nhau thì bốc thăm. Không lặp lại kiểu vừa mang. */
export function punished(players, rnd = Math.random) {
  const low = Math.min(0, ...players.map((p) => p.delta));
  if (!low) return null;
  const p = pick(players.filter((q) => q.delta === low), rnd);
  return { id: p.id, kind: pick(Object.keys(PUNISH).filter((k) => k !== p.punish), rnd) };
}

/** Động tác của nhân vật: tên nút, câu trong bong bóng, tiếng kèm theo. */
export const EMOTES = {
  mua: { name: 'Nhảy múa', text: 'Lắc lư nè!', fx: 'dance' },
  khoc: { name: 'Khóc lóc', text: 'Hu hu hu…', fx: 'cry' },
  lay: { name: 'Lạy', text: 'Con lạy cả bàn!', fx: 'bow' },
  vo: { name: 'Vỗ bàn', text: 'Rầm rầm rầm!', fx: 'slam' },
  leu: { name: 'Lêu lêu', text: 'Lêu lêu!', fx: 'tease' },
};
export const GANG = 3; // từng này người cùng ném một người thì đồ khổng lồ rơi xuống

export const kindly = (item) => ['hoa', 'bia', 'tim', 'tien'].includes(item);
/** Món nặng mùi: máy kêu thối. */
export const smelly = (item) => ['cut', 'mamtom', 'saurieng'].includes(item);

/** Câu MC đọc sau ván: chỉ khi có chuyện đáng nói. list: [{ name, delta, bet, streak, label }] */
export function mcLine(list, rnd = Math.random) {
  const by = (fn) => list.filter(fn).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
  let p;
  if ((p = by((q) => /thối/.test(q.label)))) return `${p.name} ${pick(['thối bài, cả bàn bịt mũi!', 'ôm hàng tới cuối, thối quá trời!'], rnd)}`;
  if ((p = by((q) => /cóng/i.test(q.label)))) return `${p.name} cóng rồi, ai cho mượn cái mền!`;
  if ((p = by((q) => q.streak >= 3))) return `${p.name} thắng ${p.streak} ván liền, ${pick(['ai cản nổi?', 'đỏ như son!', 'xin vía với!'], rnd)}`;
  if ((p = by((q) => q.streak <= -3))) return `${p.name} thua ${-p.streak} ván liền, ${pick(['đen như mực!', 'coi chừng cháy túi!', 'mai ăn mì gói nha!'], rnd)}`;
  if ((p = by((q) => q.delta > 0 && q.bet && q.delta >= 3 * q.bet))) return `${p.name} ${pick(['húp trọn ổ!', 'ăn đậm, khao cả bàn đi!'], rnd)}`;
  return null;
}

/** Ai lời nhất, ai lỗ nhất theo sổ; bằng nhau thì chưa phong cho ai. */
export function titles(players) {
  const top = (dir) => {
    const [a, b] = [...players].sort((x, y) => dir * (y.net - x.net));
    return a && dir * a.net > 0 && a.net !== b?.net ? a.id : null;
  };
  return { rich: top(1), broke: top(-1) };
}

/** Câu cảm thán dưới số tiền ăn thua của mình. */
export function quip(delta, bet, rnd = Math.random) {
  if (!delta) return pick(['Huề cả làng', 'Phí công nặn'], rnd);
  const big = bet && Math.abs(delta) >= 3 * bet;
  if (delta > 0) return pick(big ? ['Húp trọn ổ!', 'Trúng mánh rồi!'] : ['Ngon ơ!', 'Có tiền ăn sáng', 'Lộc lá!'], rnd);
  return pick(big ? ['Cháy túi!', 'Bay cái xe rồi!'] : ['Xui thôi, làm lại', 'Mất tô phở', 'Của đi thay người'], rnd);
}

/** Người đi dạo đứng cách tâm bàn trong khoảng này: ngoài lưng người ngồi, trong tường phòng. */
export const WALK_NEAR = 5.5, WALK_FAR = 13;

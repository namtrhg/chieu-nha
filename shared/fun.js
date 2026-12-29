// Chọn tiếng cho từng tình huống trên bàn. Chỉ đọc trạng thái, không đụng gì tới DOM hay loa.
import { GAMES } from './rules.js';
import { combo, tlRank } from './tienlen.js';

const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

/** Mức đùa của cả bàn, chủ bàn chọn trong Menu. Món, câu hay mặt nào không ghi mức thì mức nào cũng có. */
export const SPICE = [
  { name: 'Hiền', note: 'Không món nặng mùi, hợp chơi với cả nhà.' },
  { name: 'Vừa', note: 'Có sầu riêng, mắm tôm và mấy câu cà khịa.' },
  { name: 'Mặn', note: 'Thêm món bậy và câu tục. Cả bàn chịu chơi thì hẵng bật.' },
];
export const SPICE_START = 1;

/** Câu nói nhanh; có `fx` thì cả bàn cùng nghe tiếng. */
export const QUICK = [
  { text: 'Há há há!', fx: 'laugh' }, { text: 'Bủm!', fx: 'fart' }, { text: 'Te tò te…', fx: 'trombone' }, { text: 'Ụt ịt!', fx: 'oink' },
  { text: 'Cốc đầu nè!', fx: 'bonk' }, { text: 'Ba đùm chát!', fx: 'rimshot' }, { text: 'Hay lắm!', fx: 'cheer' }, { text: 'Im re vậy?', fx: 'crickets' },
  { text: 'Get out!', fx: 'getout' }, { text: 'Phaaaa!', fx: 'fahh' }, { text: 'Gay!', fx: 'gay', spice: 2 }, { text: 'OMG wow!', fx: 'omg' },
  { text: 'Đập bàn!', fx: 'slam' }, { text: 'Dzô dzô!', fx: 'clink' },
  { text: 'Nặn đi!' }, { text: 'Đen thôi, đỏ quên đi' }, { text: 'Nhanh lên nào' }, { text: 'Nhà cái run chưa?' },
];
export const quickAt = (spice) => QUICK.filter((q) => (q.spice ?? 0) <= spice);
/** Tiếng kèm một câu. Gõ tay câu ngoài mức đùa của bàn thì chỉ là chữ, không kêu. */
export const chatSound = (text, spice = SPICE_START) => quickAt(spice).find((q) => q.text === text)?.fx;

/** Tay bài đủ đẹp để "thần bài" nở mày: 3 cây từ 8 điểm hoặc sáp; xì dách từ 19 điểm, ngũ linh, xì dách, xì bàng. */
export function grandHand(game, cards) {
  const h = GAMES[game].evaluate(cards);
  if (game === 'bacay') return h.sap || h.points >= 8;
  return !h.bust && (h.special || h.kind === 2 || h.points >= 19);
}

/** Vừa nặn xong một tay bài (3 cây, xì dách). */
export function handSound(game, cards) {
  const h = GAMES[game].evaluate(cards);
  if (h.bust) return 'fart';
  if (h.special || h.kind === 2) return 'omg'; // sáp, 10 điểm, xì dách, xì bàng, ngũ linh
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
  if (/trắng/.test(m.hands[0].label)) return 'omg'; // có người tới trắng: thắng thua gì cũng há hốc
  if (!m.delta) return 'crickets';
  const bets = s.players.filter((p) => p.inRound && p.bet).map((p) => p.bet);
  const big = Math.abs(m.delta) >= 3 * (m.bet || Math.min(...bets));
  if (m.delta > 0) return big ? 'cheer' : pick(['win', 'win', 'rimshot'], rnd);
  if (/thối/.test(m.hands[0].label)) return 'oink';
  return big ? 'laugh' : pick(['trombone', 'fahh', 'fall', 'boing'], rnd);
}

// ---------- ném đồ, máy chọc ghẹo, MC ----------
/** Đồ ném được; hình và tiếng nằm ở public/props.js. Món có ghi mức nằm cuối để phím 1 tới 9 không đổi theo mức đùa. */
export const THROWS = {
  dep: 'Dép', cachua: 'Cà chua', trung: 'Trứng', hoa: 'Hoa', bia: 'Bia', duahau: 'Dưa hấu',
  banhkem: 'Bánh kem', ca: 'Cá', ga: 'Gà', chao: 'Chảo', gach: 'Gạch', bongnuoc: 'Bóng nước',
  giay: 'Giấy', tim: 'Tim', tien: 'Tiền', caulong: 'Cầu lông', bocung: 'Bò cụng',
  saurieng: 'Sầu riêng', mamtom: 'Mắm tôm', cut: 'Cứt',
};
const THROW_SPICE = { saurieng: 1, mamtom: 1, cut: 2 };
export const throwsAt = (spice) => Object.keys(THROWS).filter((k) => (THROW_SPICE[k] ?? 0) <= spice);

const BOT_LINES = {
  win: ['Ăn rồi, tối nay có phở!', 'Hay không bằng hên', 'Cho xin ít lộc nha', 'Dễ như ăn kẹo', 'Há há há!', 'Tiền về, tiền về!'],
  lose: ['Ơ kìa…', 'Bài gì kỳ vậy trời', 'Thôi, mai ăn mì gói', 'Ván này nháp thôi', 'Ai mượn chia bài vậy?', 'Te tò te…', 'Đen như mực luôn'],
  hit: ['Á đau!', 'Ai ném đó?', 'Mới gội đầu mà!', 'Chờ đó nha!', 'Trúng mắt tui rồi', 'Áo này mới mua đó!'],
  stink: ['Thúi quá trời!', 'Ẹ, ai chơi dơ vậy?', 'Trời ơi, mới tắm xong!', 'Bịt mũi lại bà con ơi!'],
  kick: ['Ui da, cái mông!', 'Ai đá tui đó?', 'Bay luôn hàm răng!', 'Trọng tài đâu, thẻ đỏ!', 'Đá nhẹ thôi trời!'],
  zap: ['Rẹt rẹt rẹt…', 'Tê hết cả người!', 'Tóc tui dựng đứng rồi!', 'Thấy ông bà luôn rồi!', 'Ai trả tiền điện đây?'],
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
/** Mặt emoji thay cho mặt nhân vật: tên file trong public/masks (không đuôi) -> tên nút, xếp theo thứ tự trên thanh chọn. */
export const MASKS = {
  kinh: 'Đeo kính', dien: 'Điệu', buon: 'Buồn', gian: 'Giận', yeu: 'Yêu đời', moi: 'Môi tều', cuoi: 'Cười', lanh: 'Tỉnh bơ',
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

// ---------- mặt gấu trúc ----------
/** Tâm trạng -> các mặt [ảnh trong public/panda, câu, mức đùa nếu có]. Máy chủ chọn rồi gửi cho cả bàn, để ai cũng thấy cùng một mặt. */
export const PANDA = {
  vao: [['hai', 'Hai ~']],
  thang: [['oke', 'Ô kê la'], ['deu', 'Dễ như ăn kẹo'], ['hai', 'Ngại quá, lại ăn']],
  dam: [['deu', 'Đại gia đây'], ['oke', 'Tiền nhiều để làm gì'], ['deu', 'Đẳng cấp nó khác']],
  thua: [['hettien', 'Tôi không có tiền'], ['khoc', 'Tiền chợ của tui'], ['chui', 'Cười cái gì mà cười'], ['khoc', 'Vợ biết là chết', 1], ['chui', 'Thôi im cmn đi, đồ nhiều tiền', 2]],
  chay: [['phuba', 'Phú bà, xin hãy bao nuôi tôi', 1], ['khoc', 'Bán xe đi bộ'], ['hettien', 'Tôi không có tiền'], ['lay', 'Cho xin lại tiền xe']],
  dau: [['chui', 'Đứa nào ném?'], ['khoc', 'Đau nha'], ['hettien', 'U đầu rồi']],
  thoi: [['khoc', 'Cay mắt quá'], ['chui', 'Mùi gì vậy trời'], ['lay', 'Tha cho tui, thối quá']],
  yeu: [['hai', 'Ngại quá à'], ['lay', 'Đội ơn nha'], ['phuba', 'Nữa đi, đừng ngại', 1]],
  vang: [['chui', 'Ai đá tui?'], ['khoc', 'Gãy lưng rồi'], ['lay', 'Tha cho tui']],
  hut: [['lay', 'Xin lỗi, đá hụt'], ['deu', 'Hù thôi mà']],
  giat: [['khoc', 'Tê hết người rồi'], ['chui', 'Ai chích tui?'], ['lay', 'Rút điện ra giùm']],
  hetpin: [['lay', 'Xin lỗi, chích hụt'], ['deu', 'Hết pin thôi mà']],
  chat: [['deu', 'Chặt nè con'], ['oke', 'Cho xin con heo']],
  gianh: [['deu', 'Còn đúng 1 lá'], ['oke', 'Sắp về rồi nha']],
  ngu: [['lay', 'Cho xin thêm giờ'], ['hettien', 'Đang tính, đừng hối'], ['chui', 'Im để tui tính']],
  lag: [['khoc', 'Mạng cùi bắp'], ['hettien', 'Tôi không có mạng']],
  ve: [['hai', 'Tui về rồi nè'], ['oke', 'Nhớ tui không?']],
};
export const facesAt = (mood, spice) => PANDA[mood].filter(([, , level = 0]) => level <= spice);

/** Trúng món gì thì tâm trạng đó. */
export const pandaHit = (item) => (kindly(item) ? 'yeu' : smelly(item) ? 'thoi' : 'dau');

/** Hết ván, ai ăn ai thua đều có mặt: [[id, tâm trạng]]. */
export function pandaResult(players) {
  const stake = Math.min(...players.filter((p) => p.bet).map((p) => p.bet)); // cái không đặt cược: so với mức nhỏ nhất
  return players.filter((p) => p.delta).map((p) => {
    const big = Math.abs(p.delta) >= 3 * (p.bet || stake);
    return [p.id, p.delta > 0 ? (big ? 'dam' : 'thang') : big ? 'chay' : 'thua'];
  });
}

/** Người đi dạo đứng cách tâm bàn trong khoảng này: ngoài lưng người ngồi, trong tường phòng. */
export const WALK_NEAR = 5.5, WALK_FAR = 13;
/** Nhảy lên bàn thì đi trong vòng này. Khoảng cách tới tâm bàn không quá mức này nghĩa là đang đứng trên bàn. */
export const TABLE_FAR = 2.6;

/** Góc của ghế thứ k tính từ ghế của người đang nhìn (góc 0), bàn n người. */
export function seatAngle(k, n) {
  if (k <= 0) return 0;
  if (k >= n) return Math.PI * 2;
  if (n < 3) return Math.PI;
  const start = Math.max((52 * Math.PI) / 180, (Math.PI * 2) / n);
  return start + ((Math.PI * 2 - 2 * start) * (k - 1)) / (n - 2);
}
/** Góc của người đi dạo: đã đi được `at` phần vòng bàn kể từ ghế thứ i. */
export function walkAngle(i, at, n) {
  const u = (i + at * n) % n, k = Math.floor(u);
  return seatAngle(k, n) + (seatAngle(k + 1, n) - seatAngle(k, n)) * (u - k);
}
/** Ghế ngồi cách tâm bàn bao xa; chân đá và súng điện với tới bao xa. */
export const SEAT_R = 4.35, KICK_REACH = 2.3, ZAP_REACH = 3.4;

/** Hai góc phòng, đặt cố định trên mọi máy: tâm [x, z], tâm bàn là gốc, ghế mình ở phía z dương. */
export const CELL = [-3.4, -10.2], SMOKE = [4.3, -8.8];
/** Đứng trong vòng này quanh góc hút thuốc là châm một điếu. */
export const SMOKE_R = 2;

// Người bị nhốt đi lại tự do trong chuồng. Chỗ đứng tính theo chuồng (x ngang, z ra xa bàn) nên máy nào cũng như nhau.
const PEN_ROOM = { x: 1.75, back: .95, front: -1.3 }; // chừa song sắt và cái ghế phía sau
const PEN_A = Math.atan2(...CELL), PEN_R = Math.hypot(...CELL);
export const penClamp = (x, z) => [Math.max(-PEN_ROOM.x, Math.min(PEN_ROOM.x, x)), Math.max(PEN_ROOM.front, Math.min(PEN_ROOM.back, z))];
/** Chỗ trong chuồng sang toạ độ phòng [x, z]. */
export const penPoint = (x, z) => [Math.sin(PEN_A) * (PEN_R + z) + Math.cos(PEN_A) * x, Math.cos(PEN_A) * (PEN_R + z) - Math.sin(PEN_A) * x];
/** Ngược lại: toạ độ phòng sang chỗ trong chuồng [x, z]. */
export function toPen(x, z) {
  const dx = x - CELL[0], dz = z - CELL[1];
  return [Math.cos(PEN_A) * dx - Math.sin(PEN_A) * dz, Math.sin(PEN_A) * dx + Math.cos(PEN_A) * dz];
}
/** Ném dồn dập trong khoảng times.heat: tới warn món thì du côn nhắc, tới max món thì bị tóm. */
export const HEAT = { warn: 4, max: 6 };
/** Nộp tiền chuộc thân cho du côn: chỉ ai đang lời từ chừng này trong sổ mới đủ tiền. Tiền sang dòng "Du côn" (id THUG) nên sổ vẫn cân. */
export const BRIBE = 500_000, THUG = 'ducon';

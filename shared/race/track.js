// Khung chung của mọi đường đua: x là hướng tiến, y đi xuống dưới màn hình, z là độ cao.
// Chướng ngại là hàm thuần của số tick, nên máy chủ và máy khách tính ra y hệt nhau, khỏi phải gửi qua mạng.
// Hình từng đường nằm ở maps.js; đường nào cũng có cùng vạch xuất phát, bốn cổng và đích.

/** @typedef {[number, number, number, number]} Rect x0, y0, x1, y1 */
/** @typedef {[number, number, number, number, string]} Floor sàn đứng yên kèm màu */
/** @typedef {{ x: number, y: number, len: number, w: number, phase: number, head: number, low: boolean }} Bar thanh quay quanh trụ, w là radian mỗi giây */
/** @typedef {{ x: number, w: number, top: number, bottom: number, h: number, period: number, phase: number }} Slider tường trượt lên xuống */
/** @typedef {{ x: number, amp: number, y0: number, y1: number, w: number, period: number, phase: number }} Mover sàn di động */
/** @typedef {{ x: number, y: number, r: number, period: number, phase: number }} Brick đồ rơi theo nhịp */
/** @typedef {{ x: number, from: number, to: number, r: number, period: number, phase: number }} Roller thứ lăn hay chạy ngang đường, từ y=from tới y=to */
/** @typedef {{ x: number, y: number, r: number }} Disc nấm nảy hoặc lò xo */
/** @typedef {{ rect: Rect, vx: number, vy: number, kind: 'belt' | 'current' | 'wind' }} Belt chỗ đứng vào là bị đẩy đi */
/** @typedef {{ x: number, y: number }} Point */
/**
 * @typedef {{
 *   id: string, name: string, blurb: string, floors: Floor[], tiles: Rect[], walls: Rect[],
 *   bars: Bar[], sliders: Slider[], movers: Mover[], bricks: Brick[], rollers: Roller[], bumpers: Disc[], springs: Disc[],
 *   belts: Belt[], pads: Rect[], ice: Rect[], boxes: Point[],
 *   shortcuts: Rect[], signs: [number, number, string][],
 *   routes: { to: number, main: [number, number][], cut?: [number, number][] }[]
 * }} Track
 */

export const TICK = 1 / 20;
export const FINISH_X = 198;
export const TILE_DELAY = 20; // dẫm lên rồi chừng này tick thì sàn sập
export const TILE_GONE = 36; // sập chừng này tick thì mọc lại

/** Cổng kiểm tra, phải qua lần lượt. spawn là chỗ sống lại. */
export const CHECKPOINTS = [
  { x: 44, spawn: { x: 44.5, y: 0 } },
  { x: 90, spawn: { x: 90.5, y: 2 } },
  { x: 134, spawn: { x: 134.5, y: 0 } },
  { x: 170, spawn: { x: 170.5, y: 0 } },
];
export const START = { x: 4, y: 0 };

/** Góc của thanh quay ở tick n. @param {Bar} b @param {number} n */
export const barAngle = (b, n) => b.phase + b.w * n * TICK;

/** Đầu thanh quay ở tick n. @param {Bar} b @param {number} n @returns {Point} */
export function barTip(b, n) {
  const a = barAngle(b, n);
  return { x: b.x + Math.cos(a) * b.len, y: b.y + Math.sin(a) * b.len };
}

/** @param {Slider} s @param {number} n @returns {Rect} */
export function sliderRect(s, n) {
  const k = ((n + s.phase) % s.period + s.period) % s.period / s.period;
  const y = s.top + (s.bottom - s.top - s.h) * (k < .5 ? k * 2 : 2 - k * 2);
  return [s.x - s.w / 2, y, s.x + s.w / 2, y + s.h];
}

/** Sàn di động: đứng lại một nhịp ở hai đầu cho người ta kịp bước lên. @param {Mover} m @param {number} n @returns {Rect} */
export function moverRect(m, n) {
  const swing = Math.max(-1, Math.min(1, 1.35 * Math.sin((n + m.phase) / m.period * Math.PI * 2)));
  const x = m.x + m.amp * swing;
  return [x - m.w / 2, m.y0, x + m.w / 2, m.y1];
}

/** Còn bao nhiêu tick thì món đang rơi chạm đất (0 là đúng lúc này). @param {Brick} b @param {number} n */
export const brickLeft = (b, n) => (b.period - ((n + b.phase) % b.period + b.period) % b.period) % b.period;

/** Thứ đang chạy ngang đường ở đâu lúc tick n. @param {Roller} o @param {number} n @returns {Point} */
export function rollerAt(o, n) {
  const k = ((n + o.phase) % o.period + o.period) % o.period / o.period;
  return { x: o.x, y: o.from + (o.to - o.from) * k };
}

/** @param {Rect | Floor} r @param {number} x @param {number} y @param {number} [pad] */
export const inRect = (r, x, y, pad = 0) => x >= r[0] - pad && x <= r[2] + pad && y >= r[1] - pad && y <= r[3] + pad;

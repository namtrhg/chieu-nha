// Tìm chỗ trống trên màn hình cho chữ và hình bật lên. Chỉ tính khung, không đụng gì tới DOM.
// Một khung là { x0, y0, x1, y1 } tính bằng px; khung phải né có thể kèm weight, càng lớn càng không được đè.

export const rect = (x0, y0, w, h) => ({ x0, y0, x1: x0 + w, y1: y0 + h });
/** Khung w × h có tâm ở x, y. */
export const around = (x, y, w, h) => rect(x - w / 2, y - h / 2, w, h);
const cover = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** Dời khung vào trong area; khung rộng hơn area thì canh giữa. */
export function fit(r, area) {
  const slide = (a, b, lo, hi) => (b - a > hi - lo ? (lo + hi - a - b) / 2 : Math.max(lo - a, Math.min(hi - b, 0)));
  const dx = slide(r.x0, r.x1, area.x0, area.x1), dy = slide(r.y0, r.y1, area.y0, area.y1);
  return { ...r, x0: r.x0 + dx, x1: r.x1 + dx, y0: r.y0 + dy, y1: r.y1 + dy };
}
/** Khung đầu tiên không đè thứ gì; không có thì khung đè ít nhất. */
export function pickSpot(options, blocks) {
  let best = null, least = Infinity;
  for (const o of options) {
    const sum = blocks.reduce((n, b) => n + cover(o, b) * (b.weight ?? 1), 0);
    if (sum < 1) return o;
    if (sum < least) { least = sum; best = o; }
  }
  return best;
}
/** Các chỗ quanh khung a cho một khung w × h: dưới, trên, trái, phải. */
export function beside(a, w, h, gap = 4) {
  const x = (a.x0 + a.x1) / 2, y = (a.y0 + a.y1) / 2;
  return [
    around(x, a.y1 + gap + h / 2, w, h), around(x, a.y0 - gap - h / 2, w, h),
    around(a.x0 - gap - w / 2, y, w, h), around(a.x1 + gap + w / 2, y, w, h),
  ];
}

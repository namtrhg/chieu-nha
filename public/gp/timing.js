// Bấm giờ kiểu truyền hình đua xe: ba đoạn mỗi vòng, chênh lệch so với vòng tốt nhất, khúc cua sắp tới.
// Chỉ để hiện lên màn. Giờ vòng và thứ hạng chính thức vẫn do máy chủ tính.

const BIN = 10; // mét mỗi mốc khi so với vòng tốt nhất

export function createSplits(length) {
  const cars = new Map(), record = [Infinity, Infinity, Infinity], own = [Infinity, Infinity, Infinity];
  let trace = [], ref = null, refTime = Infinity;

  return {
    /**
     * Gọi mỗi khung hình cho từng xe. t là số giây từ lúc tắt đèn.
     * Xe mình vừa xong một đoạn thì trả về { sector, time, kind }, kind: 'best' nhanh nhất chặng, 'pb' nhanh nhất của mình, 'slow'.
     */
    pass(id, lap, s, t, mine = false) {
      const key = (lap - 1) * 3 + Math.min(2, Math.floor((s / length) * 3));
      let c = cars.get(id);
      // vào xem giữa chừng (tải lại trang) thì không biết đoạn này bắt đầu từ lúc nào
      if (!c) cars.set(id, c = { key, at: key < 1 ? 0 : null, lapAt: key < 1 ? 0 : null });
      let done = null;
      // lùi lại (xoay xe, húc nhau) thì giữ mốc xa nhất đã tới
      if (key === c.key + 1) {
        c.key = key;
        if (key > 0) {
          const sector = (key - 1) % 3;
          if (c.at !== null) {
            const time = t - c.at;
            if (mine) {
              done = { sector, time, kind: time <= record[sector] ? 'best' : time <= own[sector] ? 'pb' : 'slow' };
              own[sector] = Math.min(own[sector], time);
            }
            record[sector] = Math.min(record[sector], time);
          }
          c.at = t;
          if (sector === 2) {
            if (mine && c.lapAt !== null && t - c.lapAt < refTime) { ref = trace; refTime = t - c.lapAt; }
            if (mine) trace = [];
            c.lapAt = t;
          }
        }
      } else if (key > c.key + 1) { c.key = key; c.at = c.lapAt = null; if (mine) trace = []; }
      if (mine && key >= 0 && key === c.key && c.lapAt !== null) trace[Math.floor(s / BIN)] ??= t - c.lapAt;
      return done;
    },
    /** Xe mình đang hơn (âm) hay kém (dương) vòng tốt nhất bao nhiêu giây ở chỗ này; chưa có gì để so thì null. */
    delta(id, s, t) {
      const c = cars.get(id);
      if (!ref || !c || c.lapAt === null || c.key < 0) return null;
      const i = Math.floor(s / BIN), last = Math.ceil(length / BIN) - 1;
      const from = ref[i], to = i >= last ? refTime : ref[i + 1];
      if (from === undefined || to === undefined) return null;
      const span = i >= last ? length - i * BIN : BIN;
      return t - c.lapAt - (from + (to - from) * Math.min(1, (s - i * BIN) / span));
    },
  };
}

/**
 * Khúc cua đáng kể kế tiếp trong tầm 220 m: { dist (m), right, kmh (tốc độ chậm nhất trong cua) }.
 * Đang ở trong cua hay phía trước thoáng thì null.
 */
export function nextCorner(track, s) {
  const { samples, n, ds } = track, from = Math.floor(s / ds);
  const bend = (j) => samples[(from + j) % n].k;
  const reach = Math.round(220 / ds);
  let j = 0;
  while (j < reach && Math.abs(bend(j)) > 1 / 120) j++; // đi hết khúc đang đứng đã
  for (; j < reach; j++) {
    if (Math.abs(bend(j)) <= 1 / 100) continue;
    const sign = Math.sign(bend(j));
    let slow = Infinity;
    for (let m = j; m < j + reach && bend(m) * sign > 1 / 160; m++) slow = Math.min(slow, samples[(from + m) % n].speed);
    if (slow * 3.6 < 230) return { dist: Math.round(j * ds), right: sign > 0, kmh: Math.round(slow * 3.6) };
    while (j < reach && bend(j) * sign > 1 / 160) j++;
  }
  return null;
}

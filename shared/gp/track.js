// Đường đua của trò Đua Kart. Máy chủ và trình duyệt dựng từ cùng một danh sách điểm nên khớp nhau từng mét.
// Toạ độ tính bằng mét, nhìn từ trên xuống: x sang phải, y xuống dưới. Lệch ngang dương là bên phải tay lái.

export const WIDTH = 16; // bề rộng mặt đường
export const HALF = WIDTH / 2;
export const KERB = 1.5; // bề rộng gờ sơn đỏ trắng ở khúc cua
export const LAPS = 3;
const TURN = 2;     // rad/s: xe ôm cua thường (không drift) quay được chừng này
const BRAKING = 30; // m/s²: phanh dè dặt, để máy đua phanh sớm một chút
export const BOX_LANES = [-5.2, -1.75, 1.75, 5.2]; // mỗi hàng hộp quà có bốn hộp
const COINS_PER_ROW = 4, COIN_GAP = 7; // mét giữa hai xu trong một hàng
const STEP = 2; // khoảng cách giữa hai điểm lấy mẫu

export const CIRCUITS = {
  vinh: {
    name: 'Vịnh Xanh', blurb: 'Ven biển, đoạn thẳng dài, cua kẹp tóc cuối đường.', sky: 'noon',
    points: [[-190, 0], [-30, 0], [130, 0], [250, 4], [318, 36], [322, 100], [272, 134], [204, 142], [170, 190], [196, 246], [240, 300], [214, 358], [132, 374], [60, 348], [14, 292], [-52, 262], [-126, 280], [-192, 336], [-276, 362], [-346, 334], [-358, 264], [-306, 222], [-238, 196], [-236, 140], [-300, 112], [-356, 74], [-346, 20], [-284, 1]],
    pads: [[.07, 0], [.3, -3], [.47, 3], [.74, 0]], // vạch tăng tốc: [tỉ lệ vòng, lệch ngang]
    boxes: [.15, .39, .62, .86], // hàng hộp quà, theo tỉ lệ vòng
    jumps: [.115, .65], // bục nhảy, theo tỉ lệ vòng
    coins: [[.045, 3], [.22, -3], [.34, 0], [.53, 4], [.7, -3], [.9, 0]], // hàng xu: [tỉ lệ vòng, lệch ngang]
  },
  doi: {
    name: 'Đồi Cà Phê', blurb: 'Nắng chiều trên cao nguyên, cua nối cua, ít chỗ thở.', sky: 'dusk',
    points: [[-160, 0], [0, 0], [160, 0], [268, -2], [336, -38], [352, -110], [310, -162], [236, -164], [170, -146], [118, -176], [124, -236], [160, -292], [128, -346], [52, -356], [-14, -316], [-40, -248], [-96, -220], [-160, -240], [-218, -292], [-296, -312], [-360, -268], [-366, -190], [-326, -142], [-294, -100], [-314, -50], [-292, -10], [-240, 2]],
    pads: [[.08, 0], [.33, 3], [.55, -3], [.8, 0]],
    boxes: [.16, .41, .66, .9],
    jumps: [.12, .975],
    coins: [[.04, -3], [.24, 3], [.37, 0], [.5, -4], [.73, 3], [.86, 0]],
  },
  cho: {
    name: 'Chợ Đêm', blurb: 'Đèn lồng đỏ, sạp hàng sáng trưng, đường ngắn mà chen nhau.', sky: 'night',
    points: [[-198, 0], [-44, 0], [121, 0], [209, 7], [240, 44], [244, 130], [216, 172], [143, 180], [108, 211], [106, 279], [73, 319], [-11, 323], [-53, 295], [-62, 224], [-97, 189], [-167, 194], [-200, 229], [-209, 306], [-251, 339], [-330, 332], [-367, 293], [-370, 187], [-367, 90], [-348, 26], [-288, 2]],
    pads: [[.06, 0], [.31, 3], [.56, -3], [.775, 0]],
    boxes: [.16, .42, .66, .9],
    jumps: [.12, .835],
    coins: [[.04, -3], [.23, 3], [.36, 0], [.5, -4], [.72, 3], [.94, 0]],
  },
  tuyet: {
    name: 'Đỉnh Tuyết', blurb: 'Thông phủ trắng, cua dài trên đỉnh núi, gió lạnh.', sky: 'snow',
    points: [[-170, 0], [0, 0], [170, 0], [246, -14], [272, -72], [234, -118], [150, -124], [46, -126], [4, -166], [32, -214], [110, -218], [222, -222], [282, -262], [276, -326], [218, -356], [80, -350], [-18, -316], [-76, -262], [-134, -252], [-204, -300], [-288, -310], [-344, -262], [-328, -198], [-268, -176], [-221, -130], [-250, -80], [-314, -70], [-328, -32], [-292, -2]],
    pads: [[.07, 0], [.27, -3], [.47, 3], [.8, 0]],
    boxes: [.15, .39, .63, .87],
    jumps: [.11, .565],
    coins: [[.04, 3], [.2, -3], [.34, 0], [.5, 4], [.74, -3], [.93, 0]],
  },
  lua: {
    name: 'Núi Lửa', blurb: 'Đá đen, dung nham, cua gấp liên tiếp. Đường khó nhất.', sky: 'volcano',
    points: [[-120, 0], [40, 0], [190, 0], [300, 20], [356, 84], [350, 190], [306, 240], [244, 238], [214, 196], [190, 156], [136, 160], [76, 190], [46, 250], [76, 306], [92, 368], [60, 424], [-20, 438], [-104, 420], [-140, 372], [-142, 306], [-178, 272], [-234, 286], [-290, 320], [-358, 308], [-396, 246], [-372, 184], [-311, 168], [-300, 124], [-346, 82], [-350, 34], [-288, 4], [-220, 0]],
    pads: [[.07, 0], [.3, 3], [.5, -3], [.77, 0]],
    boxes: [.16, .4, .64, .89],
    jumps: [.115, .555],
    coins: [[.04, -3], [.22, 3], [.35, 0], [.47, -4], [.72, 3], [.95, 0]],
  },
};
export const CIRCUIT_IDS = Object.keys(CIRCUITS);
export const randomCircuit = (not) => {
  const ids = CIRCUIT_IDS.filter((id) => id !== not);
  return ids[Math.floor(Math.random() * ids.length)];
};

/** Catmull-Rom khép kín, kiểu centripetal để không thắt nút ở chỗ điểm dày. */
function spline(points) {
  const out = [], n = points.length;
  const knot = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
  const mix = (a, b, ta, tb, t) => [(a[0] * (tb - t) + b[0] * (t - ta)) / (tb - ta), (a[1] * (tb - t) + b[1] * (t - ta)) / (tb - ta)];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i + n - 1) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    const t1 = knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
    for (let j = 0; j < 40; j++) {
      const t = t1 + (t2 - t1) * j / 40;
      const a1 = mix(p0, p1, 0, t1, t), a2 = mix(p1, p2, t1, t2, t), a3 = mix(p2, p3, t2, t3, t);
      const b1 = mix(a1, a2, 0, t2, t), b2 = mix(a2, a3, t1, t3, t);
      out.push(mix(b1, b2, t1, t2, t));
    }
  }
  return out;
}

/** Chia lại đường cho các điểm cách đều nhau. */
function resample(path) {
  const acc = [0];
  for (let i = 1; i <= path.length; i++) {
    const a = path[i - 1], b = path[i % path.length];
    acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = acc[path.length], count = Math.round(length / STEP), ds = length / count;
  const out = [];
  for (let k = 0, i = 0; k < count; k++) {
    const s = k * ds;
    while (acc[i + 1] < s) i++;
    const a = path[i], b = path[(i + 1) % path.length], f = (s - acc[i]) / (acc[i + 1] - acc[i] || 1);
    out.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s });
  }
  return { samples: out, length, ds };
}

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Tốc độ lớn nhất qua được khúc cua độ cong k (1/m). */
export function cornerSpeed(k) {
  return Math.min(100, TURN / Math.max(1e-6, Math.abs(k)));
}

function build(id) {
  const def = CIRCUITS[id];
  const { samples, length, ds } = resample(spline(def.points));
  const n = samples.length, at = (i) => samples[((i % n) + n) % n];
  for (let i = 0; i < n; i++) {
    const p = samples[i], a = at(i - 1), b = at(i + 1), d = Math.hypot(b.x - a.x, b.y - a.y);
    p.tx = (b.x - a.x) / d; p.ty = (b.y - a.y) / d;
    p.nx = -p.ty; p.ny = p.tx;
    p.h = Math.atan2(p.ty, p.tx);
  }
  for (let i = 0; i < n; i++) samples[i].k = wrapAngle(at(i + 3).h - at(i - 3).h) / (6 * ds); // dương là cua phải

  // rào chắn: ngoài khúc cua gắt chừa bãi sỏi rộng, chỗ khác sát hơn; không được lấn sang đoạn đường bên cạnh
  const near = (i) => {
    const p = samples[i];
    let best = 1e9;
    for (let j = 0; j < n; j += 2) {
      const along = Math.min((j - i + n) % n, (i - j + n) % n) * ds;
      if (along < 70) continue;
      best = Math.min(best, Math.hypot(samples[j].x - p.x, samples[j].y - p.y));
    }
    return best;
  };
  for (let i = 0; i < n; i++) {
    let sharp = 0;
    for (let j = -8; j <= 14; j++) { const k = at(i - j).k; if (Math.abs(k) > Math.abs(sharp)) sharp = k; }
    const p = samples[i], room = near(i) / 2 - .5;
    const outside = Math.abs(sharp) > 1 / 110 ? -Math.sign(sharp) : 0; // +1: bãi sỏi nằm bên phải
    p.gravelR = outside === 1; p.gravelL = outside === -1;
    p.wallR = Math.max(HALF + 2.5, Math.min(room, HALF + (p.gravelR ? 17 : 6)));
    p.wallL = Math.max(HALF + 2.5, Math.min(room, HALF + (p.gravelL ? 17 : 6)));
    // phía trong khúc cua: rào không được vượt quá tâm cua, kẻo tự cắt chính nó
    const r = Math.abs(p.k) > 1e-4 ? 1 / Math.abs(p.k) : 1e4;
    if (p.k > 0) p.wallR = Math.min(p.wallR, Math.max(HALF + 2, r * .8));
    else if (p.k < 0) p.wallL = Math.min(p.wallL, Math.max(HALF + 2, r * .8));
  }
  for (const side of ['wallL', 'wallR']) { // vuốt cho rào liền mạch
    const raw = samples.map((p) => p[side]);
    const low = raw.map((_, i) => Math.min(...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((j) => raw[(i + j + n) % n])));
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = -5; j <= 5; j++) sum += low[(i + j + n) % n];
      samples[i][side] = sum / 11;
    }
  }
  for (let i = 0; i < n; i++) {
    let bend = 0;
    for (let j = -5; j <= 5; j++) bend = Math.max(bend, Math.abs(at(i + j).k));
    samples[i].kerb = bend > 1 / 130;
  }

  // đường chạy đẹp: kéo mỗi điểm về giữa hai điểm cách xa hai bên, giữ trong mặt đường
  const offset = new Float64Array(n), limit = HALF - 1.4;
  const px = (i) => at(i).x + at(i).nx * offset[((i % n) + n) % n], py = (i) => at(i).y + at(i).ny * offset[((i % n) + n) % n];
  for (const reach of [16, 10, 6, 3]) {
    for (let pass = 0; pass < 60; pass++) {
      for (let i = 0; i < n; i++) {
        const p = samples[i];
        const mx = (px(i - reach) + px(i + reach)) / 2 - p.x, my = (py(i - reach) + py(i + reach)) / 2 - p.y;
        const want = Math.max(-limit, Math.min(limit, mx * p.nx + my * p.ny));
        offset[i] += (want - offset[i]) * .5;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    samples[i].line = offset[i];
    const ax = px(i - 4), ay = py(i - 4), bx = px(i), by = py(i), cx = px(i + 4), cy = py(i + 4);
    const bend = wrapAngle(Math.atan2(cy - by, cx - bx) - Math.atan2(by - ay, bx - ax));
    samples[i].speed = cornerSpeed(bend / (Math.hypot(cx - ax, cy - ay) / 2 || 1));
  }
  // lùi ngược lại để biết phải bắt đầu phanh từ đâu
  for (let round = 0; round < 2; round++) {
    for (let i = n - 1; i >= 0; i--) {
      const next = at(i + 1).speed;
      samples[i].speed = Math.min(samples[i].speed, Math.sqrt(next * next + 2 * BRAKING * ds));
    }
  }
  const pads = def.pads.map(([f, d]) => ({ s: f * length, d }));
  const boxes = def.boxes.flatMap((f) => BOX_LANES.map((d) => ({ s: f * length, d })));
  const jumps = def.jumps.map((f) => ({ s: f * length }));
  const coins = def.coins.flatMap(([f, d]) => Array.from({ length: COINS_PER_ROW }, (_, i) => ({ s: (f * length + i * COIN_GAP) % length, d })));
  return { id, ...def, samples, length, ds, n, pads, boxes, jumps, coins };
}

const cache = new Map();
export function trackById(id) {
  const key = Object.hasOwn(CIRCUITS, id) ? id : CIRCUIT_IDS[0];
  if (!cache.has(key)) cache.set(key, build(key));
  return cache.get(key);
}

/** Điểm (x, y) đang ở đâu trên đường: chỉ số mẫu, quãng đường s và độ lệch ngang d. hint: chỉ số lần trước, để không nhảy sang đoạn khác. */
export function locate(track, x, y, hint = null) {
  const { samples, n, ds, length } = track;
  let best = 1e18, i = 0;
  const reach = hint === null ? null : 12;
  for (let j = reach === null ? 0 : -reach; j < (reach === null ? n : reach + 1); j++) {
    const k = reach === null ? j : (hint + j + n) % n;
    const d = (samples[k].x - x) ** 2 + (samples[k].y - y) ** 2;
    if (d < best) { best = d; i = k; }
  }
  const p = samples[i], dx = x - p.x, dy = y - p.y;
  const along = Math.max(-ds, Math.min(ds, dx * p.tx + dy * p.ty));
  return { i, s: (p.s + along + length) % length, d: dx * p.nx + dy * p.ny };
}

/** Điểm trên đường ở quãng s, lệch ngang d. */
export function pointAt(track, s, d = 0) {
  const { samples, n, ds, length } = track;
  const u = (((s % length) + length) % length) / ds, i = Math.floor(u) % n, f = u - Math.floor(u);
  const a = samples[i], b = samples[(i + 1) % n];
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  return { x: x + a.nx * d, y: y + a.ny * d, h: a.h, i };
}

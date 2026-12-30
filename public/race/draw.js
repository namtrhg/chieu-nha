// Vẽ sân đua nhìn từ trên xuống. Chỉ vẽ những gì được đưa vào, không tự quyết chuyện gì trong ván.
// Màn ngang thì chạy từ trái sang phải; màn dọc thì xoay lại cho chạy từ dưới lên.
import { CHECKPOINTS, FINISH_X, TILE_DELAY, TILE_GONE, barTip, brickLeft, moverRect, rollerAt, sliderRect } from '/shared/race/track.js';
import { backdrop, bumper, drop, prop, roller, scenery, themeOf, weather } from './themes.js';

/** @typedef {import('/shared/race/track.js').Track} Track */
/**
 * @typedef {{
 *   id: string, name: string, x: number, y: number, z: number, face: number, flags: number, cp: number,
 *   me: boolean, shirt: string, skin: string, hat: string, mask: string | null, walk: number, fall: number, big?: boolean, emote?: string | null, say?: string
 * }} Body
 * @typedef {{
 *   map: Track, tick: number, bodies: Body[], boxes: string, traps: [number, string, number, number, number][],
 *   tiles: Map<number, number>, bombs: [number, number, number, number, number, number, number][], passed: number, clock: number, aim?: number[] | null
 * }} Scene
 */

const FLAG = { fall: 1, stun: 2, slip: 4, boost: 8, inv: 16, done: 32, gone: 64, slow: 128, sprint: 256 };
const INK = '#1a0f33';
const BOMB_REACH = 2.6;
const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, v));
const rand = (/** @type {number} */ a, /** @type {number} */ b) => a + Math.random() * (b - a);

/** @type {Map<string, HTMLImageElement>} */
const faces = new Map();
function faceImage(/** @type {string} */ kind) {
  let img = faces.get(kind);
  if (!img) { img = new Image(); img.src = `/masks/${kind}.webp?v=2`; faces.set(kind, img); }
  return img.complete && img.naturalWidth ? img : null;
}

/** @param {HTMLCanvasElement} canvas */
export function createDraw(canvas) {
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  let W = 1, H = 1, dpr = 1, s = 30, turned = false;
  const cam = { x: 10, y: 0 };
  let shaking = 0;
  /** @type {{ kind: string, x: number, y: number, z: number, vx: number, vy: number, vz: number, t: number, life: number, size: number, color: string, text: string }[]} */
  let bits = [];

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    turned = H > W * 1.1;
    s = turned ? Math.min(W / 14, H / 24) : Math.min(W / 27, H / 15.5);
  }

  /** @returns {[number, number]} toạ độ trên màn (CSS px) của một điểm trên sân */
  const toScreen = (/** @type {number} */ x, /** @type {number} */ y) => (turned
    ? [(y - cam.y) * s + W / 2, -(x - cam.x) * s + H * .62]
    : [(x - cam.x) * s + W * .42, (y - cam.y) * s + H / 2]);
  /** Góc trên sân thành véc-tơ trên màn. */
  const screenDir = (/** @type {number} */ a) => (turned ? [Math.sin(a), -Math.cos(a)] : [Math.cos(a), Math.sin(a)]);

  /** Đặt hệ trục theo sân để vẽ mặt đất. */
  function ground() {
    const [ox, oy] = toScreen(0, 0);
    if (turned) g.setTransform(0, -s * dpr, s * dpr, 0, ox * dpr, oy * dpr);
    else g.setTransform(s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr);
  }
  const screen = () => g.setTransform(dpr, 0, 0, dpr, 0, 0);

  function view() {
    const a = turned ? { x0: cam.x - H * .42 / s, x1: cam.x + H * .66 / s, y0: cam.y - W / 2 / s, y1: cam.y + W / 2 / s }
      : { x0: cam.x - W * .42 / s, x1: cam.x + W * .58 / s, y0: cam.y - H / 2 / s, y1: cam.y + H / 2 / s };
    return { x0: a.x0 - 3, x1: a.x1 + 3, y0: a.y0 - 3, y1: a.y1 + 3 };
  }

  /** @param {number} x @param {number} y @param {number} w @param {number} h @param {string} fill */
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
  const disc = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {string} */ fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2); g.fill(); };
  const ring = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {string} */ color, /** @type {number} */ width) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2); g.stroke(); };

  /** Cảnh hai bên của từng đường, rải một lần rồi nhớ. */
  const dressed = new Map();
  /** Chỗ vừa bị húc (nấm, người tuyết) để cho nó lắc. @type {{ x: number, y: number, t: number }[]} */
  let pokes = [];
  /** Đồ rơi đã nổ bụi ở tick nào, để mỗi lần chạm đất chỉ nổ một lần. */
  const landed = new Map();

  function surroundings(/** @type {Scene} */ scene) {
    screen();
    backdrop(g, scene.map.id, W, H, cam.x * s * .25, scene.clock, turned);
    let list = dressed.get(scene.map.id);
    if (!list) dressed.set(scene.map.id, list = scenery(scene.map));
    g.globalAlpha = .82; // mờ hơn sân một chút cho ra vẻ ở tít dưới
    for (const p of list) {
      const [X, Y] = toScreen(p.x, p.y);
      if (X > -80 && X < W + 80 && Y > -80 && Y < H + 80) prop(g, p.kind, X, Y, s * .8, scene.clock, p.seed);
    }
    g.globalAlpha = 1;
  }

  /** Hoa văn mặt sàn theo chủ đề, đã được cắt gọn trong khung r. */
  function texture(/** @type {string} */ kind, /** @type {number[]} */ r, /** @type {{ x0: number, x1: number, y0: number, y1: number }} */ v) {
    const x0 = Math.max(r[0], v.x0), x1 = Math.min(r[2], v.x1), y0 = Math.max(r[1], v.y0), y1 = Math.min(r[3], v.y1);
    if (kind === 'plank') {
      g.fillStyle = 'rgb(70 35 10 / .3)';
      for (let x = Math.floor(x0); x < x1; x += 1) {
        g.fillRect(x, y0, .08, y1 - y0);
        for (let y = Math.floor(y0 / 3) * 3 + ((x % 3) + 3) % 3; y < y1; y += 3) { g.fillRect(x, y, 1, .07); g.fillRect(x + .2, y + .2, .12, .12); }
      }
    } else if (kind === 'snow') {
      for (let x = Math.floor(x0); x < x1; x += 1) {
        for (let y = Math.floor(y0); y < y1; y += 1) {
          const k = Math.abs(Math.sin(x * 12.9 + y * 78.2) * 43.75) % 1;
          if (k < .45) disc(x + k * 2, y + (k * 7 % 1), .06 + k * .16, 'rgb(255 255 255 / .7)');
          else if (k > .93) disc(x + .5, y + .5, .09, 'rgb(90 130 190 / .35)');
        }
      }
    } else if (kind === 'stripe') {
      g.fillStyle = 'rgb(255 255 255 / .14)';
      for (let x = Math.floor((x0 - 16) / 3) * 3; x < x1; x += 3) {
        g.beginPath(); g.moveTo(x, r[1]); g.lineTo(x + 1.4, r[1]); g.lineTo(x + 1.4 + (r[3] - r[1]), r[3]); g.lineTo(x + (r[3] - r[1]), r[3]); g.fill();
      }
    } else {
      g.fillStyle = 'rgb(255 255 255 / .14)';
      for (let x = Math.floor(x0 / 2) * 2; x < x1; x += 2) {
        for (let y = Math.floor(y0 / 2) * 2; y < y1; y += 2) if (((x + y) / 2) % 2 === 0) g.fillRect(x, y, 2, 2);
      }
      // vạch kẻ đường giữa phố
      g.fillStyle = 'rgb(255 255 255 / .65)';
      const mid = (r[1] + r[3]) / 2;
      if (r[3] - r[1] > 5) for (let x = Math.floor(x0 / 3) * 3; x < x1; x += 3) g.fillRect(x, mid - .09, 1.3, .18);
    }
  }

  const clipRect = (/** @type {number[]} */ r) => { g.save(); g.beginPath(); g.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]); g.clip(); };

  function floors(/** @type {Scene} */ scene) {
    const v = view(), lip = turned ? [-.5, 0] : [0, .5], map = scene.map, theme = themeOf(map.id);
    ground();
    const seen = (/** @type {number[]} */ r) => r[2] >= v.x0 && r[0] <= v.x1 && r[3] >= v.y0 && r[1] <= v.y1;
    for (const r of map.floors) if (seen(r)) box(r[0] + lip[0], r[1] + lip[1], r[2] - r[0], r[3] - r[1], shade(r[4], .5));
    for (const r of map.floors) {
      if (!seen(r)) continue;
      box(r[0], r[1], r[2] - r[0], r[3] - r[1], r[4]);
      clipRect(r); texture(theme.texture, r, v); g.restore();
    }
    // viền mép sàn cho thấy rõ chỗ nào là vực
    g.strokeStyle = 'rgb(255 255 255 / .75)'; g.lineWidth = .1;
    for (const r of map.floors) {
      if (!seen(r)) continue;
      edge(map, r[1], -1, true, r[0], r[2]); edge(map, r[3], 1, true, r[0], r[2]);
      edge(map, r[0], -1, false, r[1], r[3]); edge(map, r[2], 1, false, r[1], r[3]);
    }

    // sàn băng bóng loáng
    for (const r of map.ice) {
      if (!seen(r)) continue;
      box(r[0], r[1], r[2] - r[0], r[3] - r[1], 'rgb(120 220 255 / .55)');
      clipRect(r);
      g.strokeStyle = 'rgb(255 255 255 / .75)'; g.lineWidth = .14; g.lineCap = 'round';
      for (let x = r[0] - 6; x < r[2]; x += 2.7) { g.beginPath(); g.moveTo(x + 1.4, r[1] + .3); g.lineTo(x + .5, r[1] + 1.2); g.moveTo(x + 3.2, r[3] - 1.4); g.lineTo(x + 2.2, r[3] - .4); g.stroke(); }
      for (let i = 0; i < (r[2] - r[0]) / 3; i++) { const k = Math.sin(scene.clock * 3 + i * 2.3); if (k > .6) star(r[0] + (i * 3.7 + 1) % (r[2] - r[0]), r[1] + (i * 2.9 + .6) % (r[3] - r[1]), .3 * k, '#fff'); }
      g.restore();
      g.strokeStyle = '#e8fbff'; g.lineWidth = .14; g.strokeRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    }

    for (const belt of map.belts) {
      const r = belt.rect;
      if (!seen(r)) continue;
      const w = r[2] - r[0], h = r[3] - r[1], a = Math.atan2(belt.vy, belt.vx), pace = Math.hypot(belt.vx, belt.vy);
      const roll = (scene.tick * pace * .05) % 2;
      box(r[0], r[1], w, h, belt.kind === 'belt' ? '#3b3355' : belt.kind === 'current' ? 'rgb(30 150 210 / .75)' : 'rgb(255 255 255 / .18)');
      clipRect(r);
      g.translate((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); g.rotate(a);
      const long = Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h, wide = Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * h;
      if (belt.kind === 'belt') {
        for (let x = -long / 2 - 2 + roll; x < long / 2 + 2; x += 2) chevron(x, 0, 1, wide * .36, '#ffd166');
      } else {
        g.strokeStyle = 'rgb(255 255 255 / .7)'; g.lineWidth = .12; g.lineCap = 'round';
        for (let y = -wide / 2 + .5, row = 0; y < wide / 2; y += .9, row++) {
          for (let x = -long / 2 - 4 + ((scene.tick * pace * .05 + row * 1.3) % 3); x < long / 2 + 2; x += 3) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + .6, y - .3, x + 1.2, y); g.stroke(); }
        }
      }
      g.restore();
    }
    for (const r of map.pads) {
      if (!seen(r)) continue;
      box(r[0], r[1], r[2] - r[0], r[3] - r[1], '#19c3fb');
      for (let i = 0; i < 3; i++) {
        const k = (scene.clock * 1.6 + i / 3) % 1;
        g.globalAlpha = .35 + .65 * Math.sin(k * Math.PI);
        chevron(r[0] + .4 + k * (r[2] - r[0] - .8), (r[1] + r[3]) / 2, 1, (r[3] - r[1]) * .34, '#fff');
      }
      g.globalAlpha = 1;
    }

    // sàn sập: rung và nứt trước khi rơi
    map.tiles.forEach((r, i) => {
      if (!seen(r)) return;
      const t = scene.tiles.get(i), age = t === undefined ? -1 : scene.tick - t;
      let dx = 0, dy = 0, alpha = 1, cracked = false, drop = 0;
      if (age >= 0 && age < TILE_DELAY) { cracked = true; const k = age / TILE_DELAY; dx = Math.sin(scene.clock * 60 + i) * .08 * k; dy = Math.cos(scene.clock * 53 + i) * .08 * k; }
      else if (age >= TILE_DELAY && age < TILE_DELAY + TILE_GONE) {
        const gone = age - TILE_DELAY;
        if (gone > 8) { // chỗ trống, sắp mọc lại thì hiện bóng mờ
          if (age > TILE_DELAY + TILE_GONE - 12) { g.strokeStyle = theme.tile.a; g.lineWidth = .08; g.strokeRect(r[0] + .15, r[1] + .15, 1.7, 1.7); }
          return;
        }
        drop = gone / 8; alpha = 1 - drop; cracked = true;
      }
      g.globalAlpha = alpha;
      const in_ = .06 + drop * .7, x = r[0] + in_ + dx, y = r[1] + in_ + dy, w = 2 - in_ * 2;
      box(x + lip[0] * .7, y + lip[1] * .7, w, w, theme.tile.side);
      box(x, y, w, w, cracked ? theme.tile.crack : (i % 2 ? theme.tile.a : theme.tile.b));
      if (cracked) { g.strokeStyle = '#6e1f3d'; g.lineWidth = .09; g.beginPath(); g.moveTo(x + .2, y + .3); g.lineTo(x + w * .55, y + w * .5); g.lineTo(x + w * .4, y + w - .2); g.moveTo(x + w * .55, y + w * .5); g.lineTo(x + w - .2, y + w * .35); g.stroke(); }
      g.globalAlpha = 1;
    });

    for (const m of map.movers) {
      const r = moverRect(m, scene.tick), skin = theme.mover, mid = (r[1] + r[3]) / 2;
      if (!seen([m.x - m.amp - m.w / 2, r[1], m.x + m.amp + m.w / 2, r[3]])) continue;
      // đường ray cho biết nó đi tới đâu
      g.strokeStyle = 'rgb(255 255 255 / .25)'; g.lineWidth = .12; g.setLineDash([.4, .4]);
      g.beginPath(); g.moveTo(m.x - m.amp - m.w / 2, mid); g.lineTo(m.x + m.amp + m.w / 2, mid); g.stroke(); g.setLineDash([]);
      box(r[0] + lip[0], r[1] + lip[1], r[2] - r[0], r[3] - r[1], skin.side);
      box(r[0], r[1], r[2] - r[0], r[3] - r[1], skin.top);
      if (skin.boat) { // mũi thuyền hai đầu, ngoài phần đứng được thì không có gì
        g.fillStyle = skin.side; for (const [x, d] of [[r[0], -1], [r[2], 1]]) { g.beginPath(); g.moveTo(x, r[1]); g.lineTo(x + d * .8, mid); g.lineTo(x, r[3]); g.fill(); }
        g.fillStyle = 'rgb(70 35 10 / .35)'; for (let x = r[0] + .9; x < r[2]; x += .9) g.fillRect(x, r[1], .09, r[3] - r[1]);
      }
      g.strokeStyle = INK; g.lineWidth = .14; g.strokeRect(r[0] + .1, r[1] + .1, r[2] - r[0] - .2, r[3] - r[1] - .2);
      chevron(r[0] + 1.2, mid, -1, .8, INK); chevron(r[2] - 1.2, mid, 1, .8, INK);
    }

    for (const p of map.springs) {
      if (!seen([p.x - 1, p.y - 1, p.x + 1, p.y + 1])) continue;
      const used = scene.bodies.some((b) => b.z > .05 && b.z < 1.4 && Math.hypot(b.x - p.x, b.y - p.y) < 1.6);
      const k = used ? 1.25 : 1 + Math.sin(scene.clock * 5 + p.x) * .05;
      disc(p.x, p.y + .15, p.r * 1.15, 'rgb(0 0 0 / .3)');
      disc(p.x, p.y, p.r * k, INK); disc(p.x, p.y, p.r * .86 * k, '#ff3d81'); disc(p.x, p.y, p.r * .62 * k, '#ffe135');
      ring(p.x, p.y, p.r * .36 * k, '#ff3d81', .11);
      chevron(p.x + .05, p.y, 1, p.r * .42, INK);
    }

    gates(scene, v);
  }

  /**
   * Vẽ một cạnh sàn, chừa những đoạn có sàn khác nối tiếp ra ngoài.
   * @param {Track} map
   * @param {number} at toạ độ của cạnh @param {number} out -1 hay 1: phía ngoài sàn
   * @param {boolean} flat cạnh chạy theo trục x @param {number} from @param {number} to
   */
  function edge(map, at, out, flat, from, to) {
    const lo = flat ? 1 : 0, along = flat ? 0 : 1;
    const covered = map.floors
      .filter((q) => (out < 0 ? q[lo] < at && q[lo + 2] >= at : q[lo] <= at && q[lo + 2] > at) && q[along + 2] > from && q[along] < to)
      .sort((a, b) => a[along] - b[along]);
    const line = (/** @type {number} */ a, /** @type {number} */ b) => { if (b - a < .01) return; g.beginPath(); if (flat) { g.moveTo(a, at); g.lineTo(b, at); } else { g.moveTo(at, a); g.lineTo(at, b); } g.stroke(); };
    let open = from;
    for (const q of covered) { line(open, q[along]); open = Math.max(open, q[along + 2]); }
    line(open, to);
  }

  /** Mũi tên chữ V chỉ dọc theo trục x của sân. */
  function chevron(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ dir, /** @type {number} */ h, /** @type {string} */ color) {
    g.strokeStyle = color; g.lineWidth = .28; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x - .35 * dir, y - h); g.lineTo(x + .35 * dir, y); g.lineTo(x - .35 * dir, y + h); g.stroke();
  }

  /** Cổng kiểm tra và vạch đích: vạch trên sàn, cột cờ hai bên. */
  function gates(/** @type {Scene} */ scene, /** @type {{ x0: number, x1: number }} */ v) {
    const spans = (/** @type {number} */ x) => scene.map.floors.filter((r) => x > r[0] && x < r[2]).map((r) => [r[1], r[3]]);
    CHECKPOINTS.forEach((c, i) => {
      if (c.x < v.x0 || c.x > v.x1) return;
      const done = i < scene.passed, color = done ? '#5cff8d' : '#ff3d81';
      for (const [y0, y1] of spans(c.x)) {
        g.globalAlpha = .5; box(c.x - .3, y0, .6, y1 - y0, color); g.globalAlpha = 1;
        for (const y of [y0 + .35, y1 - .35]) { disc(c.x, y, .38, INK); disc(c.x, y, .27, color); }
      }
    });
    if (FINISH_X + 3 < v.x0 || FINISH_X - 3 > v.x1) return;
    for (let row = 0; row < 14; row++) for (let col = 0; col < 3; col++) box(FINISH_X + col * .72, -5 + row * (10 / 14), .72, 10 / 14, (row + col) % 2 ? INK : '#fff');
  }

  /** Vật cản và đồ nằm trên đất, vẽ trước người. */
  function things(/** @type {Scene} */ scene) {
    const v = view(), lip = turned ? [-.8, 0] : [0, .8];
    const inView = (/** @type {number} */ x) => x > v.x0 - 4 && x < v.x1 + 4;
    const map = scene.map, theme = themeOf(map.id);
    ground();
    for (const r of map.walls) {
      if (r[2] < v.x0 || r[0] > v.x1) continue;
      box(r[0] + lip[0] * .5, r[1] + lip[1] * .5, r[2] - r[0], r[3] - r[1], theme.wall[0]);
      box(r[0], r[1], r[2] - r[0], r[3] - r[1], theme.wall[1]);
      box(r[0] + .12, r[1] + .12, Math.max(0, r[2] - r[0] - .24), .18, theme.wall[2]);
      // đèn nhấp nháy hội chợ, tuyết đọng, đầu cọc...
      const long = Math.max(r[2] - r[0], r[3] - r[1]), flat = r[2] - r[0] >= r[3] - r[1];
      for (let i = 0, d = .7; d < long - .4; i++, d += 1.6) {
        const x = flat ? r[0] + d : (r[0] + r[2]) / 2, y = flat ? (r[1] + r[3]) / 2 : r[1] + d;
        if (x < v.x0 || x > v.x1) continue;
        disc(x, y, .2, map.id === 'hoicho' && Math.floor(scene.clock * 4 + i) % 2 ? '#fff' : theme.wall[2]);
      }
    }
    for (const sl of map.sliders) {
      if (!inView(sl.x)) continue;
      // rãnh cho biết tường trượt tới đâu
      box(sl.x - .12, sl.top, .24, sl.bottom - sl.top, 'rgb(26 15 51 / .3)');
      const r = sliderRect(sl, scene.tick);
      box(r[0] + lip[0], r[1] + lip[1], r[2] - r[0], r[3] - r[1], theme.slider[0]);
      g.save(); g.beginPath(); g.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]); g.clip();
      box(r[0], r[1], r[2] - r[0], r[3] - r[1], theme.slider[1]);
      g.strokeStyle = '#fff'; g.lineWidth = .3;
      for (let y = r[1] - 1; y < r[3] + 1; y += .9) { g.beginPath(); g.moveTo(r[0], y); g.lineTo(r[2], y + .7); g.stroke(); }
      g.restore();
      g.strokeStyle = INK; g.lineWidth = .1; g.strokeRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    }

    // vũng nhầy và vỏ chuối
    for (const [id, kind, x, y, r] of scene.traps) {
      if (!inView(x)) continue;
      if (kind === 'slime') {
        g.fillStyle = 'rgb(108 224 66 / .72)'; g.beginPath();
        for (let i = 0; i <= 18; i++) {
          const a = i / 18 * Math.PI * 2, k = r * (.92 + .12 * Math.sin(a * 3 + scene.clock * 3 + id));
          if (i) g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); else g.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
        }
        g.fill();
        for (let i = 0; i < 4; i++) disc(x + Math.cos(i * 1.7 + id) * r * .55, y + Math.sin(i * 2.3 + id) * r * .55, .14 + .08 * Math.sin(scene.clock * 4 + i), '#d6ff9e');
      }
    }
    screen();
    for (const [id, kind, x, y] of scene.traps) {
      if (kind !== 'banana' || !inView(x)) continue;
      const [X, Y] = toScreen(x, y);
      ring(X, Y, s * .62, `rgb(255 61 94 / ${.45 + .35 * Math.sin(scene.clock * 7 + id)})`, 2);
      banana(X, Y, s * .5);
    }

    // hộp đồ
    map.boxes.forEach((b, i) => {
      if (scene.boxes[i] !== '1' || !inView(b.x)) return;
      const [X, Y] = toScreen(b.x, b.y), bob = Math.sin(scene.clock * 3 + i) * s * .08, size = s * .82;
      disc(X, Y + s * .3, s * .28, 'rgb(0 0 0 / .22)');
      g.save();
      g.translate(X, Y - s * .12 + bob);
      g.rotate(Math.sin(scene.clock * 1.8 + i) * .2);
      g.scale(.82 + .18 * Math.abs(Math.cos(scene.clock * 2 + i)), 1);
      g.fillStyle = `hsl(${(scene.clock * 70 + i * 40) % 360} 90% 62%)`;
      g.beginPath(); g.roundRect(-size / 2, -size / 2, size, size, size * .22); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, s * .08); g.stroke();
      g.fillStyle = '#fff'; g.font = `700 ${size * .72}px Phudu, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('?', 0, size * .06);
      g.restore();
    });

    // bóng của gạch đang rơi: càng gần chạm đất càng đậm
    ground();
    for (const o of map.rollers) {
      if (!inView(o.x)) continue;
      g.strokeStyle = 'rgb(255 61 94 / .4)'; g.lineWidth = .14; g.setLineDash([.45, .45]);
      g.beginPath(); g.moveTo(o.x, o.from); g.lineTo(o.x, o.to); g.stroke(); g.setLineDash([]);
    }
    for (const b of map.bricks) {
      if (!inView(b.x)) continue;
      const left = brickLeft(b, scene.tick), key = `${map.id}:${b.x}:${b.y}`;
      const beat = Math.round((scene.tick + b.phase) / b.period);
      if (left < 1 && landed.get(key) !== beat) {
        landed.set(key, beat);
        burst(map.id === 'hoicho' ? 'splash' : map.id === 'cho' ? 'slime' : 'puff', b.x, b.y);
      }
      disc(b.x, b.y, b.r, 'rgb(26 15 51 / .12)');
      if (left < 22) {
        const k = 1 - left / 22;
        disc(b.x, b.y, b.r * (.35 + .65 * k), `rgb(26 15 51 / ${.15 + .35 * k})`);
        ring(b.x, b.y, b.r, `rgb(255 61 94 / ${.3 + .7 * k})`, .12);
      }
    }

    // chỗ bom sắp rơi
    for (const [, , , x, y, born, at] of scene.bombs) {
      const k = clamp((scene.tick - born) / (at - born), 0, 1);
      disc(x, y, BOMB_REACH * k, 'rgb(255 61 94 / .25)');
      ring(x, y, BOMB_REACH, '#ff3d5e', .14);
    }
  }

  function banana(/** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ r) {
    g.save(); g.translate(X, Y);
    for (const [a, len] of [[-2.5, 1], [-.6, 1], [1.5, .85]]) {
      g.save(); g.rotate(a);
      g.fillStyle = '#ffe135'; g.strokeStyle = '#6b4a00'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(r * .55 * len, 0, r * .6 * len, r * .26, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.restore();
    }
    disc(0, 0, r * .22, '#c9a400');
    g.restore();
  }

  function runner(/** @type {Body} */ b, /** @type {Scene} */ scene) {
    const [X, Y0] = toScreen(b.x, b.y);
    if (X < -60 || X > W + 60 || Y0 < -80 || Y0 > H + 80) return;
    const t = scene.clock, falling = !!(b.flags & FLAG.fall), stunned = !!(b.flags & FLAG.stun), slipping = !!(b.flags & FLAG.slip);
    const [fx, fy] = screenDir(b.face);
    const lift = Math.max(0, b.z) * s * .8;
    const flying = b.z > 1.6; // bay cao thì lộn vòng
    let scale = 1, spin = 0, alpha = b.flags & FLAG.gone ? .4 : 1;
    if (falling) { scale = clamp(1 + b.fall * .2, .15, 1); spin = -b.fall * 2.2; alpha *= clamp(1 + b.fall * .18, 0, 1); }
    else if (slipping) spin = t * 16;
    else if (stunned) spin = Math.sin(t * 22) * .5;
    else if (flying) spin = t * 9;
    if (b.flags & FLAG.done) { alpha *= .75; }
    let hop = b.flags & FLAG.done ? Math.abs(Math.sin(t * 7 + X)) * s * .28 : 0;
    if (b.emote && !falling && !stunned) { // đang cà khịa thì nhún nhảy
      hop = Math.abs(Math.sin(t * 11)) * s * .3;
      spin = b.emote === 'lay' ? Math.abs(Math.sin(t * 6)) * .5 : Math.sin(t * 12) * .3;
    }

    if (!falling) disc(X, Y0 + s * .16, s * .4 * (1 / (1 + Math.max(0, b.z) * .5)), 'rgb(0 0 0 / .28)');
    if (b.me && !falling) ring(X, Y0 + s * .12, s * .56, '#fff', 2.5);
    g.globalAlpha = alpha;
    if (b.flags & FLAG.boost) for (let i = 1; i <= 3; i++) disc(X - fx * s * .34 * i + Math.sin(t * 30 + i) * 2, Y0 - lift - fy * s * .34 * i, s * (.28 - i * .06), ['#fff2a8', '#ffb02e', '#ff5d2e'][i - 1]);

    g.save();
    g.translate(X, Y0 - lift - hop - s * .34);
    g.rotate(spin);
    const stretch = b.z > .05 ? 1.12 : 1 + Math.sin(b.walk * 2) * .05;
    g.scale(scale * (2 - stretch), scale * stretch);
    const line = Math.max(1.5, s * .07);
    g.strokeStyle = INK; g.lineWidth = line;
    // chân
    for (const side of [-1, 1]) {
      const step = Math.sin(b.walk + (side > 0 ? Math.PI : 0));
      g.fillStyle = INK; g.beginPath(); g.ellipse(side * s * .19 + fx * step * s * .14, s * .4 + fy * step * s * .1 - Math.max(0, step) * s * .1, s * .15, s * .11, 0, 0, Math.PI * 2); g.fill();
    }
    // thân
    g.fillStyle = b.shirt;
    g.beginPath(); g.roundRect(-s * .36, -s * .06, s * .72, s * .48, s * .22); g.fill(); g.stroke();
    // tay
    const flail = stunned || falling || b.z > .1 ? -s * .26 : Math.sin(b.walk) * s * .08;
    for (const side of [-1, 1]) { g.fillStyle = b.skin; g.beginPath(); g.arc(side * s * .42, s * .14 + side * flail * (stunned ? side : .5) + (b.z > .1 ? -s * .2 : 0), s * .12, 0, Math.PI * 2); g.fill(); g.stroke(); }
    // đầu to cho buồn cười
    const R = s * (b.big ? .56 : .4), hx = fx * s * .06, hy = -s * .36 - (R - s * .4); // mặt panda thì đầu phình ra cho dễ thấy
    g.fillStyle = b.skin; g.beginPath(); g.arc(hx, hy, R, 0, Math.PI * 2); g.fill(); g.stroke();
    const img = b.mask ? faceImage(b.mask) : null;
    if (img) {
      g.save(); g.beginPath(); g.arc(hx, hy, R - line / 2, 0, Math.PI * 2); g.clip();
      g.drawImage(img, hx - R * 1.1, hy - R * 1.15, R * 2.2, R * 2.2);
      g.restore();
    } else if (fy > -.6) { // quay lưng đi lên thì không thấy mặt
      const ex = hx + fx * s * .13, ey = hy + Math.max(0, fy) * s * .09 + s * .03;
      for (const side of [-1, 1]) {
        const x = ex + side * s * .14;
        if (stunned || slipping) { g.beginPath(); g.moveTo(x - s * .06, ey - s * .06); g.lineTo(x + s * .06, ey + s * .06); g.moveTo(x + s * .06, ey - s * .06); g.lineTo(x - s * .06, ey + s * .06); g.stroke(); }
        else { disc(x, ey, s * .1, '#fff'); disc(x + fx * s * .035, ey + fy * s * .035, s * .055, INK); }
      }
      g.strokeStyle = INK; g.beginPath();
      if (falling || stunned || b.z > .1) g.ellipse(ex, ey + s * .17, s * .07, s * .09, 0, 0, Math.PI * 2);
      else g.arc(ex, ey + s * .11, s * .1, .15 * Math.PI, .85 * Math.PI);
      g.stroke();
    }
    // nón
    g.fillStyle = b.hat; g.strokeStyle = INK;
    g.beginPath(); g.arc(hx, hy - R * .42, R * .72, Math.PI, Math.PI * 2); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(hx + fx * R * .45, hy - R * .42, R * .72, R * .16, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.restore();

    const top = Y0 - lift - hop - s * 1.35;
    if (stunned && !falling) for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; star(X + Math.cos(a) * s * .5, top + s * .12 + Math.sin(a) * s * .16, s * .15, '#ffe135'); }
    if (b.flags & FLAG.slow) for (let i = 0; i < 3; i++) disc(X + (i - 1) * s * .26, Y0 + s * .12 - ((t * 2 + i * .33) % 1) * s * .3, s * .08, '#6ce042');
    if (b.flags & FLAG.inv && !falling && Math.floor(t * 8) % 2) ring(X, Y0 - lift - s * .35, s * .72, 'rgb(150 225 255 / .85)', 2);
    g.globalAlpha = 1;
  }

  /** Người, vật lăn, nấm: ai đứng thấp hơn trên màn thì vẽ sau. */
  function crowd(/** @type {Scene} */ scene) {
    screen();
    const map = scene.map, theme = themeOf(map.id);
    const list = scene.bodies.map((b) => ({ at: toScreen(b.x, b.y)[1], paint: () => runner(b, scene) }));
    const shown = (/** @type {number} */ X, /** @type {number} */ Y) => X > -80 && X < W + 80 && Y > -90 && Y < H + 90;
    pokes = pokes.filter((p) => scene.clock - p.t < .45);
    for (const d of map.bumpers) {
      const [X, Y] = toScreen(d.x, d.y);
      if (!shown(X, Y)) continue;
      const hit = pokes.find((p) => Math.hypot(p.x - d.x, p.y - d.y) < d.r + 1);
      list.push({ at: Y, paint: () => bumper(g, theme.bumper, X, Y, d.r * s, hit ? 1 - (scene.clock - hit.t) / .45 : 0, scene.clock) });
    }
    for (const o of map.rollers) {
      const at = rollerAt(o, scene.tick), [X, Y] = toScreen(at.x, at.y);
      if (!shown(X, Y)) continue;
      list.push({ at: Y, paint: () => roller(g, theme.roller, X, Y - o.r * s * .3, o.r * s, /** @type {[number, number]} */ (screenDir(o.to > o.from ? Math.PI / 2 : -Math.PI / 2)), scene.clock) });
    }
    for (const item of list.sort((a, b) => a.at - b.at)) item.paint();
  }

  function star(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {string} */ color) {
    g.fillStyle = color; g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 - Math.PI / 2, k = i % 2 ? r * .45 : r;
      if (i) g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); else g.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    g.closePath(); g.fill();
  }

  /** Tên vẽ sau cùng để không bị ai che. */
  function names(/** @type {Scene} */ scene) {
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    const size = clamp(s * .42, 10, 15);
    g.font = `700 ${size}px "Be Vietnam Pro", sans-serif`;
    for (const b of scene.bodies) {
      if (b.flags & FLAG.fall) continue;
      const [X, Y] = toScreen(b.x, b.y), y = Y - Math.max(0, b.z) * s * .8 - s * 1.55;
      const text = b.flags & FLAG.gone ? `${b.name} 💤` : b.name;
      g.strokeStyle = INK; g.lineWidth = 3.5; g.strokeText(text, X, y);
      g.fillStyle = b.me ? '#ffe135' : '#fff'; g.fillText(text, X, y);
      if (b.say) bubble(b.say, X, y - size - (b.me ? 12 : 4), size);
      if (b.me && !b.say) { const k = Math.sin(scene.clock * 6) * 2; g.fillStyle = '#ffe135'; g.beginPath(); g.moveTo(X - 6, y - size - 7 + k); g.lineTo(X + 6, y - size - 7 + k); g.lineTo(X, y - size + 1 + k); g.fill(); }
    }
  }

  function bubble(/** @type {string} */ text, /** @type {number} */ X, /** @type {number} */ y, /** @type {number} */ size) {
    const w = g.measureText(text).width + 16, h = size + 10;
    g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(X - 5, y); g.lineTo(X, y + 6); g.lineTo(X + 5, y); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(X - w / 2, y - h, w, h, h / 2); g.fill(); g.stroke();
    g.fillStyle = INK; g.fillText(text, X, y - 7);
  }

  /** Vòng ngắm bom: chỗ rơi và tầm nổ. @param {number[]} aim @param {number} clock */
  function sight([x, y, r], clock) {
    screen();
    const [X, Y] = toScreen(x, y);
    g.setLineDash([9, 7]); g.lineDashOffset = -clock * 30;
    ring(X, Y, r * s, INK, 5);
    ring(X, Y, r * s, '#ffe135', 2.5);
    g.setLineDash([]);
    disc(X, Y, 6, INK); disc(X, Y, 3.5, '#ffe135');
  }

  /** Vật cản lơ lửng: thanh quay, gạch, bom. Vẽ sau người. */
  function overhead(/** @type {Scene} */ scene) {
    const v = view(), down = turned ? [-.45, 0] : [0, .45], map = scene.map, theme = themeOf(map.id);
    ground();
    g.lineCap = 'round';
    for (const b of map.bars) {
      if (b.x + b.len + 2 < v.x0 || b.x - b.len - 2 > v.x1) continue;
      const tip = barTip(b, scene.tick), main = b.low ? theme.bar.low : theme.bar.high;
      // bóng
      g.strokeStyle = 'rgb(0 0 0 / .22)'; g.lineWidth = .55;
      g.beginPath(); g.moveTo(b.x + down[0], b.y + down[1]); g.lineTo(tip.x + down[0], tip.y + down[1]); g.stroke();
      disc(tip.x + down[0], tip.y + down[1], b.head, 'rgb(0 0 0 / .22)');
      // vệt cho thấy đang quay chiều nào
      const a = Math.atan2(tip.y - b.y, tip.x - b.x);
      g.strokeStyle = 'rgb(255 255 255 / .35)'; g.lineWidth = .3;
      g.beginPath(); g.arc(b.x, b.y, b.len, a - Math.sign(b.w) * .7, a, b.w < 0); g.stroke();
      g.strokeStyle = INK; g.lineWidth = .62; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(tip.x, tip.y); g.stroke();
      g.strokeStyle = theme.bar.arm; g.lineWidth = .4; g.stroke();
      g.setLineDash([.45, .45]); g.strokeStyle = INK; g.lineCap = 'butt'; g.stroke(); g.setLineDash([]); g.lineCap = 'round';
      disc(tip.x, tip.y, b.head + .1, INK); disc(tip.x, tip.y, b.head, main); disc(tip.x - b.head * .3, tip.y - b.head * .3, b.head * .28, 'rgb(255 255 255 / .5)');
      disc(b.x, b.y, .55, INK); disc(b.x, b.y, .4, '#c9c2ff');
    }
    screen();
    for (const b of map.bricks) {
      const left = brickLeft(b, scene.tick);
      if (b.x < v.x0 || b.x > v.x1 || left >= 14) continue;
      const [X, Y] = toScreen(b.x, b.y), h = left / 14;
      g.globalAlpha = 1 - h * .4;
      drop(g, theme.drop, X, Y - h * s * 7, b.r * s * 1.2, scene.clock);
      g.globalAlpha = 1;
    }
    for (const [, x0, y0, x, y, born, at] of scene.bombs) {
      const k = clamp((scene.tick - born) / (at - born), 0, 1);
      const [X, Y] = toScreen(x0 + (x - x0) * k, y0 + (y - y0) * k), h = Math.sin(k * Math.PI) * s * 3;
      disc(X, Y, s * .24, 'rgb(0 0 0 / .3)');
      disc(X, Y - h - s * .2, s * .42, INK);
      disc(X - s * .13, Y - h - s * .34, s * .11, '#8f83ee');
      star(X + s * .26, Y - h - s * .62, s * (.18 + .06 * Math.sin(scene.clock * 40)), '#ffb02e');
    }
    // biển chỉ đường: gợi ý có lối tắt, không chỉ hết
    for (const [x, y, text] of map.signs) {
      if (x < v.x0 || x > v.x1) continue;
      const [X, Y] = toScreen(x, y);
      g.font = `700 ${clamp(s * .42, 9, 14)}px Phudu, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(text).width + 14, h = clamp(s * .8, 18, 26);
      box(X - 2, Y - s * .5, 4, s * .5, '#6b4423');
      g.fillStyle = theme.sign; g.strokeStyle = INK; g.lineWidth = 2;
      g.beginPath(); g.roundRect(X - w / 2, Y - s * .5 - h, w, h, 4); g.fill(); g.stroke();
      g.fillStyle = INK; g.fillText(text, X, Y - s * .5 - h / 2 + 1);
    }
    if (FINISH_X > v.x0 && FINISH_X < v.x1) {
      const [X, Y] = toScreen(FINISH_X + 1, turned ? 0 : -5);
      g.font = `700 ${clamp(s * 1.2, 20, 40)}px Phudu, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.strokeStyle = INK; g.lineWidth = 6; g.strokeText('ĐÍCH', X, Y - 6); g.fillStyle = '#ffe135'; g.fillText('ĐÍCH', X, Y - 6);
    }
  }

  function particles(/** @type {number} */ dt) {
    screen();
    bits = bits.filter((p) => (p.t += dt) < p.life);
    for (const p of bits) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind !== 'smoke' && p.kind !== 'text' && p.kind !== 'ring') p.vz -= 14 * dt;
      const [X, Y0] = toScreen(p.x, p.y), Y = Y0 - p.z * s, k = p.t / p.life;
      g.globalAlpha = clamp(1.6 - k * 1.6, 0, 1);
      if (p.kind === 'ring') ring(X, Y, p.size * s * (.3 + k), p.color, 4 * (1 - k) + 1);
      else if (p.kind === 'star') star(X, Y, p.size * s, p.color);
      else if (p.kind === 'smoke') disc(X, Y, p.size * s * (.6 + k), p.color);
      else if (p.kind === 'confetti') { g.save(); g.translate(X, Y); g.rotate(p.t * 9 + p.vx); box(-p.size * s / 2, -p.size * s / 4, p.size * s, p.size * s / 2, p.color); g.restore(); }
      else if (p.kind === 'text') {
        const grow = Math.min(1, p.t * 9);
        g.font = `700 ${p.size * s * (.6 + .4 * grow)}px Phudu, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        g.strokeStyle = INK; g.lineWidth = 5; g.strokeText(p.text, X, Y); g.fillStyle = p.color; g.fillText(p.text, X, Y);
      } else disc(X, Y, p.size * s * (1 - k * .5), p.color);
    }
    g.globalAlpha = 1;
  }

  /** @param {string} kind @param {number} x @param {number} y @param {number} [z] */
  function burst(kind, x, y, z = 0) {
    if (bits.length > 260) bits.splice(0, 60);
    const add = (/** @type {Partial<(typeof bits)[number]>} */ p) => bits.push({ kind: 'dot', x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life: .5, size: .12, color: '#fff', text: '', ...p });
    const spray = (/** @type {number} */ n, /** @type {number} */ speed, /** @type {Partial<(typeof bits)[number]>} */ p) => {
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rand(-.3, .3), v = rand(speed * .5, speed); add({ vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rand(1, 4), ...p }); }
    };
    if (kind === 'dust') spray(6, 2.4, { color: '#ffffffaa', size: .14, life: .35 });
    else if (kind === 'hit') { spray(7, 6, { kind: 'star', color: '#ffe135', size: .26, life: .55, z: .8 }); add({ kind: 'ring', color: '#fff', size: 1.4, life: .3, z: .5 }); }
    else if (kind === 'splash') { add({ kind: 'ring', color: '#8fd8ff', size: 1.6, life: .6 }); spray(9, 3.5, { color: '#8fd8ff', size: .16 }); }
    else if (kind === 'boom') {
      add({ kind: 'ring', color: '#ffe135', size: BOMB_REACH, life: .4 });
      spray(14, 9, { color: '#ffb02e', size: .34, life: .5 }); spray(9, 5, { color: '#ff3d5e', size: .3 });
      spray(10, 2.5, { kind: 'smoke', color: '#5a4a78', size: .6, life: .9, vz: 1.5 });
    } else if (kind === 'slime') spray(12, 4, { color: '#8cf05a', size: .2, life: .6 });
    else if (kind === 'sparkle') spray(9, 3.5, { kind: 'star', color: '#fff2a8', size: .18, life: .5, z: .6 });
    else if (kind === 'confetti') for (let i = 0; i < 46; i++) add({ kind: 'confetti', color: ['#ff3d81', '#4ecdc4', '#ffe135', '#b794f6', '#8bd17c'][i % 5], x: x + rand(-1, 1), y: y + rand(-1, 1), z: rand(1, 3), vx: rand(-4, 4), vy: rand(-4, 4), vz: rand(3, 9), size: .34, life: rand(1, 1.8) });
    else if (kind === 'puff') spray(8, 2, { kind: 'smoke', color: '#ffffffbb', size: .32, life: .5, vz: .8 });
  }

  /** Chữ truyện tranh bay lên trên sân. */
  function say(/** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y, color = '#ffe135') {
    bits.push({ kind: 'text', x, y, z: 2.2, vx: 0, vy: 0, vz: 1.4, t: 0, life: .9, size: 1.1, color, text });
  }

  return {
    resize,
    burst,
    say,
    shake: (/** @type {number} */ k) => { shaking = Math.max(shaking, k); },
    reset: () => { bits = []; shaking = 0; pokes = []; landed.clear(); },
    /** Cho nấm hay người tuyết ở (x, y) lắc một cái. @param {number} x @param {number} y @param {number} clock */
    poke: (x, y, clock) => { pokes.push({ x, y, t: clock }); },
    toScreen,
    turned: () => turned,
    /** Ống kính bám theo điểm (x, y). @param {number} x @param {number} y @param {number} dt @param {boolean} [snap] */
    follow(x, y, dt, snap) {
      const k = snap ? 1 : 1 - Math.exp(-dt * 7);
      // màn đủ rộng thì gần như không kéo dọc, đường đua hẹp ngang
      cam.x += (x - cam.x) * k;
      cam.y += (clamp(y, -3, 5) - cam.y) * k * .8;
    },
    center: () => cam,
    /** @param {Scene} scene @param {number} dt */
    frame(scene, dt) {
      shaking = Math.max(0, shaking - dt * 2.4);
      const ox = cam.x, oy = cam.y;
      cam.x += Math.sin(scene.clock * 61) * shaking * .25; cam.y += Math.cos(scene.clock * 47) * shaking * .25;
      surroundings(scene);
      floors(scene);
      things(scene);
      if (scene.aim) sight(scene.aim, scene.clock);
      crowd(scene);
      overhead(scene);
      screen();
      names(scene);
      particles(dt);
      weather(g, scene.map.id, W, H, scene.clock);
      cam.x = ox; cam.y = oy;
    },
  };
}

/** Làm tối một màu #rrggbb. @param {string} hex @param {number} k */
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${Math.round((n >> 16) * k)} ${Math.round((n >> 8 & 255) * k)} ${Math.round((n & 255) * k)})`;
}

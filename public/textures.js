// Vẽ toàn bộ texture bằng canvas: không cần file ảnh.
import * as THREE from 'three';
import { rankOf, suitOf } from '/shared/rules.js';

const INK = ['#1d1b22', '#1d1b22', '#c3281e', '#c3281e'];
const SUIT_PATHS = [
  'M0-50C10-28 44-12 44 14C44 38 14 42 5 24C6 38 12 46 18 50H-18C-12 46-6 38-5 24C-14 42-44 38-44 14C-44-12-10-28 0-50Z',
  'M0-50A21 21 0 0 1 17-16A21 21 0 1 1 5 18C6 36 12 46 18 50H-18C-12 46-6 36-5 18A21 21 0 1 1-17-16A21 21 0 0 1 0-50Z',
  'M0 50C-14 26-48 6-48-20C-48-52-10-54 0-26C10-54 48-52 48-20C48 6 14 26 0 50Z',
  'M0-52C10-30 24-12 38 0C24 12 10 30 0 52C-10 30-24 12-38 0C-24-12-10-30 0-52Z',
].map((d) => new Path2D(d));

const W = 320, H = 448;
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function toTexture(c, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
function suit(g, s, x, y, size, flip = false) {
  g.save();
  g.translate(x, y);
  g.scale(size / 100, (flip ? -1 : 1) * size / 100);
  g.fillStyle = INK[s];
  g.fill(SUIT_PATHS[s]);
  g.restore();
}
function cardBase(color) {
  const [c, g] = canvas(W, H);
  g.beginPath();
  g.roundRect(1, 1, W - 2, H - 2, 24);
  g.clip();
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
  return [c, g];
}

const L = 0.3, R = 0.7, M = 0.5;
const PIPS = {
  1: [[M, M]],
  2: [[M, .18], [M, .82]],
  3: [[M, .18], [M, M], [M, .82]],
  4: [[L, .18], [R, .18], [L, .82], [R, .82]],
  5: [[L, .18], [R, .18], [M, M], [L, .82], [R, .82]],
  6: [[L, .18], [R, .18], [L, M], [R, M], [L, .82], [R, .82]],
  7: [[L, .18], [R, .18], [M, .34], [L, M], [R, M], [L, .82], [R, .82]],
  8: [[L, .18], [R, .18], [M, .34], [L, M], [R, M], [M, .66], [L, .82], [R, .82]],
  9: [[L, .18], [R, .18], [L, .393], [R, .393], [M, M], [L, .607], [R, .607], [L, .82], [R, .82]],
  10: [[L, .18], [R, .18], [M, .287], [L, .393], [R, .393], [L, .607], [R, .607], [M, .713], [L, .82], [R, .82]],
};

const LETTERS = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
const faces = new Map();
export function faceTexture(card) {
  if (!faces.has(card)) faces.set(card, drawFace(card));
  return faces.get(card);
}
const masks = new Map();
function mask(kind) {
  if (!masks.has(kind)) {
    const S = 320, [icon, pen] = canvas(S, S), [round, g] = canvas(S, S), texture = toTexture(round), img = new Image();
    img.onload = () => {
      pen.drawImage(img, 0, 0, S, S);
      // mặt đeo lên đầu: ảnh phóng gần kín hình tròn, góc hụt lấp bằng màu lông trên trán, mép mờ dần vào da
      const [r, gr, b] = pen.getImageData(S * .4, S * .16, 1, 1).data, D = S * 1.11;
      g.fillStyle = `rgb(${r} ${gr} ${b})`;
      g.fillRect(0, 0, S, S);
      g.drawImage(img, (S - D) / 2, (S - D) / 2 - S * .05, D, D); // nhích lên cho miệng khỏi sát cằm
      const rim = g.createRadialGradient(S / 2, S / 2, S * .465, S / 2, S / 2, S * .497);
      rim.addColorStop(0, '#000'); rim.addColorStop(1, 'transparent');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = rim;
      g.fillRect(0, 0, S, S);
      texture.needsUpdate = true;
    };
    img.src = `/masks/${kind}.webp?v=2`; // thay ảnh cùng tên thì tăng số này: trình duyệt giữ ảnh cũ cả ngày
    masks.set(kind, { icon, texture });
  }
  return masks.get(kind);
}
/** Mặt emoji đã bo tròn theo đầu nhân vật, dùng chung cho mọi người. */
export const maskTexture = (kind) => mask(kind).texture;
/** Nguyên cái đầu, để đặt lên nút chọn. */
export const maskIcon = (kind) => mask(kind).icon;
function drawFace(card) {
  const r = rankOf(card), s = suitOf(card);
  const [c, g] = cardBase('#fdf8ec');
  for (const [x, y] of PIPS[r] || []) suit(g, s, x * W, y * H, r === 1 ? 150 : 72, y > .5);
  if (r > 10) {
    // J Q K: khung thếp vàng, chữ lớn trên nền sơn mài
    g.fillStyle = s > 1 ? '#7c1b16' : '#12313a';
    g.beginPath(); g.roundRect(68, 62, W - 136, H - 124, 16); g.fill();
    g.strokeStyle = '#d99e3c'; g.lineWidth = 5; g.stroke();
    g.lineWidth = 2; g.beginPath(); g.roundRect(80, 74, W - 160, H - 148, 9); g.stroke();
    star(g, W / 2, H / 2, 14, 84, 58, 'rgba(226,171,72,.28)');
    g.fillStyle = '#f0bf64'; g.textAlign = 'center';
    g.font = '700 150px Phudu, "Be Vietnam Pro", sans-serif';
    g.fillText(LETTERS[r], W / 2, H / 2 + 52);
  }
  for (const turn of [0, Math.PI]) {
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(turn);
    g.translate(-W / 2, -H / 2);
    g.fillStyle = INK[s];
    g.font = '700 58px Phudu, "Be Vietnam Pro", sans-serif';
    g.textAlign = 'center';
    g.fillText(LETTERS[r] || r, 36, 60, 54);
    suit(g, s, 36, 88, 36);
    g.restore();
  }
  return toTexture(c);
}

export function backTexture() {
  const [c, g] = cardBase('#f6ead0');
  g.fillStyle = '#7c1b16';
  g.beginPath(); g.roundRect(14, 14, W - 28, H - 28, 14); g.fill(); g.clip();
  // vảy rồng
  g.lineWidth = 2.5;
  for (let y = -1; y < 18; y++) for (let x = -1; x < 9; x++) {
    const cx = x * 40 + (y % 2 ? 20 : 0), cy = y * 28;
    for (const [rad, a] of [[20, .75], [12, .4]]) {
      g.strokeStyle = `rgba(226,171,72,${a})`;
      g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI); g.stroke();
    }
  }
  g.fillStyle = '#7c1b16'; g.strokeStyle = '#e2ab48'; g.lineWidth = 5;
  g.beginPath(); g.arc(W / 2, H / 2, 62, 0, 7); g.fill(); g.stroke();
  star(g, W / 2, H / 2, 14, 50, 17, '#e2ab48');
  return toTexture(c);
}

function star(g, x, y, n, r1, r2, color) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2, r = i % 2 ? r2 : r1;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.fill();
}

const BIRD = new Path2D('M-60 4C-40 0-28-6-16-4C-10-22 6-34 26-38C18-26 14-16 14-4L30-2C38-14 46-12 50-6L82 2L50 4C40 12 20 12 6 10L-22 12L-60 18L-40 9Z');

/** Mặt bàn sơn mài, hoa văn trống đồng Đông Sơn thếp vàng. */
export function drumTexture() {
  const S = 2048, m = S / 2;
  const [c, g] = canvas(S, S);
  const bg = g.createRadialGradient(m, m, 100, m, m, m);
  bg.addColorStop(0, '#6a1a15'); bg.addColorStop(.7, '#4a100e'); bg.addColorStop(1, '#2c0908');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  const gold = (a) => `rgba(222,166,70,${a})`;
  const ring = (r, w = 4, a = .7) => { g.strokeStyle = gold(a); g.lineWidth = w; g.beginPath(); g.arc(m, m, r, 0, 7); g.stroke(); };
  const around = (n, r, fn) => {
    for (let i = 0; i < n; i++) {
      g.save(); g.translate(m, m); g.rotate((i / n) * Math.PI * 2); g.translate(0, -r); fn(i); g.restore();
    }
  };
  star(g, m, m, 14, 200, 66, gold(.85));
  [222, 234, 300, 312].forEach((r) => ring(r));
  around(44, 267, () => { g.strokeStyle = gold(.65); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.stroke(); g.fillStyle = gold(.65); g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); });
  [380, 392].forEach((r) => ring(r));
  around(72, 346, () => { g.strokeStyle = gold(.5); g.lineWidth = 4; g.beginPath(); g.moveTo(-14, 22); g.lineTo(0, -22); g.lineTo(14, 22); g.stroke(); });
  around(14, 505, () => { g.fillStyle = gold(.55); g.scale(1.25, 1.25); g.fill(BIRD); });
  [615, 627].forEach((r) => ring(r, 4, .55));
  [880, 892, 960].forEach((r) => ring(r, 5, .6));
  around(100, 926, () => { g.strokeStyle = gold(.5); g.lineWidth = 4; g.beginPath(); g.moveTo(-28, 20); g.lineTo(0, -20); g.lineTo(28, 20); g.stroke(); });
  // vụn vàng li ti của sơn mài
  for (let i = 0; i < 1600; i++) { g.fillStyle = gold(Math.random() * .3); g.fillRect(Math.random() * S, Math.random() * S, 3, 3); }
  return toTexture(c, 16);
}

/** Tờ tiền cách điệu: màu gợi mệnh giá Việt Nam, hoa văn riêng của game. */
const NOTE = { 500000: ['#4fa3b8', '#0e3f4e'], 200000: ['#c9876b', '#5a2415'], 100000: ['#7fb27a', '#1f4a26'], 50000: ['#d98fa6', '#6b2038'], 20000: ['#7ea3d6', '#1d3a6b'], 10000: ['#c9b45e', '#4f4212'] };
export function noteTexture(value) {
  const [light, dark] = NOTE[value];
  const [c, g] = canvas(384, 180);
  g.fillStyle = light; g.fillRect(0, 0, 384, 180);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, 384, 10); g.fillRect(0, 170, 384, 10);
  g.strokeStyle = dark; g.lineWidth = 3; g.strokeRect(12, 16, 360, 148);
  star(g, 76, 90, 14, 46, 18, dark);
  g.globalAlpha = .35; g.lineWidth = 2;
  for (const r of [54, 62]) { g.beginPath(); g.arc(76, 90, r, 0, 7); g.stroke(); }
  g.globalAlpha = 1; g.fillStyle = dark; g.textAlign = 'center';
  g.font = '700 92px Phudu, "Be Vietnam Pro", sans-serif';
  g.fillText(`${value / 1000}K`, 248, 122, 220);
  return toTexture(c);
}

export function floorTexture() {
  const S = 1024, B = 128;
  const [c, g] = canvas(S, S);
  const any = (a, b) => a + Math.random() * (b - a);
  g.fillStyle = '#1b1412'; g.fillRect(0, 0, S, S); // sân lát gạch Bát Tràng, 8x8 viên rồi mới lặp
  for (let y = 0; y < S; y += B) for (let x = 0; x < S; x += B) {
    const hue = any(9, 21), sat = any(30, 44), lum = any(19, 27);
    g.fillStyle = `hsl(${hue} ${sat}% ${lum}%)`;
    g.beginPath(); g.roundRect(x + 3, y + 3, B - 6, B - 6, 7); g.fill();
    // mép trên bắt sáng, mép dưới khuất: viên gạch có độ dày
    g.fillStyle = 'rgba(255,215,170,.13)'; g.fillRect(x + 7, y + 4, B - 14, 3); g.fillRect(x + 4, y + 7, 3, B - 14);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 7, y + B - 7, B - 14, 3); g.fillRect(x + B - 7, y + 7, 3, B - 14);
    for (let i = 0; i < 70; i++) { // gạch nung lốm đốm
      g.fillStyle = Math.random() < .5 ? `rgba(0,0,0,${any(.08, .22)})` : `rgba(255,200,150,${any(.04, .12)})`;
      g.beginPath(); g.arc(x + any(8, B - 8), y + any(8, B - 8), any(.8, 3), 0, 7); g.fill();
    }
    if (Math.random() < .14) { // viên nứt
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
      let px = x + any(20, B - 20), py = y + 4;
      g.beginPath(); g.moveTo(px, py);
      while (py < y + any(50, B - 10)) { px += any(-12, 12); py += any(8, 18); g.lineTo(px, py); }
      g.stroke();
    }
  }
  for (let i = 0; i < 220; i++) { // rêu trong mạch
    const along = any(0, S), line = Math.floor(any(0, 8)) * B, flip = Math.random() < .5;
    g.fillStyle = `rgba(78,110,52,${any(.25, .6)})`;
    g.beginPath(); g.arc(flip ? along : line, flip ? line : along, any(2, 5), 0, 7); g.fill();
  }
  const t = toTexture(c, 16);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 8);
  return t;
}

/** Vệt tối tròn mờ viền, đặt dưới chân người cho khỏi trông như lơ lửng. */
export function blobTexture() {
  const [c, g] = canvas(128, 128);
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(.55, 'rgba(0,0,0,.4)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return toTexture(c);
}

export function glowTexture() {
  const [c, g] = canvas(128, 128);
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,170,80,.55)'); r.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return toTexture(c);
}

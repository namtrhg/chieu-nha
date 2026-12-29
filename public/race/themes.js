// Mỗi đường đua một bộ mặt: nền dưới vực, cảnh hai bên, vật cản đội lốt gì, thời tiết.
// Tất cả chỉ để nhìn; va chạm nằm ở shared/race, nên hình ở đây phải khớp đúng bán kính bên đó.

/** @typedef {CanvasRenderingContext2D} G */
/** @typedef {import('/shared/race/track.js').Track} Track */

const INK = '#1a0f33';
const TAU = Math.PI * 2;

export const THEMES = {
  pho: {
    sky: ['#2b1b5e', '#110a2b'], texture: 'road',
    wall: ['#1f1850', '#5446b8', '#8f83ee'],
    tile: { side: '#a13d63', a: '#ff8fab', b: '#ffa7bd', crack: '#ff6b8b' },
    bar: { arm: '#ffe135', low: '#ff3d81', high: '#8b46e8' },
    slider: ['#7a1030', '#ff3d5e'],
    mover: { side: '#9c6b12', top: '#ffe066', boat: false },
    roller: 'bike', drop: 'brick', bumper: 'mushroom', props: ['house', 'lamp', 'car', 'tree', 'house'], sign: '#c98b4a',
  },
  cho: {
    sky: ['#17808f', '#0a3f57'], texture: 'plank',
    wall: ['#5c3317', '#a8642f', '#ffd9a0'],
    tile: { side: '#1f6b3a', a: '#63c46a', b: '#7ed17a', crack: '#b8d957' },
    bar: { arm: '#ffd9a0', low: '#e8552f', high: '#2f9e7a' },
    slider: ['#7a1030', '#ff6a3d'],
    mover: { side: '#4a2410', top: '#b5713a', boat: true },
    roller: 'barrel', drop: 'melon', bumper: 'mushroom', props: ['lotus', 'boat', 'duck', 'lotus', 'fish'], sign: '#e0a85e',
  },
  tuyet: {
    sky: ['#31508f', '#0f1c45'], texture: 'snow',
    wall: ['#4a6fa8', '#9cc4ee', '#ffffff'],
    tile: { side: '#3a6ea8', a: '#bfe3ff', b: '#d6eeff', crack: '#8fc4ee' },
    bar: { arm: '#ffffff', low: '#ff4d6d', high: '#4361ee' },
    slider: ['#2b4a7f', '#7fc8f8'],
    mover: { side: '#4a6fa8', top: '#cfe8ff', boat: false },
    roller: 'snowball', drop: 'icicle', bumper: 'snowman', props: ['pine', 'pine', 'penguin', 'rock', 'pine'], sign: '#d9ecff',
  },
  hoicho: {
    sky: ['#5a1466', '#1d0833'], texture: 'stripe',
    wall: ['#7a0f3f', '#ff3d81', '#ffe135'],
    tile: { side: '#8a2a8f', a: '#e26ad8', b: '#f08ae8', crack: '#ffb02e' },
    bar: { arm: '#4ecdc4', low: '#ffb02e', high: '#ff3d81' },
    slider: ['#5a1466', '#b44ee0'],
    mover: { side: '#0d6e68', top: '#4ecdc4', boat: false },
    roller: 'ball', drop: 'balloon', bumper: 'mushroom', props: ['tent', 'balloons', 'wheel', 'balloons', 'tent'], sign: '#ffe135',
  },
};

/** @param {string} id */
export const themeOf = (id) => THEMES[/** @type {keyof typeof THEMES} */ (id)] ?? THEMES.pho;

/** Số "ngẫu nhiên" cố định theo chỗ, để cảnh không nhảy lung tung giữa các khung hình. */
const noise = (/** @type {number} */ a, /** @type {number} */ b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Rải cảnh vào những khoảng không, chừa xa sàn, tường và lối vật lăn để không ai tưởng là đứng được. @param {Track} map */
export function scenery(map) {
  const props = themeOf(map.id).props;
  const solid = [
    ...map.floors.map((r) => [r[0], r[1], r[2], r[3]]), ...map.tiles, ...map.walls,
    ...map.movers.map((m) => [m.x - m.amp - m.w / 2, m.y0, m.x + m.amp + m.w / 2, m.y1]),
  ];
  const list = /** @type {{ x: number, y: number, kind: string, seed: number }[]} */ ([]);
  for (let col = -2; col < 58; col++) {
    for (let row = -4; row < 6; row++) {
      const seed = noise(col, row);
      if (seed > .62) continue;
      const x = col * 3.8 + noise(row, col) * 2, y = row * 3.4 + noise(col + 7, row) * 1.6;
      if (solid.some((r) => x > r[0] - 1.7 && x < r[2] + 1.7 && y > r[1] - 1.7 && y < r[3] + 2)) continue;
      if (map.rollers.some((o) => Math.abs(x - o.x) < 1.8)) continue;
      list.push({ x, y, kind: props[Math.floor(noise(col, row + 9) * props.length)], seed });
    }
  }
  return list;
}

const disc = (/** @type {G} */ g, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {string} */ fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); };
const oval = (/** @type {G} */ g, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {string} */ fill, /** @type {number} */ a = 0) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), a, 0, TAU); g.fill(); };
const poly = (/** @type {G} */ g, /** @type {number[][]} */ pts, /** @type {string} */ fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const rbox = (/** @type {G} */ g, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ r, /** @type {string} */ fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const eyes = (/** @type {G} */ g, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ u) => { for (const k of [-1, 1]) { disc(g, x + k * u * .14, y, u * .09, '#fff'); disc(g, x + k * u * .14, y, u * .045, INK); } };

/** Một món cảnh, vẽ trên màn (u là số pixel của một đơn vị sân). */
export function prop(/** @type {G} */ g, /** @type {string} */ kind, /** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ u, /** @type {number} */ t, /** @type {number} */ seed) {
  const sway = Math.sin(t * 2 + seed * 40);
  if (kind === 'house') {
    const w = u * (1.6 + seed), h = u * (1.3 + seed * .8);
    rbox(g, X - w / 2, Y - h / 2 + u * .35, w, h, u * .1, '#0d0724');
    rbox(g, X - w / 2, Y - h / 2, w, h, u * .1, ['#3d2b72', '#5a2f6e', '#2f3f78'][Math.floor(seed * 9) % 3]);
    for (let i = 0; i < 6; i++) {
      const lit = noise(seed * 100, i + Math.floor(t * .3 + seed * 7)) > .45;
      g.fillStyle = lit ? '#ffd86b' : '#22164a';
      g.fillRect(X - w * .36 + (i % 3) * w * .28, Y - h * .26 + Math.floor(i / 3) * h * .34, w * .16, h * .18);
    }
  } else if (kind === 'lamp') {
    disc(g, X, Y, u * (1.05 + sway * .05), 'rgb(255 214 107 / .13)');
    disc(g, X, Y, u * .55, 'rgb(255 214 107 / .22)');
    disc(g, X, Y, u * .2, '#ffe9a8');
  } else if (kind === 'car') {
    const drift = ((t * (1.4 + seed) + seed * 30) % 6 - 3) * u * .5, x = X + drift;
    rbox(g, x - u * .7, Y - u * .35, u * 1.4, u * .7, u * .22, ['#e8455f', '#ffb02e', '#4ecdc4', '#b794f6'][Math.floor(seed * 13) % 4]);
    rbox(g, x - u * .2, Y - u * .26, u * .5, u * .52, u * .12, '#1b2a55');
    for (const k of [-1, 1]) disc(g, x + u * .7, Y + k * u * .22, u * .09, '#fff6c2');
  } else if (kind === 'tree') {
    for (const [dx, dy, r, c] of [[0, .3, .7, '#0f2b33'], [-.3, 0, .5, '#245c52'], [.35, .05, .45, '#2d6f5c'], [0, -.3, .5, '#368266']]) disc(g, X + /** @type {number} */ (dx) * u + sway * u * .04, Y + /** @type {number} */ (dy) * u, /** @type {number} */ (r) * u, /** @type {string} */ (c));
  } else if (kind === 'lotus') {
    for (let i = 0; i < 3; i++) {
      const x = X + (noise(seed * 50, i) - .5) * u * 2.2 + sway * u * .06, y = Y + (noise(i, seed * 50) - .5) * u * 1.6;
      g.fillStyle = '#2f9e62'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, u * (.3 + i * .08), .5, TAU); g.fill();
    }
    disc(g, X, Y, u * .18, '#ff8fc7'); disc(g, X, Y, u * .07, '#ffe135');
  } else if (kind === 'boat') {
    const y = Y + sway * u * .08;
    oval(g, X, y + u * .2, u * 1.15, u * .5, 'rgb(0 0 0 / .2)');
    poly(g, [[X - u * 1.2, y], [X - u * .6, y - u * .42], [X + u * .6, y - u * .42], [X + u * 1.2, y], [X + u * .6, y + u * .42], [X - u * .6, y + u * .42]], '#8b4f27');
    for (const [dx, c] of [[-.55, '#ff7a45'], [-.2, '#ffd166'], [-.5, '#8bd17c']]) disc(g, X + /** @type {number} */ (dx) * u, y + (/** @type {number} */ (dx) + .38) * u, u * .17, /** @type {string} */ (c));
    // cô bán hàng đội nón lá, lâu lâu vẫy tay
    disc(g, X + u * .42, y, u * .38, '#f3dca0'); disc(g, X + u * .42, y, u * .1, '#c9a86a');
    disc(g, X + u * .86, y - u * (.2 + Math.max(0, sway) * .25), u * .11, '#f1c7a5');
  } else if (kind === 'duck') {
    const x = X + Math.sin(t * .7 + seed * 20) * u * .9, left = Math.cos(t * .7 + seed * 20) < 0 ? -1 : 1;
    oval(g, x, Y + u * .15, u * .5, u * .16, 'rgb(255 255 255 / .18)');
    oval(g, x, Y, u * .34, u * .23, '#fff'); disc(g, x + left * u * .26, Y - u * .22, u * .17, '#fff');
    poly(g, [[x + left * u * .4, Y - u * .26], [x + left * u * .62, Y - u * .19], [x + left * u * .4, Y - u * .15]], '#ff9f1c');
    disc(g, x + left * u * .3, Y - u * .26, u * .035, INK);
  } else if (kind === 'fish') {
    const k = (t * .45 + seed * 5) % 1, jump = k < .35 ? Math.sin(k / .35 * Math.PI) : 0;
    g.strokeStyle = `rgb(255 255 255 / ${.35 * (1 - k)})`; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y, u * (.3 + k), u * (.15 + k * .5), 0, 0, TAU); g.stroke();
    if (jump > 0) {
      const y = Y - jump * u * 1.3;
      oval(g, X, y, u * .2, u * .36, '#ff9f45');
      poly(g, [[X, y + u * .3], [X - u * .2, y + u * .55], [X + u * .2, y + u * .55]], '#ff7a1a');
      disc(g, X + u * .07, y - u * .14, u * .045, INK);
    }
  } else if (kind === 'pine') {
    oval(g, X, Y + u * .6, u * .8, u * .25, 'rgb(0 0 0 / .25)');
    for (let i = 0; i < 3; i++) {
      const y = Y + u * (.55 - i * .48), w = u * (.85 - i * .2), x = X + sway * u * .03 * i;
      poly(g, [[x - w, y], [x, y - u * .8], [x + w, y]], ['#14505a', '#1c6468', '#257a76'][i]);
      poly(g, [[x - w * .42, y - u * .46], [x, y - u * .8], [x + w * .42, y - u * .46], [x, y - u * .54]], '#eef7ff');
    }
  } else if (kind === 'rock') {
    oval(g, X, Y + u * .15, u * .9, u * .5, '#5a6f9c'); oval(g, X - u * .1, Y - u * .05, u * .7, u * .32, '#eaf4ff');
  } else if (kind === 'penguin') {
    const hop = Math.abs(Math.sin(t * 4 + seed * 30)) * u * .18, x = X + Math.sin(t * .5 + seed * 20) * u * .7, y = Y - hop;
    oval(g, x, Y + u * .42, u * .3, u * .1, 'rgb(0 0 0 / .25)');
    oval(g, x, y, u * .32, u * .44, INK); oval(g, x, y + u * .06, u * .21, u * .32, '#fff');
    for (const k of [-1, 1]) oval(g, x + k * u * .34, y - u * .02 - hop, u * .08, u * .22, INK, k * (.5 + sway * .4));
    eyes(g, x, y - u * .22, u);
    poly(g, [[x - u * .09, y - u * .1], [x + u * .09, y - u * .1], [x, y + u * .02]], '#ff9f1c');
  } else if (kind === 'tent') {
    const R = u * (1 + seed * .5);
    disc(g, X, Y + u * .3, R, 'rgb(0 0 0 / .3)');
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#fff0f6' : (seed > .3 ? '#ff3d81' : '#3db8ff'); g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, R, i / 10 * TAU, (i + 1) / 10 * TAU); g.fill(); }
    disc(g, X, Y, u * .2, '#ffe135');
  } else if (kind === 'balloons') {
    for (let i = 0; i < 3; i++) {
      const x = X + (i - 1) * u * .45 + Math.sin(t * 1.3 + i * 2 + seed * 9) * u * .14, y = Y - (i % 2) * u * .35 + Math.cos(t * 1.7 + i) * u * .1;
      g.strokeStyle = 'rgb(255 255 255 / .35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y + u * .9); g.stroke();
      oval(g, x, y, u * .3, u * .36, ['#ff5d8f', '#ffe135', '#4ecdc4', '#b794f6'][(i + Math.floor(seed * 11)) % 4]);
      disc(g, x - u * .09, y - u * .12, u * .07, 'rgb(255 255 255 / .7)');
    }
  } else if (kind === 'wheel') {
    const R = u * 1.25, a0 = t * .6 + seed * 9;
    g.strokeStyle = '#8f83ee'; g.lineWidth = u * .1; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = a0 + i / 8 * TAU, x = X + Math.cos(a) * R, y = Y + Math.sin(a) * R;
      g.lineWidth = u * .05; g.beginPath(); g.moveTo(X, Y); g.lineTo(x, y); g.stroke();
      disc(g, x, y, u * .22, ['#ff5d8f', '#ffe135', '#4ecdc4', '#ffb02e'][i % 4]);
    }
    disc(g, X, Y, u * .18, '#fff');
  }
}

/** Nền dưới vực. off là độ trôi theo ống kính (pixel), chậm hơn sân cho thấy sâu. */
export function backdrop(/** @type {G} */ g, /** @type {string} */ id, /** @type {number} */ W, /** @type {number} */ H, /** @type {number} */ off, /** @type {number} */ t, /** @type {boolean} */ turned) {
  const theme = themeOf(id);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, theme.sky[0]); sky.addColorStop(1, theme.sky[1]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const span = (turned ? H : W) + 160;
  /** Điểm thứ i trôi theo hướng chạy. @param {number} i @param {number} [speed] @returns {[number, number]} */
  const at = (i, speed = 1) => {
    const along = ((i * 137.5 - off * speed * (turned ? -1 : 1)) % span + span) % span - 80;
    const across = (i * 89.3) % (turned ? W : H);
    return turned ? [across, along] : [along, across];
  };
  if (id === 'cho') {
    g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const [x, y] = at(i, i % 3 ? 1 : .7), w = 10 + (i % 5) * 4, k = Math.sin(t * 1.5 + i);
      g.strokeStyle = `rgb(190 245 255 / ${.12 + .1 * k})`;
      g.beginPath(); g.moveTo(x - w, y + k * 3); g.quadraticCurveTo(x, y - 6 + k * 3, x + w, y + k * 3); g.stroke();
    }
  } else if (id === 'tuyet') {
    for (let i = 0; i < 26; i++) {
      const [x, y] = at(i, .5), r = 30 + (i % 4) * 18;
      poly(g, [[x - r, y + r * .6], [x, y - r * .7], [x + r, y + r * .6]], '#ffffff12');
      poly(g, [[x - r * .35, y - r * .25], [x, y - r * .7], [x + r * .35, y - r * .25], [x, y - r * .1]], '#ffffff22');
    }
  } else if (id === 'hoicho') {
    const cx = W / 2, cy = H / 2, R = Math.hypot(W, H);
    g.fillStyle = 'rgb(255 255 255 / .045)';
    for (let i = 0; i < 12; i++) { const a = t * .12 + i / 12 * TAU; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, a + TAU / 24); g.fill(); }
    for (let i = 0; i < 50; i++) {
      const [x, y] = at(i), on = Math.floor(t * 3 + i * .7) % 3 === 0;
      const c = ['#ffe135', '#ff5d8f', '#4ecdc4', '#ffffff'][i % 4];
      g.globalAlpha = on ? .9 : .22; disc(g, x, y, 2.5 + (i % 3), c);
      if (on) { g.globalAlpha = .18; disc(g, x, y, 11, c); }
    }
    g.globalAlpha = 1;
  } else {
    // phố đêm: vệt đèn xe chạy dưới xa
    for (let i = 0; i < 36; i++) {
      const [x, y] = at(i, .6), run = ((t * (40 + (i % 5) * 18) + i * 60) % 90) - 45, red = i % 2;
      const dx = turned ? 0 : run, dy = turned ? run : 0;
      g.strokeStyle = red ? '#ff5d8f30' : '#ffe13530'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + (turned ? 0 : 18), y + dy + (turned ? 18 : 0)); g.stroke();
      disc(g, x, y, 2 + (i % 4) * 2, ['#ff5d8f1c', '#4ecdc41c', '#ffd1661c', '#b794f61c'][i % 4]);
    }
  }
}

/** Tuyết rơi, giấy bay... phủ trên cùng, mỏng thôi để khỏi che đường. */
export function weather(/** @type {G} */ g, /** @type {string} */ id, /** @type {number} */ W, /** @type {number} */ H, /** @type {number} */ t) {
  if (id !== 'tuyet' && id !== 'hoicho') return;
  const n = id === 'tuyet' ? 70 : 26;
  for (let i = 0; i < n; i++) {
    const speed = 30 + (i % 7) * 9;
    const x = ((i * 97.3 + Math.sin(t * 1.4 + i) * 22 + (id === 'tuyet' ? t * 14 : 0)) % W + W) % W;
    const y = (i * 61.7 + t * speed) % (H + 20) - 10;
    if (id === 'tuyet') { g.globalAlpha = .75; disc(g, x, y, 1.2 + (i % 4) * .7, '#fff'); }
    else {
      g.globalAlpha = .6; g.save(); g.translate(x, y); g.rotate(t * 3 + i);
      g.fillStyle = ['#ffe135', '#ff5d8f', '#4ecdc4', '#b794f6'][i % 4]; g.fillRect(-4, -2, 8, 4); g.restore();
    }
  }
  g.globalAlpha = 1;
}

/** Thứ chạy ngang đường. r là bán kính va chạm tính ra pixel, dir là hướng nó đang đi trên màn. */
export function roller(/** @type {G} */ g, /** @type {string} */ kind, /** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ r, /** @type {[number, number]} */ dir, /** @type {number} */ t) {
  const [dx, dy] = dir, line = Math.max(1.5, r * .12);
  oval(g, X, Y + r * .55, r * .95, r * .4, 'rgb(0 0 0 / .3)');
  g.strokeStyle = INK; g.lineWidth = line;
  if (kind === 'bike') {
    g.save(); g.translate(X, Y); g.rotate(Math.atan2(dy, dx));
    for (const k of [-1, 1]) oval(g, k * r * .95, 0, r * .48, r * .28, INK);
    rbox(g, -r * .95, -r * .36, r * 1.8, r * .72, r * .3, '#ff3d5e'); g.stroke();
    rbox(g, r * .55, -r * .75, r * .18, r * 1.5, r * .08, INK);
    disc(g, r * 1.1, 0, r * .18, '#fff6c2');
    g.restore();
    // anh xe ôm vội vàng
    disc(g, X, Y - r * .5, r * .5, '#f1c7a5'); g.beginPath(); g.arc(X, Y - r * .5, r * .5, 0, TAU); g.stroke();
    g.fillStyle = '#ffe135'; g.beginPath(); g.arc(X, Y - r * .62, r * .52, Math.PI, TAU); g.closePath(); g.fill(); g.stroke();
    eyes(g, X, Y - r * .46, r * 1.2);
    for (let i = 1; i <= 3; i++) disc(g, X - dx * r * (1.2 + i * .55), Y - dy * r * (1.2 + i * .55) + Math.sin(t * 20 + i) * 2, r * (.3 - i * .06), 'rgb(220 215 245 / .45)');
    return;
  }
  const spin = t * 7 * (dy < 0 || dx < 0 ? -1 : 1);
  if (kind === 'barrel') {
    disc(g, X, Y, r, '#b0672f'); g.stroke();
    g.save(); g.beginPath(); g.arc(X, Y, r, 0, TAU); g.clip();
    g.strokeStyle = '#6b3a14'; g.lineWidth = line;
    for (let i = -2; i <= 2; i++) { const y = Y + ((i * .5 + spin * .12) % 1.25) * r * 1.6; g.beginPath(); g.moveTo(X - r, y); g.lineTo(X + r, y); g.stroke(); }
    g.fillStyle = '#d9d3e8'; g.fillRect(X - r * .72, Y - r, r * .22, r * 2); g.fillRect(X + r * .5, Y - r, r * .22, r * 2);
    g.restore();
  } else if (kind === 'snowball') {
    disc(g, X, Y, r, '#f4faff'); g.strokeStyle = '#7fa9d8'; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.stroke();
    for (let i = 0; i < 4; i++) { const a = spin + i * 1.6; disc(g, X + Math.cos(a) * r * .55, Y + Math.sin(a) * r * .55, r * (.13 + .04 * i), '#c4def7'); }
    // có người bị cuốn vào trong
    const a = spin * 1.3; disc(g, X + Math.cos(a) * r * .95, Y + Math.sin(a) * r * .95, r * .2, '#ff5d8f');
  } else {
    for (let i = 0; i < 6; i++) { g.fillStyle = ['#ff3d5e', '#fff', '#3db8ff', '#fff', '#ffe135', '#fff'][i]; g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, r, spin + i / 6 * TAU, spin + (i + 1) / 6 * TAU); g.fill(); }
    g.beginPath(); g.arc(X, Y, r, 0, TAU); g.stroke(); disc(g, X - r * .3, Y - r * .35, r * .18, 'rgb(255 255 255 / .8)');
  }
}

/** Người tuyết và nấm nảy. squash từ 0 tới 1 là vừa bị húc. */
export function bumper(/** @type {G} */ g, /** @type {string} */ kind, /** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ r, /** @type {number} */ squash, /** @type {number} */ t) {
  const wob = Math.sin(t * 34) * squash * .28, line = Math.max(1.5, r * .1);
  oval(g, X, Y + r * .5, r * 1.1, r * .5, 'rgb(0 0 0 / .26)');
  g.save(); g.translate(X, Y); g.scale(1 + wob, 1 - wob);
  g.strokeStyle = INK; g.lineWidth = line;
  if (kind === 'snowman') {
    disc(g, 0, 0, r, '#fff'); g.stroke();
    disc(g, 0, -r * 1.05, r * .7, '#fff'); g.beginPath(); g.arc(0, -r * 1.05, r * .7, 0, TAU); g.stroke();
    rbox(g, -r * .72, -r * .62, r * 1.44, r * .3, r * .15, '#ff4d6d');
    for (const k of [-1, 1]) disc(g, k * r * .25, -r * 1.2, r * .1, INK);
    poly(g, [[0, -r * 1.05], [r * .55, -r * .92], [0, -r * .86]], '#ff9f1c');
    rbox(g, -r * .42, -r * 2.15, r * .84, r * .55, r * .08, INK); rbox(g, -r * .65, -r * 1.68, r * 1.3, r * .18, r * .08, INK);
    if (squash > .2) { g.beginPath(); g.ellipse(0, -r * .82, r * .14, r * .17, 0, 0, TAU); g.stroke(); }
  } else {
    rbox(g, -r * .42, -r * .35, r * .84, r * .95, r * .3, '#fff0dc'); g.stroke();
    g.fillStyle = squash > .2 ? '#ffe135' : '#ff3d5e';
    g.beginPath(); g.ellipse(0, -r * .35, r * 1.12, r * .95, 0, Math.PI, TAU); g.quadraticCurveTo(0, r * .2, -r * 1.12, -r * .35); g.fill(); g.stroke();
    for (const [x, y, k] of [[-.55, -.62, .2], [.12, -.95, .24], [.66, -.55, .17]]) disc(g, x * r, y * r, k * r, '#fff');
    for (const k of [-1, 1]) disc(g, k * r * .18, r * .02, r * .08, INK);
    g.beginPath(); g.arc(0, r * .12, r * .14, 0, Math.PI, squash > .2); g.stroke();
  }
  g.restore();
}

/** Đồ rơi từ trên xuống; size là bề ngang tính ra pixel. */
export function drop(/** @type {G} */ g, /** @type {string} */ kind, /** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ size, /** @type {number} */ t) {
  g.strokeStyle = INK; g.lineWidth = 2;
  if (kind === 'melon') {
    oval(g, X, Y, size * .56, size * .46, '#2f8f3e'); g.stroke();
    g.strokeStyle = '#a5e06a'; for (const k of [-.3, 0, .3]) { g.beginPath(); g.ellipse(X + k * size * .6, Y, size * .08, size * .42 * (1 - Math.abs(k)), 0, 0, TAU); g.stroke(); }
  } else if (kind === 'icicle') {
    poly(g, [[X - size * .4, Y - size * .7], [X + size * .4, Y - size * .7], [X + size * .06, Y + size * .65]], '#bfe9ff'); g.stroke();
    poly(g, [[X - size * .22, Y - size * .6], [X - size * .04, Y - size * .6], [X - size * .03, Y + size * .25]], '#fff');
  } else if (kind === 'balloon') {
    const w = 1 + Math.sin(t * 18) * .08;
    oval(g, X, Y, size * .46 * w, size * .52 / w, '#3db8ff'); g.stroke();
    poly(g, [[X - size * .1, Y - size * .6], [X + size * .1, Y - size * .6], [X, Y - size * .46]], '#3db8ff');
    disc(g, X - size * .15, Y - size * .15, size * .1, '#dff5ff');
  } else {
    rbox(g, X - size / 2, Y - size / 2, size, size * .8, 5, '#c4532d'); g.stroke();
    g.beginPath(); g.moveTo(X - size / 2, Y - size * .1); g.lineTo(X + size / 2, Y - size * .1); g.moveTo(X, Y - size / 2); g.lineTo(X, Y - size * .1); g.moveTo(X - size * .22, Y - size * .1); g.lineTo(X - size * .22, Y + size * .3); g.stroke();
  }
}

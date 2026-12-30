// Cảnh quanh đường đua: mặt nhựa, gờ, sỏi, rào, khán đài, nhà pit, giàn đèn, cây, núi, biển. Tất cả vẽ bằng mã.
// Toạ độ của luật (x, y) đặt lên mặt đất thành (X, Z); độ cao là Y. Đồ trang trí riêng của từng đường ở themes.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, KERB, pointAt } from '/shared/gp/track.js';
import { gridSlot } from '/shared/gp/race.js';
import { DECOR } from './themes.js';

export const THEMES = {
  noon: {
    zenith: '#2f6fc4', horizon: '#bcd8ef', sun: '#fff1d8', elevation: 48, azimuth: -35, sunPower: 3.1,
    skyLight: '#cfe2ff', groundLight: '#6f6a4c', ambient: .75, cloud: .42, exposure: 1, grass: ['#3f7a2b', '#4c8a33'],
    floor: '#5d6152', hills: [['#2f5236', '#6f9462'], ['#557896', '#93b0c8']],
  },
  dusk: {
    zenith: '#2c3f7e', horizon: '#ffb06a', sun: '#ffb45e', elevation: 13, azimuth: 150, sunPower: 3.4,
    skyLight: '#ffd2a8', groundLight: '#4d3b38', ambient: .7, cloud: .55, exposure: 1.05, grass: ['#557028', '#647f2e'],
    floor: '#3b3330', hills: [['#28351f', '#6b6a42'], ['#383558', '#8a6f86']],
  },
  night: {
    zenith: '#070b22', horizon: '#3b2a5e', sun: '#c9d6ff', elevation: 38, azimuth: -60, sunPower: 1.5,
    skyLight: '#a9b8ff', groundLight: '#7a4a52', ambient: 1.15, cloud: .16, exposure: 1.12, grass: ['#26342e', '#2f4037'],
    floor: '#2a2530', hills: [['#12162c', '#232a4c'], ['#1b1a3a', '#34305c']],
  },
  snow: {
    zenith: '#4d86c9', horizon: '#dcebf7', sun: '#fff6ea', elevation: 30, azimuth: 40, sunPower: 2.2,
    skyLight: '#dbe9ff', groundLight: '#9fb0c4', ambient: .75, cloud: .5, exposure: .9, grass: ['#d9e4ee', '#e8eff6'],
    floor: '#b9c6d4', hills: [['#5d7590', '#f4f8ff'], ['#7f9ab8', '#ffffff']],
    blades: ['rgba(150,175,205,.4)', 'rgba(255,255,255,.7)', 'rgba(175,195,220,.35)', 'rgba(255,255,255,.55)'],
    patch: [[.9, .93, .98], [1.08, 1.08, 1.08]], gravel: '#e4ecf6',
  },
  volcano: {
    zenith: '#140d24', horizon: '#8a3a34', sun: '#ffc09a', elevation: 34, azimuth: 120, sunPower: 2.1,
    skyLight: '#b9b0d8', groundLight: '#5a2a1c', ambient: .95, cloud: .62, exposure: 1.08, grass: ['#272224', '#302a2c'],
    floor: '#241a18', hills: [['#140e10', '#3a2426'], ['#261620', '#55303a']],
    blades: ['rgba(8,5,4,.6)', 'rgba(120,100,95,.3)', 'rgba(20,14,12,.55)', 'rgba(150,70,40,.2)'],
    patch: [[.72, .7, .7], [1.3, 1.22, 1.16]], gravel: '#6a5752',
  },
};

export const sunDirection = (theme) => {
  const e = theme.elevation * Math.PI / 180, a = theme.azimuth * Math.PI / 180;
  return new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
};

/** Vòm trời tự vẽ: chuyển màu, đĩa mặt trời, mây trôi. */
export function makeSky(theme) {
  return new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: { value: new THREE.Color(theme.zenith) }, horizon: { value: new THREE.Color(theme.horizon) },
      sun: { value: new THREE.Color(theme.sun) }, sunDir: { value: sunDirection(theme) }, cloud: { value: theme.cloud }, time: { value: 0 },
    },
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 zenith, horizon, sun, sunDir; uniform float cloud, time; varying vec3 dir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }
      void main() {
        vec3 d = normalize(dir);
        float up = max(d.y, 0.0), toSun = max(dot(d, sunDir), 0.0);
        vec3 col = mix(horizon, zenith, pow(up, 0.55));
        col += sun * (pow(toSun, 8.0) * 0.22 + pow(toSun, 160.0) * 0.7);
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12) * 1.4 + vec2(time * 0.006, 0.0);
          float n = fbm(uv), c = smoothstep(1.0 - cloud - 0.02, 1.0 - cloud + 0.3, n) * smoothstep(0.0, 0.14, d.y);
          vec3 lit = mix(horizon * 1.05 + 0.08, sun * 1.25, pow(toSun, 3.0) * 0.7 + 0.2);
          col = mix(col, lit * (1.0 - 0.28 * smoothstep(0.55, 0.85, fbm(uv * 1.7 + 4.0))), c * 0.92);
        }
        col += sun * smoothstep(0.9993, 0.9997, toSun) * 14.0;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}

// ---------- ảnh bề mặt vẽ bằng mã ----------
export function paint(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;
  return t;
}
function speckle(g, w, h, count, colors, min = 1, max = 2.5) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[i % colors.length];
    const s = min + Math.random() * (max - min);
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}
const asphaltTexture = () => paint(512, 512, (g, w, h) => {
  g.fillStyle = '#47494d'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '150,150,155'},${.015 + Math.random() * .025})`;
    g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 8 + Math.random() * 40, 6 + Math.random() * 70, 0, 0, 7); g.fill();
  }
  speckle(g, w, h, 42000, ['#3f4145', '#515358', '#434549', '#4c4e53'], .8, 1.8);
  speckle(g, w, h, 1400, ['#6c6e74', '#2f3034'], 1, 1.8);
});
const BLADES = ['rgba(20,45,10,.45)', 'rgba(150,180,75,.32)', 'rgba(55,95,28,.55)', 'rgba(135,122,55,.28)'];
const grassTexture = ([a, b], blades = BLADES) => paint(512, 512, (g, w, h) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  g.fillStyle = b; g.fillRect(0, 0, w, h / 2); // vệt cắt cỏ
  g.lineWidth = 1.4;
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    g.strokeStyle = blades[i % blades.length];
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 5, y - 3 - Math.random() * 6); g.stroke();
  }
});
/** Chùm lá: nền trong suốt, dán lên nhiều tấm phẳng thì thành tán cây có kẽ hở. */
const leavesTexture = () => paint(256, 256, (g, w, h) => {
  g.fillStyle = 'rgba(70,112,40,.04)'; g.fillRect(0, 0, w, h);
  const greens = ['#3b6422', '#4c7c2b', '#619133', '#77a33c', '#8fb24a'];
  for (let i = 0; i < 520; i++) {
    const a = Math.random() * 7, r = Math.sqrt(Math.random()) * w * .44;
    g.fillStyle = greens[i % greens.length];
    g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 9 + Math.random() * 7, 4 + Math.random() * 3, Math.random() * 7, 0, 7); g.fill();
  }
}, { repeat: false });
/** Một tàu dừa: sống lá ở giữa, lá chét xiên về phía ngọn. */
const frondTexture = () => paint(256, 96, (g, w, h) => {
  g.fillStyle = 'rgba(55,120,50,.04)'; g.fillRect(0, 0, w, h);
  g.lineCap = 'round'; g.lineWidth = 4.5;
  for (let x = 4; x < w - 20; x += 7) {
    const reach = (h / 2 - 3) * Math.sin(Math.PI * (x / w * .8 + .14));
    g.strokeStyle = x % 14 < 7 ? '#3f8f3a' : '#2f7430';
    for (const side of [-1, 1]) { g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + reach * .75, h / 2 + side * reach); g.stroke(); }
  }
  g.strokeStyle = '#8a8f3c'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w - 6, h / 2); g.stroke();
}, { repeat: false });
const gravelTexture = () => paint(256, 256, (g, w, h) => {
  g.fillStyle = '#b59c72'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 5000, ['#8d7650', '#d8c29a', '#a08a62', '#e6d6b2', '#76603d'], 2, 5);
});
const kerbTexture = () => paint(64, 128, (g, w, h) => {
  g.fillStyle = '#d5262d'; g.fillRect(0, 0, w, h / 2);
  g.fillStyle = '#eee9e2'; g.fillRect(0, h / 2, w, h / 2);
  speckle(g, w, h, 500, ['rgba(0,0,0,.18)', 'rgba(255,255,255,.14)']);
});
const rubberTexture = () => paint(128, 256, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(8,8,10,0)'); grad.addColorStop(.3, 'rgba(8,8,10,.34)'); grad.addColorStop(.5, 'rgba(8,8,10,.22)'); grad.addColorStop(.7, 'rgba(8,8,10,.34)'); grad.addColorStop(1, 'rgba(8,8,10,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${.04 + Math.random() * .08})`; g.fillRect(w * .2 + Math.random() * w * .6, Math.random() * h, 3, 20 + Math.random() * 90); }
});
const armcoTexture = () => paint(256, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (const y of [4, 25, 46]) {
    const grad = g.createLinearGradient(0, y, 0, y + 15);
    grad.addColorStop(0, '#e6e9ec'); grad.addColorStop(.45, '#8c929a'); grad.addColorStop(.6, '#c9ced3'); grad.addColorStop(1, '#646a72');
    g.fillStyle = grad; g.fillRect(0, y, w, 15);
  }
  g.fillStyle = '#4b5058'; g.fillRect(0, 2, 10, h); g.fillRect(128, 2, 10, h);
});
const fenceTexture = () => paint(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(190,198,206,.75)'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
});
const BRANDS = [['XÓM QUẬY', '#c8102e', '#fff'], ['PHỞ BÒ 24H', '#ffd23f', '#3a1500'], ['CÀ PHÊ SỮA ĐÁ', '#3b2417', '#f5e3c8'], ['BÁNH MÌ GIÒN', '#0b6e4f', '#fff6d8'],
  ['NƯỚC MÍA SIÊU LẠNH', '#e8f04a', '#14521c'], ['XE ÔM TỐC ĐỘ', '#111418', '#35e0d0'], ['VÁ LỐP CÔ BA', '#1546a8', '#fff'], ['MẮM TÔM RACING', '#6b2fa0', '#ffe14d']];
const brandTexture = () => paint(1024, 768, (g, w) => {
  BRANDS.forEach(([name, bg, fg], i) => {
    const y = i * 96;
    g.fillStyle = bg; g.fillRect(0, y, w, 96);
    g.fillStyle = fg; g.font = 'italic 900 62px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, w / 2, y + 50, w - 60);
  });
}, { repeat: false });
const textTexture = (text, bg, fg, w = 256, h = 128, size = 80) => paint(w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4, w - 20);
}, { repeat: false });

// ---------- dải bám theo đường ----------
/** Không cho dải ở phía trong khúc cua vượt quá tâm cua. */
const clampInside = (p, d) => {
  if (p.k > 1e-4 && d > 0) return Math.min(d, .9 / p.k);
  if (p.k < -1e-4 && d < 0) return Math.max(d, .9 / p.k);
  return d;
};
/**
 * Dải mặt đất giữa hai độ lệch from(p) và to(p) (from < to). uv: ngang theo mét/uw (hoặc 0..1 nếu uw = 0), dọc theo s/vl.
 * only(p) lọc đoạn nào được vẽ.
 */
function ribbon(track, from, to, y, { uw = 0, vl = 8, only = null } = {}) {
  const { samples, n } = track, pos = [], uv = [], index = [];
  const total = Math.max(1, Math.round(track.length / vl));
  for (let i = 0; i <= n; i++) {
    const p = samples[i % n];
    const v = i / n * total;
    for (const d of [from(p), to(p)]) {
      const c = clampInside(p, d);
      pos.push(p.x + p.nx * c, y, p.y + p.ny * c);
    }
    uv.push(uw ? from(p) / uw : 0, v, uw ? to(p) / uw : 1, v);
  }
  for (let i = 0; i < n; i++) {
    if (only && !(only(samples[i]) && only(samples[(i + 1) % n]))) continue;
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
/** Vách đứng dọc theo đường ở độ lệch at(p). */
function fence(track, at, y0, y1, ul, only = null) {
  const { samples, n } = track, pos = [], uv = [], index = [];
  let run = 0, prev = null;
  for (let i = 0; i <= n; i++) {
    const p = samples[i % n], d = clampInside(p, at(p)), x = p.x + p.nx * d, z = p.y + p.ny * d;
    if (prev) run += Math.hypot(x - prev[0], z - prev[1]);
    prev = [x, z];
    pos.push(x, y0, z, x, y1, z);
    uv.push(run / ul, 0, run / ul, 1);
  }
  for (let i = 0; i < n; i++) {
    if (only && !(only(samples[i], i) && only(samples[(i + 1) % n], (i + 1) % n))) continue;
    const a = i * 2;
    index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Lưới ô vuông để hỏi nhanh: điểm này cách đường gần nhất bao xa. */
function proximity(track) {
  const cell = 40, grid = new Map();
  for (const p of track.samples) {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(p);
  }
  return (x, y, skip = null) => {
    let best = 120;
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        for (const p of grid.get(`${cx + i},${cy + j}`) ?? []) {
          if (skip && skip(p)) continue;
          best = Math.min(best, Math.hypot(p.x - x, p.y - y));
        }
      }
    }
    return best;
  };
}

const rng = (seed) => () => {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

/** Dựng toàn bộ cảnh của một đường đua. Trả về { group, lamps, update(t), dispose() }. */
export function buildScenery(track, { low = false } = {}) {
  const theme = THEMES[track.sky] ?? THEMES.noon;
  const group = new THREE.Group(), random = rng(track.n * 7 + 3);
  const near = proximity(track);
  const textures = [], animated = [];
  const tex = (t) => { textures.push(t); return t; };
  const std = (opts) => new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, ...opts });
  const add = (geo, mat, { cast = false, receive = true, parent = group, order = 0 } = {}) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast && !low; mesh.receiveShadow = receive; mesh.renderOrder = order;
    parent.add(mesh);
    return mesh;
  };
  // đậm nhạt theo chỗ đứng trên mặt đất: che vết lặp của ảnh và làm cỏ, nhựa bớt phẳng lì
  const patchy = (mat, dark, light) => {
    const tint = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec2 vGround;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb *= mix(${tint(dark)}, ${tint(light)}, gNoise(vGround * 0.031) * 0.55 + gNoise(vGround * 0.13) * 0.3 + gNoise(vGround * 0.57) * 0.15);`);
    };
    mat.customProgramCacheKey = () => `patchy ${dark} ${light}`;
    return mat;
  };
  const layered = (mat, level) => Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -level, polygonOffsetUnits: -level * 2 });

  const xs = track.samples.map((p) => p.x), ys = track.samples.map((p) => p.y);
  const bounds = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const sea = track.sky === 'noon';
  const shore = bounds.y0 - 70;

  // mặt đất
  const grass = tex(grassTexture(theme.grass, theme.blades));
  const north = sea ? shore : bounds.y0 - 900;
  const ground = new THREE.PlaneGeometry(2400, bounds.y1 + 900 - north).rotateX(-Math.PI / 2);
  ground.translate((bounds.x0 + bounds.x1) / 2, -.06, (north + bounds.y1 + 900) / 2);
  const uv = ground.attributes.uv, gp = ground.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, gp.getX(i) / 14, gp.getZ(i) / 14);
  const lawn = () => patchy(std({ map: grass, roughness: 1 }), ...(theme.patch ?? [[.66, .74, .6], [1.34, 1.24, 1.02]]));
  add(ground, lawn());

  // mặt nhựa, vệt cao su trên đường chạy đẹp, hai vạch biên
  const asphalt = tex(asphaltTexture());
  add(ribbon(track, () => -HALF, () => HALF, 0, { uw: 9, vl: 9 }), patchy(std({ map: asphalt, roughness: .76, bumpMap: asphalt, bumpScale: .35 }), [.86, .86, .87], [1.13, 1.12, 1.1]));
  add(ribbon(track, (p) => p.line - 2.4, (p) => p.line + 2.4, .006, { vl: 30 }),
    layered(std({ map: tex(rubberTexture()), transparent: true, depthWrite: false, roughness: .55 }), 2), { order: 1 });
  const white = layered(std({ color: '#e9e9e4', roughness: .65 }), 3);
  for (const side of [-1, 1]) add(ribbon(track, () => side * (HALF - .35) - .11, () => side * (HALF - .35) + .11, .01), white, { order: 2 });

  // gờ đỏ trắng, cỏ ven, sỏi
  const kerb = std({ map: tex(kerbTexture()), roughness: .6 });
  add(ribbon(track, () => -HALF - KERB, () => -HALF, .022, { vl: 3, only: (p) => p.kerb }), kerb);
  add(ribbon(track, () => HALF, () => HALF + KERB, .022, { vl: 3, only: (p) => p.kerb }), kerb);
  const verge = lawn();
  const gravel = std({ map: tex(gravelTexture()), color: theme.gravel ?? '#ffffff', roughness: 1 });
  add(ribbon(track, (p) => -p.wallL - .5, () => -HALF, -.004, { uw: 14, vl: 14, only: (p) => !p.gravelL }), verge);
  add(ribbon(track, () => HALF, (p) => p.wallR + .5, -.004, { uw: 14, vl: 14, only: (p) => !p.gravelR }), verge);
  add(ribbon(track, (p) => -p.wallL - .5, () => -HALF, -.002, { uw: 5, vl: 5, only: (p) => p.gravelL }), gravel);
  add(ribbon(track, () => HALF, (p) => p.wallR + .5, -.002, { uw: 5, vl: 5, only: (p) => p.gravelR }), gravel);

  // rào kim loại hai bên, bảng quảng cáo trên rào ở đoạn thẳng
  const armco = std({ map: tex(armcoTexture()), alphaTest: .4, side: THREE.DoubleSide, metalness: .6, roughness: .42 });
  add(fence(track, (p) => -p.wallL, 0, 1.05, 4), armco, { cast: true });
  add(fence(track, (p) => p.wallR, 0, 1.05, 4), armco, { cast: true });
  const boards = [];
  const straight = (i, span = 6) => {
    for (let j = -span; j <= span; j++) if (Math.abs(track.samples[(i + j + track.n) % track.n].k) > 1 / 160) return false;
    return true;
  };
  const board = (from, side, row) => {
    const pos = [], uv = [], index = [], steps = 6;
    for (let k = 0; k <= steps; k++) {
      const p = track.samples[(from + k) % track.n], d = clampInside(p, side * ((side > 0 ? p.wallR : p.wallL) - .08));
      const x = p.x + p.nx * d, z = p.y + p.ny * d, u = side > 0 ? 1 - k / steps : k / steps; // đứng trên đường nhìn vào thì chữ đọc xuôi
      pos.push(x, .55, z, x, 1.45, z);
      uv.push(u, 1 - (row + 1) / BRANDS.length, u, 1 - row / BRANDS.length);
      if (k < steps) index.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  };
  for (let i = 0, brand = 0; i < track.n; i += 8) {
    if (!straight(i + 3)) continue;
    for (const side of [-1, 1]) boards.push(board(i, side, brand++ % BRANDS.length));
  }
  if (boards.length) add(mergeGeometries(boards), std({ map: tex(brandTexture()), side: THREE.DoubleSide, roughness: .55 }), { cast: true });

  // chồng lốp ở mép ngoài cua gắt
  const stacks = [];
  for (let i = 0; i < track.n; i++) {
    const p = track.samples[i];
    for (const [on, side, wall] of [[p.gravelL, -1, p.wallL], [p.gravelR, 1, p.wallR]]) {
      if (on && Math.abs(p.k) > 1 / 90) stacks.push({ x: p.x + p.nx * side * (wall - .55), z: p.y + p.ny * side * (wall - .55), i });
    }
  }
  if (stacks.length) {
    const ring = new THREE.TorusGeometry(.36, .17, 8, 14).rotateX(Math.PI / 2);
    const tyreStack = mergeGeometries([0, 1, 2].map((k) => ring.clone().translate(0, .18 + k * .31, 0)));
    const mesh = new THREE.InstancedMesh(tyreStack, std({ roughness: .8 }), stacks.length);
    const m = new THREE.Matrix4(), color = new THREE.Color();
    stacks.forEach((s, k) => {
      mesh.setMatrixAt(k, m.makeTranslation(s.x, 0, s.z));
      mesh.setColorAt(k, color.set(['#1b1b1d', '#c8262c', '#1b1b1d', '#e8e6e0'][Math.floor(s.i / 2) % 4]));
    });
    mesh.castShadow = !low;
    group.add(mesh);
  }

  // vạch xuất phát và các ô lưới
  const flat = (s, d, w, h, mat, y = .012) => {
    const at = pointAt(track, s, d);
    const geo = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
    const mesh = add(geo, mat);
    mesh.position.set(at.x, y, at.y);
    mesh.rotation.y = -at.h;
    return mesh;
  };
  const checker = tex(paint(128, 1024, (g, w, h) => {
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) { g.fillStyle = (x + y) / 64 % 2 ? '#f2f2ee' : '#17171a'; g.fillRect(x, y, 64, 64); }
  }, { repeat: false }));
  flat(0, 0, 1.6, HALF * 2 - .9, layered(std({ map: checker }), 4));
  for (let i = 0; i < 12; i++) {
    const slot = gridSlot(track, i);
    flat(slot.s + 3, slot.d, .14, 2.6, white);
    for (const side of [-1.3, 1.3]) flat(slot.s + 2.2, slot.d + side, 1.6, .14, white);
  }

  // giàn đèn xuất phát
  const steel = std({ color: '#2a2e35', metalness: .8, roughness: .4 });
  const gantry = new THREE.Group();
  {
    const at = pointAt(track, 4, 0);
    gantry.position.set(at.x, 0, at.y);
    gantry.rotation.y = -at.h;
    group.add(gantry);
  }
  for (const side of [-1, 1]) add(new THREE.CylinderGeometry(.22, .28, 7, 12).translate(0, 3.5, side * (HALF + 1.7)), steel, { cast: true, parent: gantry });
  add(new THREE.BoxGeometry(.5, .75, HALF * 2 + 3.9).translate(0, 6.75, 0), steel, { cast: true, parent: gantry });
  const banner = std({ map: tex(textTexture('ĐUA KART  •  ' + track.name.toUpperCase(), '#c8102e', '#fff', 1024, 96, 54)), emissive: '#ffffff', emissiveIntensity: .12 });
  banner.emissiveMap = banner.map;
  const face = add(new THREE.PlaneGeometry(HALF * 2, 1.2), banner, { parent: gantry });
  face.position.set(-.27, 7.65, 0); face.rotation.y = -Math.PI / 2;
  const lamps = [];
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 1.25;
    add(new THREE.BoxGeometry(.34, 1.2, .62).translate(0, 5.8, z), std({ color: '#0b0c0e', roughness: .5 }), { parent: gantry });
    const mat = new THREE.MeshStandardMaterial({ color: '#2b0606', emissive: '#ff1a08', emissiveIntensity: 0 });
    for (const y of [6.08, 5.52]) add(new THREE.CircleGeometry(.21, 20).rotateY(-Math.PI / 2).translate(-.18, y, z), mat, { parent: gantry });
    lamps.push(mat);
  }

  // biển 150, 100, 50 mét trước những cua phải đạp phanh mạnh
  const distance = [150, 100, 50].map((d) => std({ map: tex(textTexture(String(d), '#f4f4ef', '#111', 128, 96, 64)), side: THREE.DoubleSide }));
  for (let i = 0; i < track.n; i++) {
    const p = track.samples[i], before = track.samples[(i - 1 + track.n) % track.n];
    if (!(Math.abs(p.k) > 1 / 60 && Math.abs(before.k) <= 1 / 60)) continue;
    let fast = 0;
    for (let j = 20; j < 80; j += 4) fast = Math.max(fast, track.samples[(i - j + track.n) % track.n].speed);
    if (fast - Math.min(...Array.from({ length: 15 }, (_, j) => track.samples[(i + j) % track.n].speed)) < 25) continue;
    let turn = 0;
    for (let j = 0; j < 12; j++) turn += track.samples[(i + j) % track.n].k;
    const side = turn > 0 ? -1 : 1;
    [150, 100, 50].forEach((d, k) => {
      const s = p.s - d * .7, at = pointAt(track, s, side * (HALF + 2.4));
      if (Math.abs(track.samples[at.i].k) > 1 / 90) return;
      const sign = add(new THREE.PlaneGeometry(1.5, 1.1), distance[k], { cast: true });
      sign.position.set(at.x, 1.15, at.y); sign.rotation.y = -at.h - Math.PI / 2;
    });
  }

  // khán đài và nhà pit: chỗ nào đủ thẳng và không đè lên đoạn đường khác thì dựng
  const taken = [];
  const fits = (s, side, length, depth, gap) => {
    for (let along = -length / 2; along <= length / 2; along += 6) {
      const p = track.samples[pointAt(track, s + along).i];
      if (Math.abs(p.k) > 1 / 220) return false;
      const wall = side > 0 ? p.wallR : p.wallL;
      for (const d of [wall + gap, wall + gap + depth]) {
        const at = pointAt(track, s + along, side * d);
        if (near(at.x, at.y) < wall + gap - 1.5) return false;
        if (sea && at.y < shore + 4) return false;
      }
    }
    return !taken.some((t) => t.side === side && Math.abs(((s - t.s + track.length * 1.5) % track.length) - track.length / 2) < (t.length + length) / 2 + 6);
  };
  const place = (s, side, gap) => {
    const p = track.samples[pointAt(track, s).i], at = pointAt(track, s, side * ((side > 0 ? p.wallR : p.wallL) + gap));
    const g = new THREE.Group();
    g.position.set(at.x, 0, at.y);
    g.rotation.y = -at.h + (side > 0 ? 0 : Math.PI);
    group.add(g);
    return g;
  };
  const spectatorGeo = mergeGeometries([new THREE.BoxGeometry(.34, .5, .26).translate(0, .25, 0), new THREE.SphereGeometry(.15, 8, 6).translate(0, .66, 0)].map((g) => g.toNonIndexed()));
  const grandstand = (s, side, length) => {
    const g = place(s, side, 2.5);
    taken.push({ s, side, length });
    const rows = low ? 6 : 9;
    const steps = [];
    for (let r = 0; r < rows; r++) steps.push(new THREE.BoxGeometry(length, .55 * (r + 1), 1.05).translate(0, .275 * (r + 1), .6 + r * 1.05));
    add(mergeGeometries(steps), std({ color: '#9aa0a8', roughness: .85 }), { cast: true, parent: g });
    const depth = rows * 1.05, height = rows * .55;
    add(new THREE.BoxGeometry(length + 1, .22, depth + 1.6).rotateX(-.07).translate(0, height + 3.4, depth / 2 + .2), std({ color: '#d9dde2', metalness: .5, roughness: .35 }), { cast: true, parent: g });
    const posts = [];
    for (let x = -length / 2; x <= length / 2; x += 8) posts.push(new THREE.CylinderGeometry(.11, .11, height + 3.5, 8).translate(x, (height + 3.5) / 2, depth + .7));
    add(mergeGeometries(posts), steel, { parent: g });
    add(new THREE.BoxGeometry(length, .9, .12).translate(0, .55, -.05), std({ color: '#1546a8' }), { parent: g });
    const per = Math.floor(length / (low ? .9 : .62)), people = new THREE.InstancedMesh(spectatorGeo, std({ roughness: .8 }), per * rows);
    const m = new THREE.Matrix4(), color = new THREE.Color();
    let n = 0;
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < per; k++) {
        if (random() < .12) continue;
        m.makeTranslation(-length / 2 + (k + .5 + (random() - .5) * .3) * (length / per), .55 * (r + 1), .65 + r * 1.05);
        people.setMatrixAt(n, m);
        people.setColorAt(n++, color.setHSL(random(), .35 + random() * .5, .32 + random() * .4));
      }
    }
    people.count = n;
    g.add(people);
  };
  const pit = (s, side, length) => {
    const g = place(s, side, 6);
    taken.push({ s, side, length });
    add(new THREE.BoxGeometry(length, 4.2, 9).translate(0, 2.1, 4.5), std({ color: '#e7e5df', roughness: .7 }), { cast: true, parent: g });
    add(new THREE.BoxGeometry(length + 2, .35, 11).translate(0, 4.4, 4), std({ color: '#c8102e', roughness: .5, metalness: .2 }), { cast: true, parent: g });
    add(new THREE.BoxGeometry(length * .7, 2.6, 6).translate(0, 5.8, 5.4), std({ color: '#22344a', metalness: .9, roughness: .08 }), { cast: true, parent: g });
    add(new THREE.BoxGeometry(length * .74, .3, 7).translate(0, 7.25, 5.2), std({ color: '#e7e5df' }), { cast: true, parent: g });
    const doors = [];
    for (let x = -length / 2 + 3.5; x <= length / 2 - 3.5; x += 6) doors.push(new THREE.BoxGeometry(4.6, 3, .08).translate(x, 1.5, -.03));
    add(mergeGeometries(doors), std({ color: '#2a2e35', metalness: .6, roughness: .45 }), { parent: g });
    add(new THREE.BoxGeometry(length, .1, 6).translate(0, .02, -3), std({ color: '#55585e', roughness: .85 }), { parent: g });
    const sign = add(new THREE.PlaneGeometry(14, 1.6), std({ map: tex(textTexture('XÓM QUẬY CIRCUIT', '#111418', '#ffd23f', 1024, 128, 70)) }), { parent: g });
    sign.position.set(0, 8.3, 1.8); sign.rotation.y = Math.PI;
  };
  const length = track.length;
  // bên nào cạnh đoạn xuất phát còn trống thì làm pit, bên kia làm khán đài chính
  let pitSide = 0;
  for (const [s, side] of [[length - 50, -1], [length - 50, 1], [10, -1], [10, 1], [length - 90, -1], [length - 90, 1]]) {
    if (!pitSide && fits(s, side, 54, 11, 6)) { pit(s, side, 54); pitSide = side; }
  }
  for (const s of [length - 45, 25, length - 100]) if (fits(s, -(pitSide || 1), 48, 11, 2.5)) { grandstand(s, -(pitSide || 1), 48); break; }
  let stands = 0;
  for (let s = 180; s < length - 150 && stands < (low ? 2 : 4); s += 40) {
    for (const side of [1, -1]) {
      if (stands < (low ? 2 : 4) && fits(s, side, 36, 11, 2.5)) { grandstand(s, side, 36); stands++; s += 220; break; }
    }
  }
  // lưới chắn trước khán đài
  const mesh = std({ map: tex(fenceTexture()), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: .5, metalness: .4 });
  mesh.map.repeat.set(1, 4);
  for (const t of taken) {
    const inside = (p) => Math.abs(((p.s - t.s + length * 1.5) % length) - length / 2) <= t.length / 2 + 4;
    add(fence(track, (p) => t.side * ((t.side > 0 ? p.wallR : p.wallL) + .15), 1.05, 3.4, .9, inside), mesh, { receive: false, order: 3 });
  }

  // cây cối ngoài rào
  const clear = (x, y) => near(x, y) > 30 && !(sea && y < shore + 8) && !taken.some((t) => {
    const at = pointAt(track, t.s, t.side * 30);
    return Math.hypot(at.x - x, at.y - y) < t.length / 2 + 12;
  });
  const scatter = (count, spread, ok = clear) => {
    const out = [];
    for (let tries = 0; out.length < count && tries < count * 12; tries++) {
      const x = bounds.x0 - spread + random() * (bounds.x1 - bounds.x0 + spread * 2);
      const y = bounds.y0 - spread + random() * (bounds.y1 - bounds.y0 + spread * 2);
      if (ok(x, y)) out.push([x, y]);
    }
    return out;
  };
  const instances = (geo, mat, spots, scale, tint) => {
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    spots.forEach(([x, y], i) => {
      const k = scale[0] + random() * (scale[1] - scale[0]);
      m.compose(v.set(x, 0, y), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, random() * 7), s.set(k, k * (.85 + random() * .35), k));
      inst.setMatrixAt(i, m);
      if (tint) inst.setColorAt(i, c.setHSL(tint[0] + (random() - .5) * .07, tint[1], tint[2] * (.75 + random() * .5)));
    });
    inst.castShadow = !low;
    group.add(inst);
    return inst;
  };
  /** Tán lá: nhiều tấm chùm lá rải trong một khối bầu dục, pháp tuyến hướng ra ngoài để sáng mềm như một khối. */
  const foliage = (count, rx, ry, cy, size) => {
    const pos = [], normal = [], uv = [], color = [], index = [];
    const mid = new THREE.Vector3(), out = new THREE.Vector3(), face = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const up = 1 - (i + .5) / count * 1.75, round = Math.sqrt(Math.max(0, 1 - up * up)), turn = i * 2.39996, depth = .5 + random() * .45;
      out.set(Math.cos(turn) * round, up, Math.sin(turn) * round);
      mid.set(out.x * rx * depth, cy + out.y * ry * depth, out.z * rx * depth);
      face.set(random() - .5, random() - .5, random() - .5).multiplyScalar(1.4).add(out).normalize();
      u.crossVectors(THREE.Object3D.DEFAULT_UP, face);
      if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
      u.normalize().applyAxisAngle(face, random() * 7);
      v.crossVectors(face, u);
      const half = size * (.8 + random() * .4), base = pos.length / 3;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        p.copy(mid).addScaledVector(u, sx * half).addScaledVector(v, sy * half);
        pos.push(p.x, p.y, p.z);
        n.set(p.x / rx, (p.y - cy) / ry, p.z / rx).normalize();
        n.y += .35; n.normalize();
        normal.push(n.x, n.y, n.z);
        uv.push((sx + 1) / 2, (sy + 1) / 2);
        const light = .5 + .5 * Math.min(1, Math.max(0, (p.y - cy + ry) / (2 * ry)));
        color.push(light, light, light);
      }
      // hai mặt cùng một pháp tuyến, nhìn từ phía sau không bị tối
      index.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geo.setIndex(index);
    return geo;
  };
  const bark = std({ color: '#5d432c', roughness: 1 });
  const leaf = std({ map: tex(leavesTexture()), vertexColors: true, alphaTest: .4, alphaToCoverage: true, roughness: .95 });
  // ba đường sau có cây cỏ riêng, xem themes.js
  const decor = DECOR[track.sky];
  const trees = decor ? [] : scatter(low ? 220 : 620, 130);
  const trunk = new THREE.CylinderGeometry(.18, .3, 2.6, 6).translate(0, 1.3, 0);
  const crown = foliage(low ? 16 : 30, 2.3, 1.9, 3.8, low ? 1.05 : .85);
  // thân và tán phải cùng cỡ cùng hướng nên bốc số một lần cho mỗi cây
  const sizes = trees.map(() => [.8 + random() * .8, random() * 7, .78 + random() * .44]);
  for (const [geo, mat, tinted] of [[trunk, bark, false], [crown, leaf, true]]) {
    const inst = new THREE.InstancedMesh(geo, mat, trees.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    trees.forEach(([x, y], i) => {
      const [k, turn, shade] = sizes[i];
      m.compose(new THREE.Vector3(x, 0, y), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn), new THREE.Vector3(k, k, k));
      inst.setMatrixAt(i, m);
      if (tinted) inst.setColorAt(i, c.setHSL(.23 - (track.sky === 'dusk' ? .08 : 0) + (shade - 1) * .12, .35, .68 * shade));
    });
    inst.castShadow = !low;
    group.add(inst);
  }

  if (sea) {
    // bãi cát, biển lấp lánh và hàng dừa
    const sand = std({ map: tex(gravelTexture()), color: '#f4e4bd' });
    sand.map.repeat.set(400, 5);
    add(new THREE.PlaneGeometry(2400, 30).rotateX(-Math.PI / 2).translate((bounds.x0 + bounds.x1) / 2, -.055, shore + 15), sand);
    const waves = tex(paint(256, 256, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        g.strokeStyle = i % 2 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.3)'; g.lineWidth = 2 + Math.random() * 3;
        const x = Math.random() * w, y = Math.random() * h;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y - 8, x + 30, y); g.stroke();
      }
    }, { srgb: false }));
    waves.repeat.set(90, 40);
    add(new THREE.PlaneGeometry(2600, 1100).rotateX(-Math.PI / 2).translate((bounds.x0 + bounds.x1) / 2, -.3, shore - 550),
      std({ color: '#12618c', roughness: .16, metalness: .55, bumpMap: waves, bumpScale: 3 }), { receive: false });
    animated.push((t) => waves.offset.set(t * .006, t * .011));
    const palms = scatter(low ? 30 : 80, 100, (x, y) => y < shore + 40 && y > shore + 4 && near(x, y) > 30);
    const stem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [.25, 2.4, 0], [.8, 4.6, 0], [1.6, 6.4, 0]].map((p) => new THREE.Vector3(...p))), 10, .2, 6);
    const fronds = mergeGeometries(Array.from({ length: 8 }, (_, i) => {
      const geo = new THREE.PlaneGeometry(3.6, 1.6, 8, 1).rotateX(-Math.PI / 2).translate(1.8, 0, 0), p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k) / 3.6;
        p.setY(k, x * 1.1 - x * x * 2.3);
      }
      geo.computeVertexNormals();
      return geo.rotateY(i / 8 * Math.PI * 2).translate(1.6, 6.4, 0);
    }));
    instances(stem, bark, palms, [.9, 1.3]);
    const tops = new THREE.InstancedMesh(fronds, std({ map: tex(frondTexture()), alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide }), palms.length);
    const stems = group.children.at(-1), m = new THREE.Matrix4();
    for (let i = 0; i < palms.length; i++) { stems.getMatrixAt(i, m); tops.setMatrixAt(i, m); }
    tops.castShadow = !low;
    group.add(tops);
  } else if (track.sky === 'dusk') {
    // nương cà phê thành hàng
    const spots = [];
    for (let x = bounds.x0 - 90; x < bounds.x1 + 90; x += 4.5) {
      for (let y = bounds.y0 - 90; y < bounds.y1 + 90; y += 2.4) {
        if (Math.sin(x * .021) + Math.cos(y * .017) > .55 && near(x, y) > 28 && clear(x, y) && random() < (low ? .25 : .6)) spots.push([x + (random() - .5) * .5, y]);
      }
    }
    instances(foliage(low ? 7 : 11, .85, .75, .75, .5), leaf, spots.slice(0, low ? 500 : 2200), [.7, 1.15], [.27, .4, .48]);
  }

  // núi xa: sống núi lởm chởm, sườn có khe, chân đậm đỉnh nhạt
  const range = (radius, height, foot, top, seed) => {
    const r = rng(seed), seg = 320, rows = 9, pos = [], color = [], index = [];
    const cx = (bounds.x0 + bounds.x1) / 2, cy = (bounds.y0 + bounds.y1) / 2;
    const wave = (n) => {
      const v = Array.from({ length: n }, () => r());
      return (t) => {
        const x = (t - Math.floor(t)) * n, i = Math.floor(x) % n, f = x - Math.floor(x), k = f * f * (3 - 2 * f);
        return v[i] * (1 - k) + v[(i + 1) % n] * k;
      };
    };
    const big = wave(13), mid = wave(41), fine = wave(127);
    const base = new THREE.Color(foot), high = new THREE.Color(top), c = new THREE.Color();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, a = t * Math.PI * 2;
      const hidden = sea && Math.sin(a) < -.35 ? .06 : 1; // phía biển chỉ còn vài hòn đảo thấp
      const ridge = height * (.2 + .55 * big(t) + .28 * mid(t) + .1 * fine(t)) * hidden;
      for (let j = 0; j <= rows + 1; j++) {
        const q = Math.min(1, j / rows), back = j > rows;
        const gully = (mid(t * 2.3 + q * .09) - .5) * 2;
        const h = back || j === 0 ? -1 : ridge * q ** 1.35 * (1 + gully * .22 * (1 - q));
        const d = back ? radius + 120 : radius - 150 * (1 - q) + gully * 34 * (1 - q);
        pos.push(cx + Math.cos(a) * d, h, cy + Math.sin(a) * d);
        c.lerpColors(base, high, q).multiplyScalar(.82 + .2 * fine(t * 3.7 + q * .31) + .14 * (gully * .5 + .5));
        color.push(c.r, c.g, c.b);
      }
    }
    const line = rows + 2;
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j <= rows; j++) {
        const a = i * line + j, b = a + line;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    add(geo, std({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), { receive: false });
  };
  range(720, 120, ...theme.hills[0], 11);
  range(980, 215, ...theme.hills[1], 29);
  decor?.({ track, group, add, std, tex, paint, random, near, bounds, taken, scatter, instances, animated, low });

  return {
    group, theme, lamps,
    update(t, at) { for (const fn of animated) fn(t, at); },
    dispose() {
      group.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
        if (o.isInstancedMesh) o.dispose();
      });
      for (const t of textures) t.dispose();
    },
  };
}

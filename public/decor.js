// Sân đình đêm hội quanh chiếu bài: chiếu cói, tường ngói, cổng, đào, quất, tre, chum, đèn dây, trăng, đom đóm.
// Tất cả vẽ bằng mã. Không đổ bóng và không thêm đèn điểm, cho điện thoại đỡ nặng.
import * as THREE from 'three';
import { CELL } from '/shared/fun.js';

const FLOOR = -1.6, WALL_R = 14.8;

/** Vật nằm trong vòng đi dạo thì phải vòng qua: [x, z, bán kính]. */
export const DECOR_SOLID = [[.5, -12.4, .85], [7.7, -6.6, .65], [-8.6, -4.6, .65], [9.3, -2.6, .95], [6.9, 9.8, .65], [-6.9, 9.8, .65]];

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const paint = () => { g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; };
  paint();
  document.fonts?.ready.then(paint); // chữ cần font tải xong mới đúng nét
  return t;
}

/** Chiếu cói: sợi ngang, viền đỏ, bốn góc hoa. */
const mat = () => canvasTexture(1024, 1024, (g) => {
  g.fillStyle = '#a98d52'; g.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y += 5) {
    g.fillStyle = `hsl(${38 + Math.random() * 10} ${34 + Math.random() * 14}% ${36 + Math.random() * 15}%)`;
    g.fillRect(0, y, 1024, 4);
  }
  g.fillStyle = 'rgba(60,40,10,.28)';
  for (let x = 0; x < 1024; x += 64) g.fillRect(x, 0, 3, 1024);
  g.strokeStyle = '#7c1f17'; g.lineWidth = 46; g.strokeRect(38, 38, 948, 948);
  g.strokeStyle = '#d9ac4e'; g.lineWidth = 6; g.strokeRect(14, 14, 996, 996); g.strokeRect(72, 72, 880, 880);
  g.strokeStyle = 'rgba(124,31,23,.75)'; g.lineWidth = 9;
  for (const [x, y] of [[170, 170], [854, 170], [170, 854], [854, 854]]) {
    for (let k = 0; k < 8; k++) {
      g.beginPath();
      g.ellipse(x + Math.cos((k * Math.PI) / 4) * 34, y + Math.sin((k * Math.PI) / 4) * 34, 30, 13, (k * Math.PI) / 4, 0, Math.PI * 2);
      g.stroke();
    }
  }
});

const banner = (text, vertical) => canvasTexture(vertical ? 128 : 512, vertical ? 640 : 128, (g, w, h) => {
  g.fillStyle = '#8e1b12'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e8bd5a'; g.lineWidth = 8; g.strokeRect(9, 9, w - 18, h - 18);
  g.fillStyle = '#f6d584'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (vertical) {
    g.font = '800 66px Phudu, "Be Vietnam Pro", sans-serif';
    const words = text.split(' ');
    words.forEach((word, i) => g.fillText(word, w / 2, ((i + .5) * (h - 50)) / words.length + 25, w - 30));
  } else {
    g.font = '800 78px Phudu, "Be Vietnam Pro", sans-serif';
    g.fillText(text, w / 2, h / 2 + 6, w - 50);
  }
});

const bricks = () => {
  const t = canvasTexture(256, 128, (g) => {
    g.fillStyle = '#3d251d'; g.fillRect(0, 0, 256, 128);
    for (let y = 0; y < 4; y++) for (let x = -1; x < 4; x++) {
      g.fillStyle = `hsl(${12 + Math.random() * 8} ${40 + Math.random() * 10}% ${27 + Math.random() * 9}%)`;
      g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  return t;
};

/** Hai tấm phủ sân: bóng mờ dưới đồ đứng yên, và quầng đèn ấm hắt xuống gạch. Vẽ một lần, mỗi tấm một lượt vẽ. */
function paintGround(scene, lights) {
  const SPAN = 34, S = 1024, px = (v) => (v / SPAN + .5) * S, k = S / SPAN;
  const sheet = (draw, y, extra) => {
    const t = canvasTexture(S, S, draw);
    const o = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, ...extra }));
    o.rotation.x = -Math.PI / 2;
    o.position.y = FLOOR + y;
    scene.add(o);
  };
  const spot = (g, x, z, r, color, core = 0) => {
    const f = g.createRadialGradient(px(x), px(z), r * k * core, px(x), px(z), r * k);
    f.addColorStop(0, color); f.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = f;
    g.fillRect(px(x) - r * k, px(z) - r * k, r * k * 2, r * k * 2);
  };
  sheet((g) => {
    for (const [x, z, r] of DECOR_SOLID) spot(g, x, z, r * 1.7, 'rgba(0,0,0,.62)', .25);
    for (const x of [-2.7, 2.7]) spot(g, x, -WALL_R - .2, 1.1, 'rgba(0,0,0,.6)', .2);
    // chân tường tối dần
    const wall = g.createRadialGradient(S / 2, S / 2, (WALL_R - 1.6) * k, S / 2, S / 2, WALL_R * k);
    wall.addColorStop(0, 'rgba(0,0,0,0)'); wall.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = wall; g.beginPath(); g.arc(S / 2, S / 2, WALL_R * k, 0, 7); g.fill();
    // chuồng: bóng loang quanh bệ
    g.save();
    g.translate(px(CELL[0]), px(CELL[1])); g.rotate(-Math.atan2(CELL[0], CELL[1]));
    g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 30; g.fillStyle = 'rgba(0,0,0,.5)';
    g.fillRect(-2.6 * k, -2.15 * k, 5.2 * k, 4.3 * k);
    g.restore();
  }, .018, {});
  sheet((g) => {
    for (const [x, z, r, color] of lights) spot(g, x, z, r, color);
  }, .024, { blending: THREE.AdditiveBlending });
}

export function makeDecor({ scene, calm, glow }) {
  const lights = []; // quầng đèn hắt xuống sân: [x, z, bán kính, màu]
  const pool = (a, r, size, color) => lights.push([Math.sin(a) * r, Math.cos(a) * r, size, color]);
  const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...extra });
  const brick = std(0xffffff, { map: bricks() });
  const tile = std(0x8a3a24, { roughness: .6 });
  const ridge = std(0x3a1a12);
  const wood = std(0x5a2a16, { roughness: .6 });
  const lacquer = std(0x8e1b12, { roughness: .4 });
  const gilt = std(0xe0a640, { metalness: .7, roughness: .35 });
  const stone = std(0x77807f);
  const dirt = std(0x2e1c10, { roughness: 1 });
  const trunk = std(0x4a2f22);
  const leaf = std(0x2f6b33);
  const bamboo = std(0x6f9440, { roughness: .6 });
  const clay = std(0x6b3418, { roughness: .35, metalness: .15 });
  const china = std(0x2e5c8a, { roughness: .25, metalness: .2 });
  const blossom = std(0xf58ca6, { emissive: 0x7a2038, emissiveIntensity: .45 });
  const orange = std(0xf2891d, { emissive: 0x8a3a00, emissiveIntensity: .5 });
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffd58a });
  const redBulb = new THREE.MeshBasicMaterial({ color: 0xff5a3c });

  const hidden = []; // thứ cao: ống kính đi ra sau nó thì ẩn đi cho khỏi che
  const dummy = new THREE.Object3D();
  const put = (parent, geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  /** Nhiều bản của một hình: place(dummy, i) chỉnh vị trí từng bản. */
  const many = (parent, geo, m, n, place) => {
    const o = new THREE.InstancedMesh(geo, m, n);
    for (let i = 0; i < n; i++) {
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
      place(dummy, i);
      dummy.updateMatrix();
      o.setMatrixAt(i, dummy.matrix);
    }
    parent.add(o);
    return o;
  };
  /** Nhóm đứng trên sàn, quay mặt vào bàn. `past`: ống kính lùi quá chừng này về phía đó thì ẩn;
      bình thường chỉ xét lúc đi dạo, `always` thì xét cả lúc ngồi (đồ phía sau lưng người chơi). */
  const group = (x, z, past, always = false) => {
    const g = new THREE.Group();
    g.position.set(x, FLOOR, z);
    g.rotation.y = Math.atan2(-x, -z);
    scene.add(g);
    if (past !== undefined) hidden.push({ g, x, z, r: Math.hypot(x, z), past, always });
    return g;
  };
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const cyl = (top, bottom, h, seg = 12) => new THREE.CylinderGeometry(top, bottom, h, seg);
  const ball = new THREE.SphereGeometry(1, 10, 8);
  const speck = new THREE.IcosahedronGeometry(1, 0);

  // chiếu trải giữa sân
  const rug = put(scene, new THREE.PlaneGeometry(12.6, 12.6), std(0xd8d0c0, { map: mat(), roughness: .9 }), 0, FLOOR + .012, 0);
  rug.rotation.x = -Math.PI / 2;
  rug.receiveShadow = true;

  // ánh trăng: viền sáng xanh cho mọi thứ phía xa
  const moonlight = new THREE.DirectionalLight(0xa9c8ff, .7);
  moonlight.position.set(-12, 14, -8);
  scene.add(moonlight);

  // ---------- tường ngói ----------
  const SEGS = 7, SPAN = 1.75, FIRST = .3; // mỗi bên cổng 7 đoạn
  const len = (WALL_R * (SPAN - FIRST)) / SEGS + .08;
  const wall = box(len, 1.5, .42), cap = cyl(.34, .34, len + .06, 3), crest = box(len + .08, .09, .12), post = box(.5, 1.95, .56), knob = new THREE.SphereGeometry(.2, 12, 8);
  for (const side of [-1, 1]) for (let i = 0; i < SEGS; i++) {
    const a = Math.PI + side * (FIRST + ((i + .5) * (SPAN - FIRST)) / SEGS);
    const g = group(Math.sin(a) * WALL_R, Math.cos(a) * WALL_R, WALL_R - 1);
    pool(a, WALL_R - 1.5, 2.6, i % 2 ? 'rgba(255,172,82,.26)' : 'rgba(255,96,62,.24)');
    put(g, wall, brick, 0, .75, 0);
    const roof = put(g, cap, tile, 0, 1.66, 0);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.x = -Math.PI / 2; // lăng trụ tam giác, đỉnh chĩa lên
    put(g, crest, ridge, 0, 2, 0);
    put(g, post, stone, len / 2, .98, 0);
    put(g, knob, gilt, len / 2, 2.1, 0);
    // đèn dây võng giữa hai trụ
    many(g, ball, i % 2 ? bulb : redBulb, 7, (d, k) => {
      const q = (k + .5) / 7;
      d.position.set((q - .5) * len, 1.98 - Math.sin(q * Math.PI) * .42, .34);
      d.scale.setScalar(.065);
    });
  }

  // nửa sân phía chỗ ngồi: cũng tường ấy, để đi dạo quay lại không thấy trống
  const REST = Math.PI - SPAN, BACKS = 13, wide = (WALL_R * REST * 2) / BACKS + .08;
  for (let i = 0; i < BACKS; i++) {
    const a = -REST + ((i + .5) * REST * 2) / BACKS;
    const g = group(Math.sin(a) * WALL_R, Math.cos(a) * WALL_R, WALL_R - 1, true);
    pool(a, WALL_R - 1.5, 2.6, i % 2 ? 'rgba(255,96,62,.24)' : 'rgba(255,172,82,.26)');
    const stretch = wide / len;
    put(g, wall, brick, 0, .75, 0).scale.x = stretch;
    const roof = put(g, cap, tile, 0, 1.66, 0);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.x = -Math.PI / 2;
    roof.scale.y = stretch; // trục dài của lăng trụ
    put(g, crest, ridge, 0, 2, 0).scale.x = stretch;
    put(g, post, stone, wide / 2, .98, 0);
    put(g, knob, gilt, wide / 2, 2.1, 0);
    many(g, ball, i % 2 ? redBulb : bulb, 7, (d, k) => {
      const q = (k + .5) / 7;
      d.position.set((q - .5) * wide, 1.98 - Math.sin(q * Math.PI) * .42, .34);
      d.scale.setScalar(.065);
    });
  }

  // ---------- cổng ----------
  for (const x of [-1.9, 1.9]) lights.push([x, -WALL_R + 1.4, 3.2, 'rgba(255,110,66,.3)']);
  const gate = group(0, -WALL_R - .2, WALL_R - 4);
  for (const x of [-2.7, 2.7]) {
    put(gate, box(.85, .35, .85), stone, x, .17, 0);
    put(gate, cyl(.28, .32, 3.6, 16), lacquer, x, 2.1, 0);
    put(gate, box(.75, 2.9, .06), new THREE.MeshBasicMaterial({ map: banner(x < 0 ? 'Chiếu trải đón bạn hiền' : 'Bài chia vui cả xóm', true), color: 0xd8d8d8 }), x, 2.05, .36);
    const hang = put(gate, ball, redBulb, x * .7, 3.15, .25);
    hang.scale.set(.32, .27, .32);
    put(gate, cyl(.012, .012, .5, 6), gilt, x * .7, 3.6, .25);
  }
  put(gate, box(6.4, .3, .55), wood, 0, 3.95, 0);
  put(gate, box(3.4, .95, .12), new THREE.MeshBasicMaterial({ map: banner('CHIẾU NHÀ', false), color: 0xe4e4e4 }), 0, 4.62, .3);
  for (const [w, y, d] of [[7.4, 5.3, 1.7], [4.8, 6, 1.15]]) { // hai tầng mái cong đầu đao
    put(gate, box(w, .18, d), ridge, 0, y - .14, 0);
    for (const s of [-1, 1]) {
      const slope = put(gate, box(w - .3, .12, d * .62), tile, 0, y + .16, s * d * .22);
      slope.rotation.x = s * .55;
      const tip = put(gate, new THREE.ConeGeometry(.16, .85, 8), tile, s * (w / 2 + .12), y + .2, 0);
      tip.rotation.z = -s * .85;
    }
    put(gate, box(w - .5, .14, .2), ridge, 0, y + .42, 0);
  }
  put(gate, knob, gilt, 0, 6.65, 0).scale.setScalar(1.5);
  put(gate, box(4.4, .6, .4), wood, 0, 5.55, 0);

  // ---------- cây đào ----------
  const peach = group(.5, -12.4, 7);
  put(peach, cyl(.72, .48, .8, 8), china, 0, .4, 0);
  put(peach, cyl(.76, .76, .1, 8), gilt, 0, .82, 0);
  put(peach, cyl(.66, .66, .06, 8), dirt, 0, .86, 0);
  const tips = [];
  const branch = (from, dir, long, thick, depth) => {
    const to = from.clone().addScaledVector(dir, long);
    const stick = put(peach, cyl(thick * .65, thick, long, 6), trunk);
    stick.position.lerpVectors(from, to, .5);
    stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    tips.push([from.clone().lerp(to, .7), to]);
    if (!depth) return;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + depth * 1.9 + from.x;
      const next = dir.clone().add(new THREE.Vector3(Math.cos(a) * .85, .12, Math.sin(a) * .85)).normalize();
      branch(to, next, long * .76, thick * .62, depth - 1);
    }
  };
  branch(new THREE.Vector3(0, .85, 0), new THREE.Vector3(.06, 1, 0).normalize(), 1, .17, 2);
  many(peach, speck, blossom, 340, (d, i) => {
    const [a, b] = tips[1 + (i % (tips.length - 1))];
    d.position.lerpVectors(a, b, Math.random() * 1.15).add(new THREE.Vector3((Math.random() - .5) * .38, (Math.random() - .3) * .3, (Math.random() - .5) * .38));
    d.scale.setScalar(.05 + Math.random() * .055);
  });
  tips.slice(4).forEach(([, to], i) => { // phong bao treo đầu cành
    if (i % 2) return;
    put(peach, box(.17, .28, .03), lacquer, to.x, to.y - .32, to.z);
    put(peach, box(.07, .07, .035), gilt, to.x, to.y - .3, to.z);
  });

  // ---------- cây quất ----------
  for (const [x, z, past, always] of [[7.7, -6.6, 6], [-8.6, -4.6, 6], [-3.9, -14, 11], [3.9, -14, 11], [6.9, 9.8, 8, true], [-6.9, 9.8, 8, true]]) {
    const g = group(x, z, past, always);
    put(g, cyl(.5, .36, .62, 14), china, 0, .31, 0);
    put(g, cyl(.54, .54, .09, 14), gilt, 0, .64, 0);
    put(g, cyl(.07, .1, .45, 6), trunk, 0, .85, 0);
    const shell = (d, i, n, out) => { // rải đều trên mặt tán hình nón tròn
      const q = (i + .5) / n, a = i * 2.39996, r = (.12 + Math.sin(Math.min(1, q * 1.12) * Math.PI) * .2 + (1 - q) * .38) * out;
      d.position.set(Math.cos(a) * r, 1 + q * 1.45, Math.sin(a) * r);
    };
    many(g, speck, leaf, 170, (d, i) => { shell(d, i, 170, .82 + Math.random() * .2); d.scale.setScalar(.14 + Math.random() * .06); d.rotation.set(i, i * 2, 0); });
    many(g, ball, orange, 30, (d, i) => { shell(d, i, 30, 1.16); d.scale.setScalar(.078); });
  }

  // ---------- chum nước ----------
  const jars = group(9.3, -2.6, 7);
  const belly = new THREE.LatheGeometry([[0, 0], [.3, 0], [.5, .25], [.55, .55], [.44, .85], [.28, .96], [.34, 1.04], [.3, 1.06]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  for (const [x, z, s] of [[-.45, 0, 1], [.5, -.15, .82], [.15, .55, .6]]) {
    const jar = put(jars, belly, clay, x, 0, z);
    jar.scale.setScalar(s);
    put(jars, cyl(.33 * s, .33 * s, .07, 16), wood, x, 1.08 * s, z);
  }

  // ---------- khóm tre sau tường ----------
  for (const [a, n] of [[-1.55, 9], [-.95, 11], [-.42, 8], [.42, 8], [.95, 11], [1.55, 9]]) {
    const g = group(Math.sin(Math.PI + a) * (WALL_R + 1.5), Math.cos(Math.PI + a) * (WALL_R + 1.5), WALL_R - 2);
    const stems = Array.from({ length: n }, () => ({
      x: (Math.random() - .5) * 2.2, z: (Math.random() - .5) * .9, h: 3.6 + Math.random() * 2.6, lean: (Math.random() - .5) * .22,
    }));
    const lean = (s, y) => s.x - Math.sin(s.lean) * (y - s.h / 2);
    many(g, cyl(.065, .08, 1, 6), bamboo, n, (d, i) => {
      const s = stems[i];
      d.position.set(s.x, s.h / 2, s.z); d.rotation.z = s.lean; d.scale.y = s.h;
    });
    many(g, new THREE.TorusGeometry(.078, .016, 4, 8), leaf, n * 4, (d, i) => { // đốt tre
      const s = stems[i % n], y = s.h * (.2 + Math.floor(i / n) * .2);
      d.position.set(lean(s, y), y, s.z); d.rotation.x = Math.PI / 2;
    });
    many(g, new THREE.ConeGeometry(.09, .72, 4), leaf, n * 16, (d, i) => {
      const s = stems[i % n], y = s.h * (.62 + Math.random() * .42);
      d.position.set(lean(s, y) + (Math.random() - .5) * .9, y, s.z + (Math.random() - .5) * .7);
      d.rotation.set((Math.random() - .5) * 1.2, Math.random() * 6, 1.6 + Math.random() * 1.1);
      d.scale.z = .25;
    });
  }

  paintGround(scene, lights);

  // ---------- trời đêm ----------
  // vòm trời chuyển màu: chân trời còn ửng đèn làng, lên cao xanh thẫm
  const dome = new THREE.SphereGeometry(55, 32, 24), tone = [], c = new THREE.Color(), up = dome.attributes.position;
  const STOPS = [[-1, 0x0b1f24], [0, 0x23434e], [.07, 0x3b4a5c], [.2, 0x17304a], [.5, 0x0a1830], [1, 0x050a1a]].map(([h, hex]) => [h, new THREE.Color(hex)]);
  for (let i = 0; i < up.count; i++) {
    const h = up.getY(i) / 55, n = Math.max(1, STOPS.findIndex(([at]) => at >= h)), [h0, c0] = STOPS[n - 1], [h1, c1] = STOPS[n];
    c.lerpColors(c0, c1, Math.min(1, Math.max(0, (h - h0) / (h1 - h0))));
    tone.push(c.r, c.g, c.b);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  put(scene, dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })).renderOrder = -1;
  // bóng làng xa: mái rạ, cây đa, hàng cau, vài ô cửa còn sáng đèn
  const village = canvasTexture(2048, 256, (g, w, h) => {
    let seed = 7;
    const any = (a, b) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a); // vẽ lại vẫn ra đúng làng ấy
    const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    for (const [color, base, size] of [['#1c3540', 40, .8], ['#10252b', 0, 1]]) { // lớp xa nhạt hơn lớp gần
      g.fillStyle = g.strokeStyle = color;
      g.fillRect(0, h - 46 - base * .5, w, 46 + base * .5);
      for (let x = 20; x < w - 20; x += any(60, 120) * size) {
        const y = h - 42 - base * .5, what = any(0, 1);
        if (what < .42) { // nhà mái rạ
          const half = any(34, 62) * size, tall = any(30, 52) * size;
          g.fillRect(x - half * .72, y - tall * .5, half * 1.44, tall * .6);
          g.beginPath(); g.moveTo(x - half, y - tall * .45); g.lineTo(x - half * .5, y - tall); g.lineTo(x + half * .5, y - tall); g.lineTo(x + half, y - tall * .45); g.fill();
          if (base === 0 && any(0, 1) < .6) { g.fillStyle = '#ffb85c'; g.fillRect(x - 6, y - tall * .36, 11, 11); g.fillStyle = color; }
        } else if (what < .68) { // cau
          const tall = any(90, 160) * size, lean = any(-10, 10);
          g.lineWidth = 5 * size;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * .3, y - tall * .6, x + lean, y - tall); g.stroke();
          g.lineWidth = 4 * size;
          for (let i = 0; i < 6; i++) {
            const a = Math.PI + (i / 5) * Math.PI, far = any(24, 36) * size;
            g.beginPath(); g.moveTo(x + lean, y - tall); g.quadraticCurveTo(x + lean + Math.cos(a) * far * .7, y - tall + Math.sin(a) * far * .8, x + lean + Math.cos(a) * far, y - tall + Math.sin(a) * far * .2 + 10); g.stroke();
          }
        } else { // cây đa, khóm tre
          const r = any(28, 50) * size;
          g.fillRect(x - 6, y - r, 12, r);
          for (let i = 0; i < 9; i++) dot(x + any(-r, r), y - r - any(0, r * .7), any(r * .35, r * .62));
        }
      }
    }
  });
  village.wrapS = THREE.RepeatWrapping;
  village.repeat.set(2, 1);
  put(scene, new THREE.CylinderGeometry(30, 30, 9, 64, 1, true), new THREE.MeshBasicMaterial({ map: village, side: THREE.BackSide, alphaTest: .5, fog: false }), 0, FLOOR + 4.5, 0);
  const moon = put(scene, new THREE.CircleGeometry(1.7, 40), new THREE.MeshBasicMaterial({ color: 0xfff3cf, fog: false }), -13, 11, -34);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.setScalar(13);
  halo.position.copy(moon.position);
  scene.add(halo);
  const sky = new THREE.BufferGeometry();
  sky.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 260 }, () => {
    const a = Math.random() * Math.PI * 2, up = .06 + Math.random() * .9;
    return [Math.sin(a) * Math.cos(up) * 60, Math.sin(up) * 45, Math.cos(a) * Math.cos(up) * 60];
  }).flat(), 3));
  scene.add(new THREE.Points(sky, new THREE.PointsMaterial({ color: 0xdfeaff, size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: .8 })));

  // ---------- đom đóm ----------
  const bugs = Array.from({ length: 36 }, () => {
    const a = Math.random() * Math.PI * 2, r = 7 + Math.random() * 7;
    return { x: Math.sin(a) * r, y: -.9 + Math.random() * 2.2, z: Math.cos(a) * r, p: Math.random() * 9 };
  });
  const swarm = new THREE.BufferGeometry();
  const where = new THREE.Float32BufferAttribute(new Float32Array(bugs.length * 3), 3);
  swarm.setAttribute('position', where);
  const flies = new THREE.Points(swarm, new THREE.PointsMaterial({ map: glow, color: 0xd8ff7a, size: .55, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flies.frustumCulled = false;
  scene.add(flies);
  const drift = (t) => {
    bugs.forEach((b, i) => where.setXYZ(i, b.x + Math.sin(t * .35 + b.p) * .9, b.y + Math.sin(t * .9 + b.p * 2) * .3, b.z + Math.cos(t * .28 + b.p) * .9));
    where.needsUpdate = true;
  };
  drift(0);

  return {
    /** `near`: ống kính đang đi vòng quanh thì là khoảng cách của nó tới tâm bàn, ngồi yên thì 0. */
    update(clock, camera, near) {
      if (!calm) drift(clock);
      for (const h of hidden) h.g.visible = !((near || h.always) && (h.x * camera.position.x + h.z * camera.position.z) / h.r > h.past);
    },
  };
}

// Xe kart dựng hoàn toàn bằng mã: mũi tròn, ốp hông, máy và ống xả sau đuôi, bánh mập, người lái ngồi lộ thiên.
// Xe quay mũi về +X, bên phải tay lái là +Z. Đội, màu sơn và người lái là của riêng trò này, không lấy của ai.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TEAMS = [
  { name: 'Rồng Đỏ', main: '#b3121b', trim: '#f2c14e', dark: '#2a0507' },
  { name: 'Sóng Xanh', main: '#0b4fbf', trim: '#35e0d0', dark: '#04142e' },
  { name: 'Cọp Vàng', main: '#f0a500', trim: '#141414', dark: '#3a2800' },
  { name: 'Lá Bạc', main: '#c4ccd2', trim: '#0f8a5f', dark: '#1b2226' },
  { name: 'Đêm Tím', main: '#38186e', trim: '#ff4fa3', dark: '#12081f' },
  { name: 'Bão Cam', main: '#ee5a12', trim: '#f4f4f4', dark: '#2b1003' },
];
export const teamOf = (index) => TEAMS[index % TEAMS.length];

const canvasTexture = (w, h, paint, { repeat = false, srgb = true } = {}) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};

/** Sợi carbon đan chéo. */
const carbonTexture = () => canvasTexture(64, 64, (g) => {
  g.fillStyle = '#101113'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const across = ((x + y) / 8) % 2 === 0;
      const grad = g.createLinearGradient(x, y, across ? x + 8 : x, across ? y : y + 8);
      grad.addColorStop(0, '#17181b'); grad.addColorStop(.5, '#34363b'); grad.addColorStop(1, '#17181b');
      g.fillStyle = grad; g.fillRect(x, y, 8, 8);
    }
  }
}, { repeat: true });

/** Sơn mũi và ốp hông: u chạy từ đuôi tới mũi, giữa ảnh là nóc, 1/4 và 3/4 là hai hông. */
const liveryTexture = (team, number) => canvasTexture(1024, 512, (g, w, h) => {
  g.fillStyle = team.main; g.fillRect(0, 0, w, h);
  g.fillStyle = team.dark; g.fillRect(0, 0, w, h * .1); g.fillRect(0, h * .9, w, h * .1);
  g.fillStyle = team.trim; g.fillRect(0, h * .47, w, h * .06);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // số xe trên mũi, đọc từ ghế lái
  g.save();
  g.translate(w * .82, h * .5); g.rotate(Math.PI / 2);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 54, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#111'; g.font = 'italic 900 62px system-ui, sans-serif'; g.fillText(String(number), 0, 4);
  g.restore();
  for (const [side, flip] of [[.75, false], [.25, true]]) {
    g.save();
    g.translate(w * .5, h * side);
    if (flip) g.rotate(Math.PI);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 7;
    g.font = 'italic 900 58px system-ui, sans-serif';
    g.strokeText('XÓM QUẬY', 0, -4); g.fillText('XÓM QUẬY', 0, -4);
    g.fillStyle = team.trim; g.font = '800 30px system-ui, sans-serif';
    g.fillText(team.name.toUpperCase(), 0, 46);
    g.restore();
  }
});

/** Hông lốp: vạch vàng và chữ. Ảnh quấn quanh bánh, dòng ảnh ứng với vị trí trên tiết diện lốp. */
const tyreTexture = () => canvasTexture(1024, 256, (g, w, h) => {
  g.fillStyle = '#141416'; g.fillRect(0, 0, w, h);
  for (const v of [.15, .85]) {
    const y = (1 - v) * h;
    g.fillStyle = '#f2c230'; g.fillRect(0, y - 2, w, 5);
    g.fillStyle = '#e8e8e8'; g.font = '800 17px system-ui, sans-serif'; g.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) g.fillText('XÓM QUẬY', i * w / 4 + 20, y + (v > .5 ? 14 : -14));
    for (let i = 0; i < 4; i++) g.fillRect(i * w / 4 + 170, y - 6, 60, 12);
  }
});

let shared = null;
function materials(low) {
  if (shared && shared.low === low) return shared;
  const carbon = carbonTexture();
  carbon.repeat.set(6, 6);
  shared = {
    low,
    carbon: new THREE.MeshStandardMaterial({ map: carbon, metalness: .55, roughness: .36, envMapIntensity: .9 }),
    black: new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: .75 }),
    metal: new THREE.MeshStandardMaterial({ color: '#8d939b', metalness: .95, roughness: .3 }),
    rim: new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: .9, roughness: .3 }),
    tyre: new THREE.MeshStandardMaterial({ map: tyreTexture(), roughness: .9, metalness: 0 }),
    skin: new THREE.MeshStandardMaterial({ color: '#f1c29a', roughness: .65 }),
    white: new THREE.MeshStandardMaterial({ color: '#f7f7f4', roughness: .4 }),
  };
  return shared;
}

const paintMaterial = (low, opts) => (low
  ? new THREE.MeshStandardMaterial({ metalness: .22, roughness: .36, ...opts })
  : new THREE.MeshPhysicalMaterial({ metalness: .18, roughness: .38, clearcoat: .8, clearcoatRoughness: .09, ...opts }));

/** Thân lượn: mỗi trạm là [x, nửa rộng, đáy, nóc, độ vuông, lệch z]; nối thành ống rồi bịt hai đầu. */
function loft(stations, { around = 24, smooth = 5, uFrom = null, uTo = null } = {}) {
  const rows = [];
  const spline = (i, t, k) => {
    const p = (j) => stations[Math.max(0, Math.min(stations.length - 1, j))][k] ?? (k === 4 ? 2.6 : 0);
    const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2), t2 = t * t, t3 = t2 * t;
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  };
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < smooth; j++) rows.push([0, 1, 2, 3, 4, 5].map((k) => spline(i, j / smooth, k)));
  }
  rows.push([0, 1, 2, 3, 4, 5].map((k) => spline(stations.length - 2, 1, k)));
  const x0 = uFrom ?? rows[0][0], x1 = uTo ?? rows.at(-1)[0];
  const pos = [], uv = [], index = [];
  for (const [x, w, lo, hi, n, z0] of rows) {
    const mid = (lo + hi) / 2, half = Math.max(.002, (hi - lo) / 2), e = 2 / Math.max(1.5, n);
    for (let a = 0; a <= around; a++) {
      const angle = -Math.PI / 2 + a / around * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle);
      pos.push(x, mid + half * Math.sign(s) * Math.abs(s) ** e, z0 + Math.max(.002, w) * Math.sign(c) * Math.abs(c) ** e);
      uv.push((x - x0) / (x1 - x0), a / around);
    }
  }
  const ring = around + 1;
  const forward = rows.at(-1)[0] > rows[0][0];
  const tri = (a, b, c) => (forward ? index.push(a, c, b) : index.push(a, b, c));
  for (let i = 0; i < rows.length - 1; i++) {
    for (let a = 0; a < around; a++) {
      const p = i * ring + a, q = p + ring;
      tri(p, p + 1, q); tri(p + 1, q + 1, q);
    }
  }
  for (const [row, first] of [[0, true], [rows.length - 1, false]]) {
    const [x, , lo, hi, , z0] = rows[row], c = pos.length / 3;
    pos.push(x, (lo + hi) / 2, z0);
    uv.push((x - x0) / (x1 - x0), .5);
    for (let a = 0; a < around; a++) {
      const p = row * ring + a;
      if (first) tri(c, p + 1, p); else tri(c, p, p + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Tấm phẳng cắt theo hình nhìn ngang (x, y), dày `thick` theo z. */
function plate(points, thick, z = 0) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, z - thick / 2);
  return geo;
}
/** Tấm nằm ngang cắt theo hình nhìn từ trên (x, z). */
function slab(points, thick, y) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  return geo;
}

const up = new THREE.Vector3(0, 1, 0);
/** Thanh tròn (hoặc dẹt) nối hai điểm: trục, tay chân. */
function rod(a, b, radius, flat = 1) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from), length = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, length, 8, 1);
  geo.scale(1, 1, flat);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
  geo.translate(...from.add(to).multiplyScalar(.5).toArray());
  return geo;
}
const box = (w, h, d, x, y, z, ry = 0) => {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (ry) geo.rotateY(ry);
  geo.translate(x, y, z);
  return geo;
};
const both = (make) => [make(1), make(-1)];
const merge = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);

// hình học chung cho mọi xe, chỉ dựng một lần
let bodyParts = null;
function parts() {
  if (bodyParts) return bodyParts;
  const tube = (points, radius) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, radius, 10);
  const ball = (radius, x, y, z) => new THREE.SphereGeometry(radius, 14, 10).translate(x, y, z);

  // mũi tròn và hai ốp hông, sơn chung một ảnh
  const uv = { uFrom: -2, uTo: 2.2 };
  const nose = loft([
    [2.15, .18, .24, .42, 2.6, 0], [1.95, .38, .2, .58, 3, 0], [1.45, .46, .2, .70, 3, 0], [1.0, .42, .2, .76, 3, 0], [.72, .34, .22, .66, 3, 0],
  ], uv);
  const pods = both((side) => loft([
    [.86, .12, .24, .46, 3, side * .8], [.6, .25, .18, .62, 3.4, side * .82], [0, .28, .18, .68, 3.4, side * .83],
    [-.55, .23, .18, .62, 3.4, side * .8], [-.78, .1, .24, .46, 3, side * .76],
  ], uv));
  const paint = merge([nose, ...pods]);

  // sàn, ghế, lòng máy, trục lái, miệng ống xả
  const carbon = merge([
    slab([[1.95, -.34], [.95, -.62], [-.95, -.62], [-1.75, -.44], [-1.75, .44], [-.95, .62], [.95, .62], [1.95, .34]], .12, .18),
    rod([.95, .5, 0], [.34, .95, 0], .04),
    ...both((side) => rod([-1.72, .55, side * .46], [-1.88, 1.14, side * .46], .04)),
  ]);
  const black = merge([
    plate([[-.86, .24], [-.52, .24], [-.56, .46], [-.72, 1.08], [-.98, 1.04]], .66),
    box(.62, .34, .72, -1.38, .5, 0),
    ...both((side) => new THREE.CircleGeometry(.085, 16).rotateY(-Math.PI / 2).translate(-2.085, .76, side * .31)),
  ]);
  const metal = merge([
    tube([[1.85, .32, -.78], [2.2, .3, -.48], [2.32, .3, 0], [2.2, .3, .48], [1.85, .32, .78]], .085),
    tube([[-1.85, .36, -.82], [-2.0, .36, 0], [-1.85, .36, .82]], .08),
    ...both((side) => rod([-1.45, .62, side * .28], [-2.08, .76, side * .31], .115)),
    ...[-.22, 0, .22].map((z) => rod([-1.38, .66, z], [-1.38, .86, z], .085)),
    ...both((side) => rod([1.4, .4, side * .2], [1.4, .4, side * .82], .06)),
    ...both((side) => rod([-1.38, .5, side * .2], [-1.38, .5, side * .82], .075)),
  ]);
  const rim = tube([[-.985, 1.06, -.33], [-1.0, 1.1, 0], [-.985, 1.06, .33]], .05); // viền lưng ghế
  const wing = box(.42, .07, 1.5, 0, 0, 0);
  const ends = merge(both((side) => box(.46, .26, .06, 0, .02, side * .77)));
  // vô lăng nằm trong mặt phẳng y–z, nan ngang
  const wheelRing = merge([new THREE.TorusGeometry(.2, .032, 8, 28).rotateY(Math.PI / 2), box(.03, .04, .4, 0, 0, 0)]);

  // người lái: thân, tay chân (bộ đồ), đầu tròn đội mũ hở mặt
  const suit = merge([
    new THREE.CapsuleGeometry(.25, .34, 6, 14).rotateZ(.22).translate(-.5, .82, 0),
    ...both((side) => merge([
      rod([-.5, 1.04, side * .27], [-.12, .84, side * .36], .09), rod([-.12, .84, side * .36], [.27, .96, side * .19], .075),
      ball(.095, -.12, .84, side * .36), ball(.11, -.5, 1.03, side * .26),
      rod([-.48, .56, side * .17], [.2, .7, side * .22], .12), rod([.2, .7, side * .22], [.72, .44, side * .22], .1), ball(.11, .2, .7, side * .22),
    ])),
  ]);
  const gloves = merge(both((side) => ball(.1, .28, .97, side * .19)));
  const shoes = merge(both((side) => new THREE.CapsuleGeometry(.09, .14, 4, 10).rotateZ(-1.1).translate(.82, .44, side * .22)));
  const skin = new THREE.SphereGeometry(.3, 24, 18);
  const helmet = merge([
    new THREE.SphereGeometry(.335, 28, 10, 0, Math.PI * 2, 0, Math.PI * .34),
    new THREE.SphereGeometry(.335, 24, 10, -Math.PI * .64, Math.PI * 1.28, Math.PI * .34, Math.PI * .38),
  ]);
  const stripe = new THREE.TorusGeometry(.338, .032, 8, 28, Math.PI * .72).rotateZ(Math.PI * .24);
  const white = merge(both((side) => ball(.078, .245, .02, side * .11)));
  const pupil = merge([
    ...both((side) => ball(.042, .31, .02, side * .11)),
    new THREE.TorusGeometry(.085, .016, 6, 14, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(.278, -.095, 0),
  ]);

  // bánh: tiết diện lốp xoay tròn quanh trục
  const tyre = (width) => {
    const h = width / 2, radius = .36;
    const profile = [[.232, -h + .025], [.3, -h], [radius - .045, -h], [radius - .012, -h + .028], [radius, -h + .085], [radius, 0],
      [radius, h - .085], [radius - .012, h - .028], [radius - .045, h], [.3, h], [.232, h - .025]];
    const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 32);
    geo.rotateX(Math.PI / 2);
    return geo;
  };
  const dish = (width, side) => {
    const face = width / 2 - .045;
    const cover = new THREE.LatheGeometry([[0, face + .06], [.07, face + .05], [.11, face - .005], [.19, face - .02], [.236, face + .012]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
    cover.rotateX(Math.PI / 2);
    if (side < 0) cover.rotateY(Math.PI);
    const spokes = Array.from({ length: 5 }, (_, i) => {
      const a = i / 5 * Math.PI * 2;
      return rod([Math.cos(a) * .07, Math.sin(a) * .07, side * (face + .02)], [Math.cos(a) * .22, Math.sin(a) * .22, side * face], .028, .5);
    });
    const barrel = new THREE.CylinderGeometry(.233, .233, width - .1, 24, 1, true).rotateX(Math.PI / 2);
    return merge([cover, barrel, ...spokes]);
  };
  const wheels = {};
  for (const [name, width, radius] of [['front', .4, .4], ['rear', .5, .5]]) {
    // lốp dựng theo bánh bán kính .36 rồi phóng theo mặt bánh, bề ngang giữ nguyên
    const k = radius / .36, grow = (g) => g.scale(k, k, 1);
    wheels[name] = { tyre: grow(tyre(width)), dish: { 1: grow(dish(width, 1)), [-1]: grow(dish(width, -1)) }, ring: grow(new THREE.TorusGeometry(.243, .014, 8, 32)), width, radius };
  }
  bodyParts = { paint, carbon, black, metal, rim, wing, ends, wheelRing, suit, gloves, shoes, skin, helmet, stripe, white, pupil, wheels };
  return bodyParts;
}

/** Dựng một chiếc xe. Trả về group cùng những chỗ cử động được. */
export function makeCar(index, { low = false } = {}) {
  const team = teamOf(index), mate = Math.floor(index / TEAMS.length) % 2, number = 7 + index * 3 + mate;
  const m = materials(low), geo = parts();
  const livery = liveryTexture(team, number);
  const paint = paintMaterial(low, { map: livery });
  const solid = paintMaterial(low, { color: team.main });
  const trim = paintMaterial(low, { color: mate ? '#f4f4f4' : team.trim });
  const group = new THREE.Group(), body = new THREE.Group();
  group.rotation.order = 'YZX'; // xoay hướng trước, rồi mới ngóc chúi theo thân xe
  const add = (parent, g, mat, shadow = true) => {
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = shadow;
    mesh.receiveShadow = !low;
    parent.add(mesh);
    return mesh;
  };
  add(body, geo.paint, paint);
  add(body, geo.carbon, m.carbon);
  add(body, geo.black, m.black);
  add(body, geo.metal, m.metal);
  add(body, geo.rim, trim, false);

  // cánh gió nhỏ sau đuôi, vểnh lên khi đang bứt tốc
  const flap = new THREE.Group();
  flap.position.set(-1.9, 1.17, 0);
  add(flap, geo.wing, trim);
  add(flap, geo.ends, solid, false);
  body.add(flap);

  const steering = new THREE.Group(), turn = new THREE.Group();
  steering.position.set(.31, .98, 0);
  steering.rotation.z = .55;
  add(turn, geo.wheelRing, m.black, false);
  steering.add(turn);
  body.add(steering);

  const driver = new THREE.Group(), head = new THREE.Group();
  add(driver, geo.suit, solid);
  add(driver, geo.gloves, m.white, false);
  add(driver, geo.shoes, m.black, false);
  head.position.set(-.46, 1.45, 0);
  add(head, geo.skin, m.skin);
  add(head, geo.helmet, trim);
  add(head, geo.stripe, solid, false);
  add(head, geo.white, m.white, false);
  add(head, geo.pupil, m.black, false);
  driver.add(head);
  body.add(driver);

  // đèn đỏ sau đuôi: sáng lên khi đạp phanh
  const lamp = new THREE.MeshStandardMaterial({ color: '#3a0505', emissive: '#ff1505', emissiveIntensity: 0 });
  add(body, box(.06, .12, .34, -1.71, .55, 0), lamp, false);
  group.add(body);

  // bóng tối sát gầm cho xe "dính" xuống đường cả khi máy yếu không đổ bóng thật
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 2.6).rotateX(-Math.PI / 2), contactShadow());
  shade.position.set(0, .025, 0);
  shade.renderOrder = 1;
  group.add(shade);

  const heat = new THREE.MeshStandardMaterial({ color: team.trim, emissive: '#ff5a10', emissiveIntensity: 0, metalness: .4, roughness: .35 });
  const wheels = [];
  for (const [x, side, kind] of [[1.4, 1, 'front'], [1.4, -1, 'front'], [-1.38, 1, 'rear'], [-1.38, -1, 'rear']]) {
    const w = geo.wheels[kind], steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.set(x, w.radius, side * .91);
    add(spin, w.tyre, m.tyre);
    add(spin, w.dish[side], m.rim, false);
    add(spin, w.ring, heat, false).position.z = side * (w.width / 2 - .028);
    steer.add(spin);
    group.add(steer);
    wheels.push({ steer, spin, front: kind === 'front', side, radius: w.radius });
  }
  return {
    group, body, driver, head, turn, flap, wheels, lamp, heat, team, number,
    dispose() { livery.dispose(); for (const x of [paint, solid, trim, lamp, heat]) x.dispose(); },
  };
}

let shadowMat = null;
function contactShadow() {
  if (shadowMat) return shadowMat;
  const map = canvasTexture(256, 128, (g, w, h) => {
    g.filter = 'blur(14px)';
    g.fillStyle = 'rgba(0,0,0,.75)';
    g.beginPath(); g.roundRect(34, 30, w - 68, h - 60, 26); g.fill();
    for (const x of [60, 196]) for (const y of [32, 96]) { g.beginPath(); g.roundRect(x - 22, y - 13, 44, 26, 8); g.fill(); }
  });
  shadowMat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return shadowMat;
}

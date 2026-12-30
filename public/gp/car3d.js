// Xe công thức dựng hoàn toàn bằng mã: thân lượn theo tiết diện, cánh nhiều tầng, halo, bánh có mâm và hông lốp.
// Xe quay mũi về +X, bên phải tay lái là +Z. Đội và màu sơn là của riêng trò này, không lấy của ai.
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

/** Sơn thân xe: u chạy từ đuôi tới mũi, giữa ảnh là nóc, 1/4 và 3/4 là hai hông. */
const liveryTexture = (team, number) => canvasTexture(1024, 512, (g, w, h) => {
  g.fillStyle = team.main; g.fillRect(0, 0, w, h);
  // bụng xe tối màu
  g.fillStyle = team.dark; g.fillRect(0, 0, w, h * .1); g.fillRect(0, h * .9, w, h * .1);
  // sọc dọc nóc
  g.fillStyle = team.trim; g.fillRect(0, h * .485, w, h * .03);
  g.fillRect(w * .78, h * .42, w * .22, h * .16);
  for (const [side, flip] of [[.75, false], [.25, true]]) {
    g.save();
    g.translate(w / 2, h * side);
    if (flip) g.rotate(Math.PI);
    const dir = flip ? -1 : 1; // hông bên kia vẽ ngược nên toạ độ dọc thân cũng ngược
    g.fillStyle = team.trim;
    g.beginPath();
    g.moveTo(-w * .5 * dir, h * .07); g.lineTo(w * .1 * dir, h * .07); g.lineTo(w * .24 * dir, -h * .02);
    g.lineTo(w * .2 * dir, -h * .02); g.lineTo(w * .07 * dir, h * .04); g.lineTo(-w * .5 * dir, h * .04);
    g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 6;
    g.font = 'italic 900 76px system-ui, sans-serif';
    g.strokeText(String(number), w * .2 * dir, -h * .035); g.fillText(String(number), w * .2 * dir, -h * .035);
    g.font = 'italic 800 42px system-ui, sans-serif';
    g.fillText('XÓM QUẬY', -w * .1 * dir, -h * .03);
    g.font = '700 24px system-ui, sans-serif';
    g.fillStyle = team.trim;
    g.fillText(team.name.toUpperCase(), -w * .3 * dir, h * .11);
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
    rim: new THREE.MeshStandardMaterial({ color: '#24262b', metalness: .9, roughness: .28 }),
    tyre: new THREE.MeshStandardMaterial({ map: tyreTexture(), roughness: .9, metalness: 0 }),
    visor: new THREE.MeshStandardMaterial({ color: '#0c1322', metalness: 1, roughness: .08 }),
    glass: new THREE.MeshStandardMaterial({ color: '#cfe6ff', metalness: 1, roughness: .05 }),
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

/** Cánh khí động: tiết diện cong kéo ngang theo sải, hai đầu vuốt về sau và vểnh lên. */
function wing(chord, span, { thick = .035, sweep = 0, lift = 0, angle = 0 } = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(chord / 2, 0);
  shape.quadraticCurveTo(chord * .28, thick * 1.1, -chord / 2, thick * .25);
  shape.lineTo(-chord / 2, 0);
  shape.quadraticCurveTo(chord * .2, -thick * .2, chord / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, steps: 16, curveSegments: 6 });
  geo.translate(0, 0, -span / 2);
  geo.rotateZ(angle);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = Math.abs(p.getZ(i)) / (span / 2);
    p.setXY(i, p.getX(i) - sweep * t * t, p.getY(i) + lift * t * t * t);
  }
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
/** Thanh tròn (hoặc dẹt) nối hai điểm: tay đòn treo, trụ đỡ. */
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
  // mũi và khoang lái
  const nose = loft([
    [2.86, .07, .25, .31, 2.2, 0], [2.62, .12, .23, .37, 2.4, 0], [2.0, .19, .24, .49, 2.6, 0], [1.3, .28, .18, .62, 2.8, 0],
    [.72, .37, .12, .70, 3, 0], [.35, .43, .10, .66, 3.2, 0], [-.3, .45, .10, .66, 3.2, 0], [-.55, .42, .10, .78, 3, 0],
  ], { uFrom: -2.3, uTo: 2.86 });
  // nắp máy vuốt về đuôi, trên có cửa hút gió
  const cover = loft([
    [-.42, .17, .55, 1.08, 2.4, 0], [-.6, .26, .30, 1.06, 2.4, 0], [-1.05, .28, .18, .88, 2.6, 0], [-1.6, .20, .20, .66, 2.6, 0],
    [-2.05, .12, .26, .50, 2.6, 0], [-2.3, .08, .30, .44, 2.4, 0],
  ], { uFrom: -2.3, uTo: 2.86 });
  // hai hông: miệng gió to phía trước, thót dần về đuôi
  const pods = both((side) => loft([
    [.62, .24, .26, .60, 3.4, side * .66], [.35, .31, .14, .62, 3, side * .66], [-.3, .32, .10, .58, 2.8, side * .62],
    [-.95, .23, .10, .44, 2.6, side * .50], [-1.55, .10, .12, .30, 2.4, side * .36],
  ], { uFrom: -2.3, uTo: 2.86 }));
  const fin = plate([[-.5, .98], [-1.05, 1.06], [-1.85, .80], [-1.9, .55], [-1.3, .66], [-.6, .9]], .025);
  const paint = merge([nose, cover, ...pods, fin]);

  // cánh trước: ba tầng và hai tấm chắn đầu cánh
  const frontPaint = merge([
    wing(.24, 1.9, { sweep: .2, lift: .03, angle: -.32 }).translate(2.42, .235, 0),
    ...both((side) => plate([[2.78, .08], [2.66, .30], [2.14, .40], [2.02, .36], [2.02, .08]], .03, side * .965)),
  ]);
  const rearPaint = merge([
    ...both((side) => plate([[-2.12, .98], [-2.56, 1.02], [-2.62, .72], [-2.42, .42], [-2.26, .45], [-2.2, .74]], .028, side * .56)),
    wing(.36, 1.1, { thick: .05, angle: -.18 }).translate(-2.34, .86, 0),
  ]);

  const carbon = merge([
    // sàn xe và mép sàn
    slab([[1.35, -.34], [.75, -.93], [-1.0, -.93], [-1.2, -.66], [-1.9, -.5], [-2.35, -.46], [-2.35, .46], [-1.9, .5], [-1.2, .66], [-1.0, .93], [.75, .93], [1.35, .34]], .05, .07),
    ...both((side) => box(1.5, .09, .03, -.12, .14, side * .92)),
    // bộ khuếch tán dưới đuôi
    ...[-.34, -.17, 0, .17, .34].map((z) => plate([[-2.0, .08], [-2.5, .28], [-2.5, .08]], .015, z)),
    wing(.3, 1.9, { sweep: .18, angle: -.1 }).translate(2.62, .14, 0), // tầng dưới cùng của cánh trước
    ...both((side) => rod([2.6, .3, side * .1], [2.52, .16, side * .3], .022, 2.2)),
    wing(.2, .92, { angle: -.25 }).translate(-2.3, .5, 0),
    ...both((side) => rod([-2.1, .42, side * .1], [-2.3, .86, side * .12], .022, 2.6)),
    // tay đòn treo trước và sau
    ...both((side) => merge([
      rod([2.12, .46, side * .16], [1.93, .50, side * .78], .018, 2), rod([1.52, .48, side * .22], [1.9, .50, side * .78], .018, 2),
      rod([2.1, .22, side * .14], [1.93, .24, side * .80], .018, 2), rod([1.45, .2, side * .24], [1.9, .24, side * .80], .018, 2),
      rod([1.9, .26, side * .76], [1.62, .55, side * .22], .02), rod([1.66, .38, side * .3], [1.72, .36, side * .78], .014),
      rod([-1.3, .44, side * .2], [-1.58, .48, side * .72], .022, 2), rod([-1.95, .42, side * .14], [-1.62, .48, side * .72], .022, 2),
      rod([-1.25, .2, side * .3], [-1.58, .24, side * .72], .022, 2), rod([-1.6, .32, side * .12], [-1.6, .34, side * .76], .045),
    ])),
    // gương và cuống gương
    ...both((side) => merge([rod([.55, .58, side * .4], [.6, .76, side * .66], .014), box(.09, .09, .2, .6, .8, side * .72)])),
    // bộ phận camera trên nắp máy
    box(.14, .06, .34, -.55, 1.16, 0), rod([-.55, 1.06, 0], [-.55, 1.15, 0], .025),
  ]);
  const black = merge([
    // miệng hút gió hai hông, cửa hút trên đầu, lòng khoang lái
    ...both((side) => box(.02, .24, .34, .635, .43, side * .66)),
    box(.02, .2, .22, -.405, .9, 0),
    slab([[.52, -.2], [.52, .2], [.2, .26], [-.38, .24], [-.38, -.24], [.2, -.26]], .02, .655),
    box(.06, .16, .06, 1.98, .34, 0),
  ]);
  const metal = merge([
    // ống xả
    new THREE.CylinderGeometry(.07, .08, .22, 14, 1, true).rotateZ(Math.PI / 2).translate(-2.33, .4, 0),
    // tay lái
    box(.04, .12, .3, .33, .70, 0),
  ]);
  // vòng bảo vệ đầu (halo)
  const hoop = new THREE.CatmullRomCurve3([[-.42, .86, .33], [.02, .95, .36], [.45, .96, .25], [.66, .95, 0], [.45, .96, -.25], [.02, .95, -.36], [-.42, .86, -.33]].map((p) => new THREE.Vector3(...p)));
  const halo = merge([new THREE.TubeGeometry(hoop, 48, .038, 10), rod([.86, .62, 0], [.66, .95, 0], .035, .6), ...both((s) => rod([-.42, .86, s * .33], [-.5, .64, s * .34], .038))]);

  const flap = wing(.24, 1.1, { thick: .035, angle: -.52 }).translate(-.12, .02, 0); // gốc xoay ở mép trước
  const frontFlap = wing(.2, 1.9, { sweep: .2, lift: .05, angle: -.5 }).translate(-.1, 0, 0);

  // bánh: tiết diện lốp xoay tròn quanh trục
  const tyre = (radius, width) => {
    const h = width / 2;
    const profile = [[.232, -h + .025], [.3, -h], [radius - .045, -h], [radius - .012, -h + .028], [radius, -h + .085], [radius, 0],
      [radius, h - .085], [radius - .012, h - .028], [radius - .045, h], [.3, h], [.232, h - .025]];
    const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 36);
    geo.rotateX(Math.PI / 2);
    return geo;
  };
  const dish = (width, side) => {
    const face = width / 2 - .045;
    const cover = new THREE.LatheGeometry([[0, face + .035], [.05, face + .03], [.09, face - .015], [.19, face - .03], [.236, face + .012]].map(([r, y]) => new THREE.Vector2(r, y)), 28);
    cover.rotateX(Math.PI / 2);
    if (side < 0) cover.rotateY(Math.PI);
    const spokes = Array.from({ length: 9 }, (_, i) => {
      const a = i / 9 * Math.PI * 2;
      return rod([Math.cos(a) * .06, Math.sin(a) * .06, side * (face + .012)], [Math.cos(a + .35) * .22, Math.sin(a + .35) * .22, side * (face - .005)], .011, .5);
    });
    const barrel = new THREE.CylinderGeometry(.233, .233, width - .1, 24, 1, true).rotateX(Math.PI / 2);
    return merge([cover, barrel, ...spokes, new THREE.CylinderGeometry(.03, .03, .07, 8).rotateX(Math.PI / 2).translate(0, 0, side * (face + .045))]);
  };
  const wheels = {};
  for (const [name, width] of [['front', .38], ['rear', .48]]) {
    wheels[name] = { tyre: tyre(.36, width), dish: { 1: dish(width, 1), [-1]: dish(width, -1) }, ring: new THREE.TorusGeometry(.243, .012, 8, 36), width };
  }
  bodyParts = { paint, frontPaint, rearPaint, carbon, black, metal, halo, flap, frontFlap, wheels };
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
  group.rotation.order = 'YXZ';
  const add = (parent, g, mat, shadow = true) => {
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = shadow;
    mesh.receiveShadow = !low;
    parent.add(mesh);
    return mesh;
  };
  add(body, geo.paint, paint);
  add(body, geo.frontPaint, solid);
  add(body, geo.rearPaint, trim);
  add(body, geo.carbon, m.carbon);
  add(body, geo.black, m.black, false);
  add(body, geo.metal, m.metal, false);
  add(body, geo.halo, m.carbon);
  const flap = new THREE.Group();
  flap.position.set(-2.32, 1.0, 0);
  add(flap, geo.flap, solid);
  body.add(flap);
  const nose = new THREE.Group();
  nose.position.set(2.34, .3, 0);
  add(nose, geo.frontFlap, solid);
  body.add(nose);

  // người lái: vai, mũ bảo hiểm và kính
  const driver = new THREE.Group();
  driver.position.set(-.12, .84, 0);
  add(driver, new THREE.SphereGeometry(.165, 22, 16).scale(1.08, 1, .96), trim);
  add(driver, new THREE.SphereGeometry(.169, 20, 8, -Math.PI * .32 + Math.PI, Math.PI * .64, Math.PI * .34, Math.PI * .2).scale(1.09, 1, .98), m.visor, false);
  add(driver, new THREE.TorusGeometry(.163, .018, 8, 24).rotateX(Math.PI / 2).translate(0, .06, 0).scale(1.06, 1, .95), solid, false);
  add(body, box(.2, .1, .46, -.2, .66, 0), m.black, false);
  body.add(driver);

  // đèn đỏ sau đuôi: sáng lên khi đang gom điện hoặc đạp phanh
  const lamp = new THREE.MeshStandardMaterial({ color: '#3a0505', emissive: '#ff1505', emissiveIntensity: 0 });
  add(body, box(.05, .09, .12, -2.45, .28, 0), lamp, false);
  group.add(body);

  // bóng tối sát gầm cho xe "dính" xuống đường cả khi máy yếu không đổ bóng thật
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.3).rotateX(-Math.PI / 2), contactShadow());
  shade.position.set(.15, .025, 0);
  shade.renderOrder = 1;
  group.add(shade);

  const heat = new THREE.MeshStandardMaterial({ color: team.trim, emissive: '#ff5a10', emissiveIntensity: 0, metalness: .4, roughness: .35 });
  const wheels = [];
  for (const [x, side, kind] of [[1.9, 1, 'front'], [1.9, -1, 'front'], [-1.6, 1, 'rear'], [-1.6, -1, 'rear']]) {
    const w = geo.wheels[kind], steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.set(x, .36, side * (kind === 'front' ? .84 : .78));
    add(spin, w.tyre, m.tyre);
    add(spin, w.dish[side], m.rim, false);
    add(spin, w.ring, heat, false).position.z = side * (w.width / 2 - .028);
    steer.add(spin);
    group.add(steer);
    wheels.push({ steer, spin, front: kind === 'front', side });
  }
  return {
    group, body, driver, flap, nose, wheels, lamp, heat, team, number,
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
    for (const x of [58, 196]) for (const y of [30, 98]) { g.beginPath(); g.roundRect(x - 20, y - 12, 40, 24, 8); g.fill(); }
  });
  shadowMat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return shadowMat;
}

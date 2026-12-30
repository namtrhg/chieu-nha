// Cảnh riêng của ba đường: Chợ Đêm, Đỉnh Tuyết, Núi Lửa. Tất cả vẽ bằng mã.
// Phần chung (mặt đường, rào, khán đài, núi xa) nằm ở scenery.js; ở đây chỉ thêm đồ trang trí.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pointAt } from '/shared/gp/track.js';

const STALLS = [['PHỞ', '#c8102e'], ['BÁNH MÌ', '#0b6e4f'], ['CHÈ', '#8a2fa0'], ['TRÀ ĐÁ', '#1546a8'], ['BÚN CHẢ', '#a34a12'], ['ỐC', '#0d6b73']];

/** Tô màu cả khối để gộp nhiều hình khác màu vào một lần vẽ. */
function tinted(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * Hạt bay quanh máy quay (tuyết rơi, tàn lửa bốc lên): một khối hộp đi theo người nhìn, hạt ra mép này thì vào lại mép kia.
 */
function drift(ctx, { count, color, size, fall, sway }) {
  const { group, tex, paint, random, animated } = ctx;
  const box = 90, height = 28;
  const home = Array.from({ length: count }, () => [random() * box, random() * height, random() * box, .6 + random() * .8, random() * 7]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const dot = tex(paint(32, 32, (g, w) => {
    const grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grad.addColorStop(0, '#fff'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, w);
  }, { repeat: false }));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot, color, size, transparent: true, depthWrite: false }));
  points.frustumCulled = false;
  group.add(points);
  const wrap = (v, around) => around + ((v - around) % box + box * 1.5) % box - box / 2;
  animated.push((t, at) => {
    if (!at) return;
    const p = geo.attributes.position;
    home.forEach(([x, y, z, speed, phase], i) => {
      const h = ((y - fall * speed * t) % height + height) % height;
      p.setXYZ(i, wrap(x + Math.sin(t * speed + phase) * sway, at.x), h, wrap(z + Math.cos(t * .7 * speed + phase) * sway, at.z));
    });
    p.needsUpdate = true;
  });
}

/** Chỗ sát rào đủ trống để đặt đồ: không đè lên đoạn đường khác hay khán đài. Trả về null nếu vướng. */
function beside(ctx, s, side, gap) {
  const { track, near, taken } = ctx;
  const p = track.samples[pointAt(track, s).i], wall = side > 0 ? p.wallR : p.wallL;
  const at = pointAt(track, s, side * (wall + gap));
  if (near(at.x, at.y) < wall + gap - 1.5) return null;
  if (taken.some((t) => t.side === side && Math.abs(((s - t.s + track.length * 1.5) % track.length) - track.length / 2) < t.length / 2 + 6)) return null;
  return { x: at.x, y: at.y, h: at.h, side };
}

/** Đặt một khối tại nhiều chỗ, mặt trước quay vào đường. */
function along(ctx, geo, mat, spots, colors = null, cast = true) {
  const inst = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  spots.forEach((s, i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -s.h + (s.side > 0 ? 0 : Math.PI));
    inst.setMatrixAt(i, m.compose(v.set(s.x, 0, s.y), q, one));
    if (colors) inst.setColorAt(i, c.set(colors[i % colors.length]));
  });
  inst.castShadow = cast && !ctx.low;
  ctx.group.add(inst);
  return inst;
}

function market(ctx) {
  const { track, add, std, tex, paint, random, near, bounds, scatter, instances, animated, group, low } = ctx;

  // cổng đèn lồng bắc ngang đường
  const poles = [], ropes = [], lanterns = [];
  for (let s = 40; s < track.length - 20; s += low ? 110 : 62) {
    const p = track.samples[pointAt(track, s).i];
    const left = pointAt(track, s, -p.wallL - .6), right = pointAt(track, s, p.wallR + .6);
    for (const at of [left, right]) poles.push(new THREE.CylinderGeometry(.14, .18, 8, 8).translate(at.x, 4, at.y));
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(left.x, 8, left.y), new THREE.Vector3((left.x + right.x) / 2, 6.2, (left.y + right.y) / 2), new THREE.Vector3(right.x, 8, right.y));
    ropes.push(new THREE.TubeGeometry(curve, 16, .035, 4));
    for (let k = 1; k < 12; k++) {
      const v = curve.getPoint(k / 12);
      lanterns.push([v.x, v.y - .5, v.z]);
    }
  }
  add(mergeGeometries(poles), std({ color: '#3a2a22', roughness: .8 }), { cast: true });
  add(mergeGeometries(ropes), std({ color: '#1c1512' }), { receive: false });
  const lantern = new THREE.InstancedMesh(new THREE.SphereGeometry(.36, 10, 8).scale(1, .82, 1), new THREE.MeshBasicMaterial(), lanterns.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  lanterns.forEach(([x, y, z], i) => {
    lantern.setMatrixAt(i, m.makeTranslation(x, y, z));
    lantern.setColorAt(i, c.set(i % 4 === 3 ? '#ffb53a' : '#ff3a24').multiplyScalar(2.2)); // sáng hơn 1 để toả quầng
  });
  group.add(lantern);

  // sạp hàng hai bên đường, mái bạt sọc, đèn vàng và biển tên món
  const spots = [];
  for (let s = 20, i = 0; s < track.length; s += low ? 34 : 19, i++) {
    const spot = beside(ctx, s, i % 2 ? 1 : -1, 3.2);
    if (spot) spots.push(spot);
  }
  // hướng "vào đường" trong hệ riêng của sạp là -Z
  along(ctx, new THREE.BoxGeometry(4.4, 1.1, 1.2).translate(0, .55, 0), std({ color: '#7a4a2a', roughness: .8 }), spots);
  along(ctx, mergeGeometries([-2.15, 2.15].flatMap((x) => [-.6, 1.6].map((z) => new THREE.CylinderGeometry(.06, .06, 3, 6).translate(x, 1.5, z)))), std({ color: '#2a2e35', metalness: .6 }), spots);
  const stripes = tex(paint(128, 16, (g, w, h) => {
    for (let x = 0; x < w; x += 16) { g.fillStyle = x % 32 ? '#b9b2a6' : '#fff'; g.fillRect(x, 0, 16, h); }
  }, { repeat: false }));
  along(ctx, new THREE.BoxGeometry(5, .14, 3).rotateX(-.2).translate(0, 3.05, .35), std({ map: stripes, roughness: .8 }), spots, ['#e0322b', '#1f8a5b', '#e39b1d', '#2a63c4']);
  along(ctx, new THREE.PlaneGeometry(4.2, 1.6).rotateY(Math.PI).translate(0, 1.95, 1.55), new THREE.MeshBasicMaterial({ color: '#ffb85c', side: THREE.DoubleSide }), spots, null, false);
  STALLS.forEach(([name, bg], k) => {
    const mine = spots.filter((_, i) => i % STALLS.length === k);
    if (!mine.length) return;
    const sign = tex(paint(256, 64, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff6d8'; g.font = '900 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, w / 2, h / 2 + 3, w - 16);
    }, { repeat: false }));
    along(ctx, new THREE.PlaneGeometry(3.6, .9).rotateY(Math.PI).translate(0, 3.85, -1.05), new THREE.MeshBasicMaterial({ map: sign, side: THREE.DoubleSide }), mine, null, false);
  });

  // phố xá phía sau: hộp nhà tối với ô cửa sáng đèn
  const windows = tex(paint(128, 256, (g, w, h) => {
    g.fillStyle = '#141626'; g.fillRect(0, 0, w, h);
    for (let y = 10; y < h - 10; y += 22) for (let x = 10; x < w - 14; x += 24) {
      g.fillStyle = Math.random() < .55 ? (Math.random() < .8 ? '#ffd58a' : '#8fd7ff') : '#22253a';
      g.fillRect(x, y, 13, 12);
    }
  }, { repeat: false }));
  const houses = scatter(low ? 60 : 150, 150, (x, y) => near(x, y) > 34 && x > bounds.x0 - 150);
  const house = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), new THREE.MeshBasicMaterial({ map: windows }), houses.length);
  const q = new THREE.Quaternion(), v = new THREE.Vector3(), size = new THREE.Vector3();
  houses.forEach(([x, y], i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.floor(random() * 4) * Math.PI / 2 + random() * .2);
    house.setMatrixAt(i, m.compose(v.set(x, 0, y), q, size.set(7 + random() * 8, 7 + random() * random() * 26, 7 + random() * 8)));
  });
  group.add(house);

  // sao trời, đi theo người nhìn để trông như ở rất xa
  const sky = [];
  for (let i = 0; i < 700; i++) {
    const a = random() * Math.PI * 2, up = .08 + random() * .9, r = Math.sqrt(1 - up * up);
    sky.push(Math.cos(a) * r * 1200, up * 1200, Math.sin(a) * r * 1200);
  }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sky, 3)),
    new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.8, sizeAttenuation: false, fog: false, depthWrite: false }));
  stars.frustumCulled = false;
  group.add(stars);
  animated.push((t, at) => { if (at) stars.position.set(at.x, 0, at.z); });
}

function snowfield(ctx) {
  const { track, std, random, near, scatter, instances, low } = ctx;

  // thông phủ tuyết
  const crown = mergeGeometries([0, 1, 2].flatMap((k) => {
    const radius = 2.3 - k * .55, y = 2.1 + k * 1.5;
    return [
      tinted(new THREE.ConeGeometry(radius, 2.4, 9).translate(0, y, 0), '#24503c'),
      tinted(new THREE.ConeGeometry(radius * .52, 1.2, 9).translate(0, y + .66, 0), '#f2f7ff'),
    ];
  }));
  const trees = scatter(low ? 200 : 520, 130);
  instances(new THREE.CylinderGeometry(.22, .3, 1.6, 6).translate(0, .8, 0), std({ color: '#4a3526' }), trees, [1, 1]);
  instances(crown, std({ vertexColors: true, roughness: .95 }), trees, [.8, 1.5]);

  // ụ tuyết dồn sát rào
  const banks = [];
  for (let s = 0, i = 0; s < track.length; s += low ? 9 : 5, i++) {
    const spot = beside(ctx, s, i % 2 ? 1 : -1, 1.4);
    if (spot) banks.push([spot.x, spot.y]);
  }
  instances(new THREE.SphereGeometry(1.5, 10, 6).scale(1, .42, 1), std({ color: '#eef4fb', roughness: .7 }), banks, [.7, 1.3]);

  // người tuyết đứng xem
  const spots = [];
  for (let s = 60, i = 0; s < track.length; s += low ? 260 : 130, i++) {
    const spot = beside(ctx, s, i % 2 ? -1 : 1, 4);
    if (spot) spots.push(spot);
  }
  const snowman = mergeGeometries([
    tinted(new THREE.SphereGeometry(1, 14, 10).translate(0, .9, 0), '#f4f8ff'),
    tinted(new THREE.SphereGeometry(.7, 14, 10).translate(0, 2.25, 0), '#f4f8ff'),
    tinted(new THREE.SphereGeometry(.48, 14, 10).translate(0, 3.25, 0), '#f4f8ff'),
    tinted(new THREE.ConeGeometry(.1, .6, 8).rotateX(-Math.PI / 2).translate(0, 3.25, -.72), '#ff8a1f'),
    tinted(new THREE.SphereGeometry(.07, 6, 5).translate(-.17, 3.4, -.44), '#16161a'),
    tinted(new THREE.SphereGeometry(.07, 6, 5).translate(.17, 3.4, -.44), '#16161a'),
    tinted(new THREE.TorusGeometry(.48, .13, 6, 18).rotateX(Math.PI / 2).translate(0, 2.82, 0), '#d5262d'),
    tinted(new THREE.CylinderGeometry(.34, .34, .5, 14).translate(0, 3.85, 0), '#16161a'),
  ]);
  along(ctx, snowman, std({ vertexColors: true, roughness: .8 }), spots);

  drift(ctx, { count: low ? 450 : 1200, color: '#ffffff', size: .22, fall: 3.2, sway: 1.4 });
}

function volcano(ctx) {
  const { track, add, std, tex, paint, random, near, bounds, scatter, instances, animated, group, low } = ctx;

  // đá đen và cây cháy
  const rock = std({ color: '#3b302e', roughness: .95, flatShading: true });
  instances(new THREE.DodecahedronGeometry(1.4).translate(0, .5, 0), rock, scatter(low ? 160 : 420, 130, (x, y) => near(x, y) > 24), [.4, 2.6]);
  const dead = mergeGeometries([
    new THREE.CylinderGeometry(.12, .3, 3.6, 5).translate(0, 1.8, 0),
    new THREE.CylinderGeometry(.06, .12, 1.8, 4).rotateZ(.8).translate(-.6, 3, 0),
    new THREE.CylinderGeometry(.05, .1, 1.5, 4).rotateZ(-.9).translate(.55, 2.6, 0),
  ]);
  instances(dead, std({ color: '#1d1513', roughness: 1 }), scatter(low ? 60 : 160, 90), [.8, 1.6]);

  // hồ dung nham: nền cam sáng, vỏ nguội trôi chậm
  const lava = tex(paint(256, 256, (g, w, h) => {
    g.fillStyle = '#ff6a14'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      g.fillStyle = i % 3 ? 'rgba(60,14,6,.8)' : 'rgba(255,214,70,.85)';
      g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 4 + Math.random() * 20, 3 + Math.random() * 12, Math.random() * 3, 0, 7); g.fill();
    }
  }));
  const glow = new THREE.MeshBasicMaterial({ map: lava, color: new THREE.Color('#ffffff').multiplyScalar(1.7) });
  const pools = [];
  for (let s = 30, i = 0; s < track.length; s += low ? 60 : 29, i++) {
    const spot = beside(ctx, s, i % 2 ? 1 : -1, 6.5);
    if (!spot) continue;
    const radius = Math.min(6, near(spot.x, spot.y) - 10);
    if (radius < 2.5) continue;
    pools.push(new THREE.CircleGeometry(radius, 18).rotateX(-Math.PI / 2).scale(1, 1, .7 + random() * .5).translate(spot.x, -.02, spot.y));
  }
  if (pools.length) add(mergeGeometries(pools), glow, { receive: false });
  animated.push((t) => lava.offset.set(t * .013, t * .008));

  // ngọn núi lửa lớn ở phía xa, miệng đỏ rực và dung nham chảy xuống sườn
  const cx = (bounds.x0 + bounds.x1) / 2 - 430, cz = bounds.y0 - 420;
  const cone = new THREE.CylinderGeometry(55, 340, 250, 40, 6, true).translate(0, 123, 0);
  const pos = cone.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i)), rough = 1 + Math.sin(a * 7) * .05 + Math.sin(a * 17) * .03;
    pos.setX(i, pos.getX(i) * rough); pos.setZ(i, pos.getZ(i) * rough);
  }
  cone.computeVertexNormals();
  add(cone.translate(cx, 0, cz), std({ color: '#2c1d1c', roughness: 1, side: THREE.DoubleSide }), { receive: false });
  const fire = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a12').multiplyScalar(2.4), fog: false, side: THREE.DoubleSide });
  const flows = [new THREE.CircleGeometry(56, 32).rotateX(-Math.PI / 2).translate(cx, 244, cz)];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + .3, long = .35 + random() * .5;
    const at = (k, wide) => {
      const r = 58 + 290 * k, turn = a + Math.sin(k * 9 + i) * .05 + wide / r;
      return [cx + Math.cos(turn) * r * 1.09, 248 - 250 * k, cz + Math.sin(turn) * r * 1.09];
    };
    const strip = [], index = [];
    for (let j = 0; j <= 12; j++) {
      const k = j / 12 * long, wide = 9 * (1 - j / 14);
      strip.push(...at(k, -wide), ...at(k, wide));
      if (j < 12) index.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(strip.length / 3 * 2), 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    flows.push(geo);
  }
  group.add(new THREE.Mesh(mergeGeometries(flows), fire));

  drift(ctx, { count: low ? 220 : 600, color: '#ff9a3c', size: .2, fall: -1.7, sway: 1.8 });
}

export const DECOR = { night: market, snow: snowfield, volcano };

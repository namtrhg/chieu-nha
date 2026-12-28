// Đồ để ném nhau và các mảnh vụn bay tung toé.
import * as THREE from 'three';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
const part = (g, geo, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  g.add(o);
  return o;
};
const BUILD = {
  dep(g) { // dép tổ ong
    const honey = mat(0xe8b13c, { roughness: .8 }), strap = mat(0xf3cf74, { roughness: .8 });
    const sole = part(g, new THREE.CapsuleGeometry(.17, .36, 6, 20), honey);
    sole.rotation.x = Math.PI / 2; sole.scale.z = .3;
    const band = part(g, new THREE.TorusGeometry(.16, .045, 8, 20, Math.PI), strap, 0, .03, -.08);
    band.scale.z = 2.2;
  },
  cachua(g) {
    part(g, new THREE.SphereGeometry(.21, 24, 16), mat(0xd8321f, { roughness: .3 })).scale.y = .85;
    for (let i = 0; i < 5; i++) {
      const leaf = part(g, new THREE.ConeGeometry(.035, .15, 6), mat(0x4f8a35), Math.sin(i * 1.257) * .06, .18, Math.cos(i * 1.257) * .06);
      leaf.rotation.set(Math.cos(i * 1.257) * 1.3, 0, -Math.sin(i * 1.257) * 1.3);
    }
  },
  trung(g) { part(g, new THREE.SphereGeometry(.17, 24, 18), mat(0xf4dcc0, { roughness: .45 })).scale.y = 1.32; },
  hoa(g) {
    part(g, new THREE.CylinderGeometry(.018, .018, .5, 8), mat(0x3f7d38), 0, -.22, 0);
    part(g, new THREE.SphereGeometry(.1, 16, 12), mat(0xc2183c), 0, .1, 0);
    for (let i = 0; i < 6; i++) {
      const p = part(g, new THREE.SphereGeometry(.085, 12, 10), mat(i % 2 ? 0xe23a5c : 0xd42549), Math.sin(i * 1.047) * .085, .08, Math.cos(i * 1.047) * .085);
      p.scale.set(1, 1.1, .6); p.rotation.y = i * 1.047;
    }
    part(g, new THREE.SphereGeometry(.07, 10, 8), mat(0x4f8a35), .08, -.22, 0).scale.set(1.2, .25, .6);
  },
  bia(g) {
    part(g, new THREE.CylinderGeometry(.15, .13, .34, 24), mat(0xf0a81e, { roughness: .15 }));
    for (const [x, z, r] of [[0, 0, .12], [.08, .04, .08], [-.08, .03, .085], [.01, -.08, .08]]) part(g, new THREE.SphereGeometry(r, 14, 10), mat(0xfff8e6), x, .19, z);
    part(g, new THREE.TorusGeometry(.09, .026, 8, 20), mat(0xf6c869, { roughness: .15 }), .18, 0, 0);
  },
  cut(g) { // ba vòng xoắn, chóp nhọn, hai mắt
    const brown = mat(0x7a4a22, { roughness: .4 }), white = mat(0xffffff, { roughness: .3 }), black = mat(0x1c120a);
    for (const [y, r, t] of [[-.13, .13, .085], [-.01, .09, .075], [.09, .05, .06]]) part(g, new THREE.TorusGeometry(r, t, 12, 28), brown, 0, y, 0).rotation.x = Math.PI / 2 + .08;
    part(g, new THREE.SphereGeometry(.13, 16, 12), brown, 0, -.09, 0);
    part(g, new THREE.ConeGeometry(.06, .16, 16), brown, .01, .2, 0).rotation.z = -.25;
    for (const x of [-.06, .06]) {
      part(g, new THREE.SphereGeometry(.042, 14, 10), white, x, .03, .145);
      part(g, new THREE.SphereGeometry(.02, 10, 8), black, x, .03, .182);
    }
  },
};
/** Màu mảnh văng, và màu vết dính trên mặt nếu có. */
export const HITS = {
  dep: { word: 'Bốp!', sound: 'slap', bits: [0xe8b13c, 0xf3cf74, 0xf6ead0] },
  cachua: { word: 'Bẹp!', sound: 'splat', bits: [0xd8321f, 0xf0563a, 0x9c1d10], stain: 0xd8321f, core: 0xef6a4a },
  trung: { word: 'Chóc!', sound: 'crack', bits: [0xfff4dc, 0xf6b52a, 0xf4dcc0], stain: 0xfff4dc, core: 0xf6b52a },
  hoa: { word: 'Chụt!', sound: 'kiss', bits: [0xe23a5c, 0xf58ba2, 0xffc2ce] },
  bia: { word: 'Dzô!', sound: 'clink', bits: [0xfff8e6, 0xf0a81e, 0xffd980] },
  cut: { word: 'Bẹt!', sound: 'poop', bits: [0x7a4a22, 0x96602f, 0x5a3416], stain: 0x7a4a22, core: 0x96602f },
};
const made = new Map();
export function makeProp(kind) {
  if (!made.has(kind)) { const g = new THREE.Group(); BUILD[kind](g); made.set(kind, g); }
  return made.get(kind).clone(); // chung hình và chất liệu, không cần dọn
}

/** Mảnh vụn, pháo giấy: một InstancedMesh dùng xoay vòng. */
export function makeBits(scene, max) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.1, .07), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), max);
  const o = new THREE.Object3D(), color = new THREE.Color(), bits = Array.from({ length: max }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 }));
  mesh.frustumCulled = false;
  o.scale.setScalar(0); o.updateMatrix();
  for (let i = 0; i < max; i++) { mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, color); }
  mesh.visible = false;
  scene.add(mesh);
  let next = 0;
  const rnd = (n) => (Math.random() - .5) * 2 * n;
  return {
    /** spread: văng ngang, up: văng lên, fall: gia tốc rơi. */
    burst(at, colors, n, { spread = 2, up = 2.5, fall = 7, life = 1, wide = 0 } = {}) {
      mesh.visible = true;
      for (let k = 0; k < n; k++) {
        const i = next++ % max, b = bits[i];
        b.p.set(at.x + rnd(wide), at.y + rnd(wide * .2), at.z + rnd(wide * .5));
        b.v.set(rnd(spread), up * (.4 + Math.random()), rnd(spread));
        b.life = life * (.6 + Math.random() * .6); b.fall = fall; b.s = Math.random() * 9;
        mesh.setColorAt(i, color.set(colors[k % colors.length]));
      }
      mesh.instanceColor.needsUpdate = true;
    },
    update(dt, clock) {
      if (!mesh.visible) return;
      let alive = 0;
      bits.forEach((b, i) => {
        if (b.life <= 0 && !b.on) return;
        b.life -= dt; b.on = b.life > 0;
        if (b.on) alive++;
        b.v.y -= b.fall * dt;
        b.v.multiplyScalar(Math.exp(-dt * 1.2));
        b.p.addScaledVector(b.v, dt);
        o.position.copy(b.p);
        o.rotation.set(clock * 6 + b.s, clock * 4 + b.s, b.s);
        o.scale.setScalar(b.on ? Math.min(1, b.life * 3) : 0);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = alive > 0;
    },
  };
}

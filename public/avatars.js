import * as THREE from 'three';
import { makeProp } from './props.js';
import { maskTexture } from './textures.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// viền sáng xanh ánh trăng quanh người, cho nổi khỏi nền tối
const rimLight = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
    'outgoingLight += vec3(.3, .46, .72) * pow(1. - saturate(dot(normal, geometryViewDir)), 4.) * .42;\n#include <opaque_fragment>');
};
const mat = (color, o = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: .75, ...o });
  m.onBeforeCompile = rimLight;
  return m;
};
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

export const LOOKS = [
  { shirt: 0x2f7f79, skin: 0xe8b488, hat: 'non' },
  { shirt: 0xc4532d, skin: 0xd79c6c, hat: 'khan' },
  { shirt: 0xe0a93e, skin: 0xf0c49c, hat: 'bun' },
  { shirt: 0x4d6fae, skin: 0xc98a5c, hat: 'short' },
  { shirt: 0x9c4a78, skin: 0xe8b488, hat: 'bob' },
  { shirt: 0x6b8f3c, skin: 0xd79c6c, hat: 'coi' },
  { shirt: 0xd8cfc0, skin: 0xf0c49c, hat: 'khan' },
  { shirt: 0x7a5136, skin: 0xe0a878, hat: 'non' },
  { shirt: 0x39424e, skin: 0xb97a50, hat: 'short', hair: 0x3a2a20 },
  { shirt: 0x5b4a86, skin: 0xe0a878, hat: 'bun', hair: 0xd9d6cf },
  { shirt: 0xf0efe8, skin: 0xf0c49c, hat: 'short', hair: 0xc23a1c },
  { shirt: 0xd9708f, skin: 0xd79c6c, hat: 'bun' },
];

/** Du côn canh chuồng; không nằm trong LOOKS nên không ai trùng mặt. */
const THUG = { shirt: 0x26232b, skin: 0xd9a06a, hat: 'ducon' };

/** Màu sơn ô tô đồ chơi, mỗi mặt nhân vật một màu. */
const CAR_PAINT = [0xd83a34, 0x2b78d4, 0x2fa45c, 0xf07c22, 0x8a52c7, 0x12a3a8, 0xe0488b, 0xb9c22d, 0x4757c9, 0xd9a114, 0x3b3f4a, 0x9a3b2a];

/** Vung tay bao lâu thì món rời tay (giây). */
export const RELEASE = .3;
/** Rút súng điện bao lâu thì tia điện phóng ra, và người trúng bị giật bao lâu (giây). */
export const DRAW = .25, SHOCK = 1.3;
/** Lúc lòe xương. Dưới 3 nhịp mỗi giây cho khỏi nhức mắt; ai tắt chuyển động thì chỉ hiện một lần. */
const FLASHES = calm ? [[.15, 1.15]] : [[.1, .38], [.52, .8], [.94, 1.24]];
const ghost = new THREE.MeshBasicMaterial({ color: 0x3f8cff, transparent: true, opacity: .2, depthWrite: false }); // da thịt lúc lòe xương
const CARRY = new THREE.Euler(.75, -.75, 0); // tay phải lúc cầm đồ: đưa ra bên hông để nhìn từ sau lưng vẫn thấy
/** Chỗ đặt món so với lòng bàn tay; không ghi thì món nằm trên tay. Món có cán thì nắm vào cán. */
const GRIP = { dep: [0, .14, -.12], hoa: [0, .24, 0], chao: [0, .26, 0], bia: [-.18, .06, 0], ga: [0, .1, 0], caulong: [0, .22, 0], ca: [0, .16, 0], tien: [0, .16, 0], socola: [0, .16, 0], gach: [0, .18, 0], chich: [0, .04, -.03] };
/** Đi qua các mốc [giây, giá trị], êm ở hai đầu mỗi đoạn. */
function through(t, marks) {
  let i = 1;
  while (i < marks.length - 1 && t > marks[i][0]) i++;
  const [t0, a] = marks[i - 1], [t1, b] = marks[i], k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return a + (b - a) * k * k * (3 - 2 * k);
}

/** Nhân vật chibi, mặt nhìn về phía -z cục bộ (tâm bàn). */
export function makeAvatar(look) {
  const L = look === 'thug' ? THUG : LOOKS[look % LOOKS.length];
  const root = new THREE.Group(), whole = new THREE.Group(); // whole: cả người, lộn một vòng khi bị đá
  const body = new THREE.Group();
  const head = new THREE.Group();
  const shirt = mat(L.shirt), skin = mat(L.skin, { roughness: .6 }), hair = mat(L.hair ?? 0x1c1716), dark = mat(0x17110f, { roughness: .3 });
  const straw = mat(0xe6cf95, { roughness: .9 });

  const torso = mesh(new THREE.CapsuleGeometry(.44, .5, 6, 20), shirt, 0, .55, 0);
  torso.scale.set(1.1, 1, .85);
  body.add(torso);
  const arms = [];
  for (const s of [-1, 1]) {
    const limb = new THREE.Group(); // xoay quanh vai để làm động tác
    limb.position.set(s * .5, .72, -.06);
    const arm = mesh(new THREE.CapsuleGeometry(.13, .52, 4, 12), shirt, -s * .02, -.2, -.24);
    arm.rotation.set(1.15, 0, s * .28);
    limb.add(arm, mesh(new THREE.SphereGeometry(.14, 16, 12), skin, -s * .11, -.32, -.58));
    arms.push(limb);
    body.add(limb);
  }
  const grip = new THREE.Group(); // món đang cầm ở tay phải; xoay ngược thế tay để món đứng thẳng lúc tay yên
  grip.position.set(-.11, -.32, -.58);
  grip.quaternion.setFromEuler(CARRY).invert();
  arms[1].add(grip);
  head.add(mesh(new THREE.SphereGeometry(.46, 32, 24), skin));
  const eyes = [], plain = new THREE.Group(); // plain: mặt thật, cất đi khi đeo mặt emoji
  head.add(plain);
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(.055, 12, 10), dark, s * .16, .02, -.43);
    e.scale.y = 1.3;
    eyes.push(e);
    plain.add(e, mesh(new THREE.SphereGeometry(.09, 12, 10), skin, s * .45, -.02, 0));
    const blush = mesh(new THREE.CircleGeometry(.07, 16), mat(0xe2725b, { transparent: true, opacity: .45 }), s * .27, -.1, -.39);
    blush.rotation.y = Math.PI + s * -.55;
    blush.castShadow = false;
    plain.add(blush);
  }
  const smile = mesh(new THREE.TorusGeometry(.09, .018, 8, 16, Math.PI), dark, 0, -.1, -.44);
  smile.rotation.z = Math.PI;
  plain.add(smile);
  // mặt emoji: vỏ cầu ôm sát nửa trước của đầu, ảnh chiếu thẳng từ phía trước vào nên viền luôn là viền đầu
  const R = .495, shell = new THREE.SphereGeometry(R, 40, 32, Math.PI, Math.PI), at = shell.attributes.position;
  for (let i = 0; i < at.count; i++) shell.attributes.uv.setXY(i, .5 - at.getX(i) / R / 2, .5 + at.getY(i) / R / 2);
  const mask = mesh(shell, mat(0xffffff, { transparent: true }));
  mask.castShadow = mask.visible = false;
  head.add(mask);

  const cap = () => {
    const h = mesh(new THREE.SphereGeometry(.49, 32, 16, 0, Math.PI * 2, 0, Math.PI * .52), hair, 0, .03, .05);
    h.rotation.x = .38;
    return h;
  };
  const own = new THREE.Group(), bare = new THREE.Group(); // own: nón của mình, cất đi khi phải đội nón rách; bare: tóc chỉ hiện lúc để đầu trần
  head.add(own, bare);
  (L.hat === 'coi' ? bare : head).add(cap());
  if (!['khan', 'coi', 'ducon'].includes(L.hat)) { // ai không có khăn hay mũ riêng thì đội nón lá
    const brim = mesh(new THREE.ConeGeometry(.82, .52, 40, 1, true), straw, 0, .48, 0);
    straw.side = THREE.DoubleSide;
    own.add(brim);
  } else if (L.hat === 'khan') {
    for (let i = 0; i < 3; i++) {
      const t = mesh(new THREE.TorusGeometry(.43 + i * .035, .07, 10, 40), mat(0x1f3a63), 0, .22 + i * .07, .04);
      t.rotation.x = Math.PI / 2 + .12;
      own.add(t);
    }
  }
  if (L.hat === 'bun') {
    bare.add(mesh(new THREE.SphereGeometry(.2, 20, 16), hair, 0, .55, .12));
  } else if (L.hat === 'bob') {
    for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(.2, 20, 16), hair, s * .42, -.12, .14));
  } else if (L.hat === 'coi') {
    const helmet = mesh(new THREE.SphereGeometry(.53, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x4b6238), 0, .08, 0);
    const brim = mesh(new THREE.CylinderGeometry(.68, .7, .05, 40), mat(0x4b6238), 0, .1, 0);
    own.add(helmet, brim);
  } else if (L.hat === 'ducon') { // đầu vuốt vàng hoe, kính đen, dây chuyền vàng, sẹo má
    const bleach = mat(0xf2c230, { roughness: .6 }), gilt = mat(0xf0b83c, { metalness: .8, roughness: .25 }), lens = mat(0x0b0b0d, { metalness: .6, roughness: .15 });
    for (let i = 0; i < 6; i++) { // mào chạy từ trán ra sau gáy
      const a = -.5 + i * .34, tuft = mesh(new THREE.ConeGeometry(.13, .46 - Math.abs(i - 2) * .04, 10), bleach, 0, Math.cos(a) * .57, Math.sin(a) * .57);
      tuft.rotation.x = a;
      own.add(tuft);
    }
    for (const s of [-1, 1]) plain.add(mesh(new THREE.BoxGeometry(.22, .16, .05), lens, s * .158, .02, -.475));
    plain.add(mesh(new THREE.BoxGeometry(.12, .025, .03), lens, 0, .075, -.48));
    for (const [w, h, turn] of [[.022, .15, .5], [.09, .018, .5]]) {
      const scar = mesh(new THREE.BoxGeometry(w, h, .02), mat(0x9c4a3c), .28, -.14, -.375);
      scar.rotation.set(0, -.65, turn);
      plain.add(scar);
    }
    smile.rotation.z += .4; // cười nhếch mép
    const chain = mesh(new THREE.TorusGeometry(.2, .032, 8, 28, Math.PI), gilt, 0, .9, -.37);
    chain.rotation.set(.3, 0, Math.PI);
    const pendant = mesh(new THREE.SphereGeometry(.07, 12, 10), gilt, 0, .69, -.42);
    pendant.scale.z = .45;
    body.add(chain, pendant);
  }
  const cig = new THREE.Group(), ash = mat(0xff6a2a, { emissive: 0xff5a1a, emissiveIntensity: 1.6 });
  const paper = mesh(new THREE.CylinderGeometry(.028, .028, .26, 10), mat(0xf6f0e2), 0, 0, -.13), tip = mesh(new THREE.SphereGeometry(.036, 10, 8), ash, 0, 0, -.27);
  paper.rotation.x = Math.PI / 2;
  cig.add(paper, tip);
  cig.position.set(.1, -.17, -.46); cig.rotation.set(-.12, -.35, 0);
  cig.visible = false;
  head.add(cig);
  // vết cà chua, trứng dính trên mặt
  const stain = new THREE.Group(), goo = mat(0xffffff, { roughness: .25 });
  for (const [x, y, r] of [[0, .12, .17], [.15, .02, .09], [-.14, .06, .11], [.04, -.09, .07], [-.06, .25, .08]]) {
    const b = mesh(new THREE.SphereGeometry(r, 14, 10), goo, x, y, -.4 + (x * x + y * y) * 1.1);
    b.scale.z = .35;
    stain.add(b);
  }
  stain.visible = false;
  // hình phạt: lọ nồi, nón lá rách, mũi heo
  const marks = { lonoi: new THREE.Group(), nonrach: new THREE.Group(), muiheo: new THREE.Group() };
  const soot = mat(0x1d1815, { roughness: 1 });
  for (const [x, y, rx, ry] of [[-.24, -.12, .13, .07], [.25, -.1, .12, .08], [.05, .2, .15, .06], [0, -.27, .11, .05], [-.12, .1, .05, .09]]) {
    const b = mesh(new THREE.SphereGeometry(1, 14, 10), soot, x, y, -Math.sqrt(.215 - x * x - y * y));
    b.scale.set(rx, ry, .025);
    b.lookAt(x * 2, y * 2, b.position.z * 2);
    marks.lonoi.add(b);
  }
  const cone = new THREE.ConeGeometry(.84, .5, 26, 1, true, .55, Math.PI * 2 - 1), rim = cone.attributes.position;
  for (let i = 0; i < rim.count; i++) if (rim.getY(i) < 0) { // vành tả tơi
    const k = 1 - Math.abs(Math.sin(i * 2.4)) * .3;
    rim.setXYZ(i, rim.getX(i) * k, .25 - .5 * k - (i % 3) * .03, rim.getZ(i) * k);
  }
  cone.computeVertexNormals();
  const torn = mesh(cone, mat(0xb99a5b, { roughness: 1, side: THREE.DoubleSide }), 0, .47, 0);
  torn.rotation.set(.06, 2.5, .16);
  const patch = mesh(new THREE.BoxGeometry(.2, .16, .015), mat(0xa8442f), -.2, .47, -.38);
  patch.rotation.set(.95, .45, .2);
  marks.nonrach.add(torn, patch);
  const pink = mat(0xf09aa8, { roughness: .5 }), hole = mat(0x8a3f4d);
  const snout = mesh(new THREE.CylinderGeometry(.13, .15, .16, 24), pink, 0, -.05, -.5);
  snout.rotation.x = -Math.PI / 2; snout.scale.x = 1.2;
  marks.muiheo.add(snout);
  for (const s of [-1, 1]) {
    const n = mesh(new THREE.SphereGeometry(.035, 12, 8), hole, s * .06, -.05, -.58);
    n.scale.set(.8, 1.3, .3);
    const ear = mesh(new THREE.ConeGeometry(.14, .26, 4), pink, s * .36, .38, -.16);
    ear.rotation.z = s * -.7; ear.scale.z = .4;
    marks.muiheo.add(n, ear);
  }
  for (const g of Object.values(marks)) { g.visible = false; head.add(g); }
  // lè lưỡi và nước mắt
  const tongue = mesh(new THREE.CapsuleGeometry(.055, .12, 4, 12), mat(0xe2405a, { roughness: .4 }), 0, -.22, -.46);
  tongue.scale.z = .4;
  const tears = new THREE.Group(), water = mat(0x7cc9f0, { emissive: 0x2a6d92, roughness: .2 });
  for (let i = 0; i < 8; i++) tears.add(mesh(new THREE.SphereGeometry(.045, 10, 8), water));
  tongue.visible = tears.visible = false;
  head.add(tongue, tears);
  // trùm bàn đội vương miện, người lỗ nhất có mây mưa trên đầu
  const crown = new THREE.Group(), gold = mat(0xf0b83c, { metalness: .8, roughness: .25, side: THREE.DoubleSide });
  crown.add(mesh(new THREE.CylinderGeometry(.25, .22, .13, 24, 1, true), gold));
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    crown.add(mesh(new THREE.ConeGeometry(.07, .17, 4), gold, Math.sin(a) * .24, .13, Math.cos(a) * .24), mesh(new THREE.SphereGeometry(.03, 8, 6), mat(0xd23a2a), Math.sin(a) * .25, .01, Math.cos(a) * .25));
  }
  const cloud = new THREE.Group(), grey = mat(0x8296a0, { roughness: 1 }), rain = mat(0x9fd3ea, { emissive: 0x3a6f88 }), drops = [];
  for (const [x, y, r] of [[0, .05, .24], [.25, 0, .18], [-.25, 0, .18], [.1, .12, .17]]) cloud.add(mesh(new THREE.SphereGeometry(r, 16, 12), grey, x, y, 0));
  for (let i = 0; i < 6; i++) { const d = mesh(new THREE.CapsuleGeometry(.012, .08, 2, 6), rain, -.3 + i * .12, 0, (i % 2) * .16 - .08); drops.push(d); cloud.add(d); }
  crown.visible = cloud.visible = false;
  head.add(stain, crown, cloud);
  const onFace = [stain, marks.lonoi, tongue, tears].map((o) => [o, o.position.z]); // dính sát da: nhích ra trước khi đeo mặt emoji
  head.position.y = 1.42;
  body.add(head);
  const wood = mat(0x5d2e18);
  wood.onBeforeCompile = () => {}; // ghế không viền sáng, kẻo gỗ ngả tím
  const stool = mesh(new THREE.CylinderGeometry(.5, .42, .76, 24), wood, 0, -.43, 0); // chân ghế, đế giày chạm sân
  const legs = [-1, 1].map((s) => { // chỉ hiện lúc rời ghế đi dạo
    const leg = new THREE.Group(), shoe = mesh(new THREE.SphereGeometry(.15, 14, 10), dark, 0, -.84, -.07);
    shoe.scale.set(.85, .6, 1.35);
    leg.position.set(s * .2, .12, 0);
    leg.add(mesh(new THREE.CapsuleGeometry(.13, .64, 4, 12), mat(0x2b3440), 0, -.41, 0), shoe);
    leg.visible = false;
    whole.add(leg);
    return leg;
  });
  whole.add(body);
  root.add(whole, stool);
  root.scale.setScalar(1.05);

  // bị chích điện: bộ xương bên trong, tóc dựng, khói
  const bones = [], bone = mat(0xf4fbff, { emissive: 0xbfe2ff, emissiveIntensity: .55, roughness: .5 }), socket = mat(0x0a1626);
  const rib = (parent, geo, x, y, z, m = bone) => {
    const b = mesh(geo, m, x, y, z);
    b.castShadow = b.visible = false;
    b.userData.bone = true;
    bones.push(b); parent.add(b);
    return b;
  };
  rib(head, new THREE.SphereGeometry(.33, 24, 18), 0, .06, .02);
  rib(head, new THREE.BoxGeometry(.3, .16, .24), 0, -.25, -.1);
  for (const s of [-1, 1]) rib(head, new THREE.SphereGeometry(.095, 14, 10), s * .135, .03, -.25, socket);
  rib(head, new THREE.ConeGeometry(.04, .08, 3), 0, -.09, -.3, socket);
  for (let i = -2; i <= 2; i++) rib(head, new THREE.BoxGeometry(.012, .1, .01), i * .055, -.24, -.225, socket); // kẽ răng
  for (let i = 0; i < 7; i++) rib(body, new THREE.BoxGeometry(.1, .085, .1), 0, .14 + i * .13, .06);
  for (let i = 0; i < 4; i++) {
    const r = rib(body, new THREE.TorusGeometry(.24 + Math.sin((i + 1) * .75) * .09, .03, 8, 24), 0, .46 + i * .13, 0);
    r.rotation.x = Math.PI / 2; r.scale.y = .8;
  }
  rib(body, new THREE.SphereGeometry(.24, 16, 10), 0, .16, 0).scale.set(1.1, .5, .7);
  rib(body, new THREE.CapsuleGeometry(.035, .8, 4, 8), 0, .93, 0).rotation.z = Math.PI / 2;
  arms.forEach((limb, i) => {
    const s = i ? 1 : -1;
    rib(limb, new THREE.CapsuleGeometry(.04, .5, 4, 8), -s * .02, -.2, -.24).rotation.set(1.15, 0, s * .28);
    for (let k = -1; k <= 1; k++) rib(limb, new THREE.CapsuleGeometry(.02, .1, 3, 6), -s * .11 + k * .055, -.33, -.6).rotation.x = 1.3;
  });
  for (const leg of legs) {
    rib(leg, new THREE.CapsuleGeometry(.045, .66, 4, 8), 0, -.41, 0);
    rib(leg, new THREE.BoxGeometry(.11, .06, .24), 0, -.84, -.09);
  }
  let flesh = null; // [mesh, chất liệu thật] trong lúc lòe xương
  let solid = null; // chất liệu gốc [transparent, opacity, depthWrite] trong lúc làm bóng mờ
  const shaded = [];
  function xray(on) {
    if (on === !!flesh) return;
    for (const b of bones) b.visible = on;
    if (on) {
      flesh = [];
      whole.traverse((o) => { if (o.isMesh && !o.userData.bone && !o.userData.car) { flesh.push([o, o.material]); o.material = ghost; } });
    } else {
      for (const [o, m] of flesh) o.material = m;
      flesh = null;
    }
  }
  const frizz = new THREE.Group(); // tóc dựng đứng
  for (let i = 0; i < 26; i++) {
    const y = 1 - (i / 26) * .95, a = i * 2.4, r = Math.sqrt(1 - y * y), long = .3 + (i % 3) * .08;
    const lock = mesh(new THREE.ConeGeometry(.065, long, 6), hair);
    lock.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    if (lock.position.z < -.45 && y < .8) continue; // chừa mặt
    lock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lock.position);
    lock.position.multiplyScalar(.46 + long / 2).add(new THREE.Vector3(0, .03, .05));
    frizz.add(lock);
  }
  const smoke = new THREE.Group(), fume = mat(0x9aa3a8, { roughness: 1, transparent: true, opacity: .5, depthWrite: false });
  for (let i = 0; i < 7; i++) { const p = mesh(new THREE.SphereGeometry(1, 12, 8), fume); p.castShadow = false; smoke.add(p); }
  frizz.visible = smoke.visible = false;
  head.add(frizz, smoke);

  const phase = look === 'thug' ? .6 : look * 1.7;
  let mood = 0, moodUntil = 0, now = 0, hitAt = -9, hitPower = 0, stainUntil = 0, talkUntil = 0, laughUntil = 0, throwAt = -9, crushAt = -9, kickAt = -9, knockAt = -9, zapAt = -9, zapFor = 0, shockAt = -9, act = null, actAt = 0, pace = 0, step = 0, leap = 0;
  let ragged = false, hatted = false, sooty = false, burnt = false;
  let possessed = false, gala = null, blowTill = 0, gapeAt = 99999, chokeAt = 99999;
  /** Chọn nón hay tóc để hiện, rồi đặt vương miện và mây lên đúng đỉnh đầu. */
  function dress() {
    own.visible = hatted && !ragged && !burnt && !possessed; bare.visible = !hatted && !ragged && !burnt && !possessed;
    if (gala) gala.hair.visible = possessed && !burnt && !ragged;
    frizz.visible = burnt && !ragged;
    const h = ragged ? .72 : possessed ? .6 : hatted ? { khan: .52, coi: .6 }[L.hat] ?? .78 : L.hat === 'bun' ? .78 : .52;
    crown.position.y = h; cloud.position.y = h + .42;
  }
  dress();
  let held = null, thrown = null, inHand = null, tookAt = 0, standing = false, carry = 0;
  /** Đặt món vào tay; món mới thì phồng lên một nhịp. */
  function take(kind) {
    if (kind === inHand) return;
    inHand = kind; tookAt = now;
    grip.clear();
    if (!kind) return;
    const m = makeProp(kind);
    m.position.set(...(GRIP[kind] ?? [0, .28, 0]));
    grip.add(m);
  }
  // ô tô đồ chơi: dựng khi leo lên lần đầu; nằm trong whole nên bị đá thì lộn theo cả xe
  let car = null, riding = false;
  const wheels = [];
  function buildCar() {
    const g = new THREE.Group(), paint = mat(CAR_PAINT[(look === 'thug' ? 0 : look) % CAR_PAINT.length], { roughness: .3, metalness: .15 });
    const rubber = mat(0x1b1a1c, { roughness: .9 }), cream = mat(0xf7efdc, { roughness: .45 }), sun = mat(0xf5c542, { roughness: .35 });
    const lamp = mat(0xfff3c4, { emissive: 0xffd76a, emissiveIntensity: 1.2 }), tail = mat(0xd8392b, { emissive: 0x9c1d12, emissiveIntensity: .9 });
    const tube = (radius, long, m, x, y, z, turn = 'x') => {
      const t = mesh(new THREE.CapsuleGeometry(radius, long, 6, 16), m, x, y, z);
      t.rotation[turn] = Math.PI / 2;
      g.add(t);
      return t;
    };
    tube(.26, .62, paint, 0, -.3, -.66, 'z').scale.set(.9, 1, 1); // mũi xe
    tube(.26, .62, paint, 0, -.28, .62, 'z'); // đuôi xe
    for (const s of [-1, 1]) tube(.19, 1.05, paint, s * .54, -.33, 0); // hông xe
    g.add(mesh(new THREE.BoxGeometry(1.02, .14, 1.5), paint, 0, -.48, 0), mesh(new THREE.BoxGeometry(.9, .34, .12), cream, 0, -.08, .5));
    for (const x of [-.58, .58]) for (const z of [-.6, .6]) {
      const wheel = new THREE.Group();
      wheel.position.set(x * 1.22, -.54, z);
      const tyre = mesh(new THREE.CylinderGeometry(.25, .25, .17, 24), rubber), hub = mesh(new THREE.CylinderGeometry(.11, .11, .19, 16), sun);
      tyre.rotation.z = hub.rotation.z = Math.PI / 2;
      wheel.add(tyre, hub, mesh(new THREE.BoxGeometry(.2, .05, .34), cream)); // nan bánh để thấy bánh quay
      wheels.push(wheel);
      g.add(wheel);
    }
    for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(.085, 14, 10), lamp, s * .26, -.24, -.9), mesh(new THREE.SphereGeometry(.065, 12, 8), tail, s * .26, -.22, .88));
    const rim = mesh(new THREE.TorusGeometry(.19, .035, 10, 28), rubber, 0, .34, -.66);
    rim.rotation.x = -.55;
    const column = mesh(new THREE.CylinderGeometry(.03, .03, .42, 8), rubber, 0, .13, -.71);
    column.rotation.x = .2;
    const flag = mesh(new THREE.ConeGeometry(.1, .28, 3), sun, .5, .62, .72);
    flag.rotation.z = -Math.PI / 2; flag.scale.z = .2;
    g.add(rim, column, mesh(new THREE.CylinderGeometry(.015, .015, .9, 6), cream, .36, .25, .72), flag);
    g.traverse((o) => { o.userData.car = true; });
    return g;
  }
  // thần bài nhập: áo khoác dài, tóc vuốt bóng, cái quạt "làm gió"; dựng khi nhập lần đầu
  function buildGala() {
    const plum = mat(0x3a1234, { roughness: .5, side: THREE.DoubleSide }), gilt = mat(0xf0b83c, { metalness: .8, roughness: .25 });
    const ivory = mat(0xf7efdc, { roughness: .6 }), gloss = mat(0x0c0b10, { metalness: .35, roughness: .16 });
    const coat = new THREE.Group(), hairdo = new THREE.Group(), fan = new THREE.Group();
    // vạt ống hở đằng trước, loe xuống ghế
    const skirt = mesh(new THREE.CylinderGeometry(.5, .66, 1.05, 32, 1, true, Math.PI + .42, Math.PI * 2 - .84), plum, 0, .42, 0);
    skirt.scale.z = .9;
    coat.add(skirt, mesh(new THREE.BoxGeometry(.24, .5, .04), ivory, 0, .66, -.39));
    for (const s of [-1, 1]) {
      const lapel = mesh(new THREE.BoxGeometry(.07, .62, .05), gilt, s * .17, .66, -.405);
      lapel.rotation.z = -s * .2;
      const collar = mesh(new THREE.ConeGeometry(.15, .4, 4), plum, s * .31, 1.1, -.12);
      collar.rotation.set(-.15, .5 * s, -s * .55); collar.scale.z = .35;
      coat.add(lapel, collar, mesh(new THREE.SphereGeometry(.19, 16, 12), plum, s * .44, .86, 0));
    }
    coat.add(mesh(new THREE.OctahedronGeometry(.07), gilt, .26, .72, -.42));
    const tails = [-1, 1].map((s) => { // hai tà sau, gió thổi thì bay
      const tail = new THREE.Group();
      tail.position.set(s * .2, .42, .5);
      tail.add(mesh(new THREE.BoxGeometry(.36, .86, .04), plum, 0, -.4, 0));
      coat.add(tail);
      return tail;
    });
    const cap = mesh(new THREE.SphereGeometry(.5, 32, 16, 0, Math.PI * 2, 0, Math.PI * .5), gloss, 0, .035, .04);
    cap.rotation.x = .5; // vuốt ngược ra sau, hở trán
    hairdo.add(cap);
    for (let i = -2; i <= 2; i++) {
      const ridge = mesh(new THREE.CapsuleGeometry(.055, .34, 4, 8), gloss, i * .13, .47 - Math.abs(i) * .035, .06);
      ridge.rotation.x = Math.PI / 2 + .25;
      hairdo.add(ridge);
    }
    const curl = mesh(new THREE.TorusGeometry(.075, .026, 8, 20, Math.PI * 1.5), gloss, .07, .33, -.39);
    curl.rotation.x = -.4;
    hairdo.add(curl);
    // quạt cây đứng bên trái, thổi chéo vào người
    const steel = mat(0x9fb4b8, { metalness: .6, roughness: .35 }), leaf = mat(0x6fbccf, { roughness: .4, side: THREE.DoubleSide });
    const head0 = new THREE.Group(), rotor = new THREE.Group();
    fan.add(mesh(new THREE.CylinderGeometry(.24, .28, .06, 24), steel, 0, -.78, 0), mesh(new THREE.CylinderGeometry(.035, .035, 1.5, 10), steel, 0, -.03, 0));
    head0.position.y = .78;
    head0.add(mesh(new THREE.TorusGeometry(.36, .022, 8, 36), steel), mesh(new THREE.SphereGeometry(.09, 14, 10), steel));
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Group();
      blade.rotation.z = i * Math.PI * 2 / 3;
      blade.add(mesh(new THREE.SphereGeometry(1, 14, 10), leaf, 0, .19, 0));
      blade.children[0].scale.set(.11, .15, .015);
      rotor.add(blade);
    }
    head0.add(rotor);
    head0.rotation.y = -Math.PI / 2 + .5; // mặt trước quạt là -z, xoay về phía người
    fan.add(head0);
    fan.position.set(-1.15, 0, -.35);
    fan.visible = false;
    body.add(coat); head.add(hairdo); whole.add(fan);
    return { coat, hair: hairdo, fan, rotor, tails };
  }
  // mắt lồi ra khỏi mặt: dành cho người xem bài đẹp
  let popped = null;
  function buildPop() {
    const g = new THREE.Group(), white = mat(0xfffdf4, { roughness: .3 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      eye.add(mesh(new THREE.SphereGeometry(.15, 20, 14), white), mesh(new THREE.SphereGeometry(.062, 12, 10), dark, 0, 0, -.13));
      eye.position.x = s * .17;
      g.add(eye);
    }
    head.add(g);
    return g;
  }
  const axis = new THREE.Vector3(1, 0, 0), waist = new THREE.Vector3(0, .9, 0);
  return {
    root,
    top: 2.3, // chỗ đặt nhãn tên
    setTitle(v) {
      crown.visible = v === 'rich'; cloud.visible = v === 'broke';
      this.top = v === 'broke' ? 3 : v === 'rich' ? 2.72 : 2.3;
    },
    punish(kind) {
      for (const k in marks) marks[k].visible = k === kind;
      ragged = kind === 'nonrach'; sooty = kind === 'lonoi';
      dress();
    },
    /** Đội nón hay để đầu trần. */
    setHat(on) { hatted = on; dress(); },
    /** Tóc dựng ngược, giữ tới khi được thả. */
    fry(on) { burnt = on; dress(); },
    /** Được thần bài nhập (hay thoát xác): thay áo, vuốt tóc, cầm thanh sô-cô-la. */
    possess(on) {
      if (on === possessed) return;
      xray(false);
      possessed = on;
      if (on) gala ??= buildGala();
      if (gala) gala.coat.visible = on;
      shirt.color.set(on ? 0x3a1234 : L.shirt);
      if (!on) { blowTill = 0; chokeAt = 99999; if (gala) gala.fan.visible = false; }
      dress();
    },
    /** Quạt chạy, tà áo bay trong chừng này giây. */
    blow(sec) { if (possessed && !calm) blowTill = now + sec; },
    /** Lác mắt: hai con ngươi bật khỏi mặt. */
    gape() { popped ??= buildPop(); gapeAt = now; },
    /** Sặc sô-cô-la: ho gập người ba cái. */
    choke() { chokeAt = now; talkUntil = now + 1.8; },
    /** Ngậm điếu thuốc. */
    smoke(on) { cig.visible = on; },
    mouth(out) { return tip.getWorldPosition(out); },
    /** Thay mặt bằng emoji (khoá trong MASKS); null là về mặt thật. */
    setMask(kind) {
      xray(false);
      plain.visible = !kind; mask.visible = !!kind;
      if (kind) { mask.material.map = maskTexture(kind); mask.material.needsUpdate = true; }
      for (const [o, z] of onFace) o.position.z = z - (kind ? .05 : 0);
    },
    /** Động tác: mua, khoc, lay, vo, leu; kéo dài 3 giây. */
    emote(kind) { act = kind; actAt = now; },
    /** Bị đồ khổng lồ đè bẹp dí. */
    crush() { crushAt = now; },
    /** Trúng đồ: ngả ra sau; stainColor thì dính lên mặt. */
    hit(power, stainColor) {
      hitAt = now; hitPower = power;
      if (stainColor != null) { goo.color.set(stainColor); stainUntil = now + 4; }
    },
    /** Đứng dậy khỏi ghế; speed 0 là đứng yên, 1 là đang bước; air 0 tới 1 là độ cao khi nhảy. */
    walk(up, speed, air) {
      standing = up;
      stool.visible = !up;
      for (const l of legs) l.visible = up && !riding;
      if (car) car.visible = up && riding;
      pace = up && !air ? speed : 0;
      leap = air;
    },
    /** Ngồi lên ô tô đồ chơi hay bước xuống. */
    ride(on) {
      if (on && !car) { car = buildCar(); whole.add(car); }
      riding = on;
    },
    /** Món cầm trên tay, chỉ hiện lúc đứng; null là tay không. */
    hold(kind) { held = kind; },
    /** Lấy đà rồi ném; món rời tay sau RELEASE giây. */
    toss(kind) { throwAt = now; thrown = kind; },
    /** Chỗ bàn tay cầm đồ trong cảnh. */
    hand(out) { return grip.getWorldPosition(out); },
    /** Thành bóng mờ, tay không, không đổ bóng; để khỏi che bài của người đang chơi. */
    fade(on) {
      if (on === !!solid) return;
      xray(false);
      grip.visible = !on;
      if (on) {
        solid = new Map();
        root.traverse((o) => { if (o.isMesh && o.castShadow) { o.castShadow = false; shaded.push(o); } });
        const mats = new Set();
        root.traverse((o) => { if (o.isMesh) mats.add(o.material); });
        grip.traverse((o) => { if (o.isMesh) mats.delete(o.material); }); // món ném dùng chung chất liệu với cả bàn
        for (const m of mats) { solid.set(m, [m.transparent, m.opacity, m.depthWrite]); Object.assign(m, { transparent: true, opacity: m.opacity * .16, depthWrite: false, needsUpdate: true }); }
      } else {
        for (const [m, [transparent, opacity, depthWrite]] of solid) Object.assign(m, { transparent, opacity, depthWrite, needsUpdate: true });
        for (const o of shaded.splice(0)) o.castShadow = true;
        solid = null;
      }
    },
    /** Vung chân đá ra trước mặt. */
    kick() { kickAt = now; },
    /** Bị đá: văng lên lộn một vòng theo hướng (x, z) của chính nhân vật, rồi loạng choạng. */
    knock(x, z) { axis.set(z, 0, -x).normalize(); knockAt = now; hitAt = now + .75; hitPower = .8; },
    /** Rút súng điện chĩa tới trước; hit = false thì chích hụt, cất súng sớm. */
    zap(hit) { zapAt = now; zapFor = DRAW + (hit ? SHOCK : .45); },
    /** Đầu súng điện trong cảnh. */
    muzzle(out) { grip.updateWorldMatrix(true, false); return grip.localToWorld(out.set(0, .17, -.42)); },
    /** Bị chích: giật đùng đùng, lòe xương, tóc dựng, rồi mặt lem và bốc khói. */
    shock() { shockAt = now; hitAt = now + SHOCK; hitPower = 1; },
    talk(laugh) { talkUntil = now + 1.6; if (laugh) laughUntil = now + 2; },
    react(v, now) { mood = v; moodUntil = now + 5; },
    update(t) {
      step += (t - now) * 11 * pace;
      now = t;
      const m = t < moodUntil ? mood : 0;
      body.position.y = m > 0 ? Math.abs(Math.sin(t * 7)) * .3 : 0;
      if (t < laughUntil) body.position.y = Math.abs(Math.sin(t * 16)) * .09;
      if (riding) { // ngồi trên xe thì không nhún theo bước chân, chỉ rung nhẹ theo máy
        for (const w of wheels) w.rotation.x = -step * .9;
        if (pace > .05) body.position.y += Math.sin(t * 34 + phase) * .012 * pace;
      } else if (pace > .05) body.position.y += Math.abs(Math.sin(step)) * .1 * pace;
      legs.forEach((l, i) => { l.rotation.x = Math.sin(step + i * Math.PI) * .7 * pace + (i ? -.7 : .5) * leap; });
      const h = t - hitAt, sway = h >= 0 && h < 1.2 ? Math.sin(h * 13) * Math.exp(-h * 3.5) * hitPower : 0;
      const w = t - throwAt, throwing = w < .75; // ngả ra lấy đà, xoay hông quật tới, rồi thu tay về
      const bend = throwing ? through(w, [[0, 0], [.18, .2], [.38, -.4], [.75, 0]]) : 0, twist = throwing ? through(w, [[0, 0], [.18, -.6], [.38, .55], [.75, 0]]) : 0;
      body.rotation.set(sway * .55 + bend, twist, sway * .2);
      if (throwing) legs[0].rotation.x += through(w, [[0, 0], [.18, .8], [.34, .35], [.75, 0]]); // nhấc chân trái bước tới
      const c = t - crushAt, flat = c < 2 ? (c < .9 ? .35 : 1 - .65 * Math.exp(-(c - .9) * 5) * Math.cos((c - .9) * 14)) : 1;
      body.scale.set(1 + (1 - flat) * .5, flat, 1 + (1 - flat) * .5);
      const q = Math.min(1, (t - knockAt) / .75);
      whole.quaternion.setFromAxisAngle(axis, Math.PI * 2 * q * q * (3 - 2 * q));
      whole.position.copy(waist).applyQuaternion(whole.quaternion).negate().add(waist);
      whole.position.y += 4 * q * (1 - q) * .9;
      const f = (t - kickAt) / .42, boot = f < 1 ? Math.sin(f * Math.PI) : 0;
      legs[1].rotation.x += 1.75 * boot; legs[1].scale.y = 1 + .5 * boot;
      body.rotation.x += .4 * boot;
      const e = t - actAt;
      if (act && e > 3) act = null;
      const on = act ? Math.min(1, e * 5, (3 - e) * 5) : 0; // vào và ra êm
      const k = t - chokeAt, choking = k >= 0 && k < 1.8;
      tongue.visible = act === 'leu' || choking; tears.visible = act === 'khoc';
      let L0 = 0, R0 = 0, wide = 0, nod = 0, tilt = 0;
      if (act === 'mua') {
        L0 = 1.3 + Math.sin(e * 9) * .8; R0 = 1.3 - Math.sin(e * 9) * .8;
        body.position.y = Math.abs(Math.sin(e * 9)) * .16 * on;
        body.rotation.y += Math.sin(e * 4.5) * .6 * on; body.rotation.z += Math.sin(e * 9) * .2 * on;
      } else if (act === 'khoc') {
        L0 = R0 = 1.35 + Math.sin(e * 14) * .08; wide = -.25; nod = -.25; tilt = Math.sin(e * 7) * .12;
        body.position.y = Math.abs(Math.sin(e * 14)) * .04 * on;
        tears.children.forEach((d, i) => {
          const q = (e * 1.3 + i * .25) % 1, s = i % 2 ? 1 : -1;
          d.position.set(s * (.17 + q * .3), -.02 + q * .5 - q * q * 1.3, -.46 - q * .15);
        });
      } else if (act === 'lay') {
        const down = (1 - Math.cos(e / 3 * Math.PI * 6)) / 2;
        L0 = R0 = .95; wide = -.45; nod = -.35 * down;
        body.rotation.x -= down * .75 * on;
      } else if (act === 'vo') {
        L0 = Math.max(0, Math.sin(e * 16)) * 1.1; R0 = Math.max(0, -Math.sin(e * 16)) * 1.1;
        body.rotation.x -= .15 * on;
      } else if (act === 'leu') {
        L0 = R0 = 1.75; wide = .5 + Math.sin(e * 18) * .15; tilt = Math.sin(e * 6) * .25;
      }
      const swing = Math.sin(step) * .5 * pace;
      arms[0].rotation.set(L0 * on + swing + leap * 1.3, 0, wide * on + (leap + boot * 2) * .35); // thêm z âm: chụm tay vào, dương: dang ra
      const g = t - zapAt, z = t - shockAt, jolt = z < SHOCK ? Math.min(1, z * 14) * (calm ? .2 : 1) : 0;
      const drawn = g < zapFor + .3 ? through(g, [[0, 0], [DRAW, 1], [zapFor, 1], [zapFor + .3, 0]]) : 0; // hai tay chĩa súng
      take(jolt ? null : g < zapFor + .1 ? 'chich' : w < RELEASE ? thrown : w < .6 ? null : possessed ? 'socola' : !standing ? null : held);
      grip.scale.setScalar(1.35 * Math.min(1, .3 + (t - tookAt) * 5));
      carry += ((standing && held ? 1 : 0) * (1 - on) - carry) * .2;
      let reach = CARRY.x * carry, out = CARRY.y * carry;
      if (throwing) {
        reach = through(w, [[0, reach], [.18, 2.7], [RELEASE, 1.1], [.4, -.3], [.75, reach]]);
        out = through(w, [[0, out], [.18, -.5], [.4, .45], [.75, out]]);
      }
      arms[1].rotation.set(R0 * on - swing * (1 - carry * .7) + leap * 1.3 * (1 - carry) + reach, out, -wide * on - (leap + boot * 2) * .35);
      if (drawn) {
        const kick = g > DRAW && g < zapFor ? Math.sin(t * 60) * .025 : 0, k = drawn;
        arms[1].rotation.set(arms[1].rotation.x * (1 - k) + (.52 + kick) * k, arms[1].rotation.y * (1 - k) + .3 * k, arms[1].rotation.z * (1 - k));
        arms[0].rotation.set(arms[0].rotation.x * (1 - k) + (.5 + kick) * k, arms[0].rotation.y * (1 - k) - .55 * k, arms[0].rotation.z * (1 - k));
        body.rotation.x -= .2 * k;
        legs[0].rotation.x += .5 * k; legs[1].rotation.x -= .4 * k;
      }
      if (inHand === 'chich') grip.quaternion.copy(arms[1].quaternion).invert(); else grip.quaternion.setFromEuler(CARRY).invert(); // súng luôn nằm ngang
      // bị giật: tay chân dang cứng, cả người rung bần bật
      body.position.x = Math.sin(t * 95) * .045 * jolt; body.position.z = Math.cos(t * 83) * .03 * jolt;
      own.position.y = 0;
      if (possessed) {
        const windy = t < blowTill, bite = !throwing && !drawn && !on && !choking ? through((t + phase) % 4.6, [[0, 0], [.35, 1], [1, 1], [1.35, 0]]) : 0;
        if (!throwing && !drawn && !on) arms[1].rotation.set(arms[1].rotation.x + .25 + bite * 1.1, arms[1].rotation.y * (1 - bite), arms[1].rotation.z + bite * .36);
        gala.fan.visible = windy && !solid;
        if (windy) gala.rotor.rotation.z = t * 26;
        gala.tails.forEach((tail, i) => { tail.rotation.x = windy ? -1.1 + Math.sin(t * 17 + i * 2) * .3 : -.08; });
        if (choking) { // gập người ho, tay đấm ngực
          const cough = Math.abs(Math.sin(k * Math.PI * 2.2)) * Math.min(1, (1.8 - k) * 3);
          body.rotation.x -= cough * .45; body.position.y += cough * .12;
          arms[0].rotation.set(1.25 + cough * .2, 0, -.5);
        }
      }
      if (jolt) {
        body.position.y += (.1 + Math.abs(Math.sin(t * 41)) * .07) * jolt;
        body.rotation.x += .16 * jolt; body.rotation.z += Math.sin(t * 71) * .07 * jolt;
        arms.forEach((l, i) => l.rotation.set(.75 + Math.sin(t * 78 + i) * .16 * jolt, (i ? -1 : 1) * (1.15 + Math.sin(t * 64 + i * 2) * .14 * jolt), 0));
        legs.forEach((l, i) => { l.rotation.x = (i ? -.3 : .3) + Math.sin(t * 74 + i * 2) * .22 * jolt; });
        own.position.y = (.22 + Math.sin(t * 50) * .05) * jolt; // nón nảy khỏi đầu
      }
      xray(!solid && z < SHOCK && FLASHES.some(([a, b]) => z > a && z < b));
      frizz.visible = (burnt || z < 4.2) && !hatted && !ragged;
      if (frizz.visible) frizz.scale.setScalar(burnt && z >= 4.2 ? 1 : through(z, [[0, .55], [.12, 1.12], [.3, 1], [3.6, 1], [4.2, .55]]) + Math.sin(t * 80) * .03 * jolt);
      marks.lonoi.visible = sooty || (z > SHOCK && z < 4.6);
      smoke.visible = !solid && z > SHOCK - .2 && z < 4.2;
      if (smoke.visible) {
        fume.opacity = Math.min(1, (z - SHOCK + .2) * 3, (4.2 - z) * 1.2) * .5;
        smoke.children.forEach((p, i) => {
          const u = (z * .55 + i / 7) % 1;
          p.position.set(Math.sin(i * 2.1 + u * 3) * (.12 + u * .16), .42 + u * 1.15, Math.cos(i * 1.7 + u * 2) * .14);
          p.scale.setScalar((.05 + u * .15) * Math.min(1, (1 - u) * 4));
        });
      }
      if (cig.visible) ash.emissiveIntensity = 1.1 + Math.sin(t * 2.2 + phase) * .8;
      const jaw = jolt ? 2.4 + Math.sin(t * 60) * .8 * jolt : t < talkUntil ? 1 + Math.abs(Math.sin(t * 15)) * 1.6 : 1;
      smile.scale.y = jaw;
      stain.visible = t < stainUntil;
      if (stain.visible) stain.position.y = -Math.max(0, 1.5 - (stainUntil - t)) * .1; // chảy xuống rồi hết
      if (crown.visible) crown.rotation.y = t * .8;
      if (cloud.visible) drops.forEach((d, i) => { d.position.y = -.12 - ((t * .9 + i * .37) % 1) * .42; });
      head.rotation.x = m < 0 ? -.4 : Math.sin(t * .9 + phase) * .05;
      head.rotation.x += nod * on; head.rotation.z = tilt * on;
      head.rotation.y = Math.sin(t * .45 + phase) * .2;
      if (choking) head.rotation.z += Math.sin(k * 38) * .14;
      if (popped) {
        const q = t - gapeAt;
        popped.visible = q >= 0 && q < 2.4 && plain.visible;
        if (popped.visible) popped.children.forEach((eye, i) => { // bật ra như lò xo rồi rụt vào
          const out = through(q, [[0, 0], [.16, 1.45], [.3, .85], [.45, 1.1], [1.9, 1], [2.4, 0]]);
          eye.position.set((i ? 1 : -1) * (.17 + out * .03), .04, -.4 - out * .32 - Math.sin(t * 23 + i) * .012);
          eye.scale.setScalar(.35 + out * .75);
        });
        if (q >= 0 && q < 2.4) smile.scale.y = 3.4;
      }
      if (jolt) { head.rotation.x += .22 * jolt; head.rotation.z += Math.sin(t * 88) * .17 * jolt; }
      torso.scale.y = 1 + Math.sin(t * 1.8 + phase) * .015;
      const blink = jolt ? 2 : (t + phase) % 4.2 < .12 ? .1 : 1.3;
      eyes.forEach((e) => { e.scale.y = blink; });
    },
    dispose() {
      xray(false);
      root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      root.removeFromParent();
    },
  };
}

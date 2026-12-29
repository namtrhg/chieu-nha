import * as THREE from 'three';
import { makeProp } from './props.js';
import { maskTexture } from './textures.js';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .75, ...o });
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

const LOOKS = [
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

/** Vung tay bao lâu thì món rời tay (giây). */
export const RELEASE = .3;
const CARRY = new THREE.Euler(.75, -.75, 0); // tay phải lúc cầm đồ: đưa ra bên hông để nhìn từ sau lưng vẫn thấy
/** Chỗ đặt món so với lòng bàn tay; không ghi thì món nằm trên tay. Món có cán thì nắm vào cán. */
const GRIP = { dep: [0, .14, -.12], hoa: [0, .24, 0], chao: [0, .26, 0], bia: [-.18, .06, 0], ga: [0, .1, 0], caulong: [0, .22, 0], ca: [0, .16, 0], tien: [0, .16, 0], gach: [0, .18, 0] };
/** Đi qua các mốc [giây, giá trị], êm ở hai đầu mỗi đoạn. */
function through(t, marks) {
  let i = 1;
  while (i < marks.length - 1 && t > marks[i][0]) i++;
  const [t0, a] = marks[i - 1], [t1, b] = marks[i], k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return a + (b - a) * k * k * (3 - 2 * k);
}

/** Nhân vật chibi, mặt nhìn về phía -z cục bộ (tâm bàn). */
export function makeAvatar(look) {
  const L = LOOKS[look % LOOKS.length];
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
  if (!['khan', 'coi'].includes(L.hat)) { // ai không có khăn hay mũ riêng thì đội nón lá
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
  }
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
  const stool = mesh(new THREE.CylinderGeometry(.5, .42, .5, 24), mat(0x5d2e18), 0, -.3, 0);
  const legs = [-1, 1].map((s) => { // chỉ hiện lúc rời ghế đi dạo
    const leg = new THREE.Group(), shoe = mesh(new THREE.SphereGeometry(.15, 14, 10), dark, 0, -.62, -.07);
    shoe.scale.set(.85, .6, 1.35);
    leg.position.set(s * .2, .12, 0);
    leg.add(mesh(new THREE.CapsuleGeometry(.13, .42, 4, 12), mat(0x2b3440), 0, -.3, 0), shoe);
    leg.visible = false;
    whole.add(leg);
    return leg;
  });
  whole.add(body);
  root.add(whole, stool);
  root.scale.setScalar(1.05);

  const phase = look * 1.7;
  let mood = 0, moodUntil = 0, now = 0, hitAt = -9, hitPower = 0, stainUntil = 0, talkUntil = 0, laughUntil = 0, throwAt = -9, crushAt = -9, kickAt = -9, knockAt = -9, act = null, actAt = 0, pace = 0, step = 0, leap = 0;
  let ragged = false, hatted = false;
  /** Chọn nón hay tóc để hiện, rồi đặt vương miện và mây lên đúng đỉnh đầu. */
  function dress() {
    own.visible = hatted && !ragged; bare.visible = !hatted && !ragged;
    const h = ragged ? .72 : hatted ? { khan: .52, coi: .6 }[L.hat] ?? .78 : L.hat === 'bun' ? .78 : .52;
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
      ragged = kind === 'nonrach';
      dress();
    },
    /** Đội nón hay để đầu trần. */
    setHat(on) { hatted = on; dress(); },
    /** Thay mặt bằng emoji (khoá trong MASKS); null là về mặt thật. */
    setMask(kind) {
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
      for (const l of legs) l.visible = up;
      pace = up && !air ? speed : 0;
      leap = air;
    },
    /** Món cầm trên tay, chỉ hiện lúc đứng; null là tay không. */
    hold(kind) { held = kind; },
    /** Lấy đà rồi ném; món rời tay sau RELEASE giây. */
    toss(kind) { throwAt = now; thrown = kind; },
    /** Chỗ bàn tay cầm đồ trong cảnh. */
    hand(out) { return grip.getWorldPosition(out); },
    /** Vung chân đá ra trước mặt. */
    kick() { kickAt = now; },
    /** Bị đá: văng lên lộn một vòng theo hướng (x, z) của chính nhân vật, rồi loạng choạng. */
    knock(x, z) { axis.set(z, 0, -x).normalize(); knockAt = now; hitAt = now + .75; hitPower = .8; },
    talk(laugh) { talkUntil = now + 1.6; if (laugh) laughUntil = now + 2; },
    react(v, now) { mood = v; moodUntil = now + 5; },
    update(t) {
      step += (t - now) * 11 * pace;
      now = t;
      const m = t < moodUntil ? mood : 0;
      body.position.y = m > 0 ? Math.abs(Math.sin(t * 7)) * .3 : 0;
      if (t < laughUntil) body.position.y = Math.abs(Math.sin(t * 16)) * .09;
      if (pace > .05) body.position.y += Math.abs(Math.sin(step)) * .1 * pace;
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
      tongue.visible = act === 'leu'; tears.visible = act === 'khoc';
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
      take(w < RELEASE ? thrown : w < .6 || !standing ? null : held);
      grip.scale.setScalar(1.35 * Math.min(1, .3 + (t - tookAt) * 5));
      carry += ((standing && held ? 1 : 0) * (1 - on) - carry) * .2;
      let reach = CARRY.x * carry, out = CARRY.y * carry;
      if (throwing) {
        reach = through(w, [[0, reach], [.18, 2.7], [RELEASE, 1.1], [.4, -.3], [.75, reach]]);
        out = through(w, [[0, out], [.18, -.5], [.4, .45], [.75, out]]);
      }
      arms[1].rotation.set(R0 * on - swing * (1 - carry * .7) + leap * 1.3 * (1 - carry) + reach, out, -wide * on - (leap + boot * 2) * .35);
      const jaw = t < talkUntil ? 1 + Math.abs(Math.sin(t * 15)) * 1.6 : 1;
      smile.scale.y = jaw;
      stain.visible = t < stainUntil;
      if (stain.visible) stain.position.y = -Math.max(0, 1.5 - (stainUntil - t)) * .1; // chảy xuống rồi hết
      if (crown.visible) crown.rotation.y = t * .8;
      if (cloud.visible) drops.forEach((d, i) => { d.position.y = -.12 - ((t * .9 + i * .37) % 1) * .42; });
      head.rotation.x = m < 0 ? -.4 : Math.sin(t * .9 + phase) * .05;
      head.rotation.x += nod * on; head.rotation.z = tilt * on;
      head.rotation.y = Math.sin(t * .45 + phase) * .2;
      torso.scale.y = 1 + Math.sin(t * 1.8 + phase) * .015;
      const blink = (t + phase) % 4.2 < .12 ? .1 : 1.3;
      eyes.forEach((e) => { e.scale.y = blink; });
    },
    dispose() {
      root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      root.removeFromParent();
    },
  };
}

import * as THREE from 'three';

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
  head.add(mesh(new THREE.SphereGeometry(.46, 32, 24), skin));
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(.055, 12, 10), dark, s * .16, .02, -.43);
    e.scale.y = 1.3;
    eyes.push(e);
    head.add(e, mesh(new THREE.SphereGeometry(.09, 12, 10), skin, s * .45, -.02, 0));
    const blush = mesh(new THREE.CircleGeometry(.07, 16), mat(0xe2725b, { transparent: true, opacity: .45 }), s * .27, -.1, -.39);
    blush.rotation.y = Math.PI + s * -.55;
    blush.castShadow = false;
    head.add(blush);
  }
  const smile = mesh(new THREE.TorusGeometry(.09, .018, 8, 16, Math.PI), dark, 0, -.1, -.44);
  smile.rotation.z = Math.PI;
  head.add(smile);

  const cap = () => {
    const h = mesh(new THREE.SphereGeometry(.49, 32, 16, 0, Math.PI * 2, 0, Math.PI * .52), hair, 0, .03, .05);
    h.rotation.x = .38;
    return h;
  };
  if (L.hat !== 'coi') head.add(cap());
  const own = new THREE.Group(); // nón của mình, cất đi khi phải đội nón rách
  head.add(own);
  if (L.hat === 'non') {
    const brim = mesh(new THREE.ConeGeometry(.82, .52, 40, 1, true), straw, 0, .48, 0);
    straw.side = THREE.DoubleSide;
    own.add(brim);
  } else if (L.hat === 'khan') {
    for (let i = 0; i < 3; i++) {
      const t = mesh(new THREE.TorusGeometry(.43 + i * .035, .07, 10, 40), mat(0x1f3a63), 0, .22 + i * .07, .04);
      t.rotation.x = Math.PI / 2 + .12;
      own.add(t);
    }
  } else if (L.hat === 'bun') {
    own.add(mesh(new THREE.SphereGeometry(.2, 20, 16), hair, 0, .55, .12));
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
  const up = L.hat === 'non' || L.hat === 'bun' ? .78 : L.hat === 'coi' ? .6 : .52;
  const crown = new THREE.Group(), gold = mat(0xf0b83c, { metalness: .8, roughness: .25, side: THREE.DoubleSide });
  crown.add(mesh(new THREE.CylinderGeometry(.25, .22, .13, 24, 1, true), gold));
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    crown.add(mesh(new THREE.ConeGeometry(.07, .17, 4), gold, Math.sin(a) * .24, .13, Math.cos(a) * .24), mesh(new THREE.SphereGeometry(.03, 8, 6), mat(0xd23a2a), Math.sin(a) * .25, .01, Math.cos(a) * .25));
  }
  crown.position.y = up;
  const cloud = new THREE.Group(), grey = mat(0x8296a0, { roughness: 1 }), rain = mat(0x9fd3ea, { emissive: 0x3a6f88 }), drops = [];
  for (const [x, y, r] of [[0, .05, .24], [.25, 0, .18], [-.25, 0, .18], [.1, .12, .17]]) cloud.add(mesh(new THREE.SphereGeometry(r, 16, 12), grey, x, y, 0));
  for (let i = 0; i < 6; i++) { const d = mesh(new THREE.CapsuleGeometry(.012, .08, 2, 6), rain, -.3 + i * .12, 0, (i % 2) * .16 - .08); drops.push(d); cloud.add(d); }
  cloud.position.y = up + .42;
  crown.visible = cloud.visible = false;
  head.add(stain, crown, cloud);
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
      own.visible = kind !== 'nonrach';
      const h = kind === 'nonrach' ? .72 : up;
      crown.position.y = h; cloud.position.y = h + .42;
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
      stool.visible = !up;
      for (const l of legs) l.visible = up;
      pace = up && !air ? speed : 0;
      leap = air;
    },
    toss() { throwAt = now; },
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
      const w = t - throwAt, lean = w < .5 ? Math.sin(w / .5 * Math.PI) : 0;
      body.rotation.set(sway * .55 - lean * .35, lean * .5, sway * .2);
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
      arms[1].rotation.set(R0 * on - swing + leap * 1.3, 0, -wide * on - (leap + boot * 2) * .35);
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

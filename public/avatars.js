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
];

/** Nhân vật chibi, mặt nhìn về phía -z cục bộ (tâm bàn). */
export function makeAvatar(look) {
  const L = LOOKS[look % LOOKS.length];
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const shirt = mat(L.shirt), skin = mat(L.skin, { roughness: .6 }), hair = mat(0x1c1716), dark = mat(0x17110f, { roughness: .3 });
  const straw = mat(0xe6cf95, { roughness: .9 });

  const torso = mesh(new THREE.CapsuleGeometry(.44, .5, 6, 20), shirt, 0, .55, 0);
  torso.scale.set(1.1, 1, .85);
  body.add(torso);
  for (const s of [-1, 1]) {
    const arm = mesh(new THREE.CapsuleGeometry(.13, .52, 4, 12), shirt, s * .48, .52, -.3);
    arm.rotation.set(1.15, 0, s * .28);
    body.add(arm, mesh(new THREE.SphereGeometry(.14, 16, 12), skin, s * .39, .4, -.64));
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
  if (L.hat === 'non') {
    const brim = mesh(new THREE.ConeGeometry(.82, .52, 40, 1, true), straw, 0, .48, 0);
    straw.side = THREE.DoubleSide;
    head.add(brim);
  } else if (L.hat === 'khan') {
    for (let i = 0; i < 3; i++) {
      const t = mesh(new THREE.TorusGeometry(.43 + i * .035, .07, 10, 40), mat(0x1f3a63), 0, .22 + i * .07, .04);
      t.rotation.x = Math.PI / 2 + .12;
      head.add(t);
    }
  } else if (L.hat === 'bun') {
    head.add(mesh(new THREE.SphereGeometry(.2, 20, 16), hair, 0, .55, .12));
  } else if (L.hat === 'bob') {
    for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(.2, 20, 16), hair, s * .42, -.12, .14));
  } else if (L.hat === 'coi') {
    const helmet = mesh(new THREE.SphereGeometry(.53, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x4b6238), 0, .08, 0);
    const brim = mesh(new THREE.CylinderGeometry(.68, .7, .05, 40), mat(0x4b6238), 0, .1, 0);
    head.add(helmet, brim);
  }
  // vết cà chua, trứng dính trên mặt
  const stain = new THREE.Group(), goo = mat(0xffffff, { roughness: .25 });
  for (const [x, y, r] of [[0, .12, .17], [.15, .02, .09], [-.14, .06, .11], [.04, -.09, .07], [-.06, .25, .08]]) {
    const b = mesh(new THREE.SphereGeometry(r, 14, 10), goo, x, y, -.4 + (x * x + y * y) * 1.1);
    b.scale.z = .35;
    stain.add(b);
  }
  stain.visible = false;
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
  root.add(body, mesh(new THREE.CylinderGeometry(.5, .42, .5, 24), mat(0x5d2e18), 0, -.3, 0));
  root.scale.setScalar(1.05);

  const phase = look * 1.7;
  let mood = 0, moodUntil = 0, now = 0, hitAt = -9, hitPower = 0, stainUntil = 0, talkUntil = 0, laughUntil = 0, throwAt = -9;
  return {
    root,
    top: 2.3, // chỗ đặt nhãn tên
    setTitle(v) {
      crown.visible = v === 'rich'; cloud.visible = v === 'broke';
      this.top = v === 'broke' ? 3 : v === 'rich' ? 2.72 : 2.3;
    },
    /** Trúng đồ: ngả ra sau; stainColor thì dính lên mặt. */
    hit(power, stainColor) {
      hitAt = now; hitPower = power;
      if (stainColor != null) { goo.color.set(stainColor); stainUntil = now + 4; }
    },
    toss() { throwAt = now; },
    talk(laugh) { talkUntil = now + 1.6; if (laugh) laughUntil = now + 2; },
    react(v, now) { mood = v; moodUntil = now + 5; },
    update(t) {
      now = t;
      const m = t < moodUntil ? mood : 0;
      body.position.y = m > 0 ? Math.abs(Math.sin(t * 7)) * .3 : 0;
      if (t < laughUntil) body.position.y = Math.abs(Math.sin(t * 16)) * .09;
      const h = t - hitAt, sway = h < 1.2 ? Math.sin(h * 13) * Math.exp(-h * 3.5) * hitPower : 0;
      const w = t - throwAt, lean = w < .5 ? Math.sin(w / .5 * Math.PI) : 0;
      body.rotation.set(sway * .55 - lean * .35, lean * .5, sway * .2);
      const jaw = t < talkUntil ? 1 + Math.abs(Math.sin(t * 15)) * 1.6 : 1;
      smile.scale.y = jaw;
      stain.visible = t < stainUntil;
      if (stain.visible) stain.position.y = -Math.max(0, 1.5 - (stainUntil - t)) * .1; // chảy xuống rồi hết
      if (crown.visible) crown.rotation.y = t * .8;
      if (cloud.visible) drops.forEach((d, i) => { d.position.y = -.12 - ((t * .9 + i * .37) % 1) * .42; });
      head.rotation.x = m < 0 ? -.4 : Math.sin(t * .9 + phase) * .05;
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

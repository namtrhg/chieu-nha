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
  head.position.y = 1.42;
  body.add(head);
  root.add(body, mesh(new THREE.CylinderGeometry(.5, .42, .5, 24), mat(0x5d2e18), 0, -.3, 0));
  root.scale.setScalar(1.05);

  const phase = look * 1.7;
  let mood = 0, moodUntil = 0;
  return {
    root,
    react(v, now) { mood = v; moodUntil = now + 5; },
    update(t) {
      const m = t < moodUntil ? mood : 0;
      body.position.y = m > 0 ? Math.abs(Math.sin(t * 7)) * .3 : 0;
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

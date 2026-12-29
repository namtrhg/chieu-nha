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
/** Nhãn lon bò cụng: hai con bò đỏ húc nhau trước mặt trời, in ở cả hai mặt lon. */
function canLabel() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1024; c.height = 512;
  g.fillStyle = '#e3aa2c'; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#b3161b'; g.fillRect(0, 0, 1024, 34); g.fillRect(0, 478, 1024, 34);
  const bull = () => { // quay đầu sang phải, đầu cúi
    g.beginPath();
    g.moveTo(-186, -14); g.bezierCurveTo(-170, -62, -120, -58, -92, -66); g.bezierCurveTo(-66, -92, -36, -78, -24, -50);
    g.lineTo(-4, -22); g.lineTo(-10, 14); g.lineTo(-34, 16); g.lineTo(-52, 4); g.lineTo(-46, 34); g.lineTo(-22, 58); g.lineTo(-40, 66); g.lineTo(-72, 36);
    g.lineTo(-84, 22); g.lineTo(-128, 20); g.lineTo(-140, 44); g.lineTo(-168, 68); g.lineTo(-184, 60); g.lineTo(-166, 32); g.closePath();
    g.fill();
    g.lineCap = 'round'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(-24, -44); g.quadraticCurveTo(-2, -58, -4, -84); g.stroke(); // sừng
    g.beginPath(); g.moveTo(-182, -16); g.quadraticCurveTo(-214, -34, -200, -74); g.stroke(); // đuôi
  };
  for (const x of [256, 768]) {
    g.save();
    g.translate(x, 206);
    g.fillStyle = '#fff0a8'; g.beginPath(); g.arc(0, -10, 92, 0, 7); g.fill();
    g.fillStyle = g.strokeStyle = '#c4161c';
    bull(); g.scale(-1, 1); bull();
    g.restore();
    g.fillStyle = '#b3161b'; g.textAlign = 'center';
    g.font = '900 104px "Be Vietnam Pro", Arial, sans-serif';
    g.fillText('BÒ CỤNG', x, 420, 440);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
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
  socola(g) { // thanh sô-cô-la bóc dở, của người được thần bài nhập
    const cacao = mat(0x4a2413, { roughness: .35 }), foil = mat(0xf0c14a, { metalness: .75, roughness: .28 });
    part(g, new THREE.BoxGeometry(.2, .44, .05), cacao, 0, .04, 0);
    for (const x of [-.048, .048]) for (const y of [.09, .2]) part(g, new THREE.BoxGeometry(.082, .095, .07), cacao, x, y, 0);
    part(g, new THREE.BoxGeometry(.225, .24, .085), foil, 0, -.09, 0);
    part(g, new THREE.BoxGeometry(.232, .11, .092), mat(0xb3241c), 0, -.11, 0);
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
  duahau(g) { // nửa quả bổ đôi, ruột quay ra trước
    const half = new THREE.SphereGeometry(.24, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    part(g, half, mat(0x2f7a34, { roughness: .4 })).rotation.x = -Math.PI / 2;
    part(g, new THREE.CylinderGeometry(.24, .24, .012, 28), mat(0xe6f2c4), 0, 0, .004).rotation.x = Math.PI / 2;
    part(g, new THREE.CylinderGeometry(.205, .205, .014, 28), mat(0xe8364a, { roughness: .35 }), 0, 0, .01).rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++) part(g, new THREE.SphereGeometry(.017, 8, 6), mat(0x1c120a), Math.sin(i * .898) * .12, Math.cos(i * .898) * .12, .018).scale.set(.8, 1.4, .5);
  },
  banhkem(g) {
    part(g, new THREE.CylinderGeometry(.23, .21, .15, 28), mat(0xf7c6d2), 0, -.08, 0);
    part(g, new THREE.CylinderGeometry(.235, .235, .05, 28), mat(0xfffaf0), 0, .01, 0);
    for (let i = 0; i < 8; i++) part(g, new THREE.SphereGeometry(.05, 12, 8), mat(0xfffaf0), Math.sin(i * .785) * .18, .05, Math.cos(i * .785) * .18);
    part(g, new THREE.SphereGeometry(.06, 14, 10), mat(0xd42030, { roughness: .2 }), 0, .09, 0);
  },
  saurieng(g) {
    const skin = mat(0x9aa23a, { roughness: .8 }), up = new THREE.Vector3(0, 1, 0), n = 54;
    part(g, new THREE.SphereGeometry(.19, 20, 14), skin).scale.y = 1.2;
    const spike = new THREE.ConeGeometry(.035, .08, 5);
    for (let i = 0; i < n; i++) { // gai rải đều trên mặt cầu
      const y = 1 - (i + .5) * 2 / n, r = Math.sqrt(1 - y * y), a = i * 2.4, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      part(g, spike, skin, d.x * .21, d.y * .25, d.z * .21).quaternion.setFromUnitVectors(up, d);
    }
    part(g, new THREE.CylinderGeometry(.025, .035, .12, 8), mat(0x6b4a26), 0, .31, 0);
  },
  mamtom(g) { // hũ mắm nắp đỏ
    part(g, new THREE.CylinderGeometry(.16, .15, .3, 24), mat(0x7d5673, { roughness: .2 }), 0, -.05, 0);
    part(g, new THREE.CylinderGeometry(.163, .158, .13, 24), mat(0xf3e2b8), 0, -.05, 0);
    part(g, new THREE.CylinderGeometry(.12, .14, .05, 24), mat(0x7d5673), 0, .12, 0);
    part(g, new THREE.CylinderGeometry(.14, .14, .07, 24), mat(0xc8281e), 0, .18, 0);
  },
  ca(g) {
    const blue = mat(0x5f9bb5, { roughness: .25 }), fin = mat(0x3f7389);
    part(g, new THREE.SphereGeometry(.15, 24, 16), blue).scale.set(1.7, .95, .55);
    const tail = part(g, new THREE.ConeGeometry(.14, .18, 4), fin, .3, 0, 0);
    tail.rotation.z = Math.PI / 2; tail.scale.z = .3;
    part(g, new THREE.ConeGeometry(.08, .13, 4), fin, .02, .16, 0).scale.z = .3;
    for (const z of [-.065, .065]) {
      part(g, new THREE.SphereGeometry(.032, 12, 8), mat(0xffffff), -.16, .04, z);
      part(g, new THREE.SphereGeometry(.017, 8, 6), mat(0x1c120a), -.17, .04, z * 1.4);
    }
  },
  ga(g) { // gà cao su
    const skin = mat(0xf2c230, { roughness: .35 }), red = mat(0xd8321f);
    part(g, new THREE.SphereGeometry(.14, 20, 14), skin, 0, -.1, 0).scale.y = 1.2;
    part(g, new THREE.CylinderGeometry(.045, .07, .2, 14), skin, 0, .1, 0);
    part(g, new THREE.SphereGeometry(.08, 16, 12), skin, 0, .22, 0);
    for (const [x, y] of [[-.04, .29], [0, .31], [.04, .29]]) part(g, new THREE.SphereGeometry(.03, 10, 8), red, x, y, 0);
    part(g, new THREE.ConeGeometry(.03, .09, 8), mat(0xf07a1c), 0, .21, .11).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      part(g, new THREE.SphereGeometry(.016, 8, 6), mat(0x1c120a), s * .035, .245, .068);
      part(g, new THREE.CylinderGeometry(.014, .014, .16, 8), mat(0xf07a1c), s * .06, -.31, 0);
      const wing = part(g, new THREE.SphereGeometry(.07, 12, 8), skin, s * .15, -.08, 0);
      wing.scale.set(.5, 1.3, .8); wing.rotation.z = s * .4;
    }
  },
  chao(g) { // lòng chảo quay ra trước
    const iron = mat(0x3d4348, { roughness: .35, metalness: .5 });
    part(g, new THREE.CylinderGeometry(.2, .16, .06, 28), iron, 0, .08, 0).rotation.x = Math.PI / 2;
    part(g, new THREE.TorusGeometry(.2, .016, 8, 28), mat(0x7b858c), 0, .08, .03);
    part(g, new THREE.CylinderGeometry(.165, .165, .01, 28), mat(0x20262a), 0, .08, .03).rotation.x = Math.PI / 2;
    part(g, new THREE.CylinderGeometry(.026, .032, .28, 10), mat(0x8a4f28), 0, -.24, 0);
  },
  gach(g) {
    part(g, new THREE.BoxGeometry(.44, .2, .22), mat(0xb5492c, { roughness: .9 }));
    for (const x of [-.12, 0, .12]) part(g, new THREE.CylinderGeometry(.035, .035, .01, 14), mat(0x5e2214), x, .1, 0);
  },
  bongnuoc(g) {
    part(g, new THREE.SphereGeometry(.2, 24, 18), mat(0x2f9be0, { roughness: .1 }), 0, -.03, 0).scale.y = 1.12;
    part(g, new THREE.ConeGeometry(.04, .07, 10), mat(0x1f79b8), 0, .21, 0);
    part(g, new THREE.SphereGeometry(.035, 10, 8), mat(0xffffff), -.08, .08, .15).scale.y = 1.5;
  },
  giay(g) { // cuộn giấy vệ sinh
    const paper = mat(0xf8f5ec, { roughness: .95 });
    part(g, new THREE.CylinderGeometry(.18, .18, .26, 28), paper);
    part(g, new THREE.CylinderGeometry(.065, .065, .264, 18), mat(0x8c6a45));
    part(g, new THREE.BoxGeometry(.012, .26, .26), paper, .175, -.02, .12);
  },
  tim(g) {
    const pink = mat(0xf0386b, { roughness: .25 }), s = new THREE.Shape();
    s.moveTo(0, -.2); s.bezierCurveTo(-.3, 0, -.22, .22, -.1, .2); s.bezierCurveTo(-.03, .2, 0, .14, 0, .11);
    s.bezierCurveTo(0, .14, .03, .2, .1, .2); s.bezierCurveTo(.22, .22, .3, 0, 0, -.2);
    part(g, new THREE.ExtrudeGeometry(s, { depth: .06, bevelSize: .025, bevelThickness: .03, bevelSegments: 4 }), pink, 0, 0, -.03);
  },
  caulong(g) { // đế bấc ở dưới, vòng lông xoè lên trên
    const cork = mat(0xf4ead2, { roughness: .8 }), feather = mat(0xffffff, { roughness: .9, side: THREE.DoubleSide }), thread = mat(0x2f8f5b);
    part(g, new THREE.SphereGeometry(.085, 20, 14), cork, 0, -.19, 0);
    part(g, new THREE.CylinderGeometry(.087, .087, .05, 20), thread, 0, -.155, 0);
    const vane = new THREE.BoxGeometry(.062, .22, .006), quill = new THREE.CylinderGeometry(.007, .007, .36, 6);
    for (let i = 0; i < 14; i++) {
      const a = i * Math.PI / 7, x = Math.sin(a), z = Math.cos(a);
      part(g, quill, cork, x * .125, .02, z * .125).rotation.set(.33, a, 0, 'YXZ');
      part(g, vane, feather, x * .155, .11, z * .155).rotation.set(.33, a + .12, 0, 'YXZ');
    }
    for (const [y, r] of [[-.06, .1], [.0, .12]]) part(g, new THREE.TorusGeometry(r, .008, 6, 28), thread, 0, y, 0).rotation.x = Math.PI / 2;
  },
  gaybong(g) { // gậy bóng chày của du côn, không nằm trong hàng đồ ném
    const wood = mat(0xc08a4e, { roughness: .5 }), grip = mat(0x1a120c, { roughness: .9 });
    part(g, new THREE.CylinderGeometry(.075, .03, .72, 14), wood, 0, .14, 0);
    part(g, new THREE.SphereGeometry(.075, 14, 10), wood, 0, .5, 0);
    part(g, new THREE.CylinderGeometry(.034, .034, .2, 10), grip, 0, -.22, 0);
    part(g, new THREE.SphereGeometry(.045, 10, 8), grip, 0, -.33, 0);
  },
  bocung(g) { // lon nước tăng lực
    const tin = mat(0xd5dade, { metalness: .6, roughness: .3 }), side = mat(0xffffff, { map: canLabel(), metalness: .25, roughness: .35 });
    part(g, new THREE.CylinderGeometry(.14, .14, .34, 32, 1, true), side).rotation.y = Math.PI / 2; // xoay một mặt nhãn ra trước
    for (const s of [-1, 1]) {
      part(g, new THREE.CylinderGeometry(s > 0 ? .115 : .14, s > 0 ? .14 : .115, .035, 32), tin, 0, s * .187, 0);
      part(g, new THREE.TorusGeometry(.112, .009, 8, 32), tin, 0, s * .206, 0).rotation.x = Math.PI / 2;
    }
    part(g, new THREE.BoxGeometry(.035, .008, .08), mat(0xb3161b), 0, .211, .015); // khoen
  },
  chich(g) { // súng điện, chĩa về -z; không nằm trong hàng đồ ném
    const black = mat(0x1b1e22, { roughness: .45 }), yellow = mat(0xf2c21a), led = mat(0x7fd4ff, { emissive: 0x2f9dff, emissiveIntensity: 2 });
    part(g, new THREE.BoxGeometry(.1, .12, .34), yellow, 0, .13, -.1);
    part(g, new THREE.BoxGeometry(.105, .035, .345), black, 0, .185, -.1);
    part(g, new THREE.BoxGeometry(.085, .24, .11), black, 0, -.02, .02).rotation.x = -.2;
    part(g, new THREE.TorusGeometry(.045, .012, 8, 16), black, 0, .045, -.08).rotation.y = Math.PI / 2;
    part(g, new THREE.BoxGeometry(.115, .135, .05), black, 0, .13, -.28);
    for (const s of [-1, 1]) {
      part(g, new THREE.CylinderGeometry(.012, .012, .09, 8), mat(0xdfe6ea, { metalness: .8, roughness: .25 }), s * .032, .13, -.34).rotation.x = Math.PI / 2;
      part(g, new THREE.BoxGeometry(.006, .02, .2), led, s * .052, .125, -.1);
    }
  },
  tien(g) { // cọc tiền buộc dây
    for (let i = 0; i < 5; i++) part(g, new THREE.BoxGeometry(.46, .028, .23), mat(i % 2 ? 0x7fc4a0 : 0x4fa37c), (i % 2) * .012, -.06 + i * .03, 0);
    part(g, new THREE.BoxGeometry(.09, .16, .245), mat(0xf3d36b), 0, 0, 0);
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
  duahau: { word: 'Bụp!', sound: 'melon', bits: [0xe8364a, 0x2f7a34, 0x1c120a], stain: 0xe8364a, core: 0xf77a86 },
  banhkem: { word: 'Phẹt!', sound: 'splat', bits: [0xfffaf0, 0xf7c6d2, 0xd42030], stain: 0xfffaf0, core: 0xf7c6d2 },
  saurieng: { word: 'Phập!', sound: 'spike', bits: [0x9aa23a, 0xf5dc6a, 0x6f7526] },
  mamtom: { word: 'Ọe!', sound: 'stink', bits: [0x7d5673, 0x9b6f8f, 0xc8281e], stain: 0x7d5673, core: 0x9b6f8f },
  ca: { word: 'Bẹp bẹp!', sound: 'fish', bits: [0x5f9bb5, 0xbfe0ea, 0x3f7389] },
  ga: { word: 'Quéc!', sound: 'chicken', bits: [0xf2c230, 0xfff3c0, 0xd8321f] },
  chao: { word: 'Boong!', sound: 'pan', bits: [0x7b858c, 0xf6ead0, 0xf6b52a] },
  gach: { word: 'Cốp!', sound: 'brick', bits: [0xb5492c, 0xd06a48, 0x7c2f1b] },
  bongnuoc: { word: 'Ùm!', sound: 'splash', bits: [0x2f9be0, 0x9ad7ff, 0xe6f6ff], stain: 0x6fc0f2, core: 0xc4e8ff },
  giay: { word: 'Phạch!', sound: 'paper', bits: [0xf8f5ec, 0xffffff, 0xe4dfd0] },
  tim: { word: 'Yêu!', sound: 'kiss', bits: [0xf0386b, 0xff8fb0, 0xffd0de] },
  caulong: { word: 'Tách!', sound: 'shuttle', bits: [0xffffff, 0xf4ead2, 0x2f8f5b] },
  bocung: { word: 'Keng!', sound: 'can', bits: [0xe3aa2c, 0xc4161c, 0xd5dade] },
  tien: { word: 'Lụm!', sound: 'cash', bits: [0x7fc4a0, 0x4fa37c, 0xf3d36b] },
};
const made = new Map();
export function makeProp(kind) {
  if (!made.has(kind)) { const g = new THREE.Group(); BUILD[kind](g); made.set(kind, g); }
  return made.get(kind).clone(); // chung hình và chất liệu, không cần dọn
}

/** Tia điện: mỗi tia là một chuỗi đoạn gấp khúc, lõi trắng bọc quầng xanh. Mỗi nhịp: clear, line…, show. */
export function makeArcs(scene, max = 120) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), up = new THREE.Vector3(0, 1, 0);
  const o = new THREE.Object3D(), from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3();
  const layers = [[.013, { color: 0xf3fbff }], [.045, { color: 0x3d9bff, transparent: true, opacity: .38, blending: THREE.AdditiveBlending, depthWrite: false }]].map(([r, look]) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, ...look }), max);
    m.frustumCulled = m.visible = false;
    scene.add(m);
    return [m, r];
  });
  let n = 0;
  return {
    clear() { n = 0; },
    line(a, b, steps, jag, thick = 1) {
      from.copy(a);
      for (let i = 1; i <= steps && n < max; i++) {
        const k = i / steps, off = jag * Math.sin(k * Math.PI);
        to.lerpVectors(a, b, k);
        if (i < steps) to.set(to.x + (Math.random() - .5) * off, to.y + (Math.random() - .5) * off, to.z + (Math.random() - .5) * off);
        dir.subVectors(to, from);
        const len = dir.length() || .001;
        o.position.addVectors(from, to).multiplyScalar(.5);
        o.quaternion.setFromUnitVectors(up, dir.divideScalar(len));
        for (const [m, r] of layers) { o.scale.set(r * thick, len * 1.04, r * thick); o.updateMatrix(); m.setMatrixAt(n, o.matrix); }
        n++;
        from.copy(to);
      }
    },
    show() { for (const [m] of layers) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; } },
  };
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

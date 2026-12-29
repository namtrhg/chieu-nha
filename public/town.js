// Nhà cửa, quán xá quanh bàn cờ tỉ phú, ghép từ khối hộp, trụ, cầu. Mỗi công trình dựng trong khung riêng:
// chân ở y = 0, mặt tiền quay về +z, ngang chừng 0,4. Đồ không bao giờ đổi thì gộp hết vào một lưới cho nhẹ máy.
// Ô mua được thì đứng riêng từng công trình, để tô xám khi chưa có chủ.
import * as THREE from 'three';

const box = new THREE.BoxGeometry(1, 1, 1);
const ball = new THREE.SphereGeometry(1, 10, 8);
const dome = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
const tube = new THREE.CylinderGeometry(1, 1, 1, 10);
const spike = new THREE.ConeGeometry(1, 1, 10);
const hip = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4); // mái bốn phía, đáy vuông cạnh 1
const gable = new THREE.CylinderGeometry(1, 1, 1, 3, 1, false, Math.PI / 2).rotateZ(Math.PI / 2); // mái hai phía
const ring = new THREE.TorusGeometry(1, .22, 6, 16);
const arch = new THREE.TorusGeometry(1, .12, 6, 16, Math.PI);
const HALF = Math.PI / 2;

/** Một rổ khối đã sơn màu; merge() gộp lại thành một hình. */
function kit() {
  const list = [], color = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (geo, hex, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    color.set(hex);
    const paint = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < paint.length; i += 3) color.toArray(paint, i);
    g.setAttribute('color', new THREE.BufferAttribute(paint, 3));
    list.push(g);
    return g;
  };
  return {
    list, add,
    /** Hộp ngang w, cao h, sâu d, tâm ở (x, y, z). */
    box: (hex, x, y, z, w, h, d, rx, ry, rz) => add(box, hex, x, y, z, w, h, d, rx, ry, rz),
    tube: (hex, x, y, z, r, h, rx, ry, rz) => add(tube, hex, x, y, z, r, h, r, rx, ry, rz),
    ball: (hex, x, y, z, r, ry = r, rz = r) => add(ball, hex, x, y, z, r, ry, rz),
    dome: (hex, x, y, z, r, h = r) => add(dome, hex, x, y, z, r, h, r),
    spike: (hex, x, y, z, r, h, rx, ry, rz) => add(spike, hex, x, y, z, r, h, r, rx, ry, rz),
    ring: (hex, x, y, z, r, rx, ry, rz) => add(ring, hex, x, y, z, r, r, r, rx, ry, rz),
    merge() {
      const out = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color']) {
        const data = new Float32Array(list.reduce((n, g) => n + g.attributes[name].array.length, 0));
        let at = 0;
        for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
        out.setAttribute(name, new THREE.BufferAttribute(data, 3));
      }
      for (const g of list) g.dispose();
      list.length = 0;
      return out;
    },
  };
}

// ---------- đồ bày trước quán ----------
const wheel = (k, x, y, z, r = .022) => { k.tube('#1d1a18', x, y, z, r, .016, HALF); k.tube('#c9c9c9', x, y, z, r * .4, .02, HALF); };
/** Mái hiên sọc hai màu. */
const awning = (k, a, b) => { for (let i = 0; i < 6; i++) k.box(i % 2 ? b : a, -.15 + i * .06, .108, .045, .06, .012, .075, .35); };
const stool = (k, x, z, color = '#d8362a') => k.tube(color, x, .018, z, .02, .036);
const table = (k, x, z, color = '#b8733c', r = .048) => { k.tube('#6b4423', x, .025, z, .012, .05); k.tube(color, x, .054, z, r, .01); };
const tree = (k, x, z, s = 1) => {
  k.tube('#6b4423', x, .05 * s, z, .016 * s, .1 * s);
  for (const [dx, dy, dz, r] of [[0, .14, 0, .06], [-.045, .11, .01, .042], [.045, .115, -.01, .045]]) k.ball('#3f8f3a', x + dx * s, dy * s, z + dz * s, r * s);
};

const SHOPS = {
  'Trà đá': (k) => {
    awning(k, '#2f8f5b', '#f4efe2'); table(k, 0, .1);
    k.ball('#cfd8dc', -.012, .078, .1, .02, .017, .02); k.spike('#cfd8dc', .016, .08, .1, .006, .03, 0, 0, -HALF);
    k.tube('#d9b45a', .025, .072, .12, .009, .024);
    stool(k, -.09, .11); stool(k, .09, .11, '#2a78c2');
  },
  'Nước mía': (k) => {
    awning(k, '#5aa93a', '#f6e27a');
    k.box('#3f9b46', -.02, .06, .1, .17, .065, .07); k.box('#d7dde0', -.02, .096, .1, .18, .008, .08);
    k.ring('#c23b2a', -.065, .13, .1, .03); k.box('#aeb6ba', .01, .12, .1, .05, .04, .045);
    for (let i = 0; i < 5; i++) k.tube(i % 2 ? '#8fbf3f' : '#a9c94a', .12 + i * .011, .08, .08 + (i % 3) * .015, .007, .17, .1, 0, -.18 + i * .03);
    wheel(k, -.08, .028, .14); wheel(k, .04, .028, .14);
  },
  'Xôi': (k) => {
    awning(k, '#e0902f', '#fff2cf');
    k.box('#8a5a32', 0, .03, .1, .2, .055, .075);
    k.tube('#c6ced2', -.045, .09, .1, .045, .065); k.dome('#e4eaec', -.045, .122, .1, .047, .024); k.ball('#8a5a32', -.045, .148, .1, .009);
    k.tube('#b98a4a', .055, .072, .1, .038, .026); k.dome('#ffdf55', .055, .082, .1, .032, .02);
    for (const [x, y, r] of [[-.02, .17, .013], [-.055, .195, .016]]) k.ball('#f4f4f4', x, y, .1, r);
  },
  'Bánh mì': (k) => {
    awning(k, '#c8302a', '#ffe08a');
    k.box('#d8a628', 0, .055, .1, .24, .055, .075); k.box('#c8302a', 0, .055, .139, .2, .022, .004);
    for (const x of [-.115, .115]) for (const z of [.066, .134]) k.box('#8c9498', x, .118, z, .008, .072, .008);
    k.box('#8c9498', 0, .156, .1, .24, .008, .078);
    for (const [x, y] of [[-.07, .095], [-.005, .095], [.06, .095], [-.037, .12], [.028, .12]]) k.ball('#d9953f', x, y, .1, .032, .014, .018);
    wheel(k, -.08, .024, .14); wheel(k, .08, .024, .14);
  },
  'Quán ốc': (k) => {
    awning(k, '#2f7f8f', '#e6f4f4'); table(k, -.05, .1, '#d7dde0', .056);
    k.tube('#f4efe2', -.05, .066, .1, .03, .012);
    for (const [x, z] of [[-.064, .094], [-.042, .092], [-.05, .112], [-.034, .108]]) k.ball('#5a4a2a', x, .08, z, .012);
    stool(k, -.13, .11, '#2a78c2'); stool(k, .025, .12);
    // con ốc to dựng làm biển
    k.tube('#6b4423', .12, .06, .09, .009, .12);
    k.ball('#d99a6c', .12, .15, .09, .045, .045, .035); k.ball('#f0c9a0', .135, .175, .095, .028); k.spike('#b9704a', .148, .205, .095, .017, .045, 0, 0, -.5);
    k.ring('#8a4a2c', .115, .148, .12, .022);
  },
  'Bia hơi': (k) => {
    for (const [x, z, y] of [[-.11, .09, 0], [-.035, .11, 0]]) {
      k.tube('#a9692f', x, y + .045, z, .033, .09);
      for (const h of [.02, .07]) k.tube('#e0b64c', x, y + h, z, .0345, .008);
    }
    k.tube('#f2a91f', .09, .06, .1, .038, .1); k.dome('#fffaf0', .09, .11, .1, .042, .03); k.ball('#fffaf0', .12, .105, .11, .016);
    k.ring('#e9f0f2', .132, .062, .1, .025);
    tree(k, .165, -.02, .9);
  },
  'Hớt tóc': (k) => {
    awning(k, '#2a5fc2', '#f4efe2');
    for (let i = 0; i < 7; i++) k.tube(['#d8362a', '#f8f8f8', '#2a5fc2'][i % 3], -.14, .03 + i * .024, .11, .018, .024);
    k.ball('#e0b64c', -.14, .208, .11, .022);
    k.box('#7a2a22', .04, .05, .1, .065, .02, .06); k.box('#7a2a22', .04, .1, .072, .065, .085, .016); k.tube('#c9c9c9', .04, .022, .1, .012, .045);
    k.box('#bfe3f0', .125, .08, .075, .055, .11, .008);
  },
  'Uốn tóc': (k) => {
    awning(k, '#d9559b', '#ffe3f0');
    k.box('#e88ac0', -.05, .05, .1, .07, .02, .06); k.box('#e88ac0', -.05, .1, .072, .07, .085, .016); k.tube('#c9c9c9', -.05, .022, .1, .012, .045);
    k.dome('#c84b8d', -.05, .145, .1, .048, .048); k.tube('#c9c9c9', -.05, .12, .056, .006, .11);
    k.ring('#e0b64c', .085, .095, .085, .05); k.tube('#bfe3f0', .085, .095, .082, .045, .006, HALF); k.box('#8a5a32', .085, .028, .085, .08, .056, .03);
  },
  'Karaoke': (k) => {
    for (const x of [-.13, .13]) { k.box('#1c1a22', x, .065, .09, .07, .13, .05); for (const y of [.04, .095]) k.tube('#8a86a0', x, y, .116, .02, .006, HALF); }
    k.tube('#2b2833', 0, .065, .1, .016, .11); k.ball('#d9dde6', 0, .145, .1, .036); k.ring('#e0b64c', 0, .122, .1, .023, HALF);
    for (const [x, y, c] of [[-.07, .15, '#ff4fa3'], [.07, .17, '#35d6ff'], [-.05, .21, '#ffd23f'], [.055, .115, '#7dff6a']]) k.ball(c, x, y, .1, .012);
  },
  'Bida': (k) => {
    k.box('#7a4a24', 0, .05, .1, .26, .024, .11); k.box('#1f8a52', 0, .064, .1, .23, .006, .082);
    for (const x of [-.11, .11]) for (const z of [.062, .138]) k.box('#5a3418', x, .02, z, .018, .04, .018);
    for (const [x, z, c] of [[-.06, .09, '#f8f8f8'], [.03, .11, '#d8362a'], [.052, .09, '#ffc933'], [.07, .11, '#2a5fc2']]) k.ball(c, x, .08, z, .013);
    k.tube('#d9b07a', -.02, .086, .12, .005, .2, 0, .3, HALF);
  },
  'Sạp cá': (k) => {
    awning(k, '#2a78c2', '#eaf5ff');
    k.box('#8a5a32', 0, .028, .1, .25, .05, .08); k.box('#4aa3d8', 0, .06, .105, .26, .012, .095, .2);
    for (const [x, c] of [[-.08, '#dfe6ea'], [0, '#ff8a4a'], [.08, '#b9c6cf']]) {
      k.ball(c, x, .076, .1, .017, .014, .035); k.spike(c, x, .078, .143, .016, .028, -HALF); k.ball('#111111', x + .012, .085, .076, .005);
    }
  },
  'Tạp hoá': (k) => {
    awning(k, '#d8362a', '#fff2cf');
    for (const y of [.012, .062]) {
      k.box('#8a5a32', 0, y, .09, .3, .008, .055);
      ['#d8362a', '#ffc933', '#2a9d6a', '#2a78c2', '#ff8a4a', '#b57bff', '#f4efe2'].forEach((c, i) => k.box(c, -.12 + i * .04, y + .022, .09, .028, y > .03 ? .032 : .038, .035));
    }
    k.tube('#d8362a', .14, .03, .13, .022, .055); k.tube('#e9f0f2', -.14, .03, .13, .02, .055);
  },
  'Cầm đồ': (k) => {
    k.tube('#6b4423', -.1, .05, .085, .01, .1); k.tube('#ffc933', -.1, .14, .085, .058, .016, HALF); k.tube('#e09a1c', -.1, .14, .094, .038, .006, HALF);
    k.box('#7a4a00', -.1, .14, .099, .012, .048, .003);
    // chiếc xe máy người ta cầm chưa chuộc
    wheel(k, .02, .032, .12, .03); wheel(k, .13, .032, .12, .03);
    k.box('#c8302a', .075, .058, .12, .1, .026, .028); k.box('#26221f', .062, .078, .12, .055, .012, .026); k.tube('#c9c9c9', .122, .09, .12, .005, .06, 0, 0, -.35); k.tube('#26221f', .135, .12, .12, .005, .05, HALF);
  },
  'Tiệm vàng': (k) => {
    for (const x of [-.165, .165]) { k.tube('#f2c23a', x, .08, .055, .016, .16); k.ball('#ffe27a', x, .175, .055, .022); }
    k.box('#a51f1a', 0, .03, .1, .2, .055, .07);
    for (const [x, y] of [[-.052, .07], [0, .07], [.052, .07], [-.026, .092], [.026, .092], [0, .114]]) k.box('#ffd23f', x, y, .105, .045, .018, .032);
    k.ring('#ffd23f', 0, .2, .06, .035); k.ball('#bff3ff', 0, .24, .06, .014);
  },
  'Nhà lầu': (k) => {
    for (let i = 0; i < 10; i++) if (i !== 4 && i !== 5) k.box('#f4efe2', -.18 + i * .04, .03, .14, .012, .06, .012);
    k.box('#f4efe2', -.115, .048, .14, .14, .008, .008); k.box('#f4efe2', .115, .048, .14, .14, .008, .008);
    for (const x of [-.025, .025]) { k.box('#e0b64c', x, .045, .14, .016, .09, .016); k.ball('#ffd23f', x, .098, .14, .011); }
    tree(k, -.12, .095, .75); tree(k, .12, .095, .75);
  },
  'Ao Sen': (k) => {
    k.tube('#d9c49a', 0, .006, .095, .085, .012); k.tube('#3aa0c9', 0, .009, .095, .074, .012);
    for (const [x, z] of [[-.04, .08], [.035, .12], [.02, .065], [-.025, .125]]) k.tube('#3f9b46', x, .017, z, .018, .004);
    for (const [x, z] of [[-.012, .1], [.042, .082]]) { k.spike('#ff85bd', x, .034, z, .016, .036, Math.PI); k.ball('#ffe27a', x, .05, z, .006); }
    tree(k, -.15, .07); tree(k, .15, .07, .9);
  },
};

// ---------- ô không phải quán ----------
const PLACES = {
  'Tin ngõ': (k) => { // cái loa đầu ngõ
    k.tube('#7a6a58', -.04, .13, 0, .012, .26);
    for (const [s, y] of [[-1, .235], [1, .2]]) { k.spike('#e9eef0', -.04 + s * .055, y, 0, .036, .075, 0, 0, s * HALF); k.tube('#8c9498', -.04 + s * .017, y, 0, .012, .02, 0, 0, HALF); }
    k.box('#8a5a32', .1, .09, .02, .11, .09, .012); k.box('#f4efe2', .1, .09, .028, .09, .07, .004); for (const x of [.055, .145]) k.box('#6b4423', x, .025, .02, .012, .05, .012);
    k.box('#b8733c', .06, .032, .1, .14, .01, .035); for (const x of [.005, .115]) k.box('#6b4423', x, .015, .1, .012, .03, .03);
  },
  'Hốt hụi': (k) => { // con heo đất
    k.ball('#ff8fa3', 0, .085, .02, .085, .07, .065);
    k.tube('#ff6f8b', .09, .09, .02, .026, .022, 0, 0, HALF);
    for (const z of [-.015, .055]) { k.spike('#ff6f8b', .045, .158, z, .017, .034); k.ball('#20100c', .075, .11, z === -.015 ? .002 : .042, .007); }
    for (const x of [-.045, .045]) for (const z of [-.012, .052]) k.tube('#ff6f8b', x, .016, z, .016, .032);
    k.box('#5a1a20', -.01, .157, .02, .05, .006, .012); k.tube('#ffd23f', -.01, .185, .02, .026, .008, HALF);
    for (let i = 0; i < 4; i++) k.tube('#ffd23f', -.14, .006 + i * .011, .08, .026, .009);
  },
  'Tiền điện': (k) => {
    k.tube('#8b8278', 0, .16, 0, .016, .32);
    for (const y of [.3, .25]) { k.box('#6b625a', 0, y, 0, .2, .012, .012); for (const x of [-.085, -.04, .04, .085]) k.tube('#d7eef2', x, y + .018, 0, .008, .022); }
    k.box('#5c6a72', .05, .16, .02, .06, .07, .05); k.box('#e9eef0', -.03, .1, .03, .04, .055, .02); k.box('#ffd23f', .05, .17, .048, .018, .028, .004, 0, 0, .5);
    for (const x of [-.085, .085]) k.tube('#26221f', x, .285, .05, .0025, .11, HALF);
  },
  'Đám cưới': (k) => {
    k.add(arch, '#d8362a', 0, .085, .02, .13, .13, .13);
    for (const x of [-.13, .13]) k.tube('#d8362a', x, .043, .02, .016, .086);
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; k.ball(i % 2 ? '#fff2f6' : '#ff85bd', Math.cos(a) * .13, .085 + Math.sin(a) * .13, .04, .022); }
    table(k, 0, .07, '#f4efe2', .055);
    k.tube('#fff7ea', 0, .074, .07, .032, .03); k.tube('#ffb3cf', 0, .102, .07, .021, .026); k.ball('#d8362a', 0, .124, .07, .009);
    stool(k, -.085, .09); stool(k, .085, .09);
  },
  'Bến đò': (k) => {
    k.box('#2f8fc4', 0, .006, .03, .4, .012, .24);
    for (let i = 0; i < 4; i++) k.box(i % 2 ? '#a9692f' : '#8a5a32', -.17 + i * .032, .026, -.02, .028, .014, .13);
    k.box('#7a3f1c', .055, .04, .07, .16, .045, .08);
    for (const s of [-1, 1]) k.spike('#7a3f1c', .055 + s * .11, .046, .07, .04, .07, 0, 0, -s * (HALF - .25));
    k.dome('#c9a15a', .065, .058, .07, .042, .048);
    k.tube('#d9b07a', -.01, .09, .11, .005, .17, .5, 0, .7);
    k.tube('#6b4423', -.17, .09, -.07, .008, .18); k.ball('#ff5a36', -.17, .19, -.07, .022);
  },
  'Bến xe': (k) => {
    k.box('#6e6a66', 0, .006, .03, .4, .012, .22);
    k.box('#f2b632', -.02, .085, .02, .27, .11, .11); k.box('#d8362a', -.02, .048, .02, .274, .026, .114); k.box('#f4efe2', -.02, .148, .02, .24, .016, .1);
    for (let i = 0; i < 4; i++) k.box('#9fd8ef', -.11 + i * .058, .11, .077, .044, .042, .004);
    k.box('#9fd8ef', .117, .11, .02, .004, .045, .08);
    for (const x of [-.11, .07]) for (const z of [-.035, .08]) wheel(k, x, .03, z, .028);
    k.tube('#c9c9c9', .165, .1, .08, .006, .2); k.tube('#2a5fc2', .165, .2, .08, .032, .01, HALF);
  },
};

// ---------- bốn góc ----------
const LANDMARKS = {
  start: (k) => { // cổng làng
    for (const x of [-.13, .13]) { k.box('#b03a2a', x, .115, 0, .065, .23, .075); k.box('#e0b64c', x, .238, 0, .08, .018, .09); k.add(hip, '#7a3320', x, .272, 0, .11, .05, .12); }
    k.box('#b03a2a', 0, .215, 0, .2, .055, .055); k.box('#ffe29a', 0, .215, .03, .13, .034, .004);
    k.add(gable, '#8a3b22', 0, .288, 0, .24, .055, .082); k.ball('#ffd23f', 0, .325, 0, .018);
    for (const x of [-.075, .075]) k.ball('#ff4a32', x, .165, .02, .022, .027, .022);
  },
  ward: (k) => { // ổ du côn: chòi tôn, thùng phuy, chiếc xe độ
    k.box('#6b6f75', -.04, .075, -.035, .24, .15, .1);
    k.box('#8a4a2a', -.04, .165, -.03, .29, .016, .15, .14); k.box('#a45a32', -.04, .178, -.04, .1, .006, .15, .14);
    k.box('#2b1a12', -.09, .05, .017, .06, .1, .006);
    k.box('#15171a', .025, .09, .017, .07, .055, .004); for (const x of [.003, .025, .047]) k.tube('#8c9498', x, .09, .021, .003, .055);
    k.tube('#2f5d57', .15, .045, -.02, .035, .09); for (const y of [.025, .065]) k.tube('#1f3f3a', .15, y, -.02, .037, .006);
    wheel(k, .03, .028, .09, .028); wheel(k, .14, .028, .09, .028);
    k.box('#d8261c', .085, .055, .09, .1, .03, .028); k.box('#1d1a18', .065, .078, .09, .05, .014, .024);
    k.tube('#c9c9c9', .14, .065, .09, .005, .07, 0, 0, .35); k.tube('#c9c9c9', .035, .045, .105, .008, .07, 0, 0, HALF);
  },
  yard: (k) => { // đình làng với cây đa
    k.box('#b9a58a', -.02, .012, 0, .3, .024, .18);
    for (const x of [-.14, -.05, .04, .1]) for (const z of [-.06, .06]) k.tube('#8a2a1c', x, .085, z, .012, .125);
    k.add(hip, '#7a3320', -.02, .188, 0, .38, .085, .25); k.add(gable, '#8a3b22', -.02, .24, 0, .17, .034, .05);
    for (const x of [-.2, .16]) for (const z of [-.11, .11]) k.spike('#e0b64c', x, .17, z, .013, .055, z > 0 ? .7 : -.7, 0, x < 0 ? .7 : -.7);
    tree(k, .175, -.04, 1.55);
  },
  gotoward: (k) => { // anh du côn đứng chặn đường, vác gậy
    for (const x of [-.03, .03]) { k.box('#2a3550', x, .035, 0, .038, .07, .045); k.box('#e9eef0', x, .006, .008, .042, .014, .06); }
    k.box('#26232b', 0, .11, 0, .12, .09, .07); k.box('#f0b83c', 0, .128, .037, .05, .008, .004);
    for (const s of [-1, 1]) k.box('#d9a06a', s * .075, .11, 0, .028, .08, .03, 0, 0, s * .25);
    k.ball('#d9a06a', 0, .2, 0, .048);
    for (const x of [-.02, .02]) k.box('#0b0b0d', x, .205, .046, .032, .016, .006);
    for (let i = 0; i < 4; i++) k.spike('#f2c230', 0, .25 - Math.abs(i - 1) * .005, .03 - i * .02, .013, .04, .35 - i * .27);
    k.tube('#c08a4e', .125, .17, 0, .014, .17, 0, 0, -.6); k.ball('#c08a4e', .173, .24, 0, .018);
  },
};

// ---------- công trình mua được: đồ bày trước, quán thì thêm thân nhà phía sau, cơi được ----------
export const FLOOR = .085;
export const forSale = (cell) => cell.type === 'street' || cell.type === 'ferry';
const built = new Map();
/** Cả công trình của một ô, trừ mái, cao thêm `level` tầng; dựng một lần rồi dùng lại. */
export function building(cell, tint, level) {
  const key = `${cell.short}|${tint}|${level}`;
  if (!built.has(key)) {
    const k = kit(), h = .12 + level * FLOOR;
    (SHOPS[cell.short] || PLACES[cell.short])(k);
    if (hasShop(cell)) {
      k.box(tint, 0, h / 2, -.06, .34, h, .13);
      k.box('#6b3a1c', 0, .042, .007, .065, .084, .004);
      for (const x of [-.11, .11]) k.box('#3f6f7f', x, .065, .007, .055, .045, .004);
    }
    for (let i = 0; i < level; i++) {
      const y = .12 + i * FLOOR;
      k.box('#8a5a32', 0, y, -.052, .365, .012, .16);
      for (const x of [-.11, 0, .11]) k.box('#ffd36a', x, y + .047, .007, .058, .044, .004);
    }
    built.set(key, k.merge());
  }
  return built.get(key);
}
/** Hai kiểu mái: chẵn thì mái hai phía, lẻ thì mái bốn phía. Đáy mái ở y = 0. */
export const roofs = [
  gable.clone().scale(.39, .07, .1).translate(0, .035, -.06),
  hip.clone().scale(.4, .11, .19).translate(0, .055, -.06),
];
export const TINTS = ['#f3e2bd', '#f6d3c0', '#d5e6d0', '#d3e2f0', '#f4ecd8'];

export const hasShop = (cell) => !!SHOPS[cell.short];

/**
 * Gộp mọi thứ đứng yên: vỉa hè, đồ bày, công trình ở những ô không mua được. `spots[i]` là { x, z, turn, scale } của ô i.
 * Trả một hình duy nhất, tô bằng màu đỉnh.
 */
export function scenery(cells, spots, pads) {
  const all = kit(), matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [x, z, w, d] of pads) { all.box('#7a5a3a', x, .007, z, w, .014, d); all.box('#cdb489', x, .016, z, w - .05, .006, d - .05); }
  cells.forEach((cell, i) => {
    const draw = PLACES[cell.short] || LANDMARKS[cell.type];
    if (!draw || forSale(cell)) return;
    const k = kit(), { x, z, turn, scale } = spots[i];
    draw(k);
    matrix.compose(new THREE.Vector3(x, .019, z), q.setFromAxisAngle(up, turn), new THREE.Vector3(scale, scale, scale));
    for (const g of k.list) { g.applyMatrix4(matrix); all.list.push(g); }
  });
  return all.merge();
}

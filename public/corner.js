// Hai góc phòng: chuồng có du côn canh, và góc hút thuốc. Chỗ đặt nằm trong shared/fun.js, máy nào cũng như nhau.
import * as THREE from 'three';
import { CELL, SMOKE, WALK_NEAR, toPen } from '/shared/fun.js';
import { makeAvatar } from './avatars.js';
import { blobTexture } from './textures.js';

const FLOOR = -1.6, STAND = -.75; // sàn, và độ cao của nhân vật khi đứng
const COME = .95, ZAP = 1.6, HOME = .9; // giây: chạy tới, chích, về chỗ canh
const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const ease = (q) => q * q * (3 - 2 * q);
const at = ([x, z]) => ({ a: Math.atan2(x, z), r: Math.hypot(x, z) });
const cell = at(CELL), smoke = at(SMOKE);
/** Cỡ chuồng: nửa bề ngang, nửa bề sâu, chiều cao song, nửa bề rộng cửa. */
const PEN = { W: 2.2, D: 1.75, H: 3.2, DOOR: .82 };
/** Đổi toạ độ trong góc (x ngang, z ra xa bàn) sang [góc, khoảng cách] tính từ tâm bàn. */
const local = (c, x, z) => at([Math.sin(c.a) * (c.r + z) + Math.cos(c.a) * x, Math.cos(c.a) * (c.r + z) - Math.sin(c.a) * x]);
const spots = (c, list) => list.map(([x, z]) => local(c, x, z));
const IN_CELL = spots(cell, [[0, 0], [-1.25, .1], [1.25, .1], [-.65, .85], [.65, .85], [0, -.9], [-1.4, -.85], [1.4, -.85]]);
const AT_SMOKE = spots(smoke, [[-1, -.1], [1, -.1], [0, .95], [-1.15, .85], [1.15, .85], [0, -1]]);
export const cellSpot = (i) => IN_CELL[i % IN_CELL.length], smokeSpot = (i) => AT_SMOKE[i % AT_SMOKE.length];
const POST = local(cell, -PEN.W - .85, -PEN.D + .1); // đứng phía gần giữa khung hình
/** Vật cứng, đi dạo thì phải vòng qua: [x, z, bán kính]. */
const MUG = local(cell, -PEN.W - 2.05, -.3); // bảng sổ đen: cạnh chuồng, phía giữa sân, chuồng không che
const MUG_AT = [Math.sin(MUG.a) * MUG.r, Math.cos(MUG.a) * MUG.r];
export const SOLID = [[...CELL, 2.75], [...SMOKE, .55], [...MUG_AT, .6]];
/** Người này đã ở trong song chưa. */
const inside = (s) => { const [x, z] = toPen(Math.sin(s.a) * s.r, Math.cos(s.a) * s.r); return Math.abs(x) < PEN.W - .2 && Math.abs(z) < PEN.D - .2; };

function sign(text, back, ink, w, h) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d'), t = new THREE.CanvasTexture(c);
  const draw = () => {
    g.fillStyle = back; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(10, 10, 492, 108);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 72px Phudu, "Be Vietnam Pro", sans-serif';
    g.fillText(text, 256, 70, 460);
    t.needsUpdate = true;
  };
  draw();
  document.fonts?.ready.then(draw);
  t.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshStandardMaterial({ map: t, roughness: .7, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .28 });
  const side = new THREE.MeshStandardMaterial({ color: 0x4a2a17, roughness: .8 });
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, .07), [side, side, side, side, face, face]);
}

export function makeCorners({ scene, calm, sound, burst }) {
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9ced2, metalness: .65, roughness: .35 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a3a1e, roughness: .8 });
  const straw = new THREE.MeshStandardMaterial({ color: 0xc9a24e, roughness: 1 });
  const put = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  /** Nhóm đặt ở góc phòng, z âm hướng về bàn. */
  const place = (c) => {
    const g = new THREE.Group();
    g.position.set(Math.sin(c.a) * c.r, FLOOR, Math.cos(c.a) * c.r);
    g.rotation.y = c.a;
    scene.add(g);
    return g;
  };

  // tấm tròn mờ: dùng cho khói và quầng đèn nháy
  const dab = document.createElement('canvas');
  dab.width = dab.height = 64;
  {
    const g = dab.getContext('2d'), grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,.85)'); grad.addColorStop(.55, 'rgba(255,255,255,.3)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  }
  const fog = new THREE.CanvasTexture(dab);

  // ---------- chuồng ----------
  const pen = place(cell), { W, D, H, DOOR } = PEN;
  const stone = new THREE.MeshStandardMaterial({ color: 0x5f6a70, roughness: .95 });
  const rock = new THREE.MeshStandardMaterial({ color: 0x3b454b, roughness: .9 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0a640, metalness: .75, roughness: .3 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2f33, metalness: .6, roughness: .45 });
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  put(pen, box(W * 2 + .7, .12, D * 2 + .7), rock, 0, .06, 0);
  put(pen, box(W * 2 + .34, .1, D * 2 + .34), stone, 0, .15, 0);
  put(pen, box(W * 2 - .2, .04, D * 2 - .2), straw, 0, .21, 0);
  put(pen, box(DOOR * 2 + .5, .09, .5), stone, 0, .05, -D - .5); // bậc thềm trước cửa
  for (let i = 0; i < 70; i++) { // rơm vương vãi
    const b = put(pen, box(.26, .012, .02), straw, (Math.random() - .5) * (W * 2 - .5), .24, (Math.random() - .5) * (D * 2 - .5));
    b.rotation.y = Math.random() * 3; b.castShadow = false;
  }
  const ground = pen.children.length; // từ đây trở đi là phần dựng đứng, có thể chắn ống kính

  // song sắt và chông
  const wall = [];
  const row = (n, fn) => { for (let i = 0; i <= n; i++) wall.push(fn(i / n)); };
  row(10, (k) => [-W + k * W * 2, D]);
  for (const s of [-1, 1]) {
    for (let i = 1; i < 8; i++) wall.push([s * W, -D + (i * D * 2) / 8]);
    row(3, (k) => [s * (DOOR + k * (W - DOOR)), -D]);
  }
  const o = new THREE.Object3D();
  const many = (geo, mat, y) => {
    const m = new THREE.InstancedMesh(geo, mat, wall.length);
    wall.forEach(([x, z], i) => { o.position.set(x, y, z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = true;
    pen.add(m);
  };
  const bar = new THREE.CylinderGeometry(.04, .04, H, 8), beam = (len, t = .11) => box(len, t, t);
  many(bar, steel, H / 2 + .2);
  many(new THREE.ConeGeometry(.075, .24, 8), gold, H + .36);
  for (const [y, mat, t] of [[.3, iron, .11], [H * .66, gold, .06], [H + .2, iron, .14]]) {
    for (const z of [-D, D]) if (z > 0 || y > H) put(pen, beam(W * 2, t), mat, 0, y, z);
      else for (const s of [-1, 1]) put(pen, beam(W - DOOR, t), mat, (s * (W + DOOR)) / 2, y, z);
    for (const x of [-W, W]) put(pen, beam(D * 2, t), mat, x, y, 0).rotation.y = Math.PI / 2;
  }

  // bốn trụ góc
  for (const x of [-W, W]) for (const z of [-D, D]) {
    put(pen, box(.34, H + .3, .34), rock, x, (H + .3) / 2 + .1, z);
    for (const y of [.36, H + .46]) put(pen, box(.46, .14, .46), stone, x, y, z);
    put(pen, box(.38, .05, .38), gold, x, H + .56, z);
    if (z > 0) put(pen, new THREE.SphereGeometry(.14, 16, 12), gold, x, H + .7, z);
  }

  // đèn nháy trên hai trụ trước: có người trong chuồng thì chớp đỏ vàng
  const lamps = [[-1, 0xff3525], [1, 0xffb02f]].map(([s, color]) => {
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .25, roughness: .3 });
    put(pen, new THREE.CylinderGeometry(.17, .19, .09, 16), iron, s * W, H + .63, -D);
    put(pen, new THREE.SphereGeometry(.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat, s * W, H + .67, -D).scale.y = 1.35;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: fog, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    halo.position.set(s * W, H + .78, -D);
    halo.scale.setScalar(1.5);
    pen.add(halo);
    return { mat, halo };
  });

  // cửa
  const door = new THREE.Group(); // bản lề ở mép trái
  door.position.set(-DOOR, .2, -D);
  for (let i = 0; i <= 4; i++) put(door, bar, steel, .05 + (i * (DOOR * 2 - .1)) / 4, H / 2 - .03, 0).scale.y = .97;
  for (const y of [.14, H * .46, H - .12]) put(door, beam(DOOR * 2), iron, DOOR, y, 0);
  put(door, box(.26, .3, .14), gold, DOOR * 2 - .18, H * .46, -.09);
  put(door, new THREE.TorusGeometry(.09, .025, 8, 16, Math.PI), steel, DOOR * 2 - .18, H * .46 + .15, -.09);
  put(door, box(.05, .1, .02), iron, DOOR * 2 - .18, H * .46, -.17); // lỗ khoá
  pen.add(door);

  const plate = sign('CHUỒNG', '#7d1f16', '#ffe2a3', 2.5, .62);
  plate.position.set(0, H + .62, -D - .06); plate.rotation.y = Math.PI;
  pen.add(plate);
  put(pen, new THREE.SphereGeometry(.11, 16, 12), gold, 0, H + 1.02, -D - .06);

  // đồ trong chuồng: ghế, bát cơm, cục tạ xích chân
  put(pen, box(2.4, .1, .5), wood, 0, .62, D - .36);
  for (const s of [-1, 1]) put(pen, box(.12, .4, .42), wood, s * 1.05, .42, D - .36);
  put(pen, new THREE.CylinderGeometry(.2, .14, .14, 18), steel, -W + .5, .3, -D + .55);
  put(pen, new THREE.SphereGeometry(.14, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 1 }), -W + .5, .34, -D + .55);
  put(pen, new THREE.SphereGeometry(.24, 18, 12), iron, W - .5, .46, -D + .6);
  const link = new THREE.TorusGeometry(.07, .022, 6, 12);
  for (let i = 0; i < 5; i++) put(pen, link, iron, W - .8 - i * .11, .27, -D + .62 + i * .04).rotation.set(i % 2 ? 0 : Math.PI / 2, 0, 0);

  // phần dựng đứng có chất liệu riêng, để làm mờ mà không đụng tới đồ khác
  const shell = new Map();
  // để sẵn chế độ trong suốt: bật tắt giữa chừng là máy phải dựng lại shader, khựng một nhịp
  const own = (m) => {
    let c = shell.get(m);
    if (!c) { shell.set(m, (c = lamps.some((l) => l.mat === m) ? m : m.clone())); c.transparent = true; }
    return c;
  };
  for (const part of pen.children.slice(ground)) part.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material); });
  let solid = 1;
  /** Chuồng có nằm giữa ống kính và chỗ cần thấy không. */
  const hides = (from, eye) => {
    const dx = from.x - eye.x, dz = from.z - eye.z, t = Math.min(1, ((CELL[0] - eye.x) * dx + (CELL[1] - eye.z) * dz) / (dx * dx + dz * dz || 1));
    return t > .02 && Math.hypot(eye.x + dx * t - CELL[0], eye.z + dz * t - CELL[1]) < 3 && eye.y + (from.y - eye.y) * t < 4.5;
  };
  const clear = (dt, camera, eye) => {
    const want = eye && hides(camera.position, eye) ? .14 : 1;
    if (solid === want) return;
    solid += (want - solid) * Math.min(1, dt * 10);
    if (Math.abs(want - solid) < .02) solid = want;
    for (const m of shell.values()) Object.assign(m, { opacity: solid, depthWrite: solid === 1 });
  };

  // ---------- sổ đen ----------
  const stand = place(MUG);
  const poster = document.createElement('canvas');
  poster.width = 512; poster.height = 640;
  const ink = poster.getContext('2d'), paper = new THREE.CanvasTexture(poster);
  paper.colorSpace = THREE.SRGBColorSpace;
  paper.anisotropy = 8;
  const photos = new Map(); // ảnh gấu trúc đã tải
  let wanted = [], drawn = '';
  function photo(name) {
    let img = photos.get(name);
    if (!img) {
      photos.set(name, img = new Image());
      img.onload = paint;
      img.src = `/panda/${name}.jpg`;
    }
    return img.complete && img.naturalWidth ? img : null;
  }
  function paint() {
    const [top, ...rest] = wanted, g = ink;
    g.fillStyle = '#e9d9ae'; g.fillRect(0, 0, 512, 640);
    g.strokeStyle = '#5b3217'; g.lineWidth = 14; g.strokeRect(12, 12, 488, 616);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const write = (text, y, size, color = '#3a2210') => {
      g.fillStyle = color; g.font = `800 ${size}px Phudu, "Be Vietnam Pro", sans-serif`;
      g.fillText(text, 256, y, 450);
    };
    write('SỔ ĐEN', 74, 96, '#8e1b12');
    g.fillStyle = '#cdbb8c'; g.fillRect(96, 134, 320, 270);
    if (!top) {
      write('?', 274, 190, '#8a744a');
      write('Chưa ai hư', 474, 60);
      write('Ném, chích nhiều là vô sổ', 548, 34);
    } else {
      const img = photo(top.pic);
      if (img) { // giữ đúng tỉ lệ ảnh, nằm gọn trong khung
        const k = Math.min(320 / img.naturalWidth, 270 / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
        g.fillStyle = '#fff'; g.fillRect(96, 134, 320, 270);
        g.drawImage(img, 256 - w / 2, 269 - h / 2, w, h);
      }
      write(top.name, 452, 66);
      const deeds = [top.nem && `Ném ${top.nem}`, top.chich && `Chích ${top.chich}`].filter(Boolean).join(' · ');
      write(deeds || 'Quậy quá tay', 516, 46);
      write(top.lan > 1 ? `Tái phạm lần ${top.lan}` : 'Vào chuồng lần đầu', 566, 36, '#8e1b12');
      if (rest.length) write(`Trước đó: ${rest.map((m) => m.name).join(', ')}`, 608, 26);
      if (top.bribed) { // con dấu đỏ đóng chéo qua mặt
        g.save(); g.translate(256, 290); g.rotate(-.28);
        g.strokeStyle = '#b3160c'; g.lineWidth = 10; g.strokeRect(-216, -52, 432, 104);
        g.fillStyle = 'rgba(255,240,215,.82)'; g.fillRect(-211, -47, 422, 94);
        g.fillStyle = '#b3160c'; g.font = '800 62px Phudu, "Be Vietnam Pro", sans-serif';
        g.fillText('ĐÃ CHUỘC', 0, 6, 400);
        g.restore();
      }
    }
    paper.needsUpdate = true;
  }
  paint();
  document.fonts?.ready.then(paint);
  const sheet = new THREE.MeshBasicMaterial({ map: paper, color: 0xdcdcdc });
  const back = new THREE.MeshStandardMaterial({ color: 0x4a2a17, roughness: .8 });
  for (const x of [-.82, .82]) put(stand, new THREE.CylinderGeometry(.07, .08, 1.3, 10), wood, x, .65, .06);
  put(stand, new THREE.BoxGeometry(2.1, 2.55, .1), [back, back, back, back, back, sheet], 0, 2.3, 0); // mặt -z quay vào bàn
  put(stand, new THREE.BoxGeometry(2.35, .14, .3), wood, 0, 3.65, 0);

  // ---------- góc hút thuốc ----------
  const nook = place(smoke);
  put(nook, new THREE.CylinderGeometry(1.95, 1.95, .04, 48), new THREE.MeshStandardMaterial({ color: 0x2f5d57, roughness: 1 }), 0, .02, 0);
  put(nook, new THREE.TorusGeometry(1.9, .035, 8, 64), new THREE.MeshStandardMaterial({ color: 0xe6c26a, roughness: .8 }), 0, .045, 0).rotation.x = Math.PI / 2;
  put(nook, new THREE.CylinderGeometry(.2, .26, .85, 24), steel, 0, .45, 0);
  put(nook, new THREE.CylinderGeometry(.34, .24, .16, 28), steel, 0, .94, 0);
  put(nook, new THREE.CylinderGeometry(.29, .29, .02, 24), new THREE.MeshStandardMaterial({ color: 0x59544d, roughness: 1 }), 0, 1.025, 0);
  for (const [x, z, r] of [[.1, .08, .9], [-.12, .02, 2.4], [.02, -.13, 4]]) { // mẩu thuốc cắm trong gạt tàn
    const b = put(nook, new THREE.CylinderGeometry(.025, .025, .16, 8), new THREE.MeshStandardMaterial({ color: 0xf2ead8 }), x, 1.08, z);
    b.rotation.set(.5 * Math.cos(r), 0, .5 * Math.sin(r));
  }
  put(nook, new THREE.BoxGeometry(2.6, .1, .55), wood, 0, .62, 1.75); // ghế băng phía sau
  for (const s of [-1, 1]) put(nook, new THREE.BoxGeometry(.12, .6, .45), wood, s * 1.05, .3, 1.75);
  for (const s of [-1, 1]) put(nook, new THREE.CylinderGeometry(.05, .05, 3.2, 10), wood, s * 1.3, 1.6, 2.1);
  const board = sign('GÓC HÚT THUỐC', '#1f4a45', '#ffe2a3', 2.8, .62);
  board.position.set(0, 2.95, 2.02); board.rotation.y = Math.PI;
  nook.add(board);

  // ---------- khói ----------
  const puffs = Array.from({ length: 36 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fog, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false;
    scene.add(s);
    return { s, life: 0, max: 1, size: 1, dx: 0, dz: 0 };
  });
  let next = 0;
  function puff(p, color, size = .5, life = 2.6) {
    const f = puffs[next++ % puffs.length];
    f.s.position.copy(p); f.s.material.color.set(color); f.s.visible = true;
    Object.assign(f, { life, max: life, size, dx: (Math.random() - .5) * .35, dz: (Math.random() - .5) * .35 });
  }

  // ---------- tia điện ----------
  const spark = new THREE.MeshBasicMaterial({ color: 0x9ff0ff }), core = new THREE.MeshBasicMaterial({ color: 0xfff7a8 });
  const SEG = 7, bolts = [];
  for (let b = 0; b < 3; b++) for (let i = 0; i < SEG; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), b ? spark : core);
    m.visible = false;
    scene.add(m);
    bolts.push(m);
  }
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3();
  let boltAt = 0;
  function crackle(clock) {
    if (clock < boltAt) return;
    boltAt = clock + (calm ? .4 : .06);
    for (let b = 0; b < 3; b++) {
      p0.copy(from);
      for (let i = 0; i < SEG; i++) {
        p1.lerpVectors(from, to, (i + 1) / SEG);
        if (i < SEG - 1) p1.add(dir.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(.5));
        const m = bolts[b * SEG + i];
        dir.subVectors(p1, p0);
        m.scale.set(b ? .035 : .055, b ? .035 : .055, dir.length() + .02);
        m.position.lerpVectors(p0, p1, .5);
        m.quaternion.setFromUnitVectors(Z, dir.normalize());
        m.visible = true;
        p0.copy(p1);
      }
    }
  }
  const dark = () => { if (bolts[0].visible) for (const m of bolts) m.visible = false; };

  // ---------- du côn ----------
  const thug = { ...POST, face: POST.a, avatar: makeAvatar('thug') };
  thug.avatar.setHat(true);
  thug.avatar.hold('gaybong');
  scene.add(thug.avatar.root);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
  shade.position.set(Math.sin(POST.a) * POST.r, FLOOR + .035, Math.cos(POST.a) * POST.r);
  scene.add(shade);
  const jobs = []; // người chờ bị bắt: { id, step, t, a, r: chỗ xuất phát của bước này }
  const begin = (job, step) => Object.assign(job, { step, t: 0, a: thug.a, r: thug.r });
  function runTo(job, a, r, secs, dt) {
    const q = Math.min(1, job.t / secs), k = ease(q), gap = wrap(a - job.a);
    thug.a = job.a + gap * k;
    thug.r = Math.max(WALK_NEAR - .3, job.r + (r - job.r) * k + Math.sin(q * Math.PI) * Math.min(1, Math.abs(gap)));
    return q >= 1;
  }
  function patrol(dt, clock, seats) {
    const job = jobs[0];
    dark();
    if (!job) return;
    const seat = seats.get(job.id);
    job.t += dt;
    if (seat?.jail) job.seen = true;
    if (job.step !== 'home' && (!seat || (job.seen && !seat.jail))) begin(job, 'home'); // người đó đã rời bàn hay được thả
    if (job.step === 'come') {
      if (!runTo(job, seat.a + 1.45 / seat.r, seat.r + .75, COME, dt)) return;
      begin(job, 'zap');
      sound('zap', job.id);
      seat.avatar?.zap(ZAP);
      seat.avatar?.fry(true);
    } else if (job.step === 'zap') {
      if (!seat.avatar) return void begin(job, 'home');
      thug.look = seat;
      thug.avatar.hand(from);
      seat.avatar.root.getWorldPosition(to); to.y += 1.1;
      if (job.t < ZAP) {
        crackle(clock);
        if (!calm && Math.random() < dt * 14) burst(to, [0x9ff0ff, 0xfff7a8, 0xffffff], 5);
        return;
      }
      for (let i = 0; i < 4; i++) puff(p0.copy(to).add(dir.set((Math.random() - .5) * .5, .5 + i * .15, 0)), 0x6b625c, .7);
      thug.look = null;
      begin(job, 'walk');
    } else if (job.step === 'walk') { // đi sát sau lưng, tay lăm lăm gậy
      const near = inside(seat);
      const k = 1 - Math.exp(-dt * 6);
      if (seat.r < cell.r - PEN.D - 1.3 || Math.abs(wrap(cell.a - seat.a)) > .3) { thug.a += wrap(seat.a + 1.1 / seat.r - thug.a) * k; thug.r += (Math.max(WALK_NEAR, seat.r + .55) - thug.r) * k; } else thug.look = seat;
      if (near || job.t > 9) { thug.look = null; begin(job, 'home'); }
    } else if (runTo(job, POST.a, POST.r, HOME, dt)) jobs.shift();
    if (jobs[0] && !jobs[0].step) begin(jobs[0], 'come');
  }

  let shut = true, breath = 0;
  return {
    /** Sổ đen máy chủ gửi, người mới nhất đứng đầu. */
    mugs(list = []) {
      const key = JSON.stringify(list);
      if (key === drawn) return;
      drawn = key; wanted = list;
      paint();
    },
    arrest(id) {
      if (jobs.some((j) => j.id === id && j.step !== 'home')) return;
      const job = { id };
      jobs.push(job);
      if (jobs.length === 1) begin(job, 'come');
      sound('netpo', id);
    },
    /** Đang bị canh, bị chích hay chờ tới lượt: đứng yên tại chỗ. */
    held: (id) => jobs.some((j) => j.id === id && j.step !== 'walk' && j.step !== 'home'),
    chasing: (id) => jobs.some((j) => j.id === id),
    clear() { jobs.length = 0; dark(); Object.assign(thug, POST, { face: POST.a, look: null }); for (const f of puffs) { f.life = 0; f.s.visible = false; } },
    /** eye: chỗ mình đang đứng; chuồng chắn mất thì làm mờ đi, khỏi phải hất ống kính lên cao. */
    update(dt, clock, seats, camera, near, eye) {
      clear(dt, camera, eye);
      // đi dạo mà ống kính lùi ra sau bảng thì ẩn bảng, khỏi che cả màn hình
      stand.visible = !(near && (MUG_AT[0] * camera.position.x + MUG_AT[1] * camera.position.z) / MUG.r > MUG.r - 1);
      const x = Math.sin(thug.a) * thug.r, z = Math.cos(thug.a) * thug.r;
      patrol(dt, clock, seats);
      const nx = Math.sin(thug.a) * thug.r, nz = Math.cos(thug.a) * thug.r, speed = dt ? Math.hypot(nx - x, nz - z) / dt : 0;
      const face = thug.look ? Math.atan2(nx - Math.sin(thug.look.a) * thug.look.r, nz - Math.cos(thug.look.a) * thug.look.r) : speed > .5 ? Math.atan2(x - nx, z - nz) : jobs.length ? thug.face : POST.a;
      thug.face += wrap(face - thug.face) * (1 - Math.exp(-dt * 11));
      thug.avatar.root.position.set(nx, STAND, nz);
      shade.position.set(nx, FLOOR + .035, nz);
      thug.avatar.root.rotation.y = thug.face;
      thug.avatar.walk(true, Math.min(1.6, speed / 3), 0);
      thug.avatar.update(clock);

      // đèn nháy trên chuồng
      let busy = jobs.length > 0;
      for (const s of seats.values()) busy ||= s.jail;
      lamps.forEach((l, i) => {
        const on = busy && (calm || Math.floor(clock * 3) % 2 === i);
        l.mat.emissiveIntensity = on ? 2.4 : .25;
        l.halo.material.opacity = on ? .7 : 0;
      });

      // cửa chuồng mở khi có người đi ngang ngưỡng cửa
      let open = false;
      for (const s of seats.values()) {
        if (!s.avatar) continue;
        const px = Math.sin(s.a) * s.r - CELL[0], pz = Math.cos(s.a) * s.r - CELL[1], d = Math.hypot(px, pz);
        if (s.jail ? d < PEN.D + 2.1 && !inside(s) : d < PEN.D + .7 && s.walk == null) open = true;
      }
      if (!open && !shut) sound('gate');
      shut = !open;
      door.rotation.y += ((open ? 1.9 : 0) - door.rotation.y) * (1 - Math.exp(-dt * (open ? 8 : 14)));

      if (clock > breath) {
        breath = clock + (calm ? 1.2 : .45);
        for (const s of seats.values()) if (s.avatar && s.puffing) puff(s.avatar.mouth(p0), 0xdfe6e4, .55, 3);
      }
      for (const f of puffs) {
        if (f.life <= 0) continue;
        f.life -= dt;
        const q = 1 - f.life / f.max;
        f.s.position.x += f.dx * dt; f.s.position.z += f.dz * dt; f.s.position.y += (.75 - q * .4) * dt;
        f.s.scale.setScalar(f.size * (.4 + q * 1.8));
        f.s.material.opacity = .55 * Math.min(1, q * 6) * (1 - q);
        f.s.visible = f.life > 0;
      }
    },
  };
}

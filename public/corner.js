// Hai góc phòng: chuồng có cảnh sát canh, và góc hút thuốc. Chỗ đặt nằm trong shared/fun.js, máy nào cũng như nhau.
import * as THREE from 'three';
import { CELL, SMOKE, WALK_NEAR } from '/shared/fun.js';
import { makeAvatar } from './avatars.js';

const FLOOR = -1.6, STAND = -.75; // sàn, và độ cao của nhân vật khi đứng
const COME = .95, ZAP = 1.6, HOME = .9; // giây: chạy tới, chích, về chỗ canh
const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const ease = (q) => q * q * (3 - 2 * q);
const at = ([x, z]) => ({ a: Math.atan2(x, z), r: Math.hypot(x, z) });
const cell = at(CELL), smoke = at(SMOKE);
/** Đổi toạ độ trong góc (x ngang, z ra xa bàn) sang [góc, khoảng cách] tính từ tâm bàn. */
const local = (c, x, z) => at([Math.sin(c.a) * (c.r + z) + Math.cos(c.a) * x, Math.cos(c.a) * (c.r + z) - Math.sin(c.a) * x]);
const spots = (c, list) => list.map(([x, z]) => local(c, x, z));
const IN_CELL = spots(cell, [[0, 0], [-.85, .1], [.85, .1], [-.42, .75], [.42, .75], [0, -.6]]);
const AT_SMOKE = spots(smoke, [[-1, -.1], [1, -.1], [0, .95], [-1.15, .85], [1.15, .85], [0, -1]]);
export const cellSpot = (i) => IN_CELL[i % IN_CELL.length], smokeSpot = (i) => AT_SMOKE[i % AT_SMOKE.length];
const POST = local(cell, 2.05, -.75);
/** Vật cứng, đi dạo thì phải vòng qua: [x, z, bán kính]. */
export const SOLID = [[...CELL, 2.05], [...SMOKE, .55]];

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

  // ---------- chuồng ----------
  const pen = place(cell), W = 1.6, D = 1.35, H = 2.75, DOOR = .62;
  put(pen, new THREE.CylinderGeometry(1.95, 2.05, .1, 40), wood, 0, .05, 0);
  put(pen, new THREE.CylinderGeometry(1.5, 1.6, .06, 28), straw, 0, .12, 0);
  const bar = new THREE.CylinderGeometry(.035, .035, H, 8), beam = (len) => new THREE.BoxGeometry(len, .1, .1);
  const wall = [];
  for (let i = 0; i <= 8; i++) wall.push([-W + (i * W) / 4, D]);
  for (let i = 1; i < 7; i++) for (const s of [-1, 1]) wall.push([s * W, -D + (i * D * 2) / 7]);
  for (const x of [-W, -W + .36, -DOOR, DOOR, W - .36, W]) wall.push([x, -D]);
  const bars = new THREE.InstancedMesh(bar, steel, wall.length), o = new THREE.Object3D();
  wall.forEach(([x, z], i) => { o.position.set(x, H / 2 + .1, z); o.updateMatrix(); bars.setMatrixAt(i, o.matrix); });
  bars.castShadow = true;
  pen.add(bars);
  for (const y of [.2, H + .1]) {
    for (const z of [-D, D]) if (y > 1 || z > 0) put(pen, beam(W * 2 + .1), steel, 0, y, z);
    for (const x of [-W, W]) put(pen, beam(D * 2), steel, x, y, 0).rotation.y = Math.PI / 2;
  }
  const door = new THREE.Group(); // bản lề ở mép trái
  door.position.set(-DOOR, .1, -D);
  for (let i = 1; i < 4; i++) put(door, bar, steel, (i * DOOR * 2) / 4, H / 2, 0).scale.y = .97;
  for (const y of [.3, 1.35, H - .15]) put(door, beam(DOOR * 2 - .06), steel, DOOR, y, 0);
  put(door, new THREE.BoxGeometry(.2, .24, .12), new THREE.MeshStandardMaterial({ color: 0xe0a640, metalness: .7, roughness: .3 }), DOOR * 2 - .16, 1.35, -.08);
  pen.add(door);
  const plate = sign('CHUỒNG', '#7d1f16', '#ffe2a3', 1.9, .48);
  plate.position.set(0, H + .42, -D); plate.rotation.y = Math.PI;
  pen.add(plate);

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
  const dab = document.createElement('canvas');
  dab.width = dab.height = 64;
  {
    const g = dab.getContext('2d'), grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,.85)'); grad.addColorStop(.55, 'rgba(255,255,255,.3)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  }
  const fog = new THREE.CanvasTexture(dab);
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

  // ---------- cảnh sát ----------
  const cop = { ...POST, face: POST.a, avatar: makeAvatar('cop') };
  cop.avatar.setHat(true);
  cop.avatar.hold('duicui');
  scene.add(cop.avatar.root);
  const jobs = []; // người chờ bị bắt: { id, step, t, a, r: chỗ xuất phát của bước này }
  const begin = (job, step) => Object.assign(job, { step, t: 0, a: cop.a, r: cop.r });
  function runTo(job, a, r, secs, dt) {
    const q = Math.min(1, job.t / secs), k = ease(q), gap = wrap(a - job.a);
    cop.a = job.a + gap * k;
    cop.r = Math.max(WALK_NEAR - .3, job.r + (r - job.r) * k + Math.sin(q * Math.PI) * Math.min(1, Math.abs(gap)));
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
      cop.look = seat;
      cop.avatar.hand(from);
      seat.avatar.root.getWorldPosition(to); to.y += 1.1;
      if (job.t < ZAP) {
        crackle(clock);
        if (!calm && Math.random() < dt * 14) burst(to, [0x9ff0ff, 0xfff7a8, 0xffffff], 5);
        return;
      }
      for (let i = 0; i < 4; i++) puff(p0.copy(to).add(dir.set((Math.random() - .5) * .5, .5 + i * .15, 0)), 0x6b625c, .7);
      cop.look = null;
      begin(job, 'walk');
    } else if (job.step === 'walk') { // đi sát sau lưng, tay lăm lăm dùi cui
      const goal = cellSpot(seat.spot), near = Math.abs(wrap(goal.a - seat.a)) * seat.r + Math.abs(goal.r - seat.r) < .25;
      const k = 1 - Math.exp(-dt * 6);
      if (seat.r < cell.r - 2.6 || Math.abs(wrap(cell.a - seat.a)) > .3) { cop.a += wrap(seat.a + 1.1 / seat.r - cop.a) * k; cop.r += (Math.max(WALK_NEAR, seat.r + .55) - cop.r) * k; } else cop.look = seat;
      if (near || job.t > 9) { cop.look = null; begin(job, 'home'); }
    } else if (runTo(job, POST.a, POST.r, HOME, dt)) jobs.shift();
    if (jobs[0] && !jobs[0].step) begin(jobs[0], 'come');
  }

  let shut = true, breath = 0;
  return {
    arrest(id) {
      if (jobs.some((j) => j.id === id && j.step !== 'home')) return;
      const job = { id };
      jobs.push(job);
      if (jobs.length === 1) begin(job, 'come');
      sound('siren', id);
    },
    /** Đang bị canh, bị chích hay chờ tới lượt: đứng yên tại chỗ. */
    held: (id) => jobs.some((j) => j.id === id && j.step !== 'walk' && j.step !== 'home'),
    chasing: (id) => jobs.some((j) => j.id === id),
    clear() { jobs.length = 0; dark(); Object.assign(cop, POST, { face: POST.a, look: null }); for (const f of puffs) { f.life = 0; f.s.visible = false; } },
    update(dt, clock, seats) {
      const x = Math.sin(cop.a) * cop.r, z = Math.cos(cop.a) * cop.r;
      patrol(dt, clock, seats);
      const nx = Math.sin(cop.a) * cop.r, nz = Math.cos(cop.a) * cop.r, speed = dt ? Math.hypot(nx - x, nz - z) / dt : 0;
      const face = cop.look ? Math.atan2(nx - Math.sin(cop.look.a) * cop.look.r, nz - Math.cos(cop.look.a) * cop.look.r) : speed > .5 ? Math.atan2(x - nx, z - nz) : jobs.length ? cop.face : POST.a;
      cop.face += wrap(face - cop.face) * (1 - Math.exp(-dt * 11));
      cop.avatar.root.position.set(nx, STAND, nz);
      cop.avatar.root.rotation.y = cop.face;
      cop.avatar.walk(true, Math.min(1.6, speed / 3), 0);
      cop.avatar.update(clock);

      // cửa chuồng mở khi có người đi ngang ngưỡng cửa
      let open = false;
      for (const s of seats.values()) {
        if (!s.avatar) continue;
        const px = Math.sin(s.a) * s.r - CELL[0], pz = Math.cos(s.a) * s.r - CELL[1], d = Math.hypot(px, pz);
        const goal = s.jail && cellSpot(s.spot);
        if (goal ? d < 3.4 && Math.abs(wrap(goal.a - s.a)) * s.r + Math.abs(goal.r - s.r) > .5 : d < 1.9 && s.walk == null) open = true;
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

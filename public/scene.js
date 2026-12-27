import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GAMES, NOTES } from '/shared/rules.js';
import { faceTexture, backTexture, drumTexture, floorTexture, glowTexture, noteTexture } from './textures.js';
import { makeAvatar } from './avatars.js';

const CW = .62, CH = .868;          // kích thước lá bài
const TABLE_R = 3.4;
const CURL_R = .085;                 // bán kính cuộn khi nặn
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Y = new THREE.Vector3(0, 1, 0);
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1f24);
scene.fog = new THREE.Fog(0x0b1f24, 16, 42);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .22;
const camera = new THREE.PerspectiveCamera(42, 1, .1, 90);

// ---------- ánh sáng ----------
scene.add(new THREE.HemisphereLight(0x9cc7cf, 0x3a1c10, .75));
const lamp = new THREE.SpotLight(0xffdca8, 300, 26, .62, .6, 1.9);
lamp.position.set(1.2, 10, 2);
lamp.castShadow = true;
lamp.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
lamp.shadow.bias = -.0004;
lamp.shadow.normalBias = .02;
scene.add(lamp, lamp.target);

// ---------- khung cảnh ----------
const add = (geo, m, x, y, z, parent = scene) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
};
{
  const floor = add(new THREE.CircleGeometry(45, 48), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: .85 }), 0, -1.6, 0);
  floor.rotation.x = -Math.PI / 2;
  const wood = new THREE.MeshPhysicalMaterial({ color: 0x35100c, roughness: .35, clearcoat: .8, clearcoatRoughness: .2 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd99e3c, metalness: .85, roughness: .32 });
  const top = add(new THREE.CircleGeometry(TABLE_R, 96), new THREE.MeshPhysicalMaterial({ map: drumTexture(), roughness: .5, clearcoat: .5, clearcoatRoughness: .25 }), 0, 0, 0);
  top.rotation.x = -Math.PI / 2;
  add(new THREE.CylinderGeometry(TABLE_R + .1, TABLE_R - .15, .28, 96), wood, 0, -.145, 0);
  const rim = add(new THREE.TorusGeometry(TABLE_R + .05, .075, 14, 128), wood, 0, 0, 0);
  rim.rotation.x = Math.PI / 2;
  const trim = add(new THREE.TorusGeometry(TABLE_R - .05, .018, 8, 128), gold, 0, .01, 0);
  trim.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(.6, 1.3, 1.4, 32), wood, 0, -.95, 0);
}

// đèn lồng
const lanterns = [];
{
  const glow = glowTexture();
  const red = new THREE.MeshStandardMaterial({ color: 0xc92f1d, emissive: 0xff4a1c, emissiveIntensity: .9, roughness: .6 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0a640, metalness: .6, roughness: .4 });
  const spots = [[-5.6, 4.4, -6.5, 1.1], [5.4, 4.9, -7, 1.2], [-9.5, 5.4, -10, 1.4], [9.6, 5, -11, 1.4], [0, 6, -12, 1.5], [-3.4, 6.4, -14, 1.3], [4.2, 6.6, -15, 1.3], [-13, 4.5, -4, 1.2], [13, 4.6, -4, 1.2]];
  spots.forEach(([x, y, z, s], i) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.55, 24, 16), red);
    ball.scale.y = .82;
    g.add(ball);
    for (let k = 0; k < 6; k++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(.555, .012, 6, 32), gold);
      rib.scale.y = .82;
      rib.rotation.y = (k * Math.PI) / 6;
      g.add(rib);
    }
    for (const sy of [-.46, .46]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .1, 20), gold).translateY(sy));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(.05, .09, .6, 10), red).translateY(-.82));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, 8, 4), gold).translateY(4.5));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.scale.setScalar(3.6);
    g.add(halo);
    if (i < 2) g.add(new THREE.PointLight(0xff7a3a, 26, 16, 1.8));
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    scene.add(g);
    lanterns.push(g);
  });
}

// cánh đào rơi
const PETALS = calm ? 0 : 70;
const petals = new THREE.InstancedMesh(new THREE.CircleGeometry(.07, 6), new THREE.MeshStandardMaterial({ color: 0xf2a0a8, side: THREE.DoubleSide, roughness: .8 }), Math.max(1, PETALS));
petals.count = PETALS;
petals.frustumCulled = false;
scene.add(petals);
const petalData = Array.from({ length: PETALS }, () => ({ x: (Math.random() - .5) * 26, z: -14 + Math.random() * 17, y: Math.random() * 10, v: .35 + Math.random() * .4, p: Math.random() * 9 }));

// ---------- lá bài ----------
const SEG_X = 18, SEG_Y = 26;
const backMat = new THREE.MeshStandardMaterial({ map: backTexture(), side: THREE.BackSide, alphaTest: .5, roughness: .55 });
backMat.emissiveMap = backMat.map; backMat.emissive.set(0xffffff); backMat.emissiveIntensity = .16;
const faceMats = new Map();
function faceMat(card) {
  if (!faceMats.has(card)) {
    const m = new THREE.MeshStandardMaterial({ map: faceTexture(card), alphaTest: .5, roughness: .55 });
    m.emissiveMap = m.map; m.emissive.set(0xffffff); m.emissiveIntensity = .2;
    faceMats.set(card, m);
  }
  return faceMats.get(card);
}

const qA = new THREE.Quaternion(), vA = new THREE.Vector3();

class Card {
  constructor() {
    this.geo = new THREE.PlaneGeometry(CW, CH, SEG_X, SEG_Y);
    this.base = this.geo.attributes.position.array.slice();
    this.group = new THREE.Group();
    this.back = new THREE.Mesh(this.geo, backMat);
    this.front = new THREE.Mesh(this.geo, backMat);
    this.front.visible = false;
    this.group.add(this.back, this.front);
    this.back.castShadow = this.front.castShadow = true;
    this.back.receiveShadow = this.front.receiveShadow = true;
    this.pos = new THREE.Vector3(0, .1, 0);
    this.quat = FLAT.clone();
    this.scale = 1;
    this.flip = 0; this.flipTo = 0;
    this.curl = 0; this.curlTo = 0; this.curlDrawn = 0;
    this.dir = new THREE.Vector2(1, 0);
    this.wait = 0;
    this.target = null; // (card) => ghi vào card.tp / tq / ts
    this.tp = this.pos.clone(); this.tq = this.quat.clone(); this.ts = 1;
    scene.add(this.group);
  }
  setFace(card) {
    if (card == null) return;
    this.front.material = faceMat(card);
    this.front.visible = true;
  }
  /** Nửa chiều dài lá bài theo hướng nặn. */
  extent() { return Math.abs(this.dir.x) * CW / 2 + Math.abs(this.dir.y) * CH / 2; }

  bend() {
    if (this.curl === this.curlDrawn) return;
    this.curlDrawn = this.curl;
    const p = this.geo.attributes.position, b = this.base, { x: dx, y: dy } = this.dir;
    const fold = this.extent() - this.curl;
    for (let i = 0; i < p.count; i++) {
      const x = b[i * 3], y = b[i * 3 + 1], s = x * dx + y * dy, t = s - fold;
      let ns = s, z = 0;
      if (this.curl > 0 && t > 0) {
        const a = t / CURL_R;
        if (a < Math.PI) { ns = fold + CURL_R * Math.sin(a); z = -CURL_R * (1 - Math.cos(a)); }
        else { ns = fold - (t - Math.PI * CURL_R); z = -2 * CURL_R; }
      }
      p.setXYZ(i, x + (ns - s) * dx, y + (ns - s) * dy, z);
    }
    p.needsUpdate = true;
    this.geo.computeVertexNormals();
  }

  update(dt) {
    if (this.flipAt && clock >= this.flipAt) {
      this.flipAt = 0;
      if (this.flipTo !== 1) { this.flipTo = 1; hooks.sound('flip'); }
    }
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.onLaunch?.(); }
    else {
      this.target?.(this);
      const k = 1 - Math.exp(-dt * (this.speed || 9));
      this.pos.lerp(this.tp, k);
      this.quat.slerp(this.tq, k);
      this.scale += (this.ts - this.scale) * k;
      const f = this.flipTo - this.flip;
      this.flip += Math.sign(f) * Math.min(Math.abs(f), dt * 3.2);
    }
    if (!this.held) this.curl += (this.curlTo - this.curl) * (1 - Math.exp(-dt * 14));
    if (this.curl < .002 && this.curlTo === 0 && !this.held) this.curl = 0;
    this.bend();
    const e = this.flip * this.flip * (3 - 2 * this.flip);
    this.group.position.copy(this.pos);
    // nhấc lên khi lật và khi đang bay để không xuyên mặt bàn
    this.group.position.y += (Math.sin(e * Math.PI) * CW * .55 + Math.min(this.pos.distanceTo(this.tp) * .12, .4)) * this.scale;
    this.group.quaternion.copy(this.quat).multiply(qA.setFromAxisAngle(Y, Math.PI * (1 - e)));
    this.group.scale.setScalar(this.scale);
  }
  dispose() { this.group.removeFromParent(); this.geo.dispose(); }
}

// ---------- tờ tiền ----------
const noteGeo = new THREE.BoxGeometry(.5, .012, .235);
const noteMats = new Map();
function noteMesh(v) {
  if (!noteMats.has(v)) {
    const edge = new THREE.MeshStandardMaterial({ color: 0xe9e2cf, roughness: .8 });
    const face = new THREE.MeshStandardMaterial({ map: noteTexture(v), roughness: .75 });
    face.emissiveMap = face.map; face.emissive.set(0xffffff); face.emissiveIntensity = .15;
    noteMats.set(v, [edge, edge, face, face, edge, edge]);
  }
  const m = new THREE.Mesh(noteGeo, noteMats.get(v));
  m.castShadow = m.receiveShadow = true;
  return m;
}
function notesFor(amount, max = 10) {
  const out = [];
  for (const v of [...NOTES].reverse()) while (amount >= v && out.length < max) { out.push(v); amount -= v; }
  return out;
}
const flying = [];

// ---------- trạng thái bàn ----------
const seats = new Map(); // id -> { angle, avatar, stack, bet }
let cards = new Map();   // `${id}:${i}` -> Card
const leaving = new Set();
let roundKey = null;
let lastPhase = null;
let dealEnd = 0;
let meId = null;
let clock = 0;
let mode = 'lobby';
let lobbyCards = [];
const hooks = { onPeel() {}, sound() {} };

const marker = add(new THREE.CylinderGeometry(.2, .2, .06, 40), new THREE.MeshStandardMaterial({ color: 0xe6ae45, metalness: .9, roughness: .25 }), 0, .03, 0);
marker.visible = false;
const markerTo = new THREE.Vector3();

const polar = (angle, r, y = 0) => new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);

function layoutAngles(players) {
  const i0 = Math.max(0, players.findIndex((p) => p.id === meId));
  const n = players.length;
  const start = n < 3 ? Math.PI : Math.max((52 * Math.PI) / 180, (Math.PI * 2) / n);
  const out = new Map();
  for (let k = 0; k < n; k++) {
    const p = players[(i0 + k) % n];
    out.set(p.id, k === 0 ? 0 : n < 3 ? Math.PI : start + ((Math.PI * 2 - 2 * start) * (k - 1)) / (n - 2));
  }
  return out;
}

const countOf = (id) => seats.get(id)?.count || 0;
function tableTarget(id, i) {
  return (c) => {
    const seat = seats.get(id);
    if (!seat) return;
    const n = countOf(id), step = Math.min(.5, 1.1 / Math.max(1, n - 1));
    const up = c.flipTo === 1;
    const yaw = up ? 0 : seat.angle; // bài ngửa quay về phía mình cho dễ đọc
    c.tp.copy(polar(seat.angle, 2.42, .02 + i * .008));
    c.tp.x += Math.cos(yaw) * (i - (n - 1) / 2) * step;
    c.tp.z -= Math.sin(yaw) * (i - (n - 1) / 2) * step;
    c.tq.setFromAxisAngle(Y, yaw).multiply(FLAT);
    c.ts = 1;
  };
}
function handTarget(i) {
  return (c) => {
    const n = countOf(meId);
    const d = 3.4, visH = 2 * d * Math.tan((camera.fov * Math.PI) / 360), visW = visH * camera.aspect;
    c.ts = Math.min(.98, (visW * .96) / (3.15 * CW));
    const low = Math.min(.4, 190 / innerHeight) * visH; // chừa chỗ cho nút bấm
    const step = CW * c.ts * Math.min(1.05, 2.1 / Math.max(1, n - 1)); // quá 3 lá thì xếp chồng
    c.tp.set((i - (n - 1) / 2) * step, -visH / 2 + low + (CH * c.ts) / 2 - .12, -d + (n > 3 ? i * .012 : 0));
    camera.localToWorld(c.tp);
    c.tq.copy(camera.quaternion);
  };
}

export function setHooks(h) { Object.assign(hooks, h); }

export function showLobby() {
  mode = 'lobby';
  meId = null;
  roundKey = null; lastPhase = null; dealEnd = 0;
  for (const s of seats.values()) { s.avatar?.dispose(); s.stack.removeFromParent(); }
  seats.clear();
  for (const c of [...cards.values(), ...leaving]) c.dispose();
  cards.clear(); leaving.clear();
  marker.visible = false;
  if (!lobbyCards.length) {
    lobbyCards = [39, 26, 13].map((face, i) => {
      const c = new Card();
      c.setFace(face);
      c.flip = c.flipTo = 1;
      c.target = () => {
        const a = (1 - i) * .3;
        c.tp.set(-Math.sin(a) * 1.7, 1.35 + Math.cos(a) * 1.7 - 1.2 + Math.sin(clock * 1.1 + i * .5) * .05, i * .03);
        c.tq.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
        c.ts = 2;
      };
      return c;
    });
  }
}

/** Đồng bộ cảnh 3D với trạng thái server gửi xuống. */
export function sync(s) {
  if (mode === 'lobby') {
    mode = 'game';
    lobbyCards.forEach((c) => c.dispose());
    lobbyCards = [];
  }
  meId = s.me;
  const angles = layoutAngles(s.players);

  for (const [id, seat] of seats) if (!angles.has(id)) { seat.avatar?.dispose(); seat.stack.removeFromParent(); seats.delete(id); }
  for (const p of s.players) {
    let seat = seats.get(p.id);
    if (!seat) {
      seat = { angle: angles.get(p.id), stack: new THREE.Group(), bet: 0, avatar: p.id === meId ? null : makeAvatar(p.look) };
      if (seat.avatar) scene.add(seat.avatar.root);
      scene.add(seat.stack);
      seats.set(p.id, seat);
    }
    seat.to = angles.get(p.id);
    const bet = s.phase === 'result' || s.phase === 'waiting' ? 0 : p.bet;
    if (bet !== seat.bet) {
      if (bet) hooks.sound('chip');
      seat.bet = bet;
      seat.stack.clear();
      notesFor(bet).forEach((v, i) => {
        const m = noteMesh(v);
        m.position.set(Math.sin(i * 9) * .05, .015 + i * .016, Math.cos(i * 7) * .04);
        m.rotation.y = Math.sin(i * 5 + 1) * .28;
        seat.stack.add(m);
      });
    }
  }

  marker.visible = seats.has(s.bankerId) && s.phase !== 'waiting';
  if (marker.visible) marker.userData.id = s.bankerId;

  const dealt = ['peek', 'play', 'dealer', 'result'].includes(s.phase);
  const key = dealt ? `${s.code}${s.round}` : null;
  for (const p of s.players) seats.get(p.id).count = p.count;
  if (key !== roundKey) {
    for (const c of cards.values()) {
      c.target = () => { c.tp.set(0, .05, 0); c.ts = .01; };
      c.flipTo = 0; c.flipAt = 0; c.curlTo = 0; c.held = false; c.wait = 0; c.dieAt = clock + .7;
      leaving.add(c);
    }
    cards = new Map();
    roundKey = key;
    dealEnd = 0;
    if (key && lastPhase === 'betting') { // vào lại giữa ván thì khỏi diễn cảnh chia bài
      const order = s.players.filter((p) => p.inRound).sort((a, b) => angles.get(a.id) - angles.get(b.id));
      const rounds = GAMES[s.game].deal;
      dealEnd = clock + .15 + rounds * order.length * .09 + .5;
      for (let i = 0; i < rounds; i++) order.forEach((p, k) => newCard(p, i, .15 + (i * order.length + k) * .09));
    }
  }
  if (key) for (const p of s.players) for (let i = 0; i < p.count; i++) {
    const c = cards.get(`${p.id}:${i}`) || newCard(p, i, lastPhase && lastPhase !== 'waiting' ? .05 : 0);
    if (!p.cards) continue;
    c.setFace(p.cards[i]);
    if (p.shown && !c.done) {
      c.done = true;
      c.inHand = false; c.held = false; c.curlTo = 0;
      c.target = tableTarget(p.id, i);
      c.flipAt = Math.max(clock + (c.wait > 0 ? c.wait + .5 : .01), dealEnd) + (p.id === meId ? 0 : i * .17);
    }
  }
  lastPhase = s.phase;
}

function newCard(p, i, wait) {
  const c = new Card();
  c.index = i;
  c.pos.y = .06 + (3 - Math.min(i, 3)) * .02;
  c.wait = wait;
  c.onLaunch = () => hooks.sound('deal');
  c.inHand = p.id === meId && !p.shown;
  c.target = c.inHand ? handTarget(i) : tableTarget(p.id, i);
  cards.set(`${p.id}:${i}`, c);
  return c;
}

/** Còn bao nhiêu giây nữa thì chia xong bài. */
export const dealLeft = () => Math.max(0, dealEnd - clock);

/** Tiền bay giữa chương và người chơi, nhân vật vui buồn theo kết quả. */
export function celebrate(s) {
  const hold = 1 + dealLeft();
  for (const p of s.players) {
    if (!p.inRound) continue;
    seats.get(p.id)?.avatar?.react(Math.sign(p.delta), clock + hold);
    if (p.id === s.bankerId || !p.delta) continue;
    const from = p.delta > 0 ? s.bankerId : p.id, to = p.delta > 0 ? p.id : s.bankerId;
    if (!seats.has(from) || !seats.has(to)) continue;
    notesFor(Math.abs(p.delta), 12).forEach((v, i) => {
      const m = noteMesh(v);
      m.visible = false;
      scene.add(m);
      flying.push({ m, a: polar(seats.get(from).angle, 1.6, .1), b: polar(seats.get(to).angle, 3.1, .1), t: -(hold / .6 + (p.delta > 0 ? .7 : 0) + i * .05) });
    });
  }
}

// ---------- nặn bài ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane();
let drag = null;
function pointOnCard(e, c) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(ndc, camera);
  c.group.updateMatrixWorld();
  plane.setFromNormalAndCoplanarPoint(vA.set(0, 0, 1).applyQuaternion(c.group.quaternion), c.group.position);
  const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
  return hit && c.group.worldToLocal(hit);
}
const peelable = (c) => c.inHand && !c.peeled && c.wait <= 0 && c.front.visible;
function pick(e) {
  if (mode !== 'game') return null;
  for (const c of [...cards.values()].reverse()) { // lá trên cùng trước
    if (!peelable(c)) continue;
    const p = pointOnCard(e, c);
    if (p && Math.abs(p.x) < CW / 2 && Math.abs(p.y) < CH / 2) return { c, p };
  }
  return null;
}
function peel(c) {
  if (c.peeled) return;
  c.peeled = true; c.held = false; c.curlTo = 0; c.flipTo = 1;
  hooks.sound('flip');
  hooks.onPeel([...cards.values()].filter((k) => k.peeled).length);
}
export function peelAll() { for (const c of cards.values()) if (c.inHand) peel(c); }

canvas.addEventListener('pointerdown', (e) => {
  const hit = pick(e);
  if (!hit || drag) return;
  drag = { ...hit, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) { canvas.style.cursor = pick(e) ? 'grab' : ''; return; }
  if (e.pointerId !== drag.id) return;
  const { c } = drag;
  if (!c.inHand) { drag = null; return; }
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7) drag.moved = true;
  const p = drag.moved && pointOnCard(e, c);
  if (!p) return;
  canvas.style.cursor = 'grabbing';
  const dx = drag.p.x - p.x, dy = drag.p.y - p.y, len = Math.hypot(dx, dy);
  if (len < .01) return;
  c.held = true;
  // đổi hướng nặn từ từ cho tay kéo mượt
  const k = c.curl < .03 ? 1 : .25;
  c.dir.set(c.dir.x + (dx / len - c.dir.x) * k, c.dir.y + (dy / len - c.dir.y) * k);
  if (c.dir.lengthSq() < .01) c.dir.set(dx / len, dy / len);
  c.dir.normalize();
  c.curl = Math.min(len * .62, c.extent() * 1.7);
  c.curlDrawn = -1;
});
function release(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { c, moved } = drag;
  drag = null;
  canvas.style.cursor = '';
  c.held = false;
  if (!c.inHand || e.type === 'pointercancel') return;
  if (!moved || c.curl > c.extent() * .95) peel(c);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

// ---------- khung hình ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const mouse = new THREE.Vector2();
if (!calm) addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5); });
const camTo = new THREE.Vector3(0, 6, 12), look = new THREE.Vector3(), lookTo = new THREE.Vector3();
camera.position.copy(camTo);

/** Toạ độ màn hình của đầu từng người chơi, để đặt nhãn tên. */
export function eachHead(fn) {
  for (const [id, seat] of seats) {
    if (!seat.avatar) continue;
    vA.copy(seat.avatar.root.position);
    vA.y += 2.3;
    vA.project(camera);
    fn(id, (vA.x * .5 + .5) * innerWidth, (.5 - vA.y * .5) * innerHeight);
  }
}

const dummy = new THREE.Object3D();
let last = performance.now();
let slow = 0;
export function start(onFrame) {
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(.25, (now - last) / 1000);
    last = now;
    clock += dt;
    // máy yếu: giảm độ nét thay vì giật
    slow = dt > .03 && dt < .2 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 60 && renderer.getPixelRatio() > 1) { slow = 0; renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - .5)); }

    const wide = camera.aspect > .95;
    if (mode === 'lobby') {
      const a = calm ? .25 : Math.sin(clock * .12) * .4;
      const d = wide ? 9 : 13;
      camTo.set(Math.sin(a) * d, 3.4, Math.cos(a) * d);
      // đẩy bàn sang phải (màn rộng) hoặc lên trên (điện thoại) để nhường chỗ cho form
      lookTo.set(wide ? -Math.cos(a) * 2.6 : 0, wide ? 1.2 : -1.9, wide ? Math.sin(a) * 2.6 : 0);
    } else {
      const far = Math.min(2.6, Math.max(1, (wide ? 1.52 : 1.16) / camera.aspect));
      camTo.set(mouse.x * .7, 6.7 * far + mouse.y * -.4, 8 * far);
      scene.fog.near = 10 * far + 6; scene.fog.far = 10 * far + 32;
      lookTo.set(0, wide ? .55 : -.6, wide ? .1 : 1);
    }
    const k = 1 - Math.exp(-dt * 3);
    camera.position.lerp(camTo, k);
    look.lerp(lookTo, k);
    camera.lookAt(look);
    camera.updateMatrixWorld();

    for (const seat of seats.values()) {
      seat.angle += (seat.to - seat.angle) * (1 - Math.exp(-dt * 5));
      seat.stack.position.copy(polar(seat.angle, 1.55));
      if (seat.avatar) {
        seat.avatar.root.position.copy(polar(seat.angle, 4.35, -.75));
        seat.avatar.root.rotation.y = seat.angle;
        seat.avatar.update(clock);
      }
    }
    const boss = seats.get(marker.userData.id);
    if (boss) {
      markerTo.copy(polar(boss.angle, 1.55, .03));
      marker.position.lerp(markerTo, 1 - Math.exp(-dt * 5));
    }
    for (const c of cards.values()) c.update(dt);
    for (const c of lobbyCards) c.update(dt);
    for (const c of leaving) { c.update(dt); if (clock > c.dieAt) { c.dispose(); leaving.delete(c); } }

    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt / .6;
      if (f.t >= 1) { f.m.removeFromParent(); flying.splice(i, 1); hooks.sound('chip'); continue; }
      f.m.visible = f.t > 0;
      if (f.t > 0) { f.m.position.lerpVectors(f.a, f.b, f.t); f.m.position.y += Math.sin(f.t * Math.PI) * .9; f.m.rotation.set(Math.sin(f.t * Math.PI) * .9, f.t * 5, 0); }
    }
    if (!calm) lanterns.forEach((l, i) => { l.rotation.z = Math.sin(clock * .8 + i) * .05; });
    petalData.forEach((p, i) => {
      p.y -= p.v * dt;
      if (p.y < -1.5) p.y = 9;
      dummy.position.set(p.x + Math.sin(clock * .6 + p.p) * .7, p.y, p.z);
      dummy.rotation.set(clock * p.v * 2 + p.p, clock + p.p, 0);
      dummy.updateMatrix();
      petals.setMatrixAt(i, dummy.matrix);
    });
    petals.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    onFrame();
  });
}

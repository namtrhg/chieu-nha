import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GAMES, NOTES } from '/shared/rules.js';
import { CELL, KICK_REACH, penClamp, penPoint, toPen, SEAT_R, SMOKE, SMOKE_R, TABLE_FAR, WALK_FAR, WALK_NEAR, ZAP_REACH, kindly, seatAngle, walkAngle, grandHand } from '/shared/fun.js';
import { dealSize } from '/shared/tienlen.js';
import { faceTexture, backTexture, blobTexture, drumTexture, floorTexture, glowTexture, noteTexture } from './textures.js';
import { DRAW, RELEASE, SHOCK, makeAvatar } from './avatars.js';
import { makeProp, makeArcs, makeBits, HITS } from './props.js';
import { titles } from '/shared/fun.js';
import { makeBauCua } from './baucua.js';
import { makeTyPhu } from './typhu.js';
import { SOLID, cellSpot, makeCorners } from './corner.js';
import { DECOR_SOLID, makeDecor } from './decor.js';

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
const sky = new THREE.HemisphereLight(0x9cc7cf, 0x3a1c10, .75);
scene.add(sky);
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
    g.userData.size = s;
    scene.add(g);
    lanterns.push(g);
  });
}

const decor = makeDecor({ scene, calm, glow: glowTexture() });
// bóng mờ dưới chân: đèn bàn chỉ chiếu quanh chiếu, ra xa mà không có bóng thì người như lơ lửng
const shades = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }), 16);
shades.frustumCulled = false;
scene.add(shades);
const WALLS = [...SOLID, ...DECOR_SOLID]; // đi dạo phải vòng qua mấy thứ này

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

const qA = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3();

const flatGeo = new THREE.PlaneGeometry(CW, CH);

class Card {
  /** flat: lá không cần nặn (tiến lên), dùng chung một hình phẳng cho nhẹ máy. */
  constructor(flat = false) {
    this.geo = flat ? flatGeo : new THREE.PlaneGeometry(CW, CH, SEG_X, SEG_Y);
    this.base = flat ? null : this.geo.attributes.position.array.slice();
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
      this.flip += Math.sign(f) * Math.min(Math.abs(f), dt * (this.flipRate || 3.2));
    }
    if (!this.held) this.curl += (this.curlTo - this.curl) * (1 - Math.exp(-dt * 14));
    if (this.curl < .002 && this.curlTo === 0 && !this.held) this.curl = 0;
    this.bend();
    const e = this.flip * this.flip * (3 - 2 * this.flip);
    this.group.position.copy(this.pos);
    // nhấc lên khi lật và khi đang bay để không xuyên mặt bàn
    this.group.position.y += (Math.sin(e * Math.PI) * CW * .55 + Math.min(this.pos.distanceTo(this.tp) * .12, .4)) * this.scale;
    if (hop > 0 && !this.inHand) this.group.position.y += Math.abs(Math.sin(hop * 9 + this.pos.x * 2)) * hop * .35;
    this.group.quaternion.copy(this.quat).multiply(qA.setFromAxisAngle(Y, Math.PI * (1 - e)));
    this.group.scale.setScalar(this.scale);
  }
  dispose() { this.group.removeFromParent(); if (this.geo !== flatGeo) this.geo.dispose(); }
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
const bits = makeBits(scene, 260), arcs = makeArcs(scene);
const tossed = [];   // đồ đang bay
let shaking = 0;     // còn rung bàn bao nhiêu
let hop = 0;         // bài nảy lên khi đập bàn

// ---------- trạng thái bàn ----------
const seats = new Map(); // id -> { angle, avatar, stack, bet, counts }
let cards = new Map();   // `${id}:${cửa}:${i}` -> Card; tiến lên: `me:${lá}`, `${id}:b${i}`, `pile:${lá}`
let focus = 0;           // xì dách: cửa đang cầm trên tay
let game = null;
let lift = 0;
let baucua = null;       // chiếu, bát và xúc xắc bầu cua; chơi tới mới dựng
let typhu = null;        // bàn cờ tỉ phú, cũng vậy
let corners = null;      // chuồng, du côn, góc hút thuốc
let pileKey = '';        // tiến lên: bộ bài đang nằm giữa bàn
let selected = new Set();
const leaving = new Set();
let roundKey = null;
let lastPhase = null;
let dealEnd = 0;
let meId = null;
let clock = 0;
let mode = 'lobby';
let lobbyToys = [];
const hooks = { onPeel() {}, onTap() {}, onPoke() {}, onHit() {}, onPunish() {}, sound() {}, onInspect() {}, onGrand() {} };
// thần bài nhập: ai đang được nhập, và màn lật bài của người đó { id, t0, reveal, till, good }
let spirit = null, drama = null, staged = null, dim = 0;

const marker = add(new THREE.CylinderGeometry(.2, .2, .06, 40), new THREE.MeshStandardMaterial({ color: 0xe6ae45, metalness: .9, roughness: .25 }), 0, .03, 0);
marker.visible = false;
const markerTo = new THREE.Vector3();

let tight = 1; // bàn trên 8 người: bài và nhân vật nhỏ lại cho khỏi chạm nhau
const polar = (angle, r, y = 0) => new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);

function layoutAngles(players) {
  const i0 = Math.max(0, players.findIndex((p) => p.id === meId));
  const n = players.length;
  const out = new Map();
  ring = []; // ghế theo vòng bàn, bắt đầu từ mình
  for (let k = 0; k < n; k++) {
    const p = players[(i0 + k) % n];
    out.set(p.id, seatAngle(k, n));
    ring.push(p.id);
  }
  return out;
}

// ---------- đi dạo ----------
// Mỗi máy xếp ghế một kiểu (mình luôn ngồi gần nhất), nên chỗ đứng gửi đi tính bằng phần vòng ghế kể từ ghế mình,
// kèm khoảng cách tới tâm bàn. NEAR: sát lưng người ngồi; ai cũng chỉ đi được từ đó ra tới FAR.
const TURN = Math.PI * 2, NEAR = WALK_NEAR, FAR = WALK_FAR, PACE = 4.4, CAR = 8.4, HANG = .62, VAULT = .75, FLOOR = -.75; // VAULT: giây nhảy lên, xuống bàn
let ring = [];
let ringAngles = [];
let roam = null; // mình đang đi dạo: { x, z, vx, vz, right, ahead: cần gạt, yaw, tilt, at: người đang soi, turn }
let yaw = 0;     // góc nhìn quanh bàn, 0 là từ ghế mình
let ride = 0;    // 0 đi bộ, 1 đang lái: khung hình chuyển từ từ giữa hai kiểu
const wrap = (a) => a - Math.round(a / TURN) * TURN; // về khoảng -π tới π
const toAngle = (id, at) => walkAngle(Math.max(0, ring.indexOf(id)), at, ring.length);
/** Chỗ mình đang đứng [phần vòng ghế, khoảng cách tới tâm bàn], để gửi cho cả bàn; null là đang ngồi. */
export function roamSpot() {
  if (!roam || !ring.length) return null;
  const t = Math.atan2(roam.x, roam.z), a = t < 0 ? t + TURN : t;
  let k = ringAngles.length - 1;
  while (k > 0 && ringAngles[k] > a) k--;
  const b = ringAngles[k + 1] ?? TURN;
  return [((k + (a - ringAngles[k]) / (b - ringAngles[k])) / ring.length) % 1, Math.hypot(roam.x, roam.z)];
}
export const roaming = () => !!roam;
export const inspecting = () => roam?.at ?? null;
export function setRoam(on) {
  if (on === !!roam) return;
  const seat = seats.get(meId);
  if (on) { // đứng dậy thì thấy được nhân vật của mình
    roam = { x: 0, z: NEAR + .3, vx: 0, vz: 0, px: 0, pz: 0, right: 0, ahead: 0, yaw: 0, tilt: .26, at: null, turn: 0, top: false };
    seat.avatar = makeAvatar(seat.look);
    seat.avatar.punish(seat.punish);
    seat.avatar.setMask(seat.mask);
    seat.avatar.setHat(seat.hat);
    seat.avatar.possess(spirit === meId);
    seat.avatar.hold(seat.hold);
    seat.avatar.setTitle(seat.title);
    seat.avatar.fry(!!seat.jail);
    seat.avatar.smoke(!!seat.smoke);
    seat.avatar.ride(!!seat.car);
    seat.face = seat.a = 0; seat.r = roam.z; seat.y = FLOOR; seat.top = false; seat.vault = null; seat.jumpAt = -9; // đứng sẵn đúng chỗ, khỏi tính là vừa bước lùi
    scene.add(seat.avatar.root);
  } else {
    roam = null; aim = null;
    yaw = wrap(yaw);
    if (seat) { seat.avatar?.dispose(); seat.avatar = null; seat.car = false; }
  }
  canvas.style.cursor = '';
}
/** Đi theo hướng đang nhìn: right -1 trái tới 1 phải, ahead -1 lùi tới 1 tiến. */
export function steer(right, ahead) {
  if (!roam) return;
  const k = Math.max(1, Math.hypot(right, ahead));
  roam.right = right / k; roam.ahead = ahead / k;
  if (right || ahead) inspect(null);
}
/** Nhảy một cái; mình thì phải đang đi dạo. Trả về false khi chưa chạm đất. */
export function jump(id = meId) {
  const seat = seats.get(id);
  if (!seat?.avatar || clock - seat.jumpAt < HANG) return false;
  seat.jumpAt = clock;
  return true;
}
export const onTop = () => !!roam?.top;
/** Mình đang lái ô tô đồ chơi. */
export const driving = () => !!roam && !roam.top && !!seats.get(meId)?.car;
export const jailed = () => !!seats.get(meId)?.jail;
export const nearSmoke = () => !!roam && !roam.top && Math.hypot(roam.x - SMOKE[0], roam.z - SMOKE[1]) < SMOKE_R;
/** Nhảy lên giữa bàn, hoặc từ bàn nhảy xuống sàn. */
export function mount() {
  const seat = seats.get(meId);
  if (!roam || !seat?.avatar || seat.vault || seat.jail || corners?.held(meId) || clock < stunned) return;
  inspect(null);
  const r = Math.hypot(roam.x, roam.z), a = r > .3 ? Math.atan2(roam.x, roam.z) : roam.yaw; // đứng ngay giữa thì nhảy lùi về phía ống kính
  roam.top = !roam.top;
  const to = roam.top ? 1 : NEAR + .3;
  if (roam.top) { seat.car = false; seat.avatar.ride(false); } // xe không lên bàn được
  Object.assign(roam, { x: Math.sin(a) * to, z: Math.cos(a) * to, vx: 0, vz: 0, px: 0, pz: 0 });
}
/** Mình đang trong ván còn người này đứng trên bàn: vẽ mờ, không nhãn, không hiệu ứng, chạm xuyên qua, để khỏi che bài. */
let playing = false;
const faint = (id) => playing && !roam && !!(seats.get(id)?.top || seats.get(id)?.vault);
export function arrest(id) { corners?.arrest(id); }
/** Lại gần ngắm một người; null là lùi ra. */
export function inspect(id) {
  if (!roam || id === meId || (id && !seats.get(id)?.avatar)) return;
  if (id === roam.at) return;
  Object.assign(roam, { at: id, turn: 0 });
  hooks.onInspect(id);
}
/** Người khác đứng dậy đi dạo hoặc về ghế; to: null hoặc [phần vòng ghế, khoảng cách]. */
export function stroll(id, to) {
  const seat = seats.get(id);
  if (seat) seat.walk = to;
}
/** Người khác đi lại trong chuồng. */
export function pace(id, pen) {
  const seat = seats.get(id);
  if (seat) seat.pen = pen;
}
/** Chỗ mình đứng trong chuồng để gửi cho cả bàn; null là chưa nhúc nhích hay không ở trong đó. */
export const penSpot = () => (roam?.caged && roam.moved ? toPen(roam.x, roam.z) : null);
/** Người bị nhốt đứng đâu: chỗ tự đi tới, chưa đi đâu thì chỗ được xếp. */
function caged(seat) {
  if (!seat.pen) return cellSpot(seat.spot || 0);
  const [x, z] = penPoint(...seat.pen);
  return { a: Math.atan2(x, z), r: Math.hypot(x, z) };
}
/** Đổi món cầm trên tay; chỉ thấy lúc người đó đang đi dạo. */
export function carry(id, kind) {
  const seat = seats.get(id);
  if (!seat || seat.hold === kind) return;
  seat.hold = kind;
  seat.avatar?.hold(kind);
}
function bump(x, z, pad = 0) { // pad: xe to hơn người
  for (const [cx, cz, wide] of WALLS) {
    const rad = wide + pad, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d < rad && d > 1e-4) { const k = rad / d; x = cx + dx * k; z = cz + dz * k; }
    else if (d <= 1e-4) { x = cx + rad; z = cz; }
  }
  return [x, z];
}
function stepRoam(dt) {
  const seat = seats.get(meId);
  if (seat?.jail) return stepPen(seat, dt);
  if (roam.caged) { // vừa được thả: đứng ngay trước cửa chuồng
    const r = Math.hypot(...CELL), k = (r - 3.3) / r;
    Object.assign(roam, { caged: false, x: CELL[0] * k, z: CELL[1] * k });
  }
  if (corners?.held(meId) || clock < stunned) { roam.vx = roam.vz = 0; }
  const car = driving(), full = car ? CAR : PACE;
  const s = Math.sin(roam.yaw), c = Math.cos(roam.yaw), k = 1 - Math.exp(-dt * (car ? 3 : 12)), pace = (corners?.held(meId) || clock < stunned) ? 0 : full; // đang bị giật thì chân cứng đơ; xe thì có đà, trớn
  roam.vx += ((c * roam.right - s * roam.ahead) * pace - roam.vx) * k;
  roam.vz += ((-s * roam.right - c * roam.ahead) * pace - roam.vz) * k;
  const arc = car && !!(roam.right || !roam.ahead), a0 = Math.atan2(roam.x, roam.z), mx = (roam.vx + roam.px) * dt, mz = (roam.vz + roam.pz) * dt; // px, pz: đà bị đá văng, tắt dần
  if (arc) { // xe ôm cua quanh bàn: giữ rẽ là chạy thành vòng tròn, không văng dần ra ngoài
    const r0 = Math.hypot(roam.x, roam.z) || 1, r1 = r0 + mx * Math.sin(a0) + mz * Math.cos(a0), a1 = a0 + (mx * Math.cos(a0) - mz * Math.sin(a0)) / r0;
    roam.x = Math.sin(a1) * r1; roam.z = Math.cos(a1) * r1;
  } else { roam.x += mx; roam.z += mz; }
  const fade = Math.exp(-dt * 4);
  roam.px *= fade; roam.pz *= fade;
  const r = Math.hypot(roam.x, roam.z) || 1, fit = (roam.top ? Math.min(TABLE_FAR, r) : Math.max(car ? NEAR + .4 : NEAR, Math.min(FAR, r))) / r; // chạm bàn hay tường thì trượt dọc theo
  roam.x *= fit; roam.z *= fit;
  if (!roam.top) [roam.x, roam.z] = bump(roam.x, roam.z, car ? .3 : 0);
  let turn = roam.right * dt * .62 * (full / PACE); // đi ngang thì ống kính vòng theo, bàn luôn nằm trong khung
  if (arc) { // ống kính bám sau xe, đà cũng quay theo
    const a1 = Math.atan2(roam.x, roam.z), da = wrap(a1 - a0), co = Math.cos(da), si = Math.sin(da), { vx, vz } = roam;
    // Kéo ống kính từ tốn về hướng nhìn vào bàn; ai đã quay hẳn ra ngoài thì kéo về hướng nhìn ra, để khỏi quật nửa vòng
    // và khỏi đảo chiều xe đang chạy. Ngón tay còn đang vuốt thì không giành.
    let off = wrap(a1 - roam.yaw - da);
    if (Math.abs(off) > Math.PI / 2) off = wrap(off - Math.PI);
    const most = dt * 2.2;
    turn = da + (roam.right && !pan?.moved ? Math.max(-most, Math.min(most, off * (1 - Math.exp(-dt * 3)))) : 0);
    roam.vx = vx * co + vz * si; roam.vz = vz * co - vx * si;
  }
  roam.yaw += turn;
}
/** Trong chuồng: tới nơi rồi thì đi tự do, đụng song thì dừng. Ống kính đứng yên cho dễ lái. */
function stepPen(seat, dt) {
  if (!roam.caged) { // vừa vào thì nhìn từ phía cửa
    const goal = caged(seat);
    Object.assign(roam, { caged: true, moved: false, x: Math.sin(goal.a) * goal.r, z: Math.cos(goal.a) * goal.r, yaw: Math.atan2(-CELL[0], -CELL[1]) + .3 });
  }
  roam.px = roam.pz = 0; roam.top = false;
  const here = Math.hypot(Math.sin(seat.a) * seat.r - roam.x, Math.cos(seat.a) * seat.r - roam.z) < .4; // còn đang bị dẫn tới thì chưa lái được
  const pace = here && !corners?.held(meId) && clock >= stunned ? PACE * .7 : 0;
  const s = Math.sin(roam.yaw), c = Math.cos(roam.yaw), k = 1 - Math.exp(-dt * 12);
  roam.vx += ((c * roam.right - s * roam.ahead) * pace - roam.vx) * k;
  roam.vz += ((-s * roam.right - c * roam.ahead) * pace - roam.vz) * k;
  if (!pace) { roam.vx = roam.vz = 0; return; }
  if (roam.right || roam.ahead) roam.moved = true;
  [roam.x, roam.z] = penPoint(...penClamp(...toPen(roam.x + roam.vx * dt, roam.z + roam.vz * dt)));
}
/** Đưa nhân vật tới chỗ mới; người khác thì bước dần, vòng quanh bàn chứ không đi xuyên. */
function moveSeat(id, seat, dt) {
  const x0 = Math.sin(seat.a) * seat.r, z0 = Math.cos(seat.a) * seat.r;
  const locked = !seat.jail ? null : id === meId && roam?.caged ? { a: Math.atan2(roam.x, roam.z), r: Math.hypot(roam.x, roam.z) } : caged(seat);
  const up = !!locked || seat.walk != null || id === meId;
  const cap = (seat.car ? CAR : PACE) * 1.3; // người đang lái thì đuổi theo nhanh hơn
  const top = id === meId ? !!roam?.top : up && !locked && seat.walk?.[1] <= TABLE_FAR;
  if (top !== seat.top) { seat.top = top; seat.vault = { at: clock, x: x0, z: z0, y: seat.y }; }
  seat.penned = !!locked;
  let away = up, ground = top ? 0 : locked ? FLOOR + .23 : FLOOR, fly = 0; // trong chuồng thì đứng trên lớp rơm
  if (seat.vault) { // đang bay giữa sàn và mặt bàn
    const v = seat.vault, k = Math.min(1, (clock - v.at) / VAULT), e = k * k * (3 - 2 * k);
    const goal = locked ? polar(locked.a, locked.r) : id === meId ? vA.set(roam.x, 0, roam.z) : vA.copy(up ? polar(toAngle(id, seat.walk[0]), seat.walk[1]) : polar(seat.angle, SEAT_R));
    const x = v.x + (goal.x - v.x) * e, z = v.z + (goal.z - v.z) * e;
    seat.a = Math.atan2(x, z); seat.r = Math.hypot(x, z);
    ground = v.y + (ground - v.y) * e; fly = 4 * k * (1 - k);
    if (k === 1) seat.vault = null;
  } else if (locked) {
    const gap = wrap(locked.a - seat.a);
    seat.a += Math.sign(gap) * Math.min(Math.abs(gap) * Math.min(1, dt * 8), cap * dt / Math.max(.4, seat.r));
    seat.r += (locked.r - seat.r) * Math.min(1, dt * 6);
  } else if (top && id !== meId) { // trên bàn thì đi thẳng tới chỗ mới, không vòng quanh tâm
    const goal = polar(toAngle(id, seat.walk[0]), seat.walk[1]), gap = Math.hypot(goal.x - x0, goal.z - z0);
    const k = gap ? Math.min(1, dt * 8, cap * dt / gap) : 0, x = x0 + (goal.x - x0) * k, z = z0 + (goal.z - z0) * k;
    seat.a = Math.atan2(x, z); seat.r = Math.hypot(x, z);
  } else if (id === meId) { seat.a = Math.atan2(roam.x, roam.z); seat.r = Math.hypot(roam.x, roam.z); } else {
    const gap = wrap((up ? toAngle(id, seat.walk[0]) : seat.angle) - seat.a);
    away = up || Math.abs(gap) > .06;
    const r = up ? seat.walk[1] : away ? Math.max(NEAR, seat.r - dt * 2) : SEAT_R;
    seat.r += Math.sign(r - seat.r) * Math.min(Math.abs(r - seat.r) * Math.min(1, dt * 8) + (up ? 0 : dt), cap * dt, Math.abs(r - seat.r));
    if (!up && seat.r <= SEAT_R + .05) seat.a = seat.angle;
    else if (seat.r > NEAR - .3 || !away) seat.a += Math.sign(gap) * Math.min(Math.abs(gap) * Math.min(1, dt * 8), cap * dt / seat.r);
  }
  const standing = up || !!seat.vault || seat.r > SEAT_R + .05;
  const dx = Math.sin(seat.a) * seat.r - x0, dz = Math.cos(seat.a) * seat.r - z0, speed = dt ? Math.hypot(dx, dz) / dt : 0;
  if (!standing) seat.face = seat.a;
  else if (seat.watch && clock < seat.watch.till && (seat.watch.spot || seats.has(seat.watch.id))) { // vừa đi vừa quay sang người đang bị ném, bị đá
    const q = seat.watch.spot || seats.get(seat.watch.id);
    seat.face += wrap(Math.atan2(Math.sin(seat.a) * seat.r - Math.sin(q.a) * q.r, Math.cos(seat.a) * seat.r - Math.cos(q.a) * q.r) - seat.face) * (1 - Math.exp(-dt * 20));
  } else if (speed > .5) seat.face += wrap(Math.atan2(-dx, -dz) - seat.face) * (1 - Math.exp(-dt * 11));
  const q = (clock - seat.jumpAt) / HANG, air = standing && q < 1 ? 4 * q * (1 - q) : 0;
  seat.y = ground + air * 1.15 + fly * 1.5;
  seat.avatar.walk(standing, standing ? Math.min(1, speed / 3) : 0, Math.max(air, fly));
}

// ---------- nhắm khi đang đi ----------
let aim = null, aimHold = 0; // người đang được nhắm; vừa chạm vào ai thì giữ người đó một lúc
const aimRing = add(new THREE.RingGeometry(.66, .84, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc94f, transparent: true, opacity: .9, depthWrite: false }), 0, -.71, 0);
aimRing.castShadow = false; aimRing.visible = false;
const gapTo = (seat) => Math.hypot(Math.sin(seat.a) * seat.r - roam.x, Math.cos(seat.a) * seat.r - roam.z);
/** Người trong tầm chân thì ưu tiên, còn lại là người gần giữa khung hình nhất. */
function findAim() {
  if (!roam) return null;
  if (roam.at) return roam.at;
  if (aim && clock < aimHold && seats.get(aim)?.avatar) return aim;
  let best = null, low = Infinity;
  for (const [id, seat] of seats) {
    if (id === meId || !seat.avatar || seat.gone) continue;
    const d = gapTo(seat), off = Math.abs(wrap(Math.atan2(roam.x - Math.sin(seat.a) * seat.r, roam.z - Math.cos(seat.a) * seat.r) - roam.yaw));
    const score = (d < KICK_REACH ? d - 20 : d * .35 + off * 5) - (id === aim ? .6 : 0); // trừ bớt cho người đang nhắm để khỏi nhảy qua nhảy lại
    if (score < low) { low = score; best = id; }
  }
  return best;
}
function updateAim() {
  aim = findAim();
  const seat = seats.get(aim);
  aimRing.visible = !!seat && !roam.at && !seats.get(meId)?.jail;
  if (!aimRing.visible) return;
  aimRing.position.x = Math.sin(seat.a) * seat.r; aimRing.position.z = Math.cos(seat.a) * seat.r;
  aimRing.scale.setScalar(calm ? 1 : 1 + Math.sin(clock * 6) * .06);
  aimRing.position.y = seat.top ? .04 : -.71;
  aimRing.material.color.set(gapTo(seat) < KICK_REACH ? 0xff5a3c : 0xffc94f);
}
export const aiming = () => aim;
/** Người đang nhắm có nằm trong tầm súng điện không. */
export const canZap = () => !!roam && !roam.at && !seats.get(meId)?.jail && seats.has(aim) && gapTo(seats.get(aim)) < ZAP_REACH;
export const canKick = () => !!roam && !roam.at && !seats.get(meId)?.jail && seats.has(aim) && gapTo(seats.get(aim)) < KICK_REACH;
/** Nhắm hẳn vào một người trong vài giây, dù đang đi đâu. */
export function setAim(id) { if (roam && id !== meId && seats.get(id)?.avatar) { aim = id; aimHold = clock + 6; } }

const countOf = (id, h = 0) => seats.get(id)?.counts[h] || 0;
function tableTarget(id, i, h = 0) {
  return (c) => {
    const seat = seats.get(id);
    if (!seat) return;
    const n = countOf(id, h), doors = seat.counts.length, size = id === meId ? 1 : tight;
    const step = size * Math.min(doors > 1 ? .32 : .5, (doors > 1 ? .8 : 1.1) / Math.max(1, n - 1));
    const up = c.flipTo === 1;
    const turn = up || doors > 1 ? yaw : seat.angle; // bài ngửa quay về phía mình cho dễ đọc
    c.tp.copy(polar(seat.angle, 2.42, .02 + i * .008));
    if (doors > 1) { // nhiều cửa: của mình dàn ngang, của người khác xếp tầng
      const k = h - (doors - 1) / 2;
      if (id === meId) c.tp.x += k * 1.4;
      else { c.tp.x += Math.sin(yaw) * k * .5 * size; c.tp.z += Math.cos(yaw) * k * .5 * size; c.tp.y += h * .045; }
    }
    c.tp.x += Math.cos(turn) * (i - (n - 1) / 2) * step;
    c.tp.z -= Math.sin(turn) * (i - (n - 1) / 2) * step;
    c.tq.setFromAxisAngle(Y, turn).multiply(FLAT);
    c.ts = size;
  };
}
/** Phần chiều cao màn hình mà nút bấm chiếm; điện thoại nằm ngang thì nút nằm thấp hơn (xem style.css). */
const footer = (tall, flat, more = 0) => (innerHeight <= 480 && innerWidth >= 640 ? (flat + more * 1.5) / innerHeight : Math.min(.4, (tall + more) / innerHeight));
function handTarget(i, h) {
  const rest = tableTarget(meId, i, h);
  return (c) => {
    if (h !== focus) return rest(c);
    const n = countOf(meId, h);
    const d = 3.4, visH = 2 * d * Math.tan((camera.fov * Math.PI) / 360), visW = visH * camera.aspect;
    c.ts = Math.min(.98, (visW * .96) / (3.15 * CW)) * (lift > 100 ? .6 : 1);
    const low = Math.min(.6, footer(190, 100, seats.get(meId)?.counts.length > 1 ? 34 : 0) + lift / innerHeight) * visH; // chừa chỗ cho nút bấm và hàng chọn cửa
    const step = CW * c.ts * Math.min(1.05, 2.1 / Math.max(1, n - 1)); // quá 3 lá thì xếp chồng
    c.tp.set((i - (n - 1) / 2) * step, -visH / 2 + low + (CH * c.ts) / 2 - .12, -d + (n > 3 ? i * .012 : 0));
    camera.localToWorld(c.tp);
    c.tq.copy(camera.quaternion);
  };
}

// ---------- tiến lên ----------
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.05);
/** Tay mình: màn dọc xếp hai hàng cho dễ chạm, màn rộng một hàng. */
function fanTarget(c) {
  const n = countOf(meId), wide = camera.aspect > .95;
  const d = 3.4, visH = 2 * d * Math.tan((camera.fov * Math.PI) / 360), visW = visH * camera.aspect;
  const rows = !wide && n > 7 ? 2 : 1, perRow = Math.ceil(n / rows);
  const row = Math.floor(c.index / perRow), col = c.index - row * perRow, inRow = Math.min(perRow, n - row * perRow);
  c.ts = Math.min(wide ? .68 : .72, (visW * .96) / ((wide ? 7.5 : 5.95) * CW));
  const step = Math.min(CW * c.ts * (wide ? .52 : .9), (visW * .96 - CW * c.ts) / Math.max(1, inRow - 1));
  const low = footer(178, 100) * visH;
  const up = selected.has(c.card) ? CH * c.ts * .22 : 0;
  c.tp.set((col - (inRow - 1) / 2) * step, -visH / 2 + low + CH * c.ts * (.5 + (rows - 1 - row) * .66) + up, -d + row * .1 + col * .006);
  camera.localToWorld(c.tp);
  c.tq.copy(camera.quaternion);
}
/** Lưng bài của người khác; cuối ván ngửa ra thì quay về phía mình. */
function backsTarget(id, i) {
  return (c) => {
    const seat = seats.get(id);
    if (!seat) return;
    const n = countOf(id), up = c.flipTo === 1, turn = up ? yaw : seat.angle;
    const perRow = up ? 7 : 13, row = Math.floor(i / perRow), inRow = Math.min(perRow, n - row * perRow);
    const gap = up ? .24 : .12, room = 4.84 * Math.sin(Math.PI / Math.max(2, seats.size)) * .94;
    const k = Math.min(1, room / (CW + (Math.min(perRow, n) - 1) * gap)); // bàn đông: thu nhỏ cho khỏi đè bài người bên cạnh
    const x = (i % perRow - (inRow - 1) / 2) * gap * k;
    c.tp.copy(polar(seat.angle, 2.42, .02 + i * .006));
    c.tp.x += Math.cos(turn) * x + Math.sin(yaw) * row * .4 * k;
    c.tp.z += -Math.sin(turn) * x + Math.cos(yaw) * row * .4 * k;
    c.tq.setFromAxisAngle(Y, turn).multiply(FLAT);
    c.ts = k;
  };
}
/** Bộ vừa đánh nằm giữa bàn, hơi dựng lên cho dễ đọc; bộ trước đó lùi ra sau. */
function pileTarget(c) {
  const s = c.old ? 1.15 : 1.75, w = CW * s;
  const step = Math.min(w * .62, (3.7 - w) / Math.max(1, c.pn - 1));
  c.ts = s;
  c.tp.set((c.pi - (c.pn - 1) / 2) * step, (c.old ? .42 : .7) + c.pi * .012, (c.old ? -.95 : .1) + c.pi * .004);
  c.tp.applyAxisAngle(Y, yaw);
  c.tq.setFromAxisAngle(Y, yaw).multiply(TILT);
}
function flatCard(key, p, index, wait) {
  const c = new Card(true);
  c.index = index;
  c.wait = wait;
  c.onLaunch = () => hooks.sound('deal');
  c.speed = 11;
  cards.set(key, c);
  return c;
}
function syncTienLen(s, dealing) {
  const order = s.players.filter((p) => p.inRound && p.hands.length);
  const wait = (i, k) => (dealing ? .15 + (i * order.length + k) * .03 : 0);
  const trick = s.tl.trick, key = trick ? `${trick.by}:${trick.cards}` : '';
  if (key !== pileKey) {
    pileKey = key;
    for (const [k, c] of [...cards]) {
      if (!k.startsWith('pile:')) continue;
      if (trick && !c.old) c.old = true;
      else { cards.delete(k); retire(c); }
    }
    trick?.cards.forEach((face, i) => {
      // lấy đúng lá từ tay người vừa đánh cho nó bay ra bàn
      const n = countOf(trick.by), from = trick.by === meId ? `me:${face}` : `${trick.by}:b${n + trick.cards.length - 1 - i}`;
      const c = cards.get(from) || new Card(true);
      if (!cards.delete(from) && seats.has(trick.by)) c.pos.copy(polar(seats.get(trick.by).angle, 2.42, .1));
      Object.assign(c, { inHand: false, old: false, pi: i, pn: trick.cards.length, wait: 0, target: pileTarget, card: face, flipTo: 1, speed: 9 });
      c.setFace(face);
      cards.set(`pile:${face}`, c);
    });
    if (trick) hooks.sound('flip');
  }
  const keep = new Set();
  order.forEach((p, k) => {
    const hand = p.hands[0];
    for (let i = 0; i < hand.count; i++) {
      const mine = p.id === meId, id = mine ? `me:${hand.cards[i]}` : `${p.id}:b${i}`;
      keep.add(id);
      const c = cards.get(id) || flatCard(id, p, i, wait(i, k));
      c.index = i;
      if (mine) {
        c.card = hand.cards[i];
        c.setFace(c.card);
        c.flipTo = 1;
        c.inHand = true;
        c.target = fanTarget;
      } else {
        c.target ||= backsTarget(p.id, i);
        if (hand.cards && !c.done) {
          c.done = true;
          c.setFace(hand.cards[i]);
          c.flipAt = clock + .5 + dealLeft() + i * .03;
        }
      }
    }
  });
  for (const [k, c] of [...cards]) if (!k.startsWith('pile:') && !keep.has(k)) { cards.delete(k); retire(c); }
}
export function setSelected(set) { selected = set; }
/** Xì dách: đổi cửa đang cầm trên tay. */
export function setFocus(h) { focus = h; }
/** Chiều cao (px) của hàng nút xét bài: bài trên tay nằm cao hơn để không bị che. */
export function setLift(px) { lift = px; }

/** Thu lá bài về giữa bàn rồi bỏ. */
function retire(c) {
  c.target = () => { c.tp.set(0, .05, 0); c.ts = .01; };
  Object.assign(c, { flipTo: c.card == null ? 0 : c.flipTo, flipAt: 0, curlTo: 0, held: false, inHand: false, wait: 0, dieAt: clock + .7 });
  leaving.add(c);
}

export function setHooks(h) { Object.assign(hooks, h); }

export function showLobby() {
  mode = 'lobby';
  setRoam(false); yaw = 0;
  meId = null; game = null; pileKey = ''; focus = 0;
  roundKey = null; lastPhase = null; dealEnd = 0;
  spirit = drama = staged = null;
  for (const s of seats.values()) { s.avatar?.dispose(); s.stack.removeFromParent(); }
  seats.clear();
  for (const f of tossed.splice(0)) f.m.removeFromParent();
  blows.length = 0;
  for (const c of [...cards.values(), ...leaving]) c.dispose();
  cards.clear(); leaving.clear();
  marker.visible = false;
  baucua?.root.removeFromParent(); baucua = null;
  typhu?.root.removeFromParent(); typhu = null;
  corners?.clear();
  if (!lobbyToys.length) lobbyToys = TOYS.map(lobbyToy);
}

// đồ chơi lơ lửng ngoài sảnh: mỗi trò một huy hiệu, xếp thành vòng cung trên chiếu
const TOYS = [['🏘️', '#2f8a57'], ['🦀', '#c4591b'], ['🏁', '#c8324f'], ['🐷', '#2b6cb0'], ['🃏', '#7a48b8'], ['🍌', '#b98612']];
const toyRight = new THREE.Vector3(), toyUp = new THREE.Vector3();
function lobbyToy([icon, color], i) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const g = canvas.getContext('2d');
  g.beginPath(); g.arc(96, 96, 88, 0, Math.PI * 2);
  g.fillStyle = color; g.fill();
  g.lineWidth = 10; g.strokeStyle = '#f6ead0'; g.stroke();
  g.font = '104px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(icon, 96, 104);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map, fog: false });
  const sprite = new THREE.Sprite(material);
  scene.add(sprite);
  const at = Math.PI * (1.08 - i * (1.16 / (TOYS.length - 1))); // từ trái sang phải, hai đầu hơi thấp
  return {
    update() {
      sprite.visible = camera.aspect > .95 && innerHeight > 480; // màn dọc hay điện thoại nằm ngang thì form đã che gần hết, khỏi vẽ
      toyRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      toyUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
      const t = calm ? 0 : clock * 1.6 + i * 1.3;
      sprite.position.set(0, 1.25, 0).addScaledVector(toyRight, .55 + Math.cos(at) * 2.1).addScaledVector(toyUp, Math.sin(at) * 1.5 + Math.sin(t) * .1);
      sprite.scale.setScalar(.82);
      material.rotation = Math.sin(t * .7) * .16;
    },
    dispose() { scene.remove(sprite); map.dispose(); material.dispose(); },
  };
}

function punish(id, seat, kind) {
  seat.punishAt = 0;
  if (seat.punish === kind) return;
  const fresh = seat.punish === undefined;
  seat.punish = kind;
  seat.avatar?.punish(kind);
  hooks.onPunish(id, kind, fresh);
}
/** Đồng bộ cảnh 3D với trạng thái server gửi xuống. */
export function sync(s) {
  if (mode === 'lobby') {
    mode = 'game';
    lobbyToys.forEach((t) => t.dispose());
    lobbyToys = [];
  }
  meId = s.me;
  playing = s.phase !== 'waiting' && !!s.players.find((p) => p.id === meId)?.inRound;
  game = s.game;
  playing = !['waiting', 'result'].includes(s.phase);
  corners ??= makeCorners({ scene, calm, sound: (name, id) => hooks.sound(name, id ? panOf(id) : 0), burst: (at, colors, n) => { if (!calm) bits.burst(at, colors, n); } });
  corners.mugs(s.mugs);
  const tienlen = game === 'tienlen';
  const angles = layoutAngles(s.players);
  ringAngles = ring.map((id) => angles.get(id));
  tight = Math.min(1, 8 / s.players.length);

  for (const [id, seat] of seats) if (!angles.has(id)) { seat.avatar?.dispose(); seat.stack.removeFromParent(); seats.delete(id); }
  for (const p of s.players) {
    let seat = seats.get(p.id);
    if (!seat) {
      seat = { angle: angles.get(p.id), stack: new THREE.Group(), bet: 0, counts: [], avatar: p.id === meId ? null : makeAvatar(p.look), look: p.look, title: null, mask: null, hat: false, hold: null, walk: null, pen: null, jail: false, smoke: false, car: null, spot: 0, puffing: false, r: SEAT_R, y: FLOOR, top: false, vault: null, jumpAt: -9 };
      seat.a = p.walk == null ? seat.angle : toAngle(p.id, p.walk[0]);
      seat.face = seat.a;
      if (p.walk != null) { seat.r = p.walk[1]; seat.top = seat.r <= TABLE_FAR; if (seat.top) seat.y = 0; }
      if (seat.avatar) scene.add(seat.avatar.root);
      scene.add(seat.stack);
      seats.set(p.id, seat);
    }
    seat.to = angles.get(p.id);
    seat.walk = p.walk; seat.gone = p.left; seat.jail = !!p.jail; if (p.id !== meId || !roam?.caged) seat.pen = p.pen; seat.smoke = !!p.smoke; seat.puffing = !!p.smoke;
    seat.avatar?.fry(!!p.jail);
    seat.avatar?.possess(p.id === s.spirit);
    seat.avatar?.smoke(!!p.smoke);
    const car = !!p.car && !(p.id === meId && roam?.top); // mình vừa nhảy lên bàn thì máy chủ còn chưa hay
    if (seat.car !== car) {
      if (seat.car === false && car) hooks.sound('horn'); // vừa leo lên: bóp còi cho cả bàn nghe
      seat.car = car;
      seat.avatar?.ride(seat.car);
    }
    if (seat.mask !== p.mask) { seat.mask = p.mask; seat.avatar?.setMask(p.mask); }
    if (seat.hat !== p.hat) { seat.hat = p.hat; seat.avatar?.setHat(p.hat); }
    if (p.id !== meId) carry(p.id, p.hold); // món của mình thì theo nút vừa bấm, khỏi chờ máy chủ
    if (seat.punish === undefined || s.phase !== 'result') punish(p.id, seat, p.punish); // vừa hết ván thì chờ lật bài, xem celebrate
    const bet = tienlen || game === 'baucua' || game === 'typhu' || s.phase === 'result' || s.phase === 'waiting' ? 0 : p.bet * p.doors;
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

  spirit = s.spirit ?? null;
  if (roam?.at && !seats.has(roam.at)) inspect(null);
  s.players.filter((p) => p.jail).forEach((p, i) => { seats.get(p.id).spot = i; });


  const holder = tienlen ? s.tl?.turn : game === 'typhu' ? s.cty?.turn : s.bankerId; // đĩa vàng: nhà cái, hoặc người đến lượt
  marker.visible = seats.has(holder) && s.phase !== 'waiting' && game !== 'typhu'; // cờ tỉ phú đã có khung sáng quanh ô
  if (marker.visible) marker.userData.id = holder;

  const dealt = ['peek', 'play', 'dealer', 'turn', 'result'].includes(s.phase);
  let dealing = false;
  const key = dealt ? `${s.code}${s.round}` : null;
  for (const p of s.players) seats.get(p.id).counts = p.hands.map((h) => h.count);
  if (key !== roundKey) {
    for (const c of cards.values()) { c.card = null; retire(c); }
    cards = new Map();
    roundKey = key;
    dealEnd = 0; pileKey = ''; focus = 0; drama = null;
    dealing = !!key && lastPhase === 'betting' && game !== 'baucua' && game !== 'typhu';
    if (tienlen) {
      if (dealing) {
        const n = s.players.filter((p) => p.inRound).length;
        dealEnd = clock + .5 + dealSize(n) * n * .03;
      }
    } else if (dealing) { // vào lại giữa ván thì khỏi diễn cảnh chia bài
      const order = s.players.filter((p) => p.inRound).sort((a, b) => angles.get(a.id) - angles.get(b.id));
      const rounds = GAMES[s.game].deal;
      const slots = order.flatMap((p) => p.hands.map((_, h) => [p, h])), gap = Math.min(.09, 1.6 / slots.length / rounds);
      dealEnd = clock + .15 + rounds * slots.length * gap + .5;
      for (let i = 0; i < rounds; i++) slots.forEach(([p, h], k) => newCard(p, h, i, .15 + (i * slots.length + k) * gap));
    }
  }
  if (key && tienlen) syncTienLen(s, dealing);
  else if (key) {
    let star = null; // tay bài của người được nhập vừa ngửa: để lật sau cùng, chậm rãi
    for (const p of s.players) p.hands.forEach((hand, h) => { for (let i = 0; i < hand.count; i++) {
      const c = cards.get(`${p.id}:${h}:${i}`) || newCard(p, h, i, lastPhase && lastPhase !== 'waiting' ? .05 : 0);
      if (!hand.cards) continue;
      c.setFace(hand.cards[i]);
      if (hand.shown && !c.done) {
        c.done = true;
        c.inHand = false; c.held = false; c.curlTo = 0;
        c.target = tableTarget(p.id, i, h);
        // vào lại giữa ván thì lật thường
        if (p.id === s.spirit && staged !== key && lastPhase && lastPhase !== 'waiting') { staged = key; star = { p, h, hand }; }
        if (star?.p === p && star.h === h) continue;
        c.flipAt = Math.max(clock + (c.wait > 0 ? c.wait + .5 : .01), dealEnd) + (p.id === meId ? 0 : i * .17);
      }
    } });
    if (star) stage(s.game, star);
  }
  if (game === 'baucua') {
    baucua ??= makeBauCua({ notes: (amount, max) => notesFor(amount, max).map(noteMesh), angleOf: (id) => seats.get(id)?.to ?? 0, sound: (name) => hooks.sound(name), calm });
    if (!baucua.root.parent) scene.add(baucua.root);
    const show = baucua.sync(s, clock);
    if (show) dealEnd = clock + show; // tiền, thẻ kết quả, nhân vật đều chờ mở bát xong
  } else baucua?.root.removeFromParent();
  if (game === 'typhu') {
    typhu ??= makeTyPhu({ sound: (name) => hooks.sound(name), calm });
    if (!typhu.root.parent) scene.add(typhu.root);
    const show = typhu.sync(s, clock, angles);
    if (show) dealEnd = clock + show; // nút, thẻ kết quả đều chờ quân tới nơi
  } else typhu?.root.removeFromParent();
  lastPhase = s.phase;
}

/** Màn lật bài của thần bài: đèn tối, quạt thổi, từng lá lật chậm, xong mới tới tiền và bảng kết quả. */
function stage(game, { p, h, hand }) {
  const n = hand.count, t0 = Math.max(clock + .1, dealEnd);
  const lead = calm ? .2 : 1.1, step = calm ? .17 : Math.min(.85, 2.4 / Math.max(1, n - 1)), rate = calm ? 3.2 : .95;
  for (let i = 0; i < n; i++) {
    const c = cards.get(`${p.id}:${h}:${i}`);
    c.flipTo = 0; // bài mình đang ngửa trên tay cũng úp xuống rồi mới lật
    c.flipRate = rate;
    c.flipAt = t0 + lead + i * step;
    const lay = c.target; // chỗ nằm trên bàn
    c.target = (card) => {
      lay(card);
      if (drama?.id === p.id && !roam && clock >= drama.t0 && clock < drama.reveal + 1) showcase(card, i, n);
    };
  }
  const reveal = t0 + lead + (n - 1) * step + 1 / rate;
  drama = { id: p.id, t0, reveal, till: reveal + 2.6, good: grandHand(game, hand.cards), hushed: false, told: false };
  dealEnd = reveal + .8;
}
const ahead = new THREE.Vector3(), side = new THREE.Vector3();
/** Bài của thần bài được nhấc khỏi bàn, quay mặt về ống kính, đủ to để thấy từng lá ngửa. */
function showcase(c, i, n) {
  const d = 5, tall = 2 * d * Math.tan(camera.fov * Math.PI / 360), wide = tall * camera.aspect;
  const size = Math.min(.82 * wide / (n * CW * 1.08), .22 * tall / CH);
  camera.getWorldDirection(ahead);
  side.set(1, 0, 0).applyQuaternion(camera.quaternion);
  c.tp.copy(camera.position).addScaledVector(ahead, d).addScaledVector(side, (i - (n - 1) / 2) * CW * size * 1.08);
  c.tp.addScaledVector(side.set(0, 1, 0).applyQuaternion(camera.quaternion), .15 * tall); // nằm trên chỗ bài đang cầm
  c.tq.copy(camera.quaternion);
  c.ts = size;
}
const spot = new THREE.Vector3(), middle = new THREE.Vector3();
function updateDrama(dt) {
  const d = drama, seat = d && seats.get(d.id);
  if (seat && !d.hushed && clock >= d.t0) {
    d.hushed = true;
    seat.avatar?.blow(d.reveal - clock + .4);
    hooks.onGrand(d.id, 'hush', d.reveal - clock);
  }
  if (seat && !d.told && clock >= d.reveal) {
    d.told = true;
    if (d.good) { for (const [id, other] of seats) if (id !== d.id) other.avatar?.gape(); }
    else {
      seat.avatar?.choke();
      if (!isLens(d.id) && !faint(d.id) && !calm) bits.burst(headOf(d.id, vA), [0x4a2413, 0x6b3a1e, 0x2a140a], 30, { spread: 1.4, up: 1.6 });
    }
    hooks.onGrand(d.id, d.good ? 'good' : 'bad');
  }
  if (d && clock > d.till) drama = null;
  const on = !calm && seat && d.hushed && clock < d.reveal + .9 ? 1 : 0;
  if (!on && dim < .002) return;
  dim += (on - dim) * (1 - Math.exp(-dt * 5));
  if (dim < .002) dim = 0;
  if (seat) spot.copy(seat.walk == null ? polar(seat.angle, 3.2, 0) : polar(seat.a, seat.r, 0));
  sky.intensity = .75 - .55 * dim;
  scene.environmentIntensity = .22 - .15 * dim;
  lamp.angle = .62 - .34 * dim;
  lamp.target.position.lerpVectors(middle, spot, dim);
}

function newCard(p, h, i, wait) {
  const c = new Card();
  c.index = i; c.h = h;
  c.pos.y = .06 + (3 - Math.min(i, 3)) * .02;
  c.wait = wait;
  c.onLaunch = () => hooks.sound('deal');
  c.inHand = p.id === meId && !p.hands[h].shown;
  c.target = c.inHand ? handTarget(i, h) : tableTarget(p.id, i, h);
  cards.set(`${p.id}:${h}:${i}`, c);
  return c;
}

/** Vương miện cho người lời nhất, mây mưa cho người lỗ nhất. */
export function setTitles({ rich, broke }) {
  for (const [id, seat] of seats) {
    const title = id === rich ? 'rich' : id === broke ? 'broke' : null;
    if (seat.title !== title) seat.avatar?.setTitle(seat.title = title);
  }
}

/** Còn bao nhiêu giây nữa thì chia xong bài. */
export const dealLeft = () => Math.max(0, dealEnd - clock);
/** Người đang được nhập mà bài chưa ngửa hết: chữ trên nhãn của họ phải chờ. */
export const dramaId = () => (drama && !drama.told ? drama.id : null);

/** Tiền bay giữa chương và người chơi, nhân vật vui buồn theo kết quả. */
export function celebrate(s) {
  const hold = 1 + dealLeft();
  for (const p of s.players) {
    const seat = seats.get(p.id);
    if (seat && seat.punish !== p.punish) { seat.punishAt = clock + hold + 1; seat.nextPunish = p.punish; }
    if (!p.inRound) continue;
    seats.get(p.id)?.avatar?.react(Math.sign(p.delta), clock + hold);
    if (p.id === s.bankerId || !p.delta) continue;
    // có cái thì tiền qua lại với cái; tiến lên thì người thua góp giữa bàn, người thắng lấy về
    const other = s.bankerId ? polar(seats.get(s.bankerId)?.angle ?? 0, p.delta > 0 ? 1.6 : 3.1, .1) : new THREE.Vector3(0, .1, 0);
    const own = polar(seats.get(p.id).angle, p.delta > 0 ? 3.1 : 1.6, .1);
    notesFor(Math.abs(p.delta), 12).forEach((v, i) => {
      const m = noteMesh(v);
      m.visible = false;
      scene.add(m);
      flying.push({ m, a: p.delta > 0 ? other : own, b: p.delta > 0 ? own : other, t: -(hold / .6 + (p.delta > 0 ? .7 : 0) + i * .05) });
    });
  }
}

// ---------- chọc ghẹo ----------
const panOf = (id) => (id === meId ? 0 : Math.sin((seats.get(id)?.a ?? yaw) - yaw) * .7);
const isLens = (id) => id === meId && !roam; // đang ngồi thì mình là ống kính, không có nhân vật
const headOf = (id, out) => {
  if (isLens(id)) return camera.localToWorld(out.set(0, -.12, -1.3)); // trúng mình là bay thẳng vào màn hình
  const { a, r, y } = seats.get(id);
  return out.copy(polar(a, r - .25, y + 1.55));
};
/** Ném đồ từ người này sang người kia. panda: mặt gấu trúc hiện lúc trúng, máy chủ chọn sẵn. */
export function toss(from, to, kind, panda) {
  if (document.hidden || !seats.has(from) || !seats.has(to) || !HITS[kind]) return;
  const m = makeProp(kind), by = seats.get(from), windup = by.avatar ? RELEASE : 0; // mình đang ngồi thì không có tay để vung
  const a = isLens(from) ? polar(0, 3.3, .6) : polar(by.a, by.r - (by.r > SEAT_R + .5 ? 0 : .45), by.y + 1.35);
  by.watch = { id: to, till: clock + .75 };
  m.visible = false;
  m.scale.setScalar(1.5);
  scene.add(m);
  by.avatar?.toss(kind);
  tossed.push({ m, a, from, to, kind, panda, t: -windup / FLIGHT, spin: 7 + Math.random() * 6 });
}
/** Không có ai để nhắm: ném chơi ra trước mặt, món rơi xuống bàn hoặc xuống sàn. */
export function tossAhead(kind) {
  const by = seats.get(meId);
  if (document.hidden || !roam || !by?.avatar || !HITS[kind]) return;
  const land = new THREE.Vector3(roam.x - Math.sin(roam.yaw) * 5, 0, roam.z - Math.cos(roam.yaw) * 5);
  land.y = Math.hypot(land.x, land.z) < TABLE_R ? .15 : -.6;
  const m = makeProp(kind);
  m.visible = false;
  scene.add(m);
  by.watch = { spot: { a: Math.atan2(land.x, land.z), r: Math.hypot(land.x, land.z) }, till: clock + .75 };
  by.avatar.toss(kind);
  tossed.push({ m, a: new THREE.Vector3(), from: meId, land, kind, t: -RELEASE / FLIGHT, spin: 7 + Math.random() * 6 });
}
/** Ném hội đồng: món đồ to gấp ba rơi từ trên trời, sau khi cú ném cuối vừa trúng. */
export function gang(to, kind) {
  if (document.hidden || !seats.has(to) || !HITS[kind]) return;
  const m = makeProp(kind);
  m.visible = false;
  scene.add(m);
  tossed.push({ m, to, kind, giant: true, t: -1.1, spin: 2 });
}
const FLIGHT = .7; // giây bay từ tay tới mặt
function updateTossed(dt) {
  for (let i = tossed.length - 1; i >= 0; i--) {
    const f = tossed[i];
    f.t += dt / FLIGHT;
    if (!f.land && !seats.has(f.to)) { f.m.removeFromParent(); tossed.splice(i, 1); continue; }
    if (f.land) vA.copy(f.land); else headOf(f.to, vA);
    if (f.giant && f.t < 1) {
      if (f.t < 0) continue;
      if (!f.m.visible) { f.m.visible = true; hooks.sound('drop', panOf(f.to)); }
      f.m.position.copy(vA);
      f.m.position.y += (1 - f.t * f.t) * (isLens(f.to) ? 2.5 : 6);
      f.m.rotation.set(f.t * f.spin, f.t * 2, 0);
      f.m.scale.setScalar(isLens(f.to) ? 1.2 : faint(f.to) ? 1.5 : 4.5);
      continue;
    }
    if (f.t < 0) continue; // còn đang lấy đà, món nằm trong tay
    if (!f.giant && !f.m.visible) { // vừa rời tay
      f.m.visible = true;
      seats.get(f.from)?.avatar?.hand(f.a);
      hooks.sound('whoosh', seats.has(f.from) ? panOf(f.from) : 0);
    }
    if (f.t < 1) {
      f.m.position.lerpVectors(f.a, vA, f.t);
      f.m.position.y += Math.sin(f.t * Math.PI) * 1.5;
      f.m.rotation.set(f.t * f.spin, f.t * 3, 0);
      f.m.scale.setScalar(isLens(f.to) ? 1.5 - f.t * 1.1 : 1.5); // gần ống kính thì thu nhỏ cho khỏi che hết
      continue;
    }
    f.m.removeFromParent();
    tossed.splice(i, 1);
    const h = HITS[f.kind], soft = kindly(f.kind);
    if (!f.land && faint(f.to)) { hooks.sound(h.sound, panOf(f.to)); seats.get(f.to).avatar?.hit(soft ? .25 : 1, h.stain); continue; }
    if (f.land) { // không trúng ai
      if (!calm) bits.burst(vA, h.bits, 18, { spread: 1.4, up: 1.6 });
      hooks.sound(h.sound, 0);
      continue;
    }
    if (!isLens(f.to) && !calm) bits.burst(vA, h.bits, f.giant ? 90 : 26, { spread: f.giant ? 3 : 1.7, up: f.giant ? 3.5 : 2 });
    if (f.to === meId && !soft) shake(.6);
    seats.get(f.to).avatar?.hit(soft ? .25 : 1, h.stain);
    hooks.sound(h.sound, panOf(f.to));
    if (f.giant) { slam(); shake(1.4); hooks.sound('slam'); seats.get(f.to).avatar?.crush(); }
    hooks.onHit(f.to, h, f.giant, f.panda);
  }
}
const blows = []; // cú đá đang vung, chưa chạm
/** Đá: to = null là đá hụt. */
export function kick(from, to, panda) {
  const by = seats.get(from);
  if (document.hidden || !by?.avatar) return;
  by.avatar.kick();
  hooks.sound('whoosh', panOf(from));
  if (!seats.has(to)) return;
  by.watch = { id: to, till: clock + .5 };
  blows.push({ from, to, panda, at: clock + .17 });
}
function updateBlows() {
  while (blows.length && clock >= blows[0].at) {
    const { from, to, panda } = blows.shift(), by = seats.get(from), seat = seats.get(to);
    if (!by || !seat) continue;
    const dir = polar(seat.a, seat.r).sub(polar(by.a, by.r)).normalize();
    if (!isLens(to) && !faint(to) && !calm) bits.burst(headOf(to, vA), [0xffc94f, 0xffffff, 0xff5a3c], 24, { spread: 1.8, up: 2.2 });
    if (to === meId) {
      shake(.8);
      if (roam) { inspect(null); roam.px = dir.x * 9; roam.pz = dir.z * 9; }
    }
    dir.applyAxisAngle(Y, -seat.face);
    seat.avatar?.knock(dir.x, dir.z);
    hooks.sound('kick', panOf(to));
    if (!faint(to)) hooks.onHit(to, { word: 'Bốp!' }, false, panda);
  }
}
const zaps = []; // cú chích đang diễn ra
let stunned = 0, crackleAt = 0;
let closeUp = null; // { to, till }: mình vừa chích trúng ai, ống kính lách sang bên để khỏi bị lưng mình che
/** Chích điện: to = null là chích hụt, chỉ tóe tia ở đầu súng. */
export function zap(from, to, panda) {
  const by = seats.get(from);
  if (document.hidden || !by?.avatar) return;
  const hit = seats.has(to);
  by.avatar.zap(hit);
  if (hit) by.watch = { id: to, till: clock + DRAW + SHOCK };
  if (hit && from === meId) closeUp = { to, till: clock + DRAW + SHOCK + 1 };
  zaps.push({ from, to: hit ? to : null, panda, at: clock + DRAW, till: clock + DRAW + (hit ? SHOCK : .35), live: false });
}
const vC = new THREE.Vector3(), vD = new THREE.Vector3();
/** Một điểm bất kỳ quanh người seat. */
const around = (seat, out) => {
  const a = Math.random() * Math.PI * 2;
  return out.copy(polar(seat.a, seat.r, seat.y + .3 + Math.random() * 1.9)).add(polar(a, .58));
};
function updateZaps() {
  for (let i = zaps.length - 1; i >= 0; i--) {
    const f = zaps[i];
    if (clock >= f.till || !seats.get(f.from)?.avatar || (f.to && !seats.has(f.to))) { zaps.splice(i, 1); continue; }
    if (f.live || clock < f.at) continue;
    f.live = true;
    hooks.sound(f.to ? 'zap' : 'spark', panOf(f.to ?? f.from));
    if (!f.to) continue;
    seats.get(f.to).avatar?.shock();
    if (!isLens(f.to) && !faint(f.to) && !calm) bits.burst(headOf(f.to, vA), [0xffffff, 0x8fd0ff, 0xffe27a], 26, { spread: 2, up: 2.4 });
    if (f.to === meId) {
      shake(1);
      if (roam) { inspect(null); if (clock > stunned + 3) stunned = clock + SHOCK; } // bị chích liên tục cũng còn đường chạy
    }
    if (!faint(f.to)) hooks.onHit(f.to, { word: 'Rẹt rẹt!', zap: true }, false, f.panda);
  }
  if (clock < crackleAt && zaps.length) return; // tia đổi hình theo nhịp, không phải từng khung hình
  crackleAt = clock + (calm ? .3 : .05);
  arcs.clear();
  for (const f of zaps) {
    if (!f.live || faint(f.to) || faint(f.from)) continue;
    const gun = seats.get(f.from).avatar.muzzle(vA), q = seats.get(f.to);
    if (!q) { // hụt: vài tia ngắn ở đầu súng
      for (let k = 0; k < 3; k++) arcs.line(gun, vC.copy(gun).add(vD.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(.7)), 4, .16, .8);
      continue;
    }
    if (isLens(f.to)) camera.localToWorld(vB.set(0, -.5, -1.9)); else vB.copy(polar(q.a, q.r, q.y + 1.05));
    const jag = .25 + gun.distanceTo(vB) * .16;
    arcs.line(gun, vB, 9, jag, 1.3);
    arcs.line(gun, vB, 7, jag * 1.7, .7);
    if (!isLens(f.to)) for (let k = 0; k < 6; k++) arcs.line(around(q, vC), around(q, vD), 5, .5, .7);
  }
  arcs.show();
}
export function shake(power = 1) { if (!calm) shaking = Math.max(shaking, power); }
/** Đập bàn: bài nảy lên, màn hình rung. */
export function slam() { if (!calm) hop = 1; shake(.8); }
export function confetti(n) {
  if (!calm) bits.burst(new THREE.Vector3(0, 5, 0), [0xe2ab48, 0xd8321f, 0x8fdc9a, 0xf6ead0, 0x6fbccf, 0xf58ba2], n, { spread: 2.4, up: 1.5, fall: 3, life: 3, wide: 3 });
}
export function emote(id, kind) { seats.get(id)?.avatar?.emote(kind); }
export function talk(id, laugh) { seats.get(id)?.avatar?.talk(laugh); }
/** Ảnh nhỏ của món đồ cho nút bấm: vẽ bằng chính mô hình 3D. */
export function thumbs(kinds, size = 112) {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 10), old = renderer.getPixelRatio();
  s.add(new THREE.HemisphereLight(0xffffff, 0x886644, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(1, 2, 2);
  s.add(sun);
  s.background = new THREE.Color(0x12313a);
  cam.position.set(0, .45, 1.55); cam.lookAt(0, 0, 0);
  renderer.setPixelRatio(1); renderer.setSize(size, size, false);
  const out = kinds.map((k) => {
    const m = makeProp(k), c = document.createElement('canvas');
    m.rotation.set(k === 'dep' ? .5 : .1, k === 'dep' ? .7 : -.3, k === 'hoa' ? -.5 : 0);
    if (k === 'hoa') m.position.y = .08;
    s.add(m); renderer.render(s, cam); s.remove(m);
    c.width = c.height = size;
    c.getContext('2d').drawImage(canvas, 0, 0);
    return c;
  });
  renderer.setPixelRatio(old); resize();
  return out;
}

// ---------- nặn bài ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane();
let drag = null;
let pan = null; // đang vuốt để đi dạo
function pointOnCard(e, c) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(ndc, camera);
  c.group.updateMatrixWorld();
  plane.setFromNormalAndCoplanarPoint(vA.set(0, 0, 1).applyQuaternion(c.group.quaternion), c.group.position);
  const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
  return hit && c.group.worldToLocal(hit);
}
const peelable = (c) => c.inHand && game !== 'tienlen' && c.h === focus && !c.peeled && c.wait <= 0 && c.front.visible;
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
  const done = [];
  for (const k of cards.values()) if (k.peeled) done[k.h] = (done[k.h] || 0) + 1;
  hooks.onPeel(done);
}
export function peelAll() { for (const c of cards.values()) if (c.inHand && c.h === focus) peel(c); }
/** Lá bài tiến lên dưới ngón tay, lá nằm trên được ưu tiên. */
function pickFlat(e) {
  if (mode !== 'game' || game !== 'tienlen') return null;
  const mine = [...cards.values()].filter((c) => c.inHand && c.wait <= 0).sort((a, b) => b.index - a.index);
  return mine.find((c) => { const p = pointOnCard(e, c); return p && Math.abs(p.x) < CW / 2 && Math.abs(p.y) < CH / 2; });
}

/** Nhân vật dưới ngón tay. */
function pickHead(e) {
  if (mode !== 'game') return null;
  let best = null, near = 1;
  eachHead((id, x, y, low) => {
    if (id === meId) return;
    // khoảng cách tới trục thân, tính theo cỡ nhân vật trên màn hình
    const d = Math.hypot(e.clientX - x, e.clientY - Math.min(low, Math.max(y, e.clientY))) / Math.max(34, (low - y) * .42);
    if (d < near) { near = d; best = id; }
  });
  return best;
}
canvas.addEventListener('pointerdown', (e) => {
  const flat = pickFlat(e);
  if (flat) return hooks.onTap(flat.card);
  const hit = pick(e);
  if (roam) { // chạm là ném, kéo là xoay góc nhìn: phân biệt lúc nhấc tay
    if (!pan) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId); }
    return;
  }
  if (!hit && !drag) { const id = pickHead(e); if (id) hooks.onPoke(id); }
  if (!hit || drag) return;
  drag = { ...hit, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (pan) {
    if (e.pointerId !== pan.id || !roam) return;
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
    if (!pan.moved && Math.hypot(dx, dy) < 8) return;
    Object.assign(pan, { x: e.clientX, y: e.clientY, moved: true });
    canvas.style.cursor = 'grabbing';
    const by = dx / Math.min(innerWidth, 700) * 2.6;
    if (roam.at) roam.turn = Math.max(-1.3, Math.min(1.3, roam.turn - by));
    else roam.yaw -= by;
    roam.tilt = Math.max(0, Math.min(1, roam.tilt + dy / innerHeight * 1.6));
    return;
  }
  if (!drag) { canvas.style.cursor = pick(e) ? 'grab' : pickFlat(e) || pickHead(e) ? 'pointer' : ''; return; }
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
  if (pan && e.pointerId === pan.id) {
    const tap = !pan.moved && e.type === 'pointerup';
    pan = null;
    canvas.style.cursor = '';
    if (tap && roam) { const id = pickHead(e); if (id) hooks.onPoke(id); else inspect(null); } // chạm ai là ném người đó, chân vẫn đi
    return;
  }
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
    if (!seat.avatar || faint(id)) continue;
    vA.copy(seat.avatar.root.position);
    vA.y += .3;
    if (vB.copy(vA).applyMatrix4(camera.matrixWorldInverse).z > -1.2) continue; // sau lưng hoặc sát ống kính
    const low = (.5 - vB.copy(vA).project(camera).y * .5) * innerHeight;
    vA.y += seat.avatar.top * seat.avatar.root.scale.y - .3;
    vA.project(camera);
    fn(id, (vA.x * .5 + .5) * innerWidth, (.5 - vA.y * .5) * innerHeight, low);
  }
}

/** Mép trên (pixel màn hình) của những lá đang cầm có phần nằm bên trái vạch x; không có lá nào thì là đáy màn hình. */
export function handTop(x) {
  let top = innerHeight;
  for (const c of cards.values()) {
    if (!c.inHand || c.wait > 0 || (game !== 'tienlen' && c.h !== focus)) continue;
    vA.copy(c.tp).applyMatrix4(camera.matrixWorldInverse); // chỗ lá bài sẽ nằm, không phải chỗ đang bay
    vA.x -= CW * c.ts / 2; vA.y += CH * c.ts / 2;
    vA.applyMatrix4(camera.projectionMatrix);
    if ((vA.x * .5 + .5) * innerWidth < x) top = Math.min(top, (.5 - vA.y * .5) * innerHeight);
  }
  return top;
}

/** Khung màn hình của từng cụm bài đang ngửa (bài mình, bài từng người, bộ vừa đánh), để chữ và hình bật lên biết mà né. */
export function faceUp() {
  const groups = {};
  for (const [key, c] of cards) {
    if (c.old || (c.flipTo !== 1 && !c.flipAt && !c.inHand)) continue;
    c.target?.(c); // chỗ lá bài sẽ nằm, không phải chỗ đang bay
    const g = groups[key.slice(0, key.lastIndexOf(':'))] ??= { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      vA.set(sx * CW * c.ts / 2, sy * CH * c.ts / 2, 0).applyQuaternion(c.tq).add(c.tp).project(camera);
      const x = (vA.x * .5 + .5) * innerWidth, y = (.5 - vA.y * .5) * innerHeight;
      g.x0 = Math.min(g.x0, x); g.x1 = Math.max(g.x1, x); g.y0 = Math.min(g.y0, y); g.y1 = Math.max(g.y1, y);
    }
  }
  const list = Object.values(groups);
  for (const [x0, y0, z0, x1, y1, z1, weight] of [...(baucua?.root.parent ? baucua.solid() : []), ...(typhu?.root.parent ? typhu.solid() : [])]) {
    const g = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, weight };
    for (const cx of [x0, x1]) for (const cy of [y0, y1]) for (const cz of [z0, z1]) {
      vA.set(cx, cy, cz).project(camera);
      const x = (vA.x * .5 + .5) * innerWidth, y = (.5 - vA.y * .5) * innerHeight;
      g.x0 = Math.min(g.x0, x); g.x1 = Math.max(g.x1, x); g.y0 = Math.min(g.y0, y); g.y1 = Math.max(g.y1, y);
    }
    list.push(g);
  }
  return list;
}

const dummy = new THREE.Object3D();
let last = performance.now();
let slow = 0;
/** Có lớp khác che kín màn hình thì nghỉ vẽ cho đỡ tốn máy; đồng hồ cảnh vẫn chạy. */
let paused = false;
export const pause = (on) => { paused = on; };

export function start(onFrame) {
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(.25, (now - last) / 1000);
    last = now;
    clock += dt;
    if (paused) return;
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
      const far = Math.min(2.6, Math.max(1, (wide ? 1.52 : 1.16) / camera.aspect)) * (game === 'typhu' ? .82 : 1); // quán xá nhỏ: ghé sát thêm
      const top = game === 'baucua' ? 1 : game === 'typhu' ? 1.35 : 0; // chiếu bầu cua, bàn cờ nằm phẳng: nhìn từ cao hơn cho rõ
      const above = Math.max(top, wide ? 0 : (1 - tight) * 3); // màn dọc đông người: nhìn từ cao hơn cho hai bên giãn ra
      // về ghế thì đi vòng theo chiều gần hơn, không bay ngang qua bàn
      if (roam) { stepRoam(dt); yaw = roam.yaw; } else yaw = Math.abs(yaw) < .001 ? 0 : yaw - Math.sign(yaw) * Math.min(Math.abs(yaw) * (1 - Math.exp(-dt * 7)), dt * 4);
      const who = roam?.at && seats.get(roam.at);
      ride += ((driving() && !who ? 1 : 0) - ride) * (1 - Math.exp(-dt * 5));
      camTo.set(mouse.x * .7, (6.7 + above * 1.9) * far + mouse.y * -.4, (8 - above * 2.3) * far);
      scene.fog.near = 10 * far + 6; scene.fog.far = 10 * far + 32;
      lookTo.set(0, wide ? .55 : -.6, wide ? .1 : 1);
      if (who) { // đứng phía trong bàn nhìn thẳng vào mặt người được soi
        const a = who.face + roam.turn, d = wide ? 3.7 : 4.9;
        lookTo.copy(polar(who.a, who.r, wide ? .25 : -.15));
        camTo.copy(lookTo).add(polar(a, -d, .5 + roam.tilt * 2.4));
      } else if (roam && closeUp && clock < closeUp.till && seats.has(closeUp.to) && !roam.right && !roam.ahead) { // bấm đi là về góc nhìn cũ
        const q = seats.get(closeUp.to), at = polar(q.a, q.r, Math.max(q.y, seats.get(meId).y)), away = Math.atan2(roam.x - at.x, roam.z - at.z);
        lookTo.set((roam.x + at.x) / 2, at.y + (wide ? .55 : .1), (roam.z + at.z) / 2);
        camTo.copy(lookTo).add(polar(away + 1.05, wide ? 5.6 : 8, 2.3));
      } else if (roam && seats.get(meId)?.jail) { // trong chuồng: nhìn từ trên cao xuống, khỏi vướng biển và song
        const d = wide ? 11 : 15.5, up = .95 + roam.tilt * .4;
        lookTo.set(CELL[0], wide ? -.2 : -.9, CELL[1]);
        camTo.copy(lookTo).add(polar(yaw, Math.cos(up) * d, Math.sin(up) * d));
      } else if (roam) { // theo sau lưng nhân vật của mình; lái xe thì lùi xa và cao hơn chút
        const d = (wide ? 7.8 : 10.5) + ride * (wide ? 1.6 : .8), up = .16 + roam.tilt * .95 + ride * .06;
        lookTo.set(roam.x, roam.top ? 1.05 : .3, roam.z).add(polar(yaw, wide ? -2 : -1.2));
        camTo.copy(lookTo).add(polar(yaw, Math.cos(up) * d, Math.sin(up) * d));
        // xe thấp hơn người: chúc điểm nhìn xuống cho xe nằm trên hàng nút, ống kính giữ nguyên độ cao
        lookTo.y -= ride * (wide ? (innerHeight < 480 ? 2.9 : 1.9) : 1); // điện thoại nằm ngang: nút chiếm nửa màn, chúc thêm
      }
      if (yaw && !roam) { camTo.applyAxisAngle(Y, yaw); lookTo.applyAxisAngle(Y, yaw); }
    }
    // xe chạy nhanh thì ống kính phải bám sát; còn đang ở xa (vừa thôi soi) thì về từ tốn như đi bộ
    const tail = driving() ? ride * Math.max(0, 1 - camera.position.distanceTo(camTo) / 3) : 0;
    const k = 1 - Math.exp(-dt * (roam && !roam.at ? 7 + tail * 9 : 3));
    camera.position.lerp(camTo, k);
    look.lerp(lookTo, k);
    camera.lookAt(look);
    hop = Math.max(0, hop - dt * 1.6);
    shaking = Math.max(0, shaking - dt * 1.8);
    if (shaking > 0) { camera.rotation.z += Math.sin(clock * 55) * shaking * .022; camera.rotation.x += Math.sin(clock * 47) * shaking * .014; }
    camera.updateMatrixWorld();

    let shaded = 0;
    for (const [id, seat] of seats) {
      if (seat.punishAt && clock > seat.punishAt) punish(id, seat, seat.nextPunish);
      seat.angle += (seat.to - seat.angle) * (1 - Math.exp(-dt * 5));
      seat.stack.scale.setScalar(tight);
      seat.stack.position.copy(polar(seat.angle, seat.counts.length > 1 ? 1.15 : 1.55));
      if (seat.avatar) {
        moveSeat(id, seat, dt);
        seat.avatar.root.position.copy(polar(seat.a, seat.r, seat.y));
        seat.avatar.root.rotation.y = seat.face;
        if (id === meId) seat.avatar.root.visible = !roam.at; // đang soi thì đừng đứng chắn
        seat.avatar.root.scale.setScalar(.5 + tight / 2);
        seat.avatar.fade(faint(id));
        seat.avatar.update(clock);
        if (seat.avatar.root.visible && !faint(id) && shaded < shades.instanceMatrix.count) {
          const air = Math.max(0, seat.y - (seat.top ? 0 : seat.penned ? FLOOR + .23 : FLOOR)); // nhảy càng cao bóng càng nhỏ
          dummy.position.set(seat.avatar.root.position.x, seat.r < TABLE_R ? .02 : seat.penned ? -1.36 : -1.565, seat.avatar.root.position.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1 / (1 + air * .7));
          dummy.updateMatrix();
          shades.setMatrixAt(shaded++, dummy.matrix);
        }
      }
    }
    shades.count = shaded;
    shades.instanceMatrix.needsUpdate = true;
    const near = mode === 'game' && (roam || yaw) ? Math.hypot(camera.position.x, camera.position.z) : 0; // ống kính đang đi vòng quanh thì cách tâm bàn chừng này
    // chỗ cần thấy rõ: mình, hoặc người đang soi; trong chuồng thì thôi
    const eye = !roam || seats.get(meId)?.jail ? null : roam.at ? seats.get(roam.at) && polar(seats.get(roam.at).a, seats.get(roam.at).r) : polar(Math.atan2(roam.x, roam.z), Math.hypot(roam.x, roam.z));
    corners?.update(dt, clock, seats, camera, near, eye);
    const boss = seats.get(marker.userData.id);
    if (boss) {
      markerTo.copy(polar(boss.angle, game === 'tienlen' || game === 'baucua' ? 3.08 : 1.55, .03));
      marker.position.lerp(markerTo, 1 - Math.exp(-dt * 5));
    }
    updateDrama(dt);
    for (const c of cards.values()) c.update(dt);
    for (const t of lobbyToys) t.update();
    for (const c of leaving) { c.update(dt); if (clock > c.dieAt) { c.dispose(); leaving.delete(c); } }

    if (baucua?.root.parent) baucua.update(clock, camera);
    if (typhu?.root.parent) typhu.update(clock);
    updateAim();
    updateBlows();
    updateZaps();
    updateTossed(dt);
    bits.update(dt, clock);
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt / .6;
      if (f.t >= 1) { f.m.removeFromParent(); flying.splice(i, 1); hooks.sound('chip'); continue; }
      f.m.visible = f.t > 0;
      if (f.t > 0) { f.m.position.lerpVectors(f.a, f.b, f.t); f.m.position.y += Math.sin(f.t * Math.PI) * .9; f.m.rotation.set(Math.sin(f.t * Math.PI) * .9, f.t * 5, 0); }
    }
    decor.update(clock, camera, near);
    lanterns.forEach((l, i) => {
      if (!calm) l.rotation.z = Math.sin(clock * .8 + i) * .05;
      // đi dạo ngang qua đèn lồng thì đèn thu lại cho khỏi che bàn
      const inWay = near && (l.position.x * camera.position.x + l.position.z * camera.position.z) / near > 2;
      l.scale.setScalar(l.scale.x + ((inWay ? .001 : l.userData.size) - l.scale.x) * (1 - Math.exp(-dt * 6)));
    });
    petalData.forEach((p, i) => {
      p.y -= p.v * dt;
      if (p.y < -1.5) p.y = 9;
      dummy.scale.setScalar(1);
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

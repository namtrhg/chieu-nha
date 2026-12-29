// Bầu cua: sáu hình vẽ, tấm chiếu sáu ô, bát đĩa và ba xúc xắc.
import * as THREE from 'three';
import { FACES } from '/shared/baucua.js';

// ---------- sáu hình ----------
const INK = '#2a120c';
const eye = (x, y, r, look = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke-width="2"/><circle cx="${x + look}" cy="${y + 1.5}" r="${r * .45}" fill="${INK}" stroke="none"/>`;
const eyes = (x1, x2, y, r = 7) => eye(x1, y, r) + eye(x2, y, r, -1.5); // hơi lé cho ngộ
const ART = [
  // Nai
  `<path d="M38 34C30 26 26 16 27 7M31 20 18 15M34 28 19 28M62 34C70 26 74 16 73 7M69 20 82 15M66 28 81 28" fill="none" stroke="#7a4a21" stroke-width="6"/>
   <path d="M31 44C16 34 9 38 8 45c4 10 14 12 24 8zM69 44c15-10 22-6 23 1-4 10-14 12-24 8z" fill="#c9853f"/>
   <path d="M50 28c17 0 23 12 21 26-2 12-7 18-8 26-1 9-6 14-13 14s-12-5-13-14c-1-8-6-14-8-26-2-14 4-26 21-26z" fill="#c9853f"/>
   <path d="M50 66c9 0 13 6 12 14-1 9-5 13-12 13s-11-4-12-13c-1-8 3-14 12-14z" fill="#f7e2bd" stroke="none"/>
   <path d="M43 72q7-5 14 0-1 8-7 8t-7-8z" fill="${INK}"/><path d="M44 86q6 4 12 0" fill="none"/>
   <circle cx="50" cy="37" r="2.6" fill="#f7e2bd" stroke="none"/><circle cx="43" cy="41" r="2" fill="#f7e2bd" stroke="none"/><circle cx="57" cy="41" r="2" fill="#f7e2bd" stroke="none"/>${eyes(39, 61, 54)}`,
  // Bầu
  `<path d="M50 16C49 9 54 5 60 5" fill="none" stroke="#4c7a2b" stroke-width="6"/><path d="M58 9c8-7 20-5 25 3-8 6-19 6-25-3z" fill="#6fae3b"/>
   <path d="M50 14c12 0 18 8 17 18-1 8-5 10-4 15 1 4 18 10 18 27 0 14-13 21-31 21s-31-7-31-21c0-17 17-23 18-27 1-5-3-7-4-15-1-10 5-18 17-18z" fill="#9ccc4c"/>
   <path d="M29 72c1-9 7-13 11-16M40 24c1-3 3-4 5-5" fill="none" stroke="#e4f5b0" stroke-width="5"/>
   <path d="M36 46q14 7 28 0l1 7q-15 7-30 0z" fill="#d6362a"/><path d="M62 50l12 7-3 9-11-11z" fill="#d6362a"/>${eyes(41, 59, 70)}<path d="M43 82q7 7 14 0" fill="none"/>`,
  // Gà
  `<path d="M24 60C8 52 4 32 12 18c6 4 8 8 9 12 2-6 6-9 11-10 0 12 2 20 8 28z" fill="#2f7d5b"/>
   <path d="M58 24c-4-10 4-14 7-8 2-8 11-7 11 1 6-3 10 4 5 10l-6 6-14-2z" fill="#d6362a"/>
   <path d="M58 30c8-8 24-5 25 8 1 8-3 13-4 22-2 17-14 25-28 25-17 0-28-10-28-25 0-6 2-9 4-12 8 6 18 5 24-2 4-5 3-11 7-16z" fill="#f29a2e"/>
   <path d="M83 36l13 5-13 7z" fill="#ffd34d"/><path d="M80 48c6 3 5 12 0 13-4-2-5-9 0-13z" fill="#d6362a"/>
   <path d="M34 60c8-4 18-2 24 4-4 9-18 11-24-4z" fill="#c96a14"/><path d="M44 85v9m-6 1h11M58 84v10m-5 1h11" fill="none" stroke="#e0a11b" stroke-width="4"/>${eye(70, 38, 6)}`,
  // Cá
  `<path d="M28 50C16 34 8 30 5 32c3 8 5 13 5 19S8 64 5 71c4 2 14-4 23-18z" fill="#e0571f"/><path d="M44 28c4-12 18-16 28-11-3 5-5 8-5 13zM48 74c2 9 11 13 19 11-2-4-3-7-2-12z" fill="#e0571f"/>
   <path d="M24 51c8-17 22-26 40-26 17 0 29 12 32 25-3 14-15 27-32 27-18 0-32-9-40-26z" fill="#ff8a3c"/>
   <path d="M38 40q8 5 0 11M38 55q8 5 0 11M50 35q8 6 0 13M50 51q8 6 0 13" fill="none" stroke="#ffd0a0" stroke-width="4"/><path d="M66 30q-9 21 1 43" fill="none"/>
   ${eye(80, 45, 8)}<path d="M93 57q-7 1-9 7" fill="none"/>`,
  // Cua
  `<path d="M26 62 10 68M28 72 14 82M74 62l16 6M72 72l14 10" fill="none" stroke="#b9271b" stroke-width="6"/>
   <path d="M28 54 16 42M72 54l12-12" fill="none" stroke="#b9271b" stroke-width="7"/>
   <path d="M18 44C4 40 3 20 16 12l3 13 10-8c5 13 0 25-11 27zM82 44c14-4 15-24 2-32l-3 13-10-8c-5 13 0 25 11 27z" fill="#ef4a36"/>
   <path d="M41 46V32M59 46V32" fill="none" stroke-width="4"/><path d="M50 42c21 0 30 10 30 22S67 88 50 88 20 76 20 64s9-22 30-22z" fill="#ef4a36"/>
   <path d="M30 60c2-6 7-9 13-10" fill="none" stroke="#ffb3a3" stroke-width="5"/>${eyes(41, 59, 30, 8)}<path d="M39 71q11 10 22 0" fill="none"/>`,
  // Tôm
  `<path d="M72 26C82 12 90 10 95 12M70 24C72 10 78 5 84 4" fill="none" stroke="#b8431f" stroke-width="3"/>
   <path d="M34 88c-9 8-20 8-24 2 3-3 5-5 6-8-4-1-7-4-8-9 8-2 18 1 25 8z" fill="#e0571f"/>
   <path d="M82 32c-6-14-28-18-45-8C18 35 13 58 26 82l12-5c-3-9-2-17 4-21 5 4 13 3 18-1 11-2 22-10 22-23z" fill="#ff9d7a"/>
   <path d="M38 24q4 14 9 19M23 40q11 5 19 11M18 60q11-1 21 2" fill="none"/><path d="M46 56l2 11M55 57l5 10M64 53l8 9" fill="none" stroke="#b8431f" stroke-width="4"/>
   ${eye(69, 33, 7)}<path d="M66 46q7 0 10-4" fill="none"/>`,
];
const svg = (i) => `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 100 100"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${ART[i]}</g></svg>`;
export const faceUrl = (i) => `data:image/svg+xml,${encodeURIComponent(svg(i))}`;

const TINT = ['#f6e3bd', '#e3efc4', '#fbe0b0', '#cfe8ea', '#f9d3c6', '#f7dccb'];
let drawings = null;
const loadFaces = () => (drawings ??= Promise.all(FACES.map(async (_, i) => { const img = new Image(); img.src = faceUrl(i); await img.decode(); return img; })));
/** Vải canvas trống trước, hình tải xong mới tô vào. */
function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  Promise.all([loadFaces(), document.fonts.load('700 80px Phudu', 'Bầu Gà Tôm').catch(() => {})]).then(([faces]) => { draw(c.getContext('2d'), faces); map.needsUpdate = true; });
  return map;
}

// ---------- bàn chơi ----------
const W = 4.5, D = 3, MAT_Z = .72, CW = W / 3, CD = D / 2; // tấm chiếu và từng ô
const BOWL_Z = -1.78, SHAKE = 1.5, SIZE = .34;
const OPEN = { lift: .15, hop: .75, end: 1.7 }; // giây kể từ lúc mở bát
const cell = (face) => [(face % 3 - 1) * CW, MAT_Z + (face < 3 ? -.5 : .5) * CD];
const clamp = (x) => Math.min(1, Math.max(0, x)), ease = (x) => 1 - (1 - clamp(x)) ** 3;

/** notes(tiền, tối đa): các tờ tiền xếp chồng. angleOf(id): chỗ ngồi của một người. */
export function makeBauCua({ notes, angleOf, sound, calm }) {
  const root = new THREE.Group();
  const mesh = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  const matMap = painted(1536, 1024, (g, faces) => {
    g.fillStyle = '#7d1c15'; g.fillRect(0, 0, 1536, 1024);
    faces.forEach((img, i) => {
      const x = (i % 3) * 512, y = i < 3 ? 0 : 512;
      g.fillStyle = TINT[i]; g.strokeStyle = '#d9a03f'; g.lineWidth = 8;
      g.beginPath(); g.roundRect(x + 18, y + 18, 476, 476, 34); g.fill(); g.stroke();
      g.drawImage(img, x + 86, y + 30, 340, 340);
      g.fillStyle = INK; g.textAlign = 'center'; g.font = '700 108px Phudu, "Be Vietnam Pro", sans-serif';
      g.fillText(FACES[i].toUpperCase(), x + 256, y + 468);
    });
  });
  const mat = new THREE.MeshStandardMaterial({ map: matMap, roughness: .85 });
  mat.emissiveMap = matMap; mat.emissive.set(0xffffff); mat.emissiveIntensity = .16;
  const cloth = mesh(new THREE.PlaneGeometry(W, D), mat);
  cloth.rotation.x = -Math.PI / 2; cloth.position.set(0, .012, MAT_Z); cloth.castShadow = false;
  // ô trúng sáng vàng, ô trật tối đi
  const covers = FACES.map((_, i) => {
    const m = mesh(new THREE.PlaneGeometry(CW * .94, CD * .94), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    const [x, z] = cell(i);
    m.rotation.x = -Math.PI / 2; m.position.set(x, .02, z); m.castShadow = m.receiveShadow = false;
    return m;
  });
  const money = new THREE.Group();
  root.add(money);

  const china = new THREE.MeshPhysicalMaterial({ color: 0xf3f1e8, roughness: .25, clearcoat: .7, side: THREE.DoubleSide });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2b5c9c, roughness: .4 });
  const set = new THREE.Group(), bowl = new THREE.Group();
  root.add(set); set.add(bowl); set.position.set(0, 0, BOWL_Z);
  mesh(new THREE.CylinderGeometry(.92, .7, .06, 48), china, set).position.y = .035;
  const ring = (r, y, parent) => { const t = mesh(new THREE.TorusGeometry(r, .02, 8, 48), blue, parent); t.rotation.x = Math.PI / 2; t.position.y = y; };
  ring(.88, .068, set);
  mesh(new THREE.SphereGeometry(.7, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), china, bowl).scale.y = .92;
  mesh(new THREE.CylinderGeometry(.3, .26, .1, 32), china, bowl).position.y = .66;
  ring(.69, .1, bowl); ring(.6, .34, bowl);

  const faceMats = FACES.map((_, i) => {
    const map = painted(256, 256, (g, faces) => {
      g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = '#b3261b'; g.lineWidth = 12; g.beginPath(); g.roundRect(12, 12, 232, 232, 30); g.stroke();
      g.drawImage(faces[i], 32, 32, 192, 192);
    });
    const m = new THREE.MeshStandardMaterial({ map, roughness: .5 });
    m.emissiveMap = map; m.emissive.set(0xffffff); m.emissiveIntensity = .25;
    return m;
  });
  const cube = new THREE.BoxGeometry(SIZE, SIZE, SIZE);
  const dice = [0, 1, 2].map(() => { const d = mesh(cube, faceMats); d.visible = false; return d; });
  const spots = [[-.26, .15], [.25, .18], [0, -.24]];

  let shakeAt = -99, openAt = null, hits = null, clock = 0, laid = '', phase = null, round = null;
  const layMoney = (s) => {
    const key = JSON.stringify(s.players.map((p) => [p.id, p.bets, angleOf(p.id)]));
    if (key === laid) return;
    laid = key;
    money.clear();
    for (const p of s.players) p.bets?.forEach((bet, face) => {
      if (!bet) return;
      const [x, z] = cell(face), a = angleOf(p.id), pile = new THREE.Group();
      notes(bet, 4).forEach((m, i) => { m.position.y = .012 + i * .014; m.rotation.y = Math.sin(i * 5 + a) * .25; pile.add(m); });
      pile.position.set(x + Math.sin(a) * .45, .015, z + Math.cos(a) * .42);
      pile.scale.setScalar(.85);
      pile.userData.face = face;
      money.add(pile);
    });
  };

  return {
    root,
    /** Trả số giây trang cần để diễn cảnh mở bát. */
    sync(s, now) {
      clock = now;
      const fresh = phase !== s.phase || round !== s.round, watched = phase !== null && round === s.round;
      phase = s.phase; round = s.round;
      layMoney(s);
      if (!fresh) return 0;
      if (s.phase === 'shake') { shakeAt = watched ? clock : -99; if (watched) sound('rattle'); }
      if (s.phase !== 'result' || !s.dice) { openAt = hits = null; return 0; }
      hits = s.dice;
      openAt = watched ? clock : clock - 9; // vào giữa chừng thì thấy luôn kết quả
      dice.forEach((d, i) => { // mặt vừa ra nằm trên, năm mặt kia xếp quanh
        const rest = FACES.map((_, f) => f).filter((f) => f !== hits[i]);
        rest.splice(2, 0, hits[i]);
        d.material = rest.map((f) => faceMats[f]);
      });
      if (watched) { sound('clink'); setTimeout(() => sound('boing'), OPEN.hop * 1000); }
      return watched ? OPEN.end : 0;
    },
    /** Hộp quanh ba xúc xắc và chiếu, để chữ với hình bật lên né ra: [x0, y0, z0, x1, y1, z1, mức cần né]. */
    solid: () => [
      ...(openAt === null ? [] : [[-1.6, .1, BOWL_Z - .4, 1.4, .95, BOWL_Z + .5, 4]]),
      [-W / 2, 0, MAT_Z - D / 2, W / 2, 0, MAT_Z + D / 2, 1],
    ],
    update(now, camera) {
      clock = now;
      const t = clock - shakeAt, going = !calm && t < SHAKE ? Math.sin((t / SHAKE) * Math.PI) : 0;
      set.position.set(Math.sin(clock * 47) * .1 * going, .5 * going, BOWL_Z + Math.cos(clock * 39) * .08 * going);
      set.rotation.set(Math.sin(clock * 41) * .12 * going, 0, Math.sin(clock * 53) * .16 * going);
      const o = openAt === null ? -1 : clock - openAt, up = ease((o - OPEN.lift) / .5);
      bowl.position.set(up * 1.62, .07 + Math.sin(up * Math.PI) * .9, up * .1); // nhấc bát sang bên phải đĩa
      bowl.rotation.z = -up * .5 * Math.sin(up * Math.PI);
      if (up >= 1) bowl.position.y = .01;
      dice.forEach((d, i) => {
        d.visible = o > OPEN.lift;
        if (!d.visible) return;
        // nằm trong đĩa một thoáng rồi nhảy ra xếp hàng, to lên và ngửa về phía người xem
        const k = ease((o - OPEN.hop - i * .12) / .45), size = 1 + k * 1.5;
        d.scale.setScalar(size);
        d.position.set(THREE.MathUtils.lerp(spots[i][0], (i - 1) * .98 - .1, k), .07 + SIZE * size / 2 + Math.sin(k * Math.PI) * .9, BOWL_Z + THREE.MathUtils.lerp(spots[i][1], .12, k));
        d.rotation.set(k * Math.min(.75, Math.atan2(camera.position.z, camera.position.y)) + (k < 1 ? k * Math.PI * 2 : 0), (1 - k) * (i * 2.1 + .4), 0);
        if (k >= 1 && !calm) d.position.y += Math.abs(Math.sin(clock * 3 - i * .5)) * .05;
      });
      const shown = clamp((o - OPEN.hop - .5) / .3);
      covers.forEach((m, i) => {
        const hit = hits?.includes(i);
        m.material.color.set(hit ? 0xffc83d : 0x0b1f24);
        m.material.opacity = shown * (hit ? .22 + (calm ? 0 : Math.sin(clock * 6) * .14) : .55);
        m.visible = m.material.opacity > 0;
      });
      for (const p of money.children) p.visible = !(o > OPEN.end + .8 && !hits.includes(p.userData.face)); // tiền trật cửa thì cái gom mất
    },
  };
}

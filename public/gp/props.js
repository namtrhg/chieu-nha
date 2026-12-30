// Đồ của đường đua kart: hộp quà, xu, bục nhảy, vạch tăng tốc, vỏ dưa, dép bay, lửa bứt tốc và lồng khiên. Tất cả dựng bằng mã.
import * as THREE from 'three';
import { HALF, pointAt } from '/shared/gp/track.js';

function paint(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const boxTexture = () => paint(128, 128, (g, w, h) => {
  const fill = g.createLinearGradient(0, 0, w, h);
  ['#ff3d81', '#ffb020', '#2dd6a0', '#3da5ff'].forEach((c, i) => fill.addColorStop(i / 3, c));
  g.fillStyle = fill; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#fff'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#fff'; g.font = 'bold 88px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#0008'; g.shadowBlur = 8;
  g.fillText('?', w / 2, h / 2 + 4);
});

/** Ba mũi tên chỉ về phía trước, cạnh trên của ảnh là hướng chạy. */
const padTexture = () => paint(128, 256, (g, w) => {
  g.fillStyle = '#3a1466d8'; g.fillRect(0, 0, w, 256);
  g.fillStyle = '#ffe93d';
  // mũi tên nhọn hẳn: nhìn từ sau xe mặt đường bị ép dẹt, mũi tù quá sẽ thành vạch ngang
  for (const y of [0, 128]) {
    g.beginPath();
    g.moveTo(8, y + 90); g.lineTo(w / 2, y + 4); g.lineTo(w - 8, y + 90);
    g.lineTo(w - 8, y + 122); g.lineTo(w / 2, y + 48); g.lineTo(8, y + 122);
    g.fill();
  }
});

/** Đồng xu kiểu tiền cổ: tròn, giữa đục lỗ vuông. Nhìn lật mặt nào cũng đúng chiều. */
const coinTexture = () => paint(128, 128, (g, w) => {
  g.fillStyle = '#ffc61a'; g.fillRect(0, 0, w, w);
  g.strokeStyle = '#fff0a8'; g.lineWidth = 10;
  g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#8a5300'; g.fillRect(44, 44, 40, 40);
  g.strokeStyle = '#fff0a8'; g.lineWidth = 7; g.strokeRect(44, 44, 40, 40);
});

/** Mặt bục nhảy: nền cam, mũi tên trắng chỉ về phía trước (cạnh trên của ảnh). */
const rampTexture = () => paint(256, 128, (g, w, h) => {
  g.fillStyle = '#ff6a13'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff';
  for (let x = 0; x < w; x += 64) {
    g.beginPath();
    g.moveTo(x + 6, 92); g.lineTo(x + 32, 30); g.lineTo(x + 58, 92);
    g.lineTo(x + 42, 92); g.lineTo(x + 32, 66); g.lineTo(x + 22, 92);
    g.fill();
  }
  g.fillStyle = '#ffe93d'; g.fillRect(0, 0, w, 12);
});

// bục nhảy: dốc lên trước mép, sau mép là đoạn xuống ngắn
const RAMP = 5.5, RISE = .75, BACK = 1.5;

/** Xe đang ở chỗ bục thì phải vẽ cao lên bao nhiêu. Đang bay thì hạ dần cho khỏi hụt xuống đột ngột ở mép bục. */
export function rampLift(track, s, d, airborne) {
  if (Math.abs(d) > HALF) return 0;
  for (const jump of track.jumps) {
    const along = ((s - jump.s + track.length * 1.5) % track.length) - track.length / 2;
    if (along >= -RAMP && along <= 0) return RISE * (1 + along / RAMP);
    if (along > 0) {
      const fade = airborne ? 10 : BACK;
      if (along < fade) return RISE * (1 - along / fade);
    }
  }
  return 0;
}

/** Bục bám theo mặt đường: mặt trên và hai vách bên. */
function rampGeometry(track, jump) {
  const profile = [[-RAMP, 0], [-RAMP * .66, .34], [-RAMP * .33, .67], [0, 1], [BACK, 0]];
  const half = HALF - .25, top = [], uv = [], side = [];
  const point = (along, d, y) => { const at = pointAt(track, jump.s + along, d); return [at.x, y, at.y]; };
  for (let i = 0; i + 1 < profile.length; i++) {
    const [a0, h0] = profile[i], [a1, h1] = profile[i + 1];
    const y0 = h0 * RISE + .04, y1 = h1 * RISE + .04;
    const l0 = point(a0, -half, y0), r0 = point(a0, half, y0), l1 = point(a1, -half, y1), r1 = point(a1, half, y1);
    const v0 = (a0 + RAMP) / (RAMP + BACK), v1 = (a1 + RAMP) / (RAMP + BACK);
    top.push(...l0, ...r0, ...l1, ...l1, ...r0, ...r1);
    uv.push(0, v0, 1, v0, 0, v1, 0, v1, 1, v0, 1, v1);
    for (const [d, p, q] of [[-half, l0, l1], [half, r0, r1]]) {
      const g0 = point(a0, d, 0), g1 = point(a1, d, 0);
      side.push(...g0, ...p, ...g1, ...g1, ...p, ...q);
    }
  }
  const make = (position, map) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    if (map) g.setAttribute('uv', new THREE.Float32BufferAttribute(map, 2));
    g.computeVertexNormals();
    return g;
  };
  return { top: make(top, uv), side: make(side), posts: [-half - .25, half + .25].map((d) => point(0, d, 0)) };
}

const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .55, ...extra });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };

/** Kho hình dùng chung cho một sân 3D. */
export function createProps(scene) {
  const boxMap = boxTexture(), padMap = padTexture(), coinMap = coinTexture(), rampMap = rampTexture();
  rampMap.anisotropy = 8;
  padMap.wrapS = padMap.wrapT = THREE.RepeatWrapping;
  padMap.anisotropy = 8;
  const geo = {
    box: new THREE.BoxGeometry(1.15, 1.15, 1.15),
    pad: new THREE.PlaneGeometry(5.6, 8).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2),
    slice: new THREE.CylinderGeometry(.85, .85, .34, 24, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2),
    rind: new THREE.TorusGeometry(.85, .14, 8, 24, Math.PI),
    seed: new THREE.SphereGeometry(.07, 8, 6),
    sole: new THREE.CylinderGeometry(1, 1, .2, 28).scale(.95, 1, .46),
    strap: new THREE.TorusGeometry(.36, .09, 8, 18, Math.PI).rotateY(Math.PI / 2),
    flame: new THREE.ConeGeometry(.15, 1.1, 10, 1, true).translate(0, .55, 0).rotateZ(Math.PI / 2),
    shield: new THREE.SphereGeometry(2.5, 24, 16).scale(1, .72, .72),
    coin: new THREE.CylinderGeometry(.55, .55, .12, 24).rotateZ(Math.PI / 2),
    post: new THREE.CylinderGeometry(.14, .14, 1.9, 8).translate(0, .95, 0),
    knob: new THREE.SphereGeometry(.3, 12, 8),
  };
  const mat = {
    box: std('#fff', { map: boxMap, emissive: '#fff', emissiveMap: boxMap, emissiveIntensity: .45 }),
    pad: new THREE.MeshBasicMaterial({ map: padMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }),
    flesh: std('#ff3b4d', { emissive: '#7a0a14' }),
    rind: std('#1f9d3f', { emissive: '#08300f' }),
    seed: std('#14100e'),
    sole: std('#ffb020', { emissive: '#5a3500' }),
    strap: std('#1e7bd6', { emissive: '#06243f' }),
    flame: new THREE.MeshBasicMaterial({ color: '#4fd2ff', transparent: true, opacity: .65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    core: new THREE.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }),
    shield: new THREE.MeshBasicMaterial({ color: '#59c8ff', transparent: true, opacity: .17, blending: THREE.AdditiveBlending, depthWrite: false }),
    rim: std('#e09a00', { emissive: '#6a3d00', metalness: .5, roughness: .35 }),
    face: std('#fff', { map: coinMap, emissive: '#fff', emissiveMap: coinMap, emissiveIntensity: .4, metalness: .3, roughness: .35 }),
    ramp: std('#fff', { map: rampMap, emissive: '#fff', emissiveMap: rampMap, emissiveIntensity: .25, side: THREE.DoubleSide }),
    wall: std('#5b2a86', { side: THREE.DoubleSide }),
    post: std('#f4f4f6'),
    knob: std('#ffd21a', { emissive: '#ffb000', emissiveIntensity: 1.4 }),
  };

  const make = {
    // miếng dưa hấu dựng đứng giữa đường
    dua() {
      const g = new THREE.Group();
      g.add(mesh(geo.slice, mat.flesh), mesh(geo.rind, mat.rind));
      for (const [x, y] of [[-.4, .2], [0, .42], [.4, .2], [-.18, .12], [.2, .14]]) {
        g.add(mesh(geo.seed, mat.seed, x, y, .19), mesh(geo.seed, mat.seed, x, y, -.19));
      }
      return g;
    },
    dep() {
      const g = new THREE.Group();
      g.add(mesh(geo.sole, mat.sole), mesh(geo.strap, mat.strap, .15, .08, 0));
      g.scale.setScalar(1.15);
      return g;
    },
  };

  const world = new THREE.Group();
  scene.add(world);
  let boxes = [], coins = [], ramps = [], objects = new Map(), lit = '', shine = '';

  return {
    /** Đặt hộp quà, xu, bục nhảy và vạch tăng tốc theo đường đua. */
    load(track) {
      world.clear();
      for (const g of ramps) g.dispose();
      ramps = [];
      objects = new Map(); lit = ''; shine = '';
      for (const jump of track.jumps) {
        const ramp = rampGeometry(track, jump);
        ramps.push(ramp.top, ramp.side);
        const top = new THREE.Mesh(ramp.top, mat.ramp), side = new THREE.Mesh(ramp.side, mat.wall);
        top.receiveShadow = true;
        world.add(top, side);
        for (const [x, , z] of ramp.posts) world.add(mesh(geo.post, mat.post, x, 0, z), mesh(geo.knob, mat.knob, x, 2, z));
      }
      coins = track.coins.map((coin) => {
        const at = pointAt(track, coin.s, coin.d), m = mesh(geo.coin, [mat.rim, mat.face, mat.face], at.x, .85, at.y);
        world.add(m);
        return m;
      });
      for (const pad of track.pads) {
        const at = pointAt(track, pad.s, pad.d), m = new THREE.Mesh(geo.pad, mat.pad);
        m.position.set(at.x, .035, at.y);
        m.rotation.y = -at.h;
        m.renderOrder = 2;
        world.add(m);
      }
      boxes = track.boxes.map((box) => {
        const at = pointAt(track, box.s, box.d), m = mesh(geo.box, mat.box, at.x, 1, at.y);
        world.add(m);
        return m;
      });
    },
    /** Đồ đeo trên xe: hai cột lửa sau đuôi và lồng khiên. */
    dress(group) {
      const flames = new THREE.Group(), shield = new THREE.Mesh(geo.shield, mat.shield);
      for (const z of [-.31, .31]) {
        const outer = new THREE.Mesh(geo.flame, mat.flame), core = new THREE.Mesh(geo.flame, mat.core);
        outer.position.set(-2.08, .76, z);
        core.position.copy(outer.position);
        core.scale.set(.55, .5, .5);
        flames.add(outer, core);
      }
      shield.position.y = .9;
      flames.visible = shield.visible = false;
      group.add(flames, shield);
      return { flames, shield };
    },
    /** state, gold: chuỗi '0/1' hộp và xu nào đang còn; list: [id, loại, x, y, h] của đồ trên đường. burst gọi khi một hộp hay đồng xu vừa bị nhặt. */
    update(time, dt, state, gold, list, burst) {
      padMap.offset.y = -(time * 1.6) % 1;
      boxes.forEach((m, i) => {
        const on = !state || state[i] !== '0';
        if (!on && lit[i] === '1') burst(m.position);
        m.visible = on;
        m.rotation.set(.25, time * 1.4 + i, .15);
        m.position.y = 1.05 + Math.sin(time * 3 + i * 1.7) * .14;
      });
      lit = state ?? '';
      coins.forEach((m, i) => {
        const on = !gold || gold[i] !== '0';
        if (!on && shine[i] === '1') burst(m.position, ['#ffd21a', '#fff3b0'], 10);
        m.visible = on;
        m.rotation.y = time * 3.2 + i * .5;
      });
      shine = gold ?? '';
      const seen = new Set();
      for (const [id, kind, x, y, h] of list ?? []) {
        seen.add(id);
        let entry = objects.get(id);
        if (!entry) {
          entry = make[kind]();
          entry.position.set(x, 0, y);
          entry.userData.kind = kind;
          objects.set(id, entry);
          world.add(entry);
        }
        if (entry.userData.kind === 'dep') {
          // dép bay nhanh: giữa hai ảnh chụp thì cho chạy tiếp theo hướng của nó
          const data = entry.userData;
          if (data.x !== x || data.y !== y) Object.assign(data, { x, y, at: time });
          const ran = 95 * Math.min(.12, time - data.at);
          entry.position.x = x + Math.cos(h) * ran;
          entry.position.z = y + Math.sin(h) * ran;
          entry.position.y = 1 + Math.sin(time * 18) * .1;
          entry.rotation.set(0, time * 17, .2);
        } else {
          entry.position.set(x, .12, y);
          entry.rotation.y = -h + Math.PI / 2 + Math.sin(time * 2 + id) * .25;
        }
      }
      for (const [id, entry] of objects) if (!seen.has(id)) { world.remove(entry); objects.delete(id); }
    },
  };
}

// Đồ của đường đua kiểu giải trí: hộp quà, vạch tăng tốc, vỏ dưa, dép bay, lửa nitro và lồng khiên. Tất cả dựng bằng mã.
import * as THREE from 'three';
import { pointAt } from '/shared/gp/track.js';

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

const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .55, ...extra });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };

/** Kho hình dùng chung cho một sân 3D. */
export function createProps(scene) {
  const boxMap = boxTexture(), padMap = padTexture();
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
    shield: new THREE.SphereGeometry(2.6, 24, 16).scale(1, .62, .75),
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
  let boxes = [], objects = new Map(), lit = '';

  return {
    /** Đặt hộp quà và vạch tăng tốc theo đường đua. */
    load(track) {
      world.clear();
      objects = new Map(); lit = '';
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
      for (const z of [-.24, .24]) {
        const outer = new THREE.Mesh(geo.flame, mat.flame), core = new THREE.Mesh(geo.flame, mat.core);
        outer.position.set(-2.25, .42, z);
        core.position.copy(outer.position);
        core.scale.set(.55, .5, .5);
        flames.add(outer, core);
      }
      shield.position.y = .55;
      flames.visible = shield.visible = false;
      group.add(flames, shield);
      return { flames, shield };
    },
    /** state: chuỗi '0/1' hộp nào đang còn; list: [id, loại, x, y, h] của đồ trên đường. burst gọi khi một hộp vừa bị nhặt. */
    update(time, dt, state, list, burst) {
      padMap.offset.y = -(time * 1.6) % 1;
      boxes.forEach((m, i) => {
        const on = !state || state[i] !== '0';
        if (!on && lit[i] === '1') burst(m.position);
        m.visible = on;
        m.rotation.set(.25, time * 1.4 + i, .15);
        m.position.y = 1.05 + Math.sin(time * 3 + i * 1.7) * .14;
      });
      lit = state ?? '';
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

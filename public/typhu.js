// Cờ tỉ phú: tấm bàn vẽ bằng mã, quân cờ, quán xá quanh bàn (town.js), dải màu của chủ quán và hai xúc xắc.
import * as THREE from 'three';
import { CELLS, GROUPS } from '/shared/typhu.js';
import { FLOOR, TINTS, building, forSale, hasShop, roofs, scenery } from './town.js';

/** Màu quân theo thứ tự đi; bảng đất với nhãn trên đầu cũng dùng màu này. */
export const SEAT_COLORS = ['#ff5a47', '#35b6f0', '#63d36a', '#ffc933', '#b57bff', '#ff85bd'];
const TUMBLE = .9, HOP = .17, LEAP = .45; // giây; khớp times.tumble và times.hop ở máy chủ
/** Ô thứ i nằm cột, hàng nào trên lưới 8×8: cổng làng ở góc phải phía người xem, đi theo chiều kim đồng hồ. */
export const gridOf = (i) => (i < 7 ? [7 - i, 7] : i < 14 ? [0, 14 - i] : i < 21 ? [i - 14, 0] : [7, i - 21]);
/** Nền riêng của những ô không phải quán: [nền, chữ]. */
export const CELL_TINT = {
  start: ['#c9352b', '#ffe29a'], ward: ['#3c5a73', '#fff'], yard: ['#5d8a3c', '#fff'], gotoward: ['#27395c', '#fff'],
  ferry: ['#bfe0ee', '#14323f'], card: ['#fbe0b0', '#5a2a10'], fee: ['#f7c9bb', '#6a1c10'], street: ['#f8efd8', '#2a120c'],
};

const L = 4.6, W = L / 8, Y = .032, DIE = .34;
const at = (i) => { const [c, r] = gridOf(i); return [(c - 3.5) * W, (r - 3.5) * W]; };
/** Sáu quân đứng sáu chỗ cố định trong ô, khỏi chen nhau. */
const SLOTS = [[-.16, -.02], [0, -.02], [.16, -.02], [-.16, .15], [0, .15], [.16, .15]];
const clamp = (x) => Math.min(1, Math.max(0, x));
// Quán đứng ngay mép ngoài cạnh ô của mình, khỏi che chữ và quân; công trình ở góc thì lùi vào lòng bàn.
const OUT = L / 2 + .29, IN = 1.4, SCALE = 1.35, BIG = 1.6, ROOF = '#76726d';
const SPOTS = CELLS.map((_, i) => {
  const [c, r] = gridOf(i), [x, z] = at(i), side = c === 0 ? 1 : c === 7 ? -1 : 0, end = r === 0 || r === 7;
  if (side && end) return { x: -side * IN, z: Math.sign(r - 3.5) * IN, turn: side * .35, scale: BIG };
  return side ? { x: -side * OUT, z, turn: side * .4, scale: SCALE } : { x, z: Math.sign(z) * OUT, turn: 0, scale: SCALE };
});
/** Bốn dải vỉa hè dưới chân dãy quán: [x, z, ngang, sâu]. */
const PADS = [-1, 1].flatMap((s) => [[0, s * (L / 2 + .31), 6 * W + .08, .5], [s * (L / 2 + .31), 0, .5, 6 * W + .08]]);

function drawBoard(g) {
  const S = 128;
  const text = (s, x, y, size, color, max = S - 10, font = '"Be Vietnam Pro", sans-serif') => {
    g.fillStyle = color; g.font = `700 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s, x, y, max);
  };
  /** Tên dài thì xuống hai dòng. */
  const name = (s, x, y, size, color) => {
    g.font = `700 ${size}px "Be Vietnam Pro", sans-serif`;
    const words = s.split(' ');
    if (g.measureText(s).width <= S - 14 || words.length < 2) return text(s, x, y, size, color);
    const half = Math.ceil(words.length / 2);
    text(words.slice(0, half).join(' '), x, y - size * .55, size, color);
    text(words.slice(half).join(' '), x, y + size * .55, size, color);
  };
  g.fillStyle = '#7d1c15'; g.fillRect(0, 0, S * 8, S * 8);
  CELLS.forEach((c, i) => {
    const [col, row] = gridOf(i), x = col * S, y = row * S, mid = x + S / 2;
    const [bg, ink] = CELL_TINT[c.type];
    g.fillStyle = c.type === 'card' && c.deck === 'tin' ? '#cfeaea' : bg; g.fillRect(x, y, S, S);
    if (c.type === 'street') {
      g.fillStyle = GROUPS[c.group].color; g.fillRect(x, y, S, 38);
      name(c.short, mid, y + 72, 28, ink);
      text(`${c.price} xu`, mid, y + 112, 22, '#7a5a3a');
    } else if (c.type === 'ferry') {
      name(c.short, mid, y + 52, 30, ink);
      text(`${c.price} xu`, mid, y + 108, 22, '#3f6070');
    } else if (c.type === 'card') {
      text(c.deck === 'tin' ? '?' : '¤', mid, y + 46, 70, ink);
      text(c.short, mid, y + 104, 24, ink);
    } else if (c.type === 'fee') {
      name(c.short, mid, y + 48, 27, ink);
      text(`−${c.amount}`, mid, y + 104, 30, '#b3261b');
    } else {
      name(c.name.toUpperCase(), mid, y + (c.type === 'start' ? 46 : 64), 27, ink);
      if (c.type === 'start') text('+200', mid, y + 104, 32, ink);
    }
    g.strokeStyle = '#3a1d10'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, S - 4, S - 4);
  });
  // lòng bàn: tên trò trên nền son, viền vàng như mặt trống
  const mid = S * 4;
  g.strokeStyle = '#d9a03f';
  for (const [r, width] of [[300, 8], [283, 3], [215, 3]]) { g.lineWidth = width; g.beginPath(); g.arc(mid, mid, r, 0, Math.PI * 2); g.stroke(); }
  text('CỜ TỈ PHÚ', mid, mid - 110, 96, '#ffd76a', 500, 'Phudu, "Be Vietnam Pro", sans-serif');
  text('XÓM MÌNH', mid, mid - 28, 56, '#f6ead0', 380, 'Phudu, "Be Vietnam Pro", sans-serif');
}

function pips(value) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#c99a3f'; g.lineWidth = 6; g.strokeRect(5, 5, 118, 118);
  const a = 34, b = 64, d = 94;
  const spots = [[[b, b]], [[a, a], [d, d]], [[a, a], [b, b], [d, d]], [[a, a], [d, a], [a, d], [d, d]], [[a, a], [d, a], [b, b], [a, d], [d, d]], [[a, a], [d, a], [a, b], [d, b], [a, d], [d, d]]][value - 1];
  g.fillStyle = value === 1 || value === 4 ? '#c3251a' : '#2a120c';
  for (const [x, y] of spots) { g.beginPath(); g.arc(x, y, value === 1 ? 24 : 12, 0, Math.PI * 2); g.fill(); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

// chồng xu trước mặt mỗi người: nằm ở dải chiếu còn trống giữa vỉa hè và vành trống
const COIN = 50, STACK = 10, STACKS = 12, GAP = .215, THICK = .045; // một đồng = 50 xu, mười đồng một cọc
const PURSE = 3.02, ALONG = .95;

export function makeTyPhu({ sound, calm }) {
  const root = new THREE.Group();
  const mesh = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const paint = (color, glow = .18) => new THREE.MeshStandardMaterial({ color, roughness: .5, emissive: color, emissiveIntensity: glow });

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const redraw = () => { drawBoard(canvas.getContext('2d')); map.needsUpdate = true; };
  redraw();
  Promise.all(['Phudu', '"Be Vietnam Pro"'].map((f) => document.fonts.load(`700 40px ${f}`, 'Cờ Tỉ Phú Đò Ốc'))).then(redraw, () => {});
  const face = new THREE.MeshStandardMaterial({ map, roughness: .8 });
  face.emissiveMap = map; face.emissive.set(0xffffff); face.emissiveIntensity = .22;
  mesh(new THREE.BoxGeometry(L + .14, .028, L + .14), new THREE.MeshStandardMaterial({ color: 0x4a2412, roughness: .6 })).position.y = .014;
  const top = mesh(new THREE.PlaneGeometry(L, L), face);
  top.rotation.x = -Math.PI / 2; top.position.y = Y - .002; top.castShadow = false;

  const colors = SEAT_COLORS.map((c) => paint(new THREE.Color(c)));
  const strip = new THREE.BoxGeometry(W * .9, .034, W * .17);
  const deeds = new THREE.Group();
  root.add(deeds);

  // đèn trong xóm tối: cho màu tự sáng thêm một chút để quán nào ra quán nấy
  const lit = (more = '') => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 });
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n\t${more}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * .2;');
    };
    m.customProgramCacheKey = () => more;
    return m;
  };
  // ô chưa ai mua: bỏ hết màu, chỉ còn đậm nhạt
  const tinted = lit(), grey = lit('diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(.299, .587, .114)) * .6 + .03);');
  mesh(scenery(CELLS, SPOTS, PADS), tinted);
  const bare = paint(new THREE.Color(ROOF), .1);
  const houses = CELLS.map((c, i) => {
    if (!forSale(c)) return null;
    const group = new THREE.Group(), { x, z, turn, scale } = SPOTS[i];
    group.position.set(x, .019, z); group.rotation.y = turn; group.scale.setScalar(scale);
    root.add(group);
    const tint = TINTS[i % TINTS.length];
    return { cell: c, group, tint, scale, body: mesh(building(c, tint, 0), grey, group), roof: hasShop(c) ? mesh(roofs[c.group % 2], bare, group) : null, owner: null, level: 0, since: -99 };
  });
  /** Chưa có chủ thì xám; mua rồi thì lên màu, mái sơn theo màu người đó; cơi tầng thì nhà cao lên. */
  function dress(i, mat, level, pop) {
    const h = houses[i];
    if (!h) return;
    if (pop && (h.owner !== mat || h.level !== level)) h.since = clock + pop;
    h.owner = mat; h.level = level;
    h.body.material = mat ? tinted : grey;
    h.body.geometry = building(h.cell, h.tint, level);
    if (!h.roof) return;
    h.roof.material = mat ?? bare;
    h.roof.position.y = .12 + level * FLOOR;
  }

  const base = new THREE.CylinderGeometry(.075, .095, .045, 20), body = new THREE.ConeGeometry(.07, .2, 20), head = new THREE.SphereGeometry(.062, 16, 12);
  const pawn = (mat) => {
    const g = new THREE.Group();
    mesh(base, mat, g).position.y = .022;
    mesh(body, mat, g).position.y = .14;
    mesh(head, mat, g).position.y = .26;
    g.scale.setScalar(1.3);
    root.add(g);
    return g;
  };
  const tokens = new Map(); // id -> { mesh, slot, cell, from, via, start, jump }

  // khung vuông nhấp nháy quanh ô của người đang tới lượt
  const ring = mesh(new THREE.RingGeometry(W * .6, W * .72, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.castShadow = ring.receiveShadow = false; ring.visible = false;

  const sides = [1, 2, 3, 4, 5, 6].map((v) => {
    const m = new THREE.MeshStandardMaterial({ map: pips(v), roughness: .45 });
    m.emissiveMap = m.map; m.emissive.set(0xffffff); m.emissiveIntensity = .2;
    return m;
  });
  const cube = new THREE.BoxGeometry(DIE, DIE, DIE);
  const dice = [0, 1].map(() => { const d = mesh(cube, sides); d.visible = false; return d; });

  const coin = new THREE.CylinderGeometry(.1, .1, THICK * .84, 20), tray = new THREE.BoxGeometry(1, .01, .48);
  const gold = new THREE.MeshStandardMaterial({ metalness: .55, roughness: .35, emissive: 0x6a4a0c, emissiveIntensity: .7 });
  const shades = [new THREE.Color(0xffd45a), new THREE.Color(0xd99a24)]; // xen hai màu cho đếm được từng đồng
  const purses = new Map(); // id -> { group, coins, tray, dir, have, from, want, at }
  const dummy = new THREE.Object3D();

  function makePurse(mat) {
    const group = new THREE.Group();
    const coins = new THREE.InstancedMesh(coin, gold, STACK * STACKS);
    coins.castShadow = coins.receiveShadow = true; coins.frustumCulled = false; coins.count = 0;
    for (let i = 0; i < STACK * STACKS; i++) coins.setColorAt(i, shades[i % 2]);
    group.add(coins);
    const under = mesh(tray, mat, group);
    under.position.y = .004; under.visible = false;
    root.add(group);
    return { group, coins, tray: under, dir: 0, have: 0, from: 0, want: 0, at: 0 };
  }

  /** Đặt chồng xu về phía người ngồi; cọc mới mọc dần vào giữa cạnh bàn để không lòi ra khỏi trống. */
  function seatPurse(p, angle) {
    const side = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    const lateral = Math.abs(angle - side) < .01 ? .26 : Math.max(-ALONG, Math.min(ALONG, PURSE * Math.tan(angle - side)));
    p.group.rotation.y = side;
    p.group.position.set(Math.sin(side) * PURSE + Math.cos(side) * lateral, 0, Math.cos(side) * PURSE - Math.sin(side) * lateral);
    const dir = lateral < 0 ? 1 : -1;
    if (dir === p.dir) return;
    p.dir = dir;
    for (let i = 0; i < STACK * STACKS; i++) {
      const stack = Math.floor(i / STACK), level = i % STACK;
      dummy.position.set(dir * Math.floor(stack / 2) * GAP + Math.sin(i * 7.3) * .005, .008 + THICK * (level + .5), (stack % 2) * GAP - .05 + Math.cos(i * 5.1) * .006);
      dummy.updateMatrix();
      p.coins.setMatrixAt(i, dummy.matrix);
    }
    p.coins.instanceMatrix.needsUpdate = true;
  }

  function fill(p, n) {
    p.have = p.coins.count = n;
    const cols = Math.ceil(n / STACK / 2);
    p.tray.visible = n > 0;
    p.tray.scale.x = cols * GAP + .02;
    p.tray.position.set(p.dir * (cols - 1) * GAP / 2, .005, GAP / 2 - .05);
  }

  let clock = 0, moves = null, round = null, rollAt = -99, turnOf = null, laid = '', owners = null, built = 0;
  const later = (sec, name) => setTimeout(() => { if (root.parent) sound(name); }, sec * 1000);

  function layDeeds(cty, wait) {
    const key = JSON.stringify([cty.owner, cty.level]);
    if (key === laid) return;
    const pop = laid && !calm ? Math.max(wait, .001) : 0; // mới vào xem giữa ván thì khỏi nảy
    laid = key;
    deeds.clear();
    cty.owner.forEach((who, i) => {
      const mat = who == null ? null : colors[cty.order.indexOf(who) % colors.length];
      dress(i, mat, cty.level[i], pop);
      if (mat) { const [x, z] = at(i); mesh(strip, mat, deeds).position.set(x, Y + .016, z + W * .39); }
    });
  }

  function clear() {
    for (const t of tokens.values()) t.mesh.removeFromParent();
    houses.forEach((_, i) => dress(i, null, 0, 0));
    for (const p of purses.values()) { p.group.removeFromParent(); p.coins.dispose(); }
    tokens.clear(); purses.clear(); deeds.clear(); laid = ''; owners = null; built = 0;
    moves = turnOf = null; rollAt = -99;
    ring.visible = false;
    for (const d of dice) d.visible = false;
  }

  return {
    root,
    /** Trả số giây trang cần để diễn xúc xắc lăn rồi quân nhảy tới nơi. */
    sync(s, now, angles) {
      clock = now;
      const cty = s.cty;
      if (!cty || round !== s.round) clear();
      round = s.round;
      if (!cty) return 0;
      const rolled = moves !== null && cty.moves !== moves;
      moves = cty.moves;
      turnOf = s.phase === 'result' ? null : cty.turn;
      let show = 0;
      for (const [id, t] of tokens) if (cty.out.includes(id)) { t.mesh.removeFromParent(); tokens.delete(id); }
      cty.order.forEach((id, i) => {
        if (cty.out.includes(id)) return;
        const cell = cty.pos[id];
        let t = tokens.get(id);
        if (!t) tokens.set(id, t = { mesh: pawn(colors[i % colors.length]), slot: SLOTS[i % SLOTS.length], cell, via: null });
        if (rolled && !calm && cty.path?.id === id) {
          Object.assign(t, { from: t.cell, via: cty.path.via, jump: !!cty.path.jump, start: clock + TUMBLE });
          show = TUMBLE + t.via.length * HOP + (t.jump ? LEAP - HOP : 0);
        } else if (t.cell !== cell) t.via = null;
        t.cell = cell;
        t.color = SEAT_COLORS[i % SEAT_COLORS.length];
      });

      dice.forEach((d, i) => {
        d.visible = !!cty.dice;
        if (!cty.dice) return;
        const value = cty.dice[i], rest = [1, 2, 3, 4, 5, 6].filter((v) => v !== value);
        rest.splice(2, 0, value); // mặt vừa gieo nằm trên
        d.material = rest.map((v) => sides[v - 1]);
      });
      if (rolled) {
        rollAt = calm ? -99 : clock;
        if (!show && !calm) show = TUMBLE; // gieo trượt: không ai đi, chỉ xem xúc xắc
        sound('rattle');
        later(show || 0, 'clink');
      }
      layDeeds(cty, show);
      cty.order.forEach((id, i) => {
        let p = purses.get(id);
        if (!p) purses.set(id, p = makePurse(colors[i % colors.length]));
        p.group.visible = angles.has(id); // rời bàn thì dẹp luôn
        if (angles.has(id)) seatPurse(p, angles.get(id));
        const want = cty.cash[id] > 0 ? Math.max(1, Math.min(STACK * STACKS, Math.round(cty.cash[id] / COIN))) : 0;
        if (want !== p.want) Object.assign(p, { want, from: p.have, at: clock + show }); // quân tới nơi rồi mới đếm tiền
      });
      const total = cty.level.reduce((a, b) => a + b, 0);
      if (owners && cty.owner.some((who, i) => who != null && who !== owners[i])) later(show, 'chip');
      if (owners && total > built) later(show, 'paper');
      owners = [...cty.owner]; built = total;
      return show;
    },
    /** Hộp quanh tấm bàn, để chữ trên đầu người ngồi né ra: [x0, y0, z0, x1, y1, z1, mức cần né]. */
    solid: () => [[-L / 2 - .5, 0, -L / 2 - .5, L / 2 + .5, .5, L / 2 + .5, 1]],
    update(now) {
      clock = now;
      const t = clock - rollAt, going = t < TUMBLE ? 1 - t / TUMBLE : 0;
      for (const h of houses) {
        if (!h) continue;
        const p = clamp((clock - h.since) / .5);
        h.group.scale.setScalar(h.scale * (clock < h.since || p >= 1 ? 1 : 1 + Math.sin(p * Math.PI * 2) * (1 - p) * .35));
      }
      for (const p of purses.values()) {
        if (p.have === p.want || clock < p.at) continue;
        fill(p, calm ? p.want : Math.round(p.from + (p.want - p.from) * clamp((clock - p.at) / .7)));
      }
      dice.forEach((d, i) => {
        const bounce = going ? Math.abs(Math.sin((t / TUMBLE) * Math.PI * 2.5 + i)) * going * .8 : 0;
        d.position.set((i ? .27 : -.27) + Math.sin(i * 3 + 1) * going * .5, Y + DIE / 2 + bounce, .55 + Math.cos(i * 5) * going * .4);
        d.rotation.set(going * going * (9 + i * 3), (i ? -.3 : .25) + going * 5, going * going * (i ? -7 : 8));
      });
      for (const token of tokens.values()) {
        let [x, z] = at(token.cell), y = 0;
        if (token.via) {
          const via = token.via;
          let k = clock - token.start, from = token.from, to = token.from, p = 0, high = .22;
          for (let step = 0; step < via.length && k >= 0; step++) {
            const leap = token.jump && step === via.length - 1, long = leap ? LEAP : HOP;
            from = to; to = via[step]; p = clamp(k / long); high = leap ? 1.2 : .22;
            if (k < long) break;
            k -= long;
            if (step === via.length - 1) token.via = null;
          }
          const [ax, az] = at(from), [bx, bz] = at(to);
          x = ax + (bx - ax) * p; z = az + (bz - az) * p; y = Math.sin(p * Math.PI) * high;
        }
        token.mesh.position.set(x + token.slot[0], Y + y, z + token.slot[1]);
      }
      const mover = tokens.get(turnOf);
      ring.visible = !!mover && !mover.via;
      if (ring.visible) {
        const [x, z] = at(mover.cell);
        ring.position.set(x, Y + .004, z);
        ring.material.color.set(mover.color);
        ring.scale.setScalar(calm ? 1 : 1 + Math.abs(Math.sin(clock * 4)) * .08);
        mover.mesh.position.y += calm ? 0 : Math.abs(Math.sin(clock * 4)) * .05;
      }
    },
  };
}

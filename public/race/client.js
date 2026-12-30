// Phần máy khách của Chaos Race: gửi phím, đoán trước đường đi của mình, nội suy người khác, vẽ HUD và bảng kết quả.
// Máy chủ quyết mọi thứ. Ở đây đoán sai thì ảnh chụp kế tiếp kéo về cho đúng.
import { CHECKPOINTS, FINISH_X, inRect } from '/shared/race/track.js';
import { MAPS, MAP_IDS, mapById } from '/shared/race/maps.js';
import { KEY, step } from '/shared/race/physics.js';
import { BOMB_RADIUS, BOMB_THROW, RACE_TICKS, TICKS_PER_SECOND } from '/shared/race/race.js';
import { LOOKS } from '../avatars.js';
import { EMOTES } from '/shared/fun.js';
import { createDraw } from './draw.js';

const STEP = 1000 / TICKS_PER_SECOND;
const PHASES = ['countdown', 'racing', 'finished', 'result'];
const ITEM = { banana: ['🍌', 'Vỏ chuối'], bomb: ['💣', 'Bom'], slime: ['🟢', 'Keo nhầy'], boost: ['⚡', 'Tăng tốc'] };
const HATS = { non: '#e8d28a', khan: '#d83a34', bun: '#33241c', short: '#2b2320', bob: '#5a3522', coi: '#64803a' };
const CODES = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyE: 'use' };
// màn dọc thì sân bị xoay: phím "lên" trên màn là chạy về đích (phải, trên sân)
const TURN = { up: 'right', down: 'left', left: 'up', right: 'down' };
/** Câu bình luận theo mức đùa của bàn (0 lịch sự, 1 vui, 2 cà khịa). {a} người chịu trận, {b} thủ phạm. */
const LINES = {
  fall: [['{a} rơi xuống, đang hồi sinh'], ['{a} quên cách lái rồi!', '{a} đi nhầm vào hư không'], ['{a}: vô địch giả lập rơi hố!', '{a} lại rơi, không ai bất ngờ', '{a} quên cách lái rồi!']],
  shortcut: [['{a} rơi ở đường tắt'], ['Đường tắt đó KHÔNG đáng đâu, {a}'], ['Đường tắt đó KHÔNG đáng đâu, {a}', '{a} tưởng mình khôn hơn đường chính']],
  ram: [['{b} húc trúng {a}'], ['{b} húc bay {a}!', '{a} bị đập cho tơi tả!'], ['{a} bị {b} đập cho tơi tả!', '{b} tiễn {a} một đoạn, khỏi cảm ơn']],
  blasted: [['{a} trúng bom của {b}'], ['{b} nổ tung {a}. Tình bạn tan vỡ!'], ['{b} nổ tung {a}. Tình bạn tan vỡ!', '{a} bay, {b} cười']],
  slip: [['{a} giẫm vỏ chuối của {b}'], ['{a} giẫm chuối của {b}. Tình bạn tan vỡ!'], ['{a} giẫm chuối của {b}, múa rất dẻo']],
  own: [['{a} tự dính đồ của mình'], ['{a} tự gài chính mình!'], ['{a} tự gài chính mình, thiên tài!']],
  // lời MC
  lead: [['{a} vượt lên dẫn đầu'], ['📣 {a} cướp ngôi đầu!'], ['📣 {a} dẫn đầu. Cả làng nhắm vào!', '📣 {a} cướp ngôi đầu, đắc ý chưa kìa']],
  tail: [['{a} đang ở cuối đoàn'], ['📣 {a} đang đội sổ, ai kéo giùm với'], ['📣 {a} chạy đua hay đi chợ vậy?', '📣 {a} giữ chót bảng rất vững']],
  hurry: [['Còn 15 giây'], ['📣 Còn 15 giây, chạy đi trời ơi!'], ['📣 15 giây nữa, bò cũng phải tới nơi!']],
};
/** Nút cà khịa lúc đua: dùng lại đúng các biểu cảm của bàn, phím 1–5. */
const TAUNTS = [['leu', '😝'], ['mua', '💃'], ['khoc', '😭'], ['lay', '🙏'], ['vo', '👏']];

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const look = (i) => LOOKS[i % LOOKS.length];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const seconds = (t) => `${t.toFixed(2).replace('.', ',')}s`;

const MAP_ICON = { pho: '🛵', cho: '🛶', tuyet: '⛄', hoicho: '🎡' };

/** Hàng nút chọn đường: ai cũng thấy đang chọn gì, chỉ chủ bàn bấm được. */
function mapPicker(choice, host, onPick) {
  const wrap = el('div', 'rmaps'), row = el('div');
  for (const id of ['random', ...MAP_IDS]) {
    const b = el('button', `rmap ${id}${id === choice ? ' on' : ''}`);
    b.type = 'button';
    b.disabled = !host;
    b.setAttribute('aria-pressed', String(id === choice));
    b.append(el('i', '', MAP_ICON[id] ?? '🎲'), el('span', '', MAPS[id]?.name ?? 'Bốc thăm'));
    b.onclick = () => onPick(id);
    row.append(b);
  }
  wrap.append(row, el('p', 'rblurb', MAPS[choice]?.blurb ?? 'Mỗi ván một đường khác nhau, hên xui.'));
  return wrap;
}

/** Thẻ chọn đường và danh sách người trong sảnh chờ. */
export function lobbyBox(list, { choice = 'random', host = false, onPick = () => {} } = {}) {
  const box = el('div', 'rlobby'), ul = el('ul');
  const title = el('div', 'rtitle');
  title.append(el('b', '', 'CHAOS RACE'), el('small', '', '90 giây · nhảy hố · húc nhau · gài bẫy'));
  box.append(title, mapPicker(choice, host, onPick), ul);
  ul.append(...list.map((p) => {
    const li = el('li', p.me ? 'me' : ''), dot = el('i');
    dot.style.background = hex(look(p.look).shirt);
    dot.style.borderColor = hex(look(p.look).skin);
    li.append(dot, el('b', '', p.name));
    if (p.host) li.append(el('small', '', 'chủ bàn'));
    if (p.score) li.append(el('small', '', `${p.score} điểm`));
    li.append(el('span', p.ready ? 'ok' : '', !p.online ? 'mất mạng' : p.ready ? '✓ sẵn sàng' : 'chưa sẵn sàng'));
    return li;
  }));
  return box;
}

export function createRace({ send, toast, buzz, sound, view, onChange }) {
  const root = el('section');
  root.id = 'race';
  root.hidden = true;
  root.setAttribute('aria-label', 'Chaos Race');
  const canvas = el('canvas');
  const rank = el('ol', 'rrank'), time = el('div', 'rclock'), bar = el('div', 'rbar'), feed = el('div', 'rfeed');
  const top = el('div', 'rtop'), tools = el('div', 'rtools'), big = el('div', 'rbig'), help = el('div', 'rhelp');
  const bottom = el('div', 'rbottom'), slots = [el('div', 'rslot'), el('div', 'rslot')], stamina = el('div', 'rstamina'), placeText = el('div', 'rplace');
  const touch = el('div', 'rtouch'), stick = el('div', 'rstick'), knob = el('i'), pads = el('div', 'rpads'), result = el('div', 'rresult');
  const mute = el('button', 'rbtn'), leaveBtn = el('button', 'rbtn', 'Rời bàn'), closeBtn = el('button', 'rbtn', 'Đóng');
  mute.type = leaveBtn.type = closeBtn.type = 'button';
  stamina.append(el('i'));
  bar.append(el('div', 'rtrack'));
  for (const c of CHECKPOINTS) { const t = el('u'); t.style.left = `${c.x / FINISH_X * 100}%`; bar.firstChild.append(t); }
  top.append(time, bar);
  tools.append(mute, closeBtn, leaveBtn);
  bottom.append(placeText, slots[0], slots[1], stamina);
  stick.append(knob);
  touch.append(stick, pads);
  for (const [caps, text] of [[['W', 'A', 'S', 'D'], 'hoặc mũi tên: chạy'], [['Space'], 'nhảy'], [['Shift'], 'giữ để tăng tốc'], [['E', 'Click'], 'dùng đồ, chuột để ngắm'], [['1', '–', '5'], 'cà khịa']]) {
    const line = el('p');
    line.append(...caps.map((c) => el(c === '–' ? 'span' : 'kbd', '', c)), el('span', '', text));
    help.append(line);
  }
  const intro = el('div', 'rintro'); // tên đường hiện lúc đếm ngược
  intro.hidden = true;
  intro.append(el('small', '', 'Đường đua'), el('b'), el('span'));
  const taunts = el('div', 'rtaunts');
  root.append(canvas, rank, top, tools, feed, taunts, intro, big, help, bottom, touch, result);
  document.body.append(root);
  const draw = createDraw(canvas);

  let state = null, visible = false, dismissed = 0, forced = 0, round = 0;
  let latest = null, latestAt = 0, snaps = [], me = null;
  let pred = null, prev = null, pending = [], sim = { map: mapById(), tiles: new Map(), slimes: [] }, seq = 0, acc = 0, error = { x: 0, y: 0 };
  let renderN = 0, worldN = 0, raf = 0, lastFrame = 0, time0 = 0, fresh = true;
  let shownBig = '', bigUntil = 0, beeped = null, paintedAt = 0, resultKey = '';
  const walks = new Map(), dots = new Map();
  const oops = new Map(), shouts = new Map(); // mặt panda lúc ăn đòn, bong bóng cà khịa
  let tauntedAt = 0, laughedAt = 0, confettiRound = 0, mc = {};

  // ---------- bàn phím, chuột, chạm ----------
  const held = new Set(), pressed = new Set(); // pressed: bấm rồi thả nhanh hơn một tick vẫn được tính
  let mouse = null, mouseAt = 0, padDirs = [];
  // bấm nhảy sớm chừng 0,2 giây trước khi chạm đất vẫn ăn: nhớ lại, chạm đất mới gửi
  const JUMP_BUFFER = 4;
  let wantJump = 0, jumpTicks = 0;
  const mine = () => state?.players.find((p) => p.id === state.me);
  const inRace = () => !!mine()?.inRound;
  const driving = () => visible && inRace() && !!pred && (state.phase === 'countdown' || state.phase === 'racing');

  function taunt(kind) {
    if (!inRace() || state.phase === 'result' || performance.now() - tauntedAt < 2500) return;
    tauntedAt = performance.now();
    send({ t: 'emote', kind });
    taunts.classList.add('cool');
    setTimeout(() => taunts.classList.remove('cool'), 2500);
  }
  TAUNTS.forEach(([kind, icon], i) => {
    const b = el('button', '', icon);
    b.type = 'button';
    b.title = `${EMOTES[kind].name} (phím ${i + 1})`;
    b.setAttribute('aria-label', EMOTES[kind].name);
    b.dataset.key = String(i + 1);
    b.onclick = () => { taunt(kind); b.blur(); };
    taunts.append(b);
  });

  function keys() {
    let bits = 0;
    for (const name of [...held, ...pressed, ...padDirs]) bits |= KEY[draw.turned() ? TURN[name] ?? name : name];
    return bits;
  }
  function aim() {
    if (!mouse || performance.now() - mouseAt > 4000 || !pred) return null;
    const [x, y] = draw.toScreen(pred.x, pred.y), dx = mouse.x - x, dy = mouse.y - y;
    return Math.round((draw.turned() ? Math.atan2(dx, -dy) : Math.atan2(dy, dx)) * 100) / 100;
  }
  function release() {
    if (!held.size && !padDirs.length && !pressed.size) return;
    held.clear(); pressed.clear(); padDirs = [];
    wantJump = jumpTicks = 0;
    knob.style.transform = '';
    if (driving()) send({ t: 'ri', s: ++seq, k: 0, a: null }); // chuyển tab thì nhân vật đứng lại
  }
  addEventListener('keydown', (e) => {
    if (e.key === 'Meta') release(); // macOS nuốt mất keyup khi đang giữ Cmd, không nhả thì chạy mãi
    if (!visible || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, dialog')) return;
    const emote = TAUNTS[/^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1] - 1];
    if (emote) { e.preventDefault(); if (!e.repeat) taunt(emote[0]); return; }
    const name = CODES[e.code];
    if (!name || state.phase === 'result') return;
    // đang đua thì Space luôn là nhảy, không được bấm trúng cái nút vừa click
    if (e.code === 'Space' && !driving() && e.target.closest?.('button')?.matches(':focus-visible')) return;
    e.preventDefault();
    held.add(name); // phím giữ từ trước lúc sân hiện ra vẫn được tính
    if (!e.repeat) pressed.add(name);
  }, { capture: true });
  addEventListener('keyup', (e) => {
    const name = CODES[e.code];
    // hai phím cùng việc (W và mũi tên lên) thả một phím thì vẫn còn phím kia
    if (name) held.delete(name);
  });
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; mouseAt = performance.now(); } });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !driving()) return;
    mouse = { x: e.clientX, y: e.clientY }; mouseAt = performance.now();
    pressed.add('use');
  });
  addEventListener('resize', () => { if (visible) draw.resize(); });

  function padMove(e) {
    const box = stick.getBoundingClientRect(), r = box.width / 2;
    let dx = (e.clientX - box.left - r) / r, dy = (e.clientY - box.top - r) / r;
    const d = Math.hypot(dx, dy);
    if (d > 1) { dx /= d; dy /= d; }
    knob.style.transform = `translate(${dx * r * .6}px, ${dy * r * .6}px)`;
    padDirs = [...padDirs.filter((n) => n === 'jump' || n === 'sprint' || n === 'use'), ...(dx > .34 ? ['right'] : dx < -.34 ? ['left'] : []), ...(dy > .34 ? ['down'] : dy < -.34 ? ['up'] : [])];
  }
  const padDone = () => { padDirs = padDirs.filter((n) => n === 'jump' || n === 'sprint' || n === 'use'); knob.style.transform = ''; };
  stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); padMove(e); });
  stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) padMove(e); });
  stick.addEventListener('pointerup', padDone);
  stick.addEventListener('pointercancel', padDone);
  for (const [name, text] of [['sprint', 'Chạy'], ['use', 'Dùng'], ['jump', 'Nhảy']]) {
    const b = el('button', `rkey ${name}`, text);
    b.type = 'button';
    const off = () => { padDirs = padDirs.filter((n) => n !== name); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); padDirs.push(name); pressed.add(name); });
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    pads.append(b);
  }
  const coarse = matchMedia('(pointer: coarse)');
  root.classList.toggle('touch', coarse.matches);
  root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') root.classList.add('touch'); });

  const paintMute = () => { mute.textContent = sound.enabled ? '🔊' : '🔇'; mute.setAttribute('aria-label', sound.enabled ? 'Tắt tiếng' : 'Bật tiếng'); };
  mute.onclick = () => { sound.toggle(); paintMute(); mute.blur(); };
  leaveBtn.onclick = (e) => {
    if (e.detail) leaveBtn.blur(); // bấm bằng chuột thì trả bàn phím lại cho nhân vật
    if (!leaveBtn.dataset.sure) { leaveBtn.dataset.sure = '1'; leaveBtn.textContent = 'Bấm lần nữa để rời'; setTimeout(() => { delete leaveBtn.dataset.sure; leaveBtn.textContent = 'Rời bàn'; }, 3000); return; }
    delete leaveBtn.dataset.sure; leaveBtn.textContent = 'Rời bàn';
    document.getElementById('leaveBtn').click();
  };
  const dismiss = () => { dismissed = round; forced = 0; update(); onChange(); };
  closeBtn.onclick = dismiss;

  // ---------- hiện, ẩn ----------
  function wanted() {
    if (!state || state.game !== 'chaos' || !PHASES.includes(state.phase)) return false;
    if (forced === state.round) return true;
    return dismissed !== state.round && (inRace() || !view.roaming());
  }
  function update() {
    const on = wanted();
    if (on === visible) return;
    visible = on;
    root.hidden = !on;
    document.body.classList.toggle('racing', on);
    view.pause(on); // sân 3D bị che kín thì khỏi vẽ
    release();
    if (on) {
      draw.resize();
      draw.reset();
      paintMute();
      fresh = true;
      lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(raf);
      sound.setHurry(false);
    }
  }

  function clear() {
    latest = me = pred = prev = null;
    snaps = []; pending = []; acc = 0; error = { x: 0, y: 0 };
    renderN = worldN = 0; beeped = null; shownBig = ''; bigUntil = 0; resultKey = '';
    sim = { map: mapById(), tiles: new Map(), slimes: [] };
    walks.clear();
    oops.clear(); shouts.clear(); mc = {};
    intro.hidden = true;
    feed.replaceChildren();
    big.textContent = '';
    result.hidden = true;
    draw.reset();
    fresh = true;
  }

  function sync(s) {
    state = s;
    if (s.game === 'chaos' && PHASES.includes(s.phase) && s.round !== round) { round = s.round; clear(); }
    update();
    if (!visible) return;
    const playing = s.phase === 'countdown' || s.phase === 'racing';
    root.classList.toggle('over', s.phase === 'result');
    root.classList.toggle('watching', !inRace());
    closeBtn.hidden = inRace() && s.phase !== 'result';
    touch.hidden = !playing || !inRace();
    bottom.hidden = !playing || !inRace();
    taunts.hidden = s.phase === 'result' || !inRace();
    if (s.phase === 'result') showResults();
    else { result.hidden = true; resultKey = ''; }
    if (s.phase === 'finished') { release(); shout(latest && latest.n >= RACE_TICKS ? 'HẾT GIỜ!' : 'XONG VÁN!', 4000); sound.setHurry(false); }
  }

  // ---------- nhận ảnh chụp ----------
  function message(m) {
    if (latest && m.n < latest.n) clear();
    latest = { n: m.n, map: mapById(m.m), boxes: m.bx, traps: m.tr, tiles: new Map(m.tl), bombs: m.bm, players: new Map(m.p.map((p) => [p[0], p])) };
    latestAt = performance.now();
    snaps.push(latest);
    if (snaps.length > 20) snaps.shift();
    me = m.me;
    if (me) reconcile(m);
    else { pred = prev = null; pending = []; }
    if (visible) for (const e of m.ev) happened(e);
  }

  /** Đứng lại đúng chỗ máy chủ nói, rồi chạy lại những phím máy chủ chưa nhận. */
  function reconcile(m) {
    const before = pred && { x: pred.x, y: pred.y };
    pending = pending.filter((i) => i.s > me.ack).slice(-20);
    const r = { ...me.r };
    sim = { map: mapById(m.m), tiles: new Map(m.tl), slimes: m.tr.filter((t) => t[1] === 'slime').map((t) => ({ x: t[2], y: t[3], r: t[4] })) };
    let from = { x: r.x, y: r.y, z: r.z };
    pending.forEach((input, i) => {
      const n = m.n + 1 + i;
      from = { x: r.x, y: r.y, z: r.z };
      step(r, n > 0 ? input.k : 0, n, sim);
    });
    pred = r;
    if (!before) { prev = from; return; }
    // lệch ít thì kéo về từ từ, lệch xa (hồi sinh, bị hất) thì nhảy thẳng
    const dx = r.x - before.x, dy = r.y - before.y;
    error.x -= dx; error.y -= dy;
    if (Math.hypot(error.x, error.y) > 2.5) error = { x: 0, y: 0 };
    prev = { x: prev.x + dx, y: prev.y + dy, z: prev.z };
  }

  function tickInput() {
    let k = keys() & ~KEY.jump;
    if (pressed.has('jump')) wantJump = JUMP_BUFFER;
    if (wantJump > 0) {
      wantJump--;
      if (pred.z <= 0 && !pred.fall && !pred.stun && !pred.slip) { wantJump = 0; jumpTicks = 3; }
    }
    // gửi bấm, nhả, bấm: máy chủ lỡ tin đầu hay còn chậm chân thì lần sau vẫn ăn, ăn rồi thì lần sau vô hại
    if (jumpTicks > 0 && jumpTicks-- !== 2) k |= KEY.jump;
    const s = ++seq;
    send({ t: 'ri', s, k, a: aim() });
    pressed.clear();
    pending.push({ s, k });
    if (pending.length > 20) pending.shift();
    prev = { x: pred.x, y: pred.y, z: pred.z };
    const n = latest.n + pending.length;
    for (const event of step(pred, n > 0 ? k : 0, n, sim)) {
      // tiếng của chính mình phát ngay lúc bấm, không đợi máy chủ dội về
      if (event === 'jump') { sound.play('jump'); draw.burst('dust', pred.x, pred.y); }
      else if (event === 'land') { sound.play('land'); draw.burst('dust', pred.x, pred.y); }
    }
  }

  // ---------- chuyện xảy ra trên sân ----------
  const who = (id) => (id === state.me ? 'Bạn' : state.players.find((p) => p.id === id)?.name ?? 'Ai đó');
  function comment(kind, a, b) {
    const text = pick(LINES[kind][state.spice] ?? LINES[kind][1]).replace('{a}', who(a)).replace('{b}', who(b));
    const line = el('p', a === state.me || b === state.me ? 'me' : '', text);
    feed.append(line);
    while (feed.childElementCount > 3) feed.firstChild.remove();
    setTimeout(() => line.remove(), 3200);
  }

  /** Đội mặt panda một lúc. Chạy theo sự kiện của máy chủ nên máy nào cũng thấy. */
  const face = (id, mask, secs = 2.2) => oops.set(id, { mask, until: time0 + secs });
  /** Mình phá được ai thì được cười một tiếng. */
  function gloat(victim, by) {
    if (by === victim) return;
    face(by, 'cuoi', 1.6);
    if (by === state.me && performance.now() - laughedAt > 2500) { laughedAt = performance.now(); sound.play('laugh'); }
  }

  function happened([type, id, x, y, other]) {
    const my = id === state.me || other === state.me, cam = draw.center(), far = Math.hypot(x - cam.x, y - cam.y);
    const near = my || far < 13;
    const pan = Math.max(-.8, Math.min(.8, (draw.toScreen(x, y)[0] / (canvas.clientWidth || 1) - .5) * 1.4));
    const play = (name) => { if (near) sound.play(name, my ? 0 : pan); };
    if (type === 'jump' || type === 'land') { if (id !== state.me) { draw.burst('dust', x, y); if (far < 6) sound.play(type, pan); } }
    else if (type === 'bonk' || type === 'brick') { face(id, 'kinh'); draw.burst('hit', x, y); draw.say(type === 'bonk' ? 'BỐP!' : 'CỐP!', x, y); play('bonk'); if (my) { draw.shake(.8); buzz(70); } }
    else if (type === 'crash') { face(id, 'kinh'); draw.burst('hit', x, y); draw.say('RẦM!', x, y, '#ffb02e'); play('bonk'); if (my) { draw.shake(1); buzz(90); } }
    else if (type === 'boing') { draw.poke(x, y, time0); draw.burst('sparkle', x, y); draw.say('TƯNG!', x, y, '#8cf05a'); play('boing'); if (my) { draw.shake(.4); buzz(40); } }
    else if (type === 'spring') { draw.burst('confetti', x, y); draw.say('VÈOOO!', x, y, '#8fd8ff'); play('boing'); if (my) buzz(40); }
    else if (type === 'ram') { face(id, 'buon'); gloat(id, other); draw.burst('hit', x, y); draw.say('HÚC!', x, y, '#ff8fab'); play('slap'); comment('ram', id, other); if (my) { draw.shake(.7); buzz(60); } }
    else if (type === 'bump') { draw.burst('dust', x, y); play('kick'); }
    else if (type === 'fall') {
      face(id, 'buon', 3);
      draw.burst('splash', x, y); play('fall');
      comment(latest.map.shortcuts.some((r) => inRect(r, x, y)) ? 'shortcut' : 'fall', id);
      if (my) buzz([40, 40, 80]);
    } else if (type === 'respawn') { draw.burst('puff', x, y); if (id === state.me) sound.play('respawn'); }
    else if (type === 'checkpoint') { draw.burst('sparkle', x, y); if (id === state.me) { sound.play('checkpoint'); draw.say('Qua cổng!', x, y, '#5cff8d'); } }
    else if (type === 'finish') {
      draw.burst('confetti', x, y); play('finish');
      face(id, 'lanh', 8);
      if (other === '1') sound.play('cheer');
      const line = el('p', my ? 'me' : '', `🏁 ${who(id)} về đích hạng ${other}`);
      feed.append(line);
      while (feed.childElementCount > 3) feed.firstChild.remove();
      setTimeout(() => line.remove(), 3200);
      if (id === state.me) { shout(`VỀ ĐÍCH! Hạng ${other}`, 3000); sound.play('win'); buzz([50, 60, 120]); }
    } else if (type === 'pickup') { draw.burst('sparkle', x, y); if (id === state.me) { sound.play('pickup'); draw.say(`${ITEM[other][0]} ${ITEM[other][1]}`, x, y, '#fff'); } }
    else if (type === 'use:banana') play('drop');
    else if (type === 'use:slime') { draw.burst('slime', x, y); play('splat'); }
    else if (type === 'use:bomb') play('whoosh');
    else if (type === 'use:boost' || type === 'pad') { draw.burst('puff', x, y); play('whoosh'); }
    else if (type === 'boom') { draw.burst('boom', x, y); draw.say('BÙM!', x, y, '#ffb02e'); if (far < 20) { sound.play('boom', pan); draw.shake(far < 8 ? 1.1 : .4); } }
    else if (type === 'blasted') { face(id, 'kinh'); gloat(id, other); comment(id === other ? 'own' : 'blasted', id, other); if (id === state.me) buzz(120); }
    else if (type === 'slip') { face(id, 'buon'); gloat(id, other); draw.say('TRƯỢT!', x, y, '#ffe135'); play('slip'); comment(id === other ? 'own' : 'slip', id, other); if (my) buzz(60); }
    else if (type === 'crack') { if (far < 7) sound.play('crack', pan); }
  }

  // ---------- vẽ mỗi khung hình ----------
  const lerp = (a, b, k) => a + (b - a) * k;
  /** Người khác: nội suy giữa hai ảnh chụp quanh thời điểm đang vẽ. */
  function sample(id, n) {
    let a = null, b = null;
    for (let i = snaps.length - 1; i >= 0; i--) {
      const p = snaps[i].players.get(id);
      if (!p) continue;
      if (snaps[i].n >= n) b = [snaps[i].n, p];
      else { a = [snaps[i].n, p]; break; }
    }
    if (!a || !b) return (b ?? a)?.[1];
    const k = (n - a[0]) / (b[0] - a[0]), p = a[1], q = b[1];
    if (Math.hypot(q[1] - p[1], q[2] - p[2]) > 3) return k < .5 ? p : q; // vừa hồi sinh
    const turn = Math.atan2(Math.sin(q[6] - p[6]), Math.cos(q[6] - p[6]));
    return [id, lerp(p[1], q[1], k), lerp(p[2], q[2], k), lerp(p[3], q[3], k), q[4], q[5], p[6] + turn * k, q[7], q[8], q[9]];
  }

  function bodies(dt) {
    const list = [];
    for (const p of state.players) {
      let row = latest.players.has(p.id) && sample(p.id, renderN);
      const own = p.id === state.me && pred;
      if (!row && !own) continue;
      let x, y, z, face, flags, cp;
      if (own) {
        const k = driving() ? Math.min(1, acc / STEP) : 1;
        x = lerp(prev.x, pred.x, k) + error.x; y = lerp(prev.y, pred.y, k) + error.y; z = lerp(prev.z, pred.z, k);
        face = pred.face; cp = pred.cp;
        flags = (pred.fall ? 1 : 0) | (pred.stun ? 2 : 0) | (pred.slip ? 4 : 0) | (pred.boost ? 8 : 0) | (pred.inv ? 16 : 0) | (pred.done ? 32 : 0) | (pred.slow ? 128 : 0) | (pred.sprinting ? 256 : 0);
      } else [, x, y, z, , , face, flags, cp] = row;
      let walk = walks.get(p.id);
      if (!walk) walks.set(p.id, walk = { x, y, phase: 0 });
      const moved = Math.hypot(x - walk.x, y - walk.y);
      if (moved < 2) walk.phase += moved * 3.2;
      walk.x = x; walk.y = y;
      // chạy nhanh thì tung bụi
      if (flags & 256 && z <= 0 && Math.random() < dt * 9) draw.burst('dust', x - Math.cos(face) * .4, y - Math.sin(face) * .4);
      const l = look(p.look), hurt = oops.get(p.id), loud = shouts.get(p.id);
      const wow = hurt?.until > time0 ? hurt.mask : null, talk = loud?.until > time0 ? loud.kind : null;
      list.push({ id: p.id, name: p.name, x, y, z: flags & 1 ? 0 : z, fall: flags & 1 ? z : 0, face, flags, cp, me: p.id === state.me, shirt: hex(l.shirt), skin: hex(l.skin), hat: l.hair ? hex(l.hair) : HATS[l.hat] ?? '#444', mask: wow ?? p.mask, big: !!wow, emote: talk, say: talk ? EMOTES[talk].text : '', walk: walk.phase });
    }
    return list;
  }

  /** Thứ tự đang chạy, cùng cách xếp với máy chủ. */
  function order(list) {
    const placed = (b) => latest.players.get(b.id)?.[9] || Infinity;
    const gate = (b) => (CHECKPOINTS[b.cp]?.x ?? FINISH_X) - b.x;
    return [...list].sort((a, b) => (placed(a) === placed(b) ? b.cp - a.cp || gate(a) - gate(b) : placed(a) - placed(b)));
  }

  function shout(text, ms = 900) {
    bigUntil = performance.now() + ms;
    if (text === shownBig) return;
    shownBig = big.textContent = text;
    big.classList.remove('pop');
    void big.offsetWidth; // chạy lại hiệu ứng bật
    big.classList.add('pop');
  }

  function paintHud(ranking, n, now) {
    const left = Math.max(0, RACE_TICKS - Math.max(0, n)) / TICKS_PER_SECOND;
    time.textContent = clock(Math.ceil(left));
    time.classList.toggle('urgent', left < 15 && state.phase === 'racing');
    sound.setHurry(left < 15 && state.phase === 'racing');

    intro.hidden = !(state.phase === 'countdown' && n < -TICKS_PER_SECOND);
    if (!intro.hidden) {
      intro.children[1].textContent = latest.map.name;
      intro.children[2].textContent = latest.map.blurb;
    }
    if (state.phase === 'countdown' || (state.phase === 'racing' && n < 20)) {
      const count = n < 0 ? Math.ceil(-n / TICKS_PER_SECOND) : 0;
      if (count !== beeped) { sound.play(count ? 'beep' : 'whistle'); beeped = count; }
      shout(count ? String(count) : 'CHẠY!', 300);
    }
    if (shownBig && now > bigUntil) { shownBig = big.textContent = ''; }
    help.hidden = !inRace() || state.phase === 'result' || root.classList.contains('touch'); // nằm góc dưới suốt ván, không che đường

    for (const b of ranking) {
      let dot = dots.get(b.id);
      if (!dot) { dot = el('i'); dots.set(b.id, dot); }
      if (dot.parentNode !== bar.firstChild) bar.firstChild.append(dot);
      dot.style.left = `${Math.max(0, Math.min(1, b.x / FINISH_X)) * 100}%`;
      dot.style.background = b.shirt;
      dot.classList.toggle('me', b.me);
    }
    for (const [id, dot] of dots) if (!ranking.some((b) => b.id === id)) { dot.remove(); dots.delete(id); }

    const own = ranking.findIndex((b) => b.me);
    if (pred && me) {
      placeText.textContent = `${own ? '' : '👑 '}Hạng ${own + 1}/${ranking.length} · cổng ${pred.cp}/${CHECKPOINTS.length}`;
      placeText.classList.toggle('first', own === 0);
      slots.forEach((slot, i) => {
        const item = me.items[i];
        const text = item ? `${ITEM[item][0]} ${ITEM[item][1]}` : i ? 'Trống' : 'Nhặt hộp ?';
        if (slot.textContent !== text) slot.textContent = text;
        slot.classList.toggle('has', !!item);
        slot.classList.toggle('cool', !!item && me.cool > 0);
        slot.dataset.key = item && !i ? 'E' : '';
      });
      stamina.firstChild.style.width = `${Math.round(pred.stamina * 100)}%`;
      stamina.classList.toggle('tired', pred.tired);
    }

    commentate(ranking, n, left, now);
    if (now - paintedAt < 200) return;
    paintedAt = now;
    const rows = ranking.map((b, i) => ({ b, i })).filter(({ b, i }) => i < (draw.turned() ? 3 : 6) || b.me);
    rank.replaceChildren(...rows.map(({ b, i }) => {
      const li = el('li', b.me ? 'me' : ''), dot = el('i');
      dot.style.background = b.shirt;
      li.append(el('b', '', `${i + 1}`), dot, el('span', '', `${b.name}${latest.players.get(b.id)?.[9] ? ' 🏁' : b.flags & 64 ? ' 💤' : ''}`));
      return li;
    }));
  }

  function commentate(ranking, n, left, now) {
    if (state.phase !== 'racing' || n < 4 * TICKS_PER_SECOND || !ranking.length) return;
    const first = ranking[0];
    if (mc.leader !== first.id && now - (mc.at ?? 0) > 6000) {
      if (mc.leader && !latest.players.get(first.id)?.[9]) { mc.at = now; comment('lead', first.id); }
      mc.leader = first.id;
    }
    if (!mc.tail && n > 30 * TICKS_PER_SECOND && ranking.length > 2) { mc.tail = true; comment('tail', ranking.at(-1).id); }
    if (!mc.hurry && left <= 15) { mc.hurry = true; comment('hurry'); }
  }

  function frame(now) {
    if (!visible) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.25, Math.max(0, now - lastFrame) / 1000);
    lastFrame = now;
    time0 += dt;
    if (canvas.clientWidth && Math.abs(canvas.width / Math.min(2, devicePixelRatio || 1) - canvas.clientWidth) > 2) draw.resize();
    if (!latest) return draw.frame({ map: mapById(), tick: 0, bodies: [], boxes: '', traps: [], tiles: new Map(), bombs: [], passed: 0, clock: time0 }, dt);

    const est = latest.n + Math.min(10, (now - latestAt) / STEP);
    const follow = (value, target) => (Math.abs(target - value) > 10 ? target : value + dt * TICKS_PER_SECOND + (target - value - dt * TICKS_PER_SECOND) * Math.min(1, dt * 4));
    renderN = follow(renderN, est - 2.2);
    if (driving()) {
      acc = Math.min(250, acc + dt * 1000);
      while (acc >= STEP) { acc -= STEP; tickInput(); }
    } else acc = 0;
    // vật cản vẽ theo đúng thời điểm của nhân vật mình, không thì thấy né rồi vẫn trúng
    worldN = follow(worldN, driving() ? latest.n + pending.length - 1 + acc / STEP : renderN);
    const fade = Math.exp(-dt / .1);
    error.x *= fade; error.y *= fade;

    const list = bodies(dt), ranking = order(list);
    const self = list.find((b) => b.me);
    // về đích rồi, hoặc đang đứng xem, thì theo người dẫn đầu còn chạy
    const target = self && !(self.flags & 32) ? self : ranking.find((b) => !(b.flags & (32 | 64))) ?? self ?? ranking[0];
    if (target && !(target.flags & 1)) { draw.follow(target.x, target.y, dt, fresh); fresh = false; }

    // đang cầm bom thì vẽ sẵn chỗ bom sẽ rơi: theo chuột, không rê thì theo hướng mặt
    let drop = null;
    if (driving() && self && state.phase === 'racing' && me.items[0] === 'bomb' && !(self.flags & 32)) {
      const a = aim() ?? self.face;
      drop = [self.x + Math.cos(a) * BOMB_THROW, self.y + Math.sin(a) * BOMB_THROW, BOMB_RADIUS];
    }
    draw.frame({
      aim: drop,
      map: latest.map, tick: worldN, bodies: list, boxes: latest.boxes, traps: latest.traps, bombs: latest.bombs,
      tiles: driving() ? sim.tiles : latest.tiles, passed: self?.cp ?? 0, clock: time0,
    }, dt);
    paintHud(ranking, est, now);
  }

  // ---------- bảng kết quả ----------
  function confetti() {
    const box = el('div', 'rconfetti');
    for (let i = 0; i < 48; i++) {
      const bit = el('i');
      bit.style.left = `${Math.random() * 100}%`;
      bit.style.background = ['#ffe135', '#ff3d81', '#4ecdc4', '#5cff8d', '#b794f6'][i % 5];
      bit.style.animationDelay = `${Math.random() * 1.6}s`;
      bit.style.animationDuration = `${2.2 + Math.random() * 1.6}s`;
      box.append(bit);
    }
    return box;
  }

  function showResults() {
    const r = state.race;
    if (!r) return;
    const host = state.hostId === state.me;
    const key = `${round} ${host} ${JSON.stringify(r)}`;
    result.hidden = false;
    big.textContent = shownBig = '';
    if (key === resultKey) return;
    resultKey = key;

    const podium = el('div', 'rpodium');
    for (const i of [1, 0, 2]) {
      const row = r.rows[i];
      if (!row) continue;
      const step_ = el('div', `p${i + 1}`), face = el('i');
      face.style.backgroundColor = hex(look(row.look).shirt);
      face.style.backgroundImage = `url(/masks/${['lanh', 'cuoi', 'dien'][i]}.webp?v=2)`;
      face.style.borderColor = hex(look(row.look).skin);
      face.dataset.medal = ['👑', '🥈', '🥉'][i];
      step_.append(face, el('b', '', row.name), el('small', '', row.time === null ? `${Math.round(row.progress * 100)}% đường` : seconds(row.time)), el('span', '', `${i + 1}`));
      podium.append(step_);
    }

    const table = el('table'), body = el('tbody'), head = el('tr');
    head.append(...['#', 'Tên', 'Về đích', 'Ván này', 'Tổng'].map((t) => el('th', '', t)));
    table.append(el('thead'), body);
    table.firstChild.append(head);
    body.append(...r.rows.map((row) => {
      const tr = el('tr', row.id === state.me ? 'me' : '');
      tr.append(el('td', '', String(row.rank)), el('td', '', row.name), el('td', '', row.left ? 'bỏ cuộc' : row.time === null ? `${Math.round(row.progress * 100)}%` : seconds(row.time)), el('td', '', `+${row.points}`), el('td', '', String(row.total)));
      return tr;
    }));

    const facts = el('ul', 'rfacts');
    const { falls, hits, hurt } = r.records;
    if (falls) facts.append(el('li', '', `🕳️ Vô địch giả lập rơi hố: ${falls.name} (${falls.count} lần)`));
    if (hits) facts.append(el('li', '', `😈 Trùm phá bạn: ${hits.name} (${hits.count} cú)`));
    if (hurt) facts.append(el('li', '', `🤕 Bao cát của cả làng: ${hurt.name} (${hurt.count} lần ăn đòn)`));

    const actions = el('div', 'ractions');
    const button = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; actions.append(b); return b; };
    if (host) {
      button('Chơi lại', 'primary', () => send({ t: 'start' }));
      button('Về sảnh', '', () => send({ t: 'lobby' }));
    } else {
      actions.append(el('p', '', 'Chờ chủ bàn bấm Chơi lại'));
      button('Đóng', '', dismiss);
    }
    const card = el('div', 'rcard');
    const winner = r.rows[0];
    card.append(el('h2', '', winner?.time != null ? `${winner.name} về nhất!` : 'Không ai về kịp!'), podium, facts, table, actions);
    // pháo giấy chỉ rơi lúc bảng vừa hiện; bảng vẽ lại giữa chừng thì thôi
    const party = confettiRound === round ? [] : [confetti()];
    confettiRound = round;
    result.replaceChildren(...party, card);
    if (winner?.id !== state.me && r.rows.some((row) => row.id === state.me)) {
      const rankOfMine = r.rows.findIndex((row) => row.id === state.me);
      if (rankOfMine === r.rows.length - 1 && r.rows.length > 2) { sound.play('trombone'); toast('Bét bảng. Lần sau đừng tin đường tắt.'); }
    }
  }

  return {
    sync,
    message,
    emote(id, kind) {
      if (!EMOTES[kind]) return;
      shouts.set(id, { kind, until: time0 + 2.2 });
      sound.play(EMOTES[kind].fx);
    },
    get open() { return visible; },
    /** Đang đứng xem mà thu lại rồi thì mở ra lại. */
    show() { if (state) { forced = state.round; dismissed = 0; sync(state); } },
    reset() { state = null; round = dismissed = forced = 0; update(); clear(); },
  };
}

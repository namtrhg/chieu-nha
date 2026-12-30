// Phần máy khách của Đua Kart: nhận phím, đoán trước xe mình bằng đúng vật lý của máy chủ, tính trước xe người khác, vẽ HUD và bảng kết quả.
// Máy chủ quyết mọi thứ. Ở đây đoán sai thì ảnh chụp kế tiếp kéo về cho đúng.
import { DRIFT_LEVELS, KEY, MAX_COINS, TICK, driftLevel, heightOf, step } from '/shared/gp/car.js';
import { ITEMS } from '/shared/gp/items.js';
import { CIRCUITS, CIRCUIT_IDS, LAPS, locate, pointAt, trackById } from '/shared/gp/track.js';
import { GP_TICKS } from '/shared/gp/race.js';
import { EMOTES } from '/shared/fun.js';
import { createEngine } from './audio.js';
import { createSplits, nextCorner } from './timing.js';
import { teamOf } from './car3d.js';
import { CAMERAS, CAMERA_NAMES, createWorld } from './world.js';
import { createHighlights } from './highlights.js';

const STEP = TICK * 1000;
const PHASES = ['countdown', 'racing', 'finished', 'result'];
const CODES = {
  KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift', KeyE: 'item', KeyR: 'reset',
};
const TAUNTS = [['leu', '😝'], ['mua', '💃'], ['khoc', '😭'], ['lay', '🙏'], ['vo', '👏']];
/** Câu bình luận theo mức đùa của bàn (0 lịch sự, 1 vui, 2 cà khịa). {a} người chịu trận, {b} người kia. */
const LINES = {
  crash: [['{a} va chạm với {b}'], ['{a} và {b} hôn đuôi nhau!', '{a} với {b} tranh nhau một chỗ'], ['{a} và {b} lái xe hay lái bò?', '{a} húc {b}, bảo hiểm nào chịu nổi']],
  wall: [['{a} chạm rào'], ['{a} hôn rào!', '{a} thử độ bền của rào'], ['{a} tưởng rào là đường', '{a} phá của, rào mới sơn']],
  fastest: [['{a} chạy vòng nhanh nhất'], ['🟣 {a} chạy vòng nhanh nhất!'], ['🟣 {a} đạp lút ga, vòng nhanh nhất!']],
  finish: [['{a} về đích hạng {b}'], ['🏁 {a} về đích hạng {b}'], ['🏁 {a} lết về hạng {b}']],
  'hit:dep': [['{a} trúng dép của {b}'], ['🩴 {a} ăn nguyên chiếc dép của {b}', '🩴 {b} ném dép trúng phóc {a}'], ['🩴 {b} dạy {a} một bài bằng dép', '🩴 {a} bị {b} phang dép, khỏi cãi']],
  'hit:dua': [['{a} giẫm vỏ dưa của {b}'], ['🍉 {a} trượt vỏ dưa của {b}', '🍉 {a} xoay mòng mòng nhờ {b}'], ['🍉 {a} đi đua hay đi ăn dưa? Cảm ơn {b}']],
  'hit:loa': [['{a} bị loa phường làm chậm'], ['📢 {a} đứng hình nghe loa phường của {b}'], ['📢 {b} phát loa, {a} phải ngồi nghe']],
  'hit:cf': [['{a} bị {b} húc văng'], ['☕ {b} phê cà phê, húc văng {a}'], ['☕ {b} uống cà phê đậm rồi đi húc người ta, khổ thân {a}']],
  block: [['{a} đỡ được một đòn'], ['⛑️ {a} có nón, miễn nhiễm!'], ['⛑️ {a} đội nón đúng quy định, đòn nào cũng đỡ']],
};
/** Tiếng kêu khi dùng đồ. */
const USE_SOUND = { ot: 'whoosh', ot3: 'whoosh', dep: 'whoosh', dua: 'squeak', non: 'boing', cf: 'whoosh', loa: 'horn', xu: 'coin' };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lapClock = (t) => (t == null ? '–:––.–––' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`);
const saved = (key, def) => localStorage.getItem(key) ?? def;

/** Hình đường đua thu nhỏ: đường dẫn SVG nằm gọn trong khung rộng w cao h. */
function outline(track, w, h, pad = 6) {
  const xs = track.samples.map((p) => p.x), ys = track.samples.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0));
  const at = (x, y) => [w / 2 + (x - (x0 + x1) / 2) * k, h / 2 + (y - (y0 + y1) / 2) * k];
  const d = track.samples.filter((_, i) => i % 3 === 0).map((p, i) => `${i ? 'L' : 'M'}${at(p.x, p.y).map((v) => v.toFixed(1)).join(' ')}`).join('') + 'Z';
  return { d, at };
}
function svg(tag, attrs) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) e.setAttribute(name, value);
  return e;
}

/** Thẻ chọn đường và danh sách người trong sảnh chờ. */
export function lobbyBox(list, { choice = 'random', host = false, onPick = () => {} } = {}) {
  const box = el('div', 'rlobby globby'), title = el('div', 'rtitle'), maps = el('div', 'rmaps'), row = el('div'), ul = el('ul');
  title.append(el('b', '', 'ĐUA KART'), el('small', '', `${LAPS} vòng · drift, xu, hộp đồ`));
  for (const id of ['random', ...CIRCUIT_IDS]) {
    const b = el('button', `rmap ${id}${id === choice ? ' on' : ''}`);
    b.type = 'button';
    b.disabled = !host;
    b.setAttribute('aria-pressed', String(id === choice));
    if (id === 'random') b.append(el('i', '', '🎲'));
    else {
      const art = svg('svg', { viewBox: '0 0 80 40', 'aria-hidden': 'true' });
      art.append(svg('path', { d: outline(trackById(id), 80, 40, 3).d }));
      b.append(art);
    }
    b.append(el('span', '', CIRCUITS[id]?.name ?? 'Bốc thăm'));
    b.onclick = () => onPick(id);
    row.append(b);
  }
  const blurb = CIRCUITS[choice] ? `${CIRCUITS[choice].blurb} Một vòng ${Math.round(trackById(choice).length)} m.` : 'Mỗi chặng một đường, hên xui.';
  maps.append(row, el('p', 'rblurb', blurb));
  ul.append(...list.map((p) => {
    const li = el('li', p.me ? 'me' : '');
    li.append(el('b', '', p.name));
    if (p.host) li.append(el('small', '', 'chủ bàn'));
    if (p.score) li.append(el('small', '', `${p.score} điểm`));
    li.append(el('span', p.ready ? 'ok' : '', !p.online ? 'mất mạng' : p.ready ? '✓ sẵn sàng' : 'chưa sẵn sàng'));
    return li;
  }));
  box.append(title, maps, ul);
  return box;
}

export function createGp({ send, toast, buzz, sound, view, onChange }) {
  const coarse = matchMedia('(pointer: coarse)');
  // ---------- khung màn ----------
  const root = el('section');
  root.id = 'gp';
  root.hidden = true;
  root.setAttribute('aria-label', 'Đua Kart');
  const canvas = el('canvas');
  const names = el('div', 'gnames'), tower = el('ol', 'gtower'), timing = el('div', 'gtiming'), feed = el('div', 'gfeed');
  const posBox = el('div', 'gpos'), posNum = el('b'), posOf = el('small'), lapText = el('b'), clock = el('div', 'gclock'), lapNow = el('span'), delta = el('em'), lapBest = el('small'), secs = el('div', 'gsecs');
  posBox.append(posNum, posOf);
  clock.append(lapNow, delta);
  for (const label of ['S1', 'S2', 'S3']) secs.append(el('i', '', label));
  timing.append(posBox, lapText, clock, lapBest, secs);
  const corner = el('div', 'gcorner'), cornerIcon = el('b'), cornerText = el('span');
  corner.append(cornerIcon, cornerText);
  corner.hidden = true;
  const battle = el('div', 'gbattle'), chasing = el('span', 'front'), chased = el('span', 'rear');
  battle.append(chasing, chased);
  const dash = el('div', 'gdash'), gauge = el('div', 'gcoins'), speed = el('b', 'gspeed'), slot = el('div', 'gslot'), slotIcon = el('b'), slotName = el('small');
  const meter = el('div', 'gmeter'), meterFill = el('u'), driftTag = el('em', '', 'DRIFT'), towTag = el('em', '', 'NÚP GIÓ'), starTag = el('em', '', 'BẤT TỬ');
  for (let i = 0; i < MAX_COINS; i++) gauge.append(el('i'));
  slot.append(slotIcon, slotName);
  meter.append(meterFill);
  const tags = el('div', 'gtags');
  tags.append(driftTag, towTag, starTag);
  const readout = el('div', 'gread');
  const kmh = el('small', '', 'km/h');
  readout.append(speed, kmh);
  dash.append(battle, gauge, slot, readout, meter, tags);
  const map = svg('svg', { viewBox: '0 0 160 130', class: 'gmap', 'aria-hidden': 'true' });
  const lights = el('div', 'glights'), big = el('div', 'gbig'), intro = el('div', 'gintro'), help = el('div', 'ghelp'), result = el('div', 'gresult');
  for (let i = 0; i < 5; i++) { const column = el('i'); column.append(el('b'), el('b')); lights.append(column); }
  intro.append(el('small', '', 'Chặng đua'), el('b'), el('span'));
  const tools = el('div', 'gtools'), camBtn = el('button', 'gbtn'), lineBtn = el('button', 'gbtn'), gasBtn = el('button', 'gbtn'), mute = el('button', 'gbtn'), closeBtn = el('button', 'gbtn', 'Đóng'), leaveBtn = el('button', 'gbtn', 'Rời bàn');
  const menuBtn = el('button', 'gbtn gmore', '⋯'), menu = el('div', 'gmenu');
  for (const b of [camBtn, lineBtn, gasBtn, mute, closeBtn, leaveBtn, menuBtn]) b.type = 'button';
  menuBtn.setAttribute('aria-label', 'Tuỳ chọn');
  menu.append(gasBtn, lineBtn, mute, leaveBtn);
  tools.append(camBtn, closeBtn, menuBtn, menu);
  const taunts = el('div', 'gtaunts'), tauntBtn = el('button', 'more', '💬');
  tauntBtn.type = 'button';
  tauntBtn.setAttribute('aria-label', 'Cà khịa');
  taunts.append(tauntBtn);
  const touch = el('div', 'gtouch'), wheel = el('div', 'gwheel'), knob = el('i'), pads = el('div', 'gpads');
  wheel.append(el('span', '', '◀'), knob, el('span', '', '▶'));
  touch.append(wheel, pads);
  const coach = el('div', 'gcoach'); // một câu mách lúc sắp xuất phát, cho người chơi lần đầu
  root.append(canvas, names, tower, timing, feed, map, dash, taunts, corner, lights, big, intro, coach, help, touch, tools, result);
  document.body.append(root);

  // ---------- trạng thái ----------
  let world = null, engine = null, broken = false;
  let state = null, visible = false, dismissed = 0, forced = 0, round = 0;
  let latest = null, latestAt = 0, me = null, track = null, mapFor = null;
  let pred = null, prev = null, pending = [], seq = 0, acc = 0, error = { x: 0, y: 0, h: 0 };
  let renderN = 0, raf = 0, lastFrame = 0, clockT = 0;
  let shownBig = '', bigUntil = 0, litBefore = 0, wentAt = -1, paintedAt = 0, resultKey = '', finishedAt = 0, lastLapSaid = false, tauntedAt = 0;
  const shown = new Map(), teams = new Map(), labels = new Map(), dots = new Map(), shouts = new Map(), dists = new Map(), moved = new Map();
  let splits = null, marks = [], split = null, frozen = null, fastestId = null, purple = null, posWas = 0, offSince = 0, tauntTimer = 0;
  let cam = CAMERAS.includes(saved('gpCam')) ? saved('gpCam') : 'chase', spectate = 'tv';
  let guide = saved('gpLine', 'on') === 'on', autoGas = saved('gpAuto2', 'off') === 'on';
  let rolling = false, rankWas = 0;
  const highlights = createHighlights(canvas);

  const mine = () => state?.players.find((p) => p.id === state.me);
  const inRace = () => !!mine()?.inRound;
  const finished = () => !!(latest?.players.get(state?.me)?.[6] & 32);
  const driving = () => visible && inRace() && !!pred && !finished() && (state.phase === 'countdown' || state.phase === 'racing');
  const impact = (x, y, mine, hard) => { world.impact(x, y, mine, hard); highlights.bump(x, y, hard); };

  // ---------- điều khiển ----------
  const held = new Set(), pressed = new Set(), touching = new Set();
  let wheelId = null, wheelFrom = 0, steerTouch = 0, padA = null, padBits = 0, padWas = [];

  function release() {
    const busy = held.size || pressed.size || touching.size || wheelId !== null;
    held.clear(); pressed.clear(); touching.clear();
    wheelId = null; steerTouch = 0; knob.style.transform = '';
    if (busy && driving()) send({ t: 'ri', s: ++seq, k: 0, a: null }); // chuyển tab thì buông ga
  }
  function setCam(next) {
    if (inRace() && !finished()) { cam = next; localStorage.setItem('gpCam', cam); }
    else spectate = next;
    paintTools();
    say(`Góc nhìn: ${CAMERA_NAMES[next]}`);
  }
  const nextCam = () => setCam(CAMERAS[(CAMERAS.indexOf(inRace() && !finished() ? cam : spectate) + 1) % CAMERAS.length]);
  function toggleLine() { guide = !guide; localStorage.setItem('gpLine', guide ? 'on' : 'off'); paintTools(); say(guide ? 'Hiện đường chạy' : 'Ẩn đường chạy'); }
  function toggleGas() { autoGas = !autoGas; localStorage.setItem('gpAuto2', autoGas ? 'on' : 'off'); paintTools(); say(autoGas ? 'Tự ga: bật' : 'Tự ga: tắt'); }
  function taunt(kind) {
    if (!inRace() || state.phase === 'result' || performance.now() - tauntedAt < 2500) return;
    tauntedAt = performance.now();
    send({ t: 'emote', kind });
  }
  function openTaunts(on) {
    taunts.classList.toggle('open', on);
    clearTimeout(tauntTimer);
    if (on) tauntTimer = setTimeout(() => openTaunts(false), 5000);
  }
  tauntBtn.onclick = () => { openTaunts(!taunts.classList.contains('open')); tauntBtn.blur(); };
  const openMenu = (on) => { menu.hidden = !on; menuBtn.setAttribute('aria-expanded', String(on)); };
  openMenu(false);
  canvas.addEventListener('pointerdown', () => { openMenu(false); openTaunts(false); });
  TAUNTS.forEach(([kind, icon], i) => {
    const b = el('button', '', icon);
    b.type = 'button';
    b.title = `${EMOTES[kind].name} (phím ${i + 1})`;
    b.setAttribute('aria-label', EMOTES[kind].name);
    b.onclick = () => { taunt(kind); openTaunts(false); b.blur(); };
    taunts.append(b);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Meta') release(); // macOS nuốt mất keyup khi đang giữ Cmd
    if (!visible || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, dialog')) return;
    const emote = TAUNTS[/^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1] - 1];
    if (emote) { e.preventDefault(); if (!e.repeat) taunt(emote[0]); return; }
    if (e.key === 'Escape') { openMenu(false); openTaunts(false); return; }
    if (state.phase === 'result') return;
    const extra = { KeyC: nextCam, KeyL: toggleLine }[e.code];
    if (extra) { e.preventDefault(); if (!e.repeat) extra(); return; }
    const name = CODES[e.code];
    if (!name) return;
    // đang đua thì Space luôn là drift, không được bấm trúng cái nút vừa click
    if (e.code === 'Space' && !driving() && e.target.closest?.('button')?.matches(':focus-visible')) return;
    e.preventDefault();
    root.classList.remove('touch');
    held.add(e.code);
    if (!e.repeat) pressed.add(name);
  }, { capture: true });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  addEventListener('resize', () => { if (visible) world?.resize(); });

  // chạm: bên trái kéo ngang để lái, bên phải là các bàn đạp
  function turn(x) {
    steerTouch = clamp((x - wheelFrom) / 62);
    knob.style.transform = `translateX(${steerTouch * 46}px)`;
  }
  wheel.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    wheelId = e.pointerId; wheelFrom = e.clientX;
    wheel.setPointerCapture(e.pointerId);
    turn(e.clientX);
  });
  wheel.addEventListener('pointermove', (e) => { if (e.pointerId === wheelId) turn(e.clientX); });
  const wheelOff = (e) => { if (e.pointerId === wheelId) { wheelId = null; steerTouch = 0; knob.style.transform = ''; } };
  wheel.addEventListener('pointerup', wheelOff);
  wheel.addEventListener('pointercancel', wheelOff);
  const pedals = {};
  for (const [name, text] of [['reset', '↺'], ['item', 'ĐỒ'], ['brake', 'PHANH'], ['drift', 'DRIFT'], ['gas', 'GA']]) {
    const b = pedals[name] = el('button', `gpad ${name}`, text);
    b.type = 'button';
    const off = () => touching.delete(name);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); touching.add(name); pressed.add(name); });
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    pads.append(b);
  }
  root.classList.toggle('touch', coarse.matches);
  root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') root.classList.add('touch'); });

  function gamepad() {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) { padA = null; padBits = 0; return; }
    const down = (i) => pad.buttons[i]?.value > .15, x = pad.axes[0] ?? 0;
    padA = Math.abs(x) > .1 ? clamp((x - Math.sign(x) * .1) / .85) : padA === null ? null : 0;
    padBits = (down(7) || down(0) ? KEY.gas : 0) | (down(6) || down(1) ? KEY.brake : 0) | (down(5) ? KEY.drift : 0) | (down(2) || down(4) ? KEY.item : 0) | (down(8) ? KEY.reset : 0);
    if (down(3) && !padWas[3]) nextCam();
    padWas = [false, false, false, down(3)];
  }

  function keys(live) {
    let k = padBits;
    for (const code of held) k |= KEY[CODES[code]] ?? 0;
    for (const name of [...pressed, ...touching]) k |= KEY[name] ?? 0;
    // Lúc đếm đèn không tự ga (kẻo chết máy). Giữ DRIFT trên màn chạm thì ngón cái hết rảnh để giữ GA; đạp phanh thì thôi ga.
    if (live && (autoGas || touching.has('drift')) && !(k & KEY.brake)) k |= KEY.gas;
    return k;
  }
  function tickInput() {
    const s = ++seq;
    const live = latest.n + pending.length + 1 > 0;
    const k = keys(live);
    let a = wheelId !== null ? steerTouch : padA === null || held.size ? null : padA;
    if (a !== null) a = Math.round(a * 100) / 100;
    send({ t: 'ri', s, k, a });
    pressed.clear();
    pending.push({ s, k, a });
    if (pending.length > 20) pending.shift();
    prev = { x: pred.x, y: pred.y, h: pred.h };
    const tricked = pred.trick, level = driftLevel(pred);
    for (const event of step(pred, { k, a }, track, { live, tow: me.tow })) {
      if (event === 'wall') { impact(pred.x, pred.y, true, Math.min(1.2, .4 + pred.u / 60)); engine.hit(); buzz(70); }
      else if (event === 'turbo') { sound.play('whoosh'); buzz(30); if (level === 3) highlights.mark('drift', 55, 'Drift cấp 3'); }
      else if (event === 'pad') sound.play('whoosh');
      else if (event === 'hop') buzz(15);
      else if (event === 'jump') sound.play('jump');
      else if (event === 'land') sound.play('land');
      else if (event === 'trick') { sound.play('whoosh'); say('🤸 ĐÁP ĐẸP, BỨT!', 900); buzz(40); }
      else if (event === 'rocket') { sound.play('whoosh'); say('🚀 XUẤT PHÁT TÊN LỬA!', 1300); buzz([30, 30, 60]); highlights.mark('rocket', 50, 'Xuất phát tên lửa'); }
      else if (event === 'stall') { sound.play('fart'); say('💨 CHẾT MÁY!', 1100); }
      else if (event === 'reset') { error = { x: 0, y: 0, h: 0 }; prev = { x: pred.x, y: pred.y, h: pred.h }; }
    }
    if (pred.trick && !tricked) { sound.play('boing'); say('🤸 LÀM TRÒ!', 600); highlights.mark('trick', 65, 'Làm trò trên không'); }
  }

  // ---------- hiện, ẩn ----------
  function wanted() {
    if (broken || !state || state.game !== 'congthuc' || !PHASES.includes(state.phase)) return false;
    if (forced === state.round) return true;
    return dismissed !== state.round && (inRace() || !view.roaming());
  }
  function update() {
    const on = wanted();
    if (on === visible) return;
    if (on && !world) {
      try {
        const low = coarse.matches || (navigator.deviceMemory ?? 8) <= 4;
        world = createWorld(canvas, { low });
        engine = createEngine();
      } catch {
        broken = true;
        toast('Máy này không dựng được đồ hoạ 3D nên không xem được chặng đua');
        return;
      }
    }
    visible = on;
    root.hidden = !on;
    document.body.classList.toggle('racing', on);
    view.pause(on); // sân 3D của bàn bị che kín thì khỏi vẽ
    release();
    if (on) {
      world.resize();
      world.reset();
      shown.clear();
      paintTools();
      lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(raf);
      engine.stop();
      sound.setHurry(false);
      highlights.clear(); // đóng bảng hay về sảnh là xoá ảnh
    }
  }

  function clear() {
    latest = me = pred = prev = null;
    pending = []; acc = 0; error = { x: 0, y: 0, h: 0 };
    renderN = 0; litBefore = 0; wentAt = -1; shownBig = ''; bigUntil = 0; resultKey = ''; finishedAt = 0; lastLapSaid = false; spectate = 'tv';
    shown.clear(); teams.clear(); shouts.clear(); dists.clear(); moved.clear();
    splits = split = frozen = fastestId = purple = null; marks = []; posWas = offSince = 0;
    corner.hidden = true; delta.textContent = '';
    openMenu(false); openTaunts(false);
    rolling = false; rankWas = 0;
    highlights.clear();
    for (const list of [labels, dots]) { for (const e of list.values()) e.remove(); list.clear(); }
    feed.replaceChildren();
    big.textContent = '';
    result.hidden = true;
    world?.reset();
  }

  /** Câu mách theo đúng cách đang chơi. */
  function coachLine(touching) {
    if (state.phase === 'countdown') return `Đèn thứ 5 sáng thì giữ ${touching ? 'GA' : 'W'}: xuất phát tên lửa. Giữ sớm quá là chết máy!`;
    return touching ? 'Kéo cần để lái, giữ GA. Vào cua giữ DRIFT, buông ra là bứt!' : 'W ga, ← → lái. Vào cua giữ Space, buông ra là bứt!';
  }
  function paintHelp() {
    const rows = [
      autoGas ? [['S'], 'phanh, lùi'] : [['W', 'S'], 'ga, phanh'],
      [['←', '→'], 'lái'],
      [['Space'], 'nhún, drift, làm trò'], [['E'], 'dùng đồ'], [['R'], 'về đường'], [['C'], 'góc nhìn'], [['L'], 'đường chạy'],
    ];
    help.replaceChildren(...rows.map(([caps, text]) => {
      const line = el('p');
      line.append(...caps.map((c) => el('kbd', '', c)), el('span', '', text));
      return line;
    }));
  }

  function paintTools() {
    const now = inRace() && !finished() ? cam : spectate;
    camBtn.textContent = `🎥 ${CAMERA_NAMES[now]}`;
    lineBtn.textContent = `🛣️ Đường chạy: ${guide ? 'bật' : 'tắt'}`;
    lineBtn.title = 'Phím L';
    lineBtn.setAttribute('aria-pressed', String(guide));
    mute.textContent = sound.enabled ? '🔊 Tiếng: bật' : '🔇 Tiếng: tắt';
    gasBtn.textContent = `⛽ Tự ga: ${autoGas ? 'bật' : 'tắt'}`;
    gasBtn.setAttribute('aria-pressed', String(autoGas));
    pedals.gas.hidden = autoGas;
    paintHelp();
  }
  const unfocus = (e) => { if (e.detail) e.currentTarget.blur(); }; // bấm chuột thì trả bàn phím lại cho xe
  camBtn.onclick = (e) => { unfocus(e); nextCam(); };
  menuBtn.onclick = (e) => { unfocus(e); openMenu(menu.hidden); };
  lineBtn.onclick = (e) => { unfocus(e); toggleLine(); };
  gasBtn.onclick = (e) => { unfocus(e); toggleGas(); };
  mute.onclick = (e) => { unfocus(e); sound.toggle(); paintTools(); };
  leaveBtn.onclick = (e) => {
    unfocus(e);
    if (!leaveBtn.dataset.sure) { leaveBtn.dataset.sure = '1'; leaveBtn.textContent = 'Bấm lần nữa để rời'; setTimeout(() => { delete leaveBtn.dataset.sure; leaveBtn.textContent = 'Rời bàn'; }, 3000); return; }
    delete leaveBtn.dataset.sure; leaveBtn.textContent = 'Rời bàn';
    document.getElementById('leaveBtn').click();
  };
  const dismiss = () => { dismissed = round; forced = 0; update(); onChange(); };
  closeBtn.onclick = dismiss;

  function sync(s) {
    state = s;
    if (s.game === 'congthuc' && PHASES.includes(s.phase) && s.round !== round) { round = s.round; clear(); }
    update();
    if (!visible) return;
    const playing = s.phase === 'countdown' || s.phase === 'racing';
    root.classList.toggle('over', s.phase === 'result');
    root.classList.toggle('watching', !inRace());
    closeBtn.hidden = inRace() && s.phase !== 'result';
    touch.hidden = !playing || !inRace();
    dash.hidden = s.phase === 'result';
    taunts.hidden = s.phase === 'result' || !inRace();
    if (s.phase === 'result') { engine.stop(); showResults(); }
    else { result.hidden = true; resultKey = ''; }
  }

  // ---------- nhận ảnh chụp ----------
  function message(m) {
    if (broken) return;
    if (latest && m.n < latest.n) clear();
    const before = latest;
    track = trackById(m.m);
    const players = new Map(m.p.map((p) => [p[0], p])), yaw = new Map();
    for (const [id, row] of players) {
      if (!teams.has(id)) teams.set(id, teams.size);
      const old = before?.players.get(id);
      if (old && m.n > before.n) yaw.set(id, clamp(wrap(row[3] - old[3]) / ((m.n - before.n) * TICK), -1.6, 1.6));
    }
    latest = { n: m.n, map: m.m, players, yaw, boxes: m.bx, coins: m.cx, objects: m.o };
    latestAt = performance.now();
    me = m.me;
    if (me && !finished()) reconcile(m);
    else { pred = prev = null; pending = []; }
    if (visible) for (const e of m.ev) happened(e);
  }

  /** Đứng lại đúng chỗ máy chủ nói, rồi chạy lại những phím máy chủ chưa nhận. */
  function reconcile(m) {
    const before = pred && { x: pred.x, y: pred.y, h: pred.h };
    pending = pending.filter((i) => i.s > me.ack).slice(-12);
    const car = { ...me.car };
    let from = { x: car.x, y: car.y, h: car.h };
    pending.forEach((input, i) => {
      from = { x: car.x, y: car.y, h: car.h };
      step(car, input, track, { live: m.n + 1 + i > 0, tow: me.tow });
    });
    pred = car;
    if (!before) { prev = from; return; }
    // lệch ít thì kéo về từ từ, lệch xa (bị húc, đặt lại) thì nhảy thẳng
    const dx = car.x - before.x, dy = car.y - before.y, dh = wrap(car.h - before.h);
    error.x -= dx; error.y -= dy; error.h -= dh;
    if (Math.hypot(error.x, error.y) > 6) error = { x: 0, y: 0, h: 0 };
    prev = { x: prev.x + dx, y: prev.y + dy, h: prev.h + dh };
  }

  // ---------- chuyện xảy ra ----------
  const who = (id) => (id === state.me ? 'Bạn' : state.players.find((p) => p.id === id)?.name ?? 'Ai đó');
  function line(text, mineToo, cls = '') {
    const p = el('p', `${mineToo ? 'me' : ''} ${cls}`, text);
    feed.append(p);
    while (feed.childElementCount > 3) feed.firstChild.remove();
    setTimeout(() => p.remove(), 3600);
  }
  const comment = (kind, a, b) => line(pick(LINES[kind][state.spice] ?? LINES[kind][1]).replace('{a}', who(a)).replace('{b}', kind === 'finish' ? b : b === a ? 'chính mình' : who(b)), a === state.me || (b === state.me && kind !== 'finish'), kind.split(':')[0]);
  function say(text, ms = 1100, flag = false) {
    bigUntil = performance.now() + ms;
    if (text === shownBig) return;
    shownBig = big.textContent = text;
    big.classList.toggle('flag', flag);
    big.classList.remove('pop');
    void big.offsetWidth; // chạy lại hiệu ứng bật
    big.classList.add('pop');
  }

  function happened([type, id, x, y, other]) {
    const mineToo = id === state.me || (type === 'crash' && other === state.me);
    if (type === 'crash') {
      impact(x, y, mineToo, 1);
      if (mineToo) { engine.hit(); buzz(90); } else if ((dists.get(id) ?? 99) < 30) engine.hit();
      comment('crash', id, other);
      if (mineToo) highlights.mark('crash', 30, `Hôn đuôi ${who(id === state.me ? other : id)}`);
    } else if (type === 'wall') {
      if (id !== state.me) impact(x, y, false, .6);
      if (Math.random() < .5) comment('wall', id);
    } else if (type === 'pickup') {
      if (id === state.me) sound.play('rattle'); // hộp quà đang quay, ra món gì thì ô đồ báo
    } else if (type === 'coin') {
      if (id === state.me) sound.play('coin');
    } else if (type === 'rocket' || type === 'stall' || type === 'trick') {
      // chuyện của mình thì đã kêu lúc đoán trước, ở đây chỉ còn của người ở gần
      if (id !== state.me && (dists.get(id) ?? 99) < 30) sound.play(type === 'stall' ? 'fart' : 'whoosh');
    } else if (type === 'use') {
      if (id === state.me || other === 'loa' || (dists.get(id) ?? 99) < 40) sound.play(USE_SOUND[other]);
      if (other === 'loa') line(`📢 ${who(id)} bật loa phường!`, id === state.me);
    } else if (type.startsWith('hit:')) {
      const kind = type.slice(4), hitMe = id === state.me;
      if (kind !== 'loa') impact(x, y, hitMe, .8);
      if (hitMe || (dists.get(id) ?? 99) < 40) sound.play({ dep: 'slap', dua: 'slip', cf: 'bonk' }[kind] ?? 'zap');
      if (hitMe) { buzz([80, 40, 80]); say({ dep: '🩴 ĂN DÉP!', dua: '🍉 TRƯỢT VỎ DƯA!', cf: '☕ BỊ HÚC VĂNG!' }[kind] ?? '📢 BỊ LOA PHƯỜNG!', 1100); }
      else if (other === state.me) say(`${ITEMS[kind].icon} TRÚNG ${who(id).toUpperCase()}!`, 900);
      if (hitMe) highlights.mark('ouch', 70, `${ITEMS[kind].icon} Bạn lãnh đủ`);
      else if (other === state.me) highlights.mark('zap', 90, `${ITEMS[kind].icon} ${kind === 'loa' ? 'Loa phường trúng cả xóm' : `Trúng ${who(id)}`}`);
      comment(type, id, other);
    } else if (type === 'block') {
      if (id === state.me || (dists.get(id) ?? 99) < 30) sound.play('boing');
      comment('block', id);
    } else if (type === 'lap') {
      if (id !== state.me) return;
      sound.play('checkpoint');
      // đứng đồng hồ ở giờ vòng vừa xong vài giây, như trên truyền hình
      if (me?.lapTime) frozen = { time: me.lapTime, until: performance.now() + 3000, kind: purple === me.lapTime ? 'best' : me.lapTime <= me.best ? 'pb' : 'slow' };
      if (other === LAPS && !lastLapSaid) { lastLapSaid = true; say('VÒNG CUỐI!', 1800); sound.setHurry(true); }
    } else if (type === 'fastest') {
      comment('fastest', id);
      fastestId = id;
      if (id === state.me) { purple = me?.lapTime ?? null; say('VÒNG NHANH NHẤT!', 1500); sound.play('pickup'); }
    } else if (type === 'finish') {
      comment('finish', id, Number(other));
      if (id === state.me) {
        finishedAt = performance.now();
        highlights.mark('finish', 100, `🏁 Về đích P${other}`);
        release();
        say(`VỀ ĐÍCH · P${other}`, 3000, true);
        sound.play(Number(other) === 1 ? 'cheer' : 'win');
        buzz([50, 60, 120]);
        paintTools();
      } else if (Number(other) === 1) sound.play('finish');
    }
  }

  // ---------- mỗi khung hình ----------
  /** Xe người khác: tính tới đúng thời điểm của xe mình, theo tốc độ và độ xoay trong hai ảnh chụp gần nhất. */
  function ahead(id, at, dt) {
    const [, x, y, h, u, st, flags, lap, s, gear, place, z = 0] = latest.players.get(id);
    const t = clamp((at - latest.n) * TICK, -.15, .45), w = latest.yaw.get(id) ?? 0, mid = h + w * t / 2;
    const goal = { x: x + Math.cos(mid) * u * t, y: y + Math.sin(mid) * u * t, h: h + w * t };
    let now = shown.get(id);
    if (!now || Math.hypot(goal.x - now.x, goal.y - now.y) > 8) shown.set(id, now = { ...goal, st, z, i: pointAt(track, s).i });
    else {
      now.x += Math.cos(now.h) * u * dt; now.y += Math.sin(now.h) * u * dt; now.h += w * dt;
      const k = 1 - Math.exp(-dt * 10);
      now.x += (goal.x - now.x) * k; now.y += (goal.y - now.y) * k; now.h += wrap(goal.h - now.h) * k;
      now.st += (st - now.st) * k;
      now.z = (now.z ?? z) + (z - (now.z ?? z)) * k;
    }
    const where = locate(track, now.x, now.y, now.i);
    now.i = where.i;
    return {
      id, x: now.x, y: now.y, z: now.z, h: now.h, u, st: now.st, s: where.s, d: where.d, gear, lap, place, flags,
      brake: !!(flags & 1), boost: !!(flags & (2 | 8192)), shield: !!(flags & 4), off: !!(flags & 8), slide: !!(flags & 16), gas: !!(flags & 128),
      spin: !!(flags & 256), slow: !!(flags & 512), star: !!(flags & 8192), trick: !!(flags & 16384), level: flags & 4096 ? 3 : flags & 2048 ? 2 : flags & 1024 ? 1 : 0,
    };
  }

  function cars(dt) {
    const list = [];
    for (const [id, row] of latest.players) {
      let car;
      if (id === state.me && pred) {
        const k = state.phase === 'countdown' || state.phase === 'racing' ? Math.min(1, acc / STEP) : 1;
        car = {
          id, x: prev.x + (pred.x - prev.x) * k + error.x, y: prev.y + (pred.y - prev.y) * k + error.y, h: prev.h + wrap(pred.h - prev.h) * k + error.h,
          z: heightOf(pred), u: pred.u, st: pred.st, s: pred.s, d: pred.d, gear: pred.gear, lap: row[7], place: row[10], flags: row[6],
          brake: !!pred.brake, boost: pred.turbo > 0 || pred.star > 0, star: pred.star > 0, trick: !!pred.trick, shield: pred.shield > 0, off: pred.off > 1, slide: !!pred.slide, gas: !!pred.gas,
          spin: pred.spin > 0, slow: pred.slow > 0, level: driftLevel(pred),
        };
        shown.set(id, { x: car.x, y: car.y, h: car.h, st: car.st, i: pred.i });
      } else car = ahead(id, renderN, dt);
      car.index = teams.get(id);
      // số vòng lấy từ ảnh chụp của máy chủ, còn s là đoán trước: vừa qua vạch thì chỉnh vòng cho khớp với s
      if (car.s < track.length * .25 && row[8] > track.length * .75) car.lap++;
      else if (car.s > track.length * .75 && row[8] < track.length * .25) car.lap--;
      list.push(car);
    }
    return list;
  }

  const gone = (c) => (c.lap - 1) * track.length + c.s;
  const order = (list) => [...list].sort((a, b) => (a.place || 99) - (b.place || 99) || gone(b) - gone(a));

  function paintDash(car, own) {
    const coins = own ? own.coins : 0;
    [...gauge.children].forEach((coin, i) => coin.classList.toggle('on', i < coins));
    gauge.classList.toggle('max', coins >= MAX_COINS);
    gauge.style.visibility = own ? '' : 'hidden';
    speed.textContent = String(Math.round(Math.abs(car.u) * 3.6));
    let item = own ? me?.item : null;
    const spinning = !!item && me.roll > 0;
    if (rolling && !spinning && item) {
      sound.play('pickup');
      slot.classList.remove('pop');
      void slot.offsetWidth;
      slot.classList.add('pop');
      say(`${ITEMS[item].icon} ${ITEMS[item].name}`, 800);
    }
    rolling = spinning;
    const reel = Object.values(ITEMS);
    const face = item ? (spinning ? reel[Math.floor(performance.now() / 90) % reel.length] : ITEMS[item]) : null;
    const name = !item ? 'chưa có đồ' : spinning ? 'đang quay…' : `${face.name}${me.uses > 1 ? ` ×${me.uses}` : ''}`;
    slotIcon.textContent = face?.icon ?? '?';
    slotName.textContent = item && !spinning && !root.classList.contains('touch') ? `E · ${name}` : name;
    slot.classList.toggle('full', !!item);
    slot.classList.toggle('rolling', spinning);
    pedals.item.textContent = face ? face.icon : 'ĐỒ';
    pedals.item.classList.toggle('ready', !!item && !spinning);
    const level = own ? driftLevel(own) : car.level ?? 0;
    meterFill.style.setProperty('--v', own?.drift ? Math.min(1, own.charge / DRIFT_LEVELS[2]) : 0);
    for (const e of [meter, driftTag, pedals.drift]) for (let i = 1; i <= 3; i++) e.classList.toggle(`lv${i}`, level === i);
    driftTag.classList.toggle('on', !!own?.drift);
    towTag.classList.toggle('on', !!(own && me?.tow > 0));
    starTag.classList.toggle('on', !!car.star);
  }

  function paintHud(ranking, focus, n, now) {
    paintDash(focus, focus.id === state.me ? pred : null);
    const lap = clamp(focus.lap, 1, LAPS), own = focus.id === state.me;
    lapText.textContent = `VÒNG ${lap}/${LAPS}`;
    const running = own && me && n > 0 ? (focus.lap > LAPS ? me.lapTime : Math.max(0, n * TICK - me.from)) : null;
    const hold = own && frozen && now < frozen.until ? frozen : null;
    lapNow.textContent = own ? lapClock(hold ? hold.time : running ?? 0) : `Đang xem ${who(focus.id)}`;
    lapNow.className = hold?.kind ?? (own ? '' : 'watch');
    const diff = own && !hold && running !== null && focus.lap <= LAPS ? splits?.delta(focus.id, focus.s, renderN * TICK) : null;
    delta.textContent = diff == null ? '' : `${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(2)}`;
    delta.className = diff > 0 ? 'slow' : 'pb';
    const flash = own && split && now < split.until ? split : null;
    lapBest.textContent = !own ? '' : flash ? `S${flash.sector + 1}  ${flash.time.toFixed(3)}` : `Tốt nhất ${lapClock(me?.best)}`;
    lapBest.className = flash?.kind ?? '';
    secs.hidden = !own;
    const inside = focus.lap > 0 && focus.lap <= LAPS && n > 0 ? Math.min(2, Math.floor((focus.s / track.length) * 3)) : -1;
    [...secs.children].forEach((bar, i) => { bar.className = `${i < inside || inside <= 0 ? marks[i]?.kind ?? '' : ''}${i === inside ? ' now' : ''}`; });
    paintCorner(focus, own, n, now);

    if (now - paintedAt < 200) return;
    paintedAt = now;
    const leader = ranking[0], me_ = ranking.findIndex((c) => c.id === focus.id);
    const rank = me_ + 1;
    posNum.textContent = `P${rank}`;
    posOf.textContent = `/${ranking.length}`;
    if (posWas && rank !== posWas && n > 0) {
      posBox.className = 'gpos';
      void posBox.offsetWidth;
      posBox.classList.add(rank < posWas ? 'up' : 'down');
    }
    posWas = rank;
    ranking.forEach((c, i) => {
      const was = moved.get(c.id);
      if (!was || n <= 40) moved.set(c.id, { rank: i, until: 0 });
      else if (was.rank !== i) moved.set(c.id, { rank: i, dir: i < was.rank ? 'up' : 'down', until: now + 1600 });
    });
    const rows = ranking.map((c, i) => ({ c, i })).filter(({ i }) => i < (root.clientWidth < 620 ? 3 : 8) || i === me_);
    tower.replaceChildren(...rows.map(({ c, i }) => {
      const was = moved.get(c.id);
      const li = el('li', `${c.id === focus.id ? 'me' : ''} ${was.until > now ? was.dir : ''}${c.id === fastestId ? ' purple' : ''}`), stripe = el('i');
      stripe.style.background = teamOf(c.index).main;
      const gap = c.place ? '🏁' : c.flags & 64 ? '💤' : !i ? (n > 0 ? 'đầu' : '') : `+${((gone(leader) - gone(c)) / Math.max(25, Math.abs(c.u))).toFixed(1)}`;
      li.append(el('b', '', String(i + 1)), stripe, el('span', '', nameOf(c.id)), el('small', '', gap));
      return li;
    }));
    // cuộc bám đuổi: xe ngay trước và ngay sau mình
    const close = (other, sign) => (own && n > 40 && other && !focus.place && !other.place
      ? `${sign > 0 ? '▲' : '▼'} ${nameOf(other.id)} ${(Math.abs(gone(other) - gone(focus)) / Math.max(25, Math.abs(focus.u))).toFixed(1)}s` : '');
    chasing.textContent = close(ranking[me_ - 1], 1);
    chased.textContent = close(ranking[me_ + 1], -1);
  }

  /** Cảnh báo giữa màn: ngược chiều, lạc khỏi đường, hay cua gắt sắp tới (chỗ để drift). */
  function paintCorner(focus, own, n, now) {
    const racing = own && !focus.place && state.phase === 'racing' && n > 20;
    if (!racing || !focus.off) offSince = 0;
    else offSince ||= now;
    let icon = '', text = '', cls = '';
    if (racing && now >= bigUntil) {
      const here = track.samples[pointAt(track, focus.s).i];
      if (Math.cos(focus.h - here.h) < -.3 && Math.abs(focus.u) > 4) { icon = '⛔'; text = 'NGƯỢC CHIỀU'; cls = 'brake'; }
      else if (offSince && now - offSince > 1500) { icon = '↺'; text = root.classList.contains('touch') ? 'Bấm ↺ để về đường' : 'Bấm R để về đường'; }
      else if (guide && focus.u > 15) {
        const next = nextCorner(track, focus.s);
        // không drift mà còn lao quá nhanh thì mới la phanh
        const hard = !pred?.drift && focus.u > track.samples[pointAt(track, focus.s + 6 + focus.u * .12).i].speed * 1.3 + 1.5;
        if (next && next.dist < 130 && !pred?.drift) {
          icon = next.right ? '↱' : '↰';
          text = next.dist > 25 ? `Cua gắt · ${Math.round(next.dist / 10) * 10} m` : hard ? 'PHANH · DRIFT!' : 'DRIFT!';
        } else if (hard) { icon = '▼'; text = 'PHANH'; }
        cls = hard ? 'brake' : '';
      }
    }
    corner.hidden = !icon;
    if (!icon) return;
    corner.className = `gcorner ${cls}`;
    if (cornerIcon.textContent !== icon) cornerIcon.textContent = icon;
    if (cornerText.textContent !== text) cornerText.textContent = text;
  }

  const nameOf = (id) => state.players.find((p) => p.id === id)?.name ?? '?';

  /** Bấm giờ từng đoạn cho mọi xe, để biết đoạn nào của mình là tím, xanh hay vàng. */
  function time(list, t) {
    splits ??= createSplits(track.length);
    for (const c of list) {
      const done = splits.pass(c.id, Math.min(c.lap, LAPS + 1), c.lap > LAPS ? 0 : c.s, t, c.id === state.me);
      if (!done) continue;
      if (done.sector === 0) marks = [done];
      else marks[done.sector] = done;
      split = { ...done, until: performance.now() + 2500 };
    }
  }

  function paintMap(list, focus) {
    if (mapFor !== track.id) {
      mapFor = track.id;
      const shape = outline(track, 160, 130, 10);
      map.replaceChildren(svg('path', { d: shape.d, class: 'edge' }), svg('path', { d: shape.d, class: 'road' }));
      map.shape = shape;
      const start = track.samples[0], [sx, sy] = shape.at(start.x, start.y);
      map.append(svg('line', { x1: sx - start.nx * 6, y1: sy - start.ny * 6, x2: sx + start.nx * 6, y2: sy + start.ny * 6, class: 'start' }));
      dots.clear();
    }
    for (const c of list) {
      let dot = dots.get(c.id);
      if (!dot) {
        dot = svg('circle', { r: c.id === state.me ? 5 : 3.6, fill: teamOf(c.index).main, class: c.id === state.me ? 'me' : '' });
        dots.set(c.id, dot);
        map.append(dot);
      }
      const [x, y] = map.shape.at(c.x, c.y);
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
    }
    for (const [id, dot] of dots) if (!list.some((c) => c.id === id)) { dot.remove(); dots.delete(id); }
  }

  function paintNames(list, ranking, focus, camNow) {
    // xe gần được đặt tên trước; tên nào đè lên tên đã đặt thì ẩn, trừ khi đang cà khịa
    const placed = [];
    for (const { c, at } of list.map((c) => ({ c, at: world.project(c.x, c.y, 2.1 + (c.z ?? 0)) })).sort((a, b) => a.at.far - b.at.far)) {
      let tag = labels.get(c.id);
      if (!tag) { tag = el('div'); tag.append(el('em'), el('span')); labels.set(c.id, tag); names.append(tag); }
      const loud = shouts.get(c.id);
      const talk = loud && loud.until > clockT ? EMOTES[loud.kind] : null;
      const crowded = !talk && placed.some((p) => Math.abs(p.x - at.x) < 74 && Math.abs(p.y - at.y) < 22);
      const hide = !at.seen || at.far > (camNow === 'tv' ? 260 : 80) || (c.id === focus.id && !talk) || crowded;
      tag.hidden = hide;
      if (hide) continue;
      placed.push(at);
      tag.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%) scale(${clamp(1.2 - at.far / 160, .65, 1).toFixed(2)})`;
      tag.firstChild.textContent = talk ? talk.text : '';
      tag.lastChild.textContent = c.id === focus.id ? '' : nameOf(c.id);
      tag.lastChild.dataset.pos = `P${ranking.findIndex((other) => other.id === c.id) + 1}`;
      tag.lastChild.style.setProperty('--team', teamOf(c.index).main);
    }
    for (const [id, tag] of labels) if (!list.some((c) => c.id === id)) { tag.remove(); labels.delete(id); }
  }

  function sounds(list, focus, dt, camNow) {
    const others = [];
    for (const c of list) {
      if (c.id === focus.id) continue;
      const dx = c.x - focus.x, dy = c.y - focus.y, d = Math.hypot(dx, dy);
      const before = dists.get(c.id) ?? d;
      dists.set(c.id, d);
      others.push({ d, pan: (-Math.sin(focus.h) * dx + Math.cos(focus.h) * dy) / (d || 1), closing: dt > 0 ? clamp((before - d) / dt, -90, 90) : 0, u: c.u, gear: c.gear });
    }
    others.sort((a, b) => a.d - b.d);
    engine.update(dt, focus, others, camNow === 'tv' ? .6 : camNow === 'cockpit' ? 1.15 : 1);
  }

  function frame(now) {
    if (!visible) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, Math.max(0, now - lastFrame) / 1000);
    lastFrame = now;
    clockT += dt;
    if (!latest) return;
    if (world.track?.id !== latest.map) {
      world.load(latest.map);
      slot.classList.remove('pop');
      intro.children[1].textContent = CIRCUITS[latest.map].name;
      intro.children[2].textContent = CIRCUITS[latest.map].blurb;
    }
    gamepad();
    const est = latest.n + Math.min(8, (now - latestAt) / STEP);
    if (driving()) {
      acc = Math.min(200, acc + dt * 1000);
      while (acc >= STEP) { acc -= STEP; tickInput(); }
      renderN = latest.n + pending.length - 1 + acc / STEP;
    } else {
      acc = STEP;
      const want = est - 1;
      renderN = Math.abs(want - renderN) > 8 ? want : renderN + dt / TICK + (want - renderN - dt / TICK) * Math.min(1, dt * 4);
    }
    const fade = Math.exp(-dt / .12);
    error.x *= fade; error.y *= fade; error.h *= fade;

    const list = cars(dt), ranking = order(list), self = list.find((c) => c.id === state.me);
    // đứng xem, hoặc về đích được một lúc, thì theo người đang dẫn
    const done = !!self?.place && now - finishedAt > 7000;
    const focus = self && !done ? self : ranking.find((c) => !c.place && !(c.flags & 64)) ?? self ?? ranking[0];
    if (!focus) return;
    const n = Math.floor(est);
    const camNow = state.phase === 'countdown' && n < -100 ? 'orbit' : self && !self.place ? cam : self && !done ? 'orbit' : spectate;
    const lit = state.phase === 'countdown' && n < 0 ? clamp(Math.floor((n + 100) / 18) + 1, 0, 5) : 0;
    const view = { cars: list, focus: focus.id, cam: camNow, lights: lit, guide: guide && focus === self && !self.place && state.phase !== 'result', boxes: latest.boxes, coins: latest.coins, objects: latest.objects };
    // chỉ ghi lại khi mình còn đang đua
    highlights.frame(world, dt, view, !!self && !self.place && (state.phase === 'countdown' || state.phase === 'racing'));
    if (self && !self.place && state.phase === 'racing') {
      const rank = ranking.indexOf(self) + 1;
      if (rank === 1 && rankWas > 1 && n > 100) highlights.mark('lead', 60, '🥇 Vượt lên dẫn đầu');
      rankWas = rank;
    }
    pedals.gas.hidden = autoGas && !(state.phase === 'countdown' && n < 0); // tự ga vẫn phải có nút để canh xuất phát tên lửa

    if (lit !== litBefore) {
      if (lit > litBefore) sound.play('beep');
      else if (n >= -2 && n < 40) { wentAt = now; say('CHẠY!', 900); sound.play('whistle'); buzz(60); }
      litBefore = lit;
    }
    lights.hidden = !(state.phase === 'countdown' && n >= -106) && !(wentAt > 0 && now - wentAt < 700);
    [...lights.children].forEach((l, i) => l.classList.toggle('on', i < lit));
    intro.hidden = !(state.phase === 'countdown' && n < -100);
    coach.hidden = !(inRace() && intro.hidden && (state.phase === 'countdown' || state.phase === 'racing') && n < 100);
    if (!coach.hidden) coach.textContent = coachLine(root.classList.contains('touch'));
    if (shownBig && now > bigUntil) shownBig = big.textContent = '';
    help.hidden = !(inRace() && !root.classList.contains('touch') && state.phase === 'countdown' || inRace() && !root.classList.contains('touch') && n < 160);
    if (state.phase === 'racing' && n > GP_TICKS - 600) sound.setHurry(true);

    if (state.phase !== 'result' && renderN > 0) time(list, renderN * TICK);
    paintHud(ranking, focus, n, now);
    paintMap(list, focus);
    paintNames(list, ranking, focus, camNow);
    if (state.phase !== 'result') sounds(list, focus, dt, camNow);
  }

  // ---------- bảng kết quả ----------
  function showResults() {
    const r = state.race;
    if (!r) return;
    const host = state.hostId === state.me;
    const key = `${round} ${host} ${JSON.stringify(r)}`;
    result.hidden = false;
    big.textContent = shownBig = '';
    if (key === resultKey) return;
    resultKey = key;

    const winner = r.rows[0], card = el('div', 'gcard'), table = el('table'), head = el('tr'), body = el('tbody'), thead = el('thead');
    head.append(...['P', 'Tay đua', 'Thời gian', 'Vòng nhanh', 'Điểm', 'Tổng'].map((t) => el('th', '', t)));
    thead.append(head);
    table.append(thead, body);
    body.append(...r.rows.map((row) => {
      const tr = el('tr', row.id === state.me ? 'me' : '');
      const gap = row.left ? 'bỏ cuộc' : row.time === null ? `${Math.round(row.progress * 100)}% đường` : row === winner ? lapClock(row.time) : winner.time === null ? lapClock(row.time) : `+${(row.time - winner.time).toFixed(3)}`;
      const fastest = r.records.fastest && row.best === r.records.fastest.time;
      tr.append(el('td', '', String(row.rank)), el('td', '', row.name), el('td', '', gap), el('td', fastest ? 'purple' : '', row.best === null ? '–' : lapClock(row.best)), el('td', '', `+${row.points}`), el('td', '', String(row.total)));
      return tr;
    }));
    const facts = el('ul'), { fastest, speed: top, hits, zaps } = r.records;
    if (fastest) facts.append(el('li', '', `🟣 Vòng nhanh nhất: ${fastest.name}, ${lapClock(fastest.time)}`));
    if (top) facts.append(el('li', '', `🚀 Tốc độ cao nhất: ${top.name}, ${top.kmh} km/h`));
    if (zaps) facts.append(el('li', '', `🩴 Chọc bạn giỏi nhất: ${zaps.name} (${zaps.count} lần)`));
    if (hits) facts.append(el('li', '', `💥 Thích hôn đuôi xe nhất: ${hits.name} (${hits.count} lần)`));
    const actions = el('div', 'gactions');
    const button = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; actions.append(b); };
    if (host) {
      button('Đua lại', 'primary', () => send({ t: 'start' }));
      button('Về sảnh', '', () => send({ t: 'lobby' }));
    } else {
      actions.append(el('p', '', 'Chờ chủ bàn bấm Đua lại'));
      button('Đóng', '', dismiss);
    }
    const podium = el('div', 'gpodium');
    for (const i of [1, 0, 2]) {
      const row = r.rows[i];
      if (!row) continue;
      const step = el('div', `step p${i + 1}${row.id === state.me ? ' me' : ''}`);
      step.style.setProperty('--team', teamOf(teams.get(row.id) ?? i).main);
      step.append(el('span', '', row.name), el('b', '', String(i + 1)));
      podium.append(step);
    }
    card.append(el('h2', '', winner?.time != null ? `${winner.name} thắng chặng!` : 'Không ai về kịp!'), podium, highlights.strip, table, facts, actions);
    result.replaceChildren(card);
    highlights.show();
  }

  return {
    sync,
    message,
    emote(id, kind) {
      if (!EMOTES[kind]) return;
      shouts.set(id, { kind, until: clockT + 2.2 });
      sound.play(EMOTES[kind].fx);
    },
    get open() { return visible; },
    /** Đang đứng xem mà thu lại rồi thì mở ra lại. */
    show() { if (state) { forced = state.round; dismissed = 0; sync(state); } },
    reset() { state = null; round = dismissed = forced = 0; update(); clear(); },
  };
}

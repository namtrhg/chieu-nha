import * as view from './scene.js';
import * as sound from './sound.js';
import { maskIcon } from './textures.js';
import { EMOTES, MASKS, PANDA, PUNISH, QUICK, THROWS, chatSound, handSound, moveSounds, quip, resultSound, titles } from '/shared/fun.js';
import { GAMES, NOTES, STAKES, MAX_BET, MAX_CARDS, MAX_DOORS, MAX_PLAYERS, PLAYER_MIN, DEALER_MIN, canCheck, rankOf, suitOf } from '/shared/rules.js';
import { beats, combo, moves, suggest } from '/shared/tienlen.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const num = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const sign = (n) => (n > 0 ? '+' : n < 0 ? '−' : '');
const tone = (n) => (n > 0 ? 'win' : n < 0 ? 'lose' : '');
/** 150000 -> 150k, 1250000 -> 1,25tr */
const short = (n) => (Math.abs(n) >= 1e6 ? `${num(Math.abs(n) / 1e6)}tr` : `${num(Math.abs(n) / 1000)}k`);
const signedShort = (n) => (n ? sign(n) + short(n) : '0đ');
const full = (n) => `${num(Math.abs(n))}đ`;
const signedFull = (n) => sign(n) + full(n);
const NOTE_CSS = { 10000: ['#d8c676', '#4f4212'], 20000: ['#92b4e2', '#1d3a6b'], 50000: ['#e6a5b9', '#6b2038'], 100000: ['#95c48f', '#1f4a26'], 200000: ['#dba287', '#5a2415'], 500000: ['#6fbccf', '#0e3f4e'] };

let ws = null;
let state = null;
let session = null;      // { code, token }: chỉ sống trong tab này, để F5 không mất chỗ
let lan = null;
let deadline = 0;
let peeled = [];           // số lá của mình đã lật ở từng cửa
let focus = 0;             // xì dách nhiều cửa: cửa đang cầm
let focusTimer = null;
let heard = new Set();     // tay bài đã kêu tiếng lúc nặn xong
let nagged = '';           // lượt đã bị dế nhắc vì sắp hết giờ
let chatFx = 0;
let mark = null;           // hình phạt mình đang mang
let selected = new Set();  // tiến lên: các lá đang chọn
let book = { rows: [], history: [] };
let draft = 0;             // số tiền đang chọn để đặt
let remembered = false;    // đang hiện mức ván trước: chạm tờ tiền là chọn lại từ đầu
let betAt = 0; // lúc vừa bấm Đặt cược
let lastBet = +localStorage.getItem('lastBet') || 50000;
let doors = Math.min(MAX_DOORS, Math.max(1, +localStorage.getItem('doors') || 1));
let pending = '';          // đã gửi lệnh ở trạng thái này, khoá nút để khỏi bấm đúp
let wake = null;
let retry = null;
let heardAt = 0;           // lần cuối nghe thấy máy chủ

try { session = JSON.parse(sessionStorage.getItem('session')); } catch { /* bỏ qua */ }
$('name').value = localStorage.getItem('name') || '';
const invite = (new URLSearchParams(location.search).get('ban') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const savedGame = document.querySelector(`#gamePick [value="${localStorage.getItem('game')}"]`);
if (savedGame) savedGame.checked = true;
$('openRoom').checked = localStorage.getItem('openRoom') !== '0';
if (invite) {
  $('inviteBtn').hidden = false;
  $('inviteBtn').textContent = `Vào bàn ${invite}`;
  $('createBtn').classList.remove('primary');
}

// ---------- kết nối ----------
const send = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
function connect(first) {
  clearTimeout(retry);
  heardAt = Date.now();
  const s = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  s.onopen = () => send(first);
  s.onmessage = (e) => { if (s === ws) { heardAt = Date.now(); receive(JSON.parse(e.data)); } };
  s.onclose = (e) => {
    if (s !== ws) return;
    ws = null;
    if (e.code === 4001) { session = null; toLobby('Bàn này đang mở ở một tab khác.'); return; }
    if (session) {
      $('offline').hidden = false;
      retry = setTimeout(() => connect({ t: 'resume', ...session }), 1500);
    } else if (!state) lobbyError('Không kết nối được máy chủ. Thử lại sau.');
  };
}
function reconnect() {
  const old = ws;
  $('offline').hidden = false;
  connect({ t: 'resume', ...session }); // thay ws trước rồi mới đóng, để onclose của kết nối cũ không chen vào
  old?.close();
}
// Đổi Wi-Fi sang 4G hay mất sóng thì trình duyệt có khi mấy phút không báo đứt: tự hỏi thăm, im quá lâu thì vào lại
setInterval(() => {
  if (!ws || document.hidden) return;
  if (Date.now() - heardAt < 12000) { send({ t: 'ping' }); return; }
  if (session) reconnect();
  else { const s = ws; ws = null; s.close(); lobbyError('Không kết nối được máy chủ. Thử lại sau.'); }
}, 4000);
addEventListener('online', () => { if (session) reconnect(); });
function receive(m) {
  if (m.t === 'joined') {
    session = { code: m.code, token: m.token };
    lan = m.lan;
    sessionStorage.setItem('session', JSON.stringify(session));
    history.replaceState(null, '', `?ban=${m.code}`);
    $('offline').hidden = true;
    document.body.classList.remove('in-lobby');
    sound.setCalm(false);
    keepAwake();
  } else if (m.t === 'state') onState(m);
  else if (m.t === 'book') { book = m; if ($('book').open) renderBook(); }
  else if (m.t === 'chat') onChat(m);
  else if (m.t === 'notice') onNotice(m);
  else if (m.t === 'panda') { const show = () => m.list.forEach(([id, ...face]) => panda(id, face)); if (m.late) afterDeal(1.6, show); else show(); }
  else if (m.t === 'throw') view.toss(m.from, m.to, m.item, m.panda);
  else if (m.t === 'gang') view.gang(m.to, m.item);
  else if (m.t === 'emote') onEmote(m);
  else if (m.t === 'walk') onWalk(m);
  else if (m.t === 'hold') onHold(m);
  else if (m.t === 'jump') view.jump(m.id);
  else if (m.t === 'zap') { view.zap(m.from, m.to, m.panda); if (!m.to) panda(m.from, m.panda); }
  else if (m.t === 'kick') { view.kick(m.from, m.to, m.panda); if (!m.to) panda(m.from, m.panda); }
  else if (m.t === 'error') {
    if (m.gone) { session = null; toLobby(state ? m.text : ''); }
    else { lobbyError(m.text); const s = ws; ws = null; s?.close(); }
  }
}
function toLobby(error = '') {
  clearTimeout(retry);
  sessionStorage.removeItem('session');
  session = null; state = null; book = { rows: [], history: [] };
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  wake?.release().catch(() => {}); wake = null;
  const s = ws; ws = null; s?.close();
  $('offline').hidden = true;
  $('chat').hidden = true;
  closeToss();
  $('chatLog').replaceChildren();
  roamSent = null;
  $('labels').replaceChildren(); tags.clear();
  $('banner').className = '';
  document.body.classList.add('in-lobby');
  sound.setCalm(true);
  lobbyError(error);
  loadRooms();
  view.showLobby();
}
const lobbyError = (t) => { $('lobbyError').textContent = t; };

// ---------- các bàn đang mở ----------
let roomsShown = ''; // danh sách đang hiện, chỉ vẽ lại khi có thay đổi để khỏi mất nút đang bấm
async function loadRooms() {
  if (document.hidden || !document.body.classList.contains('in-lobby')) return;
  let list;
  try {
    const r = await fetch('/rooms', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error(r.status);
    list = await r.json();
  } catch { list = null; }
  const key = JSON.stringify(list);
  if (key === roomsShown) return;
  roomsShown = key;
  $('roomsNote').textContent = !list ? 'Chưa tải được danh sách bàn, đang thử lại.' : list.length ? '' : 'Chưa có bàn nào. Tạo bàn đầu tiên đi!';
  $('roomList').replaceChildren(...(list || []).map(roomRow));
}
function roomRow(r) {
  const li = el('li'), info = el('div'), go = el('button', '', r.full ? 'Đầy' : 'Vào');
  info.append(el('b', '', `Bàn của ${r.host}`), el('small', '', [
    GAMES[r.game].name, `${r.people + r.bots}/${r.seats}${r.bots ? ` (${r.bots} máy)` : ''}`, r.playing ? 'đang chơi' : 'đang chờ',
  ].join(', ')));
  go.type = 'submit';
  go.setAttribute('form', 'joinForm');
  go.dataset.mode = 'code';
  go.dataset.code = r.code;
  go.disabled = r.full;
  go.setAttribute('aria-label', `${r.full ? 'Đã đầy' : 'Vào'} bàn của ${r.host}`);
  li.append(info, go);
  return li;
}
setInterval(loadRooms, 4000);
document.addEventListener('visibilitychange', loadRooms);

$('joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  // Enter trong ô mã bàn = vào bàn đó
  const picked = e.submitter?.dataset.code; // bấm Vào ở danh sách bàn
  const mode = picked || document.activeElement === $('code') ? 'code' : e.submitter?.dataset.mode || 'create';
  const code = picked || (e.submitter === $('inviteBtn') && document.activeElement !== $('code') ? invite : $('code').value.trim());
  if (mode === 'code' && !code) { lobbyError('Nhập mã bàn gồm 4 chữ cái.'); $('code').focus(); return; }
  const name = $('name').value.trim();
  const game = document.querySelector('#gamePick :checked').value;
  localStorage.setItem('name', name);
  const open = $('openRoom').checked;
  localStorage.setItem('game', game);
  localStorage.setItem('openRoom', open ? '1' : '0');
  lobbyError('');
  session = null;
  connect({ t: 'join', mode, code, name, game, open });
});
$('leaveBtn').onclick = () => { send({ t: 'leave' }); history.replaceState(null, '', '/'); toLobby(); };

// ---------- trạng thái ----------
const me = () => state.players.find((p) => p.id === state.me);
const nameOf = (id) => state.players.find((p) => p.id === id)?.name ?? '';

const role = () => GAMES[state.game].role;
const doorName = (k) => `Cửa ${k + 1}`;
const handOpen = (h, k) => h.shown || (peeled[k] || 0) >= h.count; // đã lật hết lá của cửa này
const cardName = (c) => `${{ 1: 'Át', 11: 'J', 12: 'Q', 13: 'K' }[rankOf(c)] || rankOf(c)} ${['bích', 'tép', 'cơ', 'rô'][suitOf(c)]}`;
const waitingNames = (list) => (list.length === 1 ? list[0].name : `${list.length} người`);

function onState(s) {
  const prev = state;
  state = s;
  deadline = performance.now() + s.left;
  const turned = !prev || prev.round !== s.round || prev.phase !== s.phase;
  if (turned) {
    pending = '';
    if (s.phase !== 'result') $('banner').className = '';
    if (s.phase === 'betting') {
      peeled = []; heard.clear(); selected.clear(); setFocus(0);
      draft = lastBet; remembered = true;
      if (s.bankerId !== s.me && me().inRound) alertTurn();
    }
    if (s.phase === 'dealer' && s.bankerId === s.me) alertTurn();
  }
  if (s.phase === 'turn') {
    if (s.tl.turn === s.me && prev?.tl?.turn !== s.me) alertTurn();
    const left = me().hands[0]?.cards ?? [];
    for (const c of selected) if (!left.includes(c)) selected.delete(c);
  } else selected.clear();
  moveSounds(prev, s).forEach((name) => sound.play(name));
  view.setSelected(selected);
  view.sync(s);
  if (!canRoam()) view.setRoam(false); // vào ván mới: về ghế
  if (!prev) roamSent = me().walk; // tải lại trang giữa lúc đi dạo thì báo là đã về ghế
  hearHands();
  nextDoor();
  document.documentElement.style.setProperty('--late', `${(view.dealLeft() + (s.phase === 'result' ? 1 : .5)).toFixed(2)}s`);
  if (s.phase === 'result' && prev && turned) { view.celebrate(s); showBanner(); }
  $('roomCode').textContent = s.code;
  renderTags();
  renderHud();
  renderMenu();
  if (tossAt && !s.players.some((p) => p.id === tossAt && !p.left)) closeToss();
  if (!localStorage.getItem('tossTip') && s.players.length > 1 && s.phase === 'betting') { localStorage.setItem('tossTip', '1'); toast('Chạm vào người khác để ném dép, cà chua, sầu riêng…', 4500); }
}
function setFocus(k) {
  clearTimeout(focusTimer); focusTimer = null;
  focus = k;
  view.setFocus(k);
}
/** Cửa đang cầm đã xong và đã xem hết bài: lát nữa tự chuyển sang cửa kế. */
function nextDoor() {
  const s = state, hands = me().hands;
  if (s.phase !== 'play' || hands.length < 2 || focusTimer || !hands[focus].done || !handOpen(hands[focus], focus)) return;
  const k = hands.findIndex((h) => !h.done);
  if (k < 0) return;
  focusTimer = setTimeout(() => { if (state === null) return; setFocus(k); renderHud(); }, 1100 + 1000 * view.dealLeft());
}
function tapCard(c) {
  if (state?.phase !== 'turn') return;
  if (!selected.delete(c)) selected.add(c);
  renderHud();
}
/** Lật hết một tay bài mới kêu, để không lộ bài khi còn đang nặn. */
function hearHands() {
  if (!['peek', 'play', 'dealer'].includes(state.phase)) return;
  me().hands.forEach((h, k) => {
    const key = `${k}:${h.count}`;
    if (!h.cards || !handOpen(h, k) || heard.has(key)) return;
    heard.add(key);
    const fx = handSound(state.game, h.cards);
    if (fx) setTimeout(() => sound.play(fx), (h.shown ? 700 : 250) + 1000 * view.dealLeft());
  });
}
/** Đang đến lượt mình mà sắp hết giờ. */
function nag() {
  const m = me(), key = `${state.round}${state.phase}${state.tl?.trick?.cards}`;
  const waiting = state.phase === 'turn' ? state.tl.turn === state.me : state.phase === 'betting' && m.inRound && !m.bet && state.bankerId !== state.me;
  if (!waiting || nagged === key) return;
  nagged = key;
  sound.play('crickets');
}
function alertTurn() { sound.play('turn'); buzz(60); }

function showBanner() {
  const m = me();
  if (!m.inRound) return;
  const b = $('banner');
  b.replaceChildren(el('b', tone(m.delta), m.delta ? signedFull(m.delta) : 'Hoà'), el('span', '', m.hands.length > 1 ? `${m.hands.length} cửa` : m.hands[0].label));
  if (state.nextBankerId !== state.bankerId) {
    const verb = state.game === 'bacay' ? 'cầm chương' : 'làm cái';
    b.append(document.createElement('br'), el('span', '', state.nextBankerId === state.me ? `Bạn ${verb} ván sau` : `${nameOf(state.nextBankerId)} ${verb} ván sau`));
  }
  const stake = m.bet || Math.min(...state.players.filter((p) => p.inRound && p.bet).map((p) => p.bet));
  b.append(el('em', '', quip(m.delta, stake)));
  b.className = 'on';
  const fx = resultSound(state);
  setTimeout(() => { sound.play(fx); if (m.delta > 0) view.confetti(m.delta >= 3 * stake ? 220 : 80); if (m.delta > 0) buzz([40, 60, 40]); }, 1000 * (1 + view.dealLeft()));
}

const lockKey = () => { const m = me(); return `${state.round}${state.phase}|${m.hands.map((h) => [h.count, h.shown, h.done])}|${m.bet}|${m.inRound}|${state.tl?.turn}|${state.tl?.trick?.cards}`; };
function act(msg) {
  send(msg);
  const key = pending = lockKey();
  setTimeout(() => { if (pending === key) { pending = ''; if (state) renderHud(); } }, 2500);
  renderHud();
}

function statusText() {
  const s = state, m = me(), boss = s.bankerId === s.me, banker = nameOf(s.bankerId);
  const aimed = s.phase === 'waiting' && view.roaming() && s.players.find((p) => p.id === view.aiming());
  if (aimed) return `Đang nhắm ${aimed.name}${view.canKick() ? ', đá hay chích được rồi!' : view.canZap() ? ', chích được rồi!' : ', lại gần để đá, chích'}`;
  if (s.phase === 'waiting' && view.roaming()) return matchMedia('(hover: hover) and (pointer: fine)').matches ? 'W A S D để đi, bấm một người để ném, lại gần để đá' : 'Chạm một người để ném, lại gần để đá';
  if (s.phase === 'waiting') return s.players.length < 2 ? 'Rủ thêm bạn hoặc thêm máy để chơi' : `${GAMES[s.game].name}: đủ người rồi, bắt đầu thôi`;
  if (s.phase === 'result') return s.nextGame !== s.game ? `Ván sau chơi ${GAMES[s.nextGame].name}` : 'Ván mới sắp bắt đầu';
  if (!m.inRound && view.roaming()) return 'Ván mới sẽ tự về ghế';
  if (!m.inRound) return 'Bạn nghỉ ván này, chờ ván sau';
  if (s.phase === 'turn') {
    if (s.tl.turn === s.me) return 'Đến lượt bạn';
    return `${s.tl.places[s.me] ? `Bạn về ${s.tl.places[s.me].toLowerCase()}, đang đến lượt` : 'Đến lượt'} ${nameOf(s.tl.turn)}`;
  }
  if (s.phase === 'betting' && s.game === 'tienlen') return m.bet ? 'Chờ người khác vào ván' : 'Vào ván này không?';
  if (s.phase === 'betting') {
    if (s.soon) return 'Đặt xong hết rồi, sắp chia bài';
    if (boss) return `Bạn là ${role().toLowerCase()}, chờ cả bàn đặt cược`;
    return m.bet ? 'Chờ người khác đặt cược' : `Đặt cược với ${role().toLowerCase()} ${banker}`;
  }
  if (s.phase === 'peek') return m.hands[0].shown ? `Chờ ${waitingNames(s.players.filter((p) => p.inRound && !p.hands[0].shown))} ngửa bài` : !handOpen(m.hands[0], 0) ? 'Kéo mép lá bài để nặn' : 'Ngửa bài để so với cả bàn';
  if (s.phase === 'play') {
    if (!boss && m.hands.some((h) => !h.done)) {
      const at = m.hands.length > 1 ? `${doorName(focus)}: ` : '';
      if (!handOpen(m.hands[focus], focus)) return `${at}${at ? 'kéo' : 'Kéo'} mép lá bài để nặn`;
      return m.hands[focus].done ? 'Sang cửa tiếp theo' : `${at}${at ? 'rút' : 'Rút'} thêm hay dằn?`;
    }
    return `Chờ ${waitingNames(s.players.filter((p) => p.inRound && p.id !== s.bankerId && p.hands.some((h) => !h.done)))} rút bài`;
  }
  const begun = s.players.some((p) => p.id !== s.bankerId && p.hands.some((h) => h.checked));
  if (boss) return !handOpen(m.hands[0], 0) ? 'Kéo mép lá bài để nặn' : canCheck(m.hands[0].cards) ? 'Bạn là cái: chọn người để xét bài' : 'Bạn là cái: rút thêm bài';
  return `Cái ${banker} đang ${begun ? 'xét từng người' : 'rút bài'}`;
}

const betText = (p) => short(p.bet) + (p.doors > 1 ? ` × ${p.doors}` : '');
/** Hàng nút chọn một trong nhiều: { text, sub, tone, on, off, fn }. */
function picks(list, name) {
  const row = el('div', list.some((o) => o.wrap) ? `picks wrap${list.length > 7 ? ' dense' : ''}` : 'picks');
  row.setAttribute('role', 'group'); row.setAttribute('aria-label', name);
  for (const o of list) {
    const b = el('button', '', o.text);
    b.type = 'button';
    if (o.sub) b.append(el('small', o.tone, o.sub));
    b.setAttribute('aria-pressed', !!o.on);
    b.disabled = !!o.off;
    b.onclick = o.fn;
    row.append(b);
  }
  return row;
}
const stakePicks = () => STAKES.map((v) => ({ text: short(v), on: v === state.nextStake, fn: () => send({ t: 'setStake', amount: v }) }));

/** Nút bấm khi đang chơi tiến lên. */
function tienLenItems(items, btn) {
  const { tl } = state, cards = me().hands[0].cards;
  if (!cards.length) return;
  if (tl.turn !== state.me) {
    if (tl.trick) items.push({ hint: `${tl.trick.by === state.me ? 'Bạn' : nameOf(tl.trick.by)} đánh ${tl.trick.label}` });
    return;
  }
  const trick = tl.trick?.cards ?? null, list = [...selected], c = combo(list);
  const can = moves(cards, trick, tl.must).length > 0;
  const bad = !list.length ? (!can ? 'Không có bài chặn được' : trick ? `Chặn ${tl.trick.label}` : tl.must != null ? `Bạn đánh trước, phải có ${cardName(tl.must)}` : 'Bạn đánh trước')
    : !c ? 'Bộ bài này không đánh được'
      : tl.must != null && !list.includes(tl.must) ? `Phải có ${cardName(tl.must)}`
        : trick && !beats(c, combo(trick)) ? `Chưa chặn được ${tl.trick.label}` : '';
  items.push({ hint: bad || `Đánh ${c.label}` });
  if (trick) btn('Bỏ lượt', () => { selected.clear(); act({ t: 'pass' }); }, { primary: !can });
  if (can) {
    btn('Gợi ý', () => {
      const danger = state.players.some((p) => p.id !== state.me && p.hands[0]?.count > 0 && p.hands[0].count <= 2);
      const pick = suggest(cards, trick, tl.must, danger) || moves(cards, trick, tl.must)[0].cards;
      selected.clear();
      pick.forEach((x) => selected.add(x));
      renderHud();
    });
    btn('Đánh', () => act({ t: 'play', cards: list }), { primary: true, off: !!bad });
  }
}

// ---------- mời bạn ----------
/** Đang mở bằng localhost thì bạn bè không vào được: thay bằng địa chỉ mạng LAN. */
function inviteUrl() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  return `${local && lan ? lan : location.origin}/?ban=${state.code}`;
}
async function copyInvite() {
  const url = inviteUrl();
  try { await navigator.clipboard.writeText(url); toast('Đã sao chép link, dán gửi cho bạn bè nhé'); return true; }
  catch { prompt('Sao chép link này gửi bạn bè:', url); return false; }
}
function inviteBox(url, primary) {
  const box = el('div', 'invite'), copy = el('button', primary ? 'primary' : '', 'Sao chép link mời');
  copy.type = 'button';
  copy.onclick = async () => {
    if (!await copyInvite()) return;
    copy.textContent = 'Đã sao chép';
    setTimeout(() => { copy.textContent = 'Sao chép link mời'; }, 2000);
  };
  box.append(el('div', 'url', url.replace(/^https?:\/\//, '')), copy);
  if (navigator.share) {
    const share = el('button', '', 'Gửi cho bạn bè');
    share.type = 'button';
    share.onclick = () => navigator.share({ title: 'Chiếu Nhà', text: `Vào chơi bài với mình, mã bàn ${state.code}`, url }).catch(() => {}); // bấm huỷ thì thôi
    box.append(share);
  }
  return box;
}

// ---------- đi dạo ----------
const canRoam = () => !!state && !me().inRound;
let roamSent = null, roamAt = 0; // chỗ đứng đã báo cho cả bàn, và lúc báo
/** Báo chỗ đứng cho cả bàn, nhiều nhất 5 lần một giây. */
function tellRoam() {
  tellHold();
  const at = canRoam() ? view.roamSpot() : null, now = performance.now();
  if (now - roamAt < 200 || at === roamSent || (at && roamSent && Math.abs(at[0] - roamSent[0]) < .001 && Math.abs(at[1] - roamSent[1]) < .03)) return; // lên hay xuống bàn thì khoảng cách đổi nhiều nên luôn được báo
  roamAt = now; roamSent = at;
  send(at ? { t: 'walk', at: at[0], r: at[1], top: view.onTop() } : { t: 'walk', at: null });
}
let holdAt = 0;
/** Báo món đang cầm; lăn chuột đổi món liên tục thì chỉ báo món dừng lại sau cùng. */
function tellHold() {
  const m = me(), now = performance.now();
  if (!view.roaming() || m.hold === holding || now - holdAt < 250) return;
  holdAt = now;
  m.hold = holding;
  send({ t: 'hold', item: holding });
}
function onHold({ id, item }) {
  const p = state?.players.find((q) => q.id === id);
  if (p) { p.hold = item; view.carry(id, item); }
}
function toggleRoam() {
  if (!view.roaming() && !canRoam()) return;
  held.clear();
  view.setRoam(!view.roaming());
  view.carry(state.me, holding);
  $('roamBtn').blur(); // để phím Space là nhảy chứ không bấm lại nút này
  closeToss();
  $('chat').hidden = true;
  renderHud();
}
function onWalk({ id, to }) {
  const p = state?.players.find((q) => q.id === id);
  if (!p) return;
  const changed = (p.walk == null) !== (to == null);
  p.walk = to;
  view.stroll(id, to);
  if (changed) { renderTags(); if (view.roaming()) renderHud(); }
}
/** Chạm vào ai: đang đi thì ném luôn món đang cầm, đang ngồi thì mở bảng chọn món. */
function poke(id) {
  if (!view.roaming()) return openToss(id);
  view.setAim(id);
  throwHeld(id);
}
let holding = Object.hasOwn(THROWS, localStorage.getItem('holding') || '') ? localStorage.getItem('holding') : 'dep'; // món đang cầm
let bagBox = null, maskBox = null, hatBox = null, thrownAt = -1e4, kickedAt = -1e4, zappedAt = -1e4, lonelyAt = -1e5;
const CHARGE = 2600; // súng điện sạc lại, dài hơn mức của máy chủ một chút
const REST = 880; // nghỉ giữa hai lần ném, hai cú đá; dài hơn mức của máy chủ một chút
const rest = (cls, ms = REST) => $('actions').querySelector(cls)?.animate([{ opacity: .4 }, { opacity: 1 }], ms);
function throwHeld(id = view.aiming()) {
  if (!view.roaming() || performance.now() - thrownAt < REST) return;
  thrownAt = performance.now();
  if (id) send({ t: 'throw', id, item: holding });
  else { // bàn chưa có ai khác
    view.tossAhead(holding);
    if (thrownAt - lonelyAt > 15000) { lonelyAt = thrownAt; toast('Chưa có ai để ném. Mở Menu thêm máy, hoặc rủ bạn vào nhé', 4000); }
  }
  rest('.throw');
}
function kick() {
  if (!view.roaming() || performance.now() - kickedAt < REST) return;
  kickedAt = performance.now();
  const id = view.inspecting() ? null : view.aiming();
  roamAt = 0; tellRoam(); // máy chủ đo tầm chân theo chỗ đứng mới nhất
  send({ t: 'kick', id: view.canKick() ? id : null });
  rest('.kick');
}
function zap() {
  if (!view.roaming() || performance.now() - zappedAt < CHARGE) return;
  zappedAt = performance.now();
  const id = view.inspecting() ? null : view.aiming();
  roamAt = 0; tellRoam();
  send({ t: 'zap', id: view.canZap() ? id : null });
  rest('.zap', CHARGE);
}
function look() { view.inspect(view.inspecting() ? null : view.aiming()); }
function hold(kind) {
  holding = kind;
  localStorage.setItem('holding', kind);
  holdAt = performance.now();
  view.carry(state.me, kind);
  paintBag();
}
/** Tô nút đang chọn trong một hàng, kéo hàng cho thấy nó. */
function paintTray(box, kind) {
  for (const b of box?.children || []) {
    b.setAttribute('aria-pressed', b.dataset.kind === kind);
    if (b.dataset.kind === kind && box.isConnected) box.scrollLeft = b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2;
  }
}
const paintBag = () => paintTray(bagBox, holding);
/** Một hàng nút hình, trượt ngang được. list: [[khoá, tên, canvas]] */
function tray(label, list, pick) {
  const box = el('div', 'bag');
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
  for (const [kind, name, pic] of list) {
    const b = el('button');
    b.type = 'button'; b.dataset.kind = kind; b.title = name; b.setAttribute('aria-label', name);
    b.append(pic);
    b.onclick = () => { pick(kind); b.blur(); };
    box.append(b);
  }
  return box;
}
/** Hàng đồ để chọn món cầm trên tay; dựng một lần rồi dùng lại. */
function bag() {
  if (bagBox) return bagBox;
  const kinds = Object.keys(THROWS), thumbs = view.thumbs(kinds);
  bagBox = tray('Món đang cầm', kinds.map((k, i) => [k, THROWS[k], thumbs[i]]), hold);
  [...bagBox.children].slice(0, 9).forEach((b, i) => b.append(el('kbd', '', i + 1)));
  return bagBox;
}
/** Hàng mặt emoji, kế bên là ô chọn đội nón; bấm lại mặt đang đeo thì về mặt thật. */
let maskLine = null;
function maskRow() {
  if (maskLine) return maskLine;
  maskBox = tray('Mặt nhân vật', Object.entries(MASKS).map(([k, name]) => [k, name, maskIcon(k)]),
    (kind) => send({ t: 'mask', kind: me().mask === kind ? null : kind }));
  const label = el('label', 'hat');
  hatBox = el('input');
  hatBox.type = 'checkbox';
  hatBox.onchange = () => { send({ t: 'hat', on: hatBox.checked }); hatBox.blur(); }; // nhả ra để phím W A S D còn ăn
  label.append(hatBox, 'Đội nón');
  maskLine = el('div', 'mask-line');
  maskLine.append(maskBox, label);
  return maskLine;
}
const maskKey = () => `${me().mask}|${me().hat}`;
let maskPainted = ''; // mặt và nón đang tô trên thanh
function paintMasks() {
  maskPainted = maskKey();
  paintTray(maskBox, me().mask);
  hatBox.checked = me().hat;
}
function nextPerson(id) {
  const list = state.players, i = list.findIndex((p) => p.id === id);
  for (let k = 1; k < list.length; k++) { const p = list[(i + k) % list.length]; if (p.id !== state.me) return p.id; }
  return id;
}
/** Tình hình của người đang soi. Bài úp thì chỉ biết số lá, như mọi người trong bàn. */
function personCard(p) {
  const s = state, row = book.rows.find((r) => r.id === p.id), title = badge(p, titles(s.players)), facts = [];
  facts.push([row ? `Thắng ${row.wins}, thua ${row.losses}` : 'Chưa chơi ván nào']);
  if (title) facts.push([title[0], `badge ${title[1]}`]);
  if (p.punish) facts.push([PUNISH[p.punish]]);
  if (p.left) facts.push(['Đã rời bàn']);
  else if (!p.online) facts.push(['Mất kết nối']);
  if (p.walk != null) facts.push(['Đang đi dạo']);
  else if (s.phase !== 'waiting') {
    if (!p.inRound) facts.push(['Nghỉ ván']);
    if (p.id === s.bankerId) facts.push([role(), 'role']);
    if (p.inRound && p.bet && s.game !== 'tienlen') facts.push([`Cược ${betText(p)}`]);
    p.hands.forEach((h, k) => facts.push([(p.hands.length > 1 ? `${doorName(k)}: ` : '') + (h.label || `${h.count} lá úp`)]));
  }
  return { card: p.name, net: p.net, facts };
}
function roamItems(items, btn) {
  const p = state.players.find((q) => q.id === view.inspecting());
  items.push({ masks: true }, { bag: true });
  if (!p) return items.push({ steer: true });
  items.push(personCard(p));
  btn('Lùi ra', () => view.inspect(null));
  if (state.players.length > 2) btn('Người kế', () => view.inspect(nextPerson(p.id)));
  btn('Ném', () => throwHeld(p.id), { primary: true, off: p.left });
}
/** Cần gạt và cụm nút; actionKey không đổi khi đang đi nên ngón tay đang giữ không bị hụt. */
function steerPad() {
  const pad = el('div', 'stick'), knob = el('i'), acts = el('div', 'acts');
  pad.append(knob);
  pad.setAttribute('role', 'img');
  pad.setAttribute('aria-label', 'Cần gạt để đi, hoặc dùng phím W A S D');
  let finger = null;
  const move = (e) => {
    if (e.pointerId !== finger) return;
    const box = pad.getBoundingClientRect(), R = box.width / 2 - 18;
    let x = (e.clientX - box.left - box.width / 2) / R, y = (e.clientY - box.top - box.height / 2) / R;
    const far = Math.hypot(x, y), k = far > 1 ? 1 / far : 1;
    x *= k; y *= k;
    knob.style.transform = `translate(${x * R}px, ${y * R}px)`;
    if (far < .18) view.steer(0, 0); else view.steer(x, -y);
  };
  const stop = (e) => { if (e.pointerId !== finger) return; finger = null; knob.style.transform = ''; view.steer(0, 0); };
  pad.onpointerdown = (e) => { if (finger != null) return; finger = e.pointerId; pad.setPointerCapture(finger); move(e); };
  pad.onpointermove = move;
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = stop;
  pad.oncontextmenu = acts.oncontextmenu = (e) => e.preventDefault(); // giữ lâu trên điện thoại
  for (const [cls, text, key, fn] of [['throw primary', 'Ném', 'E', () => throwHeld()], ['kick', 'Đá', 'F', kick], ['zap', 'Chích', 'R', zap], ['mount', 'Lên bàn', 'T', view.mount], ['jump', 'Nhảy', '', hopUp], ['look', 'Soi', 'Q', look]]) {
    const b = el('button', cls, text);
    b.type = 'button';
    if (key) b.append(el('kbd', '', key));
    // chạm là ăn ngay, tay kia vẫn giữ cần gạt; riêng Soi đổi cả cụm nút nên chờ nhấc tay
    if (fn !== look) b.onpointerdown = (e) => { if (!e.button) fn(); };
    b.onclick = (e) => { if (fn === look || !e.detail) fn(); if (e.detail) b.blur(); };
    acts.append(b);
  }
  return [pad, acts];
}
function hopUp() { if (view.roaming() && view.jump()) send({ t: 'jump' }); }
// theo vị trí phím (e.code) để bộ gõ tiếng Việt hay Caps Lock không làm lệch
const SIDE = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 }, AHEAD = { KeyW: 1, ArrowUp: 1, KeyS: -1, ArrowDown: -1 };
const held = new Set();
function drive(code, down) {
  held.delete(code);
  if (down) held.add(code);
  const last = (keys) => keys[[...held].filter((k) => k in keys).pop()] || 0; // hai phím ngược nhau: theo phím bấm sau
  view.steer(last(SIDE), last(AHEAD));
}
function letGo() { held.clear(); view.steer(0, 0); }
addEventListener('keydown', (e) => {
  if (!view.roaming() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, dialog')) return;
  if (e.code in SIDE || e.code in AHEAD) { e.preventDefault(); if (!held.has(e.code)) drive(e.code, true); }
  else if (e.code === 'Space') {
    if (e.target.closest?.('button')?.matches(':focus-visible')) return; // đang chọn nút bằng phím Tab
    e.preventDefault();
    hopUp();
  } else if (e.code === 'KeyE') throwHeld(); // giữ phím thì ném liên tục
  else if (e.code === 'KeyF') kick();
  else if (e.code === 'KeyR') zap();
  else if (e.code === 'KeyT') { if (!e.repeat) view.mount(); }
  else if (e.code === 'KeyQ') { if (!e.repeat) look(); }
  else if (/^Digit[1-9]$/.test(e.code)) hold(Object.keys(THROWS)[e.code[5] - 1]);
  else if (e.key === 'Escape' && !tossAt) { if (view.inspecting()) view.inspect(null); else toggleRoam(); }
}, { capture: true });
let rolled = 0;
$('scene').addEventListener('wheel', (e) => { // lăn chuột để đổi món
  if (!view.roaming()) return;
  rolled += e.deltaY;
  if (Math.abs(rolled) < 60) return;
  const kinds = Object.keys(THROWS);
  hold(kinds[(kinds.indexOf(holding) + Math.sign(rolled) + kinds.length) % kinds.length]);
  rolled = 0;
}, { passive: true });
addEventListener('keyup', (e) => { if (held.has(e.code)) drive(e.code, false); });
addEventListener('blur', letGo);
addEventListener('focusin', (e) => { if (e.target.closest('input, dialog')) letGo(); });
$('roamBtn').onclick = toggleRoam;

let actionKey = '';
function renderHud() {
  const s = state, m = me(), boss = s.bankerId === s.me;
  $('statusText').textContent = statusText();
  $('timer').style.visibility = s.phase === 'waiting' ? 'hidden' : '';
  const roam = view.roaming();
  $('roamBtn').hidden = !roam && !canRoam();
  $('roamBtn').textContent = roam ? 'Về ghế' : 'Đi dạo';
  $('roamBtn').classList.toggle('primary', roam && !view.inspecting());

  const info = $('meInfo');
  info.replaceChildren(el('b', '', m.name), ' ', el('span', `coin ${tone(m.net)}`, signedShort(m.net)));
  const title = badge(m, titles(s.players));
  if (title) info.append(' ', el('span', `badge ${title[1]}`, title[0]));
  if (mark) info.append(' ', el('span', 'badge cold', PUNISH[mark]));
  if (boss && s.phase !== 'waiting') info.append(' ', el('span', 'role', role()));
  if (m.bet && s.phase !== 'waiting') info.append(' ', el('span', '', `cược ${betText(m)}`));

  const locked = pending !== '' && pending === lockKey();
  const items = []; // { hint } | { sum } | { notes } | { text, fn, primary, off }
  const btn = (text, fn, o = {}) => items.push({ text, fn, primary: !!o.primary, off: !!o.off || locked });
  const cur = m.hands[focus];
  const open = !!cur && handOpen(cur, focus); // đã lật hết bài của cửa đang cầm
  const hand = open && s.game !== 'tienlen' ? GAMES[s.game].evaluate(cur.cards) : null;
  const tienlen = s.game === 'tienlen';
  if (m.hands.length > 1) items.push({ name: 'Các cửa của bạn', picks: m.hands.map((h, k) => ({
    text: doorName(k),
    sub: (handOpen(h, k) ? GAMES.xidach.evaluate(h.cards).label : 'chưa lật') + (h.checked || s.phase === 'result' ? `, ${h.delta ? signedShort(h.delta) : 'hoà'}` : ''),
    tone: h.checked || s.phase === 'result' ? tone(h.delta) : '',
    on: k === focus && s.phase !== 'result',
    fn: () => { setFocus(k); renderHud(); },
  })) });
  if (roam) roamItems(items, btn);
  else if (s.phase === 'waiting') {
    items.push({ invite: inviteUrl(), primary: s.players.length < 2 });
    if (tienlen) items.push({ hint: `Mức cược ${full(s.nextStake)}` });
    if (tienlen && s.hostId === s.me) items.push({ name: 'Mức cược', picks: stakePicks() });
    if (s.hostId === s.me) btn('Thêm máy', () => send({ t: 'addBot' }), { off: s.players.length >= MAX_PLAYERS });
    btn('Bắt đầu', () => send({ t: 'start' }), { primary: true, off: s.players.length < 2 });
  } else if (s.phase === 'betting' && tienlen) {
    if (m.inRound && !m.bet) {
      items.push({ hint: `Mức cược ${full(s.stake)}` });
      btn('Nghỉ ván', () => act({ t: 'skip' }));
      btn('Vào ván', () => act({ t: 'bet', amount: s.stake }), { primary: true });
    }
  } else if (s.phase === 'turn') {
    if (m.inRound) tienLenItems(items, btn);
  } else if (s.phase === 'betting' && m.inRound && !boss && !m.bet) {
    const many = s.game === 'xidach' ? doors : 1;
    items.push({ sum: full(draft), sub: many > 1 ? `× ${many} cửa = ${full(draft * many)}` : '' }, { notes: true, off: locked });
    if (s.game === 'xidach') items.push({ name: 'Số cửa', picks: Array.from({ length: MAX_DOORS }, (_, i) => ({
      text: `${i + 1} cửa`, on: doors === i + 1, off: locked, fn: () => { doors = i + 1; localStorage.setItem('doors', doors); renderHud(); },
    })) });
    btn('Xoá', () => { draft = 0; remembered = false; renderHud(); }, { off: !draft });
    btn('Nghỉ ván', () => act({ t: 'skip' }));
    btn('Đặt cược', () => { lastBet = draft; localStorage.setItem('lastBet', draft); betAt = performance.now(); act({ t: 'bet', amount: draft, doors: many }); }, { primary: true, off: !draft });
  } else if (s.phase === 'betting' && m.inRound && !boss) {
    btn('Đổi cược', () => {
      if (performance.now() - betAt < 600) return; // chạm đúp nút Đặt cược
      draft = m.bet; remembered = true;
      act({ t: 'unbet' });
    });
  } else if (['peek', 'play', 'dealer'].includes(s.phase) && m.inRound && cur && !cur.shown) {
    const ready = s.phase !== 'dealer' || !boss || !cur.cards || canCheck(cur.cards);
    if (hand && m.hands.length < 2) items.push({ hint: `Bài của bạn: ${hand.label}${ready ? '' : `, đủ ${DEALER_MIN} mới được xét`}` });
    if (!open) btn('Lật nhanh', () => view.peelAll());
    else if (s.phase === 'peek') btn('Ngửa bài', () => act({ t: 'show' }), { primary: true });
    else if (s.phase === 'play' && !boss && !cur.done) {
      btn('Rút thêm', () => act({ t: 'hit', hand: focus }), { primary: hand.points < PLAYER_MIN, off: cur.count >= MAX_CARDS });
      btn(hand.points < PLAYER_MIN ? `Dằn (đủ ${PLAYER_MIN})` : 'Dằn', () => act({ t: 'stand', hand: focus }), { primary: hand.points >= PLAYER_MIN, off: hand.points < PLAYER_MIN });
    } else if (s.phase === 'dealer' && boss) {
      // mỗi lần bấm mở một cửa; xét xong nút vẫn đứng yên để bấm đúp không trúng người kế bên
      const others = s.players.filter((p) => p.inRound && p.id !== s.me);
      items.push({ name: 'Xét bài từng người', picks: others.map((p) => {
        const k = p.hands.findIndex((h) => !h.checked), many = p.hands.length > 1;
        return {
          text: others.length > 7 ? p.name : `Xét ${p.name}`, sub: k < 0 ? 'Đã xét' : `${many ? `Cửa ${k + 1}/${p.hands.length}, ` : 'Cược '}${short(p.bet)}`, wrap: true, off: !ready || k < 0,
          fn: () => send({ t: 'check', id: p.id, hand: k }),
        };
      }) });
      if (!hand.bust && cur.count < MAX_CARDS) btn('Rút thêm', () => act({ t: 'hit' }), { primary: !ready });
    }
  } else if (['play', 'dealer'].includes(s.phase) && cur?.checked && m.hands.length < 2) {
    items.push({ hint: `${cur.label}${cur.against ? `, cái ${cur.against}` : ''}: ${cur.delta ? signedFull(cur.delta) : 'hoà'}` });
  }

  // chỉ dựng lại khi thật sự đổi, để ngón tay đang chạm không bị mất nút
  const key = roam ? `roam${JSON.stringify(items)}` : `${s.round}${s.phase}${JSON.stringify(items)}${s.game}${[...selected]}|${s.tl?.trick?.cards}`;
  if (key === actionKey) { if (roam && maskKey() !== maskPainted) paintMasks(); return; }
  actionKey = key;
  const scrolled = $('actions').querySelector('.picks.wrap')?.scrollLeft || 0;
  $('actions').replaceChildren(...items.flatMap((it) => {
    if (it.masks) return maskRow();
    if (it.bag) return bag();
    if (it.steer) return steerPad();
    if (it.card) {
      const box = el('div', 'card'), name = el('b', '', `${it.card} `), facts = el('div');
      name.append(el('span', `coin ${tone(it.net)}`, signedShort(it.net)));
      facts.append(...it.facts.map(([text, cls]) => el('span', cls || '', text)));
      box.append(name, facts);
      return box;
    }
    if (it.invite) return inviteBox(it.invite, it.primary);
    if (it.hint) return el('div', 'hint', it.hint);
    if (it.picks) return picks(it.picks, it.name);
    if (it.sum) { const d = el('div', 'sum', it.sum); if (it.sub) d.append(el('small', '', it.sub)); return d; }
    if (it.notes) {
      const g = el('div', 'notes');
      for (const v of NOTES) {
        const b = el('button', 'note', `+${v / 1000}k`);
        [['--note', NOTE_CSS[v][0]], ['--ink', NOTE_CSS[v][1]]].forEach((p) => b.style.setProperty(...p));
        b.disabled = it.off || (!remembered && draft + v > MAX_BET);
        b.onclick = () => { draft = remembered ? v : draft + v; remembered = false; sound.play('chip'); renderHud(); };
        g.append(b);
      }
      return g;
    }
    const b = el('button', it.primary ? 'primary' : '', it.text);
    b.disabled = it.off;
    b.onclick = it.fn;
    return b;
  }));
  const grid = $('actions').querySelector('.picks.wrap');
  if (grid) grid.scrollLeft = scrolled;
  if (roam) { paintBag(); paintMasks(); }
  view.setLift(grid ? grid.offsetHeight + 8 : 0);
}

// ---------- bộ đếm ----------
function renderBook() {
  const body = $('bookBody');
  const rows = [...book.rows].sort((a, b) => b.net - a.net);
  $('resetBtn').hidden = !rows.length || state?.hostId !== state?.me;
  $('resetBtn').textContent = 'Xoá sổ'; $('resetBtn').dataset.sure = '';
  if (!rows.length) { body.replaceChildren(el('p', '', 'Chưa có ván nào. Chơi xong một ván là sổ tự ghi ai lời, ai lỗ.')); return; }
  const cells = (tag, list) => { const tr = el('tr'); list.forEach(([t, c]) => tr.append(el(tag, c, t))); return tr; };
  const table = el('table', 'score');
  table.append(cells('th', [['Người chơi'], ['Thắng'], ['Thua'], ['Lời / lỗ']]));
  for (const r of rows) table.append(cells('td', [[r.id === state.me ? `${r.name} (bạn)` : r.name], [r.wins], [r.losses], [r.net ? signedFull(r.net) : '0đ', tone(r.net)]]));
  const names = Object.fromEntries(book.rows.map((r) => [r.id, r.name]));
  const list = el('ul', 'rounds');
  for (const h of [...book.history].reverse()) {
    const li = el('li'), line = el('div');
    for (const [id, d] of Object.entries(h.deltas).sort((a, b) => b[1] - a[1])) {
      const one = el('span', '', `${names[id] ?? ''} `);
      one.append(el('b', tone(d), d ? signedShort(d) : 'hoà'));
      line.append(one);
    }
    li.append(el('small', '', `Ván ${h.n}, ${GAMES[h.game].name}, ${h.banker ? `${names[h.banker] ?? ''} ${h.game === 'bacay' ? 'cầm chương' : 'làm cái'}` : `mức ${short(h.stake)}`}`), line);
    list.append(li);
  }
  body.replaceChildren(table, el('h3', '', 'Từng ván'), list);
}
const openBook = () => { renderBook(); $('book').showModal(); };
$('bookBtn').onclick = $('meInfo').onclick = openBook;
$('resetBtn').onclick = (e) => {
  if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = 'Bấm lần nữa để xoá'; return; }
  send({ t: 'resetBook' });
};

// ---------- menu ----------
function renderMenu() {
  $('hostMenu').hidden = state.hostId !== state.me;
  const pick = document.querySelector(`#gameSwitch [value="${state.nextGame}"]`);
  if (pick) pick.checked = true;
  const tl = state.nextGame === 'tienlen';
  const stakeKey = tl ? state.nextStake : '';
  if ($('stakeMenu').dataset.key !== String(stakeKey)) {
    $('stakeMenu').dataset.key = stakeKey;
    $('stakeMenu').replaceChildren(...(tl ? [el('p', '', 'Mức cược tiến lên, áp dụng từ ván sau'), picks(stakePicks(), 'Mức cược')] : []));
  }
  $('addBot').disabled = state.players.length >= MAX_PLAYERS;
  $('removeBot').disabled = !state.players.some((p) => p.bot && !p.left);
}
$('gameSwitch').onchange = (e) => send({ t: 'setGame', game: e.target.value });
$('addBot').onclick = () => send({ t: 'addBot' });
$('removeBot').onclick = () => send({ t: 'removeBot' });

const tags = new Map();
/** Danh hiệu cạnh tên: chuỗi thắng thua trước, rồi tới trùm bàn và người lỗ nhất. */
function badge(p, { rich, broke }) {
  if (Math.abs(p.streak) >= 3) return [p.streak > 0 ? `Đỏ ${p.streak} ván` : `Đen ${-p.streak} ván`, p.streak > 0 ? 'hot' : 'cold'];
  return p.id === rich ? ['Trùm bàn', 'hot'] : p.id === broke ? ['Chúa Chổm', 'cold'] : null;
}
function renderTags() {
  const alive = new Set(), top = titles(state.players);
  const crowd = state.players.length > 8;
  if (crowd !== $('labels').classList.contains('crowd')) {
    $('labels').classList.toggle('crowd', crowd);
    for (const t of tags.values()) t.top = 0;
  }
  for (const p of state.players) {
    if (p.id === state.me) continue;
    alive.add(p.id);
    let t = tags.get(p.id);
    if (!t) {
      const root = el('div', 'tag');
      t = { root, box: el('div', 'in'), bubble: el('div', 'bubble'), panda: el('div', 'panda') };
      t.box.setAttribute('role', 'button'); t.box.tabIndex = 0; t.box.title = 'Chạm để ném đồ';
      t.box.onclick = (e) => { if (!e.target.closest('button')) poke(p.id); };
      t.box.onkeydown = (e) => { if (e.target === t.box && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); poke(p.id); } };
      root.append(t.bubble, t.box, t.panda);
      $('labels').append(root);
      tags.set(p.id, t);
    }
    const boss = p.id === state.bankerId && state.phase !== 'waiting', tl = state.tl;
    t.root.className = `tag${boss ? ' banker' : ''}${tl?.turn === p.id ? ' turn' : ''}${p.walk == null ? '' : ' roam'}${p.online && !p.left ? '' : ' off'}`;
    const title = badge(p, top);
    const key = JSON.stringify([p, title, boss, crowd, state.phase, tl && [tl.turn === p.id, tl.passed.includes(p.id), tl.places[p.id]]]);
    if (t.key === key) continue; // giữ nguyên DOM để hiệu ứng không chạy lại
    t.key = key;
    t.top = 0; // đo lại ở khung hình sau
    t.box.replaceChildren(el('div', 'name', p.name));
    const line = el('div');
    line.append(el('span', `coin ${tone(p.net)}`, signedShort(p.net)));
    if (boss) line.append(' ', el('span', 'role', role()));
    t.box.append(line);
    if (title) t.box.append(el('div', `badge ${title[1]}`, title[0]));
    if (p.left) t.box.append(el('div', '', 'Đã rời bàn'));
    else if (!p.online) t.box.append(el('div', '', 'Mất kết nối'));
    const many = p.hands.length > 1;
    // bàn đông: mỗi nhãn chỉ giữ một dòng tình hình, số lá đã thấy trên bàn
    const told = crowd && (p.hands.some((h) => h.label) || (state.phase === 'play' && p.hands.some((h) => h.done)));
    if (p.bet && !told && !tl && ['betting', 'peek', 'play', 'dealer'].includes(state.phase) && p.hands.every((h) => !h.checked)) t.box.append(el('div', '', state.game === 'tienlen' ? 'Vào ván' : `Cược ${betText(p)}`));
    if (!p.inRound && state.phase !== 'waiting' && !p.left) t.box.append(el('div', '', p.walk == null ? 'Nghỉ ván' : 'Đang đi dạo'));
    if (state.phase === 'play' && p.inRound && !boss && (!crowd || told) && p.hands.some((h) => !h.checked)) {
      const done = p.hands.filter((h) => h.done).length, total = p.hands.reduce((n, h) => n + h.count, 0);
      t.box.append(el('div', '', many ? (done === p.hands.length ? 'Xong' : `Xong ${done}/${p.hands.length} cửa`) : done ? `Xong, ${total} lá` : `${total} lá`));
    }
    if (state.phase === 'turn' && p.inRound) t.box.append(el('div', '', tl.places[p.id] ? tl.places[p.id] : `${p.hands[0].count} lá${tl.passed.includes(p.id) ? ', bỏ lượt' : ''}`));
    if (state.phase !== 'waiting') p.hands.forEach((h, k) => {
      if (!h.label) return;
      const line = el('div', 'hand late', `${many ? `${k + 1}: ` : ''}${h.label}`);
      if (state.phase === 'result' || h.checked) {
        const d = boss ? p.delta : h.delta; // cái chỉ có một tay bài nhưng ăn thua với mọi cửa
        line.append(' ', el('span', tone(d), d ? signedShort(d) : 'hoà'));
      }
      t.box.append(line);
    });
  }
  for (const [id, t] of tags) if (!alive.has(id)) { t.root.remove(); tags.delete(id); }
}

// ---------- trò chuyện ----------
function onChat({ id, name, text }) {
  const line = el('div');
  line.append(el('b', '', name), ' ', text);
  const log = $('chatLog');
  log.append(line);
  while (log.childElementCount > 60) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  const fx = chatSound(text);
  if (fx && performance.now() - chatFx > 700) { chatFx = performance.now(); sound.play(fx); if (fx === 'slam') view.slam(); } // bấm liên tục cũng không ồn
  view.talk(id, fx === 'laugh');
  bubble(id, text);
}
function bubble(id, text) {
  const t = tags.get(id), b = id === state?.me ? $('myBubble') : t?.bubble;
  if (!b) return;
  b.textContent = text;
  b.classList.add('on');
  if (b !== $('myBubble')) { t.bw = b.offsetWidth; t.bh = b.offsetHeight; } // đặt chỗ ở mỗi khung hình, xem view.start
  clearTimeout(b.timer);
  b.timer = setTimeout(() => b.classList.remove('on'), 4500);
}
const pics = {}; // tải sẵn và giữ lại, để lúc bật là hiện ngay
const pic = (name) => (pics[name] ??= Object.assign(new Image(), { alt: '', src: `/panda/${name}.jpg` }));
Object.values(PANDA).flat().forEach(([name]) => pic(name));
/** Mặt gấu trúc bật trước mặt một người. face = [ảnh, câu], máy chủ chọn nên cả bàn thấy giống nhau. */
function panda(id, face) {
  const box = id === state?.me ? $('myPanda') : tags.get(id)?.panda;
  if (!box || !face) return;
  box.replaceChildren(pic(face[0]).cloneNode(), el('b', '', face[1]));
  box.classList.remove('on');
  void box.offsetWidth; // chạy lại hiệu ứng bật
  box.classList.add('on');
  box.half = box.offsetWidth / 2 + 4; // chừa chỗ ở mép màn hình, xem view.start
  clearTimeout(box.timer);
  box.timer = setTimeout(() => box.classList.remove('on'), 3200);
}
function onEmote({ id, kind }) {
  const e = EMOTES[kind];
  if (!e || !state) return;
  view.emote(id, kind);
  sound.play(e.fx);
  if (kind === 'vo') view.slam();
  bubble(id, e.text);
}
for (const [kind, e] of Object.entries(EMOTES)) { const b = el('button', '', e.name); b.type = 'button'; b.onclick = () => { send({ t: 'emote', kind }); $('chat').hidden = true; }; $('emotes').append(b); }
for (const q of QUICK) { const b = el('button', q.fx ? 'fx' : '', q.text); b.type = 'button'; b.onclick = () => { send({ t: 'chat', text: q.text }); $('chat').hidden = true; }; $('quickChat').append(b); }
$('chatBtn').onclick = () => { $('chat').hidden = !$('chat').hidden; };
$('chatForm').onsubmit = (e) => { e.preventDefault(); const i = $('chatInput'); if (i.value.trim()) send({ t: 'chat', text: i.value }); i.value = ''; };

// ---------- ném đồ ----------
let tossAt = null;
function closeToss() { tossAt = null; $('toss').hidden = true; }
function openToss(id) {
  const p = state?.players.find((q) => q.id === id), t = tags.get(id);
  if (!p || !t || p.left) return;
  if (tossAt === id) return closeToss();
  tossAt = id;
  $('chat').hidden = true;
  if (!$('tossItems').childElementCount) view.thumbs(Object.keys(THROWS)).forEach((pic, i) => {
    const [kind, name] = Object.entries(THROWS)[i], b = el('button');
    b.type = 'button';
    b.append(pic, el('span', '', name));
    b.onclick = () => {
      send({ t: 'throw', id: tossAt, item: kind });
      const all = [...$('tossItems').children];
      all.forEach((x) => { x.disabled = true; });
      setTimeout(() => all.forEach((x) => { x.disabled = false; }), 850);
    };
    $('tossItems').append(b);
  });
  $('tossTitle').textContent = `Ném gì vào ${p.name}?`;
  $('toss').hidden = false;
  const box = t.box.getBoundingClientRect(), own = $('toss').getBoundingClientRect();
  $('toss').style.left = `${Math.max(8, Math.min(innerWidth - own.width - 8, box.left + box.width / 2 - own.width / 2))}px`;
  // đừng che mặt người bị ném: đặt trên nhãn, chật quá thì xuống dưới mặt gấu trúc
  const above = box.top - own.height - 8;
  $('toss').style.top = `${above > 90 ? above : Math.min(innerHeight - own.height - 8, box.bottom + 122)}px`;
}
addEventListener('pointerdown', (e) => { if (tossAt && !e.target.closest('#toss, .tag')) closeToss(); }, { capture: true });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeToss(); });
/** Chữ bật lên kiểu truyện tranh. */
function word(text, x, y, big) {
  const w = el('div', big ? 'word big' : 'word', text);
  w.style.left = `${x}px`; w.style.top = `${y}px`;
  $('words').append(w);
  const half = w.offsetWidth / 2 + 8; // người ngồi sát mép: đẩy chữ vào trong màn hình
  w.style.left = `${half * 2 > innerWidth ? innerWidth / 2 : Math.max(half, Math.min(innerWidth - half, x))}px`;
  setTimeout(() => w.remove(), 1200);
}
/** Chữ bật ra dưới thẻ tên một người. Người đó đang có mặt gấu trúc thì chữ nằm dưới nó, khỏi che mặt. */
function wordOn(id, text) {
  const t = tags.get(id);
  if (!t) return;
  const r = t.box.getBoundingClientRect();
  word(text, r.left + r.width / 2, r.bottom + (t.panda.classList.contains('on') ? t.panda.offsetHeight + 24 : 34));
}
/** Vết văng: thân méo có tua, vài giọt bắn ra và chảy xuống. */
function splat({ stain, core }) {
  const hex = (c) => `#${c.toString(16).padStart(6, '0')}`, R = (a, b) => (a + Math.random() * (b - a)).toFixed(1);
  const n = 13, pts = Array.from({ length: n * 2 }, (_, i) => {
    const a = i * Math.PI / n, r = i % 2 ? +R(42, 50) : +R(58, 92);
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
  const mid = (p, q) => `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`;
  const d = pts.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, pts[(i + 1) % pts.length])}`).join('');
  const drops = Array.from({ length: 7 }, () => { const a = Math.random() * 6.28, r = +R(82, 104); return `<circle cx="${(Math.sin(a) * r).toFixed(1)}" cy="${(Math.cos(a) * r).toFixed(1)}" r="${R(2.5, 7)}"/>`; }).join('');
  const drips = [-26, 4, 30].map((x) => `<rect x="${x}" y="20" width="${R(8, 13)}" height="${R(50, 100)}" rx="6"/>`).join('');
  return `<svg viewBox="-125 -125 250 250"><g fill="${hex(stain)}"><path d="M${mid(pts.at(-1), pts[0])}${d}Z"/>${drops}${drips}</g><ellipse cx="4" cy="4" rx="27" ry="25" fill="${hex(core)}"/><ellipse cx="-6" cy="-6" rx="7" ry="4" fill="#fff" opacity=".6" transform="rotate(-35 -6 -6)"/></svg>`;
}
/** Người thua đậm nhất vừa bị phạt, hoặc vừa hết phạt. */
function onPunish(id, kind, fresh) {
  if (id === state?.me) { mark = kind; renderHud(); }
  if (!kind || fresh) return;
  sound.play({ lonoi: 'splat', nonrach: 'boing', muiheo: 'oink' }[kind]);
  if (id === state?.me) word(`${PUNISH[kind]}!`, innerWidth / 2, innerHeight * .4, true);
  else wordOn(id, `${PUNISH[kind]}!`);
}
function onHit(id, h, giant, face) {
  setTimeout(() => panda(id, face), h.zap ? 2300 : 650); // nhường chữ bật lên trước; bị chích thì giật xong, bốc khói rồi mới hiện
  if (giant) word('Hội đồng!', innerWidth / 2, innerHeight * .28, true);
  if (id === state?.me) {
    word(h.word, innerWidth / 2, innerHeight * .42, true);
    buzz(h.zap ? [60, 40, 60, 40, 60, 40, 200] : 80);
    if (h.zap) { const glow = el('div', 'volt'); $('words').append(glow); setTimeout(() => glow.remove(), 1400); }
    if (h.stain == null) return;
    const s = el('div', 'stain');
    s.innerHTML = splat(h);
    s.style.left = `${25 + Math.random() * 50}%`; s.style.top = `${24 + Math.random() * 22}%`;
    $('words').append(s);
    setTimeout(() => s.remove(), 1500);
  } else wordOn(id, h.word);
}

// ---------- linh tinh ----------
/** Chờ lật bài xong mới làm, và chỉ khi vẫn còn ở bàn đó. */
function afterDeal(sec, fn) {
  const code = state?.code;
  setTimeout(() => { if (state && state.code === code) fn(); }, 1000 * (sec + view.dealLeft()));
}
function onNotice(m) {
  const show = () => { toast(m.text); if (m.fx) sound.play(m.fx); if (m.say) setTimeout(() => sound.say(m.text), m.fx ? 1100 : 0); }; // tiếng động xong MC mới nói
  if (m.fx === 'chop') { view.shake(1); word('CHẶT!', innerWidth / 2, innerHeight * .4, true); buzz([60, 40, 120]); }
  if (m.late) afterDeal(2.6, show); else show(); // sau tiếng thắng thua
}
let toastTimer;
function toast(text, ms = 2800) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
}
$('copyBtn').onclick = copyInvite;
// Điện thoại khoá màn hình hay chuyển app: vào lại ngay khi mở ra
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* không bắt buộc */ } }
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (!session) return;
  keepAwake();
  if (ws?.readyState !== 1 || Date.now() - hiddenAt > 15000) reconnect();
  else heardAt = Date.now(); // lúc ẩn không hỏi thăm, đừng tính là im lặng
});
// ---------- cài đặt ----------
const canBuzz = 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;
let buzzOn = localStorage.getItem('buzz') !== 'off';
function buzz(pattern) { if (buzzOn) navigator.vibrate?.(pattern); }
function paintSettings() {
  $('setSound').checked = sound.enabled;
  $('setMusic').checked = sound.musicOn;
  $('setMc').checked = sound.mcOn;
  $('setBuzz').checked = buzzOn;
  $('musicVol').value = sound.volume.music;
  $('fxVol').value = sound.volume.fx;
  // tắt cái trên thì cái dưới có chỉnh cũng không nghe thấy gì
  for (const id of ['setMusic', 'fxVol', 'setMc']) $(id).disabled = !sound.enabled;
  $('musicVol').disabled = !sound.enabled || !sound.musicOn;
  $('mcRow').hidden = !sound.hasMc(); // máy không có giọng tiếng Việt thì thôi
  $('buzzRow').hidden = !canBuzz;
}
$('setSound').onchange = () => { sound.toggle(); paintSettings(); };
$('setMusic').onchange = () => { sound.toggleMusic(); paintSettings(); };
$('setMc').onchange = () => { if (sound.toggleMc()) sound.say('Xin chào cả bàn!'); };
$('setBuzz').onchange = () => { buzzOn = !buzzOn; localStorage.setItem('buzz', buzzOn ? 'on' : 'off'); buzz(60); };
$('musicVol').oninput = (e) => sound.setVolume('music', +e.target.value);
$('fxVol').oninput = (e) => sound.setVolume('fx', +e.target.value);
$('fxVol').onchange = () => sound.play('chip'); // nghe thử mức vừa chọn
sound.onVoices(paintSettings);
paintSettings();
document.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => $(b.dataset.open).showModal(); });

view.setHooks({ sound: sound.play, onPeel: (n) => { peeled = n; if (state) { hearHands(); nextDoor(); renderHud(); renderTags(); } }, onTap: tapCard, onPoke: poke, onInspect: () => { closeToss(); if (state) renderHud(); }, onHit, onPunish });
await Promise.race([
  Promise.all([document.fonts.load('700 58px Phudu', 'AJQK0123456789'), document.fonts.ready]),
  new Promise((r) => setTimeout(r, 2500)),
]);
addEventListener('resize', () => { for (const t of tags.values()) t.top = 0; });
view.showLobby();
view.start(() => {
  const spots = [], seen = new Set();
  if (state) tellRoam();
  view.eachHead((id, x, y) => {
    const t = tags.get(id);
    if (!t) return;
    const meme = t.panda.classList.contains('on');
    if (view.roaming() && (x < -20 || x > innerWidth + 20) && !meme && id !== view.aiming()) return; // đi dạo thì có người nằm ngoài khung hình; người đang nhắm thì nhãn bám mép
    seen.add(t);
    if (!t.top) {
      t.w = t.box.offsetWidth; t.h = t.box.offsetHeight;
      t.top = $('timer').getBoundingClientRect().bottom + 6 + t.h; // không đè lên dòng trạng thái
    }
    const edge = Math.max(meme ? t.panda.half : 0, Math.min(56, t.w / 2 + 4));
    spots.push({ t, x: Math.min(innerWidth - edge, Math.max(edge, x)), y: Math.max(t.top, y) });
  });
  for (const t of tags.values()) t.root.classList.toggle('away', !seen.has(t));
  const own = $('myPanda');
  if (own.classList.contains('on')) { // mặt gấu trúc của mình: đang cầm bài thì đứng trên bài, không che lá nào
    const over = Math.max(0, own.parentElement.getBoundingClientRect().top - view.handTop(156));
    own.classList.toggle('up', over > 0);
    own.style.bottom = `calc(100% + ${over + 8}px)`;
  }
  for (const [id, t] of tags) {
    t.root.classList.toggle('near', id === view.inspecting()); // tên đã có trên thẻ soi
    t.root.classList.toggle('aim', id === view.aiming());
  }
  if (view.roaming()) {
    $('actions').querySelector('.kick')?.classList.toggle('ready', view.canKick());
    const up = $('actions').querySelector('.mount')?.firstChild, says = view.onTop() ? 'Xuống' : 'Lên bàn';
    if (up && up.data !== says) up.data = says;
    $('actions').querySelector('.zap')?.classList.toggle('ready', view.canZap());
    if (state && $('statusText').textContent !== statusText()) $('statusText').textContent = statusText(); // tên người đang nhắm đổi theo bước chân
  }
  // người ngồi gần giữ chỗ, nhãn của người ngồi xa hơn né lên trên
  spots.sort((a, b) => b.y - a.y).forEach((a, i) => {
    for (const b of spots.slice(0, i)) {
      if (Math.abs(a.x - b.x) < (a.t.w + b.t.w) / 2 && a.y > b.y - b.t.h - 2 && a.y - a.t.h < b.y) a.y = Math.max(a.t.top, b.y - b.t.h - 2);
    }
    const { t } = a, b = t.bubble;
    if (b.classList.contains('on')) { // nằm trên nhãn; hết chỗ thì đè lên nhãn chứ không đè dòng trạng thái, không tràn mép
      const half = t.bw / 2 + 6;
      b.style.left = `${Math.max(half, Math.min(innerWidth - half, a.x)) - a.x}px`;
      b.style.top = `${Math.max(t.top - t.h, a.y - t.h - t.bh - 6) - a.y}px`;
    }
    a.t.root.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`;
  });
  if (state?.total) {
    const f = Math.max(0, (deadline - performance.now()) / state.total);
    $('timer').firstElementChild.style.transform = `scaleX(${f})`;
    const urgent = f < .25 && state.phase !== 'result';
    $('timer').classList.toggle('urgent', urgent);
    if (urgent) nag();
    sound.setHurry(urgent);
  } else sound.setHurry(false);
});
if (session) connect({ t: 'resume', ...session });
else loadRooms();

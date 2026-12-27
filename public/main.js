import * as view from './scene.js';
import * as sound from './sound.js';
import { GAMES, NOTES, MAX_BET, MAX_CARDS, PLAYER_MIN, DEALER_MIN } from '/shared/rules.js';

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
const QUICK = ['Nặn đi!', 'Đen thôi, đỏ quên đi', 'Ăn rồi!', 'Nhanh lên nào', 'Nhà cái run chưa?', 'Hay lắm!'];

let ws = null;
let state = null;
let session = null;      // { code, token }: chỉ sống trong tab này, để F5 không mất chỗ
let lan = null;
let deadline = 0;
let peeled = 0;            // số lá của mình đã lật
let book = { rows: [], history: [] };
let draft = 0;             // số tiền đang chọn để đặt
let remembered = false;    // đang hiện mức ván trước: chạm tờ tiền là chọn lại từ đầu
let lastBet = +localStorage.getItem('lastBet') || 50000;
let pending = '';          // đã gửi lệnh ở trạng thái này, khoá nút để khỏi bấm đúp
let wake = null;
let retry = null;

try { session = JSON.parse(sessionStorage.getItem('session')); } catch { /* bỏ qua */ }
$('name').value = localStorage.getItem('name') || '';
const invite = (new URLSearchParams(location.search).get('ban') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const savedGame = document.querySelector(`#gamePick [value="${localStorage.getItem('game')}"]`);
if (savedGame) savedGame.checked = true;
if (invite) {
  $('inviteBtn').hidden = false;
  $('inviteBtn').textContent = `Vào bàn ${invite}`;
  $('createBtn').classList.remove('primary');
}

// ---------- kết nối ----------
const send = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
function connect(first) {
  clearTimeout(retry);
  const s = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  s.onopen = () => send(first);
  s.onmessage = (e) => s === ws && receive(JSON.parse(e.data));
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
function receive(m) {
  if (m.t === 'joined') {
    session = { code: m.code, token: m.token };
    lan = m.lan;
    sessionStorage.setItem('session', JSON.stringify(session));
    history.replaceState(null, '', `?ban=${m.code}`);
    $('offline').hidden = true;
    document.body.classList.remove('in-lobby');
    keepAwake();
  } else if (m.t === 'state') onState(m);
  else if (m.t === 'book') { book = m; if ($('book').open) renderBook(); }
  else if (m.t === 'chat') onChat(m);
  else if (m.t === 'notice') toast(m.text);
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
  $('chatLog').replaceChildren();
  $('labels').replaceChildren(); tags.clear();
  $('banner').className = '';
  document.body.classList.add('in-lobby');
  lobbyError(error);
  view.showLobby();
}
const lobbyError = (t) => { $('lobbyError').textContent = t; };

$('joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  // Enter trong ô mã bàn = vào bàn đó
  const mode = document.activeElement === $('code') ? 'code' : e.submitter?.dataset.mode || 'create';
  const code = e.submitter === $('inviteBtn') && document.activeElement !== $('code') ? invite : $('code').value.trim();
  if (mode === 'code' && !code) { lobbyError('Nhập mã bàn gồm 4 chữ cái.'); $('code').focus(); return; }
  const name = $('name').value.trim();
  const game = document.querySelector('#gamePick :checked').value;
  localStorage.setItem('name', name);
  localStorage.setItem('game', game);
  lobbyError('');
  session = null;
  connect({ t: 'join', mode, code, name, game });
});
$('leaveBtn').onclick = () => { send({ t: 'leave' }); history.replaceState(null, '', '/'); toLobby(); };

// ---------- trạng thái ----------
const me = () => state.players.find((p) => p.id === state.me);
const nameOf = (id) => state.players.find((p) => p.id === id)?.name ?? '';

const role = () => GAMES[state.game].role;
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
      peeled = 0;
      draft = lastBet; remembered = true;
      if (s.bankerId !== s.me && me().inRound) alertTurn();
    }
    if (s.phase === 'dealer' && s.bankerId === s.me) alertTurn();
  }
  view.sync(s);
  document.documentElement.style.setProperty('--late', `${(view.dealLeft() + (s.phase === 'result' ? 1 : .5)).toFixed(2)}s`);
  if (s.phase === 'result' && prev && turned) { view.celebrate(s); showBanner(); }
  $('roomCode').textContent = s.code;
  renderTags();
  renderHud();
  renderMenu();
}
function alertTurn() { sound.play('turn'); navigator.vibrate?.(60); }

function showBanner() {
  const m = me();
  if (!m.inRound) return;
  const b = $('banner');
  b.replaceChildren(el('b', tone(m.delta), m.delta ? signedFull(m.delta) : 'Hoà'), el('span', '', m.label));
  if (state.nextBankerId !== state.bankerId) {
    const verb = state.game === 'bacay' ? 'cầm chương' : 'làm cái';
    b.append(document.createElement('br'), el('span', '', state.nextBankerId === state.me ? `Bạn ${verb} ván sau` : `${nameOf(state.nextBankerId)} ${verb} ván sau`));
  }
  b.className = 'on';
  if (m.delta) setTimeout(() => { sound.play(m.delta > 0 ? 'win' : 'lose'); if (m.delta > 0) navigator.vibrate?.([40, 60, 40]); }, 1000 * (1 + view.dealLeft()));
}

const lockKey = () => { const m = me(); return `${state.round}${state.phase}|${m.count}|${m.shown}|${m.bet}|${m.done}|${m.inRound}`; };
function act(msg) {
  send(msg);
  const key = pending = lockKey();
  setTimeout(() => { if (pending === key) { pending = ''; if (state) renderHud(); } }, 2500);
  renderHud();
}

function statusText() {
  const s = state, m = me(), boss = s.bankerId === s.me, banker = nameOf(s.bankerId);
  if (s.phase === 'waiting') return s.players.length < 2 ? 'Rủ thêm bạn hoặc thêm máy để chơi' : `${GAMES[s.game].name}: đủ người rồi, bắt đầu thôi`;
  if (s.phase === 'result') return s.nextGame !== s.game ? `Ván sau chơi ${GAMES[s.nextGame].name}` : 'Ván mới sắp bắt đầu';
  if (!m.inRound) return 'Bạn nghỉ ván này, chờ ván sau';
  if (s.phase === 'betting') {
    if (boss) return `Bạn là ${role().toLowerCase()}, chờ cả bàn đặt cược`;
    return m.bet ? 'Chờ người khác đặt cược' : `Đặt cược với ${role().toLowerCase()} ${banker}`;
  }
  if (s.phase === 'peek') return m.shown ? `Chờ ${waitingNames(s.players.filter((p) => p.inRound && !p.shown))} ngửa bài` : peeled < m.count ? 'Kéo mép lá bài để nặn' : 'Ngửa bài để so với cả bàn';
  if (s.phase === 'play') {
    if (!boss && !m.done) return peeled < m.count ? 'Kéo mép lá bài để nặn' : 'Rút thêm hay dằn?';
    return `Chờ ${waitingNames(s.players.filter((p) => p.inRound && !p.done && p.id !== s.bankerId))} rút bài`;
  }
  return boss ? 'Bạn là cái: rút thêm hoặc xét bài' : `Cái ${banker} đang rút bài`;
}

let actionKey = '';
function renderHud() {
  const s = state, m = me(), boss = s.bankerId === s.me;
  $('statusText').textContent = statusText();
  $('timer').style.visibility = s.phase === 'waiting' ? 'hidden' : '';

  const info = $('meInfo');
  info.replaceChildren(el('b', '', m.name), ' ', el('span', `coin ${tone(m.net)}`, signedShort(m.net)));
  if (boss && s.phase !== 'waiting') info.append(' ', el('span', 'role', role()));
  if (m.bet && s.phase !== 'waiting') info.append(' ', el('span', '', `cược ${short(m.bet)}`));

  const locked = pending !== '' && pending === lockKey();
  const items = []; // { hint } | { sum } | { notes } | { text, fn, primary, off }
  const btn = (text, fn, o = {}) => items.push({ text, fn, primary: !!o.primary, off: !!o.off || locked });
  const open = m.count > 0 && peeled >= m.count; // đã lật hết bài của mình
  const hand = m.cards && open ? GAMES[s.game].evaluate(m.cards) : null;
  if (s.phase === 'waiting') {
    if (s.hostId === s.me) btn('Thêm máy', () => send({ t: 'addBot' }), { off: s.players.length >= 8 });
    btn('Bắt đầu', () => send({ t: 'start' }), { primary: true, off: s.players.length < 2 });
  } else if (s.phase === 'betting' && m.inRound && !boss && !m.bet) {
    items.push({ sum: full(draft) }, { notes: true, off: locked });
    btn('Xoá', () => { draft = 0; remembered = false; renderHud(); }, { off: !draft });
    btn('Nghỉ ván', () => act({ t: 'skip' }));
    btn('Đặt cược', () => { lastBet = draft; localStorage.setItem('lastBet', draft); act({ t: 'bet', amount: draft }); }, { primary: true, off: !draft });
  } else if (['peek', 'play', 'dealer'].includes(s.phase) && m.inRound && !m.shown) {
    if (hand) items.push({ hint: `Bài của bạn: ${hand.label}` });
    if (!open) btn('Lật nhanh', () => view.peelAll());
    else if (s.phase === 'peek') btn('Ngửa bài', () => act({ t: 'show' }), { primary: true });
    else if (s.phase === 'play' && !boss && !m.done) {
      btn('Rút thêm', () => act({ t: 'hit' }), { primary: hand.points < PLAYER_MIN, off: m.count >= MAX_CARDS });
      btn(hand.points < PLAYER_MIN ? `Dằn (đủ ${PLAYER_MIN})` : 'Dằn', () => act({ t: 'stand' }), { primary: hand.points >= PLAYER_MIN, off: hand.points < PLAYER_MIN });
    } else if (s.phase === 'dealer' && boss) {
      btn('Rút thêm', () => act({ t: 'hit' }), { primary: hand.points < DEALER_MIN });
      btn(hand.points < DEALER_MIN ? `Xét hết (đủ ${DEALER_MIN})` : 'Xét hết', () => act({ t: 'stand' }), { primary: hand.points >= DEALER_MIN, off: hand.points < DEALER_MIN });
    }
  } else if (s.phase === 'dealer' && m.checked) {
    items.push({ hint: `${m.label}${m.against ? `, cái ${m.against}` : ''}: ${m.delta ? signedFull(m.delta) : 'hoà'}` });
  }

  // chỉ dựng lại khi thật sự đổi, để ngón tay đang chạm không bị mất nút
  const key = `${s.round}${s.phase}${JSON.stringify(items)}`;
  if (key === actionKey) return;
  actionKey = key;
  $('actions').replaceChildren(...items.map((it) => {
    if (it.hint) return el('div', 'hint', it.hint);
    if (it.sum) return el('div', 'sum', it.sum);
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
    li.append(el('small', '', `Ván ${h.n}, ${GAMES[h.game].name}, ${names[h.banker] ?? ''} ${h.game === 'bacay' ? 'cầm chương' : 'làm cái'}`), line);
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
  $('addBot').disabled = state.players.length >= 8;
  $('removeBot').disabled = !state.players.some((p) => p.bot && !p.left);
}
$('gameSwitch').onchange = (e) => send({ t: 'setGame', game: e.target.value });
$('addBot').onclick = () => send({ t: 'addBot' });
$('removeBot').onclick = () => send({ t: 'removeBot' });

const tags = new Map();
function renderTags() {
  const alive = new Set();
  for (const p of state.players) {
    if (p.id === state.me) continue;
    alive.add(p.id);
    let t = tags.get(p.id);
    if (!t) {
      const root = el('div', 'tag');
      t = { root, box: el('div', 'in'), bubble: el('div', 'bubble') };
      root.append(t.bubble, t.box);
      $('labels').append(root);
      tags.set(p.id, t);
    }
    const boss = p.id === state.bankerId && state.phase !== 'waiting';
    t.root.className = `tag${boss ? ' banker' : ''}${p.online && !p.left ? '' : ' off'}`;
    const mine = state.phase === 'dealer' && state.bankerId === state.me ? me() : null;
    const canCheck = !!mine && p.inRound && !p.checked && peeled >= mine.count && GAMES.xidach.evaluate(mine.cards).points >= DEALER_MIN;
    const key = JSON.stringify([p, boss, state.phase, canCheck]);
    if (t.key === key) continue; // giữ nguyên DOM để hiệu ứng không chạy lại
    t.key = key;
    t.box.replaceChildren(el('div', 'name', p.name));
    const line = el('div');
    line.append(el('span', `coin ${tone(p.net)}`, signedShort(p.net)));
    if (boss) line.append(' ', el('span', 'role', role()));
    t.box.append(line);
    if (p.left) t.box.append(el('div', '', 'Đã rời bàn'));
    else if (!p.online) t.box.append(el('div', '', 'Mất kết nối'));
    if (p.bet && ['betting', 'peek', 'play', 'dealer'].includes(state.phase) && !p.checked) t.box.append(el('div', '', `Cược ${short(p.bet)}`));
    if (!p.inRound && state.phase !== 'waiting' && !p.left) t.box.append(el('div', '', 'Nghỉ ván'));
    if (state.phase === 'play' && p.inRound && !boss && !p.checked) t.box.append(el('div', '', p.done ? `Xong, ${p.count} lá` : `${p.count} lá`));
    if (p.label && state.phase !== 'waiting') {
      const h = el('div', 'hand late', p.label);
      if (state.phase === 'result' || p.checked) h.append(' ', el('span', tone(p.delta), p.delta ? signedShort(p.delta) : 'hoà'));
      t.box.append(h);
    }
    if (canCheck) {
      const b = el('button', 'primary', 'Xét');
      b.onclick = () => { b.disabled = true; send({ t: 'check', id: p.id }); };
      t.box.append(b);
    }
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
  const b = id === state?.me ? $('myBubble') : tags.get(id)?.bubble;
  if (!b) return;
  b.textContent = text;
  b.classList.add('on');
  clearTimeout(b.timer);
  b.timer = setTimeout(() => b.classList.remove('on'), 4500);
}
for (const q of QUICK) { const b = el('button', '', q); b.type = 'button'; b.onclick = () => { send({ t: 'chat', text: q }); $('chat').hidden = true; }; $('quickChat').append(b); }
$('chatBtn').onclick = () => { $('chat').hidden = !$('chat').hidden; };
$('chatForm').onsubmit = (e) => { e.preventDefault(); const i = $('chatInput'); if (i.value.trim()) send({ t: 'chat', text: i.value }); i.value = ''; };

// ---------- linh tinh ----------
let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2800);
}
$('copyBtn').onclick = async () => {
  // Đang mở bằng localhost thì bạn bè không vào được: thay bằng địa chỉ mạng LAN.
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const url = `${local && lan ? lan : location.origin}/?ban=${state.code}`;
  try { await navigator.clipboard.writeText(url); toast('Đã chép link mời, gửi cho bạn bè nhé'); }
  catch { prompt('Chép link này gửi bạn bè:', url); }
};
const paintSound = () => { $('soundBtn').textContent = `Tiếng: ${sound.enabled ? 'bật' : 'tắt'}`; $('soundBtn').setAttribute('aria-pressed', sound.enabled); };
// Điện thoại khoá màn hình hay chuyển app: vào lại ngay khi mở ra
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* không bắt buộc */ } }
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (!session) return;
  keepAwake();
  if (ws?.readyState !== 1 || Date.now() - hiddenAt > 15000) {
    const old = ws;
    connect({ t: 'resume', ...session });
    old?.close();
  }
});
$('soundBtn').onclick = () => { sound.toggle(); paintSound(); };
paintSound();
document.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => $(b.dataset.open).showModal(); });

view.setHooks({ sound: sound.play, onPeel: (n) => { peeled = n; if (state) { renderHud(); renderTags(); } } });
await Promise.race([
  Promise.all([document.fonts.load('700 58px Phudu', 'AJQK0123456789'), document.fonts.ready]),
  new Promise((r) => setTimeout(r, 2500)),
]);
view.showLobby();
view.start(() => {
  view.eachHead((id, x, y) => {
    const t = tags.get(id);
    if (t) t.root.style.transform = `translate(${Math.min(innerWidth - 56, Math.max(56, x)).toFixed(1)}px, ${Math.max(118, y).toFixed(1)}px)`;
  });
  if (state?.total) {
    const f = Math.max(0, (deadline - performance.now()) / state.total);
    $('timer').firstElementChild.style.transform = `scaleX(${f})`;
    $('timer').classList.toggle('urgent', f < .25 && state.phase !== 'result');
  }
});
if (session) connect({ t: 'resume', ...session });

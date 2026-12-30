import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip as gzipCb } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { Room, DEFAULT_TIMES } from './room.js';
import { GAMES, MAX_PLAYERS } from './shared/rules.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MOUNTS = {
  '/shared/': 'shared',
  '/vendor/three/': 'node_modules/three/build',
  '/vendor/jsm/': 'node_modules/three/examples/jsm',
  '/vendor/fonts/': 'node_modules/@fontsource',
  '/': 'public',
};
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg',
};
const PACKED = /^(font|audio|image\/(jpeg|png|webp))/; // đã nén sẵn và ít khi đổi
// Đặt canonical ở header chứ không ở HTML: link mời (?ban=) không được trỏ về trang chủ, kẻo bấm ảnh xem trước lại không vào bàn.
const CANONICAL = '<https://game.miso.com.vn/>; rel="canonical"';
const MAX_ROOMS = 500;
const MAX_CONNECTIONS = 2000;
const MAX_LISTED = 50; // số bàn hiện ở sảnh
const PRODUCTION = process.env.NODE_ENV === 'production';
const gzip = promisify(gzipCb);
const gzipped = new Map(); // file -> { body, gz }: thư viện 3D nặng 2 MB, chỉ nén một lần
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // bỏ I, O cho dễ đọc

function lanIp() {
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list) if (i.family === 'IPv4' && !i.internal) return i.address;
  return null;
}

async function compress(file, body) {
  const hit = gzipped.get(file);
  if (hit?.body.equals(body)) return hit.gz;
  const gz = await gzip(body);
  gzipped.set(file, { body, gz });
  return gz;
}

async function serveStatic(req, res) {
  try {
    let url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/') url = '/index.html';
    const mount = Object.keys(MOUNTS).find((m) => url.startsWith(m));
    const base = path.join(ROOT, MOUNTS[mount]);
    const file = path.join(base, url.slice(mount.length));
    const type = MIME[path.extname(file)];
    if (!file.startsWith(base + path.sep) || !type) throw new Error('not found');
    let body = await readFile(file);
    const headers = {
      'Content-Type': type,
      'Cache-Control': mount.startsWith('/vendor') || PACKED.test(type) ? 'public, max-age=86400' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    };
    if (url === '/index.html' && !/[?&]ban=/.test(req.url)) headers.Link = CANONICAL;
    if (!PACKED.test(type)) {
      headers.Vary = 'Accept-Encoding';
      if (/\bgzip\b/.test(req.headers['accept-encoding'])) {
        body = await compress(file, body);
        headers['Content-Encoding'] = 'gzip';
      }
    }
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Không tìm thấy');
  }
}

const clean = (s, max) => (typeof s === 'string' ? s : '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);

const seatsOf = (game) => GAMES[game].seats || MAX_PLAYERS;

export function createGame({ times = {} } = {}) {
  const t = { ...DEFAULT_TIMES, ...times };
  const rooms = new Map();
  let closing = false;
  const server = http.createServer((req, res) => {
    if (req.url === '/rooms') {
      const list = JSON.stringify(openRooms());
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(list);
    }
    if (req.url !== '/healthz') return serveStatic(req, res);
    res.writeHead(closing ? 503 : 200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    res.end(closing ? 'closing' : 'ok');
  });
  const wss = new WebSocketServer({ server, maxPayload: 2048 });

  // Các bàn hiện ở sảnh: chỉ bàn công khai còn người đang ngồi. Bàn riêng không bao giờ lộ mã ra đây.
  function openRooms() {
    return [...rooms.values()].filter((r) => r.isPublic && r.host?.ws).map((r) => r.guard(() => {
      const seated = r.players.filter((p) => !p.left);
      return {
        code: r.code, game: r.nextGame, host: r.host.name, playing: r.phase !== 'waiting',
        people: seated.filter((p) => p.ws).length, bots: seated.filter((p) => p.bot).length,
        seats: seatsOf(r.nextGame), full: r.players.length >= seatsOf(r.nextGame),
      };
    })).filter(Boolean).sort((a, b) => a.full - b.full || b.people - a.people).slice(0, MAX_LISTED);
  }

  function newRoom(isPublic, game) {
    if (rooms.size >= MAX_ROOMS) return null;
    let code;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    while (rooms.has(code));
    const room = new Room(code, { game, isPublic, times: t, onEmpty: (r) => rooms.delete(r.code) });
    rooms.set(code, room);
    return room;
  }

  wss.on('connection', (ws) => {
    if (closing || wss.clients.size > MAX_CONNECTIONS) { ws.on('error', () => {}); return ws.close(1013); }
    let room = null;
    let player = null;
    let budget = 20; // chống spam: tối đa ~10 tin/giây
    let refill = Date.now();
    let keys = 30; // phím đua gửi ~20 tin/giây, có ngăn riêng để không đụng ngăn chống spam
    let keysRefill = refill;
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    const reply = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
    const fail = (text, gone = false) => reply({ t: 'error', text, gone });
    const joined = () => {
      const ip = !PRODUCTION && lanIp(); // trên máy chủ thật, IP nội bộ vô dụng và không nên lộ
      reply({ t: 'joined', code: room.code, token: player.token, lan: ip && `http://${ip}:${server.address().port}` });
    };

    // Một tin hỏng không được làm sập máy chủ: sập là mọi bàn cùng rớt và mất sổ
    ws.on('message', (raw) => {
      try { onMessage(raw); } catch (e) { console.error('Tin gây lỗi:', e); }
    });
    function onMessage(raw) {
      const now = Date.now();
      let m;
      try { m = JSON.parse(raw); } catch { m = null; }
      if (m?.t === 'ri') {
        keys = Math.min(30, keys + (now - keysRefill) * .03);
        keysRefill = now;
        if (keys >= 1 && player && !player.left && player.ws === ws) { keys--; room.race?.input(player.id, m); }
        return;
      }
      budget = Math.min(20, budget + (now - refill) / 100);
      refill = now;
      if (budget < 1) return;
      budget--;
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ping') return reply({ t: 'pong' }); // trang tự dò xem đường truyền còn sống không

      if (!player) {
        if (m.t === 'resume') {
          const r = rooms.get(clean(m.code, 8));
          const p = r?.back(m.token);
          if (!p) return fail('Bàn cũ đã đóng.', true);
          room = r; player = p;
          joined();
          room.attach(p, ws);
          return;
        }
        if (m.t !== 'join') return;
        const name = clean(m.name, 16) || `Khách ${randomInt(100, 1000)}`;
        const asked = clean(m.game, 10);
        const game = Object.hasOwn(GAMES, asked) ? asked : 'bacay';
        let target;
        if (m.mode === 'create') target = newRoom(m.open === true, game);
        else if (m.mode === 'quick') {
          target = [...rooms.values()].find((r) => r.isPublic && r.host?.ws && r.nextGame === game && r.players.length < seatsOf(game)) || newRoom(true, game);
        } else {
          target = rooms.get(clean(m.code, 8).toUpperCase());
          if (!target) return fail('Không có bàn với mã này. Kiểm tra lại mã hoặc tạo bàn mới.');
        }
        if (!target) return fail('Máy chủ đang đầy bàn, thử lại sau ít phút.');
        const p = target.add({ name, ws });
        if (!p) return fail(`Bàn này đã đủ ${MAX_PLAYERS} người.`);
        room = target; player = p;
        joined();
        room.broadcast();
        room.sendBook(player);
        room.panda([[player.id, 'vao']]);
        return;
      }

      if (player.left || player.ws !== ws) return;
      const isHost = room.host === player;
      // đang đua thì chuyện quanh bàn (đi dạo, ném đồ...) gác lại
      if (room.racing && player.inRound && !['chat', 'leave', 'setGame', 'setSpice', 'resetBook', 'emote'].includes(m.t)) return;
      switch (m.t) {
        case 'start': return room.start();
        case 'ready': return room.setReady(player, m.on);
        case 'lobby': return isHost && room.toLobby();
        case 'bet': return m.bets ? room.betFaces(player, m.bets) : room.bet(player, m.amount, m.doors);
        case 'unbet': return room.unbet(player);
        case 'skip': return room.skip(player);
        case 'show': return room.show(player);
        case 'hit': return room.hit(player, m.hand);
        case 'stand': return room.stand(player, m.hand);
        case 'check': return room.checkOne(player, m.id, m.hand);
        case 'play': return room.play(player, m.cards);
        case 'pass': return room.pass(player);
        case 'open': return room.open(player);
        case 'co': return room.ctyDo(player, m.a, m.cell);
        case 'setStake': return isHost && room.setStake(m.amount);
        case 'setGame': return isHost && room.setGame(m.game);
        case 'setMap': return isHost && room.setMap(m.map);
        case 'setSpice': return isHost && room.setSpice(m.level);
        case 'resetBook': return isHost && room.resetBook();
        case 'addBot': return void (isHost && room.addBot());
        case 'removeBot': return isHost && room.removeBot();
        case 'chat': {
          const text = clean(m.text, 120);
          return text && room.chat(player, text);
        }
        case 'emote': return room.emote(player, m.kind);
        case 'mask': return room.setMask(player, m.kind);
        case 'hat': return room.setHat(player, m.on);
        case 'hold': return room.hold(player, m.item);
        case 'walk': return room.walk(player, m.at, m.r, m.top);
        case 'smoke': return room.puff(player, m.on);
        case 'car': return room.drive(player, m.on);
        case 'bribe': return room.bribe(player);
        case 'pace': return room.pace(player, m.x, m.z);
        case 'jump': return room.jump(player);
        case 'kick': return room.kick(player, m.id);
        case 'zap': return room.zap(player, m.id);
        case 'throw': return room.toss(player, m.id, m.item);
        case 'leave': {
          const r = room, p = player;
          room = player = null;
          r.leave(p);
        }
      }
    }

    ws.on('close', (code) => player && room.guard(() => room.disconnect(player, ws, code === 1001))); // 1001: đóng tab hay tải lại trang
  });

  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 10000);
  server.on('close', () => clearInterval(beat));

  // Tắt êm khi host triển khai bản mới: báo người chơi, đóng kết nối, ngừng nhận khách.
  function shutdown() {
    if (closing) return;
    closing = true;
    const bye = JSON.stringify({ t: 'notice', text: 'Máy chủ đang cập nhật, bàn này sẽ đóng.' });
    for (const ws of wss.clients) {
      if (ws.readyState === 1) ws.send(bye);
      ws.close(1012);
    }
    for (const r of [...rooms.values()]) r.destroy();
    server.close();
    server.closeIdleConnections();
    setTimeout(() => {
      wss.clients.forEach((ws) => ws.terminate());
      server.closeAllConnections();
    }, 3000).unref();
  }

  return { server, wss, rooms, shutdown };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { server, shutdown } = createGame();
  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, shutdown);
  let port = Number(process.env.PORT) || 3300;
  let tries = 0;
  server.on('error', (e) => {
    // Cổng mặc định đang bận thì thử cổng kế tiếp; PORT do người dùng chỉ định thì báo lỗi.
    if (e.code !== 'EADDRINUSE' || process.env.PORT || ++tries > 10) throw e;
    server.listen(++port);
  });
  server.on('listening', () => {
    console.log(`Xóm Quậy đang chạy: http://localhost:${port}`);
    const ip = !PRODUCTION && lanIp();
    if (ip) console.log(`Máy khác cùng Wi-Fi:   http://${ip}:${port}`);
  });
  server.listen(port);
}

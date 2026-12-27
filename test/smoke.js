// Kiểm tra nhanh một máy chủ đang chạy: node test/smoke.js https://dia-chi-game
// Tải trang, mọi file mà trang cần, rồi mở bàn và chơi một ván với máy qua WebSocket.
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';

const base = new URL(process.argv[2] || 'http://localhost:3300');
const get = async (p) => {
  const r = await fetch(new URL(p, base));
  assert.equal(r.status, 200, `${p} trả về ${r.status}`);
  return r.text();
};

for (let i = 0; ; i++) {
  try { await get('/healthz'); break; } catch (e) {
    if (i >= 30) throw e;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

const seen = new Set();
const html = await get('/');
const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
const resolve = (spec, from) => {
  if (imports[spec]) return new URL(imports[spec], base).href;
  const prefix = Object.keys(imports).find((k) => k.endsWith('/') && spec.startsWith(k));
  return prefix ? new URL(imports[prefix] + spec.slice(prefix.length), base).href : new URL(spec, from).href;
};
async function crawl(url) {
  if (seen.has(url) || !url.startsWith(base.origin)) return;
  seen.add(url);
  const text = await get(url);
  const found = url.endsWith('.js') ? text.matchAll(/^\s*(?:import|export|\})[^'"\n;]*?(?:from\s*)?['"]([^'"\n]+)['"]\s*;?/gm)
    : url.endsWith('.css') ? text.matchAll(/url\(['"]?([^'")]+)['"]?\)/g) : [];
  for (const [, spec] of found) {
    // Trong mã three.js có chuỗi trông giống import: file .js chỉ nhận đường dẫn thật hoặc tên trong importmap
    const real = url.endsWith('.css') ? !spec.startsWith('data:') : /^\.{0,2}\//.test(spec) || Object.keys(imports).some((k) => spec === k || (k.endsWith('/') && spec.startsWith(k)));
    if (real) await crawl(resolve(spec, url));
  }
}
for (const [, p] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) await crawl(new URL(p, base).href);
assert.ok(seen.size > 5, 'trang không nạp file nào');

const ws = new WebSocket(base.href.replace(/^http/, 'ws'));
const send = (m) => ws.send(JSON.stringify(m));
await new Promise((ok, bad) => {
  const timer = setTimeout(() => bad(new Error('chơi thử quá 20 giây chưa vào ván')), 20000);
  ws.on('error', bad);
  ws.on('close', (code) => bad(new Error(`WebSocket bị đóng: ${code}`)));
  ws.on('open', () => send({ t: 'join', mode: 'create', name: 'Kiểm tra' }));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'joined') { send({ t: 'addBot' }); send({ t: 'start' }); }
    if (m.t === 'state' && m.phase === 'betting') send({ t: 'bet', amount: 10000 });
    if (m.t === 'state' && m.phase === 'peek') { clearTimeout(timer); send({ t: 'leave' }); ok(); }
  });
});
ws.close();
if (process.env.VERBOSE) console.log([...seen].join('\n'));
console.log(`Ổn: ${seen.size} file tải được, WebSocket chia bài được (${base.origin})`);

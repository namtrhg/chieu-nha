import { beside, fit, pickSpot, rect } from '../public/spot.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { chatSound, facesAt, handSound, mcLine, moveSounds, quickAt, resultSound, smelly, throwsAt, titles, punished, EMOTES, MASKS, PUNISH, QUICK, SPICE, SPICE_START, THROWS, PANDA, pandaHit, pandaResult } from '../shared/fun.js';

// lá = chất * 13 + hạng - 1
test('nặn xong: quắc thì xì hơi, bài đẹp thì trầm trồ', () => {
  assert.equal(handSound('xidach', [9, 22, 4]), 'fart');  // 10 10 5
  assert.equal(handSound('xidach', [0, 12]), 'omg');      // xì dách
  assert.equal(handSound('xidach', [9, 6]), null);
  assert.equal(handSound('bacay', [0, 13, 8]), 'fart');   // 1 + 1 + 9 = 1 điểm
  assert.equal(handSound('bacay', [4, 17, 30]), 'omg');   // sáp 5
});

const turn = (counts, trick, passed = []) => ({
  phase: 'turn', round: 1, me: 'a', tl: { trick: trick && { cards: trick }, passed },
  players: Object.entries(counts).map(([id, count]) => ({ id, hands: [{ count }] })),
});
test('tiến lên: ra heo, bỏ lượt, còn một lá, hết bài', () => {
  assert.deepEqual(moveSounds(turn({ a: 5, b: 5 }, null), turn({ a: 5, b: 4 }, [1])), ['oink']);
  assert.deepEqual(moveSounds(turn({ a: 5, b: 5 }, [2]), turn({ a: 5, b: 5 }, [2], ['a'])), ['squeak']);
  assert.deepEqual(moveSounds(turn({ a: 2, b: 5 }, null), turn({ a: 1, b: 5 }, [2])), ['whistle']);
  assert.deepEqual(moveSounds(turn({ a: 1, b: 5, c: 3 }, null), turn({ a: 0, b: 5, c: 3 }, [2])), ['cheer']);
  assert.deepEqual(moveSounds(null, turn({ a: 1, b: 1 }, [1])), []); // vừa vào lại bàn thì im
});

test('kết quả ván: tiếng theo ăn thua của mình', () => {
  const end = (delta, label = '5 điểm') => ({ me: 'a', players: [{ id: 'a', inRound: true, bet: 10000, delta, hands: [{ label }] }] });
  const first = () => 0;
  assert.equal(resultSound(end(0)), 'crickets');
  assert.equal(resultSound(end(10000), first), 'win');
  assert.equal(resultSound(end(30000)), 'cheer');
  assert.equal(resultSound(end(-10000), first), 'trombone');
  assert.equal(resultSound(end(-30000)), 'laugh');
  assert.equal(resultSound(end(-30000, 'Bét, thối')), 'oink');
  for (const o of [end(90000, 'Tới trắng: Sảnh rồng'), end(-30000, 'Thua trắng')]) assert.equal(resultSound(o), 'omg'); // cả bàn cùng nghe
  assert.equal(resultSound({ me: 'a', players: [{ id: 'a', inRound: false }] }), null);
});

test('tiếng nào được gọi cũng có trong sound.js', async () => {
  const code = await readFile(new URL('../public/sound.js', import.meta.url), 'utf8');
  const have = new Set([...code.matchAll(/^ {2}(\w+): \(\) =>/gm)].map((m) => m[1]));
  const used = ['fart', 'cheer', 'oink', 'squeak', 'whistle', 'boing', 'crickets', 'laugh', 'win', 'rimshot', 'trombone', 'fall', 'chop', 'turn', 'chip', 'flip', 'deal', 'rattle', 'zap', 'spark', 'siren', 'gate', ...Object.values(EMOTES).map((e) => e.fx), 'slam', 'splat', 'getout', 'fahh', ...QUICK.map((q) => q.fx).filter(Boolean)];
  for (const name of used) assert.ok(have.has(name), name);
  assert.equal(chatSound('Bủm!'), 'fart');
  assert.equal(chatSound('xin chào'), undefined);
});

test('file tiếng: đủ mặt, không thừa', async () => {
  const code = await readFile(new URL('../public/sound.js', import.meta.url), 'utf8');
  const used = [...code.slice(code.indexOf('const FILES'), code.indexOf('const buffers')).matchAll(/\['([\w-]+)'/g)].map((m) => `${m[1]}.mp3`).sort();
  const have = (await readdir(new URL('../public/sfx/', import.meta.url))).filter((f) => f.endsWith('.mp3')).sort();
  assert.equal(used.length, 16);
  assert.deepEqual(used, have);
});

test('MC chỉ lên tiếng khi có chuyện', () => {
  const q = (o) => ({ name: 'Nam', delta: 10000, bet: 10000, streak: 1, label: '5 điểm', ...o });
  assert.equal(mcLine([q(), q({ delta: -10000, streak: -1 })]), null);
  assert.match(mcLine([q({ streak: 4 })]), /Nam thắng 4 ván liền/);
  assert.match(mcLine([q({ delta: -10000, streak: -3 })]), /Nam thua 3 ván liền/);
  assert.match(mcLine([q(), q({ name: 'Tèo', delta: -30000, label: 'Bét, thối' })]), /^Tèo/);
  assert.match(mcLine([q({ delta: 30000 })]), /^Nam/);
});

test('danh hiệu: lời nhất, lỗ nhất; bằng nhau hoặc chưa ăn thua thì thôi', () => {
  assert.deepEqual(titles([{ id: 'a', net: 5 }, { id: 'b', net: -5 }, { id: 'c', net: 0 }]), { rich: 'a', broke: 'b' });
  assert.deepEqual(titles([{ id: 'a', net: 0 }, { id: 'b', net: 0 }]), { rich: null, broke: null });
  assert.deepEqual(titles([{ id: 'a', net: 5 }, { id: 'b', net: 5 }, { id: 'c', net: -10 }]), { rich: null, broke: 'c' });
});

test('phạt người thua đậm nhất, không lặp kiểu vừa mang', () => {
  assert.equal(punished([{ id: 'a', delta: 0 }, { id: 'b', delta: 0 }]), null);
  assert.equal(punished([]), null);
  const list = [{ id: 'a', delta: 30 }, { id: 'b', delta: -10 }, { id: 'c', delta: -20, punish: 'muiheo' }];
  for (let i = 0; i < 40; i++) {
    const r = punished(list);
    assert.equal(r.id, 'c');
    assert.ok(Object.hasOwn(PUNISH, r.kind) && r.kind !== 'muiheo');
  }
});

test('hình phạt và động tác nào cũng có trong avatars.js', async () => {
  const code = await readFile(new URL('../public/avatars.js', import.meta.url), 'utf8');
  for (const k of Object.keys(PUNISH)) assert.match(code, new RegExp(`marks\\.${k}\\.add`));
  for (const k of Object.keys(EMOTES)) assert.match(code, new RegExp(`act === '${k}'`));
});

test('món nào ném được cũng có hình và tiếng', async () => {
  const props = await readFile(new URL('../public/props.js', import.meta.url), 'utf8');
  const code = await readFile(new URL('../public/sound.js', import.meta.url), 'utf8');
  for (const k of Object.keys(THROWS)) {
    assert.match(props, new RegExp(`^  ${k}\\(g\\)`, 'm'));
    const fx = props.match(new RegExp(`^  ${k}: .*sound: '(\\w+)'`, 'm'))?.[1];
    assert.match(code, new RegExp(`^  ${fx}: \\(\\) =>`, 'm'));
  }
});

test('mặt gấu trúc: ảnh nào cũng có file và được dùng, món nào ném trúng cũng có mặt', async () => {
  const files = (await readdir(new URL('../public/panda', import.meta.url))).filter((f) => f.endsWith('.jpg'));
  const faces = Object.values(PANDA).flat();
  assert.deepEqual([...new Set(faces.map(([pic]) => `${pic}.jpg`))].sort(), files.sort());
  assert.ok(faces.every(([, text]) => text));
  for (const k of Object.keys(THROWS)) assert.ok(PANDA[pandaHit(k)]);
});

test('mức đùa: món bậy và câu tục chỉ có ở mức Mặn, mức Hiền không món nặng mùi', () => {
  assert.deepEqual(SPICE.map((x) => x.name), ['Hiền', 'Vừa', 'Mặn']);
  assert.equal(SPICE[SPICE_START].name, 'Vừa');
  assert.ok(!throwsAt(0).some(smelly));
  assert.ok(!throwsAt(1).includes('cut'));
  assert.deepEqual(throwsAt(2), Object.keys(THROWS));
  for (const level of [0, 1, 2]) {
    assert.deepEqual(throwsAt(level).slice(0, 9), Object.keys(THROWS).slice(0, 9), 'phím 1 tới 9 không đổi theo mức đùa');
    const said = [...quickAt(level).map((q) => q.text), ...Object.keys(PANDA).flatMap((mood) => facesAt(mood, level).map((f) => f[1]))].join('\n');
    assert.equal(/cmn|gay/i.test(said), level === 2, SPICE[level].name);
  }
  for (const mood of Object.keys(PANDA)) assert.ok(facesAt(mood, 0).length, `mức Hiền thiếu mặt cho "${mood}"`);
  assert.equal(chatSound('Gay!'), undefined); // gõ tay cũng không kêu
  assert.equal(chatSound('Gay!', 2), 'gay');
});

test('hết ván: ai ăn ai thua đều có mặt gấu trúc, huề thì không', () => {
  const end = (...xs) => pandaResult(xs.map(([id, delta, bet = 10]) => ({ id, delta, bet })));
  assert.deepEqual(end(['a', -10], ['b', 40], ['c', 10], ['d', -40], ['e', 0]), [['a', 'thua'], ['b', 'dam'], ['c', 'thang'], ['d', 'chay']]);
  assert.deepEqual(end(['cái', -60, 0], ['a', 20, 20], ['b', 40]), [['cái', 'chay'], ['a', 'thang'], ['b', 'dam']]); // cái không đặt cược: so với mức nhỏ nhất
  assert.deepEqual(end(['a', 0], ['b', 0]), []);
});

test('mặt emoji: mỗi tên trong MASKS có đúng một ảnh', async () => {
  const files = (await readdir(new URL('../public/masks', import.meta.url))).filter((f) => f.endsWith('.webp'));
  assert.deepEqual(files.sort(), Object.keys(MASKS).map((k) => `${k}.webp`).sort());
});

test('chỗ trống trên màn hình: lấy chỗ đầu tiên không đè, hết chỗ thì đè ít nhất, luôn nằm trong màn', () => {
  const tag = rect(100, 100, 80, 40);
  const [down, up, left, right] = beside(tag, 60, 30);
  assert.deepEqual(pickSpot([down, up], []), down);
  assert.deepEqual(pickSpot([down, up], [down]), up);
  assert.deepEqual(pickSpot([down, up, left, right], [down, up, left]), right);
  const half = { ...up, x1: up.x0 + 10 };
  assert.deepEqual(pickSpot([down, up], [down, half]), up);
  for (const r of [down, up, left, right]) assert.deepEqual(pickSpot([r], [tag]), r); // quanh nhãn chứ không đè nhãn
  const area = { x0: 0, y0: 0, x1: 320, y1: 640 };
  assert.deepEqual(fit(rect(300, -20, 60, 30), area), rect(260, 0, 60, 30));
  assert.deepEqual(fit(rect(0, 0, 400, 30), area), rect(-40, 0, 400, 30));
});

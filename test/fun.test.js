import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { chatSound, handSound, moveSounds, resultSound, QUICK } from '../shared/fun.js';

// lá = chất * 13 + hạng - 1
test('nặn xong: quắc thì xì hơi, bài đẹp thì reo', () => {
  assert.equal(handSound('xidach', [9, 22, 4]), 'fart');  // 10 10 5
  assert.equal(handSound('xidach', [0, 12]), 'cheer');    // xì dách
  assert.equal(handSound('xidach', [9, 6]), null);
  assert.equal(handSound('bacay', [0, 13, 8]), 'fart');   // 1 + 1 + 9 = 1 điểm
  assert.equal(handSound('bacay', [4, 17, 30]), 'cheer'); // sáp 5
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
  assert.equal(resultSound({ me: 'a', players: [{ id: 'a', inRound: false }] }), null);
});

test('tiếng nào được gọi cũng có trong sound.js', async () => {
  const code = await readFile(new URL('../public/sound.js', import.meta.url), 'utf8');
  const have = new Set([...code.matchAll(/^ {2}(\w+): \(\) =>/gm)].map((m) => m[1]));
  const used = ['fart', 'cheer', 'oink', 'squeak', 'whistle', 'boing', 'crickets', 'laugh', 'win', 'rimshot', 'trombone', 'fall', 'chop', 'turn', 'chip', 'flip', 'deal', ...QUICK.map((q) => q.fx).filter(Boolean)];
  for (const name of used) assert.ok(have.has(name), name);
  assert.equal(chatSound('Bủm!'), 'fart');
  assert.equal(chatSound('xin chào'), undefined);
});

test('file tiếng: đủ mặt, không thừa', async () => {
  const code = await readFile(new URL('../public/sound.js', import.meta.url), 'utf8');
  const used = [...code.matchAll(/\['([\w-]+-\d+)'/g)].map((m) => `${m[1]}.mp3`).sort();
  const have = (await readdir(new URL('../public/sfx/', import.meta.url))).filter((f) => f.endsWith('.mp3')).sort();
  assert.equal(used.length, 9);
  assert.deepEqual(used, have);
});

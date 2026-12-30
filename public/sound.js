// Tiếng thu thật nằm ở sfx/; còn lại tổng hợp bằng WebAudio, cũng là tiếng dự phòng khi file chưa tải xong.
import { makeMusic } from './music.js';

let ctx = null, out = null;
let fx = null; // riêng tiếng động, để chỉnh to nhỏ không dính tới nhạc
let duck = null; // hạ mọi tiếng trong game khi MC đang nói
let bus = null; // đang phát lệch trái/phải thì tiếng đi qua đây
const sink = () => bus || fx;
// âm lượng người chơi chọn, 0 tới 100
const saved = (key, def) => { const v = parseInt(localStorage.getItem(key), 10); return v >= 0 && v <= 100 ? v : def; };
export const volume = { music: saved('musicVol', 50), fx: saved('fxVol', 80) };
const FULL = { music: .9, fx: 1.5625 }; // mức mặc định của tiếng động đúng bằng 1
const gainOf = (kind) => FULL[kind] * (volume[kind] / 100) ** 2; // tai nghe theo bình phương thì thanh kéo mới đều
export function setVolume(kind, v) {
  volume[kind] = v;
  localStorage.setItem(`${kind}Vol`, v);
  if (kind === 'fx') fx?.gain.setTargetAtTime(gainOf('fx'), ctx.currentTime, .03);
  else if (musicOn) musicLevel(musicGain());
}
export let enabled = localStorage.getItem('sound') !== 'off';
/** Cho tiếng chạy liên tục (động cơ xe) cắm vào chung đường tiếng động; null khi trình duyệt chưa cho phát. */
export const output = () => (ctx && ctx.state === 'running' ? { ctx, out: fx } : null);
let muffled = false; // đang đua thì nhạc lùi lại cho nghe tiếng máy
const musicGain = () => gainOf('music') * (muffled ? .15 : 1);
export function toggle() {
  enabled = !enabled;
  localStorage.setItem('sound', enabled ? 'on' : 'off');
  if (!enabled) globalThis.speechSynthesis?.cancel();
  if (out) out.gain.value = enabled ? 1 : 0; // tắt là im ngay, kể cả tiếng đang kêu dở
  return enabled;
}
function attach(c) {
  ctx = c;
  out = ctx.createGain();
  out.gain.value = enabled ? 1 : 0;
  // nhiều tiếng chồng nhau cũng không bị rè
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -8; limit.ratio.value = 12;
  duck = ctx.createGain();
  fx = ctx.createGain();
  fx.gain.value = gainOf('fx');
  fx.connect(out);
  out.connect(duck).connect(limit).connect(ctx.destination);
}
addEventListener('pointerdown', () => { if (!ctx) { attach(new AudioContext()); loadFiles(); startMusic(); wakeVoice(); } ctx.resume(); }, { capture: true });

/** Tiếng xì, vỗ, gõ: nhiễu trắng qua bộ lọc. */
function noise(dur, freq, gain, at = 0, q = .8) {
  const n = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
  src.connect(f).connect(g).connect(sink());
  src.start(ctx.currentTime + at);
}
function tone(freq, at, dur, gain, type = 'triangle') {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(sink());
  o.start(t); o.stop(t + dur);
}
/** Tiếng trượt cao độ qua các mốc [giây, Hz]; `wobble` = [Hz, độ rung], `formant` = các dải cộng hưởng giống miệng, mũi. */
function slide(points, { at = 0, gain = .15, type = 'sawtooth', wobble, formant, cut } = {}) {
  const t = ctx.currentTime + at, dur = points.at(-1)[0];
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  points.forEach(([x, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, t + x) : o.frequency.setValueAtTime(f, t)));
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + Math.min(.03, dur / 4));
  g.gain.setValueAtTime(gain, t + dur * .7);
  g.gain.linearRampToValueAtTime(0, t + dur);
  if (wobble) {
    const l = ctx.createOscillator(), d = ctx.createGain();
    l.frequency.value = wobble[0]; d.gain.value = wobble[1];
    l.connect(d).connect(o.frequency);
    l.start(t); l.stop(t + dur);
  }
  for (const freq of formant || [cut || 6000]) {
    const f = ctx.createBiquadFilter();
    f.type = formant ? 'bandpass' : 'lowpass'; f.frequency.value = freq; f.Q.value = formant ? 5 : .7;
    o.connect(f).connect(g);
  }
  g.connect(sink());
  o.start(t); o.stop(t + dur);
}

// tên tiếng -> [file, âm lượng, chỉ phát mấy giây đầu]; nhiều file thì chọn ngẫu nhiên
const FILES = {
  trombone: [['sad-trombone-175409', .5]],
  laugh: [['crowd-laugh-324894', .5], ['dad-joke-groan-laugh-333403', .6], ['haha-1', 1], ['haha-2', .7], ['haha-3', 1.1]],
  getout: [['get-out', .4]],
  fahh: [['fahh-pump', .6]],
  gay: [['gay', .55]],
  omg: [['omg-wow', .75]],
  rimshot: [['ba-dum-tss-and-crickets-431813', .5]],
  boing: [['boing-540790', .85]],
  bonk: [['bonk-573047', .9]],
  fall: [['cartoon-fall-395443', .8]],
  crickets: [['awkward-cricket-chirp-400663', .65]],
  cheer: [['small-crowd-yay-and-applause-139972', .6, 4]],
};
const buffers = new Map(); // file -> AudioBuffer
let loading = null;
const loadFiles = () => loading ??= Promise.all(Object.values(FILES).flat().map(async ([file]) => {
  try {
    const r = await fetch(`/sfx/${file}.mp3`);
    if (r.ok) buffers.set(file, await ctx.decodeAudioData(await r.arrayBuffer()));
  } catch { /* đã có tiếng dự phòng */ }
}));
function sample([file, gain, max = Infinity]) {
  const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
  src.buffer = buffers.get(file);
  src.playbackRate.value = some(.95, 1.06); // nghe hoài một file cũng đỡ chán
  g.gain.value = gain;
  src.connect(g).connect(sink());
  src.start(t);
  if (src.buffer.duration > max) { // nhỏ dần rồi tắt
    g.gain.setValueAtTime(gain, t + max - 1);
    g.gain.linearRampToValueAtTime(0, t + max);
    src.stop(t + max);
  }
}
function voice(name) {
  const ready = (FILES[name] || []).filter(([file]) => buffers.has(file));
  if (ready.length) sample(ready[Math.floor(Math.random() * ready.length)]);
  else SOUNDS[name]?.();
}

const some = (a, b) => a + Math.random() * (b - a);
const SOUNDS = {
  /** Nhặt xu trên đường đua. */
  coin: () => { tone(1568, 0, .09, .09, 'square'); tone(2093, .06, .22, .08, 'square'); },
  deal: () => noise(.09, 2600, .35),
  rattle: () => { for (let i = 0; i < 16; i++) { const t = i * .088 + some(0, .04); tone(some(1500, 2600), t, .05, some(.05, .11), 'triangle'); noise(.03, some(2400, 4200), 1.6, t); } }, // xúc xắc lắc trong bát
  flip: () => noise(.14, 1500, .5),
  chip: () => noise(.07, 4200, .3), // tiếng tiền giấy
  // thang âm ngũ cung
  win: () => [392, 440, 523, 587, 784].forEach((f, i) => tone(f, i * .09, .5, .12)),
  turn: () => { tone(587, 0, .3, .1); tone(784, .1, .4, .1); },

  // ---------- tiếng chọc cười ----------
  /** Kèn buồn "te tò te tòooo". */
  trombone: () => [[0, 311], [.38, 294], [.76, 277], [1.14, 262]].forEach(([at, f], i) => (i < 3
    ? slide([[0, f * .97], [.06, f], [.34, f * .97]], { at, gain: .16, cut: 1300 })
    : slide([[0, f * .97], [.06, f], [1.3, f * .82]], { at, gain: .18, cut: 1200, wobble: [5.5, 11] }))),
  /** Xì hơi, mỗi lần một kiểu. */
  fart: () => {
    const f = some(75, 120), dur = some(.45, .9);
    slide([[0, f], [dur * .3, f * 1.35], [dur * .75, f * .8], [dur, f * 1.5]], { gain: .26, type: 'square', wobble: [some(22, 34), f * .35], cut: 620 });
    noise(dur, 420, .2);
  },
  /** Cứt trúng mặt. */
  poop: () => { voice('splat'); voice('fart'); },
  /** Còi ô tô đồ chơi: tín tín. */
  horn: () => [0, .17].forEach((at) => [523, 659].forEach((f) => slide([[0, f], [.11, f]], { at, gain: .09, type: 'square', cut: 2200 }))),
  /** Lò xo. */
  boing: () => slide([[0, 130], [.1, 420], [.25, 210], [.7, 260]], { gain: .22, type: 'triangle', wobble: [17, 70] }),
  /** Rớt từ trên cao xuống rồi bẹp. */
  fall: () => { slide([[0, 1500], [1.1, 260]], { gain: .13, type: 'sine', wobble: [7, 20] }); noise(.25, 180, 1.4, 1.1); tone(70, 1.1, .3, .4, 'sine'); },
  /** Gõ đầu. */
  bonk: () => { slide([[0, 520], [.05, 230], [.2, 170]], { gain: .4, type: 'sine' }); noise(.05, 900, .8); },
  /** Heo kêu ụt ịt. */
  oink: () => [0, .3].forEach((at, i) => {
    slide([[0, 150], [.08, 260 + i * 60], [.22, 130]], { at, gain: .8, wobble: [38, 45], formant: [650, 1500] });
    noise(.2, 1100, .3, at, 2);
  }),
  /** Chặt heo: cái bốp rồi heo kêu eng éc. */
  chop: () => {
    voice('bonk');
    slide([[0, 480], [.15, 1050], [.5, 900], [.9, 420]], { at: .2, gain: .4, wobble: [27, 90], formant: [1100, 2400] });
  },
  /** Cười há há há. */
  laugh: () => {
    for (let i = 0; i < 6; i++) {
      const f = 250 - i * 13, at = i * .17;
      noise(.06, 1400, .22, at);
      slide([[0, f * 1.25], [.11, f * .9]], { at: at + .035, gain: .9, formant: [820, 1250, 2600] });
    }
  },
  /** Cả bàn vỗ tay, có tiếng tù và. */
  cheer: () => {
    for (let i = 0; i < 70; i++) noise(.03, some(900, 2400), some(.3, 1) * (1 - i / 100), some(0, 1.9), 1.5);
    [[0, 523], [.13, 659], [.26, 784], [.42, 1047]].forEach(([at, f], i) => slide([[0, f * .98], [i < 3 ? .13 : .7, f]], { at, gain: .1, cut: 3200 }));
  },
  /** Ba đùm chát. */
  rimshot: () => {
    [[0, 210], [.16, 150]].forEach(([at, f]) => { tone(f, at, .18, .3, 'sine'); noise(.08, 1800, .5, at); });
    noise(.7, 7500, .4, .42, .5); tone(90, .42, .25, .3, 'sine');
  },
  /** Dế kêu trong im lặng. */
  crickets: () => [0, .55].forEach((from) => { for (let i = 0; i < 4; i++) tone(4300, from + i * .06, .045, .12, 'sine'); }),
  /** Đuổi ra khỏi bàn. */
  getout: () => slide([[0, 300], [.1, 520], [.7, 210]], { gain: .8, wobble: [20, 25], formant: [600, 1300, 2500] }),
  /** "Phaaa" ngao ngán. */
  fahh: () => { noise(.12, 3500, .6); slide([[0, 330], [.15, 420], [1.2, 260]], { at: .06, gain: .8, wobble: [9, 14], formant: [800, 1250, 2600] }); },
  /** Tiếng ngân vang rồi tắt dần. */
  gay: () => slide([[0, 240], [.12, 330], [1.6, 300]], { gain: .7, wobble: [5, 8], formant: [500, 1900, 2500] }),
  /** "Oh my god! Wow!" */
  omg: () => [[0, .32, 600, 240], [.38, .26, 410, 340], [.9, .75, 550, 400], [2, .8, 680, 330]].forEach(([at, dur, from, to], i) =>
    slide([[0, from], [dur, to]], { at, gain: .7, wobble: [7, 10], formant: i < 3 ? [750, 1200, 2600] : [550, 950, 2400] })),
  /** Chút chít khi bỏ lượt. */
  squeak: () => slide([[0, 900], [.06, 1500], [.16, 1000]], { gain: .1, type: 'sine' }),
  /** Còi trượt: sắp hết bài. */
  whistle: () => slide([[0, 500], [.35, 1900]], { gain: .12, type: 'sine', wobble: [9, 25] }),

  // ---------- ném đồ ----------
  /** Đồ bay vèo qua. */
  whoosh: () => { noise(.3, 900, .5, 0, 1.2); slide([[0, 300], [.18, 700], [.32, 380]], { gain: .05, type: 'sine' }); },
  /** Đồ khổng lồ rơi từ trên trời. */
  drop: () => slide([[0, 1900], [.65, 260]], { gain: .16, type: 'sine', wobble: [8, 25] }),
  /** Dép vả cái chát. */
  slap: () => { noise(.07, 1900, 3.2); noise(.12, 700, 2.2); tone(190, 0, .14, .32, 'sine'); },
  /** Đá trúng mông cái bốp. */
  kick: () => { slide([[0, 240], [.06, 95], [.22, 55]], { gain: .5, type: 'sine' }); noise(.06, 1200, 2.4); noise(.14, 420, 1.4, .01); },
  /** Cà chua nát bét. */
  splat: () => { noise(.09, 500, 1.5); noise(.35, 1300, .5, .05, 2); slide([[0, 380], [.08, 120], [.22, 70]], { gain: .3, type: 'sine' }); },
  /** Trứng vỡ rồi chảy. */
  crack: () => { noise(.03, 3800, 1.2); noise(.04, 2600, 1, .04); slide([[0, 260], [.12, 480], [.3, 140]], { at: .08, gain: .16, type: 'sine', wobble: [30, 60] }); },
  /** Hôn cái chụt. */
  kiss: () => { slide([[0, 700], [.09, 1700], [.13, 2300]], { gain: .16, type: 'sine' }); noise(.04, 2600, .7, .13); tone(1175, .2, .5, .07, 'sine'); tone(1568, .28, .6, .07, 'sine'); },
  /** Cụng ly. */
  clink: () => { for (const [f, g] of [[2100, .13], [3350, .09], [4720, .06]]) { tone(f, 0, .7, g, 'sine'); tone(f * 1.04, .09, .6, g * .6, 'sine'); } noise(.03, 5000, .4); },
  /** Dưa hấu vỡ đôi. */
  melon: () => { tone(120, 0, .16, .35, 'sine'); noise(.05, 1400, 1.6); noise(.4, 900, .7, .06, 1.5); },
  /** Sầu riêng đâm phập, kêu á. */
  spike: () => { noise(.05, 2800, 1.8); tone(140, 0, .15, .3, 'sine'); slide([[0, 420], [.08, 760], [.4, 380]], { at: .12, gain: .5, wobble: [12, 40], formant: [900, 1400] }); },
  /** Mắm tôm: bẹp rồi ọe. */
  stink: () => { voice('splat'); slide([[0, 210], [.2, 150], [.6, 95]], { at: .3, gain: .7, wobble: [24, 30], formant: [550, 950] }); },
  /** Cá quẫy hai cái. */
  fish: () => [0, .13].forEach((at) => { noise(.06, 1300, 2, at); noise(.1, 500, 1.2, at + .02); tone(230, at, .08, .2, 'sine'); }),
  /** Gà cao su kêu quéc. */
  chicken: () => slide([[0, 620], [.08, 1180], [.3, 1050], [.55, 520]], { gain: .45, wobble: [31, 70], formant: [1200, 2500] }),
  /** Chảo gõ đầu kêu boong. */
  pan: () => { noise(.03, 3200, 1.2); for (const [f, g] of [[410, .2], [1093, .12], [1870, .07], [2790, .04]]) tone(f, 0, 1.1, g, 'sine'); },
  /** Gạch rơi cốp, vụn rào rào. */
  brick: () => { noise(.05, 1100, 2.4); tone(105, 0, .18, .4, 'sine'); for (let i = 0; i < 5; i++) noise(.03, some(1500, 3000), .5, .1 + i * .05); },
  /** Bóng nước vỡ ào. */
  splash: () => { noise(.03, 3500, 1.6); noise(.55, 1700, .9, .03, .8); for (let i = 0; i < 5; i++) { const f = some(500, 1100); slide([[0, f], [.07, f * 1.6]], { at: .2 + i * .08, gain: .08, type: 'sine' }); } },
  /** Cuộn giấy bay phành phạch. */
  shuttle: () => { noise(.03, 3200, 2.4); tone(1150, 0, .05, .2, 'triangle'); tone(620, .015, .08, .18, 'sine'); }, // vợt đánh trúng cầu
  can: () => { noise(.04, 2600, 2); [1480, 2210, 3170].forEach((f, i) => tone(f, i * .008, .16 - i * .03, .12, 'triangle')); for (let i = 0; i < 4; i++) noise(.12, some(5200, 7200), .5, .07 + i * .06); }, // lon móp rồi xì ga
  zap: () => { // dòng điện rè cộng tiếng nổ lách tách
    slide([[0, 130], [.12, 98], [1.25, 92]], { gain: .16, wobble: [47, 38], cut: 2600 });
    slide([[0, 1900], [1.2, 1500]], { gain: .03, type: 'square', wobble: [61, 700], cut: 5200 });
    for (let i = 0; i < 26; i++) noise(some(.015, .045), some(2200, 7000), some(.5, 1.3), i * .047 + some(0, .02));
    tone(70, 1.25, .25, .3, 'sine');
  },
  spark: () => { for (let i = 0; i < 6; i++) noise(.025, some(3000, 7000), some(.4, .9), i * .05); slide([[0, 120], [.3, 70]], { gain: .08, wobble: [47, 30], cut: 2200 }); },
  netpo: () => { slide([[0, 70], [.18, 190], [.32, 80], [.5, 235], [.66, 90], [.92, 265], [1.3, 72]], { gain: .22, type: 'sawtooth', wobble: [31, 22], cut: 1500 }); noise(1.2, 260, .2); }, // du côn nẹt pô
  gate: () => { noise(.08, 900, 1.4); tone(180, 0, .12, .22, 'sine'); tone(140, .18, .2, .18, 'triangle'); noise(.12, 420, .8, .22); },
  paper: () => { for (let i = 0; i < 5; i++) noise(.05, some(2400, 3800), .6, i * .055); },
  /** Tiền rơi: két mở cái keng. */
  cash: () => { for (let i = 0; i < 4; i++) noise(.03, 4200, .4, i * .05); tone(1568, .22, .5, .1, 'sine'); tone(2093, .3, .7, .1, 'sine'); },
  // ---------- biểu cảm ----------
  /** Nhạc nhún nhảy ngắn. */
  dance: () => [523, 659, 784, 659, 880, 784, 659, 784].forEach((f, i) => { tone(f, i * .16, .16, .1); if (i % 2 === 0) tone(131, i * .16, .14, .25, 'sine'); else noise(.04, 5200, .3, i * .16); }),
  /** Khóc hu hu. */
  cry: () => [0, .42, .84, 1.26].forEach((at, i) => slide([[0, 620 - i * 30], [.1, 760 - i * 40], [.34, 430 - i * 20]], { at, gain: .6, wobble: [9, 30], formant: [450, 1000] })),
  /** Gõ mõ, chuông ngân. */
  bow: () => { [0, .3, .6].forEach((at) => tone(620, at, .09, .3, 'sine')); tone(1046, .95, 1.4, .12, 'sine'); tone(2510, .95, .9, .04, 'sine'); },
  /** Lêu lêu. */
  tease: () => [0, .3, .6, .9].forEach((at, i) => slide([[0, i % 2 ? 520 : 660], [.12, i % 2 ? 640 : 820], [.24, i % 2 ? 500 : 640]], { at, gain: .55, wobble: [15, 40], formant: [500, 2100] })),
  /** Đập bàn cái rầm, ly chén rung theo. */
  slam: () => { slide([[0, 170], [.08, 70], [.35, 45]], { gain: .27, type: 'sine' }); noise(.12, 320, 1.5); for (let i = 0; i < 5; i++) tone(some(2200, 3600), .08 + i * .055, .1, .035, 'sine'); },

  // ---------- thần bài nhập (giai điệu tự đặt) ----------
  /** Lúc nhập: gió hú, chuông ngân ba tiếng đi lên. */
  spirit: () => {
    slide([[0, 240], [.5, 760], [1.1, 330]], { gain: .05, type: 'sine', wobble: [6, 30] });
    noise(1, 700, .35, 0, 1.5);
    [[.15, 330], [.38, 494], [.61, 740]].forEach(([at, f]) => { tone(f, at, 1.1, .12, 'sine'); tone(f * 2.01, at, .7, .04, 'sine'); });
  },
  /** Lật được bài đẹp: chiêng rồi kèn dâng. */
  grand: () => {
    noise(1.1, 5200, .5, 0, .5);
    for (const [f, g] of [[110, .3], [167, .14], [233, .09]]) tone(f, 0, 1.6, g, 'sine');
    [[.05, 392], [.2, 392], [.35, 523], [.5, 659], [.75, 880]].forEach(([at, f], i) => slide([[0, f * .98], [i < 4 ? .14 : 1.1, f]], { at, gain: .11, cut: 3000 }));
  },
  /** Lật ra bài bèo: sặc sô-cô-la, ho sù sụ rồi xìu. */
  choke: () => {
    [0, .22, .4, .78, .96].forEach((at, i) => { noise(.11, 900 + i * 60, 1.8, at, 1.5); slide([[0, 260], [.1, 150]], { at, gain: .7, formant: [650, 1150, 2400] }); });
    slide([[0, 420], [.7, 150]], { at: 1.2, gain: .3, wobble: [9, 22], formant: [500, 1000] });
  },

  // ---------- đua ----------
  /** Đếm ngược. */
  beep: () => { tone(880, 0, .14, .16, 'square'); tone(440, 0, .14, .1, 'sine'); },
  jump: () => slide([[0, 260], [.14, 720]], { gain: .12, type: 'square', cut: 1800 }),
  /** Tiếp đất bịch. */
  land: () => { noise(.07, 380, 1.1); tone(110, 0, .09, .2, 'sine'); },
  /** Nhặt hộp: ba nốt đi lên. */
  pickup: () => [659, 880, 1319].forEach((f, i) => tone(f, i * .06, .16, .12, 'square')),
  respawn: () => { slide([[0, 240], [.35, 1400]], { gain: .1, type: 'sine', wobble: [18, 60] }); tone(1568, .34, .3, .1, 'sine'); },
  checkpoint: () => { tone(1046, 0, .25, .14, 'sine'); tone(1568, .11, .4, .12, 'sine'); },
  finish: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .09, i < 3 ? .12 : .5, .13)),
  boom: () => { noise(.7, 240, 2.6, 0, .6); noise(.25, 1800, .9); slide([[0, 160], [.5, 36]], { gain: .45, type: 'sine' }); for (let i = 0; i < 8; i++) noise(.03, some(1200, 3000), .5, .15 + i * .05); },
  /** Trượt vỏ chuối: còi tụt giọng. */
  slip: () => { slide([[0, 1300], [.12, 1700], [.55, 320]], { gain: .14, type: 'sine', wobble: [11, 40] }); noise(.1, 700, 1, .55); },
};
export const NAMES = Object.keys(SOUNDS);

const lastAt = {};
/** pan: -1 bên trái, 1 bên phải. */
export function play(name, pan = 0) {
  if (!enabled || !ctx || ctx.state !== 'running' || ctx.currentTime - (lastAt[name] ?? -1) < .04) return;
  lastAt[name] = ctx.currentTime;
  if (pan) { bus = ctx.createStereoPanner(); bus.pan.value = pan; bus.connect(fx); }
  voice(name);
  bus = null;
}

// ---------- nhạc nền ----------
export let musicOn = localStorage.getItem('music') !== 'off';
export let hurry = false;
export const setHurry = (v) => { hurry = v; };
let calm = true; // đang ở sảnh
export const setCalm = (v) => { calm = v; };
let tune = null, tuneGain = null;
const musicLevel = (v) => tuneGain?.gain.setTargetAtTime(v, ctx.currentTime, .15);
let hushTimer;
/** Nhạc hồi hộp dài `sec` giây: tiếng trầm ngân, tim đập dồn dần, dây rung dâng lên. Nhạc nền nhỏ lại trong lúc đó. */
export function suspense(sec) {
  if (!enabled || !ctx || ctx.state !== 'running' || sec < .5) return;
  slide([[0, 55], [sec, 62]], { gain: .22, cut: 320 });
  slide([[0, 82], [sec, 93]], { gain: .1, cut: 420, wobble: [5, 1.2] });
  for (let t = .1, gap = .8; t < sec - .2; t += gap, gap = Math.max(.24, gap * .82)) { // càng gần lá cuối càng dồn
    tone(62, t, .16, .5, 'sine'); tone(52, t + .13, .18, .34, 'sine');
  }
  const n = Math.floor((sec - .3) / .07); // dâng dần rồi nín bặt trước khi ngửa lá cuối
  for (let i = 0; i < n; i++) { const k = i / n; tone(440 * 2 ** (k * 1.2), i * .07, .09, .012 + .04 * k * k, 'sawtooth'); }
  if (!musicOn) return;
  musicLevel(gainOf('music') * .12);
  clearTimeout(hushTimer);
  hushTimer = setTimeout(() => musicLevel(musicOn ? musicGain() : 0), 1000 * (sec + 2.2));
}
function startMusic() {
  tuneGain = ctx.createGain();
  tuneGain.gain.value = musicOn ? musicGain() : 0;
  tuneGain.connect(out);
  tune = makeMusic(ctx, tuneGain);
  setInterval(() => { if (musicOn && enabled && !document.hidden && ctx.state === 'running') tune.fill(ctx.currentTime + .8, { hurry, calm }); }, 250);
}
export function toggleMusic() {
  musicOn = !musicOn;
  localStorage.setItem('music', musicOn ? 'on' : 'off');
  musicLevel(musicOn ? musicGain() : 0);
  return musicOn;
}
export function muffle(on) {
  muffled = on;
  if (musicOn) musicLevel(musicGain());
}

// ---------- MC: giọng tiếng Việt có sẵn trong máy ----------
export let mcOn = localStorage.getItem('mc') !== 'off';
const synth = globalThis.speechSynthesis;
// chỉ dùng giọng nằm trong máy, không gửi chữ (có tên người chơi) đi đâu
const grade = (v) => { // cùng một giọng, máy có thể có nhiều bản: lấy bản rõ nhất
  const id = `${v.name} ${v.voiceURI}`;
  return /premium|cao cấp/i.test(id) ? 3 : /enhanced|nâng cao/i.test(id) ? 2 : /super-compact/i.test(id) ? 0 : 1;
};
const viVoice = () => synth?.getVoices().filter((v) => /^vi/i.test(v.lang) && v.localService).sort((a, b) => grade(b) - grade(a))[0];
export const hasMc = () => !!viVoice();
export const onVoices = (fn) => synth?.addEventListener?.('voiceschanged', fn);
/** iPhone chỉ cho nói nếu lần đầu gọi ngay trong lúc chạm. */
function wakeVoice() { if (viVoice()) synth.speak(new SpeechSynthesisUtterance('')); }
export function toggleMc() {
  mcOn = !mcOn;
  localStorage.setItem('mc', mcOn ? 'on' : 'off');
  if (!mcOn) synth?.cancel();
  return mcOn;
}
let talk = null, talkTimer; // giữ câu đang nói để trình duyệt không dọn mất giữa chừng
const duckTo = (v) => duck.gain.setTargetAtTime(v, ctx.currentTime, .06);
export function say(text) {
  const v = enabled && mcOn && ctx && !document.hidden && viVoice();
  if (!v) return;
  if (synth.speaking || synth.pending) synth.cancel();
  const u = talk = new SpeechSynthesisUtterance(text);
  // giữ cao độ tự nhiên: tiếng Việt đổi cao độ là méo dấu
  u.voice = v; u.lang = v.lang; u.rate = .92; u.pitch = 1; u.volume = 1;
  const done = () => { if (talk === u) { talk = null; clearTimeout(talkTimer); duckTo(1); } };
  u.onend = u.onerror = done;
  clearTimeout(talkTimer);
  talkTimer = setTimeout(done, 9000); // có máy quên báo nói xong
  duckTo(.1);
  synth.speak(u);
}

/** Để kiểm tra: dựng một tiếng ra mảng mẫu, không phát loa. */
export async function render(name, seconds = 3, mood = {}) {
  const old = [ctx, out, duck, fx], c = new OfflineAudioContext(1, 44100 * seconds, 44100);
  attach(c); out.gain.value = 1;
  await loadFiles();
  if (name === 'music') { const g = ctx.createGain(); g.gain.value = gainOf('music'); g.connect(out); makeMusic(ctx, g).fill(seconds, mood); } else voice(name);
  [ctx, out, duck, fx] = old;
  return (await c.startRendering()).getChannelData(0);
}

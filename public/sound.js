// Âm thanh tổng hợp bằng WebAudio, không cần file.
let ctx = null;
export let enabled = localStorage.getItem('sound') !== 'off';
export function toggle() {
  enabled = !enabled;
  localStorage.setItem('sound', enabled ? 'on' : 'off');
  return enabled;
}
addEventListener('pointerdown', () => { ctx ??= new AudioContext(); ctx.resume(); }, { capture: true });

function noise(dur, freq, gain) {
  const n = ctx.sampleRate * dur, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .8; g.gain.value = gain;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start();
}
function tone(freq, at, dur, gain, type = 'triangle') {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur);
}
const lastAt = {};
export function play(name) {
  if (!enabled || !ctx || ctx.state !== 'running' || ctx.currentTime - (lastAt[name] ?? -1) < .04) return;
  lastAt[name] = ctx.currentTime;
  if (name === 'deal') noise(.09, 2600, .35);
  if (name === 'flip') noise(.14, 1500, .5);
  if (name === 'chip') noise(.07, 4200, .3); // tiếng tiền giấy
  // thang âm ngũ cung
  if (name === 'win') [392, 440, 523, 587, 784].forEach((f, i) => tone(f, i * .09, .5, .12));
  if (name === 'lose') [330, 294, 220].forEach((f, i) => tone(f, i * .16, .5, .1));
  if (name === 'turn') { tone(587, 0, .3, .1); tone(784, .1, .4, .1); }
}

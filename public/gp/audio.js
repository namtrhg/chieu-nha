// Tiếng xe công thức tổng hợp bằng WebAudio: máy V6 tăng áp, sang số, gió, rít lốp, rung gờ và xe chạy bên cạnh.
import { output, muffle, play } from '../sound.js';
import { rpmOf } from '/shared/gp/car.js';

/** Máy bốn kỳ sáu xi lanh nổ ba lần mỗi vòng quay. */
const firing = (u, gear) => rpmOf(u, gear) / 60 * 3;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

function graph({ ctx, out }) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(out);
  const gain = (to, v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (to, type, freq, q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f; };
  const osc = (to, type, freq) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(to); o.start(); return o; };
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = (to) => { const s = ctx.createBufferSource(); s.buffer = hiss; s.loop = true; s.connect(to); s.start(); return s; };

  // động cơ: ba tầng dao động qua bộ méo cho gắt, rồi qua ống xả (cộng hưởng) và lọc theo ga
  const engine = gain(master), tone = filter(engine, 'lowpass', 1500, 1.4), pipe = filter(tone, 'peaking', 900, 1.1);
  pipe.gain.value = 8;
  const shaper = ctx.createWaveShaper(), curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 2.6);
  shaper.curve = curve;
  shaper.connect(pipe);
  const drive = gain(shaper, .7);
  const main = osc(gain(drive, .55), 'sawtooth', 200), half = osc(gain(drive, .45), 'sawtooth', 100), high = osc(gain(drive, .16), 'square', 400);
  half.detune.value = 9; high.detune.value = -7;
  // nổ không đều: rung nhẹ cao độ cho đỡ giống còi điện
  const rough = ctx.createGain(); rough.gain.value = 14;
  osc(rough, 'sine', 31);
  rough.connect(main.detune); rough.connect(half.detune);
  const turbo = gain(master), whine = osc(turbo, 'sine', 2000);
  const ersGain = gain(master), ers = osc(filter(ersGain, 'lowpass', 3000), 'triangle', 900);
  const wind = gain(master), windTone = filter(wind, 'bandpass', 600, .5);
  noise(windTone);
  const squeal = gain(master), squealA = filter(squeal, 'bandpass', 980, 9), squealB = filter(squeal, 'bandpass', 1420, 12);
  noise(squealA); noise(squealB);
  const kerb = gain(master), kerbTone = osc(filter(kerb, 'lowpass', 220), 'square', 30);
  const gravel = gain(master);
  noise(filter(gravel, 'lowpass', 500, .8));
  // xe gần: mỗi chiếc một giọng, lệch trái/phải theo vị trí
  const near = [0, 1, 2].map(() => {
    const pan = ctx.createStereoPanner(), level = gain(pan), low = filter(level, 'lowpass', 1800, 1);
    pan.connect(master);
    return { pan, level, low, osc: osc(low, 'sawtooth', 200), sub: osc(low, 'sawtooth', 101) };
  });
  return { ctx, master, shaper, engine, tone, pipe, main, half, high, turbo, whine, ersGain, ers, wind, windTone, squeal, kerb, kerbTone, gravel, near, noise: { filter, gain, buffer: hiss } };
}

export function createEngine() {
  let g = null, gear = 1, gas = 0, cut = 0, on = false;
  const set = (param, value, time = .04) => param.setTargetAtTime(value, g.ctx.currentTime, time);
  const hide = () => { if (g && document.hidden) set(g.master.gain, 0, .02); };
  document.addEventListener('visibilitychange', hide);

  /** Tiếng nổ lụp bụp trong ống xả. */
  function pop(at, loud) {
    const { ctx } = g, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(), t = ctx.currentTime + at;
    src.buffer = g.noise.buffer; f.type = 'lowpass'; f.frequency.value = 700 + Math.random() * 900;
    v.gain.setValueAtTime(loud, t); v.gain.exponentialRampToValueAtTime(.001, t + .06);
    src.connect(f).connect(v).connect(g.master);
    src.start(t, Math.random()); src.stop(t + .07);
  }

  return {
    /**
     * me: { u, gear, gas, brake, boost, slide, off, kerb }; others: [{ d (m), pan (-1..1), closing (m/s), u, gear }].
     */
    update(dt, me, others = [], level = 1) {
      if (!g) {
        const sink = output();
        if (!sink) return;
        g = graph(sink);
      }
      if (!on) { on = true; muffle(true); }
      if (document.hidden) return;
      const speed = Math.abs(me.u), fast = clamp(speed / 90);
      gas += ((me.gas ? 1 : 0) - gas) * clamp(dt * 14);
      if (me.gear > gear) cut = .07; // ngắt lửa lúc lên số
      else if (me.gear < gear && speed > 8) for (let i = 0; i < 3; i++) pop(i * .045 + .02, .3);
      gear = me.gear;
      cut -= dt;
      const f = firing(me.u, gear), rev = rpmOf(me.u, gear) / 12500;
      set(g.master.gain, level, .1);
      set(g.main.frequency, f, .025); set(g.half.frequency, f / 2, .025); set(g.high.frequency, f * 2, .025);
      set(g.tone.frequency, 700 + rev * 2200 + gas * 2600);
      set(g.pipe.frequency, 500 + rev * 1100);
      set(g.engine.gain, cut > 0 ? .025 : .055 + gas * .085 + rev * .03, cut > 0 ? .008 : .03);
      if (!me.gas && gas > .3 && speed > 40 && Math.random() < dt * 14) pop(0, .2); // nhả ga đột ngột
      set(g.whine.frequency, 1500 + rev * 2600, .1);
      set(g.turbo.gain, gas * rev * .012, .15);
      set(g.ers.frequency, 600 + speed * 16);
      set(g.ersGain.gain, me.boost ? .035 : 0, .05);
      set(g.windTone.frequency, 350 + speed * 9);
      set(g.wind.gain, fast * fast * .3, .1);
      set(g.squeal.gain, me.slide && !me.off && speed > 8 ? clamp(speed / 40) * .55 : 0, .05);
      set(g.kerbTone.frequency, Math.max(8, speed / 1.6));
      set(g.kerb.gain, me.kerb && speed > 4 ? .2 : 0, .02);
      set(g.gravel.gain, me.off ? clamp(speed / 40) * .7 : 0, .06);
      g.near.forEach((v, i) => {
        const car = others[i];
        if (!car) { set(v.level.gain, 0, .08); return; }
        const pitch = firing(car.u, car.gear) * (1 + clamp(car.closing / 260, -.25, .3)); // lại gần thì cao, lướt qua thì trầm xuống
        set(v.osc.frequency, pitch); set(v.sub.frequency, pitch / 2);
        set(v.low.frequency, 500 + 2600 / (1 + car.d / 25));
        set(v.pan.pan, clamp(car.pan, -1, 1), .06);
        set(v.level.gain, car.d < 90 ? .12 / (1 + car.d / 9) : 0, .06);
      });
    },
    /** Cú va: tiếng bốp chung với bàn chơi. */
    hit(pan = 0) { play('brick', pan); },
    stop() {
      if (g) set(g.master.gain, 0, .08);
      if (on) { on = false; muffle(false); }
    },
    dispose() {
      this.stop();
      document.removeEventListener('visibilitychange', hide);
    },
  };
}

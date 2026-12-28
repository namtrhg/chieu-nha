// Nhạc nền tự chơi: đàn gảy thang ngũ cung, trầm nhẹ và gõ phách, mỗi lần một khác.
const SCALE = [293.7, 349.2, 392, 440, 523.3, 587.3, 698.5, 784];
const RIFFS = [[0, 2, 3, null, 4, 3, 2, null], [5, null, 4, 3, 4, null, 2, 3], [3, 3, null, 4, 5, null, 4, 2], [2, null, 0, 2, 3, 2, null, 0], [4, 5, 6, 5, null, 4, 3, null], [7, null, 5, 4, null, 3, 2, 3]];
const BASS = [146.8, 110, 130.8, 98];

/** Xếp nhạc lên ctx, phát vào `out`; gọi `fill(until)` để viết tiếp tới mốc giây đó. */
export function makeMusic(ctx, out) {
  let at = ctx.currentTime + .1, step = 0, riff = RIFFS[0];
  function pluck(f, t, gain, len = .7) {
    const o = ctx.createOscillator(), h = ctx.createOscillator(), g = ctx.createGain(), hg = ctx.createGain();
    o.type = 'triangle'; h.type = 'sine';
    o.frequency.setValueAtTime(f * 1.03, t); o.frequency.exponentialRampToValueAtTime(f, t + .05); // nhấn dây
    h.frequency.value = f * 2; hg.gain.value = .35;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g); h.connect(hg).connect(g); g.connect(out);
    for (const x of [o, h]) { x.start(t); x.stop(t + len); }
  }
  function tick(t, f, gain) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .6, t + .05);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + .06);
    o.connect(g).connect(out); o.start(t); o.stop(t + .07);
  }
  return {
    /** hurry: sắp hết giờ thì dồn nhịp. */
    fill(until, hurry = false) {
      if (at < ctx.currentTime) at = ctx.currentTime + .05; // vừa mở lại máy: bỏ qua quãng đã lỡ
      for (; at < until; step++) {
        const i = step % 8, bar = Math.floor(step / 8);
        if (!i) riff = RIFFS[Math.floor(Math.random() * RIFFS.length)];
        const n = riff[i];
        if (n != null && bar % 8 !== 7) pluck(SCALE[n], at, i % 4 ? .09 : .12);
        if (i % 4 === 0) pluck(BASS[bar % 4] * (i ? 1.5 : 1), at, .13, .5);
        if (i % 2) tick(at, i === 7 ? 1500 : 1050, .05);
        at += (hurry ? .17 : .25) * (i % 2 ? .88 : 1.12); // hơi nhún
      }
    },
  };
}

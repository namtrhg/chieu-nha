// Nhạc nền tự soạn: đàn tranh và sáo thay nhau giữ giai điệu ngũ cung, đệm trầm, dây rải và gõ nhẹ.
// Bài viết sẵn theo đoạn; mỗi vòng chỉ khác nhau ở chỗ láy, vê và vuốt dây.

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
// số trong giai điệu là thứ tự nốt ở đây: Rê Mi Sol La Si, hai quãng tám
const SCALE = [62, 64, 67, 69, 71, 74, 76, 79, 81, 83];
const CHORDS = { G: [43, 59, 62, 67], Em: [40, 59, 64, 67], C: [48, 60, 64, 67], D: [50, 57, 62, 66], Am: [45, 60, 64, 69] };
// mỗi ô nhịp 8 móc đơn: số = nốt, "-" = ngân tiếp, "." = nghỉ
const A = { chords: 'G Em C D G Em D G', tune: '7-654-45 6--54-2- 2-1-2-46 5--.3-5- 7-654-45 6-7-6-4- 3-5-3-1- 2--...45' };
const B = { chords: 'Em C G D Em C Am D', tune: '6--76-4- 2-46--.. 5--45-7- 8--...78 9--87-6- 7--64-2- 3-4-6-3- 5---.567' };
const C = { chords: 'C D G Em C D G G', tune: '7.6.4.2. 8.5.3.5. 7-9-7-54 6--..... 2467642. 3578753. 7-5-4-3- 2--..2.7' };
/** lead: ai giữ giai điệu; fill: sáo đáp ở chỗ đàn nghỉ; arp: dây rải; drum: 0 không gõ, 1 nhẹ, 2 đủ bộ. */
const SONG = [
  { ...A, lead: 'tranh', arp: false, drum: 1 },
  { ...A, lead: 'tranh', arp: true, drum: 2, fill: true },
  { ...B, lead: 'sao', arp: true, drum: 2 },
  { ...A, lead: 'both', arp: true, drum: 2 },
  { ...C, lead: 'tranh', arp: false, drum: 1, fill: true },
  { ...B, lead: 'both', arp: true, drum: 2 },
  { ...C, lead: 'sao', arp: true, drum: 0 },
].map((p) => ({ ...p, chords: p.chords.split(' ').map((c) => CHORDS[c]), tune: p.tune.replaceAll(' ', '') }));

const STEP = { calm: .31, normal: .265, hurry: .2 }; // giây cho một móc đơn

/** Xếp nhạc lên ctx, phát vào `out`; gọi `fill(until)` để viết tiếp tới mốc giây đó. */
export function makeMusic(ctx, out) {
  let at = ctx.currentTime + .1, step = 0, part = 0;
  const rate = ctx.sampleRate;

  // vang nhẹ như trong phòng
  const room = ctx.createConvolver(), wet = ctx.createGain(), ir = ctx.createBuffer(2, Math.ceil(rate * 1.2), rate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0, low = 0; i < d.length; i++) d[i] = (low += (Math.random() * 2 - 1 - low) * .35) * (1 - i / d.length) ** 3;
  }
  room.buffer = ir; wet.gain.value = .5; room.connect(wet).connect(out);
  const channel = (pan, send) => {
    const p = ctx.createStereoPanner(), s = ctx.createGain();
    p.pan.value = pan; s.gain.value = send;
    p.connect(out); p.connect(s).connect(room);
    return p;
  };
  const tranh = channel(-.2, .5), sao = channel(.25, .8), day = channel(.35, .4), low = channel(0, .08), go = channel(-.3, .25);

  const hiss = ctx.createBuffer(1, rate, rate);
  { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  /** Dây gảy (Karplus-Strong): dựng một lần cho mỗi nốt rồi dùng lại. */
  const strings = new Map();
  function string(midi, soft) {
    const key = midi + (soft ? 's' : '');
    if (strings.has(key)) return strings.get(key);
    const f = hz(midi), n = Math.floor(rate / f), buf = ctx.createBuffer(1, Math.ceil(rate * (soft ? 1.1 : 1.8)), rate), d = buf.getChannelData(0);
    const bright = soft ? .22 : .6, damp = soft ? .5 : .3, keep = .001 ** (1 / (f * (soft ? 1.2 : 2.4))); // tắt dần theo giây, không theo cao độ
    let x = 0, mean = 0, peak = 0;
    for (let i = 0; i < n; i++) { x += (Math.random() * 2 - 1 - x) * bright; d[i] = x; mean += x / n; }
    for (let i = 0; i < n; i++) d[i] -= mean;
    for (let i = n; i < d.length; i++) d[i] = keep * ((1 - damp) * d[i - n] + damp * (i > n ? d[i - n - 1] : 0));
    for (const v of d) peak = Math.max(peak, Math.abs(v));
    const end = Math.floor(rate * .05);
    for (let i = 0; i < d.length; i++) d[i] *= Math.min(1, i / 40, (d.length - i) / end) / peak;
    const made = { buf, tune: f * (n + damp) / rate }; // bù phần lẻ của độ dài dây cho đúng cao độ
    strings.set(key, made);
    return made;
  }
  function pluck(midi, t, gain, to, { soft = false, press = false, shake = 0 } = {}) {
    const { buf, tune } = string(midi, soft), s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf;
    s.playbackRate.setValueAtTime(press ? tune * .945 : tune, t);
    if (press) s.playbackRate.exponentialRampToValueAtTime(tune, t + .09); // nhấn dây từ nốt dưới lên
    g.gain.value = gain;
    s.connect(g).connect(to);
    if (shake) { // rung dây ở nốt ngân
      const l = ctx.createOscillator(), a = ctx.createGain();
      l.frequency.value = 5.6;
      a.gain.setValueAtTime(0, t + .2); a.gain.linearRampToValueAtTime(tune * .009, t + .45);
      l.connect(a).connect(s.playbackRate); l.start(t); l.stop(t + shake);
    }
    s.start(t);
  }
  function flute(midi, t, len, gain) {
    const f = hz(midi), o = ctx.createOscillator(), h = ctx.createOscillator(), hg = ctx.createGain(), g = ctx.createGain();
    const air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), ag = ctx.createGain(), l = ctx.createOscillator(), la = ctx.createGain();
    const end = t + len, stop = end + .12;
    h.type = 'triangle';
    for (const [osc, k] of [[o, 1], [h, 2]]) { osc.frequency.setValueAtTime(f * k * .975, t); osc.frequency.exponentialRampToValueAtTime(f * k, t + .06); }
    hg.gain.value = .16;
    air.buffer = hiss; air.loop = true; band.type = 'bandpass'; band.frequency.value = f * 2; band.Q.value = 2; ag.gain.value = .1;
    l.frequency.value = 5; la.gain.setValueAtTime(0, t); la.gain.setValueAtTime(0, t + .18); la.gain.linearRampToValueAtTime(f * .008, t + .5);
    l.connect(la).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .05);
    g.gain.setValueAtTime(gain, Math.max(t + .05, end - .05)); g.gain.linearRampToValueAtTime(0, stop);
    o.connect(g); h.connect(hg).connect(g); air.connect(band).connect(ag).connect(g); g.connect(sao);
    for (const x of [o, h, l, air]) { x.start(t); x.stop(stop); }
  }
  /** Phách, trống con: nốt trượt xuống thật ngắn. */
  function knock(t, f, gain, len) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .55, t + len);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(go); o.start(t); o.stop(t + len);
  }
  function shaker(t, gain) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = hiss; f.type = 'highpass'; f.frequency.value = 6000;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .07);
    s.connect(f).connect(g).connect(go); s.start(t, Math.random() * .8, .08);
  }

  function play(t, dt, { hurry, calm }) {
    const p = SONG[part], i = step % 8, bar = Math.floor(step / 8), chord = p.chords[bar], drum = calm ? 0 : hurry ? 2 : p.drum;
    const c = p.tune[step], lively = part > 0;

    if (c >= '0') {
      let hold = 1;
      while (p.tune[step + hold] === '-') hold++;
      const midi = SCALE[c], strong = i % 4 === 0, len = hold * dt;
      if (p.lead !== 'sao') {
        const gain = strong ? .4 : .31;
        if (lively && hold >= 3 && Math.random() < .4) { // vê: gảy dồn một dây
          const n = Math.floor(len / .085);
          for (let k = 0; k < n; k++) pluck(midi, t + k * .085, gain * (k ? .3 + .35 * k / n : .8), tranh);
        } else {
          if (lively && hold > 1 && Math.random() < .25) pluck(SCALE[Math.min(9, +c + 1)], t - .07, gain * .5, tranh); // láy
          pluck(midi, t, gain, tranh, { press: strong && hold > 1, shake: hold >= 2 ? Math.min(1.7, len + .5) : 0 });
        }
      }
      if (p.lead !== 'tranh') flute(midi, t, len * .93, p.lead === 'both' ? .085 : .13);
    }
    // sáo đáp lại lúc đàn nghỉ cuối câu
    if (p.fill && bar === 3 && i === 4) [5, 6, 7, 8].forEach((n, k) => flute(SCALE[n], t + k * dt, dt * (k === 3 ? 1.6 : .85), .08));
    // vuốt một lượt các dây để sang đoạn
    if (bar === 7 && i === 4 && part % 2) for (let k = 0; k < 8; k++) pluck(SCALE[9 - k], t + k * dt / 4, .1 + k * .012, tranh);

    if (i === 0) pluck(chord[0], t, .5, low, { soft: true });
    if (i === 3 && !calm) pluck(chord[0], t, .26, low, { soft: true });
    if (i === 4) pluck(chord[0] + (chord[0] > 45 ? -5 : 7), t, .4, low, { soft: true });
    if (p.arp || calm) pluck(chord[1 + [0, 1, 2, 1, 0, 2, 1, 2][i]], t, i % 2 ? .13 : .1, day, { soft: true });
    else if (i % 4 === 2) for (let k = 1; k < 4; k++) pluck(chord[k], t + k * .012, .13, day, { soft: true });

    if (drum) {
      if (i === 0) knock(t, 150, .3, .16);
      if (i % 4 === 2) knock(t, 1150, .07, .05);
      if (i === 7 && bar % 2) knock(t, 1500, .06, .05);
    }
    if (drum > 1) {
      shaker(t, i % 2 ? .05 : .025);
      if (i === 3 || i === 6) knock(t, 230, .16, .1);
      if (hurry) shaker(t + dt / 2, .03);
    }
  }

  return {
    /** hurry: sắp hết giờ thì dồn nhịp. calm: ở sảnh thì chậm và bỏ trống. */
    fill(until, mood = {}) {
      if (at < ctx.currentTime) at = ctx.currentTime + .1; // vừa mở lại máy: bỏ qua quãng đã lỡ
      while (at < until) {
        const dt = STEP[mood.hurry ? 'hurry' : mood.calm ? 'calm' : 'normal'];
        play(at, dt, mood);
        at += dt * (step % 2 ? .9 : 1.1); // hơi nhún
        if (++step === SONG[part].tune.length) { step = 0; part = (part + 1) % SONG.length; }
      }
    },
  };
}

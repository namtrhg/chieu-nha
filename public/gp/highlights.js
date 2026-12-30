// Khoảnh khắc hay của một chặng, thành đoạn video ngắn không tiếng. Lúc đua chỉ ghi lại xe đang ở đâu: chép hình
// từ khung 3D khi đang đua làm máy giật. Tới bảng kết quả, máy 3D mới diễn lại đúng đoạn đó ở khung nhỏ rồi quay.
// Đoạn hay chỉ nằm trong bộ nhớ của trang, rời bảng kết quả là xoá. Không gửi lên máy chủ, không lưu xuống máy.
// Trình duyệt nào không quay được thì chụp một tấm ảnh.

const WIDTH = 400, HEIGHT = 250, FPS = 24, BITRATE = 900_000; // mỗi đoạn chừng dưới 1 MB
const KEEP = 4; // nhiều hơn thì bỏ đoạn kém hay nhất
const BEFORE = 2500, AFTER = 1800, LONGEST = 7000; // lấy trước, lấy sau; chuyện dồn dập thì gộp chung, không quá LONGEST
const TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

export function createHighlights(source) {
  const canvas = document.createElement('canvas'), strip = document.createElement('div');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  strip.className = 'gshots';
  strip.hidden = true;
  let type = window.MediaRecorder && canvas.captureStream ? TYPES.find((t) => MediaRecorder.isTypeSupported(t)) : undefined;
  const moments = new Map(); // mỗi loại chỉ giữ một đoạn
  let tape = [], hits = [], open = null; // tape: mấy giây vừa qua; open: đoạn đang gom dở
  let queue = [], playing = null, stream = null, staged = null, showing = false;
  let race = 0; // đổi chặng thì đoạn đang nén dở bị bỏ

  function drop(moment) {
    const { media, url, figure } = moment;
    if (media?.pause) { media.pause(); media.removeAttribute('src'); media.load(); }
    if (url) URL.revokeObjectURL(url);
    figure?.remove();
  }

  /** Cất đoạn vừa gom xong: chỉ giữ tham chiếu tới các khung đã ghi. */
  function close() {
    const moment = open;
    open = null;
    if (!moment) return;
    moment.frames = tape.filter((f) => f.at >= moment.from && f.at <= moment.to);
    if (moment.frames.length < 2) return;
    moments.set(moment.kind, moment);
    for (const weak of [...moments.values()].sort((a, b) => b.score - a.score).slice(KEEP)) moments.delete(weak.kind);
  }

  function record(now, view, live) {
    if (!live && !open) return;
    tape.push({ at: now, view, hits });
    hits = [];
    while (tape[0].at < now - LONGEST - 500) tape.shift();
    if (open && now >= open.to) close();
  }

  // ---------- diễn lại ở bảng kết quả ----------
  function keep(moment, blob) {
    const clip = blob.type.startsWith('video');
    const media = document.createElement(clip ? 'video' : 'img');
    if (clip) {
      for (const name of ['muted', 'loop', 'autoplay', 'playsinline']) media.setAttribute(name, '');
      media.muted = true;
      media.setAttribute('aria-label', moment.caption);
    } else media.alt = moment.caption;
    moment.url = URL.createObjectURL(blob);
    moment.media = media;
    media.src = moment.url;
    moment.box.replaceChildren(media);
    media.play?.().catch(() => {});
  }

  function still(moment) {
    const from = race;
    canvas.toBlob((blob) => { if (blob && from === race) keep(moment, blob); }, 'image/jpeg', .82);
  }

  function startTape(moment) {
    stream ??= canvas.captureStream(FPS);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITRATE });
    const chunks = [], from = race;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (from !== race) return;
      if (chunks.length) keep(moment, new Blob(chunks, { type: rec.mimeType || type }));
      else { type = undefined; queue.unshift(moment); } // máy nhận quay mà ra đoạn rỗng thì diễn lại để chụp ảnh
    };
    rec.start();
    return rec;
  }

  function wrapUp() {
    if (playing?.rec && playing.rec.state !== 'inactive') playing.rec.stop();
    playing = null;
  }

  /** Trả khung 3D về cỡ thường. */
  function leave() {
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    staged?.stage(null);
    staged?.reset();
    staged = null;
  }

  function replay(world, dt, now) {
    if (!playing) {
      const moment = queue.shift();
      staged = world;
      world.stage(WIDTH, HEIGHT);
      world.reset();
      playing = { moment, start: now, last: now, i: -1, rec: null };
      moment.box.replaceChildren(canvas); // đang dựng tới đâu thì xem luôn tới đó
    }
    const p = playing, { frames, at } = p.moment;
    if (now - p.last > 250) p.start += now - p.last - 16; // tab bị ẩn thì đứng chờ, không nhảy cóc
    p.last = now;
    const t = frames[0].at + now - p.start, knocks = [];
    while (p.i + 1 < frames.length && frames[p.i + 1].at <= t) knocks.push(...frames[++p.i].hits);
    for (const hit of knocks) world.impact(hit.x, hit.y, false, hit.hard);
    world.frame(dt, frames[Math.max(0, p.i)].view);
    ctx.drawImage(source, 0, 0, source.width, source.height, 0, 0, WIDTH, HEIGHT); // phải ngay sau khi vẽ, cùng một lượt
    if (type && !p.rec) {
      try { p.rec = startTape(p.moment); } catch { type = undefined; } // máy báo quay được mà không quay được
    }
    if (!type && t >= Math.min(at + 200, frames.at(-1).at)) { still(p.moment); playing = null; }
    else if (t >= frames.at(-1).at) wrapUp();
  }

  return {
    strip,
    /** Đánh dấu một khoảnh khắc. */
    mark(kind, score, caption) {
      const now = performance.now();
      if (showing) return;
      if (open && now >= open.to) close();
      if (open) { // đang gom một chuyện: gộp luôn, lấy tên chuyện đáng hơn
        if (score > open.score) Object.assign(open, { kind, score, caption, at: now });
        open.to = Math.max(open.to, Math.min(open.from + LONGEST, now + AFTER)); // chỉ kéo dài, không cắt sớm
        return;
      }
      open = { kind, score, caption, at: now, from: now - BEFORE, to: now + AFTER };
    },
    /** Cú va, để lúc diễn lại cũng có tia lửa. */
    bump(x, y, hard) {
      if (!showing) hits.push({ x, y, hard });
    },
    /** Gọi mỗi khung thay cho world.frame: đang đua thì vẽ và ghi lại, ở bảng kết quả thì diễn lại đoạn hay. */
    frame(world, dt, view, live) {
      const now = performance.now();
      if (showing && (playing || queue.length)) return replay(world, dt, now);
      if (staged) leave();
      world.frame(dt, view);
      if (!showing) record(now, view, live);
    },
    /** Gọi khi dựng bảng kết quả: xếp chỗ theo thứ tự xảy ra, đoạn hay nhất được dựng trước. */
    show() {
      if (showing) { // bảng vừa dựng lại: video bị gỡ ra gắn vào thì đứng hình, phải bấm chạy lại
        for (const { media } of moments.values()) media?.play?.().catch(() => {});
        return;
      }
      showing = true;
      close();
      tape = [];
      const list = [...moments.values()];
      for (const moment of list) {
        const figure = document.createElement('figure'), box = document.createElement('div'), text = document.createElement('figcaption');
        box.textContent = '🎬';
        text.textContent = moment.caption;
        figure.append(box, text);
        figure.onclick = () => figure.classList.toggle('big');
        Object.assign(moment, { figure, box });
      }
      queue = [...list].sort((a, b) => b.score - a.score);
      strip.replaceChildren(...list.sort((a, b) => a.at - b.at).map((m) => m.figure));
      strip.hidden = !list.length;
    },
    clear() {
      race++;
      showing = false;
      queue = [];
      wrapUp();
      leave();
      tape = []; hits = []; open = null;
      for (const moment of moments.values()) drop(moment);
      moments.clear();
      strip.replaceChildren();
      strip.hidden = true;
    },
  };
}

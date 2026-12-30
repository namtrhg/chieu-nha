// Khoảnh khắc hay của một chặng, quay thành đoạn video ngắn không tiếng. Trong lúc đua máy quay cuốn chiếu,
// đoạn nào không có gì thì bỏ ngay; đoạn hay chỉ nằm trong bộ nhớ của trang, hiện ở bảng kết quả rồi xoá.
// Không gửi lên máy chủ, không lưu xuống máy. Trình duyệt nào không quay được thì chụp một tấm ảnh.

const WIDTH = 400, HEIGHT = 250, FPS = 24, BITRATE = 900_000; // mỗi đoạn chừng dưới 1 MB
const KEEP = 4; // nhiều hơn thì bỏ đoạn kém hay nhất
const ROLL = 6000; // một cuộn dài chừng này; hai cuộn lệch nhau nửa nhịp nên lúc nào cũng có sẵn vài giây trước đó
const AFTER = 2000, LONGEST = 10000; // quay thêm sau khoảnh khắc; chuyện dồn dập thì gộp chung, không quá LONGEST
const TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

export function createHighlights(source) {
  const canvas = document.createElement('canvas'), strip = document.createElement('div');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  strip.className = 'gshots';
  strip.hidden = true;
  let type = window.MediaRecorder && canvas.captureStream ? TYPES.find((t) => MediaRecorder.isTypeSupported(t)) : undefined;
  const shots = new Map(), stills = new Map(); // mỗi loại chỉ giữ một đoạn; stills: ảnh đang chờ chụp
  let tapes = [], stream = null, drawnAt = 0, liveAt = 0, race = 0, showing = false; // race đổi thì đoạn đang nén dở bị bỏ

  function drop(kind) {
    const shot = shots.get(kind);
    if (!shot) return;
    shots.delete(kind);
    shot.figure.remove();
    if (shot.media.pause) { shot.media.pause(); shot.media.removeAttribute('src'); shot.media.load(); }
    URL.revokeObjectURL(shot.url);
  }

  /** Xếp theo thứ tự xảy ra. Gỡ rồi gắn lại thì video đứng hình, nên phải bấm chạy lại. */
  function paint() {
    const list = [...shots.values()].sort((a, b) => a.at - b.at);
    strip.replaceChildren(...list.map((shot) => shot.figure));
    strip.hidden = !list.length;
    for (const { media } of list) media.play?.().catch(() => {});
  }

  function keep({ kind, score, caption, at }, blob) {
    drop(kind);
    const clip = blob.type.startsWith('video');
    const figure = document.createElement('figure'), media = document.createElement(clip ? 'video' : 'img'), text = document.createElement('figcaption');
    const url = URL.createObjectURL(blob);
    if (clip) {
      for (const name of ['muted', 'loop', 'autoplay', 'playsinline']) media.setAttribute(name, '');
      media.muted = true;
      media.setAttribute('aria-label', caption);
    } else media.alt = caption;
    media.src = url;
    text.textContent = caption;
    figure.append(media, text);
    figure.onclick = () => figure.classList.toggle('big');
    shots.set(kind, { score, at, url, figure, media });
    for (const [weak] of [...shots].sort((a, b) => b[1].score - a[1].score).slice(KEEP)) drop(weak);
    if (showing) paint();
  }

  /** Cắt khung ngang quanh chỗ xe mình đứng, để máy cầm dọc không toàn trời với đường. */
  function draw() {
    const sw = source.width, sh = source.height;
    if (!sw || !sh) return false;
    let w = sw, h = sw * HEIGHT / WIDTH;
    if (h > sh) { h = sh; w = sh * WIDTH / HEIGHT; }
    ctx.drawImage(source, (sw - w) / 2, Math.max(0, Math.min(sh - h, sh * .55 - h / 2)), w, h, 0, 0, WIDTH, HEIGHT);
    return true;
  }

  function roll(now) {
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITRATE });
    const tape = { rec, born: now, moment: null }, chunks = [], from = race;
    rec.ondataavailable = (e) => { if (tape.moment && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (!tape.moment || from !== race) return;
      if (chunks.length) keep(tape.moment, new Blob(chunks, { type: rec.mimeType || type }));
      else { off(); type = undefined; } // máy nhận quay mà ra đoạn rỗng thì từ đó chụp ảnh
    };
    rec.start();
    return tape;
  }
  const stop = (tape) => { if (tape.rec.state !== 'inactive') tape.rec.stop(); };
  function off() {
    for (const tape of tapes) stop(tape);
    tapes = [];
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
  }

  function record(now, live) {
    if (live) liveAt = now;
    // hết đua thì quay nốt đoạn đang dở; chờ thêm một nhịp vì tin về đích có thể tới sau tin hết chặng
    else if (!tapes.some((t) => t.moment) && now - liveAt > 1000) { if (stream) off(); return; }
    if (now - drawnAt >= 1000 / FPS - 4 && draw()) drawnAt = now;
    if (!stream) { stream = canvas.captureStream(FPS); tapes = [roll(now)]; return; }
    tapes.forEach((tape, i) => {
      if (tape.moment && now >= tape.moment.end) { stop(tape); tapes[i] = roll(now); }
    });
    const [old, young] = [...tapes].sort((a, b) => a.born - b.born);
    if (!young) { if (now - old.born >= ROLL / 2) tapes.push(roll(now)); }
    else if (!old.moment && now - young.born >= ROLL / 2) { stop(old); tapes[tapes.indexOf(old)] = roll(now); }
  }

  return {
    strip,
    /** Đánh dấu một khoảnh khắc. `wait` chỉ dùng khi phải chụp ảnh: chờ cho hiệu ứng kịp hiện. */
    mark(kind, score, caption, wait = 120) {
      const now = performance.now();
      if (!type) { stills.set(kind, { kind, score, caption, at: now + wait }); return; }
      const busy = tapes.find((t) => t.moment);
      if (busy) { // đang quay một chuyện: gộp luôn, lấy tên chuyện đáng hơn
        if (score > busy.moment.score) Object.assign(busy.moment, { kind, score, caption });
        busy.moment.end = Math.max(busy.moment.end, Math.min(busy.born + LONGEST, now + AFTER)); // chỉ kéo dài, không cắt sớm
        return;
      }
      const [oldest] = [...tapes].sort((a, b) => a.born - b.born);
      if (oldest) oldest.moment = { kind, score, caption, at: now, end: now + AFTER };
    },
    /** Phải gọi ngay sau khi vẽ khung 3D, trong cùng một lượt, thì mới đọc được hình. */
    capture(now, live) {
      if (type) {
        try { record(now, live); return; } catch { off(); type = undefined; } // máy báo quay được mà không quay được
      }
      for (const [kind, moment] of stills) {
        if (now < moment.at) continue;
        stills.delete(kind);
        const from = race;
        if (draw()) canvas.toBlob((blob) => { if (blob && from === race) keep(moment, blob); }, 'image/jpeg', .82);
      }
    },
    show() {
      showing = true;
      paint();
    },
    clear() {
      race++;
      showing = false;
      liveAt = 0;
      stills.clear();
      off();
      for (const kind of [...shots.keys()]) drop(kind);
      strip.replaceChildren();
      strip.hidden = true;
    },
  };
}

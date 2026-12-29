import { randomInt, randomUUID } from 'node:crypto';
import { GAMES, NOTES, STAKES, validBet, nextBanker, canCheck, PLAYER_MIN, DEALER_MIN, MAX_CARDS, MAX_DOORS, MAX_PLAYERS } from './shared/rules.js';
import { TienLen, dealSize, suggest } from './shared/tienlen.js';
import { EMOTES, GANG, KICK_REACH, MASKS, PANDA, SEAT_R, TABLE_FAR, THROWS, REVENGE, WALK_FAR, WALK_NEAR, ZAP_REACH, botLine, kindly, mcLine, pandaHit, pandaResult, punished, seatAngle, smelly, walkAngle } from './shared/fun.js';

const HISTORY = 200;
// Tên máy kèm ngoại hình tương ứng trong public/avatars.js
const BOTS = [['Cô Tấm', 2], ['Chú Cuội', 1], ['Bà Tám', 0], ['Anh Tèo', 3], ['Thị Nở', 4], ['Bác Ba Phi', 5], ['Cậu Vàng', 6], ['Chị Dậu', 7],
  ['Chí Phèo', 8], ['Lão Hạc', 9], ['Xuân Tóc Đỏ', 10], ['Thằng Bờm', 11]];

export const DEFAULT_TIMES = {
  bet: 25000, peek: 30000, play: 35000, dealer: 40000, turn: 25000, result: 9000,
  door: 15000, // xì dách: thêm giờ cho mỗi cửa từ cửa thứ hai
  check: 5000, // xì dách: thêm giờ cho cái với mỗi người phải xét từ người thứ hai
  deal: 2500,  // tiến lên: chờ chia xong mới tính giờ
  grace: 30000, // rớt mạng: giữ ghế chừng này rồi mới gỡ, sau đó vẫn quay lại được (xem back)
  bye: 5000,    // đóng hẳn tab: gỡ nhanh, chỉ chừa đủ lúc tải lại trang
  keep: 300000, // cả bàn cùng rớt (chủ bàn khoá máy, sang Zalo gửi link): giữ bàn chừng này
  botBet: [800, 3000], botShow: [5000, 12000], botAct: [1200, 2600], botFun: [900, 2200],
  undo: 3000,   // cả bàn đặt xong: chờ chừng này mới chia, để ai lỡ tay còn đổi cược
  rebet: 10000, // đổi cược sát giờ: lần đầu được ít nhất chừng này để đặt lại
  toss: 800, // mỗi người ném cách nhau ít nhất chừng này
  gang: 5000, gangRest: 8000, // ném hội đồng: đủ người trong chừng này thì tính; một người nghỉ chừng này mới bị lần nữa
  jump: 400,   // hai lần nhảy cách nhau ít nhất chừng này
  kick: 900,   // hai cú đá của một người cách nhau ít nhất chừng này
  zap: 2500,   // súng điện sạc lại chừng này
  emote: 2500, // mỗi người làm động tác cách nhau ít nhất chừng này
  face: 1500,  // bị ném tới tấp: giữ một mặt gấu trúc ít nhất chừng này cho kịp đọc
};
const PHASE_TIME = { betting: 'bet', peek: 'peek', play: 'play', dealer: 'dealer', turn: 'turn', result: 'result' };
const DEALT = ['peek', 'play', 'dealer', 'turn'];

export class Room {
  constructor(code, { game = 'bacay', isPublic, times, onEmpty }) {
    Object.assign(this, { code, game, nextGame: game, isPublic, times, onEmpty });
    this.players = [];
    this.phase = 'waiting'; // waiting → betting → (3 cây: peek | xì dách: play → dealer | tiến lên: turn) → result
    this.round = 0;
    this.bankerId = null;
    this.stake = this.nextStake = STAKES[0]; // tiến lên: mức cược chung
    this.tl = null;
    this.lastWinner = null;
    this.deadline = 0;
    this.total = 0;
    this.soon = null; // sắp chia bài: giữ { deadline, total } của giờ đặt cược để trả lại nếu có người đổi
    this.timer = null;
    this.botTimers = new Set();
    this.funTimers = new Set();
    this.deck = [];
    this.faces = {}; // tâm trạng -> mặt gấu trúc vừa dùng
    this.gone = new Map(); // người bị gỡ vì mất kết nối: token -> { id, token, name, look }, để nhận lại đúng sổ
    this.book = new Map(); // sổ: id -> { id, name, bot, net, wins, losses }, giữ cả người đã rời bàn
    this.history = [];     // [{ n, game, banker, deltas: { id: số tiền } }]
  }

  get rules() { return GAMES[this.game]; }
  get banker() { return this.players.find((p) => p.id === this.bankerId); }
  get active() { return this.players.filter((p) => p.inRound); }

  // ---------- người chơi ----------
  add({ name, ws = null, bot = false, look = 0, id = randomUUID().slice(0, 8), token = randomUUID() }) {
    if (this.players.length >= MAX_PLAYERS) return null;
    const used = new Set(this.players.map((p) => p.look));
    if (used.has(look)) look = [...Array(MAX_PLAYERS).keys()].find((i) => !used.has(i));
    const p = {
      id, token, name, ws, bot, look,
      left: false, graceTimer: null, lostAt: 0, sat: 0, place: 9, tossed: 0, pelted: [], ganged: 0, emoted: 0, jumped: 0, kicked: 0, zapped: 0, faced: 0, punish: null, mask: null, hat: false, hold: null, walk: null, ...this.blank(),
    };
    this.players.push(p);
    this.broadcast();
    this.sendBook(p);
    return p;
  }

  blank() {
    // hands: các tay bài đang giữ; xì dách đặt nhiều cửa thì có nhiều tay
    return { bet: 0, doors: 1, redone: false, hands: null, inRound: false, delta: 0 };
  }

  addBot() {
    const free = BOTS.filter(([n, look]) => !this.players.some((p) => p.name === n || p.look === look));
    const pool = free.length ? free : BOTS.filter(([n]) => !this.players.some((p) => p.name === n));
    const [name, look] = pool[randomInt(pool.length)];
    return this.add({ name, look, bot: true });
  }

  removeBot() {
    const bot = this.players.findLast((p) => p.bot && !p.left);
    if (bot) this.leave(bot);
  }

  attach(p, ws) {
    clearTimeout(p.graceTimer);
    const old = p.ws;
    p.ws = ws;
    if (old && old !== ws) old.close(4001, 'replaced');
    this.broadcast();
    this.sendBook(p);
    if (!old) this.panda([[p.id, 've']]);
  }

  disconnect(p, ws, closed = false) {
    if (p.ws !== ws || p.left) return;
    p.ws = null;
    p.lostAt = Date.now();
    this.expire(p, closed ? this.times.bye : this.times.grace);
    this.broadcast();
    this.panda([[p.id, 'lag']]);
    this.checkProgress();
  }

  /** Hết hạn thì gỡ người mất kết nối; không còn ai kết nối thì gỡ là mất bàn, nên chờ lâu hơn. */
  expire(p, ms) {
    p.graceTimer = setTimeout(() => {
      if (!this.players.some((q) => q.ws) && Date.now() - p.lostAt < this.times.keep) return this.expire(p, ms);
      this.gone.set(p.token, { id: p.id, token: p.token, name: p.name, look: p.look });
      if (this.gone.size > 50) this.gone.delete(this.gone.keys().next().value);
      this.leave(p);
    }, ms);
  }

  /** Người cũ quay lại: còn ghế thì ngồi tiếp, bị gỡ rồi thì vào lại với đúng tên và sổ. null là không nhận ra hoặc hết ghế. */
  back(token) {
    const sitting = this.players.find((p) => !p.bot && p.token === token);
    if (sitting && !sitting.left) return sitting;
    const old = this.gone.get(token);
    if (!old) return null;
    if (sitting) sitting.left = false; // bài còn giữ tới hết ván
    const p = sitting || this.add(old);
    if (p) this.gone.delete(token);
    return p;
  }

  leave(p) {
    if (p.left) return;
    p.left = true;
    p.ws = null;
    clearTimeout(p.graceTimer);
    // Đã chia bài thì giữ bài lại để tính tiền cho công bằng, hết ván mới xoá.
    if (!(p.inRound && (DEALT.includes(this.phase) || this.phase === 'result'))) this.players = this.players.filter((q) => q !== p);
    if (!this.players.some((q) => !q.bot && !q.left)) return this.destroy();
    this.notice(`${p.name} rời bàn`, 'getout');

    if (this.phase === 'peek' && p.inRound) p.hands[0].shown = true;
    else if (this.phase === 'play' && p.inRound && p.id !== this.bankerId) this.autoPlay(p);
    else if (this.phase === 'dealer' && p.id === this.bankerId) return this.autoDealer();
    else if (this.phase === 'betting') {
      const active = this.active;
      if (active.length < 2) this.toWaiting();
      else if (this.rules.role && this.bankerId === p.id) {
        this.bankerId = active[0].id;
        active[0].bet = 0;
      }
    }
    this.broadcast();
    this.checkProgress();
  }

  destroy() {
    clearTimeout(this.timer);
    this.clearBots();
    this.funTimers.forEach(clearTimeout);
    for (const p of this.players) {
      clearTimeout(p.graceTimer);
      p.left = true;
    }
    this.phase = 'waiting';
    this.players = [];
    this.onEmpty(this);
  }

  get host() {
    return this.players.find((p) => !p.bot && !p.left && p.ws) || this.players.find((p) => !p.bot && !p.left);
  }

  // ---------- vòng chơi ----------
  setPhase(phase, next, extra = 0) {
    clearTimeout(this.timer);
    this.clearBots();
    this.phase = phase;
    this.soon = null;
    const base = this.times[PHASE_TIME[phase]] || 0;
    const ms = this.total = base && base + extra;
    this.deadline = ms ? Date.now() + ms : 0;
    if (ms) this.timer = setTimeout(next, ms);
  }

  clearBots() {
    this.botTimers.forEach(clearTimeout);
    this.botTimers.clear();
  }

  later([min, max], fn) {
    const t = setTimeout(() => { this.botTimers.delete(t); fn(); }, randomInt(min, max + 1));
    this.botTimers.add(t);
  }

  toWaiting() {
    this.setPhase('waiting');
    this.game = this.nextGame;
    this.stake = this.nextStake;
    this.tl = null;
    if (!this.rules.role) this.bankerId = null;
    this.players = this.players.filter((p) => !p.left);
    for (const p of this.players) Object.assign(p, this.blank());
  }

  setGame(game) {
    if (typeof game !== 'string') return;
    if (!Object.hasOwn(GAMES, game)) return;
    this.nextGame = game;
    if (this.phase === 'waiting') this.game = game;
    this.broadcast();
  }

  start() {
    if (this.phase === 'waiting') this.newRound();
  }

  newRound() {
    this.toWaiting();
    let ready = this.players.filter((p) => p.bot || p.ws);
    if (ready.length < 2 || ready.every((p) => p.bot)) return this.broadcast();

    this.round++;
    if (this.rules.seats) ready = this.pickSeats(ready);
    for (const p of ready) { p.inRound = true; p.sat = this.round; p.walk = null; } // ván mới thì ai cũng về ghế
    if (this.rules.role && !ready.some((p) => p.id === this.bankerId)) this.bankerId = ready[randomInt(ready.length)].id;

    this.setPhase('betting', () => this.deal());
    for (const p of ready.filter((q) => q.bot)) {
      this.later(this.times.botBet, () => this.bet(p, this.rules.role ? NOTES[randomInt(4)] : this.stake, randomInt(3) ? 1 : 2));
    }
    this.broadcast();
  }

  bet(p, amount, doors = 1) {
    if (this.phase !== 'betting' || !p.inRound || p.id === this.bankerId || p.bet || !validBet(amount)) return;
    if (!this.rules.role && amount !== this.stake) return;
    p.bet = amount;
    if (this.game === 'xidach' && Number.isInteger(doors)) p.doors = Math.min(MAX_DOORS, Math.max(1, doors));
    this.broadcast();
    this.checkProgress();
  }

  /** Đổi cược: rút lại tiền đã đặt khi chưa chia bài. Tiến lên có mức chung nên không cần. */
  unbet(p) {
    if (this.phase !== 'betting' || !this.rules.role || !p.inRound || p.id === this.bankerId || !p.bet) return;
    const now = Date.now(), was = this.soon || this;
    const left = Math.max(was.deadline - now, p.redone ? 0 : this.times.rebet); // chỉ thêm giờ một lần, khỏi câu giờ
    Object.assign(p, { bet: 0, doors: 1, redone: true });
    const total = was.total;
    this.soon = null;
    this.dealIn(left, total);
    this.broadcast();
    this.checkProgress();
  }

  dealIn(ms, total) {
    clearTimeout(this.timer);
    this.deadline = Date.now() + ms;
    this.total = total;
    this.timer = setTimeout(() => this.deal(), ms);
  }

  /** Cả bàn đã đặt: chia luôn nếu không ai cần đổi, không thì chờ một chút. */
  dealSoon() {
    if (this.soon) return;
    if (!this.rules.role || !this.active.some((p) => p.bet && p.ws)) return this.deal();
    this.soon = { deadline: this.deadline, total: this.total };
    const ms = Math.min(this.times.undo, Math.max(0, this.deadline - Date.now()));
    this.dealIn(ms, this.times.undo);
    this.broadcast();
  }

  skip(p) {
    if (this.phase !== 'betting' || !p.inRound || p.id === this.bankerId || p.bet) return;
    p.inRound = false;
    this.broadcast();
    this.checkProgress();
  }

  deal() {
    // Sổ ghi tiền thật nên không đặt thay ai: chưa đặt nghĩa là nghỉ ván này.
    for (const p of this.players) if (!p.bet && p.id !== this.bankerId) p.inRound = false;
    if (this.active.length < 2) {
      this.toWaiting();
      this.notice(this.rules.role ? 'Chưa ai đặt cược, bấm Bắt đầu khi sẵn sàng' : 'Chưa đủ người vào ván, bấm Bắt đầu khi sẵn sàng');
      return this.broadcast();
    }
    // Nhiều cửa thì một bộ bài có thể không đủ để rút: trộn thêm bộ nữa.
    const hands = this.active.reduce((n, p) => n + p.doors, 0);
    const packs = this.game === 'xidach' ? Math.ceil((hands * MAX_CARDS) / this.rules.deck.length) : 1;
    this.deck = Array.from({ length: packs }, () => this.rules.deck).flat();
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
    const size = this.game === 'tienlen' ? dealSize(this.active.length) : this.rules.deal;
    for (const p of this.active) {
      p.hands = Array.from({ length: p.doors }, () => ({
        cards: this.deck.splice(0, size), shown: false, done: false, checked: false, against: null, delta: 0,
      }));
    }
    if (this.game === 'tienlen') return this.dealTienLen();

    if (this.game === 'bacay') {
      this.setPhase('peek', () => this.finish());
      for (const p of this.active) if (p.bot) this.later(this.times.botShow, () => this.show(p));
    } else {
      // Cái có xì dách/xì bàng: ngửa bài tính tiền ngay.
      if (this.eval(this.banker.hands[0]).special) return this.finish();
      for (const [p, h] of this.doors()) {
        if (!this.eval(h).special) continue;
        h.done = true;
        this.check(p, h);
      }
      this.setPhase('play', () => this.endPlay(), this.times.door * (Math.max(...this.active.map((p) => p.doors)) - 1));
      for (const p of this.active) if (p.bot && p.id !== this.bankerId) this.botPlay(p);
    }
    this.broadcast();
    this.checkProgress();
  }

  // ---------- 3 cây ----------
  show(p) {
    if (this.phase !== 'peek' || !p.inRound || p.hands[0].shown) return;
    p.hands[0].shown = true;
    this.broadcast();
    this.checkProgress();
  }

  // ---------- xì dách ----------
  eval(hand) { return this.rules.evaluate(hand.cards); }

  /** Mọi cửa của các nhà con, kèm chủ cửa. */
  doors() { return this.active.filter((p) => p.id !== this.bankerId).flatMap((p) => p.hands.map((h) => [p, h])); }

  draw(hand) {
    hand.cards.push(this.deck.pop());
    return this.eval(hand).bust || hand.cards.length === MAX_CARDS;
  }

  hit(p, k = 0) {
    const hand = Number.isInteger(k) && p.inRound && p.hands?.[k];
    if (!hand) return;
    if (this.phase === 'play' && p.id !== this.bankerId && !hand.done) {
      if (this.draw(hand) || this.eval(hand).points === 21) hand.done = true;
    } else if (this.phase === 'dealer' && p.id === this.bankerId) {
      if (this.eval(hand).bust || hand.cards.length >= MAX_CARDS) return; // quắc hay đủ 5 lá vẫn mở bài từng người
      this.draw(hand);
    } else return;
    this.broadcast();
    this.checkProgress();
  }

  stand(p, k = 0) {
    const hand = Number.isInteger(k) && p.inRound && p.hands?.[k];
    if (!hand) return;
    if (this.phase === 'play' && p.id !== this.bankerId && !hand.done && this.eval(hand).points >= PLAYER_MIN) {
      hand.done = true;
      this.broadcast();
      this.checkProgress();
    }
  }

  /** Cái xét riêng một cửa bằng bài đang có, sau đó vẫn được rút tiếp. */
  checkOne(p, targetId, k = 0) {
    if (this.phase !== 'dealer' || p.id !== this.bankerId || !canCheck(p.hands[0].cards)) return;
    const target = this.active.find((q) => q.id === targetId && q !== p);
    const hand = Number.isInteger(k) && target?.hands[k];
    if (!hand || hand.checked) return;
    this.check(target, hand);
    hand.against = this.eval(p.hands[0]).label;
    if (this.doors().every(([, h]) => h.checked)) return this.finish();
    this.broadcast();
  }

  check(p, hand) {
    hand.checked = hand.shown = true;
    hand.delta = p.bet * this.rules.duel(hand.cards, this.banker.hands[0].cards);
    p.delta += hand.delta;
  }

  autoPlay(p) {
    for (const h of p.hands) while (!h.done) h.done = this.eval(h).points >= PLAYER_MIN || this.draw(h);
  }

  endPlay() {
    for (const p of this.active) if (p.id !== this.bankerId) this.autoPlay(p);
    if (this.doors().every(([, h]) => h.checked)) return this.finish();
    this.setPhase('dealer', () => this.autoDealer(), this.times.check * (this.active.length - 2));
    if (this.banker.left) return this.autoDealer();
    if (this.banker.bot) this.botDeal();
    this.broadcast();
  }

  autoDealer() {
    const hand = this.banker.hands[0];
    while (!canCheck(hand.cards)) this.draw(hand);
    this.finish();
  }

  botPlay(p) {
    this.later(this.times.botAct, () => {
      const k = p.hands.findIndex((h) => !h.done);
      if (k < 0) return;
      if (this.eval(p.hands[k]).points < PLAYER_MIN) this.hit(p, k); else this.stand(p, k);
      if (this.phase === 'play' && p.hands.some((h) => !h.done)) this.botPlay(p);
    });
  }

  /** Máy làm cái: rút đến 16 rồi mở bài từng người. */
  botDeal() {
    this.later(this.times.botAct, () => {
      const boss = this.banker, hand = boss.hands[0];
      if (this.eval(hand).points <= DEALER_MIN && hand.cards.length < MAX_CARDS) this.hit(boss);
      else {
        const next = this.active.find((p) => p !== boss && p.hands.some((h) => !h.checked));
        next.hands.forEach((_, k) => this.checkOne(boss, next.id, k));
      }
      if (this.phase === 'dealer') this.botDeal();
    });
  }

  // ---------- tiến lên ----------
  /** Quá 6 người thì ngồi luân phiên: ai đợi lâu vào trước, ai về bét ván trước ra trước, máy nhường người. */
  pickSeats(ready) {
    return [...ready].sort((a, b) => a.bot - b.bot || a.sat - b.sat || a.place - b.place).slice(0, this.rules.seats);
  }

  setStake(amount) {
    if (!STAKES.includes(amount)) return;
    this.nextStake = amount;
    if (this.phase === 'waiting') this.stake = amount;
    this.broadcast();
  }

  dealTienLen() {
    const ids = this.active;
    this.tl = new TienLen(ids.map((p) => [p.id, p.hands[0].cards]), this.lastWinner);
    for (const p of ids) p.hands[0].cards = this.tl.hands.get(p.id); // gửi về đã xếp sẵn
    if (this.tl.over) return this.finishTienLen();
    this.nextTurn(this.times.deal);
  }

  nextTurn(extra = 0) {
    const p = this.players.find((q) => q.id === this.tl.turn);
    this.setPhase('turn', () => this.autoTurn(p), extra);
    const [min, max] = this.times.botAct;
    if (p.bot || p.left) this.later([min + extra, max + extra], () => this.autoTurn(p));
    const slow = Math.round(this.total * .75); // sắp hết giờ mà chưa đánh; đánh rồi thì setPhase xoá hẹn này
    if (slow) this.later([slow, slow], () => this.panda([[p.id, 'ngu']]));
    this.broadcast();
    this.checkProgress();
  }

  /** Máy đánh theo gợi ý; người hết giờ thì bỏ lượt, đang được đánh trước thì ra lá nhỏ nhất. */
  autoTurn(p) {
    const tl = this.tl;
    if (this.phase !== 'turn' || tl.turn !== p.id) return;
    const hand = tl.hands.get(p.id);
    const danger = tl.order.some((id) => id !== p.id && tl.alive(id) && tl.hands.get(id).length <= 2);
    const cards = p.bot ? suggest(hand, tl.trick?.cards, tl.must, danger) : tl.trick ? null : [hand[0]];
    if (cards) this.play(p, cards); else this.pass(p);
  }

  play(p, cards) {
    if (this.phase !== 'turn' || !p.inRound) return;
    const victim = this.players.find((q) => q.id === this.tl.trick?.by);
    const r = this.tl.play(p.id, cards);
    if (r.error) return this.send(p, { t: 'notice', text: r.error });
    if (r.chop) {
      this.notice(`${p.name} chặt bằng ${r.chop}!`, 'chop', { say: true });
      this.panda([[p.id, 'chat']]);
      this.botSay(victim, 'chopped', 1);
    }
    this.afterMove();
    if (!r.chop && this.phase === 'turn' && p.hands[0].cards.length === 1) this.panda([[p.id, 'gianh']]);
  }

  pass(p) {
    if (this.phase !== 'turn' || !p.inRound) return;
    const r = this.tl.pass(p.id);
    if (r.error) return this.send(p, { t: 'notice', text: r.error });
    this.afterMove();
  }

  afterMove() {
    for (const q of this.active) q.hands[0].cards = this.tl.hands.get(q.id);
    if (this.tl.over) this.finishTienLen(); else this.nextTurn();
  }

  finishTienLen() {
    const tl = this.tl;
    for (const p of this.active) {
      p.delta = p.bet * tl.pays.get(p.id);
      Object.assign(p.hands[0], { shown: true, delta: p.delta });
      const i = tl.ranks.indexOf(p.id);
      p.place = i < 0 ? 9 : i;
    }
    this.lastWinner = tl.ranks[0];
    this.settle(() => this.newRound());
  }

  // ---------- kết thúc ván ----------
  /** Mọi người đã làm xong thì không cần đợi hết giờ. */
  checkProgress() {
    const active = this.active;
    const away = (p) => !p.bot && !p.ws;
    const isBanker = (p) => p.id === this.bankerId;
    if (this.phase === 'betting') {
      if (active.every((p) => p.bet || isBanker(p) || away(p))) this.dealSoon();
    } else if (this.phase === 'peek') {
      if (active.every((p) => p.hands[0].shown || away(p))) this.finish();
    } else if (this.phase === 'play') {
      if (active.every((p) => isBanker(p) || away(p) || p.hands.every((h) => h.done))) this.endPlay();
    } else if (this.phase === 'turn') {
      // mất mạng đúng lượt mình: chờ một lúc ngắn cho kịp vào lại rồi đi tiếp
      const p = this.players.find((q) => q.id === this.tl.turn);
      const tl = this.tl, moved = tl.trick;
      const wait = Math.round(this.times.turn / 4);
      if (away(p)) this.later([wait, wait], () => { if (this.tl === tl && tl.trick === moved && away(p)) this.autoTurn(p); });
    }
  }

  finish() {
    const banker = this.banker;
    let bank = 0;
    for (const [p, h] of this.doors()) {
      if (!h.checked) this.check(p, h);
      bank -= h.delta;
    }
    banker.hands[0].shown = true;
    banker.delta = bank;
    this.nextBankerId = nextBanker(this.game, this.bankerId, this.active.flatMap((p) => p.hands.map((h) => ({ id: p.id, cards: h.cards }))));
    this.settle(() => {
      this.bankerId = this.nextBankerId;
      this.newRound();
    });
  }

  settle(next) {
    this.record(this.active);
    const worst = punished(this.active.filter((p) => !p.left));
    for (const p of this.players) p.punish = p.id === worst?.id ? worst.kind : null;
    this.setPhase('result', next);
    this.broadcast();
    this.sendBook();
    this.panda(pandaResult(this.active.filter((p) => !p.left)), true);
    const line = mcLine(this.active.map((p) => ({ name: p.name, delta: p.delta, bet: p.bet, streak: this.book.get(p.id).streak, label: p.hands[0].label ?? this.tl?.label(p.id) ?? '' })));
    if (line) this.notice(line, null, { say: true, late: true });
    this.botGossip();
  }

  // ---------- sổ ----------
  record(active) {
    const deltas = {};
    for (const p of active) {
      const row = this.book.get(p.id) || { id: p.id, name: p.name, bot: p.bot, net: 0, wins: 0, losses: 0, streak: 0 };
      row.net += p.delta;
      if (p.delta > 0) { row.wins++; row.streak = Math.max(0, row.streak) + 1; }
      if (p.delta < 0) { row.losses++; row.streak = Math.min(0, row.streak) - 1; }
      this.book.set(p.id, row);
      deltas[p.id] = p.delta;
    }
    this.history.push({ n: this.round, game: this.game, banker: this.bankerId, stake: this.stake, deltas });
    if (this.history.length > HISTORY) this.history.shift();
  }

  resetBook() {
    this.book.clear();
    this.history = [];
    this.notice('Chủ bàn đã xoá sổ, đếm lại từ đầu');
    this.sendBook();
    this.broadcast();
  }

  sendBook(only) {
    const msg = { t: 'book', rows: [...this.book.values()], history: this.history };
    for (const p of only ? [only] : this.players) this.send(p, msg);
  }

  // ---------- mặt gấu trúc ----------
  /** Mọi máy phải thấy giống nhau nên chọn ở đây: [ảnh, câu], xoay vòng cho khỏi lặp. */
  face(mood) {
    const all = PANDA[mood];
    const k = this.faces[mood] = ((this.faces[mood] ?? randomInt(all.length)) + 1) % all.length;
    return all[k];
  }

  /** Mặt đi kèm một cú ném hay cú đá, hiện lúc trúng; dồn dập quá thì để yên mặt đang có. */
  react(p, mood) {
    if (Date.now() - p.faced < this.times.face) return;
    p.faced = Date.now();
    return this.face(mood);
  }

  /** Bật mặt cho cả bàn cùng thấy. list: [[id, tâm trạng]]; late: chờ lật bài xong. */
  panda(list, late) {
    if (!list.length) return;
    const msg = { t: 'panda', list: list.map(([id, mood]) => [id, ...this.face(mood)]), late };
    for (const p of this.players) this.send(p, msg);
  }

  // ---------- chọc ghẹo ----------
  toss(p, targetId, item) {
    const q = this.players.find((x) => x.id === targetId && !x.left);
    if (!q || q === p || !Object.hasOwn(THROWS, item) || Date.now() - p.tossed < this.times.toss) return;
    p.tossed = Date.now();
    const panda = this.react(q, pandaHit(item));
    for (const x of this.players) this.send(x, { t: 'throw', from: p.id, to: q.id, item, panda });
    this.gang(p, q, item);
    if (!q.bot || p.bot) return; // máy không đánh nhau với máy
    const others = this.players.filter((x) => x.bot && x !== q && !x.left);
    if (others.length >= GANG - 1 && randomInt(100) < 15) { // máy hùa theo người, ném cùng một mục tiêu
      for (const x of others.sort(() => Math.random() - .5).slice(0, GANG - 1)) this.forFun(x, () => this.toss(x, q.id, item));
    }
    const nice = kindly(item);
    this.botSay(q, nice ? 'love' : smelly(item) ? 'stink' : 'hit', .5);
    if (randomInt(100) < 55) this.forFun(q, () => this.toss(q, p.id, nice ? 'hoa' : REVENGE[randomInt(REVENGE.length)]));
  }

  /** Ném hội đồng: đủ người khác nhau cùng ném một người thì món cuối cùng rơi xuống, to gấp ba. */
  gang(p, q, item) {
    const now = Date.now();
    q.pelted = q.pelted.filter((x) => x.id !== p.id && now - x.at < this.times.gang);
    q.pelted.push({ id: p.id, at: now });
    if (q.pelted.length < GANG || now - q.ganged < this.times.gangRest) return;
    q.pelted = [];
    q.ganged = now;
    for (const x of this.players) this.send(x, { t: 'gang', to: q.id, item });
  }

  emote(p, kind) {
    if (typeof kind !== 'string' || !Object.hasOwn(EMOTES, kind) || Date.now() - p.emoted < this.times.emote) return;
    p.emoted = Date.now();
    for (const x of this.players) this.send(x, { t: 'emote', id: p.id, kind });
  }

  /** Đổi mặt nhân vật thành emoji, giữ tới khi đổi tiếp; kind = null là về mặt thật. */
  setMask(p, kind) {
    if (kind !== null && (typeof kind !== 'string' || !Object.hasOwn(MASKS, kind)) || p.mask === kind) return;
    p.mask = kind;
    this.broadcast();
  }

  /** Đội nón hay để đầu trần; ai mới vào cũng đầu trần. */
  setHat(p, on) {
    if (typeof on !== 'boolean' || p.hat === on) return;
    p.hat = on;
    this.broadcast();
  }

  /** Món đang cầm trên tay lúc đi dạo, để cả bàn cùng thấy. */
  hold(p, item) {
    if (typeof item !== 'string' || !Object.hasOwn(THROWS, item) || p.hold === item) return;
    p.hold = item;
    for (const x of this.players) if (x !== p) this.send(x, { t: 'hold', id: p.id, item });
  }

  /**
   * Người không vào ván đi quanh phòng. Mỗi máy xếp ghế một kiểu nên chỗ đứng là [at, r]:
   * phần vòng bàn tính từ ghế của mình (0 tới 1) và khoảng cách tới tâm bàn. at = null là về ghế.
   * top: đang đứng trên bàn. Chỉ là chỗ đứng để vẽ, không đụng gì tới ván đang chơi.
   */
  walk(p, at, r, top) {
    let to = null;
    if (at !== null) {
      if (p.inRound || !Number.isFinite(at) || !Number.isFinite(r)) return;
      to = [Math.round((at - Math.floor(at)) * 1e4) / 1e4 % 1, Math.round((top === true ? Math.max(0, Math.min(TABLE_FAR, r)) : Math.max(WALK_NEAR, Math.min(WALK_FAR, r))) * 100) / 100];
    }
    if (String(p.walk) === String(to)) return;
    p.walk = to;
    for (const x of this.players) if (x !== p) this.send(x, { t: 'walk', id: p.id, to });
  }
  jump(p) {
    if (!p.walk || Date.now() - p.jumped < this.times.jump) return;
    p.jumped = Date.now();
    for (const x of this.players) if (x !== p) this.send(x, { t: 'jump', id: p.id });
  }

  /** Đá người ở gần, chỉ khi đang đi dạo. Ngoài tầm chân thì cả bàn thấy đá hụt (to = null). */
  kick(p, targetId) {
    if (!p.walk || Date.now() - p.kicked < this.times.kick) return;
    p.kicked = Date.now();
    const q = this.players.find((x) => x.id === targetId && x !== p && !x.left);
    const hit = !!q && this.gap(p, q) <= KICK_REACH + 1.4; // chỗ đứng báo về trễ một chút nên nới tầm
    const panda = hit ? this.react(q, 'vang') : this.react(p, 'hut');
    for (const x of this.players) this.send(x, { t: 'kick', from: p.id, to: hit ? q.id : null, panda });
    if (!hit || !q.bot) return;
    this.botSay(q, 'kick', .6);
    if (randomInt(100) < 45) this.forFun(q, () => this.toss(q, p.id, REVENGE[randomInt(REVENGE.length)]));
  }
  /** Chích điện người ở gần, chỉ khi đang đi dạo; với xa hơn chân đá nhưng sạc lâu. Ngoài tầm thì chích hụt (to = null). */
  zap(p, targetId) {
    if (!p.walk || Date.now() - p.zapped < this.times.zap) return;
    p.zapped = Date.now();
    const q = this.players.find((x) => x.id === targetId && x !== p && !x.left);
    const hit = !!q && this.gap(p, q) <= ZAP_REACH + 1.4;
    const panda = hit ? this.react(q, 'giat') : this.react(p, 'hetpin');
    for (const x of this.players) this.send(x, { t: 'zap', from: p.id, to: hit ? q.id : null, panda });
    if (!hit || !q.bot) return;
    this.botSay(q, 'zap', .8);
    if (randomInt(100) < 45) this.forFun(q, () => this.toss(q, p.id, REVENGE[randomInt(REVENGE.length)]));
  }
  /** Khoảng cách từ p tới q, đo theo cách xếp ghế trên máy của p. */
  gap(p, q) {
    const n = this.players.length, i = (this.players.indexOf(q) - this.players.indexOf(p) + n) % n;
    const [ra, a] = [p.walk[1], walkAngle(0, p.walk[0], n)];
    const [rb, b] = q.walk ? [q.walk[1], walkAngle(i, q.walk[0], n)] : [SEAT_R, seatAngle(i, n)];
    return Math.sqrt(ra * ra + rb * rb - 2 * ra * rb * Math.cos(a - b));
  }

  /** Chuyện vui của máy, chạy riêng để qua ván mới cũng không bị huỷ. */
  forFun(bot, fn) {
    const [min, max] = this.times.botFun;
    const t = setTimeout(() => { this.funTimers.delete(t); if (!bot.left && this.players.includes(bot)) fn(); }, randomInt(min, max + 1));
    this.funTimers.add(t);
  }

  botSay(bot, mood, chance) {
    if (bot?.bot && randomInt(100) < chance * 100) this.forFun(bot, () => this.chat(bot, botLine(mood)));
  }

  /** Hết ván: nhiều nhất một máy lên tiếng, thỉnh thoảng máy thua ném người thắng. */
  botGossip() {
    const bots = this.active.filter((p) => p.bot && !p.left && p.delta);
    if (!bots.length) return;
    const bot = bots[randomInt(bots.length)];
    if (randomInt(100) < 35) this.forFun(bot, () => this.emote(bot, (bot.delta > 0 ? ['mua', 'leu'] : ['khoc', 'lay', 'vo'])[randomInt(bot.delta > 0 ? 2 : 3)]));
    else this.botSay(bot, bot.delta > 0 ? 'win' : 'lose', .6);
    const winner = this.active.find((p) => !p.bot && !p.left && p.delta > 0);
    if (bot.delta < 0 && winner && randomInt(100) < 25) this.forFun(bot, () => this.toss(bot, winner.id, REVENGE[randomInt(REVENGE.length)]));
  }

  // ---------- gửi dữ liệu ----------
  send(p, msg) {
    if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(msg));
  }

  /** fx: tên tiếng kèm theo trong public/sound.js, nếu có. more.say: MC đọc to; more.late: chờ lật bài xong. */
  notice(text, fx, more) {
    for (const p of this.players) this.send(p, { t: 'notice', text, fx, ...more });
  }

  chat(from, text) {
    for (const p of this.players) this.send(p, { t: 'chat', id: from.id, name: from.name, text });
  }

  /** Mỗi người chỉ nhận bài của mình và bài đã ngửa: không thể soi bài qua devtools. */
  viewFor(me) {
    return {
      t: 'state', code: this.code, game: this.game, nextGame: this.nextGame, phase: this.phase, round: this.round,
      left: Math.max(0, this.deadline - Date.now()), total: this.total, soon: !!this.soon,
      stake: this.stake, nextStake: this.nextStake,
      tl: this.tl && this.viewTienLen(),
      bankerId: this.bankerId, nextBankerId: this.phase === 'result' && this.rules.role ? this.nextBankerId : null,
      hostId: this.host?.id, me: me.id,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, bot: p.bot, look: p.look, bet: p.bet, doors: p.doors, net: this.book.get(p.id)?.net ?? 0, streak: this.book.get(p.id)?.streak ?? 0,
        inRound: p.inRound, delta: p.delta, left: p.left, punish: p.punish, mask: p.mask, hat: p.hat, hold: p.hold, walk: p.walk, online: p.bot || !!p.ws,
        hands: (p.hands || []).map((h) => ({
          shown: h.shown, done: h.done, checked: h.checked, against: h.against, delta: h.delta, count: h.cards.length,
          cards: h.shown || p === me ? h.cards : null,
          label: !h.shown ? null : this.tl ? this.tl.label(p.id) : this.eval(h).label,
        })),
      })),
    };
  }

  viewTienLen() {
    const { turn, trick, lastTrick, must, passed, ranks, frozen, white } = this.tl;
    const t = trick || lastTrick;
    return {
      turn, trick: t ? { cards: t.cards, by: t.by, label: t.label } : null,
      must, passed: [...passed], ranks, frozen, white,
      places: Object.fromEntries([...ranks, ...frozen].map((id) => [id, this.tl.label(id)])),
    };
  }

  broadcast() {
    for (const p of this.players) this.send(p, this.viewFor(p));
  }
}

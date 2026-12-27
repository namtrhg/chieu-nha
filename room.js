import { randomInt, randomUUID } from 'node:crypto';
import { GAMES, NOTES, validBet, nextBanker, PLAYER_MIN, DEALER_MIN, MAX_CARDS } from './shared/rules.js';

export const MAX_PLAYERS = 8;
const HISTORY = 200;
// Tên máy kèm ngoại hình tương ứng trong public/avatars.js
const BOTS = [['Cô Tấm', 2], ['Chú Cuội', 1], ['Bà Tám', 0], ['Anh Tèo', 3], ['Thị Nở', 4], ['Bác Ba Phi', 5], ['Cậu Vàng', 6], ['Chị Dậu', 7]];

export const DEFAULT_TIMES = {
  bet: 25000, peek: 30000, play: 35000, dealer: 40000, result: 9000,
  grace: 300000, // điện thoại hay khoá màn hình: giữ chỗ 5 phút
  botBet: [800, 3000], botShow: [5000, 12000], botAct: [1200, 2600],
};
const PHASE_TIME = { betting: 'bet', peek: 'peek', play: 'play', dealer: 'dealer', result: 'result' };
const DEALT = ['peek', 'play', 'dealer'];

export class Room {
  constructor(code, { game = 'bacay', isPublic, times, onEmpty }) {
    Object.assign(this, { code, game, nextGame: game, isPublic, times, onEmpty });
    this.players = [];
    this.phase = 'waiting'; // waiting → betting → (3 cây: peek | xì dách: play → dealer) → result
    this.round = 0;
    this.bankerId = null;
    this.deadline = 0;
    this.timer = null;
    this.botTimers = new Set();
    this.deck = [];
    this.book = new Map(); // sổ: id -> { id, name, bot, net, wins, losses }, giữ cả người đã rời bàn
    this.history = [];     // [{ n, game, banker, deltas: { id: số tiền } }]
  }

  get rules() { return GAMES[this.game]; }
  get banker() { return this.players.find((p) => p.id === this.bankerId); }
  get active() { return this.players.filter((p) => p.inRound); }

  // ---------- người chơi ----------
  add({ name, ws = null, bot = false, look = 0 }) {
    if (this.players.length >= MAX_PLAYERS) return null;
    const used = new Set(this.players.map((p) => p.look));
    if (used.has(look)) look = [...Array(MAX_PLAYERS).keys()].find((i) => !used.has(i));
    const p = {
      id: randomUUID().slice(0, 8), token: randomUUID(), name, ws, bot, look,
      left: false, graceTimer: null, ...this.blank(),
    };
    this.players.push(p);
    this.broadcast();
    this.sendBook(p);
    return p;
  }

  blank() {
    return { bet: 0, cards: null, inRound: false, shown: false, done: false, checked: false, against: null, delta: 0 };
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
  }

  disconnect(p, ws) {
    if (p.ws !== ws || p.left) return;
    p.ws = null;
    p.graceTimer = setTimeout(() => this.leave(p), this.times.grace);
    this.broadcast();
    this.checkProgress();
  }

  leave(p) {
    if (p.left) return;
    p.left = true;
    p.ws = null;
    clearTimeout(p.graceTimer);
    // Đã chia bài thì giữ bài lại để tính tiền cho công bằng, hết ván mới xoá.
    if (!(p.inRound && (DEALT.includes(this.phase) || this.phase === 'result'))) this.players = this.players.filter((q) => q !== p);
    if (!this.players.some((q) => !q.bot && !q.left)) return this.destroy();

    if (this.phase === 'peek' && p.inRound) p.shown = true;
    else if (this.phase === 'play' && p.inRound && p.id !== this.bankerId) this.autoPlay(p);
    else if (this.phase === 'dealer' && p.id === this.bankerId) return this.autoDealer();
    else if (this.phase === 'betting') {
      const active = this.active;
      if (active.length < 2) this.toWaiting();
      else if (this.bankerId === p.id) {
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
  setPhase(phase, next) {
    clearTimeout(this.timer);
    this.clearBots();
    this.phase = phase;
    const ms = this.times[PHASE_TIME[phase]] || 0;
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
    this.players = this.players.filter((p) => !p.left);
    for (const p of this.players) Object.assign(p, this.blank());
  }

  setGame(game) {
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
    const ready = this.players.filter((p) => p.bot || p.ws);
    if (ready.length < 2 || ready.every((p) => p.bot)) return this.broadcast();

    this.round++;
    for (const p of ready) p.inRound = true;
    if (!ready.some((p) => p.id === this.bankerId)) this.bankerId = ready[randomInt(ready.length)].id;

    this.setPhase('betting', () => this.deal());
    for (const p of ready.filter((q) => q.bot)) {
      this.later(this.times.botBet, () => this.bet(p, NOTES[randomInt(4)]));
    }
    this.broadcast();
  }

  bet(p, amount) {
    if (this.phase !== 'betting' || !p.inRound || p.id === this.bankerId || p.bet || !validBet(amount)) return;
    p.bet = amount;
    this.broadcast();
    this.checkProgress();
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
      this.notice('Chưa ai đặt cược, bấm Bắt đầu khi sẵn sàng');
      return this.broadcast();
    }
    this.deck = [...this.rules.deck];
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
    for (const p of this.active) p.cards = this.deck.splice(0, this.rules.deal);

    if (this.game === 'bacay') {
      this.setPhase('peek', () => this.finish());
      for (const p of this.active) if (p.bot) this.later(this.times.botShow, () => this.show(p));
    } else {
      // Cái có xì dách/xì bàng: ngửa bài tính tiền ngay.
      if (this.hand(this.banker).special) return this.finish();
      for (const p of this.active) {
        if (p.id !== this.bankerId && this.hand(p).special) {
          p.done = true;
          this.check(p);
        }
      }
      this.setPhase('play', () => this.endPlay());
      for (const p of this.active) if (p.bot && !p.done && p.id !== this.bankerId) this.botPlay(p);
    }
    this.broadcast();
    this.checkProgress();
  }

  // ---------- 3 cây ----------
  show(p) {
    if (this.phase !== 'peek' || !p.inRound || p.shown) return;
    p.shown = true;
    this.broadcast();
    this.checkProgress();
  }

  // ---------- xì dách ----------
  hand(p) { return this.rules.evaluate(p.cards); }

  draw(p) {
    p.cards.push(this.deck.pop());
    const h = this.hand(p);
    return h.bust || p.cards.length === MAX_CARDS;
  }

  hit(p) {
    if (!p.inRound) return;
    if (this.phase === 'play' && p.id !== this.bankerId && !p.done) {
      if (this.draw(p) || this.hand(p).points === 21) p.done = true;
    } else if (this.phase === 'dealer' && p.id === this.bankerId) {
      if (this.draw(p)) return this.finish();
    } else return;
    this.broadcast();
    this.checkProgress();
  }

  stand(p) {
    if (this.phase === 'play' && p.inRound && p.id !== this.bankerId && !p.done && this.hand(p).points >= PLAYER_MIN) {
      p.done = true;
      this.broadcast();
      this.checkProgress();
    } else if (this.phase === 'dealer' && p.id === this.bankerId && this.hand(p).points >= DEALER_MIN) {
      this.finish();
    }
  }

  /** Cái xét riêng một nhà bằng bài đang có, sau đó vẫn được rút tiếp. */
  checkOne(p, targetId) {
    if (this.phase !== 'dealer' || p.id !== this.bankerId || this.hand(p).points < DEALER_MIN) return;
    const target = this.active.find((q) => q.id === targetId && q !== p && !q.checked);
    if (!target) return;
    this.check(target);
    target.against = this.hand(p).label;
    if (this.active.every((q) => q === p || q.checked)) return this.finish();
    this.broadcast();
  }

  check(p) {
    p.checked = p.shown = true;
    p.delta = p.bet * this.rules.duel(p.cards, this.banker.cards);
  }

  autoPlay(p) {
    while (!p.done) p.done = this.hand(p).points >= PLAYER_MIN || this.draw(p);
  }

  endPlay() {
    for (const p of this.active) if (p.id !== this.bankerId) this.autoPlay(p);
    if (this.active.every((p) => p.checked || p.id === this.bankerId)) return this.finish();
    this.setPhase('dealer', () => this.autoDealer());
    if (this.banker.left) return this.autoDealer();
    if (this.banker.bot) this.botDeal();
    this.broadcast();
  }

  autoDealer() {
    while (this.hand(this.banker).points < DEALER_MIN && !this.draw(this.banker));
    this.finish();
  }

  botPlay(p) {
    this.later(this.times.botAct, () => {
      if (p.done) return;
      if (this.hand(p).points < PLAYER_MIN) this.hit(p); else this.stand(p);
      if (this.phase === 'play' && !p.done) this.botPlay(p);
    });
  }

  botDeal() {
    this.later(this.times.botAct, () => {
      if (this.hand(this.banker).points >= DEALER_MIN + 1) return this.finish();
      this.hit(this.banker);
      if (this.phase === 'dealer') this.botDeal();
    });
  }

  /** Mọi người đã làm xong thì không cần đợi hết giờ. */
  checkProgress() {
    const active = this.active;
    const away = (p) => !p.bot && !p.ws;
    const isBanker = (p) => p.id === this.bankerId;
    if (this.phase === 'betting') {
      if (active.every((p) => p.bet || isBanker(p) || away(p))) this.deal();
    } else if (this.phase === 'peek') {
      if (active.every((p) => p.shown || away(p))) this.finish();
    } else if (this.phase === 'play') {
      if (active.every((p) => p.done || isBanker(p) || away(p))) this.endPlay();
    }
  }

  finish() {
    const active = this.active;
    const banker = this.banker;
    let bank = 0;
    for (const p of active) {
      if (p === banker) continue;
      if (!p.checked) this.check(p);
      bank -= p.delta;
    }
    banker.shown = true;
    banker.delta = bank;
    this.record(active);
    this.nextBankerId = nextBanker(this.game, this.bankerId, active);
    this.setPhase('result', () => {
      this.bankerId = this.nextBankerId;
      this.newRound();
    });
    this.broadcast();
    this.sendBook();
  }

  // ---------- sổ ----------
  record(active) {
    const deltas = {};
    for (const p of active) {
      const row = this.book.get(p.id) || { id: p.id, name: p.name, bot: p.bot, net: 0, wins: 0, losses: 0 };
      row.net += p.delta;
      if (p.delta > 0) row.wins++;
      if (p.delta < 0) row.losses++;
      this.book.set(p.id, row);
      deltas[p.id] = p.delta;
    }
    this.history.push({ n: this.round, game: this.game, banker: this.bankerId, deltas });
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

  // ---------- gửi dữ liệu ----------
  send(p, msg) {
    if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(msg));
  }

  notice(text) {
    for (const p of this.players) this.send(p, { t: 'notice', text });
  }

  chat(from, text) {
    for (const p of this.players) this.send(p, { t: 'chat', id: from.id, name: from.name, text });
  }

  /** Mỗi người chỉ nhận bài của mình và bài đã ngửa: không thể soi bài qua devtools. */
  viewFor(me) {
    return {
      t: 'state', code: this.code, game: this.game, nextGame: this.nextGame, phase: this.phase, round: this.round,
      left: Math.max(0, this.deadline - Date.now()), total: this.times[PHASE_TIME[this.phase]] || 0,
      bankerId: this.bankerId, nextBankerId: this.phase === 'result' ? this.nextBankerId : null,
      hostId: this.host?.id, me: me.id,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, bot: p.bot, look: p.look, bet: p.bet, net: this.book.get(p.id)?.net ?? 0,
        inRound: p.inRound, shown: p.shown, done: p.done, checked: p.checked, against: p.against,
        delta: p.delta, left: p.left, online: p.bot || !!p.ws, count: p.cards?.length ?? 0,
        cards: p.cards && (p.shown || p === me) ? p.cards : null,
        label: p.cards && p.shown ? this.hand(p).label : null,
      })),
    };
  }

  broadcast() {
    for (const p of this.players) this.send(p, this.viewFor(p));
  }
}

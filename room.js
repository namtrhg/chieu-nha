import { randomInt, randomUUID } from 'node:crypto';
import { GAMES, NOTES, STAKES, validBet, nextBanker, canCheck, isFull, PLAYER_MIN, DEALER_MIN, MAX_CARDS, MAX_DOORS, MAX_PLAYERS } from './shared/rules.js';
import { botBets, outcome, payout, readDice, total as sumBets, validBets } from './shared/baucua.js';
import { TienLen, dealSize, suggest } from './shared/tienlen.js';
import { CELLS, GROUPS, TyPhu, botMove } from './shared/typhu.js';
import { Race, COUNTDOWN_TICKS, RACE_TICKS } from './shared/race/race.js';
import { botKeys, newBrain } from './shared/race/bot.js';
import { MAPS, randomMap } from './shared/race/maps.js';
import { GpRace, GP_COUNTDOWN, GP_TICKS } from './shared/gp/race.js';
import { gpBotKeys, newDriver } from './shared/gp/bot.js';
import { CIRCUITS, randomCircuit } from './shared/gp/track.js';
import { CELL, EMOTES, GANG, HEAT, BRIBE, THUG, KICK_REACH, MASKS, PANDA, SEAT_R, SMOKE, SPICE, SPICE_START, TABLE_FAR, WALK_FAR, WALK_NEAR, ZAP_REACH, botLine, facesAt, kindly, mcLine, pandaHit, pandaResult, punished, seatAngle, smelly, throwsAt, walkAngle, penClamp, penPoint } from './shared/fun.js';

const HISTORY = 200;
// Tên máy kèm ngoại hình tương ứng trong public/avatars.js
const BOTS = [['Cô Tấm', 2], ['Chú Cuội', 1], ['Bà Tám', 0], ['Anh Tèo', 3], ['Thị Nở', 4], ['Bác Ba Phi', 5], ['Cậu Vàng', 6], ['Chị Dậu', 7],
  ['Chí Phèo', 8], ['Lão Hạc', 9], ['Xuân Tóc Đỏ', 10], ['Thằng Bờm', 11]];

export const DEFAULT_TIMES = {
  bet: 25000, peek: 30000, play: 35000, dealer: 40000, turn: 25000, shake: 12000, result: 9000,
  door: 15000, // xì dách: thêm giờ cho mỗi cửa từ cửa thứ hai
  check: 5000, // xì dách: thêm giờ cho cái với mỗi người phải xét từ người thứ hai
  deal: 2500,  // tiến lên: chờ chia xong mới tính giờ
  tumble: 900, hop: 170, // cờ tỉ phú: chờ xúc xắc lăn xong, rồi quân nhảy từng ô, mới tính giờ
  grace: 30000, // rớt mạng: giữ ghế chừng này rồi mới gỡ, sau đó vẫn quay lại được (xem back)
  bye: 5000,    // đóng hẳn tab: gỡ nhanh, chỉ chừa đủ lúc tải lại trang
  keep: 300000, // cả bàn cùng rớt (chủ bàn khoá máy, sang Zalo gửi link): giữ bàn chừng này
  botBet: [800, 3000], botShow: [5000, 12000], botAct: [1200, 2600], botFun: [900, 2200],
  gossip: 4000, // hết ván: gấu trúc và MC xong rồi máy mới bàn tán, khỏi che nhau
  undo: 3000,   // cả bàn đặt xong: chờ chừng này mới chia, để ai lỡ tay còn đổi cược
  rebet: 10000, // đổi cược sát giờ: lần đầu được ít nhất chừng này để đặt lại
  toss: 800, // mỗi người ném cách nhau ít nhất chừng này
  heat: 20000, // đếm số món mỗi người ném trong chừng này, quá HEAT.max là bị bắt
  jail: 20000, // bàn không đủ người để mở ván thì ngồi chuồng chừng này rồi thả
  gang: 5000, gangRest: 8000, // ném hội đồng: đủ người trong chừng này thì tính; một người nghỉ chừng này mới bị lần nữa
  jump: 400,   // hai lần nhảy cách nhau ít nhất chừng này
  kick: 900,   // hai cú đá của một người cách nhau ít nhất chừng này
  zap: 2500,   // súng điện sạc lại chừng này
  spirit: .15, // 3 cây, xì dách: tỉ lệ ván có người được "thần bài nhập" (chỉ để diễn lúc lật bài)
  emote: 2500, // mỗi người làm động tác cách nhau ít nhất chừng này
  face: 1500,  // bị ném tới tấp: giữ một mặt gấu trúc ít nhất chừng này cho kịp đọc
  tick: 50, countdown: COUNTDOWN_TICKS, raceTicks: RACE_TICKS, // Chaos Race: 20 tick mỗi giây
  gpCountdown: GP_COUNTDOWN, gpTicks: GP_TICKS, // Đua Công Thức
  finished: 2500, podium: 30000, // đua xong: treo chữ HẾT GIỜ, rồi bảng kết quả chừng này
};
// Hai trò đua chạy chung một đường ống phòng; khác nhau ở luật, đường và máy đua
const RACES = {
  chaos: { make: (list, o) => new Race(list, o), maps: MAPS, pick: (id) => MAPS[id], random: randomMap, brain: newBrain, drive: botKeys, countdown: 'countdown', ticks: 'raceTicks' },
  congthuc: { make: (list, o) => new GpRace(list, o), maps: CIRCUITS, pick: (id) => id, random: randomCircuit, brain: newDriver, drive: gpBotKeys, countdown: 'gpCountdown', ticks: 'gpTicks' },
};
const PHASE_TIME = { betting: 'bet', peek: 'peek', play: 'play', dealer: 'dealer', turn: 'turn', shake: 'shake', roll: 'turn', buy: 'turn', finished: 'finished', result: 'result' };
const DEALT = ['peek', 'play', 'dealer', 'turn', 'shake', 'roll', 'buy'];
const TYPHU_MOVES = ['roll', 'buy', 'skip', 'build', 'bail'];

export class Room {
  constructor(code, { game, isPublic, times, onEmpty }) {
    if (!Object.hasOwn(GAMES, game)) game = 'bacay';
    Object.assign(this, { code, game, nextGame: game, isPublic, times, onEmpty });
    this.players = [];
    this.phase = 'waiting'; // waiting → betting → (3 cây: peek | xì dách: play → dealer | tiến lên: turn | bầu cua: shake) → result
    this.round = 0;
    this.bankerId = null;
    this.stake = this.nextStake = STAKES[0]; // trò không có cái: mức cược chung
    this.spice = SPICE_START; // mức đùa
    this.dice = null;             // bầu cua: ba mặt vừa ra
    this.tl = null;
    this.cty = null;              // cờ tỉ phú đang chơi
    this.ctyNews = [];
    this.lastWinner = null;
    this.race = null;             // ván Chaos Race đang chạy
    this.raceTimer = null;
    this.raceResults = null;
    this.mapChoice = 'random';    // đường đua chủ bàn chọn; 'random' là mỗi ván một đường khác
    this.lastMap = null;
    this.scores = new Map();      // điểm đua cộng dồn của phòng, không dính gì tới sổ tiền
    this.deadline = 0;
    this.total = 0;
    this.freeAt = 0;  // bàn đang chờ: lúc thả người trong chuồng
    this.stuck = false; // bàn dừng vì có người ngồi chuồng: thả xong thì tự mở ván
    this.soon = null; // sắp chia bài: giữ { deadline, total } của giờ đặt cược để trả lại nếu có người đổi
    this.timer = null;
    this.botTimers = new Set();
    this.funTimers = new Set();
    this.deck = [];
    this.faces = {}; // tâm trạng -> mặt gấu trúc vừa dùng
    this.gone = new Map(); // người bị gỡ vì mất kết nối: token -> { id, token, name, look }, để nhận lại đúng sổ
    this.book = new Map(); // sổ: id -> { id, name, bot, net, wins, losses }, giữ cả người đã rời bàn
    this.mugs = []; this.arrests = new Map(); // sổ đen, và mỗi người đã vào chuồng mấy lần
    this.history = [];     // [{ n, game, banker, deltas: { id: số tiền } }]
  }

  get rules() { return GAMES[this.game]; }
  get racing() { return !!this.rules.race && ['countdown', 'racing', 'finished'].includes(this.phase); }
  get banker() { return this.players.find((p) => p.id === this.bankerId); }
  get active() { return this.players.filter((p) => p.inRound); }

  // ---------- lưới đỡ ----------
  /** Bàn nào gặp lỗi thì chỉ bàn đó đóng. Để lỗi lọt ra ngoài là cả máy chủ sập, mọi bàn cùng mất sổ. */
  guard(fn) {
    try { return fn(); } catch (e) { this.crash(e); }
  }

  /** Mọi hẹn giờ của bàn đều phải đi qua đây: lỗi trong setTimeout trần không ai đỡ. */
  after(ms, fn) { return setTimeout(() => this.guard(fn), ms); }

  crash(e) {
    console.error(`Bàn ${this.code} gặp lỗi, phải đóng:`, e);
    for (const p of this.players) this.send(p, { t: 'error', text: 'Bàn này gặp lỗi nên phải đóng. Tạo bàn mới để chơi tiếp nhé.', gone: true });
    this.destroy();
  }

  // ---------- người chơi ----------
  add({ name, ws = null, bot = false, look = 0, id = randomUUID().slice(0, 8), token = randomUUID(), jail = 0 }) {
    if (this.players.length >= MAX_PLAYERS) return null;
    const used = new Set(this.players.map((p) => p.look));
    if (used.has(look)) look = [...Array(MAX_PLAYERS).keys()].find((i) => !used.has(i));
    const p = {
      id, token, name, ws, bot, look,
      left: false, graceTimer: null, lostAt: 0, sat: 0, place: 9, tossed: 0, throws: [], wanted: false, jail, ready: false, smoke: false, smoked: 0, car: false, rode: 0, pelted: [], ganged: 0, emoted: 0, jumped: 0, kicked: 0, zapped: 0, faced: 0, crime: null, punish: null, mask: null, hat: false, hold: null, walk: null, pen: null, ...this.blank(),
    };
    this.players.push(p);
    this.broadcast();
    this.sendBook(p);
    return p;
  }

  blank() {
    // hands: các tay bài đang giữ; xì dách đặt nhiều cửa thì có nhiều tay
    return { bet: 0, bets: null, doors: 1, redone: false, hands: null, inRound: false, delta: 0 };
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
    this.race?.rejoin(p.id);
    this.broadcast();
    this.sendBook(p);
    if (!old) this.panda([[p.id, 've']]);
  }

  disconnect(p, ws, closed = false) {
    if (p.ws !== ws || p.left) return;
    p.ws = null;
    p.lostAt = Date.now();
    this.race?.drop(p.id);
    this.expire(p, closed ? this.times.bye : this.times.grace);
    this.broadcast();
    this.panda([[p.id, 'lag']]);
    this.checkProgress();
  }

  /** Hết hạn thì gỡ người mất kết nối; không còn ai kết nối thì gỡ là mất bàn, nên chờ lâu hơn. */
  expire(p, ms) {
    p.graceTimer = this.after(ms, () => {
      if (!this.players.some((q) => q.ws) && Date.now() - p.lostAt < this.times.keep) return this.expire(p, ms);
      this.gone.set(p.token, { id: p.id, token: p.token, name: p.name, look: p.look, jail: p.jail });
      if (this.gone.size > 50) this.gone.delete(this.gone.keys().next().value);
      this.leave(p);
    });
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
    this.race?.leave(p.id);
    // Đã chia bài thì giữ bài lại để tính tiền cho công bằng, hết ván mới xoá.
    if (!(p.inRound && (DEALT.includes(this.phase) || this.phase === 'result'))) this.players = this.players.filter((q) => q !== p);
    if (!this.players.some((q) => !q.bot && !q.left)) return this.destroy();
    this.notice(`${p.name} rời bàn`, 'getout');

    if (this.phase === 'peek' && p.inRound) p.hands[0].shown = true;
    else if (this.phase === 'play' && p.inRound && p.id !== this.bankerId) this.autoPlay(p);
    else if (this.phase === 'dealer' && p.id === this.bankerId) return this.autoDealer();
    else if (this.phase === 'shake' && p.id === this.bankerId) return this.openBowl();
    else if ((this.phase === 'roll' || this.phase === 'buy') && p.inRound) {
      const turn = this.cty.turn;
      this.cty.quit(p.id);
      if (this.cty.over || turn === p.id) return this.ctyStep();
    }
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
    this.stopRace();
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
    if (ms) this.timer = this.after(ms, next);
  }

  clearBots() {
    this.botTimers.forEach(clearTimeout);
    this.botTimers.clear();
  }

  later([min, max], fn) {
    const t = this.after(randomInt(min, max + 1), () => { this.botTimers.delete(t); fn(); });
    this.botTimers.add(t);
  }

  toWaiting() {
    this.setPhase('waiting');
    this.stopRace();
    this.race = this.raceResults = null;
    this.game = this.nextGame;
    this.stake = this.nextStake;
    this.tl = this.dice = this.cty = this.spirit = null;
    this.ctyNews = [];
    if (!this.rules.role) this.bankerId = null;
    this.players = this.players.filter((p) => !p.left);
    for (const p of this.players) Object.assign(p, this.blank());
    this.stuck = false;
    this.parole();
  }

  setSpice(level) {
    if (!Number.isInteger(level) || !SPICE[level] || level === this.spice) return;
    this.spice = level;
    for (const p of this.players) if (!throwsAt(level).includes(p.hold)) p.hold = null; // khỏi cầm món vượt mức trên tay
    this.notice(`Mức đùa của bàn giờ là ${SPICE[level].name}`);
    this.broadcast();
  }

  setGame(game) {
    if (typeof game !== 'string') return;
    if (!Object.hasOwn(GAMES, game)) return;
    this.nextGame = game;
    if (this.phase === 'waiting') this.game = game;
    this.broadcast();
  }

  start() {
    if (this.phase === 'waiting' || (this.phase === 'result' && this.rules.race)) this.newRound(); // đua xong bấm Chơi lại là chạy luôn
  }

  newRound() {
    this.toWaiting();
    for (const p of this.players) if (p.wanted) this.arrest(p);
    this.free((p) => p.jail <= this.round); // đã nghỉ đủ ván
    let ready = this.players.filter((p) => p.bot || (p.ws && !p.walk && !p.jail)); // đang đi dạo thì cứ đi, tự về ghế mới vào ván
    if (ready.length < 2 || ready.every((p) => p.bot)) {
      this.stuck = this.players.some((p) => p.jail);
      return this.broadcast();
    }

    this.round++;
    if (this.rules.seats) ready = this.pickSeats(ready);
    for (const p of ready) { p.inRound = true; p.sat = this.round; }
    if (this.rules.race) return this.startRace(ready);
    if (this.rules.role && !ready.some((p) => p.id === this.bankerId)) this.bankerId = ready[randomInt(ready.length)].id;

    this.setPhase('betting', () => this.deal());
    for (const p of ready.filter((q) => q.bot)) {
      this.later(this.times.botBet, () => {
        if (this.rules.dice) this.betFaces(p, botBets(randomInt));
        else this.bet(p, this.rules.role ? NOTES[randomInt(4)] : this.stake, randomInt(3) ? 1 : 2);
      });
    }
    this.broadcast();
  }

  bet(p, amount, doors = 1) {
    if (this.rules.dice || this.phase !== 'betting' || !p.inRound || p.id === this.bankerId || p.bet || !validBet(amount)) return;
    if (!this.rules.role && amount !== this.stake) return;
    p.bet = amount;
    if (this.game === 'xidach' && Number.isInteger(doors)) p.doors = Math.min(MAX_DOORS, Math.max(1, doors));
    this.broadcast();
    this.checkProgress();
  }

  /** Bầu cua: đặt một lượt cả sáu cửa. */
  betFaces(p, bets) {
    if (!this.rules.dice || this.phase !== 'betting' || !p.inRound || p.id === this.bankerId || p.bet || !validBets(bets)) return;
    p.bets = [...bets];
    p.bet = sumBets(bets);
    this.broadcast();
    this.checkProgress();
  }

  /** Đổi cược: rút lại tiền đã đặt khi chưa chia bài. Tiến lên có mức chung nên không cần. */
  unbet(p) {
    if (this.phase !== 'betting' || !this.rules.role || !p.inRound || p.id === this.bankerId || !p.bet) return;
    const now = Date.now(), was = this.soon || this;
    const left = Math.max(was.deadline - now, p.redone ? 0 : this.times.rebet); // chỉ thêm giờ một lần, khỏi câu giờ
    Object.assign(p, { bet: 0, bets: null, doors: 1, redone: true });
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
    this.timer = this.after(ms, () => this.deal());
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
      this.stuck = this.players.some((p) => p.jail);
      this.notice(this.rules.role ? 'Chưa ai đặt cược, bấm Bắt đầu khi sẵn sàng' : 'Chưa đủ người vào ván, bấm Bắt đầu khi sẵn sàng');
      return this.broadcast();
    }
    if (this.rules.dice || this.rules.board) {
      for (const p of this.active) p.hands = [{ cards: [], shown: false, done: true, checked: false, against: null, delta: 0, label: '' }];
      return this.rules.dice ? this.startShake() : this.startTyPhu();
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
    // Chọn sau khi chia xong và không nhìn bài: ai được nhập cũng không đổi được bài hay tỉ lệ thắng
    const lucky = this.active;
    this.spirit = Math.random() < this.times.spirit ? lucky[Math.floor(Math.random() * lucky.length)].id : null;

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

  draw(hand) { hand.cards.push(this.deck.pop()); }

  /**
   * Rút một lá. Quắc hay đúng 21 cũng không tự úp giùm: bài úp ngay sau khi rút là cả bàn biết liền,
   * nên phải chờ chủ bài tự bấm như mọi lần khác. Cái quắc hay đủ 5 lá thì vẫn mở bài từng người.
   */
  hit(p, k = 0) {
    const hand = Number.isInteger(k) && p.inRound && p.hands?.[k];
    const turn = p.id === this.bankerId ? this.phase === 'dealer' : this.phase === 'play' && !hand?.done;
    if (!hand || !turn || isFull(hand.cards)) return;
    this.draw(hand);
    this.broadcast();
  }

  /** Úp bài: đủ tuổi thì dằn, hết được rút thì cũng úp y như vậy. */
  stand(p, k = 0) {
    const hand = Number.isInteger(k) && p.inRound && p.hands?.[k];
    if (this.phase !== 'play' || p.id === this.bankerId || !hand || hand.done || this.mustDraw(hand)) return;
    hand.done = true;
    this.broadcast();
    this.checkProgress();
  }

  mustDraw(hand) { return this.eval(hand).points < PLAYER_MIN && !isFull(hand.cards); }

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
    for (const h of p.hands) {
      while (!h.done && this.mustDraw(h)) this.draw(h);
      h.done = true;
    }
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
      if (this.mustDraw(p.hands[k])) this.hit(p, k); else this.stand(p, k);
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

  // ---------- cờ tỉ phú ----------
  startTyPhu() {
    this.cty = new TyPhu(this.active.map((p) => p.id), randomInt);
    this.ctyStep(this.times.deal || 0);
  }

  /** Sau mỗi nước: kể chuyện vừa xảy ra, rồi hẹn giờ cho người tới lượt. extra: chờ máy khách diễn xong. */
  ctyStep(extra = 0) {
    const cty = this.cty;
    this.ctyTell();
    if (cty.over) return this.finishTyPhu();
    const p = this.players.find((q) => q.id === cty.turn);
    this.setPhase(cty.step, () => this.ctyAuto(p), extra);
    if (p.bot || p.left) this.later(this.times.botAct.map((ms) => ms + extra), () => this.ctyAuto(p));
    this.broadcast();
    this.checkProgress();
  }

  ctyTell() {
    const news = this.cty.news.splice(0);
    if (!news.length) return;
    this.ctyNews = news;
    const who = (id) => this.players.find((q) => q.id === id)?.name ?? 'Có người';
    for (const n of news) {
      if (n.kind === 'bust') {
        this.notice(`${who(n.id)} phá sản, bán cả dép!`, 'trombone', { say: true, late: true });
        this.panda([[n.id, 'chay']], true);
      } else if (n.kind === 'group') {
        this.notice(`${who(n.id)} gom trọn ${GROUPS[CELLS[n.cell].group].name}`, 'cheer', { late: true });
        this.panda([[n.id, 'dam']], true);
      } else if (n.kind === 'ward' || n.kind === 'triple') {
        this.notice(`${who(n.id)} bị du côn tóm`, 'netpo', { late: true });
      } else if (n.kind === 'rent' && n.amount >= 200) {
        this.notice(`${who(n.id)} đóng cho ${who(n.to)} ${n.amount} xu!`, 'omg', { late: true });
        this.panda([[n.id, 'thua']], true);
      }
    }
  }

  ctyDo(p, a, cell) {
    const cty = this.cty;
    if ((this.phase !== 'roll' && this.phase !== 'buy') || !TYPHU_MOVES.includes(a) || (a === 'build' && !Number.isInteger(cell))) return;
    const moves = cty.moves;
    if (!cty[a](p.id, cell)) return;
    const steps = cty.path?.via.length || 0;
    this.ctyStep(cty.moves === moves ? 0 : (this.times.tumble || 0) + (this.times.hop || 0) * steps);
  }

  /** Máy tự tính nước; người hết giờ thì tự gieo, còn đang hỏi mua thì thôi (không tiêu tiền thay ai). */
  ctyAuto(p) {
    if (!this.cty || this.cty.turn !== p.id) return;
    const m = p.bot ? botMove(this.cty) : { a: this.phase === 'buy' ? 'skip' : 'roll' };
    this.ctyDo(p, m.a, m.cell);
  }

  /** Người đứng đầu ăn mức cược của từng người còn lại. */
  finishTyPhu() {
    const cty = this.cty, ranks = cty.ranks(), winner = ranks[0];
    for (const p of this.active) {
      p.delta = p.id === winner ? p.bet * (this.active.length - 1) : -p.bet;
      p.place = ranks.indexOf(p.id);
      Object.assign(p.hands[0], { shown: true, delta: p.delta, label: cty.alive(p.id) ? `Gia tài ${cty.worth(p.id)} xu` : 'Phá sản' });
    }
    this.lastWinner = winner;
    this.settle(() => this.newRound());
  }

  // ---------- bầu cua ----------
  /** Úp bát xong chờ cái mở. Xúc xắc chỉ gieo lúc mở, nên chưa mở thì không ai xem lén được. */
  startShake() {
    this.setPhase('shake', () => this.openBowl());
    if (this.banker.bot || this.banker.left) this.later(this.times.botAct.map((ms) => ms + this.times.door), () => this.openBowl());
    this.broadcast();
    this.checkProgress();
  }

  open(p) { if (this.phase === 'shake' && p.id === this.bankerId) this.openBowl(); }

  openBowl() {
    if (this.phase !== 'shake') return;
    this.dice = Array.from({ length: 3 }, () => randomInt(6));
    const banker = this.banker;
    for (const p of this.active) {
      if (p === banker) continue;
      p.delta = payout(p.bets, this.dice);
      banker.delta -= p.delta;
      Object.assign(p.hands[0], { shown: true, delta: p.delta, label: outcome(p.bets, this.dice) });
    }
    Object.assign(banker.hands[0], { shown: true, delta: banker.delta, label: readDice(this.dice) });
    // Chuyền cái cho người ngồi kế, ai cũng được lắc
    const ring = this.active.filter((p) => !p.left || p === banker);
    this.nextBankerId = ring[(ring.indexOf(banker) + 1) % ring.length].id;
    this.settle(() => {
      this.bankerId = this.nextBankerId;
      this.newRound();
    });
    if (new Set(this.dice).size === 1) this.notice(`${readDice(this.dice)}! Ba con y chang nhau!`, 'omg', { late: true });
  }

  // ---------- chaos race ----------
  /** Chủ bàn chọn đường đua cho ván sau. */
  setMap(id) {
    if (!this.rules.race || this.phase !== 'waiting' || id === this.mapChoice) return;
    if (id !== 'random' && !(typeof id === 'string' && Object.hasOwn(RACES[this.game].maps, id))) return;
    this.mapChoice = id;
    this.broadcast();
  }

  startRace(ready) {
    for (const p of ready) Object.assign(p, { ready: false, hold: null, car: false, smoke: false, hands: [] });
    const kind = RACES[this.game];
    const id = Object.hasOwn(kind.maps, this.mapChoice) ? this.mapChoice : kind.random(this.lastMap);
    this.lastMap = id;
    const countdown = this.times[kind.countdown], ticks = this.times[kind.ticks];
    const race = this.race = kind.make(ready.map((p) => ({ id: p.id, name: p.name, look: p.look, bot: p.bot })), { countdown, ticks, map: kind.pick(id) });
    const brains = new Map(ready.filter((p) => p.bot).map((p) => [p.id, kind.brain()]));
    this.setPhase('countdown');
    this.clock(countdown * this.times.tick);
    this.broadcast();
    this.sendRace();

    // bù theo đồng hồ thật để 90 giây đúng là 90 giây; máy nghẽn lâu thì bỏ qua chứ không chạy bù ào ạt
    let from = Date.now(), done = 0;
    this.raceTimer = setInterval(() => this.guard(() => {
      let due = Math.floor((Date.now() - from) / this.times.tick) - done;
      if (due > 5) { from += (due - 5) * this.times.tick; due = 5; }
      for (; due > 0 && this.race === race && !race.over; due--, done++) this.raceTick(race, brains);
    }), this.times.tick);
  }

  raceTick(race, brains) {
    const kind = RACES[this.game];
    for (const [id, brain] of brains) {
      const me = race.racers.get(id);
      if (!me.left) race.input(id, { s: ++brain.seq, ...kind.drive(race, me, brain) });
    }
    const seen = race.events.length;
    race.tick();
    // máy phá được ai thì thỉnh thoảng lêu lêu cho tức
    for (const [type, id, , , by] of race.events.slice(seen)) {
      if (by === id || !brains.has(by) || !['ram', 'blasted', 'slip'].includes(type)) continue;
      const bot = this.players.find((p) => p.id === by);
      if (bot && randomInt(100) < 35) this.forFun(bot, () => this.emote(bot, 'leu'));
    }
    if (this.phase === 'countdown' && race.n >= 0) {
      this.setPhase('racing');
      this.clock(this.times[kind.ticks] * this.times.tick);
      this.broadcast();
    }
    if (race.over) {
      this.stopRace();
      this.sendRace();
      this.setPhase('finished', () => this.showRace());
      return this.broadcast();
    }
    if (race.n % 3) this.sendRace(); // khoảng 13 ảnh chụp mỗi giây
  }

  clock(ms) {
    this.total = ms;
    this.deadline = Date.now() + ms;
  }

  stopRace() {
    clearInterval(this.raceTimer);
    this.raceTimer = null;
  }

  /** Ảnh chụp sân đua: phần chung dựng một lần, mỗi người thêm phần riêng của mình. */
  sendRace() {
    const shared = JSON.stringify(this.race.snapshot()).slice(0, -1);
    for (const p of this.players) {
      if (p.ws?.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(`${shared},"me":${JSON.stringify(this.race.own(p.id))}}`);
    }
  }

  showRace() {
    if (!this.race) return;
    const results = this.race.results();
    for (const row of results.rows) {
      this.scores.set(row.id, (this.scores.get(row.id) ?? 0) + row.points);
      row.total = this.scores.get(row.id);
    }
    this.raceResults = results;
    this.setPhase('result', () => { this.toWaiting(); this.broadcast(); }, this.times.podium - this.times.result);
    this.broadcast();
  }

  /** Chủ bàn cho cả phòng về sảnh, khỏi chờ bảng kết quả hết giờ. */
  toLobby() {
    if (!this.rules.race || this.phase !== 'result') return;
    this.toWaiting();
    this.broadcast();
  }

  setReady(p, on) {
    if (this.phase !== 'waiting' || !this.rules.race || typeof on !== 'boolean' || p.ready === on) return;
    p.ready = on;
    this.broadcast();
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
    } else if (this.phase === 'roll' || this.phase === 'buy') {
      const p = this.players.find((q) => q.id === this.cty.turn);
      const cty = this.cty, moves = cty.moves, phase = this.phase;
      const wait = Math.round(this.times.turn / 4);
      if (away(p)) this.later([wait, wait], () => { if (this.cty === cty && cty.moves === moves && this.phase === phase && away(p)) this.ctyAuto(p); });
    } else if (this.phase === 'shake') {
      if (away(this.banker)) this.later([this.times.shake / 4, this.times.shake / 4], () => { if (away(this.banker)) this.openBowl(); });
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
    const t = this.after(this.times.gossip, () => { this.funTimers.delete(t); if (this.phase === 'result') { this.botGossip(); for (const p of this.players) if (p.wanted) this.arrest(p); } });
    this.funTimers.add(t);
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
    const all = facesAt(mood, this.spice);
    const k = this.faces[mood] = ((this.faces[mood] ?? randomInt(all.length)) + 1) % all.length;
    return all[k].slice(0, 2);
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
    if (!q || q === p || !throwsAt(this.spice).includes(item) || Date.now() - p.tossed < this.times.toss) return;
    p.tossed = Date.now();
    if (p.jail || p.wanted) return this.send(p, { t: 'notice', text: p.jail ? 'Đang ngồi chuồng thì khỏi ném nhé' : 'Du côn đang canh bạn, thôi ném đi' });
    const panda = this.react(q, pandaHit(item));
    for (const x of this.players) this.send(x, { t: 'throw', from: p.id, to: q.id, item, panda });
    this.gang(p, q, item);
    if (!p.bot) this.heat(p);
    if (!q.bot || p.bot) return; // máy không đánh nhau với máy
    const others = this.players.filter((x) => x.bot && x !== q && !x.left);
    if (others.length >= GANG - 1 && randomInt(100) < 15) { // máy hùa theo người, ném cùng một mục tiêu
      for (const x of others.sort(() => Math.random() - .5).slice(0, GANG - 1)) this.forFun(x, () => this.toss(x, q.id, item));
    }
    const nice = kindly(item);
    this.botSay(q, nice ? 'love' : smelly(item) ? 'stink' : 'hit', .5);
    if (randomInt(100) < 55) this.forFun(q, () => this.toss(q, p.id, nice ? 'hoa' : this.revenge()));
  }
  /** Món máy ném khi trả đũa: món nào mức đùa đang cho, trừ quà. */
  revenge() {
    const list = throwsAt(this.spice).filter((k) => !kindly(k));
    return list[randomInt(list.length)];
  }

  // ---------- du côn ----------
  /** Ghi vô sổ đen: người mới bị bắt nằm đầu, giữ ba người gần nhất. Mặt do máy chủ chọn nên máy nào cũng như nhau. */
  post(p) {
    const lan = (this.arrests.get(p.id) || 0) + 1;
    this.arrests.set(p.id, lan);
    const pic = ['khoc', 'chui', 'lay', 'hettien'][randomInt(4)];
    this.mugs = [{ id: p.id, name: p.name, pic, lan, ...(p.crime || { nem: 0, chich: 0 }), bribed: false }, ...this.mugs.filter((m) => m.id !== p.id)].slice(0, 3);
    p.crime = null;
  }

  /** Đếm số lần vừa ném đồ hay chích điện trúng người: gần quá tay thì nhắc, quá thì bắt. Đang có tiền trong ván thì được chơi nốt, vì sổ ghi tiền thật. */
  heat(p, zap = false) {
    const now = Date.now();
    p.throws = [...p.throws.filter((x) => now - x.at < this.times.heat), { at: now, zap }];
    if (p.throws.length === HEAT.warn) return this.send(p, { t: 'notice', text: 'Du côn đang lườm bạn, quậy bớt lại', fx: 'whistle' });
    if (p.throws.length < HEAT.max) return;
    const chich = p.throws.filter((x) => x.zap).length;
    p.crime = { nem: p.throws.length - chich, chich };
    p.throws = [];
    if (p.inRound && !(this.phase === 'betting' && !p.bet && p.id !== this.bankerId)) {
      p.wanted = true;
      this.notice(`${p.name} quậy quá tay! Hết ván này du côn lùa về chuồng`, 'whistle');
      return this.broadcast();
    }
    this.arrest(p);
  }

  /** Chích điện rồi dẫn về chuồng: nghỉ ván đang chơi, hoặc ván kế tiếp nếu ván này đã xong. */
  arrest(p) {
    const now = ['betting', ...DEALT].includes(this.phase); // còn được chơi thì ván này là ván phải nghỉ
    Object.assign(p, { wanted: false, walk: null, pen: null, smoke: false, car: false, throws: [], jail: now ? this.round : this.round + 1 });
    this.post(p);
    for (const x of this.players) this.send(x, { t: 'arrest', id: p.id });
    this.notice(`${p.name} quậy quá tay, du côn tới túm!`);
    if (this.phase === 'waiting') this.parole();
    else if (p.inRound && this.phase === 'betting') return this.skip(p);
    this.broadcast();
  }

  /** Đang ngồi chuồng hay đang bị canh thì ai đang lời đủ được nộp tiền chuộc thân. */
  bribe(p) {
    if (!p.jail && !p.wanted) return;
    const row = this.book.get(p.id);
    if (!row || row.net < BRIBE) return this.send(p, { t: 'notice', text: 'Phải đang lời từ 500k trong sổ mới đủ tiền chuộc thân' });
    const thug = this.book.get(THUG) || { id: THUG, name: 'Du côn', bot: true, net: 0, wins: 0, losses: 0, streak: 0 };
    row.net -= BRIBE;
    thug.net += BRIBE;
    this.book.set(THUG, thug);
    this.history.push({ n: this.round, bribe: p.id, deltas: { [p.id]: -BRIBE, [THUG]: BRIBE } });
    if (this.history.length > HISTORY) this.history.shift();
    const jailed = !!p.jail;
    Object.assign(p, { jail: 0, wanted: false, throws: [] });
    const mug = jailed && this.mugs.find((m) => m.id === p.id);
    if (mug) mug.bribed = true; // sổ đen đóng dấu cho cả bàn biết
    this.notice(`${p.name} nộp du côn 500k chuộc thân, ${jailed ? 'được thả ngay' : 'du côn bỏ qua'}`, jailed ? 'gate' : 'chip');
    this.sendBook();
    if (jailed && this.phase === 'waiting') {
      this.parole();
      if (this.stuck) return this.newRound();
    }
    this.broadcast();
  }

  free(when) {
    const list = this.players.filter((p) => p.jail && when(p));
    for (const p of list) p.jail = 0;
    if (list.length) this.notice(`${list.map((p) => p.name).join(', ')} được thả, chơi tiếp thôi`, 'gate');
  }

  /** Bàn đang chờ thì không có ván nào để đếm: ngồi đủ giờ là thả, khỏi kẹt cả bàn. */
  parole() {
    clearTimeout(this.timer);
    if (!this.players.some((p) => p.jail)) { this.freeAt = 0; return; }
    if (this.freeAt < Date.now()) this.freeAt = Date.now() + this.times.jail;
    this.timer = this.after(this.freeAt - Date.now(), () => {
      this.freeAt = 0;
      this.free(() => true);
      if (this.stuck) this.newRound(); else this.broadcast();
    });
  }

  /** Đứng ở góc hút thuốc; chỉ khi đang đi dạo. */
  puff(p, on) {
    if (typeof on !== 'boolean' || p.smoke === on || (on && !p.walk) || Date.now() - p.smoked < this.times.jump) return;
    p.smoke = on;
    p.smoked = Date.now();
    this.broadcast();
  }

  /** Leo lên ô tô đồ chơi hay bước xuống; chỉ khi đang đi dạo dưới sàn. */
  drive(p, on) {
    if (typeof on !== 'boolean' || p.car === on || (on && !(p.walk?.[1] > TABLE_FAR)) || Date.now() - p.rode < this.times.jump) return;
    p.car = on;
    p.rode = Date.now();
    this.broadcast();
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
    if (!throwsAt(this.spice).includes(item) || p.hold === item) return;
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
      if (p.inRound || p.jail || !Number.isFinite(at) || !Number.isFinite(r)) return;
      to = [Math.round((at - Math.floor(at)) * 1e4) / 1e4 % 1, Math.round((top === true ? Math.max(0, Math.min(TABLE_FAR, r)) : Math.max(WALK_NEAR, Math.min(WALK_FAR, r))) * 100) / 100];
    }
    if (String(p.walk) === String(to)) return;
    p.walk = to;
    const off = !to && p.smoke, park = (!to || top === true) && p.car; // về ghế thì tắt thuốc; về ghế hay lên bàn thì bỏ xe
    if (off) p.smoke = false;
    if (park) p.car = false;
    if (off || park) this.broadcast();
    for (const x of this.players) if (x !== p) this.send(x, { t: 'walk', id: p.id, to });
  }
  /** Đi lại trong chuồng: chỉ người đang bị nhốt, chỗ đứng luôn bị ép vào trong song. */
  pace(p, x, z) {
    if (!p.jail || !Number.isFinite(x) || !Number.isFinite(z)) return;
    const pen = penClamp(x, z).map((v) => Math.round(v * 100) / 100);
    if (String(p.pen) === String(pen)) return;
    p.pen = pen;
    for (const q of this.players) if (q !== p) this.send(q, { t: 'pace', id: p.id, pen });
  }
  jump(p) {
    if ((!p.walk && !p.jail) || Date.now() - p.jumped < this.times.jump) return;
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
    if (randomInt(100) < 45) this.forFun(q, () => this.toss(q, p.id, this.revenge()));
  }
  /** Chích điện người ở gần, chỉ khi đang đi dạo; với xa hơn chân đá nhưng sạc lâu. Ngoài tầm thì chích hụt (to = null). */
  zap(p, targetId) {
    if (!p.walk || Date.now() - p.zapped < this.times.zap) return;
    p.zapped = Date.now();
    const q = this.players.find((x) => x.id === targetId && x !== p && !x.left);
    const hit = !!q && this.gap(p, q) <= ZAP_REACH + 1.4;
    const panda = hit ? this.react(q, 'giat') : this.react(p, 'hetpin');
    for (const x of this.players) this.send(x, { t: 'zap', from: p.id, to: hit ? q.id : null, panda });
    if (hit && !p.bot) this.heat(p, true); // chích trúng cũng tính như ném; chích hụt thì thôi
    if (!hit || !q.bot) return;
    this.botSay(q, 'zap', .8);
    if (randomInt(100) < 45) this.forFun(q, () => this.toss(q, p.id, this.revenge()));
  }
  /** Khoảng cách từ p tới q, đo theo cách xếp ghế trên máy của p. */
  gap(p, q) {
    const n = this.players.length, i = (this.players.indexOf(q) - this.players.indexOf(p) + n) % n;
    const [ra, a] = [p.walk[1], walkAngle(0, p.walk[0], n)];
    const spot = q.jail ? (q.pen ? penPoint(...q.pen) : CELL) : q.smoke && SMOKE; // hai góc này đứng đúng một chỗ trên mọi máy
    const [rb, b] = spot ? [Math.hypot(...spot), Math.atan2(...spot)] : q.walk ? [q.walk[1], walkAngle(i, q.walk[0], n)] : [SEAT_R, seatAngle(i, n)];
    return Math.sqrt(ra * ra + rb * rb - 2 * ra * rb * Math.cos(a - b));
  }

  /** Chuyện vui của máy, chạy riêng để qua ván mới cũng không bị huỷ. */
  forFun(bot, fn) {
    const [min, max] = this.times.botFun;
    const t = this.after(randomInt(min, max + 1), () => { this.funTimers.delete(t); if (!bot.left && this.players.includes(bot)) fn(); });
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
    if (bot.delta < 0 && winner && randomInt(100) < 25) this.forFun(bot, () => this.toss(bot, winner.id, this.revenge()));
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
      stake: this.stake, nextStake: this.nextStake, spice: this.spice,
      tl: this.tl && this.viewTienLen(), dice: this.dice, mugs: this.mugs,
      cty: this.cty && { ...this.cty.view(), news: this.ctyNews },
      spirit: this.spirit ?? null, race: this.raceResults, mapChoice: this.rules.race ? (Object.hasOwn(RACES[this.game].maps, this.mapChoice) ? this.mapChoice : 'random') : undefined,
      bankerId: this.bankerId, nextBankerId: this.phase === 'result' && this.rules.role ? this.nextBankerId : null,
      hostId: this.host?.id, me: me.id,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, bot: p.bot, look: p.look, bet: p.bet, bets: p.bets, doors: p.doors, net: this.book.get(p.id)?.net ?? 0, streak: this.book.get(p.id)?.streak ?? 0,
        inRound: p.inRound, delta: p.delta, left: p.left, punish: p.punish, mask: p.mask, hat: p.hat, hold: p.hold, walk: p.walk, jail: !!p.jail, pen: p.jail ? p.pen : null, wanted: p.wanted, smoke: p.smoke, car: p.car, online: p.bot || !!p.ws,
        ready: p.bot || p.ready, score: this.scores.get(p.id) ?? 0,
        hands: (p.hands || []).map((h) => ({
          shown: h.shown, done: h.done, checked: h.checked, against: h.against, delta: h.delta, count: h.cards.length,
          cards: h.shown || p === me ? h.cards : null,
          label: !h.shown ? null : h.label ?? (this.tl ? this.tl.label(p.id) : this.eval(h).label),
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

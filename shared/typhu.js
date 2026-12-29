// Luật cờ tỉ phú xóm mình: tung hai xúc xắc đi vòng quanh làng, mua quán, cơi tầng, thu tiền người ghé.
// Tiền trong ván là "xu" để chơi, không dính tới sổ; sổ chỉ ghi ai thắng ăn mức cược của bàn.
// Không có gì giấu: cả bàn thấy hết, kể cả máy. rnd(n): số nguyên 0..n−1.

export const START_CASH = 1500, SALARY = 200, BAIL = 100, ROUNDS = 12, MAX_LEVEL = 3, MAX_TRIES = 3;

export const GROUPS = [
  { name: 'Gánh hàng rong', color: '#a5744a' },
  { name: 'Quán ăn sáng', color: '#6cc3e0' },
  { name: 'Quán nhậu', color: '#e066a6' },
  { name: 'Làm đẹp', color: '#f09a3e' },
  { name: 'Ăn chơi', color: '#e0483c' },
  { name: 'Chợ xóm', color: '#efd04a' },
  { name: 'Tiệm lớn', color: '#4cab5f' },
  { name: 'Đại gia', color: '#4a6fd6' },
];

const street = (name, short, group, price) => ({ type: 'street', name, short, group, price });
const corner = (type, name, short) => ({ type, name, short });
const card = (deck) => ({ type: 'card', deck, name: deck === 'tin' ? 'Tin đầu ngõ' : 'Hốt hụi', short: deck === 'tin' ? 'Tin ngõ' : 'Hốt hụi' });
const fee = (name, short, amount) => ({ type: 'fee', name, short, amount });
const ferry = (name) => ({ type: 'ferry', name, short: name, price: 200 });

/** 28 ô theo chiều đi, ô 0 là cổng làng; bốn góc là 0, 7, 14, 21. */
export const CELLS = [
  corner('start', 'Cổng làng', 'Cổng làng'),
  street('Trà đá đầu ngõ', 'Trà đá', 0, 60), card('tin'), street('Xe nước mía', 'Nước mía', 0, 70),
  fee('Tiền điện', 'Tiền điện', 100), street('Xôi bà Tư', 'Xôi', 1, 100), street('Bánh mì cô Ba', 'Bánh mì', 1, 110),
  corner('ward', 'Phường', 'Phường'),
  street('Quán ốc cầu dừa', 'Quán ốc', 2, 140), ferry('Bến đò'), street('Bia hơi gốc bàng', 'Bia hơi', 2, 150),
  card('hui'), street('Hớt tóc chú Sáu', 'Hớt tóc', 3, 180), street('Tiệm uốn dì Út', 'Uốn tóc', 3, 190),
  corner('yard', 'Sân đình', 'Sân đình'),
  street('Karaoke Tiếng Dế', 'Karaoke', 4, 220), card('tin'), street('Bida Cây Me', 'Bida', 4, 230),
  street('Sạp cá chợ chiều', 'Sạp cá', 5, 260), street('Tạp hoá thím Năm', 'Tạp hoá', 5, 270), fee('Đi đám cưới', 'Đám cưới', 80),
  corner('gotoward', 'Lên phường', 'Lên phường'),
  street('Cầm đồ Anh Em', 'Cầm đồ', 6, 300), ferry('Bến xe'), street('Tiệm vàng Kim Cóc', 'Tiệm vàng', 6, 320),
  card('hui'), street('Nhà lầu ông Hội đồng', 'Nhà lầu', 7, 350), street('Khu du lịch Ao Sen', 'Ao Sen', 7, 400),
];
export const WARD = 7;

/** go: tới ô; step: tiến/lùi; ferry: bến kế tiếp; ward: lên phường; gain: nhận (âm là nộp vào sân đình);
 *  each: mỗi người đưa bạn (âm là bạn đưa mỗi người); perLevel: nộp theo số tầng đã cơi. */
export const CARDS = {
  tin: [
    { text: 'Chó rượt, bạn chạy một mạch về cổng làng', go: 0 },
    { text: 'Hát karaoke lúc nửa đêm, hàng xóm méc: lên phường', ward: true },
    { text: 'Đi lộn ngõ, lùi 3 bước', step: -3 },
    { text: 'Được cho quá giang, tiến 3 bước', step: 3 },
    { text: 'Nghe đồn đò đang khuyến mãi, chạy ra bến kế tiếp', ferry: true },
    { text: 'Bạn nhậu gọi gấp, ra Bia hơi gốc bàng', go: 10 },
    { text: 'Mùi xôi thơm quá, ghé Xôi bà Tư', go: 5 },
  ],
  hui: [
    { text: 'Hốt hụi đúng lúc, nhận 150 xu', gain: 150 },
    { text: 'Bán ve chai được giá, nhận 100 xu', gain: 100 },
    { text: 'Má dúi cho tiền ăn sáng, nhận 50 xu', gain: 50 },
    { text: 'Góp tiền sửa cống, nộp 80 xu', gain: -80 },
    { text: 'Làm bể chậu kiểng hàng xóm, đền 60 xu', gain: -60 },
    { text: 'Sinh nhật bạn: mỗi người mừng 30 xu', each: 30 },
    { text: 'Vui miệng hứa khao: đưa mỗi người 20 xu', each: -20 },
    { text: 'Mưa dột cả xóm: mỗi tầng đã cơi tốn 40 xu', perLevel: 40 },
  ],
};

const RENT = [1, 5, 12, 25]; // nhân với một phần mười giá, theo số tầng
export const buildCost = (cell) => Math.round(CELLS[cell].price / 20) * 10;
const inGroup = (group) => CELLS.flatMap((c, i) => (c.group === group ? [i] : []));

/** Một người có trọn một nhóm quán chưa. */
export const monopoly = (owner, cell) => CELLS[cell].type === 'street' && owner[cell] != null
  && inGroup(CELLS[cell].group).every((i) => owner[i] === owner[cell]);

/** Tiền phải trả khi ghé ô của người khác. */
export function rentOf(owner, level, cell) {
  const c = CELLS[cell];
  if (owner[cell] == null) return 0;
  if (c.type === 'ferry') return CELLS.filter((q, i) => q.type === 'ferry' && owner[i] === owner[cell]).length > 1 ? 120 : 40;
  const base = Math.round(c.price / 10);
  return level[cell] ? base * RENT[level[cell]] : base * (monopoly(owner, cell) ? 2 : 1);
}

export class TyPhu {
  constructor(ids, rnd) {
    this.rnd = rnd;
    this.order = [...ids];
    this.cash = new Map(ids.map((id) => [id, START_CASH]));
    this.pos = new Map(ids.map((id) => [id, 0]));
    this.jail = new Map(); // id -> số lần đã gieo trượt
    this.owner = CELLS.map(() => null);
    this.level = CELLS.map(() => 0);
    this.out = [];         // phá sản hoặc bỏ ván, theo thứ tự
    this.turn = ids[0];
    this.step = 'roll';    // roll: chờ gieo; buy: đứng ở quán vô chủ, chờ mua hay thôi
    this.dice = null;
    this.doubles = 0;
    this.built = false;    // mỗi lượt cơi một tầng thôi
    this.round = 1;
    this.pot = 0;          // tiền phạt dồn ở sân đình, ai ghé thì hốt
    this.over = false;
    this.moves = 0;        // đếm số lần gieo, máy khách dựa vào đó mà diễn xúc xắc
    this.path = null;      // { id, via: các ô đã đi qua theo thứ tự }, cho quân cờ nhảy từng ô
    this.card = null;      // lá vừa rút
    this.news = [];        // chuyện vừa xảy ra, bàn lấy ra đọc rồi xoá
  }

  alive(id) { return !this.out.includes(id); }
  get living() { return this.order.filter((id) => this.alive(id)); }
  worth(id) {
    return this.owner.reduce((sum, who, i) => (who === id ? sum + CELLS[i].price + this.level[i] * buildCost(i) : sum), this.cash.get(id));
  }
  /** Người đứng đầu trước: còn trụ thì xếp theo gia tài, ai rớt sau đứng trên ai rớt trước. */
  ranks() {
    return [...this.living.sort((a, b) => this.worth(b) - this.worth(a) || this.cash.get(b) - this.cash.get(a)), ...[...this.out].reverse()];
  }

  canBuild(id, cell) {
    return !this.over && this.turn === id && this.step === 'roll' && !this.built && this.owner[cell] === id && monopoly(this.owner, cell)
      && this.level[cell] < MAX_LEVEL && this.cash.get(id) >= buildCost(cell);
  }

  // ---------- các nước đi ----------
  roll(id) {
    if (this.over || id !== this.turn || this.step !== 'roll') return false;
    const dice = this.dice = [this.rnd(6) + 1, this.rnd(6) + 1];
    const same = dice[0] === dice[1], sum = dice[0] + dice[1];
    this.moves++;
    this.path = null;
    this.card = null;
    if (this.jail.has(id)) {
      const tries = this.jail.get(id) + 1;
      if (!same && tries < MAX_TRIES) {
        this.jail.set(id, tries);
        this.news.push({ id, kind: 'stay' });
        this.endTurn();
        return true;
      }
      this.jail.delete(id);
      this.doubles = 0; // vừa ra phường thì đôi cũng không được gieo tiếp
      this.news.push({ id, kind: 'freed' });
      if (!same) this.pay(id, BAIL);
      if (this.alive(id)) this.advance(id, sum, false);
      return true;
    }
    this.doubles = same ? this.doubles + 1 : 0;
    if (this.doubles === 3) {
      this.news.push({ id, kind: 'triple' });
      this.toWard(id);
      this.endTurn();
      return true;
    }
    this.advance(id, sum, same);
    return true;
  }

  buy(id) {
    if (this.over || id !== this.turn || this.step !== 'buy') return false;
    const cell = this.pos.get(id), price = CELLS[cell].price;
    if (this.cash.get(id) < price) return false;
    this.cash.set(id, this.cash.get(id) - price);
    this.owner[cell] = id;
    this.news.push({ id, kind: 'buy', cell });
    if (monopoly(this.owner, cell)) this.news.push({ id, kind: 'group', cell });
    this.afterMove(id);
    return true;
  }

  skip(id) {
    if (this.over || id !== this.turn || this.step !== 'buy') return false;
    this.afterMove(id);
    return true;
  }

  build(id, cell) {
    if (!this.canBuild(id, cell)) return false;
    this.cash.set(id, this.cash.get(id) - buildCost(cell));
    this.level[cell]++;
    this.built = true;
    this.news.push({ id, kind: 'build', cell });
    return true;
  }

  /** Đóng phạt để ra phường trước khi gieo. */
  bail(id) {
    if (this.over || id !== this.turn || this.step !== 'roll' || !this.jail.has(id) || this.cash.get(id) < BAIL) return false;
    this.cash.set(id, this.cash.get(id) - BAIL);
    this.pot += BAIL;
    this.jail.delete(id);
    this.news.push({ id, kind: 'bail' });
    return true;
  }

  /** Bỏ ván giữa chừng: trả hết quán cho làng. */
  quit(id) {
    if (this.over || !this.order.includes(id) || !this.alive(id)) return;
    this.bust(id);
    if (this.living.length < 2) this.over = true;
    else if (id === this.turn) this.endTurn();
  }

  // ---------- bên trong ----------
  advance(id, steps, again) {
    this.walk(id, steps);
    this.again = again;
    this.land(id);
  }

  walk(id, steps) {
    const from = this.pos.get(id), dir = Math.sign(steps);
    const via = Array.from({ length: Math.abs(steps) }, (_, i) => (from + dir * (i + 1) + CELLS.length) % CELLS.length);
    this.pos.set(id, via.at(-1));
    this.path = { id, via: [...(this.path?.via ?? []), ...via] };
    if (dir > 0 && via.includes(0)) {
      this.cash.set(id, this.cash.get(id) + SALARY);
      this.news.push({ id, kind: 'salary' });
    }
  }

  land(id) {
    const cell = this.pos.get(id), c = CELLS[cell];
    if (c.type === 'street' || c.type === 'ferry') {
      const who = this.owner[cell];
      if (who == null && this.cash.get(id) >= c.price) { this.step = 'buy'; return; }
      if (who != null && who !== id) {
        const rent = rentOf(this.owner, this.level, cell);
        this.news.push({ id, kind: 'rent', cell, to: who, amount: rent });
        this.pay(id, rent, who);
      }
    } else if (c.type === 'fee') {
      this.news.push({ id, kind: 'fee', cell, amount: c.amount });
      this.pay(id, c.amount);
    } else if (c.type === 'card') {
      return this.draw(id, c.deck);
    } else if (c.type === 'yard' && this.pot) {
      this.news.push({ id, kind: 'pot', amount: this.pot });
      this.cash.set(id, this.cash.get(id) + this.pot);
      this.pot = 0;
    } else if (c.type === 'gotoward') {
      this.news.push({ id, kind: 'ward' });
      this.toWard(id);
    }
    this.afterMove(id);
  }

  draw(id, deck) {
    const k = this.rnd(CARDS[deck].length), c = CARDS[deck][k];
    this.card = { id, deck, text: c.text };
    this.news.push({ id, kind: 'card', deck, text: c.text });
    const n = CELLS.length, from = this.pos.get(id);
    if (c.go != null) { this.walk(id, (c.go - from + n) % n || n); return this.land(id); }
    if (c.step) { this.walk(id, c.step); return this.land(id); }
    if (c.ferry) {
      let d = 1;
      while (CELLS[(from + d) % n].type !== 'ferry') d++;
      this.walk(id, d);
      return this.land(id);
    }
    if (c.ward) this.toWard(id);
    else if (c.gain > 0) this.cash.set(id, this.cash.get(id) + c.gain);
    else if (c.gain) this.pay(id, -c.gain);
    else if (c.perLevel) this.pay(id, c.perLevel * this.owner.reduce((sum, who, i) => (who === id ? sum + this.level[i] : sum), 0));
    else if (c.each > 0) for (const other of this.living.filter((q) => q !== id)) this.pay(other, c.each, id);
    else if (c.each) for (const other of this.living.filter((q) => q !== id)) { if (this.alive(id)) this.pay(id, -c.each, other); }
    this.afterMove(id);
  }

  toWard(id) {
    this.pos.set(id, WARD);
    this.jail.set(id, 0);
    this.path = { id, via: [...(this.path?.via ?? []), WARD], jump: true };
    this.again = false;
  }

  /** Trả tiền cho người khác (to) hoặc nộp vào sân đình. Thiếu thì bán tầng rồi bán quán, vẫn thiếu thì phá sản. */
  pay(id, amount, to = null) {
    if (!amount) return;
    while (this.cash.get(id) < amount && this.sellOne(id)) { /* bán tới khi đủ */ }
    const paid = Math.min(amount, this.cash.get(id));
    this.cash.set(id, this.cash.get(id) - paid);
    if (to != null) this.cash.set(to, this.cash.get(to) + paid);
    else this.pot += paid;
    if (paid < amount) {
      this.news.push({ id, kind: 'bust' });
      this.bust(id);
    }
  }

  /** Bán lại cho làng nửa giá: hết tầng cao nhất rồi mới tới quán rẻ nhất. */
  sellOne(id) {
    const mine = this.owner.flatMap((who, i) => (who === id ? [i] : []));
    if (!mine.length) return false;
    const tall = mine.filter((i) => this.level[i]).sort((a, b) => this.level[b] - this.level[a])[0];
    const cell = tall ?? mine.sort((a, b) => CELLS[a].price - CELLS[b].price)[0];
    if (tall == null) this.owner[cell] = null;
    else this.level[cell]--;
    this.cash.set(id, this.cash.get(id) + (tall == null ? CELLS[cell].price : buildCost(cell)) / 2);
    this.news.push({ id, kind: 'sell', cell });
    return true;
  }

  bust(id) {
    this.owner.forEach((who, i) => { if (who === id) { this.owner[i] = null; this.level[i] = 0; } });
    this.jail.delete(id);
    this.cash.set(id, 0);
    this.out.push(id);
  }

  /** Đi xong một nước: gieo đôi thì gieo nữa, không thì tới người kế. */
  afterMove(id) {
    if (this.living.length < 2) { this.over = true; return; }
    if (this.again && this.alive(id) && !this.jail.has(id)) {
      this.step = 'roll';
      this.again = false;
      return;
    }
    this.endTurn();
  }

  endTurn() {
    if (this.living.length < 2) { this.over = true; return; }
    let i = this.order.indexOf(this.turn);
    do {
      i = (i + 1) % this.order.length;
      if (i === 0) this.round++; // đi giáp một vòng người
    } while (!this.alive(this.order[i]));
    this.turn = this.order[i];
    this.step = 'roll';
    this.doubles = 0;
    this.built = false;
    this.again = false;
    if (this.round > ROUNDS) { this.round = ROUNDS; this.over = true; }
  }

  view() {
    const each = (map) => Object.fromEntries(this.order.map((id) => [id, map.get(id)]));
    return {
      turn: this.turn, step: this.step, dice: this.dice, moves: this.moves, path: this.path, card: this.card,
      cash: each(this.cash), pos: each(this.pos), worth: Object.fromEntries(this.order.map((id) => [id, this.worth(id)])),
      jail: [...this.jail.keys()], owner: this.owner, level: this.level, out: this.out, order: this.order,
      round: this.round, pot: this.pot, over: this.over, built: this.built,
    };
  }
}

/** Máy chơi: có tiền dư thì mua, cơi; chỉ nhìn những thứ cả bàn đều thấy. */
export function botMove(game) {
  const id = game.turn, cash = game.cash.get(id);
  if (game.step === 'buy') return { a: cash - CELLS[game.pos.get(id)].price >= 120 ? 'buy' : 'skip' };
  const cell = game.owner.findIndex((_, i) => game.canBuild(id, i) && cash - buildCost(i) >= 300);
  if (cell >= 0) return { a: 'build', cell };
  if (game.jail.has(id) && cash >= 500) return { a: 'bail' };
  return { a: 'roll' };
}

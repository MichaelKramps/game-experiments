// Spider Solitaire: the deals, the rules and full runs going to Done, with no
// DOM, so tools/check-engine.js can run it under node. See DESIGN.md.
//
// Cards are codes like Solitaire's: rank then suit, '8H', '10S', 'KC'. Two
// decks' worth (104 cards), so every code appears more than once.
// A game: { deal, suits: 1|2|4, cols: [[code…] × 10] (top is last),
//           down: [n × 10] (how many cards at the bottom of each column are
//           face down), stock: [code…] (dealt from the end), done: [suit…]
//           (one entry per full run sent to Done), moves, elapsed, won, counted }
//
// Deals are numbered 1–99999. The numbering is our own (there's no standard
// one for Spider): the number and the suit count seed the shuffle, so
// "Game #42, 2 suits" is always the same deal here. Not every deal can be won.

const Spider = (() => {
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const DEALS = 99999;
  const MODES = [1, 2, 4];
  const SUITS_FOR = { 1: ['S'], 2: ['S', 'H'], 4: ['S', 'H', 'D', 'C'] };
  const COLS = 10;

  const rank = (code) => RANKS.indexOf(code.slice(0, -1)) + 1;
  const suit = (code) => code.slice(-1);
  const red = (code) => suit(code) === 'H' || suit(code) === 'D';

  // A small seeded generator (mulberry32), so a deal number always deals the same.
  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 104 cards: 8 suits' worth of ace to king, spread evenly over the suits in play.
  function deck(suits) {
    const list = SUITS_FOR[suits];
    const cards = [];
    for (let set = 0; set < 8; set++) for (const r of RANKS) cards.push(r + list[set % list.length]);
    return cards;
  }

  // Deal n with this many suits: shuffle, then 54 cards round the 10 columns
  // (6 each in columns 1–4, 5 each in 5–10, only the top card face up), and
  // the other 50 make the Deck: 5 deals of 10.
  function newGame(n, suits) {
    const cards = deck(suits);
    const rnd = seeded(n * 7 + suits);
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    const cols = Array.from({ length: COLS }, () => []);
    for (let k = 0; k < 54; k++) cols[k % COLS].push(cards.pop());
    return { deal: n, suits, cols, down: cols.map((c) => c.length - 1), stock: cards, done: [], moves: 0, elapsed: 0, won: false, counted: false };
  }

  const randomDeal = (rand = Math.random) => 1 + Math.floor(rand() * DEALS);

  // ---------------------------------------------------------------------------
  // Moves. A pick is { loc: 'col:3', idx }: idx is the first picked card's
  // index in that column, and the cards on top of it come along.

  // Cards that move together: one suit, each a rank lower than the last.
  const isRun = (codes) => codes.every((c, k) => !k || (suit(codes[k - 1]) === suit(c) && rank(codes[k - 1]) === rank(c) + 1));

  // Where column i's movable run starts: the face-up cards on top that are
  // one suit and in order. An empty column gives 0.
  function runStart(g, i) {
    const col = g.cols[i];
    let k = col.length - 1;
    while (k > g.down[i] && isRun([col[k - 1], col[k]])) k--;
    return Math.max(k, 0);
  }

  const colOf = (loc) => +loc.slice(4);

  function picked(g, p) {
    const i = colOf(p.loc);
    if (!g.cols[i] || p.idx < runStart(g, i) || p.idx >= g.cols[i].length) return [];
    return g.cols[i].slice(p.idx);
  }

  // Any card (or run) goes on a card one rank higher, of any suit, or in an
  // empty column.
  function canDrop(g, codes, dest) {
    if (!codes.length || !isRun(codes) || !dest.startsWith('col:')) return false;
    const col = g.cols[colOf(dest)];
    if (!col) return false;
    const top = col[col.length - 1];
    return !top || rank(top) === rank(codes[0]) + 1;
  }

  function destinations(g, p) {
    const codes = picked(g, p);
    return g.cols.map((_, i) => `col:${i}`).filter((d) => d !== p.loc && canDrop(g, codes, d));
  }

  // Turn a column's top card face up if it's face down.
  function flip(g, i) {
    if (g.cols[i].length && g.down[i] >= g.cols[i].length) g.down[i] = g.cols[i].length - 1;
  }

  // A full run, king down to ace in one suit, on top of a column goes to
  // Done. Returns the suit, or null.
  function collect(g, i) {
    const col = g.cols[i];
    if (col.length < 13 || col.length - 13 < g.down[i]) return null;
    const run = col.slice(-13);
    if (rank(run[0]) !== 13 || !isRun(run)) return null;
    col.splice(-13);
    g.done.push(suit(run[0]));
    flip(g, i);
    if (g.done.length === 8) g.won = true;
    return suit(run[0]);
  }

  // Move a pick to a column. Returns false (and changes nothing) if it can't go there.
  function move(g, p, dest) {
    const codes = picked(g, p);
    if (p.loc === dest || !canDrop(g, codes, dest)) return false;
    const from = colOf(p.loc);
    const to = colOf(dest);
    g.cols[from].splice(p.idx);
    g.cols[to].push(...codes);
    flip(g, from);
    collect(g, to);
    g.moves++;
    return true;
  }

  // The Deck deals one card face up onto every column. It can't deal while a
  // column is empty (the standard rule).
  const emptyCols = (g) => g.cols.filter((c) => !c.length).length;
  const canDeal = (g) => g.stock.length > 0 && !emptyCols(g) && !g.won;

  function dealRow(g) {
    if (!canDeal(g)) return false;
    for (let i = 0; i < COLS; i++) g.cols[i].push(g.stock.pop());
    for (let i = 0; i < COLS; i++) collect(g, i);
    g.moves++;
    return true;
  }

  // Double-click: where a run goes by itself. Onto the same suit first, then
  // onto any suit, then into an empty column.
  function bestDest(g, p) {
    const codes = picked(g, p);
    const dests = destinations(g, p);
    if (!codes.length || !dests.length) return null;
    const topOf = (d) => g.cols[colOf(d)][g.cols[colOf(d)].length - 1];
    return dests.find((d) => topOf(d) && suit(topOf(d)) === suit(codes[0])) || dests.find((d) => topOf(d)) || dests[0];
  }

  // A saved game: the right 104 cards, in valid places.
  function valid(s) {
    try {
      if (!s || !Number.isInteger(s.deal) || s.deal < 1 || s.deal > DEALS || !MODES.includes(s.suits)) return false;
      if (!Array.isArray(s.cols) || s.cols.length !== COLS || !Array.isArray(s.down) || s.down.length !== COLS) return false;
      if (!Array.isArray(s.stock) || s.stock.length % COLS || !Array.isArray(s.done) || s.done.length > 8) return false;
      if (!s.down.every((d, i) => Number.isInteger(d) && d >= 0 && d <= Math.max(0, s.cols[i].length - 1))) return false;
      const all = [...s.stock, ...s.cols.flat(), ...s.done.flatMap((x) => RANKS.map((r) => r + x))];
      const want = deck(s.suits);
      if (all.length !== want.length) return false;
      const count = (list) => list.reduce((m, c) => m.set(c, (m.get(c) || 0) + 1), new Map());
      const a = count(all);
      const b = count(want);
      return a.size === b.size && [...b].every(([c, k]) => a.get(c) === k);
    } catch {
      return false;
    }
  }

  return { RANKS, DEALS, MODES, SUITS_FOR, COLS, rank, suit, red, seeded, deck, newGame, randomDeal, isRun, runStart, picked, canDrop, destinations, collect, move, emptyCols, canDeal, dealRow, bestDest, valid };
})();

if (typeof module !== 'undefined') module.exports = Spider;

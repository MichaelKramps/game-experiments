// Checks Spider's deals and rules:
//   node spider-solitaire/tools/check-engine.js
const S = require('../engine.js');
const assert = require('assert');

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const R = (r) => S.RANKS[r - 1];
const run = (from, to, s) => {
  const out = [];
  for (let r = from; r >= to; r--) out.push(R(r) + s);
  return out;
};
const empty = (suits = 4) => ({ deal: 1, suits, cols: Array.from({ length: 10 }, () => []), down: Array(10).fill(0), stock: [], done: [], moves: 0, elapsed: 0, won: false, counted: false });

// the deals: 104 cards, the right mix of suits, the same deal for the same number
for (const suits of S.MODES) {
  for (const n of [1, 42, 99999]) {
    const g = S.newGame(n, suits);
    assert.deepStrictEqual(g.cols.map((c) => c.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
    assert.deepStrictEqual(g.down, [5, 5, 5, 5, 4, 4, 4, 4, 4, 4]);
    assert.strictEqual(g.stock.length, 50);
    assert.ok(S.valid(g), `deal ${n}, ${suits} suits is valid`);
    assert.deepStrictEqual(S.newGame(n, suits), g, 'same number, same deal');
    const suitsSeen = new Set([...g.stock, ...g.cols.flat()].map(S.suit));
    assert.deepStrictEqual([...suitsSeen].sort(), [...S.SUITS_FOR[suits]].sort());
  }
}
assert.notDeepStrictEqual(S.newGame(1, 2).cols, S.newGame(2, 2).cols);
for (let k = 0; k < 1000; k++) {
  const n = S.randomDeal(rng(k));
  assert.ok(n >= 1 && n <= S.DEALS);
}

// runs: one suit in order; any suit to build on
{
  const g = empty();
  g.cols[0] = ['KC', '9H', '8S', '7S', '6S'];
  g.down[0] = 1;
  g.cols[1] = ['9D'];
  g.cols[2] = ['5H'];
  assert.strictEqual(S.runStart(g, 0), 2, '9H-8S is a different suit, so the run starts at 8S');
  assert.deepStrictEqual(S.picked(g, { loc: 'col:0', idx: 1 }), [], 'mixed suits do not move together');
  assert.deepStrictEqual(S.picked(g, { loc: 'col:0', idx: 0 }), [], 'face-down cards do not move');
  assert.ok(S.canDrop(g, ['8S', '7S', '6S'], 'col:1'), 'onto any nine');
  assert.ok(!S.canDrop(g, ['8S', '7S', '6S'], 'col:2'));
  assert.ok(S.canDrop(g, ['8S'], 'col:5'), 'anything in an empty column');
  assert.deepStrictEqual(S.destinations(g, { loc: 'col:0', idx: 2 }), ['col:1', ...[3, 4, 5, 6, 7, 8, 9].map((i) => `col:${i}`)]);
  assert.strictEqual(S.bestDest(g, { loc: 'col:0', idx: 2 }), 'col:1', 'a card beats an empty column');
  assert.ok(S.move(g, { loc: 'col:0', idx: 2 }, 'col:1'));
  assert.deepStrictEqual(g.cols[1], ['9D', '8S', '7S', '6S']);
  assert.deepStrictEqual(g.cols[0], ['KC', '9H']);
  assert.strictEqual(g.moves, 1);
  assert.ok(S.move(g, { loc: 'col:0', idx: 1 }, 'col:5'));
  assert.deepStrictEqual(g.down[0], 0, 'the new top card turns face up');
  assert.ok(S.move(g, { loc: 'col:2', idx: 0 }, 'col:1'), 'a five goes on a six of another suit');
  assert.strictEqual(S.runStart(g, 1), 4, 'but it does not join the run');
  assert.ok(!S.move(g, { loc: 'col:1', idx: 2 }, 'col:6'), 'the run under it is stuck');
}

// a full run goes to Done, and the card under it turns over
{
  const g = empty();
  g.cols[0] = ['3D', ...run(13, 2, 'H')];
  g.down[0] = 1;
  g.cols[1] = ['AH'];
  assert.ok(S.move(g, { loc: 'col:1', idx: 0 }, 'col:0'));
  assert.deepStrictEqual(g.done, ['H']);
  assert.deepStrictEqual(g.cols[0], ['3D']);
  assert.strictEqual(g.down[0], 0);
  assert.ok(!g.won);
  // a king-to-ace run that isn't all face up stays
  const h = empty();
  h.cols[0] = run(13, 1, 'S');
  h.down[0] = 1;
  assert.strictEqual(S.collect(h, 0), null);
  // mixed suits stay
  h.cols[1] = [...run(13, 2, 'S'), 'AH'];
  assert.strictEqual(S.collect(h, 1), null);
}

// dealing: one card on every column, never with an empty column, and it can finish runs
{
  const g = empty(1);
  for (let i = 0; i < 10; i++) g.cols[i] = ['5S'];
  g.cols[3] = run(13, 2, 'S');
  g.stock = ['9S', '9S', '9S', 'AS', '9S', '9S', '9S', '9S', '9S', '9S'].reverse();
  assert.ok(S.canDeal(g));
  assert.ok(S.dealRow(g));
  assert.strictEqual(g.stock.length, 0);
  assert.deepStrictEqual(g.done, ['S'], 'the ace dealt onto column 4 finished a run');
  assert.deepStrictEqual(g.cols[3], []);
  assert.deepStrictEqual(g.cols[0], ['5S', '9S']);
  assert.ok(!S.canDeal(g), 'the Deck is empty');
  const h = empty(1);
  h.cols[0] = ['5S'];
  h.stock = Array(10).fill('9S');
  assert.ok(!S.canDeal(h) && !S.dealRow(h), 'no dealing onto empty columns');
}

// winning: the eighth run
{
  const g = empty(2);
  g.done = ['S', 'S', 'S', 'S', 'H', 'H', 'H'];
  g.cols[0] = run(13, 2, 'H');
  g.cols[1] = ['AH'];
  assert.ok(S.valid(g));
  assert.ok(S.move(g, { loc: 'col:1', idx: 0 }, 'col:0'));
  assert.ok(g.won);
  assert.ok(!S.canDeal(g));
}

// save validation
{
  const g = S.newGame(5, 2);
  assert.ok(S.valid(JSON.parse(JSON.stringify(g))));
  const bad = JSON.parse(JSON.stringify(g));
  bad.cols[0][0] = bad.cols[0][0].slice(0, -1) + 'D';
  assert.ok(!S.valid(bad), 'a diamond in a 2-suit game');
  const short = JSON.parse(JSON.stringify(g));
  short.stock.pop();
  assert.ok(!S.valid(short));
  assert.ok(!S.valid({ ...g, suits: 3 }));
  assert.ok(!S.valid(null));
}

// random play: no card is ever lost or duplicated, and the rules hold
for (const suits of S.MODES) {
  for (let k = 0; k < 40; k++) {
    const rnd = rng(k * 31 + suits);
    const g = S.newGame(1 + k, suits);
    for (let step = 0; step < 400 && !g.won; step++) {
      const moves = [];
      g.cols.forEach((col, i) => {
        for (let idx = S.runStart(g, i); idx < col.length; idx++) for (const d of S.destinations(g, { loc: `col:${i}`, idx })) moves.push([{ loc: `col:${i}`, idx }, d]);
      });
      if (moves.length && (rnd() < 0.85 || !S.canDeal(g))) {
        const [p, d] = moves[Math.floor(rnd() * moves.length)];
        assert.ok(S.move(g, p, d));
      } else if (!S.dealRow(g)) break;
      assert.ok(S.valid(JSON.parse(JSON.stringify(g))), `game ${k} step ${step}`);
      g.cols.forEach((col, i) => assert.ok(!col.length || g.down[i] < col.length, 'every top card is face up'));
    }
  }
}

console.log('spider engine: all checks passed');

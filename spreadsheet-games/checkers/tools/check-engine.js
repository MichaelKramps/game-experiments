// Checks Checkers' rules and the computer:
//   node spreadsheet-games/checkers/tools/check-engine.js [--match]
const C = require('../engine.js');
const assert = require('assert');
const { YOU, CPU, N } = C;

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const cell = (ref) => (+ref.slice(1) - 1) * N + (ref.charCodeAt(0) - 65);
const P = (...refs) => refs.map(cell);
const empty = (turn = YOU) => ({ board: Array(64).fill(0), first: YOU, turn, moves: [], quiet: 0, result: null });
const put = (g, ref, v) => (g.board[cell(ref)] = v);
const paths = (moves) => moves.map((m) => m.path).sort();

// the start: 12 each on the shaded squares, you on rows 6–8
{
  const g = C.newGame(YOU);
  const c = C.counts(g.board);
  assert.deepStrictEqual([c[YOU].men, c[CPU].men], [12, 12]);
  assert.strictEqual(g.board[cell('B1')], CPU);
  assert.strictEqual(g.board[cell('A6')], YOU);
  assert.strictEqual(g.board[cell('A1')], 0);
  assert.strictEqual(C.legal(g).length, 7, 'seven opening moves');
  assert.ok(C.play(g, P('A6', 'B5')));
  assert.strictEqual(g.turn, CPU);
  assert.ok(!C.play(g, P('B3', 'B4')), 'not straight ahead');
  assert.ok(!C.play(g, P('A6', 'B5')), 'not your turn');
}

// men step forward only; kings any way
{
  const g = empty();
  put(g, 'D5', 1);
  put(g, 'F5', 3);
  assert.deepStrictEqual(paths(C.legal(g)), [P('D5', 'C4'), P('D5', 'E4'), P('F5', 'E4'), P('F5', 'E6'), P('F5', 'G4'), P('F5', 'G6')].sort());
}

// jumps are forced; a jump goes on while it can; jumped pieces leave
{
  const g = empty();
  put(g, 'B7', 1);
  put(g, 'H7', 1);
  put(g, 'C6', 2);
  put(g, 'C4', 2);
  put(g, 'A1', 0);
  put(g, 'F2', 2); // somewhere for the computer to move
  const m = C.legal(g);
  assert.deepStrictEqual(paths(m), [P('B7', 'D5', 'B3')], 'the only move is the double jump');
  assert.ok(!C.play(g, P('H7', 'G6')), 'a step when a jump is on');
  assert.ok(!C.play(g, P('B7', 'D5')), 'stopping halfway');
  const rec = C.play(g, P('B7', 'D5', 'B3'));
  assert.deepStrictEqual(rec.caps.sort(), P('C6', 'C4').sort());
  assert.strictEqual(g.board[cell('C6')] + g.board[cell('C4')], 0);
  assert.strictEqual(g.board[cell('B3')], 1);
}

// a man crowned mid-jump stops there
{
  const g = empty();
  put(g, 'D3', 1);
  put(g, 'C2', 2);
  put(g, 'C2', 2);
  put(g, 'D2', 0);
  put(g, 'E2', 0);
  put(g, 'H8', 2); // still has a piece afterwards
  // after D3xB1 a king could jump on, but crowning ends the move
  put(g, 'A2', 0);
  const m = C.legal(g);
  assert.deepStrictEqual(paths(m), [P('D3', 'B1')]);
  assert.ok(m[0].crown);
  C.play(g, P('D3', 'B1'));
  assert.strictEqual(g.board[cell('B1')], 3, 'crowned');
}
{
  // crowned on a plain step too
  const g = empty();
  put(g, 'C2', 1);
  put(g, 'H8', 2);
  C.play(g, P('C2', 'B1'));
  assert.strictEqual(g.board[cell('B1')], 3);
}

// a piece can't be jumped twice; kings jump backward
{
  const g = empty();
  put(g, 'D3', 3);
  put(g, 'E4', 2);
  put(g, 'G4', 2);
  put(g, 'G2', 2);
  put(g, 'E2', 2);
  const longest = Math.max(...C.legal(g).map((m) => m.caps.length));
  assert.strictEqual(longest, 4, 'round the square once');
  for (const m of C.legal(g)) assert.strictEqual(new Set(m.caps).size, m.caps.length);
}

// winning: no pieces, or no moves
{
  const g = empty();
  put(g, 'C4', 1);
  put(g, 'D3', 2);
  put(g, 'H8', 0);
  const rec = C.play(g, P('C4', 'E2'));
  assert.ok(rec.over && g.result === YOU, 'took the last piece');
  const h = empty(CPU);
  put(h, 'A8', 1); // blocked in: B7 has an o man and C6 behind it is taken
  put(h, 'B7', 2);
  put(h, 'C6', 2);
  put(h, 'H2', 2);
  C.play(h, P('H2', 'G3'));
  assert.strictEqual(h.result, CPU, 'you have no move');
}

// the 40-move draw: only kings moving, no jumps
{
  const g = empty();
  put(g, 'A8', 3);
  put(g, 'H1', 4);
  const a = P('A8', 'B7');
  const b = P('H1', 'G2');
  for (let k = 0; k < C.QUIET_DRAW / 4; k++) {
    C.play(g, a);
    C.play(g, b);
    C.play(g, [a[1], a[0]]);
    C.play(g, [b[1], b[0]]);
  }
  assert.strictEqual(g.result, 'draw');
}

// random games: replay, history and save validation agree; the AI moves legally
for (let k = 0; k < 40; k++) {
  const rnd = rng(k + 1);
  const g = C.newGame(k % 2 ? CPU : YOU);
  while (!g.result && g.moves.length < 400) {
    const ms = C.legal(g);
    const path = k % 4 === 0 ? C.aiMove(g, 'easy', rnd) : ms[Math.floor(rnd() * ms.length)].path;
    assert.ok(C.play(g, path));
  }
  const save = { ...g, level: 'medium' };
  assert.ok(C.valid(JSON.parse(JSON.stringify(save))), `game ${k}`);
  assert.strictEqual(C.history(g.first, g.moves).length, g.moves.length);
  const bad = JSON.parse(JSON.stringify(save));
  bad.board[1] = (bad.board[1] + 1) % 5;
  assert.ok(!C.valid(bad));
}
assert.ok(!C.valid(null));

// the computer takes a free piece and doesn't hand one over
{
  const g = empty(CPU);
  put(g, 'D3', 2);
  put(g, 'E4', 1);
  put(g, 'A8', 1);
  assert.deepStrictEqual(C.aiMove(g, 'medium'), P('D3', 'F5'), 'forced anyway');
  const h = empty(CPU);
  put(h, 'B1', 2);
  put(h, 'F1', 2);
  put(h, 'C4', 1);
  put(h, 'H8', 1);
  // B1-C2 walks into C4? no: C2 is jumped from... D3. Keep it simple: Medium never loses a man for nothing
  for (let t = 0; t < 10; t++) {
    const path = C.aiMove(h, 'hard', rng(t));
    const after = C.apply(h.board, C.legal(h).find((m) => C.samePath(m.path, path)));
    const reply = C.movesFor(after, YOU);
    assert.ok(!reply.some((m) => m.caps.length), 'no free piece for you');
  }
}

console.log('checkers engine: all checks passed');

if (process.argv.includes('--match')) {
  const match = (a, b, games) => {
    const tally = { [a]: 0, [b]: 0, draw: 0 };
    let slow = 0;
    for (let k = 0; k < games; k++) {
      const rnd = rng(k * 7 + 3);
      const g = C.newGame(k % 2 ? CPU : YOU);
      const lv = { [YOU]: k % 4 < 2 ? a : b, [CPU]: k % 4 < 2 ? b : a };
      // a couple of random opening moves so the games differ
      for (let r = 0; r < 2 && !g.result; r++) {
        const ms = C.legal(g);
        C.play(g, ms[Math.floor(rnd() * ms.length)].path);
      }
      while (!g.result && g.moves.length < 300) {
        const t = Date.now();
        C.play(g, C.aiMove(g, lv[g.turn], rnd));
        slow = Math.max(slow, Date.now() - t);
      }
      tally[g.result === 'draw' || !g.result ? 'draw' : lv[g.result]]++;
    }
    console.log(`${a} vs ${b}:`, tally, `slowest move ${slow}ms`);
  };
  match('easy', 'medium', 20);
  match('medium', 'hard', 20);
}

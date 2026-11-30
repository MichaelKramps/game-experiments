// Checkers (American rules, 8×8): the rules and the computer player, with no
// DOM, so tools/check-engine.js can run it under node. See DESIGN.md.
//
// The board is 64 cells, index y*8+x (A1 is 0, H8 is 63). Pieces stand on the
// shaded squares, where x+y is odd. A cell holds 0 (empty), 1 (your man, x),
// 2 (the computer's man, o), 3 (your king, X) or 4 (the computer's king, O).
// You are 1 and start on rows 6–8, moving up; the computer is 2 and starts
// on rows 1–3, moving down.
//
// A move is a path of cells: [from, to] for a step, or [from, land, land…]
// for a jump. Jumping is forced, and a jump must go on while it can. A man
// that reaches the far row becomes a king, and that ends its move. A side
// with no move (or no pieces) loses. 40 moves each with no jump and no man
// moving is a draw.

const Checkers = (() => {
  const N = 8;
  const YOU = 1;
  const CPU = 2;
  const QUIET_DRAW = 80; // plies with no jump and no man move: a draw

  const LEVELS = {
    easy: { name: 'Easy', depth: 1, random: 0.35 },
    medium: { name: 'Medium', depth: 4 },
    hard: { name: 'Hard', depth: 8, budget: 350 }, // ms: a deeper search that runs over is dropped
  };

  const owner = (v) => (v ? ((v - 1) % 2) + 1 : 0);
  const isKing = (v) => v > 2;
  const crown = (p) => p + 2;
  const dark = (i) => ((i % N) + Math.floor(i / N)) % 2 === 1;
  const forward = (p) => (p === YOU ? -1 : 1);
  const lastRow = (p) => (p === YOU ? 0 : N - 1);

  function newGame(first = YOU) {
    const board = Array(N * N).fill(0);
    for (let i = 0; i < N * N; i++) {
      if (!dark(i)) continue;
      const y = Math.floor(i / N);
      if (y < 3) board[i] = CPU;
      else if (y > 4) board[i] = YOU;
    }
    return { board, first, turn: first, moves: [], quiet: 0, result: null };
  }

  const dirsFor = (v) => {
    const f = forward(owner(v));
    return isKing(v) ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[-1, f], [1, f]];
  };
  const at = (x, y) => (x >= 0 && x < N && y >= 0 && y < N ? y * N + x : -1);

  // Every jump sequence for the piece on s. The jumped pieces stay on the
  // board until the move ends (they can't be jumped twice), and a man that
  // lands on the far row is crowned and stops.
  function jumpsFrom(board, s) {
    const v = board[s];
    const p = owner(v);
    const out = [];
    const walk = (cur, path, caps) => {
      let more = false;
      const x = cur % N;
      const y = Math.floor(cur / N);
      for (const [dx, dy] of dirsFor(v)) {
        const mid = at(x + dx, y + dy);
        const land = at(x + 2 * dx, y + 2 * dy);
        if (mid < 0 || land < 0) continue;
        if (owner(board[mid]) !== 3 - p || caps.includes(mid)) continue;
        if (board[land] && land !== s) continue; // the moving piece has left s
        more = true;
        const path2 = [...path, land];
        const caps2 = [...caps, mid];
        if (!isKing(v) && Math.floor(land / N) === lastRow(p)) out.push({ path: path2, caps: caps2, crown: true });
        else walk(land, path2, caps2);
      }
      if (!more && caps.length) out.push({ path, caps, crown: false });
    };
    walk(s, [s], []);
    return out;
  }

  function stepsFrom(board, s) {
    const v = board[s];
    const x = s % N;
    const y = Math.floor(s / N);
    const out = [];
    for (const [dx, dy] of dirsFor(v)) {
      const t = at(x + dx, y + dy);
      if (t >= 0 && !board[t]) out.push({ path: [s, t], caps: [], crown: !isKing(v) && Math.floor(t / N) === lastRow(owner(v)) });
    }
    return out;
  }

  // All legal moves for p: jumps if there are any (they're forced), otherwise steps.
  function movesFor(board, p) {
    const jumps = [];
    for (let s = 0; s < N * N; s++) if (owner(board[s]) === p) jumps.push(...jumpsFrom(board, s));
    if (jumps.length) return jumps;
    const steps = [];
    for (let s = 0; s < N * N; s++) if (owner(board[s]) === p) steps.push(...stepsFrom(board, s));
    return steps;
  }

  const legal = (g) => (g.result ? [] : movesFor(g.board, g.turn));
  const samePath = (a, b) => a.length === b.length && a.every((c, k) => c === b[k]);

  function apply(board, m) {
    const next = board.slice();
    const from = m.path[0];
    const to = m.path[m.path.length - 1];
    const v = next[from];
    next[from] = 0;
    for (const c of m.caps) next[c] = 0;
    next[to] = m.crown ? crown(owner(v)) : v;
    return next;
  }

  function counts(board) {
    const c = { [YOU]: { men: 0, kings: 0 }, [CPU]: { men: 0, kings: 0 } };
    for (const v of board) if (v) c[owner(v)][isKing(v) ? 'kings' : 'men']++;
    return c;
  }

  // Play a path for whoever's turn it is. Returns a record, or null:
  //   path, caps, crown, player, piece (what moved, before crowning), over.
  function play(g, path) {
    if (g.result || !Array.isArray(path)) return null;
    const m = legal(g).find((x) => samePath(x.path, path));
    if (!m) return null;
    const p = g.turn;
    const piece = g.board[path[0]];
    g.board = apply(g.board, m);
    g.moves.push(m.path.slice());
    g.quiet = m.caps.length || !isKing(piece) ? 0 : g.quiet + 1;
    const rec = { path: m.path.slice(), caps: m.caps.slice(), crown: m.crown, player: p, piece, over: false };
    g.turn = 3 - p;
    if (!movesFor(g.board, g.turn).length) g.result = p;
    else if (g.quiet >= QUIET_DRAW) g.result = 'draw';
    if (g.result) rec.over = true;
    return rec;
  }

  // Rebuild a game from who went first and its moves. Null if one is illegal.
  function replay(first, moves) {
    const g = newGame(first);
    for (const path of moves) if (!play(g, path)) return null;
    return g;
  }

  // Each move's record, for the Moves log.
  function history(first, moves) {
    const g = newGame(first);
    return moves.map((path) => play(g, path));
  }

  // ---------------------------------------------------------------------------
  // The computer: negamax with alpha-beta, searching on while a jump is
  // pending so it never stops in the middle of a trade. A position is scored
  // by material (man 100, king 160), how far men have come, men still
  // guarding the home row, and pieces in the middle.

  const MAN = 100;
  const KING = 160;
  const WIN = 100000;

  function evaluate(board, p) {
    let s = 0;
    let pieces = 0;
    for (let i = 0; i < N * N; i++) {
      const v = board[i];
      if (!v) continue;
      pieces++;
      const o = owner(v);
      const y = Math.floor(i / N);
      const x = i % N;
      let w = isKing(v) ? KING : MAN;
      if (!isKing(v)) {
        const adv = o === YOU ? N - 1 - y : y; // rows come so far
        w += adv * 3;
        if (adv === 0) w += 6; // the home row keeps the other side from crowning
      }
      if (x >= 2 && x <= 5 && y >= 2 && y <= 5) w += 4;
      s += o === p ? w : -w;
    }
    // ahead in material: trading down is good, so fewer pieces counts for the leader
    const ahead = Math.sign(s);
    return s + ahead * (24 - pieces);
  }

  // Jumps and crownings first so alpha-beta cuts sooner.
  const ordered = (moves) => moves.slice().sort((a, b) => b.caps.length + b.crown - (a.caps.length + a.crown));

  let nodes = 0;
  let deadline = Infinity; // a search past this time gives up (see aiMove)
  const TIMEOUT = {};
  function negamax(board, p, depth, alpha, beta, ply) {
    if (++nodes % 1024 === 0 && Date.now() > deadline) throw TIMEOUT;
    const moves = movesFor(board, p);
    if (!moves.length) return -WIN + ply;
    const jumping = moves[0].caps.length > 0;
    if (depth <= 0 && (!jumping || depth <= -6)) return evaluate(board, p);
    let best = -Infinity;
    for (const m of ordered(moves)) {
      const v = -negamax(apply(board, m), 3 - p, depth - 1, -beta, -alpha, ply + 1);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  function scores(g, depth) {
    const out = [];
    for (const m of legal(g)) out.push([m, -negamax(apply(g.board, m), 3 - g.turn, depth - 1, -Infinity, Infinity, 1)]);
    return out;
  }

  // The computer's move (a path). Easy looks one move ahead and sometimes
  // plays at random; Medium searches 4 moves ahead. Hard searches 2, 4, 6
  // and 8 moves ahead in turn and uses the deepest search that finished
  // within its time budget (long king endings can't go as deep).
  // Ties are broken at random.
  function aiMove(g, level = 'medium', rand = Math.random) {
    const moves = legal(g);
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0].path;
    const lv = LEVELS[level] || LEVELS.medium;
    if (lv.random && rand() < lv.random) return moves[Math.floor(rand() * moves.length)].path;
    let s;
    if (lv.budget) {
      s = scores(g, 2);
      deadline = Date.now() + lv.budget;
      try {
        for (let d = 4; d <= lv.depth; d += 2) s = scores(g, d);
      } catch (e) {
        if (e !== TIMEOUT) throw e;
      } finally {
        deadline = Infinity;
      }
    } else s = scores(g, lv.depth);
    const top = Math.max(...s.map(([, v]) => v));
    const best = s.filter(([, v]) => v === top);
    return best[Math.floor(rand() * best.length)][0].path;
  }

  // A saved game: rebuild it from its moves and check it matches.
  function valid(s) {
    try {
      if (!s || typeof s !== 'object') return false;
      if (s.first !== YOU && s.first !== CPU) return false;
      if (!(s.level in LEVELS)) return false;
      if (!Array.isArray(s.moves) || s.moves.length > 2000) return false;
      const g = replay(s.first, s.moves);
      return !!g && g.board.every((v, i) => v === s.board?.[i]) && g.result === s.result && g.turn === s.turn;
    } catch {
      return false;
    }
  }

  const stats = () => nodes;

  return { N, YOU, CPU, LEVELS, QUIET_DRAW, owner, isKing, dark, newGame, jumpsFrom, movesFor, legal, apply, counts, play, replay, history, evaluate, scores, aiMove, valid, samePath, stats };
})();

if (typeof module !== 'undefined') module.exports = Checkers;

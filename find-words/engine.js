// find words: the puzzles, the word checks, hints and points, with no DOM, so
// tools/check-engine.js can run it under node. Needs words.js. See DESIGN.md.
//
// A puzzle is 6 or 7 different letters (puzzle #n of that size is
// PUZZLES[size][n - 1]). The slots to fill are every common word (3+
// letters) the letters make, each letter used at most once. Any other real
// word is a bonus word. You can go on to the next puzzle once you've found a
// word that uses every letter, or after giving up.
//
// A puzzle in play: { n, size, letters: [shown order], found: [word…],
//   bonus: [word…], hints: { word: letters shown }, gaveUp }

const FindWords = (() => {
  const SIZES = [6, 7];
  const POINTS = { 3: 1, 4: 2, 5: 4, 6: 6, 7: 10 };
  const BONUS_POINTS = 1;
  const ANSWERS = new Set(ANSWER_WORDS);
  const BONUS = new Set(BONUS_WORDS);
  const count = (size) => PUZZLES[size].length;
  const base = (p) => PUZZLES[p.size][p.n - 1];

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
  function shuffled(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // The letters start in an order fixed by the puzzle number, so the word
  // they came from isn't spelled out.
  function newPuzzle(n, size) {
    const p = { n, size, letters: [], found: [], bonus: [], hints: {}, gaveUp: false };
    const word = base(p);
    let order;
    const rand = seeded(n * 31 + size);
    do order = shuffled([...word], rand);
    while (order.join('') === word);
    p.letters = order;
    return p;
  }
  const randomNumber = (size, rand = Math.random) => 1 + Math.floor(rand() * count(size));

  // Every answer for this puzzle: longest first, then A to Z.
  const cache = new Map();
  function words(p) {
    const key = `${p.size}:${p.n}`;
    if (!cache.has(key)) {
      const set = new Set(base(p));
      const fits = (w) => w.length <= p.size && new Set(w).size === w.length && [...w].every((c) => set.has(c));
      cache.set(key, ANSWER_WORDS.filter(fits).sort((a, b) => b.length - a.length || (a < b ? -1 : 1)));
    }
    return cache.get(key);
  }

  const complete = (p) => p.found.length === words(p).length;
  const fullWord = (p) => p.found.some((w) => w.length === p.size);
  const canNext = (p) => p.gaveUp || fullWord(p);
  const started = (p) => p.found.length > 0 || p.bonus.length > 0 || Object.keys(p.hints).length > 0;

  const wordPoints = (p, w) => {
    const pts = POINTS[w.length];
    return p.hints[w] ? Math.floor(pts / 2) : pts;
  };
  const points = (p) => p.found.reduce((s, w) => s + wordPoints(p, w), 0) + p.bonus.length * BONUS_POINTS;
  const maxPoints = (p) => words(p).reduce((s, w) => s + POINTS[w.length], 0);

  // Try a word. Returns { ok: true, kind: 'word'|'bonus', word, points } or
  // { ok: false, error }.
  function play(p, raw) {
    const w = String(raw).trim().toLowerCase();
    if (p.gaveUp) return { ok: false, error: 'this puzzle is over: go on to the next one' };
    if (!/^[a-z]+$/.test(w)) return { ok: false, error: 'letters only' };
    if (w.length < 3) return { ok: false, error: 'words need 3 letters or more' };
    const left = [...p.letters];
    for (const c of w) {
      const k = left.indexOf(c);
      if (k < 0) return { ok: false, error: p.letters.includes(c) ? `only one ${c.toUpperCase()} in the letters` : `${c.toUpperCase()} isn't in the letters` };
      left.splice(k, 1);
    }
    if (p.found.includes(w) || p.bonus.includes(w)) return { ok: false, error: `already found ${w.toUpperCase()}` };
    if (ANSWERS.has(w)) {
      p.found.push(w);
      return { ok: true, kind: 'word', word: w, points: wordPoints(p, w) };
    }
    if (BONUS.has(w)) {
      p.bonus.push(w);
      return { ok: true, kind: 'bonus', word: w, points: BONUS_POINTS };
    }
    return { ok: false, error: `not in word list: ${w.toUpperCase()}` };
  }

  // Show the next letter of the shortest word not found yet (A to Z among
  // equals). A word never gets all its letters shown. Returns the word, or
  // null when there's nothing left to hint.
  function hint(p) {
    if (p.gaveUp) return null;
    const open = words(p)
      .filter((w) => !p.found.includes(w) && (p.hints[w] || 0) < w.length - 1)
      .sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    if (!open.length) return null;
    // among the shortest, keep going with one already started
    const shortest = open.filter((x) => x.length === open[0].length);
    const w = shortest.find((x) => p.hints[x]) || shortest[0];
    p.hints[w] = (p.hints[w] || 0) + 1;
    return w;
  }

  function giveUp(p) {
    if (p.gaveUp) return false;
    p.gaveUp = true;
    return true;
  }

  function shuffle(p, rand = Math.random) {
    let order;
    do order = shuffled(p.letters, rand);
    while (order.join('') === p.letters.join('') && new Set(p.letters).size > 1);
    p.letters = order;
  }

  // A saved puzzle: the right letters and only real finds.
  function valid(p) {
    try {
      if (!p || !SIZES.includes(p.size) || !Number.isInteger(p.n) || p.n < 1 || p.n > count(p.size)) return false;
      if (!Array.isArray(p.letters) || [...p.letters].sort().join('') !== [...base(p)].sort().join('')) return false;
      const all = words(p);
      if (!Array.isArray(p.found) || !p.found.every((w) => all.includes(w)) || new Set(p.found).size !== p.found.length) return false;
      if (!Array.isArray(p.bonus) || !p.bonus.every((w) => BONUS.has(w))) return false;
      if (!p.hints || typeof p.hints !== 'object' || !Object.entries(p.hints).every(([w, k]) => all.includes(w) && Number.isInteger(k) && k > 0 && k < w.length)) return false;
      return typeof p.gaveUp === 'boolean';
    } catch {
      return false;
    }
  }

  return { SIZES, POINTS, BONUS_POINTS, count, newPuzzle, randomNumber, words, complete, fullWord, canNext, started, wordPoints, points, maxPoints, play, hint, giveUp, shuffle, valid };
})();

if (typeof module !== 'undefined') module.exports = FindWords;

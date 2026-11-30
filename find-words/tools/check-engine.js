// Checks find words' puzzles and rules:
//   node find-words/tools/check-engine.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
// words.js declares globals with const; run it in this context's global scope.
const vm = require('vm');
vm.runInThisContext(`${fs.readFileSync(path.join(__dirname, '../words.js'), 'utf8')}; globalThis.ANSWER_WORDS = ANSWER_WORDS; globalThis.BONUS_WORDS = BONUS_WORDS; globalThis.PUZZLES = PUZZLES;`);
const F = require('../engine.js');

// every puzzle: distinct letters, its base word is an answer, a sane number of answers
for (const size of F.SIZES) {
  assert.ok(F.count(size) > 1000, `${size}-letter puzzles`);
  for (let n = 1; n <= F.count(size); n += 97) {
    const p = F.newPuzzle(n, size);
    assert.strictEqual(new Set(p.letters).size, size);
    const all = F.words(p);
    assert.ok(all.some((w) => w.length === size), 'a full-length word');
    assert.ok(all.length >= 10 && all.length <= 70, `${all.length} answers`);
    assert.ok(all.every((w, k) => !k || all[k - 1].length >= w.length), 'longest first');
  }
}

// puzzle #1 of 7 letters: the same letters every time, not spelled out
{
  const a = F.newPuzzle(1, 7);
  const b = F.newPuzzle(1, 7);
  assert.deepStrictEqual(a.letters, b.letters);
  assert.notStrictEqual(a.letters.join(''), PUZZLES[7][0]);
}

// playing words
{
  const p = F.newPuzzle(1, 6);
  const base = PUZZLES[6][0];
  const all = F.words(p);
  const three = all.find((w) => w.length === 3);
  let r = F.play(p, three.toUpperCase());
  assert.ok(r.ok && r.kind === 'word' && r.points === 1);
  r = F.play(p, three);
  assert.match(r.error, /already found/);
  assert.match(F.play(p, 'ab').error, /3 letters/);
  const missing = 'abcdefghijklmnopqrstuvwxyz'.split('').find((c) => !base.includes(c));
  assert.match(F.play(p, `${base.slice(0, 2)}${missing}`).error, /isn't in the letters/);
  assert.match(F.play(p, `${base[0]}${base[0]}${base[1]}`).error, /only one/);
  assert.ok(!F.canNext(p));
  r = F.play(p, base);
  assert.ok(r.ok && r.points === F.POINTS[6]);
  assert.ok(F.canNext(p), 'a full-length word unlocks the next puzzle');
  assert.strictEqual(F.points(p), 1 + F.POINTS[6]);
  assert.ok(F.valid(JSON.parse(JSON.stringify(p))));
}

// bonus words: real words that aren't answers
{
  let found = false;
  for (let n = 1; n <= 200 && !found; n++) {
    const p = F.newPuzzle(n, 7);
    const set = new Set(p.letters);
    const b = BONUS_WORDS.find((w) => w.length <= 7 && new Set(w).size === w.length && [...w].every((c) => set.has(c)));
    if (!b) continue;
    const r = F.play(p, b);
    assert.ok(r.ok && r.kind === 'bonus' && r.points === F.BONUS_POINTS);
    assert.ok(!F.words(p).includes(b));
    assert.strictEqual(F.points(p), F.BONUS_POINTS);
    found = true;
  }
  assert.ok(found);
}

// hints: the shortest open word, one more letter each time, never all of it; half points
{
  const p = F.newPuzzle(5, 6);
  const shortest = F.words(p).filter((w) => w.length === 3).sort()[0];
  assert.strictEqual(F.hint(p), shortest);
  assert.strictEqual(F.hint(p), shortest);
  assert.strictEqual(p.hints[shortest], 2);
  assert.notStrictEqual(F.hint(p), shortest, 'never the whole word');
  const r = F.play(p, shortest);
  assert.strictEqual(r.points, 0, 'half of 1, rounded down');
  // hinting runs out
  let k = 0;
  while (F.hint(p) && k < 1000) k++;
  assert.ok(k < 1000);
  assert.ok(F.valid(JSON.parse(JSON.stringify(p))));
}

// giving up ends the puzzle and unlocks the next
{
  const p = F.newPuzzle(9, 6);
  assert.ok(F.giveUp(p));
  assert.ok(F.canNext(p));
  assert.match(F.play(p, F.words(p)[0]).error, /over/);
  assert.strictEqual(F.hint(p), null);
}

// shuffle keeps the letters
{
  const p = F.newPuzzle(3, 7);
  const before = [...p.letters].sort().join('');
  F.shuffle(p);
  assert.strictEqual([...p.letters].sort().join(''), before);
}

// saved puzzles
{
  const p = F.newPuzzle(2, 6);
  assert.ok(F.valid(p));
  assert.ok(!F.valid({ ...p, n: 0 }));
  assert.ok(!F.valid({ ...p, letters: ['z', 'z', 'z', 'z', 'z', 'z'] }));
  assert.ok(!F.valid({ ...p, found: ['zzz'] }));
  assert.ok(!F.valid({ ...p, size: 5 }));
}

console.log(`ok: ${F.count(6)} six-letter and ${F.count(7)} seven-letter puzzles`);

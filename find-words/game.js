// find words: a word unscramble game in a fake terminal. Make words from 6 or
// 7 letters; the blanks show how many words of each length are left. A word
// using every letter unlocks the next puzzle. Rules live in engine.js; this
// file draws the terminal. See DESIGN.md.

(() => {
  const F = FindWords;
  const STORAGE_KEY = 'find-words';
  const USER = 'kramps';
  const HOST = 'fw';
  const COMMAND = 'find words';

  // Shown on the rules screen, one line each ('' for a blank line).
  const RULES = [
    'Make as many words as you can from the letters.',
    '',
    'Words need 3 letters or more, and each letter can be used once.',
    'The blanks show how many words of each length there are.',
    '',
    'Find a word that uses every letter to unlock the next puzzle.',
    'Stuck? Give up to see every word and go on.',
    '',
    'Points: 3 letters 1 · 4 letters 2 · 5 letters 4 · 6 letters 6 · 7 letters 10.',
    'Real words that aren’t in the blanks are bonus words, 1 point each.',
    'A hint shows the next letter of a word, and that word scores half.',
    '',
    'Keys: Enter submits (or goes on, when the prompt is empty) · Space shuffles',
    '      ? hints · Esc gives up · Tab shows these rules',
    'Flags: --letters 6|7 · --puzzle <number> · --shuffle · --hint · --next · --give-up',
    '',
    'Word lists: SCOWL, Copyright 2000-2018 Kevin Atkinson and others.',
  ];

  const statusEl = document.getElementById('status');
  const viewEl = document.getElementById('view');
  const hintsEl = document.getElementById('hints');
  const titleEl = document.getElementById('window-title');
  const shell = (cmd) => `${KG.prompt(USER, HOST, '~')}${cmd}`;
  const fmt = (n) => n.toLocaleString('en-US');

  // ---------------------------------------------------------------------------
  // Saved state: the puzzle in play, the letter count for new puzzles, stats.

  const saved = load();
  function load() {
    let data = null;
    try {
      data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch {
      // storage unavailable or corrupt: start fresh
    }
    return {
      size: F.SIZES.includes(data?.size) ? data.size : 6,
      puzzle: F.valid(data?.puzzle) ? data.puzzle : null,
      stats: { puzzles: 0, perfect: 0, gaveUp: 0, percent: 0, points: 0, hints: 0, ...data?.stats },
    };
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // storage unavailable — progress lasts for this page only
    }
  }

  function puzzle() {
    if (!saved.puzzle) {
      saved.puzzle = F.newPuzzle(F.randomNumber(saved.size), saved.size);
      save();
    }
    return saved.puzzle;
  }

  // ---------------------------------------------------------------------------
  // Drawing helpers

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const line = (text, className = '') => el('div', `line ${className}`.trim(), text);
  const gap = () => el('div', 'gap');

  function setStatus(right) {
    const left = KG.pick({ value: KG.path(`C:/Users/${USER}`), power: `${USER}@${HOST}:~` });
    statusEl.replaceChildren(el('span', '', left), el('span', '', right));
    titleEl.textContent = KG.pick({ value: `Terminal — ${COMMAND}`, quality: `${COMMAND} — ${USER} — zsh`, power: `${USER}@${HOST}: ~` });
  }

  // Each hint is [label, key, action], shown as "Label - Key" and clickable.
  function setHints(hints) {
    hintsEl.replaceChildren(
      ...hints.map(([label, key, action]) => {
        const btn = el('button', '', key ? `${label} - ${key}` : label);
        btn.type = 'button';
        btn.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the prompt
        btn.addEventListener('click', () => action());
        return btn;
      }),
    );
  }

  function statsLine() {
    const s = saved.stats;
    if (!s.puzzles) return line('no puzzles finished yet', 'dim');
    return line(`puzzles ${fmt(s.puzzles)} · perfect ${fmt(s.perfect)} · avg found ${Math.round(s.percent / s.puzzles)}% · points ${fmt(s.points)}`, 'dim');
  }

  // The blanks, one line per word length, longest first. Found words show in
  // full; hinted ones show their letters so far; after giving up, missed
  // words show dimmed.
  function slots(p, fresh, reveal) {
    const all = F.words(p);
    const box = el('div', 'slots');
    for (let len = p.size; len >= 3; len--) {
      const list = all.filter((w) => w.length === len);
      if (!list.length) continue;
      const row = el('div', 'slot-row');
      row.append(el('span', 'slot-len dim', `${len}`));
      const cells = el('span', 'slot-words');
      for (const w of list) {
        let text;
        let cls = 'slot';
        if (p.found.includes(w)) {
          text = w.toUpperCase();
          cls += w === fresh ? ' found fresh' : ' found';
          if (p.hints[w]) cls += ' hinted';
        } else if (reveal) {
          text = w.toUpperCase();
          cls += ' missed';
        } else {
          const k = p.hints[w] || 0;
          text = w.slice(0, k).toUpperCase() + '░'.repeat(len - k);
          cls += k ? ' blank part' : ' blank';
        }
        cells.append(el('span', cls, text));
      }
      row.append(cells);
      box.append(row);
    }
    return box;
  }

  function totals(p) {
    const all = F.words(p);
    const parts = [`found ${p.found.length}/${all.length}`, `points ${F.points(p)}`];
    const node = line(parts.join(' · '));
    if (p.bonus.length) node.append(el('span', 'dim', ` · bonus ${p.bonus.map((w) => w.toUpperCase()).join(' ')}`));
    return node;
  }

  // ---------------------------------------------------------------------------
  // Screens: 'play' ⇄ 'rules', 'play' → 'summary' → 'play'

  let screen = 'play';
  let redraw = null;
  let messages = []; // [text, class] lines under the totals
  let fresh = null; // the word just found (it flashes)
  let confirmGiveUp = false;

  function say(text, cls = '') {
    messages = [[text, cls]];
  }

  function showPlay() {
    screen = 'play';
    redraw = showPlay;
    const p = puzzle();
    const all = F.words(p);
    setStatus(`puzzle #${fmt(p.n)} · ${p.size} letters`);

    const nodes = [line(shell(`${COMMAND} --in ${p.letters.join('').toUpperCase()}`), 'dim'), gap()];
    const letters = el('div', 'letters');
    letters.append(el('span', 'dim', 'letters '));
    for (const c of p.letters) {
      const b = el('button', 'tile', c.toUpperCase());
      b.type = 'button';
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        const input = viewEl.querySelector('.prompt input');
        if (input && !p.gaveUp) {
          input.value += c;
          input.dispatchEvent(new Event('input'));
        }
      });
      letters.append(b);
    }
    nodes.push(letters, gap(), slots(p, fresh, p.gaveUp), gap(), totals(p));
    if (!saved.stats.puzzles && !F.started(p) && !messages.length) say(`type words from the letters and press Enter · find a ${p.size}-letter word to unlock the next puzzle · Tab for the rules`, 'dim');
    if (F.complete(p) && !messages.length) say(`every word found! press Enter for the next puzzle`, 'good');
    for (const [text, cls] of messages) nodes.push(line(text, cls));

    const prompt = el('label', 'prompt');
    const input = el('input');
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.maxLength = 24;
    input.setAttribute('aria-label', 'Word');
    prompt.append(el('span', '', 'words>'), input);
    nodes.push(prompt);

    viewEl.replaceChildren(...nodes);
    viewEl.scrollTop = viewEl.scrollHeight;
    input.focus();
    fresh = null;

    const footer = () => {
      const empty = !input.value.trim();
      const hints = [];
      if (empty && F.canNext(p)) hints.push(['Next', 'Enter', () => submit('')]);
      else hints.push(['Submit', 'Enter', () => submit(input.value)]);
      if (!p.gaveUp) hints.push(['Shuffle', 'Space', () => run(doShuffle)], ['Hint', '?', () => run(doHint)], ['Give up', 'Esc', () => run(askGiveUp)]);
      const other = p.size === 6 ? 7 : 6;
      hints.push([`${other} letters`, '', () => run(() => setSize(other))], ['Rules', 'Tab', showRules]);
      setHints(hints);
    };
    footer();
    // Only the puzzle's letters, each as many times as it's there (anything
    // else isn't printed), plus what a --flag needs.
    const usable = (v) => {
      const left = [...p.letters];
      return [...v]
        .filter((c) => {
          const k = left.indexOf(c);
          if (k < 0) return false;
          left.splice(k, 1);
          return true;
        })
        .join('');
    };
    input.addEventListener('input', () => {
      const v = input.value.toLowerCase();
      const clean = v.startsWith('-') ? v.replace(/[^a-z0-9 -]/g, '') : usable(v.replace(/[^a-z]/g, ''));
      if (clean !== input.value) {
        const at = Math.max(0, (input.selectionStart ?? v.length) - (v.length - clean.length));
        input.value = clean;
        input.setSelectionRange(at, at);
      }
      footer();
    });
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const flag = input.value.startsWith('-');
      if (e.key !== 'Escape') confirmGiveUp = false;
      if (e.key === 'Enter') {
        e.preventDefault();
        submit(input.value);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        showRules();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        run(askGiveUp);
      } else if (e.key === ' ' && !flag) {
        e.preventDefault();
        run(doShuffle, input.value);
      } else if (e.key === '?' && !flag) {
        e.preventDefault();
        run(doHint, input.value);
      }
    });
  }

  // Do something, save and redraw, keeping what was typed.
  function run(fn, keep = '') {
    fn();
    save();
    if (screen !== 'play') return;
    showPlay();
    const input = viewEl.querySelector('.prompt input');
    if (input && keep) {
      input.value = keep;
      input.dispatchEvent(new Event('input'));
    }
  }

  function doShuffle() {
    const p = puzzle();
    if (p.gaveUp) return;
    F.shuffle(p);
    messages = [];
  }

  function doHint() {
    const p = puzzle();
    const w = F.hint(p);
    if (!w) return say(p.gaveUp ? 'this puzzle is over: press Enter for the next one' : 'no more hints: every word left already shows all but its last letter', 'warn');
    saved.stats.hints++;
    say(`hint: ${w.slice(0, p.hints[w]).toUpperCase()}${'░'.repeat(w.length - p.hints[w])} (that word now scores half)`, 'dim');
  }

  function askGiveUp() {
    const p = puzzle();
    if (p.gaveUp) return say('already given up: press Enter for the next puzzle', 'dim');
    if (!confirmGiveUp) {
      confirmGiveUp = true;
      return say('give up? press Esc again to see every word and go on', 'warn');
    }
    confirmGiveUp = false;
    F.giveUp(p);
    say(`gave up. the missed words are dimmed · press Enter for the next puzzle`, 'warn');
  }

  // A new size or puzzle number takes over only when this puzzle hasn't
  // been started, or is finished (a full-length word or given up).
  function blocked(p) {
    if (!F.started(p) || F.canNext(p)) return null;
    return `find a ${p.size}-letter word first (or press Esc to give up)`;
  }
  function setSize(size) {
    const p = puzzle();
    const why = blocked(p);
    if (why) return say(why, 'warn');
    saved.size = size;
    if (F.started(p)) return finish(F.newPuzzle(F.randomNumber(size), size));
    saved.puzzle = F.newPuzzle(F.randomNumber(size), size);
    say(`${size} letters from now on`, 'dim');
  }
  function goTo(n) {
    const p = puzzle();
    const size = saved.size;
    if (!Number.isInteger(n) || n < 1 || n > F.count(size)) return say(`puzzles go from 1 to ${fmt(F.count(size))} (${size} letters)`, 'warn');
    const why = blocked(p);
    if (why) return say(why, 'warn');
    if (F.started(p)) return finish(F.newPuzzle(n, size));
    saved.puzzle = F.newPuzzle(n, size);
    messages = [];
  }

  const FLAGS = {
    '--shuffle': () => doShuffle(),
    '--hint': () => doHint(),
    '--next': () => submit(''),
    '--give-up': () => {
      confirmGiveUp = true;
      askGiveUp();
    },
    '--help': () => showRules(),
    '--rules': () => showRules(),
  };

  function submit(raw) {
    const p = puzzle();
    const text = raw.trim().toLowerCase();
    if (!text) {
      if (F.canNext(p)) return finish();
      return run(() => say(`find a ${p.size}-letter word to unlock the next puzzle (or press Esc to give up)`, 'dim'));
    }
    if (text.startsWith('-')) {
      const [flag, arg] = text.split(/\s+/);
      if (flag === '--letters') return run(() => (F.SIZES.includes(+arg) ? setSize(+arg) : say('--letters takes 6 or 7', 'warn')));
      if (flag === '--puzzle') return run(() => goTo(+String(arg).replace(/[#,]/g, '')));
      if (FLAGS[flag]) return run(FLAGS[flag]);
      return run(() => say(`unknown flag ${flag} · Tab shows the rules`, 'warn'));
    }
    const r = F.play(p, text);
    run(() => {
      if (!r.ok) return say(r.error, 'warn');
      fresh = r.kind === 'word' ? r.word : null;
      const unlock = r.kind === 'word' && r.word.length === p.size && p.found.filter((w) => w.length === p.size).length === 1;
      if (r.kind === 'bonus') say(`bonus word: ${r.word.toUpperCase()} +${r.points}`, 'good');
      else if (F.complete(p)) say(`${r.word.toUpperCase()} +${r.points} · every word found! press Enter for the next puzzle`, 'good');
      else say(`${r.word.toUpperCase()} +${r.points}${unlock ? ' · next puzzle unlocked (press Enter on an empty prompt to go on)' : ''}`, 'good');
    });
  }

  // Leave the puzzle: count it, then show the summary. `next` is the puzzle
  // to go to (a random one of the current size by default).
  function finish(next = null) {
    const p = puzzle();
    const s = saved.stats;
    const all = F.words(p);
    s.puzzles++;
    if (F.complete(p)) s.perfect++;
    if (p.gaveUp) s.gaveUp++;
    s.percent += Math.round((p.found.length / all.length) * 100);
    s.points += F.points(p);
    let n = next;
    if (!n) {
      do n = F.newPuzzle(F.randomNumber(saved.size), saved.size);
      while (n.n === p.n && n.size === p.size && F.count(saved.size) > 1);
    }
    saved.puzzle = n;
    messages = [];
    save();
    showSummary(p);
  }

  function showSummary(p) {
    screen = 'summary';
    redraw = () => showSummary(p);
    const all = F.words(p);
    const pct = Math.round((p.found.length / all.length) * 100);
    setStatus(`puzzle #${fmt(p.n)} · done`);
    setHints([['Next puzzle', 'Enter', showPlay], ['Rules', 'Tab', showRules]]);
    const missed = all.length - p.found.length;
    viewEl.replaceChildren(
      line(shell(`${COMMAND} --in ${p.letters.join('').toUpperCase()} --summary`), 'dim'),
      gap(),
      slots(p, null, true),
      gap(),
      line(`found ${p.found.length}/${all.length} (${pct}%) · points ${F.points(p)} of ${F.maxPoints(p)}${p.bonus.length ? ` · bonus ${p.bonus.length}` : ''}`),
      line(missed ? `missed ${missed} word${missed > 1 ? 's' : ''} (dimmed above)` : 'every word found. perfect.', missed ? 'dim' : 'good'),
      gap(),
      statsLine(),
    );
  }

  function showRules() {
    const from = screen === 'summary' ? redraw : showPlay;
    screen = 'rules';
    redraw = showRules;
    setStatus('');
    setHints([['Back', 'Tab', () => from()]]);
    rulesBack = from;
    viewEl.replaceChildren(line(shell(`${COMMAND} --help`), 'dim'), gap(), ...RULES.map((t) => (t ? line(t) : gap())), gap(), statsLine());
  }
  let rulesBack = showPlay;

  // ---------------------------------------------------------------------------
  // Keyboard outside the prompt

  document.addEventListener('keydown', (e) => {
    if (screen === 'rules' && e.key === 'Tab') {
      e.preventDefault();
      rulesBack();
    } else if (screen === 'summary' && e.key === 'Enter') {
      e.preventDefault();
      showPlay();
    } else if (screen === 'summary' && e.key === 'Tab') {
      e.preventDefault();
      showRules();
    } else if (screen === 'play' && !e.target.closest('input')) {
      viewEl.querySelector('.prompt input')?.focus();
    }
  });
  viewEl.addEventListener('click', (e) => {
    if (screen === 'play' && !e.target.closest('button')) viewEl.querySelector('.prompt input')?.focus();
  });

  KG.onChange(() => redraw?.());
  showPlay();
})();

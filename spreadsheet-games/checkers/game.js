// Spreadsheet Checkers: the board is the range A1:H8 on the Board tab, you
// are x (kings X) and the computer is o (kings O). Click a piece, then a
// highlighted cell; a jump of several hops is clicked one hop at a time. The
// computer's moves hop across the board. The Moves tab logs each move. The
// rules and the computer are in engine.js. See DESIGN.md.

(() => {
  const C = Checkers;
  const KEY = 'spreadsheet-checkers'; // + '-game', '-settings', '-record', '-window'
  const MIN_THINK = 450; // the computer never answers faster than this (ms)
  const HOP_MS = 180; // the computer's piece takes one hop every HOP_MS
  const { N, YOU, CPU } = C;

  const $ = (id) => document.getElementById(id);
  const grid = $('grid');
  const wrap = $('wrap');
  const win = $('sheet');

  // ---------------------------------------------------------------------------
  // Storage (all optional: the game works without it)

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage unavailable — progress lasts for this page only
    }
  }

  // ---------------------------------------------------------------------------
  // State
  //
  // g: the game from engine.js plus level and counted (the result is in the
  // record). settings: level, first ('alternate' | 'you' | 'cpu') and next
  // (who goes first in the next game when taking turns).

  const FIRSTS = ['alternate', 'you', 'cpu'];
  const s0 = read(`${KEY}-settings`) || {};
  const settings = {
    level: s0.level in C.LEVELS ? s0.level : 'medium',
    first: FIRSTS.includes(s0.first) ? s0.first : 'alternate',
    next: s0.next === CPU ? CPU : YOU,
  };

  let g;
  let last = null; // the last move's record (its path stays highlighted)
  let pick = null; // your move so far: the cells clicked, starting with the piece
  let thinking = null; // a pending computer move's timer
  let anim = null; // the computer's move being shown: { view, at, hops, rec, timer, then }
  let flash = null; // a short status-bar message: { text, timer }
  let tab = 'board';
  const sels = { board: { x: 0, y: 5 }, moves: { x: 0, y: 0 } };

  const saveSettings = () => write(`${KEY}-settings`, settings);
  const save = () => write(`${KEY}-game`, g);
  const level = () => C.LEVELS[g.level];
  const players = () => C.history(g.first, g.moves).map((r) => r.player);
  const yourMoves = () => players().filter((p) => p === YOU).length;
  const firstFor = () => (settings.first === 'you' ? YOU : settings.first === 'cpu' ? CPU : settings.next);

  function newGame() {
    stop();
    const first = firstFor();
    if (settings.first === 'alternate') settings.next = first === YOU ? CPU : YOU;
    saveSettings();
    g = { ...C.newGame(first), level: settings.level, counted: false };
    last = null;
    pick = null;
    sels.board = { x: 0, y: 5 };
    save();
    render();
    schedule();
  }

  // Your record on each level: { medium: { w, l, d } }
  function record(lv) {
    const r = (read(`${KEY}-record`) || {})[lv] || {};
    return { w: r.w | 0, l: r.l | 0, d: r.d | 0 };
  }
  function count() {
    if (!g.result || g.counted) return;
    const all = read(`${KEY}-record`) || {};
    const r = record(g.level);
    if (g.result === YOU) r.w++;
    else if (g.result === CPU) r.l++;
    else r.d++;
    all[g.level] = r;
    write(`${KEY}-record`, all);
    g.counted = true;
  }

  // ---------------------------------------------------------------------------
  // Moves

  const myTurn = () => !g.result && g.turn === YOU && !thinking && !anim;
  // Your legal moves that start with the cells clicked so far.
  const candidates = () => (pick ? C.legal(g).filter((m) => pick.every((c, k) => m.path[k] === c)) : []);
  // Where the picked piece can go next.
  const nextCells = () => [...new Set(candidates().map((m) => m.path[pick.length]).filter((c) => c !== undefined))];
  const canStart = (i) => C.legal(g).some((m) => m.path[0] === i);
  const mustJump = () => myTurn() && C.legal(g)[0]?.caps.length > 0;

  // Click (or Enter on) cell i on your turn.
  function clickCell(i) {
    if (!myTurn()) return;
    const v = g.board[i];
    if (pick && nextCells().includes(i)) {
      pick = [...pick, i];
      const done = candidates().find((m) => m.path.length === pick.length);
      if (done) playYours(done.path);
      else render(); // a jump goes on: pick the next hop
      return;
    }
    if (pick && pick.length > 1) {
      showFlash(`Keep jumping: ${nextCells().map(cellRef).join(' or ')}. Esc starts the move over.`);
      return;
    }
    if (C.owner(v) === YOU) {
      if (canStart(i)) pick = pick && pick[0] === i ? null : [i];
      else {
        pick = null;
        if (mustJump()) {
          const who = [...new Set(C.legal(g).map((m) => cellRef(m.path[0])))];
          showFlash(`You have to jump: ${who.join(' or ')} can take an o.`);
        } else showFlash(`${cellRef(i)} has no move.`);
      }
      render();
      return;
    }
    if (pick) {
      pick = null;
      render();
    } else if (v) showFlash(`${cellRef(i)} is the computer's.`);
  }

  function playYours(path) {
    pick = null;
    clearTimeout(flash?.timer);
    flash = null;
    last = C.play(g, path);
    count();
    save();
    render();
    schedule();
  }

  // The computer moves after a short pause, so the move doesn't feel instant
  // and "Calculating…" shows while it thinks. Its piece then hops along the
  // path, taking each piece it jumps.
  function schedule() {
    if (g.result || g.turn !== CPU || thinking || anim) return;
    const start = Date.now();
    thinking = setTimeout(() => {
      const path = C.aiMove(g, g.level);
      thinking = setTimeout(() => {
        thinking = null;
        const before = g.board.slice();
        const rec = C.play(g, path);
        count();
        save();
        anim = { view: before, at: 0, rec };
        anim.timer = setInterval(hop, HOP_MS);
        render();
      }, Math.max(0, MIN_THINK - (Date.now() - start)));
    }, 30);
    render();
  }

  function hop() {
    const { view, rec } = anim;
    const from = rec.path[anim.at];
    const to = rec.path[anim.at + 1];
    if (to === undefined) {
      finishAnim();
      return;
    }
    view[to] = view[from];
    view[from] = 0;
    if (rec.caps[anim.at] !== undefined) view[rec.caps[anim.at]] = 0;
    anim.at++;
    if (anim.at === rec.path.length - 1 && rec.crown) view[to] = rec.player + 2;
    renderSheet();
  }

  // Skip to the end of the move being shown (a click or any key does this).
  function finishAnim() {
    if (!anim) return;
    clearInterval(anim.timer);
    last = anim.rec;
    anim = null;
    render();
  }

  function stop() {
    clearTimeout(thinking);
    thinking = null;
    if (anim) clearInterval(anim.timer);
    anim = null;
  }

  // Undo takes back your last move and the computer's move after it.
  function undo() {
    if (g.result || !yourMoves()) return;
    stop();
    const k = players().lastIndexOf(YOU);
    g = { ...C.replay(g.first, g.moves.slice(0, k)), level: g.level, counted: false };
    last = k ? C.history(g.first, g.moves).at(-1) : null;
    pick = null;
    save();
    render();
  }

  function showFlash(text) {
    clearTimeout(flash?.timer);
    flash = { text, timer: setTimeout(() => {
      flash = null;
      renderStatus();
    }, 2200) };
    renderStatus();
  }

  // ---------------------------------------------------------------------------
  // The sheet

  const colName = (c) => {
    let s = '';
    for (c += 1; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s;
    return s;
  };
  const ref = (x, y) => `${colName(x)}${y + 1}`;
  const cellRef = (i) => ref(i % N, Math.floor(i / N));

  const COLS = 14;
  let rows = 40; // grows when a tab needs more (see renderSheet)
  let tds = [];
  let cells = new Map(); // "x,y" → { text, cls, f } for the current tab

  function build() {
    let html = '<thead><tr><th></th>';
    for (let x = 0; x < COLS; x++) html += `<th scope="col" data-x="${x}">${colName(x)}</th>`;
    html += '</tr></thead><tbody>';
    for (let y = 0; y < rows; y++) {
      html += `<tr><th scope="row">${y + 1}</th>`;
      for (let x = 0; x < COLS; x++) html += `<td data-x="${x}" data-y="${y}"></td>`;
      html += '</tr>';
    }
    grid.innerHTML = `${html}</tbody>`;
    tds = [...grid.querySelectorAll('td')];
    sizeCells();
  }

  // Phones size the board's columns so all eight fit the width.
  function sizeCells() {
    if (KG.os() !== 'phone') {
      win.style.removeProperty('--s-cell');
      win.style.removeProperty('--s-row');
      return;
    }
    const px = Math.max(32, Math.min(48, Math.floor((wrap.clientWidth - 42) / N)));
    win.style.setProperty('--s-cell', `${px}px`);
    win.style.setProperty('--s-row', `${px}px`);
  }

  const put = (x, y, text, cls = '', f = null) => cells.set(`${x},${y}`, { text: String(text), cls, f: f ?? String(text) });

  const who = (p) => (p === YOU ? 'you' : 'computer');
  const LETTER = ['', 'x', 'o', 'X', 'O'];

  function boardSheet() {
    let board = anim ? anim.view : g.board;
    const trail = new Set(anim ? anim.rec.path.slice(0, anim.at + 1) : last?.path || []);
    let taken = new Set();
    let here = -1; // where the picked piece is now
    const dots = new Set();
    if (pick && !anim) {
      // show your jump so far: the piece on its latest cell, the pieces it
      // has jumped greyed out
      board = board.slice();
      here = pick[pick.length - 1];
      if (pick.length > 1) {
        board[here] = board[pick[0]];
        board[pick[0]] = 0;
        const m = candidates()[0];
        taken = new Set(m.caps.slice(0, pick.length - 1));
      }
      for (const c of nextCells()) dots.add(c);
    }
    const must = new Set(mustJump() && !pick ? C.legal(g).map((m) => m.path[0]) : []);
    const movable = myTurn() && !pick ? new Set(C.legal(g).map((m) => m.path[0])) : new Set();
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = y * N + x;
        const v = board[i];
        let cls = 'b';
        if (C.dark(i)) cls += ' dk';
        if (y === 0) cls += ' et';
        if (x === 0) cls += ' el';
        if (x === N - 1) cls += ' er';
        if (y === N - 1) cls += ' eb';
        if (v) cls += C.owner(v) === YOU ? ' x' : ' o';
        if (C.isKing(v)) cls += ' k';
        if (trail.has(i) && !pick) cls += ' last';
        if (i === here) cls += ' picked';
        if (dots.has(i)) cls += ' dot';
        if (taken.has(i)) cls += ' taken';
        if (must.has(i)) cls += ' must';
        if (movable.has(i) || dots.has(i)) cls += ' can';
        if (anim && i === anim.rec.path[anim.at] && anim.at) cls += ' hop';
        const f = v ? `=${C.isKing(v) ? 'KING' : 'PIECE'}("${who(C.owner(v))}","${cellRef(i)}")` : '';
        put(x, y, LETTER[v], cls, f);
      }
    }
    // the count, under the board
    const c = C.counts(board);
    put(1, N + 1, 'Pieces', 'hd c');
    put(2, N + 1, 'Kings', 'hd c');
    put(0, N + 2, 'You', 'lab');
    put(1, N + 2, c[YOU].men + c[YOU].kings, 'num c tot', '=COUNTIF(A1:H8,"x")');
    put(2, N + 2, c[YOU].kings, 'num c', '=SUMPRODUCT(--EXACT(A1:H8,"X"))');
    put(0, N + 3, 'CPU', 'lab o');
    put(1, N + 3, c[CPU].men + c[CPU].kings, 'num c tot', '=COUNTIF(A1:H8,"o")');
    put(2, N + 3, c[CPU].kings, 'num c', '=SUMPRODUCT(--EXACT(A1:H8,"O"))');
  }

  const notation = (r) => r.path.map(cellRef).join(r.caps.length ? 'x' : '-');

  // Moves: Move | Player | Cells | Jumped | King, then the result.
  function movesSheet() {
    ['Move', 'Player', 'Cells', 'Jumped', 'King'].forEach((h, x) => put(x, 0, h, `hd ${x === 1 || x === 2 ? '' : 'c'}`));
    let y = 1;
    C.history(g.first, g.moves).forEach((r, n) => {
      put(0, y, n + 1, 'log c num');
      put(1, y, r.player === YOU ? 'You (x)' : 'Computer (o)', `log${r.player === CPU ? ' o' : ''}`);
      put(2, y, notation(r), 'log', `=MOVE("${who(r.player)}",${r.path.map((c) => `"${cellRef(c)}"`).join(',')})`);
      put(3, y, r.caps.length, 'log c num', r.caps.length ? `=JUMPED(${r.caps.map(cellRef).join(',')})` : '0');
      put(4, y, r.crown ? 'Yes' : '', 'log c');
      y++;
    });
    if (g.result) {
      y++;
      put(0, y, 'Result', 'log result');
      put(1, y, g.result === YOU ? 'You win' : g.result === CPU ? 'Computer wins' : 'Draw', 'log result');
    }
  }

  function renderSheet() {
    cells = new Map();
    if (tab === 'board') boardSheet();
    else movesSheet();
    // the grid grows to fit (a long game's Moves log runs past row 40)
    const need = Math.max(0, ...[...cells.keys()].map((k) => +k.split(',')[1])) + 3;
    if (need > rows) {
      rows = Math.ceil(need / 10) * 10;
      build();
    }
    grid.classList.toggle('t-moves', tab === 'moves');
    win.classList.toggle('on-moves', tab === 'moves');
    for (const td of tds) {
      const c = cells.get(`${td.dataset.x},${td.dataset.y}`);
      td.className = c ? c.cls : '';
      if (c && c.cls.startsWith('b') && c.text) td.innerHTML = `<span>${c.text}</span>`;
      else td.textContent = c ? c.text : '';
    }
    for (const b of document.querySelectorAll('[data-tab]')) {
      b.classList.toggle('on', b.dataset.tab === tab);
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    }
    renderSel();
  }

  function renderSel() {
    const sel = sels[tab];
    grid.querySelector('td.sel')?.classList.remove('sel');
    for (const th of grid.querySelectorAll('th.on')) th.classList.remove('on');
    tds[sel.y * COLS + sel.x].classList.add('sel');
    grid.tHead.rows[0].cells[sel.x + 1].classList.add('on');
    grid.tBodies[0].rows[sel.y].cells[0].classList.add('on');
    $('namebox').textContent = ref(sel.x, sel.y);
    const c = cells.get(`${sel.x},${sel.y}`);
    $('formula').textContent = c && c.text !== '' ? c.f : '';
  }

  function renderStatus() {
    const c = C.counts(anim ? anim.view : g.board);
    const state = flash ? flash.text : anim ? 'Moving…' : thinking ? 'Calculating…' : g.result ? 'Calculation complete' : mustJump() ? 'Jump required' : 'Ready';
    $('state').textContent = state;
    $('who').textContent = `${level().name} · You: x`;
    $('move').textContent = `x ${c[YOU].men + c[YOU].kings} · o ${c[CPU].men + c[CPU].kings}`;
    $('undo').disabled = !!g.result || !yourMoves();
  }

  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  function renderInfo() {
    const info = $('info');
    const phone = KG.os() === 'phone';
    let html = '';
    if (g.result && !anim) {
      const r = record(g.level);
      const tally = `Your record on ${level().name}: ${plural(r.w, 'win')}, ${r.l} ${r.l === 1 ? 'loss' : 'losses'}, ${plural(r.d, 'draw')}.`;
      const loser = g.result === YOU ? CPU : YOU;
      const c = C.counts(g.board)[loser];
      const why = c.men + c.kings ? 'no move left' : 'no pieces left';
      const head =
        g.result === YOU ? `You win: the computer has ${why}.`
        : g.result === CPU ? `The computer wins: you have ${why}.`
        : 'Draw: 40 moves each with no jump and no man moved.';
      html = `<span><b>${head}</b> ${tally}</span>
        <button class="kg-btn kg-primary" type="button" data-new>New game</button>${g.result === YOU ? '\n        <button class="kg-btn" type="button" data-signup>Email me new games</button>' : ''}`;
    } else if (firstFor() !== g.first && settings.first !== 'alternate') {
      html = `<span>${settings.first === 'you' ? 'You\'ll go first' : 'The computer will go first'} from your next new game.</span> <button class="kg-btn" type="button" data-new>Start it now</button>`;
    } else if (!yourMoves()) {
      const went = g.first === CPU ? ' The computer goes first this game.' : '';
      const how = phone ? 'Tap one of your pieces, then a highlighted cell' : 'Click one of your pieces, then a highlighted cell';
      // one <span>, so the bar (a wrapping flex row) keeps the sentence together
      html = `<span>You're <b>x</b>, the computer is <b>o</b>. ${how}. Move diagonally forward on the shaded cells, and jump an o to take it. Jumps are forced. Reach row 1 and your piece becomes a king, <b>X</b>, which moves both ways.${went}</span>`;
    }
    info.hidden = !html;
    if (info.innerHTML !== html) info.innerHTML = html;
  }

  function retitle() {
    $('sheet-title').textContent = KG.pick({ value: 'Checkers - Spreadsheet', quality: 'Checkers', power: 'Checkers — Spreadsheet' });
  }

  function render() {
    renderSheet();
    renderStatus();
    renderInfo();
  }

  // ---------------------------------------------------------------------------
  // Input: click (or tap) a piece, then where it goes.

  const boardCell = (el) => {
    if (tab !== 'board') return -1;
    const c = el?.closest?.('td');
    if (!c) return -1;
    const x = +c.dataset.x;
    const y = +c.dataset.y;
    return x < N && y < N ? y * N + x : -1;
  };

  grid.addEventListener('click', (e) => {
    if (anim) {
      finishAnim();
      return;
    }
    const cell = e.target.closest('td');
    if (!cell) return;
    sels[tab] = { x: +cell.dataset.x, y: +cell.dataset.y };
    const i = boardCell(cell);
    if (i >= 0 && myTurn()) {
      wrap.focus({ preventScroll: true });
      clickCell(i);
      return;
    }
    if (pick && !(pick.length > 1)) {
      pick = null;
      render();
      return;
    }
    renderSel();
  });

  for (const b of document.querySelectorAll('[data-tab]')) {
    b.addEventListener('click', () => {
      tab = b.dataset.tab;
      renderSheet();
    });
  }

  // Keyboard: arrows move; Enter or Space clicks the selected cell; Esc lets
  // go of a piece; Ctrl+Z undoes; F2 starts a new game. Any key skips the
  // computer's move being shown.
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('.kg-modal:not([hidden])') || e.target.closest('input, textarea, select')) return;
    if (anim && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
      finishAnim();
      if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'F2') {
      e.preventDefault();
      newGame();
      return;
    }
    if (e.key === 'Escape' && pick) {
      pick = null;
      render();
      return;
    }
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const sel = sels[tab];
    if (moves[e.key]) {
      e.preventDefault();
      sel.x = Math.max(0, Math.min(COLS - 1, sel.x + moves[e.key][0]));
      sel.y = Math.max(0, Math.min(rows - 1, sel.y + moves[e.key][1]));
      renderSel();
      tds[sel.y * COLS + sel.x].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && tab === 'board' && sel.x < N && sel.y < N) {
      e.preventDefault();
      clickCell(sel.y * N + sel.x);
    }
  });

  $('info').addEventListener('click', (e) => {
    if (e.target.closest('[data-new]')) newGame();
    else if (e.target.closest('[data-signup]')) KG.openSignup();
  });
  $('new').addEventListener('click', () => {
    newGame();
    wrap.focus({ preventScroll: true });
  });
  $('undo').addEventListener('click', () => {
    undo();
    wrap.focus({ preventScroll: true });
  });
  // A level change applies from the computer's next move.
  $('level').addEventListener('change', (e) => {
    settings.level = e.target.value;
    saveSettings();
    if (!g.result) {
      g.level = settings.level;
      save();
    }
    render();
    wrap.focus({ preventScroll: true });
  });
  // Who goes first applies to the next game, or right away if you haven't
  // moved yet (or the game is over).
  $('first').addEventListener('change', (e) => {
    settings.first = e.target.value;
    if (settings.first === 'alternate') settings.next = g.first === YOU ? CPU : YOU;
    saveSettings();
    if (settings.first !== 'alternate' && (g.result || !yourMoves()) && firstFor() !== g.first) newGame();
    else render();
    wrap.focus({ preventScroll: true });
  });

  // ---------------------------------------------------------------------------
  // Help

  const HELP = `
    <h2>Checkers</h2>
    <ul>
      <li>The board is the range A1:H8, and the pieces stand on the shaded cells. You're <b>x</b> at the bottom, the computer is <b>o</b> at the top, 12 each.</li>
      <li>Click one of your pieces, then a highlighted cell. A man moves one cell diagonally forward, toward row 1.</li>
      <li><b>Jump</b> an o by moving over it to the empty cell just past it, and it's taken. If you can jump again from there, you must: click each hop in turn. Jumps are forced, so when one is on, only the pieces that can jump are highlighted.</li>
      <li>A man that reaches the far row becomes a <b>king</b> (X or O). Kings move and jump backward too. Becoming a king ends the move.</li>
      <li>You win when the computer has no pieces or no move left. 40 moves each with no jump and no man moved is a draw.</li>
    </ul>
    <h2>Settings</h2>
    <ul>
      <li><b>Level</b>: Easy, Medium or Hard. A change applies from the computer's next move. Your record is kept for each level.</li>
      <li><b>First</b>: take turns going first (the default), always you, or always the computer.</li>
      <li><b>Undo</b> takes back your last move and the computer's reply.</li>
      <li>Every move is logged on the <b>Moves</b> sheet. Click the sheet or press any key to skip the computer's hops.</li>
    </ul>
    <h2>Keyboard</h2>
    <ul>
      <li>Arrows move the selected cell, and Enter or Space clicks it. Esc lets go of a piece. Ctrl+Z undoes, F2 starts a new game.</li>
    </ul>`;

  function showHelp() {
    if (document.querySelector('.sheet-help')) return;
    const box = document.createElement('div');
    box.className = 'kg-modal sheet-help';
    box.innerHTML = `<div class="window kg-dialog" role="dialog" aria-modal="true" aria-labelledby="sheet-help-title">
      <div class="titlebar">
        <div class="lights"><span class="close" data-close></span><span class="min"></span><span class="max"></span></div>
        <div class="window-title" id="sheet-help-title">how-to-play.txt — Notes</div>
      </div>
      <div class="notes-menu"><span>File</span><span>Edit</span><span>Format</span><span>View</span><span>Help</span></div>
      <div class="notes-page">${HELP}</div>
      <div class="notes-status"><span>Ln 1, Col 1</span><span>UTF-8</span><button class="kg-btn kg-primary" type="button" data-close>Back to the sheet</button></div>
    </div>`;
    const done = () => {
      box.remove();
      document.removeEventListener('keydown', onKey, true);
      wrap.focus();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done();
      }
    };
    box.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]') || e.target === box) done();
    });
    document.addEventListener('keydown', onKey, true);
    document.body.append(box);
    box.querySelector('.kg-btn[data-close]').focus();
  }
  $('help').addEventListener('click', showHelp);

  // ---------------------------------------------------------------------------
  // Start

  build();
  retitle();
  $('level').value = settings.level;
  $('first').value = settings.first;
  const saved = read(`${KEY}-game`);
  if (C.valid(saved)) {
    g = { ...C.replay(saved.first, saved.moves), level: saved.level, counted: !!saved.counted };
    last = g.moves.length ? C.history(g.first, g.moves).at(-1) : null;
    render();
    schedule();
  } else {
    newGame();
  }

  KG.makeWindow(win, {
    minW: 400,
    minH: 420,
    storageKey: `${KEY}-window`,
    rect: (a) => {
      const w = Math.min(640, a.w - 40);
      const h = Math.min(620, a.h - 40);
      return { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 3, w, h };
    },
  });
  sizeCells();
  KG.onChange(() => {
    retitle();
    sizeCells();
    render();
  });
  addEventListener('resize', sizeCells);
  wrap.focus({ preventScroll: true });
})();

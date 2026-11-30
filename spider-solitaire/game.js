// Spider Solitaire on a task board, built on Solitaire's look
// (../solitaire/style.css). The ten columns are lists "Column 1"–"Column 10",
// the stock is the "Deck" list and full runs go to eight "Done" lists. Cards
// are tickets named like Solitaire's (eight-hearts, 8H). The rules and the
// numbered deals are in engine.js. See DESIGN.md.

(() => {
  const S = Spider;
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const RANK_NAME = ['ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king'];
  const KEY = 'spider'; // the game; + '-settings', '-stats', '-window'

  const $ = (id) => document.getElementById(id);
  const lists = $('lists');
  const win = $('board');

  const { rank, suit, red } = S;
  const cardName = (code) => `${RANK_NAME[rank(code) - 1]}-${SUIT_NAME[suit(code)]}`;
  const suitsLabel = (n) => `${n} ${n === 1 ? 'suit' : 'suits'}`;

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
      // storage unavailable — the game lasts for this page only
    }
  }

  // ---------------------------------------------------------------------------
  // State

  const settings = { suits: 1, ...(read(`${KEY}-settings`) || {}) };
  if (!S.MODES.includes(settings.suits)) settings.suits = 1;

  let g;
  let history = []; // earlier states, for Undo (this page only)
  let pick = null; // the picked card(s), or null
  let arrived = -1; // the Done list a run just went to (it pops)
  let confirm = null; // a deal waiting on "this ends your streak": { n, suits }
  let tip = ''; // why something can't happen, until the next click

  const save = () => write(KEY, g);

  function load() {
    const s = read(KEY);
    g = S.valid(s) ? s : S.newGame(S.randomDeal(), settings.suits);
  }

  // Wins, the win streak and the best time, kept per suit count. A deal you
  // leave after moving, without winning, ends that mode's streak.
  function allStats() {
    return read(`${KEY}-stats`) || {};
  }
  function stats(suits = g.suits) {
    return { won: 0, streak: 0, bestStreak: 0, best: null, ...(allStats()[suits] || {}) };
  }
  function writeStats(st, suits = g.suits) {
    const all = allStats();
    all[suits] = st;
    write(`${KEY}-stats`, all);
  }
  function countWin() {
    if (g.counted) return;
    const st = stats();
    g.prevBest = st.best;
    st.won++;
    st.streak++;
    st.bestStreak = Math.max(st.bestStreak, st.streak);
    if (st.best == null || g.elapsed < st.best) {
      st.best = g.elapsed;
      g.newBest = true;
    }
    writeStats(st);
    g.counted = true;
  }
  const abandoning = () => g.moves > 0 && !g.won;
  function countLoss() {
    if (!abandoning()) return;
    const st = stats();
    st.streak = 0;
    writeStats(st);
  }

  // Start deal n (a random one if none) with the Suits setting. Leaving a
  // game in progress ends a streak, so with a streak going the message bar
  // asks first.
  function startDeal(n = S.randomDeal(), sure = false) {
    if (!sure && abandoning() && stats().streak > 0) {
      confirm = n;
      pick = null;
      render();
      return;
    }
    countLoss();
    confirm = null;
    tip = '';
    g = S.newGame(n, settings.suits);
    history = [];
    pick = null;
    save();
    render();
  }

  // ---------------------------------------------------------------------------
  // Moves

  function commit(before) {
    history.push(before);
    if (history.length > 2000) history.shift();
    confirm = null;
    tip = '';
    if (g.won) countWin();
    save();
    render();
  }

  function move(p, dest) {
    const before = JSON.stringify(g);
    const runs = g.done.length;
    if (!S.move(g, p, dest)) return false;
    arrived = g.done.length > runs ? g.done.length - 1 : -1;
    commit(before);
    return true;
  }

  function deal() {
    pick = null;
    if (g.won) return;
    if (!g.stock.length) {
      tip = 'The Deck is empty: every card is on the board.';
    } else if (S.emptyCols(g)) {
      tip = 'Fill every empty column before dealing: the Deck puts a card on all ten.';
    } else {
      const before = JSON.stringify(g);
      const runs = g.done.length;
      S.dealRow(g);
      arrived = g.done.length > runs ? g.done.length - 1 : -1;
      commit(before);
      return;
    }
    render();
  }

  function undo() {
    if (!history.length || g.won) return; // a win is counted: no taking it back
    g = JSON.parse(history.pop());
    pick = null;
    confirm = null;
    tip = '';
    save();
    render();
  }

  // ---------------------------------------------------------------------------
  // The board

  // Face-up cards are one-line tickets; face-down ones are slim grey tickets.
  const dims = () => (KG.os() === 'phone' ? { h: 30, down: 10, gap: 3 } : { h: 34, down: 12, gap: 4 });

  function cardHtml(code, { loc, idx, top, pickable, stuck, sel, cls = '' }) {
    let attrs = '';
    if (pickable) attrs = ` data-loc="${loc}" data-idx="${idx}"`;
    else if (stuck) attrs = ' data-stuck';
    return `<div class="tb-card up s-${suit(code)}${sel ? ' sel' : ''}${pickable ? ' pickable' : ''}${cls}" style="top:${top}px"${attrs} title="${cardName(code)} (${red(code) ? 'red' : 'black'})">
      <div class="tb-card-line"><b>${code}</b><span class="tb-card-name">${cardName(code)}</span></div>
    </div>`;
  }
  const backHtml = (top, height, extra = '') => `<div class="tb-card down slim" style="top:${top}px;height:${height}px">${extra}</div>`;

  // Phones show the short title and empty-list text.
  const both = (full, short) => `<span class="full">${full}</span><span class="short">${short}</span>`;
  const emptyHtml = (full, short = full) => `<div class="tb-empty">${both(full, short)}</div>`;

  function listHtml(drop, [title, short], count, body, height, cls = '') {
    return `<section class="tb-list ${cls}"${drop ? ` data-drop="${drop}"` : ''}>
      <header class="tb-list-head"><span>${both(title, short)}</span>${count != null ? `<span class="tb-count">${count}</span>` : ''}</header>
      <div class="tb-cards" style="height:${height}px">${body}</div>
    </section>`;
  }

  function render() {
    const d = dims();
    const dests = pick ? S.destinations(g, pick) : [];
    const isSel = (loc, idx) => pick && pick.loc === loc && idx >= pick.idx;

    // The Deck: 10 cards a deal
    const deals = g.stock.length / S.COLS;
    const deck = deals
      ? `<div class="tb-card down" style="top:0;height:${d.h}px"><span class="tb-deck-text">${both(`Deal 10 · ${deals} left`, `${deals}×10`)}</span></div>`
      : emptyHtml('Empty', '—');
    let top = listHtml('', ['Deck', 'Deck'], null, deck, d.h, `tb-stock${deals && !g.won ? '' : ' spent'}`);
    top += '<div aria-hidden="true"></div>';

    // Done lists: one per full run, showing its king
    for (let k = 0; k < 8; k++) {
      const s = g.done[k];
      const body = s ? cardHtml(`K${s}`, { top: 0, cls: arrived === k ? ' arrived' : '' }) : emptyHtml('King to ace', '—');
      top += listHtml('', [`Done ${k + 1}`, `D${k + 1}`], null, body, d.h, 'tb-done');
    }
    arrived = -1;

    // Columns: only the one-suit run on top of a column can be picked up
    let bottom = '';
    g.cols.forEach((col, i) => {
      const loc = `col:${i}`;
      const from = S.runStart(g, i);
      let y = 0;
      let body = '';
      col.forEach((c, idx) => {
        if (idx < g.down[i]) {
          body += backHtml(y, d.down);
          y += d.down + d.gap;
        } else {
          body += cardHtml(c, { loc, idx, top: y, pickable: !g.won && idx >= from, stuck: !g.won, sel: isSel(loc, idx) });
          y += d.h + d.gap;
        }
      });
      if (!col.length) body = emptyHtml('Empty', '—');
      const height = col.length ? y - d.gap : d.h;
      bottom += listHtml(loc, [`Column ${i + 1}`, `${i + 1}`], col.length, body, height, dests.includes(loc) ? 'can' : '');
    });

    lists.innerHTML = `<div class="tb-row tb-top">${top}</div><div class="tb-row tb-cols">${bottom}</div>`;
    renderStats();
    renderInfo();
    $('undo').disabled = !history.length || g.won;
    const box = $('deal');
    if (document.activeElement !== box) box.value = String(g.deal);
  }

  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function renderStats() {
    $('moves').textContent = `Moves ${g.moves}`;
    $('clock').textContent = clock(g.elapsed);
  }

  function renderInfo() {
    const info = $('info');
    const phone = KG.os() === 'phone';
    let html = '';
    if (tip && !g.won) {
      html = `<span>${tip}</span>`;
    } else if (confirm != null) {
      const st = stats();
      html = `<span>Leaving game #${g.deal} ends your ${suitsLabel(g.suits)} win streak of ${st.streak}.</span>
        <button class="kg-btn kg-primary" type="button" data-sure>Start game #${confirm}</button>
        <button class="kg-btn" type="button" data-stay>Keep playing</button>`;
    } else if (g.won) {
      const st = stats();
      let best = ` Best time ${clock(st.best)}.`;
      if (g.newBest && g.prevBest != null) best = ` New best time (was ${clock(g.prevBest)}).`;
      else if (g.newBest) best = '';
      const streak = `${st.won} ${st.won === 1 ? 'win' : 'wins'} with ${suitsLabel(g.suits)}, streak ${st.streak}${st.bestStreak > st.streak ? ` (best ${st.bestStreak})` : ''}.`;
      html = `<span><b>Game #${g.deal} cleared</b> in ${clock(g.elapsed)} and ${g.moves} moves. ${streak}${best}</span>
        <button class="kg-btn kg-primary" type="button" data-new>New game</button>
        <button class="kg-btn" type="button" data-signup>Email me new games</button>`;
    } else if (settings.suits !== g.suits) {
      html = `<span>${suitsLabel(settings.suits)} starts with your next new game.</span>
        <button class="kg-btn" type="button" data-new>Start it now</button>`;
    } else if (!g.moves) {
      const how = phone ? 'Tap a card, then tap where it goes.' : 'Click a card, then click where it goes, or drag it. Double-click sends it where it fits best.';
      html = `<span>Game #${g.deal}, ${suitsLabel(g.suits)}. ${how} Any card goes on one a rank higher, but only one suit in order moves together. A full king-to-ace run goes to Done. Click the Deck to deal a card onto every column.</span>`;
    }
    info.hidden = !html;
    if (info.innerHTML !== html) info.innerHTML = html;
  }

  const STUCK_TIP = 'Only cards of one suit, in order, move together. Move the cards on top of this one first.';

  // ---------------------------------------------------------------------------
  // Input: click to pick and click to drop, drag and drop, double-click away

  let suppressClick = false;
  // Double-clicks are spotted by hand: each click redraws the board, so the
  // browser's own dblclick doesn't see two clicks on the same element.
  let lastClick = { key: '', t: 0 };

  lists.addEventListener('click', (e) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (g.won) return;
    tip = '';
    if (e.target.closest('.tb-stock')) {
      lastClick = { key: '', t: 0 };
      deal();
      return;
    }
    if (!e.target.closest('.tb-card[data-loc]')) lastClick = { key: '', t: 0 };
    const list = e.target.closest('[data-drop]');
    if (!list) {
      pick = null;
      render();
      return;
    }
    if (pick && S.destinations(g, pick).includes(list.dataset.drop)) {
      const p = pick;
      pick = null;
      lastClick = { key: '', t: 0 };
      move(p, list.dataset.drop);
      return;
    }
    const card = e.target.closest('.tb-card[data-loc]');
    if (card) {
      const p = { loc: card.dataset.loc, idx: +card.dataset.idx };
      const key = `${p.loc}#${p.idx}`;
      const double = lastClick.key === key && e.timeStamp - lastClick.t < 400;
      lastClick = { key: double ? '' : key, t: e.timeStamp };
      if (double) {
        pick = null;
        const dest = S.bestDest(g, p);
        if (!dest || !move(p, dest)) render();
        return;
      }
      pick = pick && pick.loc === p.loc && pick.idx === p.idx ? null : p;
    } else {
      if (!pick && e.target.closest('.tb-card[data-stuck]')) tip = STUCK_TIP;
      pick = null;
    }
    render();
  });

  // Dragging: the picked card (and any cards on it) follow the pointer as a
  // floating copy; dropping on a highlighted list moves them.
  let drag = null;

  lists.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || g.won) return;
    const card = e.target.closest('.tb-card[data-loc]');
    if (!card) return;
    drag = { x: e.clientX, y: e.clientY, p: { loc: card.dataset.loc, idx: +card.dataset.idx }, ghost: null };
  });

  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      pick = drag.p;
      tip = '';
      render();
      const els = [...lists.querySelectorAll(`.tb-card[data-loc="${drag.p.loc}"]`)].filter((el) => +el.dataset.idx >= drag.p.idx);
      if (!els.length) {
        drag = null;
        return;
      }
      const first = els[0].getBoundingClientRect();
      const ghost = document.createElement('div');
      ghost.className = 'tb-ghost';
      ghost.style.width = `${first.width}px`;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        const copy = el.cloneNode(true);
        copy.style.top = `${r.top - first.top}px`;
        ghost.append(copy);
        el.classList.add('lifted');
      }
      document.body.append(ghost);
      drag.ghost = ghost;
      drag.dx = drag.x - first.left;
      drag.dy = drag.y - first.top;
    }
    drag.ghost.style.left = `${e.clientX - drag.dx}px`;
    drag.ghost.style.top = `${e.clientY - drag.dy}px`;
  });

  function endDrag(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.ghost) return; // a plain click: the click handler takes it
    d.ghost.remove();
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 0);
    const under = e.type === 'pointerup' ? document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop]') : null;
    pick = null;
    if (under && move(d.p, under.dataset.drop)) return;
    render();
  }
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);

  document.addEventListener('keydown', (e) => {
    if (document.querySelector('.kg-modal:not([hidden])')) return;
    const typing = e.target.closest('input, textarea, select');
    if (e.key === 'F2') {
      e.preventDefault();
      startDeal();
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      undo();
    } else if (e.key === 'Escape' && (pick || confirm != null || tip)) {
      pick = null;
      confirm = null;
      tip = '';
      render();
    }
  });

  $('info').addEventListener('click', (e) => {
    if (e.target.closest('[data-new]')) startDeal();
    else if (e.target.closest('[data-sure]')) startDeal(confirm, true);
    else if (e.target.closest('[data-stay]')) {
      confirm = null;
      render();
    } else if (e.target.closest('[data-signup]')) KG.openSignup();
  });
  $('new').addEventListener('click', () => startDeal());
  $('undo').addEventListener('click', () => undo());

  // Suits: switch right away unless that would throw away a game in progress.
  $('suits').addEventListener('change', (e) => {
    settings.suits = +e.target.value;
    write(`${KEY}-settings`, settings);
    if (!g.moves || g.won) startDeal(g.won ? undefined : g.deal);
    else render();
  });

  // The deal number box: type a number and press Enter to play that deal.
  const box = $('deal');
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const n = +box.value.trim();
      if (Number.isInteger(n) && n >= 1 && n <= S.DEALS) {
        box.blur();
        if (n !== g.deal || g.moves || g.suits !== settings.suits) startDeal(n);
        else render();
      } else {
        box.setCustomValidity(`Type a number from 1 to ${S.DEALS}.`);
        box.reportValidity();
      }
    } else if (e.key === 'Escape') {
      box.value = String(g.deal);
      box.blur();
    }
  });
  box.addEventListener('input', () => {
    box.value = box.value.replace(/\D/g, '');
    box.setCustomValidity('');
  });
  box.addEventListener('blur', () => (box.value = String(g.deal)));
  box.addEventListener('focus', () => box.select());

  // ---------------------------------------------------------------------------
  // Clock: counts once you've moved, while the game is going and the page is visible.

  setInterval(() => {
    if (g.won || !g.moves || document.hidden) return;
    g.elapsed++;
    renderStats();
    if (g.elapsed % 5 === 0) save();
  }, 1000);
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => document.hidden && save());

  // ---------------------------------------------------------------------------
  // Help

  const HELP = `
    <h2>Clear the board</h2>
    <ul>
      <li>Build eight full runs, king down to ace in one suit. Each full run goes to a <b>Done</b> list by itself.</li>
      <li>In <b>Column 1</b> to <b>Column 10</b>, any card goes on a card one rank higher, of any suit. Any card or run can go in an empty column.</li>
      <li>Only cards of one suit, in order, move together. Mixing suits is allowed, but it locks the cards underneath until you move the top ones off.</li>
      <li>A column's face-down card turns over once the cards on it are moved away.</li>
      <li>Click the <b>Deck</b> to deal one card onto every column, five times a game. Every column needs at least one card first.</li>
    </ul>
    <h2>Suits and deals</h2>
    <ul>
      <li><b>Suits</b> picks 1 suit (all spades, the easiest), 2 suits (spades and hearts) or 4 suits (the hardest).</li>
      <li>Every deal has a number. Type one in <b>Game #</b> and press Enter to play it again or play one a friend told you about. The same number and suit count always deal the same cards. Not every deal can be won.</li>
      <li>Your wins, win streak and best time are kept for each suit count. Leaving a game you've started without winning it ends your streak.</li>
    </ul>
    <h2>Moving cards</h2>
    <ul>
      <li>Click a card to pick it up (with the cards on it), then click where it goes, or drag it there. Places it can go are highlighted.</li>
      <li>Double-click a card to send it where it fits best: onto its own suit first, then any suit, then an empty column.</li>
      <li><b>Undo</b> (Ctrl+Z) takes back moves and deals. F2 starts a new game.</li>
    </ul>`;

  function showHelp() {
    if (document.querySelector('.tb-help')) return;
    const boxEl = document.createElement('div');
    boxEl.className = 'kg-modal tb-help';
    boxEl.innerHTML = `<div class="window kg-dialog" role="dialog" aria-modal="true" aria-labelledby="tb-help-title">
      <div class="titlebar">
        <div class="lights"><span class="close" data-close></span><span class="min"></span><span class="max"></span></div>
        <div class="window-title" id="tb-help-title">how-to-play.txt — Notes</div>
      </div>
      <div class="notes-menu"><span>File</span><span>Edit</span><span>Format</span><span>View</span><span>Help</span></div>
      <div class="notes-page">${HELP}</div>
      <div class="notes-status"><span>Ln 1, Col 1</span><span>UTF-8</span><button class="kg-btn kg-primary" type="button" data-close>Back to the board</button></div>
    </div>`;
    const done = () => {
      boxEl.remove();
      document.removeEventListener('keydown', onKey, true);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done();
      }
    };
    boxEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]') || e.target === boxEl) done();
    });
    document.addEventListener('keydown', onKey, true);
    document.body.append(boxEl);
    boxEl.querySelector('.kg-btn[data-close]').focus();
  }
  $('help').addEventListener('click', showHelp);

  // ---------------------------------------------------------------------------
  // Start

  function retitle() {
    $('board-title').textContent = KG.pick({ value: 'Spider Solitaire - Tasks', quality: 'Spider Solitaire', power: 'Spider Solitaire — Tasks' });
  }

  load();
  $('suits').value = String(settings.suits);
  retitle();
  render();

  KG.makeWindow(win, {
    minW: 640,
    minH: 420,
    storageKey: `${KEY}-window`,
    rect: (a) => {
      const w = Math.min(1240, a.w - 40);
      const h = Math.min(780, a.h - 40);
      return { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 3, w, h };
    },
  });
  KG.onChange(() => {
    retitle();
    render();
  });
})();

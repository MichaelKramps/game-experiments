// The Landlord's Game UI: two windows on the site shell (../../os/os.js).
//   Portfolio            — a spreadsheet. The Board tab has the 40 spaces in a
//                          ring round A1:K11, with the activity log in the
//                          middle; the Ledger tab lists them as rows.
//   Portfolio Properties — a properties panel: round, turn, what's happening
//                          now (with every turn button), the players' money,
//                          and the selected space (build, sell, mortgage).
// The computers' turns play one step at a time at a fixed pace.
// Rules and the computer players live in engine.js. See DESIGN.md.

(() => {
  const L = Landlord;
  const { SPACES, GROUPS, PLAYERS, YOU, money } = L;
  const KEY = 'landlords-game'; // + '-game', '-settings', '-record', '-sheet', '-props'
  const STEP_MS = 420; // one computer step: roll, buy, pay, end turn

  const $ = (id) => document.getElementById(id);
  const grid = $('grid');
  const wrap = $('wrap');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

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

  const settings = { length: 0, ...(read(`${KEY}-settings`) || {}) };
  if (!L.LENGTHS.includes(settings.length)) settings.length = 0;
  const record = { played: 0, won: 0, ...(read(`${KEY}-record`) || {}) };

  let g;
  let tab = 'board';
  const sels = { board: { x: 10, y: 10 }, ledger: { x: 1, y: 1 } };
  let ask = null; // the message bar is asking: 'new'
  let note = ''; // a one-off message for the message bar
  let screen = 'props'; // phones show one window at a time, Status first
  let timer = null;
  let lastPos = null; // where the tokens were at the last render (moves flash)

  const save = () => write(`${KEY}-game`, g);
  const actor = () => (g.phase === 'debt' && g.debt ? g.debt.p : g.turn);
  const cpuMoving = () => !g.over && !g.offer && actor() !== YOU;
  const yourMove = () => !g.over && !g.offer && actor() === YOU;

  function newGame() {
    clearTimeout(timer);
    g = L.newGame(settings.length);
    ask = null;
    note = '';
    lastPos = null;
    save();
    render();
    run();
  }

  function askNewGame() {
    if (g.over || (g.round === 1 && g.turn === g.first && !g.log.some((x) => x.p === YOU && /roll/.test(x.t)))) return newGame();
    ask = 'new';
    renderInfo();
  }

  // A game that just ended counts once in the record.
  function count() {
    if (!g.over || g.counted) return;
    g.counted = true;
    record.played++;
    if (g.ranking[0] === YOU) record.won++;
    write(`${KEY}-record`, record);
  }

  // The computers' turns, a step at a time.
  function run() {
    clearTimeout(timer);
    if (!cpuMoving()) return;
    timer = setTimeout(() => {
      L.cpuStep(g);
      count();
      save();
      render();
      run();
    }, STEP_MS);
  }

  // Your actions: do it, save, show it, and let the computers go on.
  function act(fn) {
    if (!g || g.over) return;
    const ok = fn();
    if (ok === false) return;
    note = '';
    count();
    save();
    render();
    run();
  }

  // ---------------------------------------------------------------------------
  // The sheet

  // Board tab: Payday in K11, then counter-clockwise like a real board.
  function posOf(i) {
    if (i <= 10) return { x: 10 - i, y: 10 };
    if (i <= 20) return { x: 0, y: 10 - (i - 10) };
    if (i <= 30) return { x: i - 20, y: 0 };
    return { x: 10, y: i - 30 };
  }
  const AT = {};
  SPACES.forEach((_, i) => {
    const p = posOf(i);
    AT[`${p.x},${p.y}`] = i;
  });

  const LEDGER_COLS = ['#', 'Space', 'Group', 'Price', 'Owner', 'Floors', 'Rent', 'Mortgaged', 'Here'];
  const DIMS = { board: { cols: 11, rows: 12 }, ledger: { cols: LEDGER_COLS.length + 1, rows: 44 } };

  const colName = (c) => String.fromCharCode(65 + c);
  const ref = (x, y) => `${colName(x)}${y + 1}`;

  let tds = [];
  let built = null;
  const td = (x, y) => tds[y * DIMS[tab].cols + x];

  function build() {
    if (built === tab) return;
    built = tab;
    const { cols, rows } = DIMS[tab];
    let html = '<thead><tr><th></th>';
    for (let x = 0; x < cols; x++) html += `<th scope="col">${colName(x)}</th>`;
    html += '</tr></thead><tbody>';
    for (let y = 0; y < rows; y++) {
      html += `<tr><th scope="row">${y + 1}</th>`;
      for (let x = 0; x < cols; x++) html += `<td data-x="${x}" data-y="${y}"></td>`;
      html += '</tr>';
    }
    grid.innerHTML = `${html}</tbody>`;
    grid.className = `sheet-grid t-${tab}`;
    tds = [...grid.querySelectorAll('td')];
  }

  // The space under a cell, or -1.
  function spaceAt(x, y) {
    if (tab === 'board') return AT[`${x},${y}`] ?? -1;
    return y >= 1 && y <= 40 && x < LEDGER_COLS.length ? y - 1 : -1;
  }
  const selected = () => spaceAt(sels[tab].x, sels[tab].y);

  const tower = (f) => f === L.TOWER;
  const buildings = (i) => (tower(g.floors[i]) ? '▲' : '▮'.repeat(g.floors[i]));
  const floorsText = (i) => (tower(g.floors[i]) ? 'Tower' : g.floors[i] ? `${g.floors[i]} floor${g.floors[i] > 1 ? 's' : ''}` : '');
  const groupOf = (i) => SPACES[i].group && GROUPS[SPACES[i].group];
  const here = (i) => g.players.map((p, k) => (!p.out && p.pos === i ? k : -1)).filter((k) => k >= 0);
  const tokens = (i) => here(i).map((k) => `<i class="tk p${k}" title="${PLAYERS[k].name}${g.players[k].jail && i === L.JAIL ? ' (in Compliance Review)' : ''}">${PLAYERS[k].short}</i>`).join('');

  // What a ring cell says under the name.
  function detail(i) {
    const s = SPACES[i];
    if (L.buyable(i)) {
      const o = g.owner[i];
      if (o < 0) return `<span class="price">${money(s.price)}</span>`;
      return `<b class="ow p${o}">${PLAYERS[o].short}</b>${g.mortgaged[i] ? '<span class="mort">(m)</span>' : buildings(i) ? `<span class="bld">${buildings(i)}</span>` : ''}`;
    }
    if (s.kind === 'tax') return `<span class="price">−${money(s.tax)}</span>`;
    if (i === 0) return `<span class="price">+${money(L.PAYDAY)}</span>`;
    return '';
  }

  // The last few log lines, newest first, for the middle of the board.
  const LOG_ROWS = 5; // rows 6–10, inside the ring
  function renderBoard() {
    for (const cell of tds) {
      cell.className = '';
      cell.innerHTML = '';
    }
    for (let i = 0; i < 40; i++) {
      const { x, y } = posOf(i);
      const cell = td(x, y);
      const s = SPACES[i];
      const gr = groupOf(i);
      cell.className = `sp k-${s.kind}${gr ? ` g-${gr.color}` : ''}${s.kind === 'corner' ? ' corner' : ''}${g.mortgaged[i] ? ' mortgaged' : ''}`;
      cell.innerHTML = `<div class="nm">${esc(s.short)}</div><div class="ln">${detail(i)}<span class="tks">${tokens(i)}</span></div>`;
    }
    for (let y = 1; y <= 9; y++) for (let x = 1; x <= 9; x++) td(x, y).className = 'mid';
    const put = (x, y, html, cls = '') => {
      const cell = td(x, y);
      cell.innerHTML = `<span class="ov">${html}</span>`;
      cell.classList.add('txt', ...cls.split(' ').filter(Boolean));
    };
    put(1, 1, 'Q3 Portfolio Review', 'title');
    put(1, 2, 'Round', 'lab');
    put(2, 2, `${g.round}${g.length ? ` of ${g.length}` : ''}`);
    put(3, 2, 'Turn', 'lab');
    put(4, 2, `<i class="dot p${g.turn}"></i>${esc(PLAYERS[g.turn].name)}`);
    put(6, 2, 'Last roll', 'lab');
    put(7, 2, g.dice ? `${g.dice[0]} + ${g.dice[1]} = ${g.dice[0] + g.dice[1]}${g.roller !== undefined ? ` (${PLAYERS[g.roller].short})` : ''}` : '—');
    put(1, 4, 'Activity', 'lab head');
    const lines = g.log.slice(-LOG_ROWS).reverse();
    lines.forEach((e, k) => {
      put(1, 5 + k, `R${e.r}`, 'lab');
      put(2, 5 + k, `<i class="dot p${e.p}"></i>${esc(e.t)}`, k ? 'old' : '');
    });
    // tokens that just moved flash
    const pos = g.players.map((p) => p.pos);
    if (lastPos) pos.forEach((v, k) => v !== lastPos[k] && td(posOf(v).x, posOf(v).y).classList.add('pop'));
    lastPos = pos;
  }

  function rentNow(i) {
    if (g.owner[i] < 0 || g.mortgaged[i]) return '';
    if (SPACES[i].kind === 'utility') return `${g.owner[i] >= 0 && L.IN_GROUP.utility.every((j) => g.owner[j] === g.owner[i]) ? 10 : 4}× roll`;
    return money(L.rent(g, i));
  }

  function renderLedger() {
    for (const cell of tds) {
      cell.className = '';
      cell.textContent = '';
    }
    LEDGER_COLS.forEach((h, x) => {
      td(x, 0).textContent = h;
      td(x, 0).className = 'lh';
    });
    for (let i = 0; i < 40; i++) {
      const s = SPACES[i];
      const y = i + 1;
      const gr = groupOf(i);
      const o = g.owner[i];
      const vals = [
        String(i),
        s.name,
        gr ? gr.name : s.kind === 'card' ? 'Card' : s.kind === 'tax' ? 'Tax' : 'Corner',
        s.price ? money(s.price) : s.tax ? `−${money(s.tax)}` : '',
        o >= 0 ? PLAYERS[o].name : '',
        floorsText(i),
        rentNow(i),
        g.mortgaged[i] ? 'Yes' : '',
        here(i).map((k) => PLAYERS[k].short).join(' '),
      ];
      vals.forEach((v, x) => {
        const cell = td(x, y);
        cell.textContent = v;
        cell.className = ['ln-num', 'ln-name', 'ln-grp', 'ln-num', 'ln-own', 'ln-txt', 'ln-num', 'ln-txt', 'ln-here'][x];
      });
      if (gr) td(1, y).classList.add(`g-${gr.color}`, 'stripe');
      if (o >= 0) td(4, y).classList.add(`p${o}`);
      if (here(i).length) td(8, y).innerHTML = tokens(i);
      if (g.mortgaged[i]) td(1, y).classList.add('mortgaged');
    }
  }

  function formulaAt(x, y) {
    const i = spaceAt(x, y);
    if (i < 0) {
      const cell = td(x, y);
      return cell ? cell.textContent : '';
    }
    const s = SPACES[i];
    const q = `"${s.name}"`;
    if (tab === 'ledger' && x !== 1 && x !== 6) return td(x, y).textContent;
    if (s.kind === 'corner') return i === 0 ? `=PAYDAY() → +${money(L.PAYDAY)}` : i === L.JAIL ? '=COMPLIANCE_REVIEW()' : i === L.GO_TO_JAIL ? '=FLAG("Compliance Review")' : `="${s.name}"`;
    if (s.kind === 'tax') return `=TAX(${q}) → −${money(s.tax)}`;
    if (s.kind === 'card') return `=DRAW(${q})`;
    const o = g.owner[i];
    if (o < 0) return `=PRICE(${q}) → ${money(s.price)} · for sale`;
    const who = PLAYERS[o].name;
    if (g.mortgaged[i]) return `=RENT(${q}) → $0 · ${who} · mortgaged`;
    if (s.kind === 'utility') return `=RENT(${q}, roll) → ${rentNow(i)} · ${who}`;
    if (s.kind === 'depot') return `=RENT(${q}) → ${rentNow(i)} · ${who}`;
    return `=RENT(${q}, ${g.floors[i]}) → ${rentNow(i)} · ${who}${g.floors[i] ? ` · ${floorsText(i).toLowerCase()}` : ''}`;
  }

  function renderSel() {
    const sel = sels[tab];
    grid.querySelector('td.sel')?.classList.remove('sel');
    for (const th of grid.querySelectorAll('th.on')) th.classList.remove('on');
    td(sel.x, sel.y).classList.add('sel');
    grid.tHead.rows[0].cells[sel.x + 1].classList.add('on');
    grid.tBodies[0].rows[sel.y].cells[0].classList.add('on');
    $('namebox').textContent = ref(sel.x, sel.y);
    $('formula').textContent = formulaAt(sel.x, sel.y);
    renderSelected();
  }

  function renderSheet() {
    build();
    if (tab === 'board') renderBoard();
    else renderLedger();
    for (const b of document.querySelectorAll('[data-tab]')) {
      b.classList.toggle('on', b.dataset.tab === tab);
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    }
    renderSel();
  }

  function renderStatus() {
    $('state').textContent = g.over ? 'Calculation complete' : cpuMoving() ? 'Calculating…' : 'Ready';
    $('round').textContent = `Round ${g.round}${g.length ? ` of ${g.length}` : ''}`;
    $('worth').textContent = `Net worth: ${money(L.netWorth(g, YOU))}`;
  }

  function renderInfo() {
    const info = $('info');
    let html = '';
    if (ask === 'new') {
      html = `<b>Start a new game?</b> This one will be lost.
        <button class="kg-btn kg-primary" type="button" data-new>New game</button>
        <button class="kg-btn" type="button" data-cancel>Keep playing</button>`;
    } else if (note) html = note;
    else if (g.round === 1 && !record.played && g.log.length < 4) html = 'Each building on the ring is a space; the Properties window has your money and every button. Help has the rules.';
    info.hidden = !html;
    if (info.innerHTML !== html) info.innerHTML = html;
  }

  // ---------------------------------------------------------------------------
  // The Properties window

  const btn = (act, label, opts = {}) => `<button class="kg-btn${opts.primary ? ' kg-primary' : ''}" type="button" data-act="${act}"${opts.disabled ? ' disabled' : ''}${opts.title ? ` title="${esc(opts.title)}"` : ''}>${label}</button>`;
  const who = (p) => `<i class="dot p${p}"></i><b>${esc(PLAYERS[p].name)}</b>`;
  const ordinal = (n) => ['1st', '2nd', '3rd', '4th'][n];

  // Whether the player whose turn it is has rolled yet this turn.
  const turnRolled = () => g.log.slice(Math.max(0, g.log.findLastIndex((e) => e.turn))).some((e) => e.p === g.turn && / rolls? \d/.test(e.t));

  // Log lines since this turn began (at most a few), oldest first.
  function turnLines(max = 5) {
    const start = g.log.findLastIndex((e) => e.turn);
    const lines = g.log.slice(Math.max(start, g.log.length - max)).filter((e) => e.w === undefined || e.w === g.turn);
    return lines.length ? `<ul class="events">${lines.map((e) => `<li><i class="dot p${e.p}"></i>${esc(e.t)}</li>`).join('')}</ul>` : '';
  }

  const listOf = (s) => {
    const items = [...s.props.map((i) => `${esc(SPACES[i].name)}${g.mortgaged[i] ? ' (mortgaged)' : ''}`), ...(s.cash ? [money(s.cash)] : []), ...(s.waivers ? ['a Signed Waiver'] : [])];
    return items.length ? items.join(', ') : 'nothing';
  };

  function renderNow() {
    const me = g.players[YOU];
    let title = 'Now';
    let html = '';
    if (g.over) {
      title = 'Game over';
      const place = g.ranking.indexOf(YOU);
      const head = place === 0 ? '<b>You win.</b>' : `${who(g.ranking[0])} wins. You finished ${ordinal(place)}${me.out ? ' (bankrupt)' : ''}.`;
      const rows = g.ranking.map((p, k) => `<li>${ordinal(k)}: ${who(p)} ${g.players[p].out ? '<span class="muted">bankrupt</span>' : money(L.netWorth(g, p))}</li>`).join('');
      html = `<p>${head}</p><ol class="standings">${rows}</ol><div class="acts">${btn('new', 'New game', { primary: true })}${btn('signup', 'Email me new games')}</div>`;
    } else if (g.offer) {
      const o = g.offer;
      title = 'Trade offer';
      html = `<p>${who(o.from)} offers you a trade.</p>
        <dl class="offer"><dt>You get</dt><dd>${listOf(o.give)}</dd><dt>You give</dt><dd>${listOf(o.get)}</dd></dl>
        <div class="acts">${btn('accept', 'Accept', { primary: true })}${btn('counter', 'Counter…', { title: 'Change their offer and send it back' })}${btn('decline', 'Decline')}</div>`;
    } else if (actor() !== YOU) {
      html = `<p>${who(actor())}’s turn.</p>${turnLines()}`;
    } else if (g.phase === 'roll') {
      if (me.jail) {
        html = `<p><b>You’re in Compliance Review</b> (try ${me.tries + 1} of 3). Pay ${money(L.JAIL_FEE)}${me.waivers.length ? ', use your Signed Waiver' : ''} or roll for doubles.</p>${turnLines()}
          <div class="acts">${btn('roll', 'Roll for doubles', { primary: true })}${btn('pay-jail', `Pay ${money(L.JAIL_FEE)}`, { disabled: me.cash < L.JAIL_FEE })}${me.waivers.length ? btn('waiver', 'Use waiver') : ''}</div>`;
      } else {
        html = `<p>${g.again ? '<b>Doubles:</b> roll again.' : '<b>Your turn.</b>'}</p>${turnLines()}<div class="acts">${btn('roll', 'Roll', { primary: true, title: 'Roll (F5)' })}</div>`;
      }
    } else if (g.phase === 'buy') {
      const s = SPACES[g.buy];
      const short = me.cash < s.price;
      html = `${turnLines()}<p><b>${esc(s.name)}</b> is for sale: ${money(s.price)}.${short ? ` You have ${money(me.cash)}: mortgage something or sell floors to raise it, or pass.` : ''}</p>
        <div class="acts">${btn('buy', `Buy ${money(s.price)}`, { primary: true, disabled: short })}${btn('pass', 'Pass')}</div>`;
    } else if (g.phase === 'debt') {
      const d = g.debt;
      const can = L.raisable(g, YOU) >= d.amount;
      html = `${turnLines()}<p><b>You owe ${money(d.amount)}</b> and have ${money(me.cash)}. ${can ? 'Sell floors or mortgage property (select it on the board) to raise it.' : `Even selling everything raises only ${money(L.raisable(g, YOU))}.`}</p>
        <div class="acts">${btn('pay', `Pay ${money(d.amount)}`, { primary: true, disabled: me.cash < d.amount })}${can ? (me.cash < d.amount ? btn('raise', 'Raise it for me', { title: 'Mortgage and sell the cheapest way' }) : '') : btn('bankrupt', 'Go bankrupt')}</div>`;
    } else if (g.phase === 'end') {
      html = `${turnLines()}<div class="acts">${btn('end', 'End turn', { primary: true, title: 'End turn (F5)' })}</div>`;
    }
    $('now-title').textContent = title;
    $('now').innerHTML = html;
  }

  // Since your last turn: on your turn, everything the computers did since
  // you last ended a turn, grouped by whose turn it was, under a line on
  // your cash. Open until you roll, then folded (you can open it again).
  let recapOpen = null; // null: open until you roll; true/false: you toggled it
  let recapFor = -1; // the turn (g.since) recapOpen applies to
  const aboutYou = (e) => e.p !== YOU && /\byou\b/i.test(e.t);

  function renderRecap() {
    const box = $('recap-box');
    const lines = g.log.filter((e) => e.n !== undefined && e.n >= g.since && e.w !== YOU);
    const show = !g.over && !g.offer && g.turn === YOU && lines.length > 0;
    box.hidden = !show;
    if (!show) return;
    if (recapFor !== g.since) {
      recapFor = g.since;
      recapOpen = null;
    }
    const open = recapOpen ?? !turnRolled();
    const groups = [];
    for (const e of lines) {
      if (!groups.length || groups.at(-1).w !== e.w || e.turn) groups.push({ w: e.w, list: [] });
      groups.at(-1).list.push(e);
    }
    // a player's doubles make one turn; join groups of the same player in a row
    const merged = groups.reduce((out, gr) => (out.length && out.at(-1).w === gr.w ? out.at(-1).list.push(...gr.list) : out.push(gr), out), []);
    const strip = (e, w) => {
      const n = PLAYERS[w].name;
      return e.t.startsWith(`${n} `) ? e.t.slice(n.length + 1) : e.t;
    };
    const cash = g.players[YOU].cash;
    const diff = cash - g.cashThen;
    const sign = diff > 0 ? `+${money(diff)}` : diff < 0 ? `−${money(-diff)}` : 'no change';
    const mine = lines.filter(aboutYou);
    const head = `<p class="recap-you">Your cash: ${money(g.cashThen)} → <b>${money(cash)}</b> <span class="${diff > 0 ? 'up' : diff < 0 ? 'down' : 'muted'}">(${sign})</span>${mine.length ? ` · ${mine.length} event${mine.length > 1 ? 's' : ''} involving you` : ''}</p>`;
    const body = merged.map((gr) => `<div class="recap-turn"><div class="recap-who">${who(gr.w)}</div><ul>${gr.list.map((e) => `<li${aboutYou(e) ? ' class="you"' : ''}>${esc(strip(e, gr.w))}</li>`).join('')}</ul></div>`).join('');
    $('recap').innerHTML = `${head}<details${open ? ' open' : ''}><summary>${open ? 'Hide' : 'Show'} what happened (${lines.length} event${lines.length > 1 ? 's' : ''})</summary>${body}</details>`;
    $('recap').querySelector('details').addEventListener('toggle', (ev) => {
      recapOpen = ev.target.open;
      ev.target.querySelector('summary').textContent = `${recapOpen ? 'Hide' : 'Show'} what happened (${lines.length} event${lines.length > 1 ? 's' : ''})`;
    });
  }

  function renderPlayers() {
    let html = '<thead><tr><th scope="col">Player</th><th scope="col">Cash</th><th scope="col">Net worth</th><th scope="col">Owns</th></tr></thead><tbody>';
    g.players.forEach((p, k) => {
      const n = g.owner.filter((o) => o === k).length;
      const cls = [k === g.turn && !g.over ? 'last' : '', p.out ? 'out' : ''].join(' ');
      const flags = [p.jail ? '<span class="flag" title="In Compliance Review">CR</span>' : '', p.waivers.length ? `<span class="flag" title="Signed Waiver${p.waivers.length > 1 ? 's' : ''}">W${p.waivers.length > 1 ? `×${p.waivers.length}` : ''}</span>` : ''].join('');
      html += `<tr class="${cls}"><th scope="row"><i class="dot p${k}"></i>${esc(PLAYERS[k].name)}${flags}</th><td>${p.out ? '—' : money(p.cash)}</td><td>${p.out ? '—' : money(L.netWorth(g, k))}</td><td>${p.out ? '' : n}</td></tr>`;
    });
    $('players').innerHTML = `${html}</tbody>`;
  }

  // The selected space: what it is, its rents, and what you can do with it.
  function renderSelected() {
    const i = selected();
    const box = $('sel');
    if (i < 0) {
      $('sel-title').textContent = 'Selected';
      box.innerHTML = '<p class="muted">Select a space on the board to see it here.</p>';
      return;
    }
    const s = SPACES[i];
    const gr = groupOf(i);
    $('sel-title').textContent = s.name;
    const o = g.owner[i];
    const rows = [];
    const row = (label, value, cur = false) => rows.push(`<tr${cur ? ' class="last"' : ''}><th scope="row">${label}</th><td>${value}</td></tr>`);
    let head = '';
    if (s.kind === 'prop') {
      head = `<span class="chip g-${gr.color}"></span>${esc(gr.name)} · ${money(s.price)} · floors ${money(s.floor)} each`;
      const whole = o >= 0 && L.ownsGroup(g, o, s.group);
      const f = g.floors[i];
      row('Rent', money(s.rents[0]), o >= 0 && !f && !whole);
      row('Whole group', money(s.rents[0] * 2), o >= 0 && !f && whole);
      for (let k = 1; k <= 4; k++) row(`${k} floor${k > 1 ? 's' : ''}`, money(s.rents[k]), f === k);
      row('Tower', money(s.rents[5]), f === 5);
    } else if (s.kind === 'depot') {
      head = `Depot · ${money(s.price)}`;
      const n = o >= 0 ? L.IN_GROUP.depot.filter((j) => g.owner[j] === o).length : 0;
      [25, 50, 100, 200].forEach((r, k) => row(`${k + 1} depot${k ? 's' : ''}`, money(r), n === k + 1));
    } else if (s.kind === 'utility') {
      head = `Utility · ${money(s.price)}`;
      const n = o >= 0 ? L.IN_GROUP.utility.filter((j) => g.owner[j] === o).length : 0;
      row('One utility', '4× the roll', n === 1);
      row('Both', '10× the roll', n === 2);
    } else if (s.kind === 'card') head = `Draw a ${esc(s.name)} card.`;
    else if (s.kind === 'tax') head = `Pay ${money(s.tax)} to the bank.`;
    else head = { 0: `Collect ${money(L.PAYDAY)} each time you pass or land here.`, 10: `Jail. Leave by paying ${money(L.JAIL_FEE)}, using a Signed Waiver or rolling doubles; after 3 tries you pay and move. Landing here is just visiting.`, 20: 'Nothing happens here.', 30: 'Go straight to Compliance Review, without passing Payday.' }[i];

    let owner = '';
    let acts = '';
    if (L.buyable(i)) {
      owner = o < 0 ? '<p>For sale.</p>' : `<p>Owned by ${who(o)}${g.mortgaged[i] ? ' · <b>mortgaged</b> (no rent)' : ''}${s.kind === 'prop' && g.floors[i] ? ` · ${floorsText(i).toLowerCase()}` : ''}.</p>`;
      if (o === YOU && !g.over) {
        const list = [];
        if (s.kind === 'prop') {
          const ownsAll = L.ownsGroup(g, YOU, s.group);
          const why = !ownsAll ? `Own all of ${gr.name} to build` : L.IN_GROUP[s.group].some((j) => g.mortgaged[j]) ? 'Pay off the mortgages in this group to build' : g.floors[i] === L.TOWER ? 'It has a tower' : g.players[YOU].cash < s.floor ? 'Not enough cash' : 'Build evenly: add to the others in the group first';
          list.push(btn(`build:${i}`, g.floors[i] === 4 ? `Add tower ${money(s.floor)}` : `Add floor ${money(s.floor)}`, { disabled: !L.canBuild(g, YOU, i), title: L.canBuild(g, YOU, i) ? '' : why }));
          if (g.floors[i]) list.push(btn(`sell:${i}`, `Sell ${tower(g.floors[i]) ? 'tower' : 'floor'} +${money(s.floor / 2)}`, { disabled: !L.canSell(g, YOU, i), title: L.canSell(g, YOU, i) ? '' : 'Sell evenly: from the others in the group first' }));
        }
        if (g.mortgaged[i]) list.push(btn(`unmortgage:${i}`, `Pay off ${money(L.unmortgageCost(i))}`, { disabled: !L.canUnmortgage(g, YOU, i), title: L.canUnmortgage(g, YOU, i) ? '' : 'Not enough cash' }));
        else list.push(btn(`mortgage:${i}`, `Mortgage +${money(L.mortgageValue(i))}`, { disabled: !L.canMortgage(g, YOU, i), title: L.canMortgage(g, YOU, i) ? '' : 'Sell the floors in this group first' }));
        acts = `<div class="acts">${list.join('')}</div>`;
      }
    }
    const people = here(i);
    const on = people.length ? `<p class="muted">Here: ${people.map((k) => esc(PLAYERS[k].name)).join(', ')}.</p>` : '';
    box.innerHTML = `<p>${head}</p>${owner}${rows.length ? `<table class="paytable rents">${rows.join('')}</table>` : ''}${acts}${on}`;
  }

  function renderProps() {
    $('p-round').textContent = `${g.round}${g.length ? ` of ${g.length}` : ''}${record.played ? ` · won ${record.won} of ${record.played} games` : ''}`;
    $('p-turn').innerHTML = g.over ? 'Game over' : `${who(g.turn)}${g.dice && g.roller === g.turn && turnRolled() ? ` <span class="muted">· rolled ${g.dice[0]} + ${g.dice[1]}</span>` : ''}`;
    renderNow();
    renderRecap();
    renderPlayers();
    $('trade').disabled = !yourMove();
    $('trade').title = yourMove() ? 'Offer a computer player a trade' : 'You can trade on your turn';
  }

  // ---------------------------------------------------------------------------
  // Both windows

  function renderScreens() {
    const phone = KG.os() === 'phone';
    document.body.classList.toggle('one-screen', phone);
    $('props').classList.toggle('on-screen', !phone || screen === 'props');
    $('sheet').classList.toggle('on-screen', !phone || screen === 'sheet');
    for (const b of document.querySelectorAll('.screen-tabs [data-screen]')) b.setAttribute('aria-selected', String(b.dataset.screen === screen));
  }

  function render() {
    renderSheet();
    renderStatus();
    renderInfo();
    renderProps();
    renderScreens();
  }

  // ---------------------------------------------------------------------------
  // Input

  const ACTIONS = {
    roll: () => L.roll(g),
    'pay-jail': () => L.payJail(g),
    waiver: () => L.useWaiver(g),
    buy: () => L.buy(g),
    pass: () => L.pass(g),
    pay: () => L.payDebt(g),
    raise: () => L.autoRaise(g, YOU, g.debt.amount),
    bankrupt: () => L.bankrupt(g),
    end: () => L.endTurn(g),
    accept: () => L.respond(g, true),
    decline: () => L.respond(g, false),
    build: (i) => L.build(g, YOU, i),
    sell: (i) => L.sell(g, YOU, i),
    mortgage: (i) => L.mortgage(g, YOU, i),
    unmortgage: (i) => L.unmortgage(g, YOU, i),
  };

  $('props').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const [name, arg] = b.dataset.act.split(':');
    if (name === 'new') return newGame();
    if (name === 'signup') return KG.openSignup();
    if (name === 'counter') return showTrade();
    const fn = ACTIONS[name];
    if (!fn) return;
    // turn buttons are yours only on your move; property buttons any time
    if (arg === undefined && !['accept', 'decline'].includes(name) && !yourMove()) return;
    act(() => fn(arg === undefined ? undefined : +arg));
  });

  grid.addEventListener('click', (e) => {
    const cell = e.target.closest('td');
    if (!cell) return;
    sels[tab] = { x: +cell.dataset.x, y: +cell.dataset.y };
    renderSel();
  });

  for (const b of document.querySelectorAll('[data-tab]')) {
    b.addEventListener('click', () => {
      tab = b.dataset.tab;
      renderSheet();
    });
  }

  $('info').addEventListener('click', (e) => {
    if (e.target.closest('[data-new]')) newGame();
    else if (e.target.closest('[data-cancel]')) {
      ask = null;
      renderInfo();
    }
  });
  $('new').addEventListener('click', askNewGame);
  $('new2').addEventListener('click', askNewGame);

  // Length applies to this game when it still can, otherwise from the next.
  const lengthSel = $('length');
  lengthSel.value = String(settings.length);
  lengthSel.addEventListener('change', () => {
    settings.length = +lengthSel.value;
    write(`${KEY}-settings`, settings);
    if (!g.over && (!settings.length || settings.length >= g.round)) {
      g.length = settings.length;
      note = settings.length ? `This game now ends after round ${settings.length}; the highest net worth wins.` : 'This game now goes on until one player is left.';
    } else note = `It’s already round ${g.round}, so ${settings.length} rounds starts with your next game.`;
    save();
    render();
  });

  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-screen]');
    if (s) {
      screen = s.dataset.screen;
      renderScreens();
    }
  });

  let active = 'props';
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('.kg-modal:not([hidden])') || e.target.closest('input, textarea, select')) return;
    const cmd = e.ctrlKey || e.metaKey;
    // F5 / Ctrl+R: Roll, or End turn
    if (e.key === 'F5' || (cmd && !e.shiftKey && e.key.toLowerCase() === 'r')) {
      e.preventDefault();
      if (yourMove() && g.phase === 'roll') act(() => L.roll(g));
      else if (yourMove() && g.phase === 'end') act(() => L.endTurn(g));
      return;
    }
    if (cmd || e.altKey) return;
    if (e.key === 'F2') {
      e.preventDefault();
      askNewGame();
      return;
    }
    if (e.key === 'Escape' && ask) {
      ask = null;
      renderInfo();
      return;
    }
    if (active === 'sheet') {
      const MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const m = MOVES[e.key];
      if (m) {
        e.preventDefault();
        const { cols, rows } = DIMS[tab];
        const s = sels[tab];
        sels[tab] = { x: Math.min(cols - 1, Math.max(0, s.x + m[0])), y: Math.min(rows - 1, Math.max(0, s.y + m[1])) };
        renderSel();
        td(sels[tab].x, sels[tab].y).scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  });

  addEventListener('pagehide', () => g && save());

  // ---------------------------------------------------------------------------
  // Trade dialog

  // The trade dialog. With a computer's offer waiting, it's a counteroffer:
  // filled in with their offer, to that player only.
  function showTrade() {
    const offer = g.offer;
    if ((!yourMove() && !offer) || g.over || document.querySelector('.trade-modal')) return;
    const others = offer ? [offer.from] : L.alive(g).filter((p) => p !== YOU);
    if (!others.length) return;
    const box = document.createElement('div');
    box.className = 'kg-modal trade-modal';
    box.innerHTML = `<div class="window kg-dialog trade-dlg" role="dialog" aria-modal="true" aria-labelledby="trade-title">
      <div class="titlebar">
        <div class="lights"><span class="close" data-close></span><span class="min"></span><span class="max"></span></div>
        <div class="window-title" id="trade-title">${offer ? `Counteroffer to ${esc(PLAYERS[offer.from].name)}` : 'Propose a trade'}</div>
      </div>
      <div class="trade-body">
        <label class="t-with">Trade with <select id="t-with"${offer ? ' disabled' : ''}>${others.map((p) => `<option value="${p}">${esc(PLAYERS[p].name)}</option>`).join('')}</select></label>${offer ? '<p class="t-note">Their offer is filled in. Change it and send it back; if they turn it down, their offer still stands.</p>' : ''}
        <div class="trade-cols">
          <fieldset><legend>You give</legend><div class="t-list" id="t-give"></div><label class="t-cash">Cash $<input type="number" min="0" step="10" id="t-give-cash" value="0" inputmode="numeric"></label><div id="t-give-w"></div></fieldset>
          <fieldset><legend>You get</legend><div class="t-list" id="t-get"></div><label class="t-cash">Cash $<input type="number" min="0" step="10" id="t-get-cash" value="0" inputmode="numeric"></label><div id="t-get-w"></div></fieldset>
        </div>
        <p class="t-msg" id="t-msg" aria-live="polite"></p>
      </div>
      <div class="trade-foot"><button class="kg-btn" type="button" data-close>Cancel</button><button class="kg-btn kg-primary" type="button" id="t-go">${offer ? 'Send counteroffer' : 'Propose'}</button></div>
    </div>`;
    const q = () => +box.querySelector('#t-with').value;
    const list = (p) =>
      L.holdings(g, p)
        .map((i) => {
          const s = SPACES[i];
          const gr = groupOf(i);
          const built = s.kind === 'prop' && L.IN_GROUP[s.group].some((j) => g.floors[j] > 0);
          return `<label class="t-prop${built ? ' off' : ''}"${built ? ' title="Sell the floors in this group first"' : ''}><input type="checkbox" value="${i}"${built ? ' disabled' : ''}><span class="chip g-${gr.color}"></span>${esc(s.name)}<span class="muted">${money(s.price)}${g.mortgaged[i] ? ' (m)' : ''}</span></label>`;
        })
        .join('') || '<p class="muted">No property.</p>';
    const waiver = (p, id) => (g.players[p].waivers.length ? `<label class="t-prop"><input type="checkbox" id="${id}">Signed Waiver</label>` : '');
    const fill = () => {
      box.querySelector('#t-give').innerHTML = list(YOU);
      box.querySelector('#t-give-w').innerHTML = waiver(YOU, 't-give-waiver');
      box.querySelector('#t-get').innerHTML = list(q());
      box.querySelector('#t-get-w').innerHTML = waiver(q(), 't-get-waiver');
      box.querySelector('#t-msg').textContent = `${PLAYERS[q()].name} has ${money(g.players[q()].cash)}. You have ${money(g.players[YOU].cash)}.`;
    };
    const picked = (id) => [...box.querySelectorAll(`#${id} input:checked`)].map((c) => +c.value);
    const done = () => {
      box.remove();
      document.removeEventListener('keydown', onKey, true);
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
    box.querySelector('#t-with').addEventListener('change', fill);
    box.querySelector('#t-go').addEventListener('click', () => {
      const cashOf = (id) => Math.max(0, Math.floor(+box.querySelector(id).value || 0));
      const o = {
        with: q(),
        give: { props: picked('t-give'), cash: cashOf('#t-give-cash'), waivers: box.querySelector('#t-give-waiver')?.checked ? 1 : 0 },
        get: { props: picked('t-get'), cash: cashOf('#t-get-cash'), waivers: box.querySelector('#t-get-waiver')?.checked ? 1 : 0 },
      };
      const problem = L.tradeProblem(g, o);
      if (problem) {
        box.querySelector('#t-msg').textContent = problem;
        return;
      }
      const r = offer ? L.counter(g, o) : L.propose(g, o);
      if (r.ok) {
        done();
        act(() => true);
        note = `<b>${esc(PLAYERS[o.with].name)} accepted your ${offer ? 'counteroffer' : 'trade'}.</b>`;
        renderInfo();
      } else {
        box.querySelector('#t-msg').innerHTML = `<b>${esc(PLAYERS[o.with].name)}:</b> ${esc(r.reason)}`;
        save();
        render();
      }
    });
    document.addEventListener('keydown', onKey, true);
    document.body.append(box);
    fill();
    if (offer) {
      // their offer from your side: what they give is what you get
      const tick = (id, props) => props.forEach((i) => box.querySelector(`#${id} input[value="${i}"]`)?.setAttribute('checked', ''));
      tick('t-give', offer.get.props);
      tick('t-get', offer.give.props);
      box.querySelector('#t-give-cash').value = offer.get.cash || 0;
      box.querySelector('#t-get-cash').value = offer.give.cash || 0;
      if (offer.get.waivers) box.querySelector('#t-give-waiver')?.setAttribute('checked', '');
      if (offer.give.waivers) box.querySelector('#t-get-waiver')?.setAttribute('checked', '');
      box.querySelector('#t-get-cash').focus();
    } else box.querySelector('#t-with').focus();
  }
  $('trade').addEventListener('click', showTrade);

  // ---------------------------------------------------------------------------
  // Help: a Notes window with the rules

  const HELP = `
    <h2>Be the last one standing</h2>
    <ul>
      <li>You and three computer players start with ${money(L.START_CASH)}. On your turn, <b>Roll</b> in the Properties window. Doubles roll again; a third doubles sends you to Compliance Review.</li>
      <li>Pass or land on <b>Payday</b> to collect ${money(L.PAYDAY)}.</li>
      <li>Land on a building, depot or utility nobody owns and you can buy it. If someone owns it, you pay them rent (none while it’s mortgaged).</li>
    </ul>
    <h2>Building</h2>
    <ul>
      <li>Own a whole color group and its rent doubles. Then select a building on the board and <b>Add floor</b>: up to 4 floors, then a tower. Build evenly across the group.</li>
      <li>Depots charge $25, $50, $100 or $200 by how many the owner has. Utilities charge 4× the roll, or 10× with both.</li>
    </ul>
    <h2>Money trouble</h2>
    <ul>
      <li><b>Mortgage</b> a property for half its price (sell its group’s floors first). Paying it off costs that plus 10%. Floors sell back for half.</li>
      <li>If you owe more than you can raise, you go bankrupt and the game is over for you.</li>
    </ul>
    <h2>Trading</h2>
    <ul>
      <li><b>Trade…</b> offers a computer player properties and cash. They accept or explain why not. They also trade with each other, and sometimes make you an offer: accept it, decline it, or <b>Counter…</b> with changes (if they turn your counter down, their offer still stands).</li>
    </ul>
    <h2>Cards and corners</h2>
    <ul>
      <li><b>Memo</b> cards mostly move you; <b>Audit</b> cards mostly pay or charge you. A <b>Signed Waiver</b> gets you out of Compliance Review free.</li>
      <li><b>Flagged by Compliance</b> sends you to <b>Compliance Review</b>. Get out by paying ${money(L.JAIL_FEE)}, using a waiver or rolling doubles; after 3 tries you pay and move.</li>
    </ul>
    <h2>Length</h2>
    <ul>
      <li>Play until one player is left, or set Length to 40 or 20 rounds: then the highest net worth (cash, property and buildings) wins.</li>
      <li>F5 rolls or ends your turn. F2 starts a new game. The Ledger tab lists every space.</li>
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
      <div class="notes-status"><span>Ln 1, Col 1</span><span>UTF-8</span><button class="kg-btn kg-primary" type="button" data-close>Back to work</button></div>
    </div>`;
    const done = () => {
      box.remove();
      document.removeEventListener('keydown', onKey, true);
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
  $('help2').addEventListener('click', showHelp);

  // ---------------------------------------------------------------------------
  // Windows

  let topZ = 20;
  function focusWindow(win) {
    win.style.zIndex = ++topZ;
    active = win.id;
    for (const w of document.querySelectorAll('.window[data-app]:not(.kg-dialog)')) w.classList.toggle('focused', w === win);
  }
  for (const win of [$('sheet'), $('props')]) win.addEventListener('pointerdown', () => focusWindow(win), true);

  function retitle() {
    $('sheet-title').textContent = KG.pick({ value: 'Portfolio - Spreadsheet', quality: 'Portfolio', power: 'Portfolio — Spreadsheet' });
  }

  // ---------------------------------------------------------------------------
  // Start

  retitle();
  const saved = read(`${KEY}-game`);
  if (L.valid(saved)) {
    g = saved;
    if (!g.over) lengthSel.value = String((settings.length = g.length));
    render();
    run();
  } else newGame();

  const PROPS_W = 360;
  const sheetW = (a) => Math.max(480, Math.min(960, a.w - PROPS_W - 48));
  KG.makeWindow($('sheet'), {
    minW: 420,
    minH: 340,
    storageKey: `${KEY}-sheet`,
    rect: (a) => ({ x: a.x + 16, y: a.y + 16, w: sheetW(a), h: Math.min(720, a.h - 32) }),
  });
  KG.makeWindow($('props'), {
    minW: 320,
    minH: 360,
    storageKey: `${KEY}-props`,
    rect: (a) => {
      const left = Math.min(a.x + 16 + sheetW(a) + 16, a.x + a.w - PROPS_W - 16);
      return { x: left, y: a.y + 32, w: PROPS_W, h: Math.min(760, a.h - 48) };
    },
  });
  focusWindow($('props'));

  KG.onChange(() => {
    retitle();
    render();
  });
})();

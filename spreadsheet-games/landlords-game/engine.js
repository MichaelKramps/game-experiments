// The Landlord's Game: the board, the rules and the three computer players,
// with no DOM, so tools/check-engine.js can run it under node. See DESIGN.md.
//
// Players are 0 (you) to 3. Spaces are 0 (Payday) to 39. A game:
//   players: [{ cash, pos, jail, tries, waivers: ['memo'|'audit'…], out, outAt }]
//   owner[40] (-1 = the bank), floors[40] (0–4 floors, 5 = a tower),
//   mortgaged[40], decks: { memo: [card index…], audit: […] } (top first),
//   first, turn, round, length (0 = until one's left, else rounds), phase,
//   dice, doubles, again, buy (the space on offer), debt, landed, log, over,
//   ranking.
//
// Phases, for whoever's turn it is:
//   roll  — roll (or, in Compliance Review, pay $50 / use a waiver / roll for doubles)
//   buy   — buy the space you landed on, or pass
//   debt  — you owe more than you have: raise it (sell floors, mortgage) and
//           pay, or go bankrupt
//   end   — end the turn
//   over  — the game is over
// Building, selling and mortgaging can happen in any phase but over.

const Landlord = (() => {
  const START_CASH = 1500;
  const PAYDAY = 200;
  const JAIL = 10; // Compliance Review
  const GO_TO_JAIL = 30; // Flagged by Compliance
  const JAIL_FEE = 50;
  const JAIL_TRIES = 3;
  const TOWER = 5;
  const LENGTHS = [0, 20, 40]; // until one's left, Short, Standard
  const MAX_ROUNDS = 150; // a game that runs this long ends on net worth anyway
  const YOU = 0;

  const PLAYERS = [
    { name: 'You', short: 'Y' },
    { name: 'Birchwood LLC', short: 'B' },
    { name: 'Calder Group', short: 'C' },
    { name: 'Dunmore Trust', short: 'D' },
  ];

  const GROUPS = {
    mill: { name: 'Mill Row', color: 'brown', floor: 50 },
    harbor: { name: 'Harbor', color: 'lightblue', floor: 50 },
    midtown: { name: 'Midtown', color: 'pink', floor: 100 },
    campus: { name: 'Campus', color: 'orange', floor: 100 },
    riverside: { name: 'Riverside', color: 'red', floor: 150 },
    uptown: { name: 'Uptown', color: 'yellow', floor: 150 },
    financial: { name: 'Financial', color: 'green', floor: 200 },
    skyline: { name: 'Skyline', color: 'navy', floor: 200 },
    depot: { name: 'Depots', color: 'depot' },
    utility: { name: 'Utilities', color: 'utility' },
  };

  const S = (name, short, kind, extra = {}) => ({ name, short, kind, ...extra });
  const P = (name, short, group, price) => S(name, short, 'prop', { group, price });
  const SPACES = [
    S('Payday', 'Payday', 'corner'),
    P('Old Mill Lofts', 'Old Mill', 'mill', 50),
    S('Audit', 'Audit', 'card', { deck: 'audit' }),
    P('Tannery Studios', 'Tannery', 'mill', 60),
    S('Payroll Tax', 'Payroll Tax', 'tax', { tax: 200 }),
    S('North Depot', 'N. Depot', 'depot', { group: 'depot', price: 200 }),
    P('Pier 9 Offices', 'Pier 9', 'harbor', 90),
    P('Dockside Plaza', 'Dockside', 'harbor', 90),
    S('Memo', 'Memo', 'card', { deck: 'memo' }),
    P('Lighthouse Suites', 'Lighthouse', 'harbor', 110),
    S('Compliance Review', 'Compliance', 'corner'),
    P('Maple Court', 'Maple Ct', 'midtown', 130),
    S('Power Co.', 'Power Co.', 'utility', { group: 'utility', price: 150 }),
    P('Cedar Commons', 'Cedar Cmns', 'midtown', 130),
    P('Birch Center', 'Birch Ctr', 'midtown', 150),
    S('East Depot', 'E. Depot', 'depot', { group: 'depot', price: 200 }),
    P('Lab Annex', 'Lab Annex', 'campus', 170),
    S('Audit', 'Audit', 'card', { deck: 'audit' }),
    P('Innovation Hub', 'Innov. Hub', 'campus', 170),
    P('Research Park', 'Research Pk', 'campus', 190),
    S('Coffee Break', 'Coffee Break', 'corner'),
    P('Riverfront Exchange', 'Riverfront', 'riverside', 210),
    S('Memo', 'Memo', 'card', { deck: 'memo' }),
    P('Ferry Point', 'Ferry Pt', 'riverside', 210),
    P('Bridgeview Center', 'Bridgeview', 'riverside', 230),
    S('South Depot', 'S. Depot', 'depot', { group: 'depot', price: 200 }),
    P('Gallery Row', 'Gallery Row', 'uptown', 250),
    P('Sunset Plaza', 'Sunset Plz', 'uptown', 250),
    S('Water Co.', 'Water Co.', 'utility', { group: 'utility', price: 150 }),
    P('Canal House', 'Canal Hse', 'uptown', 270),
    S('Flagged by Compliance', 'Flagged', 'corner'),
    P('Ledger Square', 'Ledger Sq', 'financial', 290),
    P('Treasury Court', 'Treasury Ct', 'financial', 290),
    S('Audit', 'Audit', 'card', { deck: 'audit' }),
    P('Merchant Hall', 'Merchant Hl', 'financial', 310),
    S('West Depot', 'W. Depot', 'depot', { group: 'depot', price: 200 }),
    S('Memo', 'Memo', 'card', { deck: 'memo' }),
    P('Meridian One', 'Meridian 1', 'skyline', 340),
    S('Expense Report', 'Expense Rpt', 'tax', { tax: 100 }),
    P('Apex Place', 'Apex Pl', 'skyline', 380),
  ];

  // Rents: base 7.5% of the price; 1–4 floors and a tower pay 5×, 15×, 40×,
  // 55× and 70× the base, rounded to $5.
  const MULT = [5, 15, 40, 55, 70];
  const r5 = (v) => (v < 50 ? v : Math.round(v / 5) * 5);
  for (const s of SPACES) {
    if (s.kind !== 'prop') continue;
    const base = Math.round(s.price * 0.075);
    s.rents = [base, ...MULT.map((m) => r5(base * m))];
    s.floor = GROUPS[s.group].floor;
  }
  const DEPOT_RENT = [0, 25, 50, 100, 200];
  const UTIL_MULT = [0, 4, 10];

  const buyable = (i) => SPACES[i].price > 0;
  const IN_GROUP = {};
  SPACES.forEach((s, i) => s.group && (IN_GROUP[s.group] ||= []).push(i));
  const PROP_GROUPS = Object.keys(GROUPS).filter((k) => GROUPS[k].floor);

  // ---------------------------------------------------------------------------
  // Cards. act: to (advance to a space), near ('depot'|'utility'), back,
  // jail, waiver, cash (+/-), repairs [per floor, per tower], each (+ collect
  // from every player, - pay every player).

  const DECKS = {
    memo: [
      { text: 'All-hands at Payday: advance to Payday and collect $200.', to: 0 },
      { text: 'Client lunch at Apex Place: advance there.', to: 39 },
      { text: 'Site visit to Riverfront Exchange: advance there (collect $200 if you pass Payday).', to: 21 },
      { text: 'Walkthrough at Maple Court: advance there (collect $200 if you pass Payday).', to: 11 },
      { text: 'Catch the next shuttle: advance to the nearest depot. If someone owns it, pay double rent.', near: 'depot' },
      { text: 'Catch the next shuttle: advance to the nearest depot. If someone owns it, pay double rent.', near: 'depot' },
      { text: 'Meter reading: advance to the nearest utility. If someone owns it, roll and pay 10× the roll.', near: 'utility' },
      { text: 'Forgot your badge: go back 3 spaces.', back: 3 },
      { text: 'Flagged by Compliance: go to Compliance Review without passing Payday.', jail: true },
      { text: 'Signed Waiver: keep this card to leave Compliance Review for free.', waiver: true },
      { text: 'Morning commute: advance to North Depot (collect $200 if you pass Payday).', to: 5 },
      { text: 'Expense approved: collect $50.', cash: 50 },
      { text: 'Quarterly bonus: collect $150.', cash: 150 },
      { text: 'Building inspection: pay $25 per floor and $100 per tower.', repairs: [25, 100] },
      { text: 'Promoted to team lead: pay each player $50.', each: -50 },
      { text: 'Parking ticket: pay $15.', cash: -15 },
    ],
    audit: [
      { text: 'Direct deposit: advance to Payday and collect $200.', to: 0 },
      { text: 'Accounting error in your favor: collect $200.', cash: 200 },
      { text: 'Consultant’s invoice: pay $50.', cash: -50 },
      { text: 'Signed Waiver: keep this card to leave Compliance Review for free.', waiver: true },
      { text: 'Flagged by Compliance: go to Compliance Review without passing Payday.', jail: true },
      { text: 'Stock options vest: collect $100.', cash: 100 },
      { text: 'Holiday bonus: collect $100.', cash: 100 },
      { text: 'Overtime paid: collect $20.', cash: 20 },
      { text: 'Work anniversary: collect $10 from each player.', each: 10 },
      { text: 'Travel reimbursed: collect $100.', cash: 100 },
      { text: 'Mandatory training course: pay $100.', cash: -100 },
      { text: 'Health plan premium: pay $50.', cash: -50 },
      { text: 'Referral bonus: collect $25.', cash: 25 },
      { text: 'Fire code upgrade: pay $40 per floor and $115 per tower.', repairs: [40, 115] },
      { text: 'Sold the old laptops: collect $45.', cash: 45 },
      { text: 'Found an unpaid invoice: collect $100.', cash: 100 },
    ],
  };
  const DECK_NAMES = { memo: 'Memo', audit: 'Audit' };

  const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

  function shuffled(n, rand) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function newGame(length = 0, rand = Math.random) {
    const first = Math.floor(rand() * 4);
    const g = {
      players: PLAYERS.map(() => ({ cash: START_CASH, pos: 0, jail: false, tries: 0, waivers: [], out: false, outAt: 0 })),
      owner: Array(40).fill(-1),
      floors: Array(40).fill(0),
      mortgaged: Array(40).fill(false),
      decks: { memo: shuffled(16, rand), audit: shuffled(16, rand) },
      first,
      turn: first,
      round: 1,
      length: LENGTHS.includes(length) ? length : 0,
      phase: 'roll',
      dice: null,
      doubles: 0,
      again: false,
      buy: null,
      debt: null,
      landed: null,
      outs: 0,
      traded: false, // this turn's player has had its chance to trade
      offer: null, // a computer's offer to you, waiting for an answer
      offerRound: -99,
      declined: [], // 'q:group' offers you turned down, not made again
      mark: true, // the next log entry starts a turn
      seq: 0, // the next log entry's number
      since: 0, // the first log entry after your last turn ended (for the recap)
      cashThen: START_CASH, // your cash when your last turn ended
      log: [],
      over: false,
      ranking: null,
    };
    log(g, first, `${PLAYERS[first].name === 'You' ? 'You go' : `${PLAYERS[first].name} goes`} first.`);
    return g;
  }

  const name = (p) => PLAYERS[p].name;
  const obj = (p) => (p === YOU ? 'you' : name(p)); // "pays you", "bankrupt to you"
  // "You pay" / "Calder Group pays"
  const verb = (p, you, them) => `${name(p)} ${p === YOU ? you : them}`;

  // Each entry: p (whose it is), t (text), r (round), w (whose turn it
  // happened in), n (a running number, kept as old entries drop off);
  // turn: true on the first entry of a player's turn.
  function log(g, p, t) {
    const e = { p, t, r: g.round, w: g.turn, n: g.seq++ };
    if (g.mark) {
      e.turn = true;
      g.mark = false;
    }
    g.log.push(e);
    if (g.log.length > 200) g.log.splice(0, g.log.length - 200);
  }

  // ---------------------------------------------------------------------------
  // Facts about the board

  const alive = (g) => g.players.map((_, i) => i).filter((i) => !g.players[i].out);
  const ownsGroup = (g, p, group) => IN_GROUP[group].every((i) => g.owner[i] === p);
  const groupFloors = (g, group) => IN_GROUP[group].map((i) => g.floors[i]);
  const groupBuilt = (g, group) => groupFloors(g, group).some((f) => f > 0);
  const count = (g, p, group) => IN_GROUP[group].filter((i) => g.owner[i] === p).length;

  // The rent on space i, for a roll of `roll`. mul: 2 doubles a depot's rent
  // (Memo card); 'util10' charges 10× a utility roll.
  function rent(g, i, roll = 7, mul = 1) {
    const s = SPACES[i];
    const o = g.owner[i];
    if (o < 0 || g.mortgaged[i]) return 0;
    if (s.kind === 'prop') {
      if (g.floors[i]) return s.rents[g.floors[i]];
      return s.rents[0] * (ownsGroup(g, o, s.group) ? 2 : 1);
    }
    if (s.kind === 'depot') return DEPOT_RENT[count(g, o, 'depot')] * (mul === 2 ? 2 : 1);
    if (s.kind === 'utility') return roll * (mul === 'util10' ? 10 : UTIL_MULT[count(g, o, 'utility')]);
    return 0;
  }

  const unmortgageCost = (i) => Math.ceil(SPACES[i].price * 0.55);
  const mortgageValue = (i) => SPACES[i].price / 2;

  function canBuild(g, p, i) {
    const s = SPACES[i];
    if (g.over || s.kind !== 'prop' || g.owner[i] !== p) return false;
    if (!ownsGroup(g, p, s.group) || IN_GROUP[s.group].some((j) => g.mortgaged[j])) return false;
    const fl = groupFloors(g, s.group);
    return g.floors[i] < TOWER && g.floors[i] === Math.min(...fl) && g.players[p].cash >= s.floor;
  }
  function canSell(g, p, i) {
    const s = SPACES[i];
    if (g.over || s.kind !== 'prop' || g.owner[i] !== p || !g.floors[i]) return false;
    return g.floors[i] === Math.max(...groupFloors(g, s.group));
  }
  function canMortgage(g, p, i) {
    const s = SPACES[i];
    if (g.over || !buyable(i) || g.owner[i] !== p || g.mortgaged[i]) return false;
    return s.kind !== 'prop' || !groupBuilt(g, s.group);
  }
  const canUnmortgage = (g, p, i) => !g.over && g.owner[i] === p && g.mortgaged[i] && g.players[p].cash >= unmortgageCost(i);

  function build(g, p, i) {
    if (!canBuild(g, p, i)) return false;
    g.players[p].cash -= SPACES[i].floor;
    g.floors[i]++;
    log(g, p, `${verb(p, 'add', 'adds')} ${g.floors[i] === TOWER ? 'a tower' : `floor ${g.floors[i]}`} to ${SPACES[i].name} (${money(SPACES[i].floor)}).`);
    return true;
  }
  function sell(g, p, i) {
    if (!canSell(g, p, i)) return false;
    const back = SPACES[i].floor / 2;
    g.players[p].cash += back;
    log(g, p, `${verb(p, 'sell', 'sells')} ${g.floors[i] === TOWER ? 'the tower' : 'a floor'} on ${SPACES[i].name} for ${money(back)}.`);
    g.floors[i]--;
    return true;
  }
  function mortgage(g, p, i) {
    if (!canMortgage(g, p, i)) return false;
    g.mortgaged[i] = true;
    g.players[p].cash += mortgageValue(i);
    log(g, p, `${verb(p, 'mortgage', 'mortgages')} ${SPACES[i].name} for ${money(mortgageValue(i))}.`);
    return true;
  }
  function unmortgage(g, p, i) {
    if (!canUnmortgage(g, p, i)) return false;
    g.mortgaged[i] = false;
    g.players[p].cash -= unmortgageCost(i);
    log(g, p, `${verb(p, 'pay', 'pays')} off the mortgage on ${SPACES[i].name} (${money(unmortgageCost(i))}).`);
    return true;
  }

  // Everything a player could raise: cash, plus half back on every floor and
  // the mortgage on every property.
  function raisable(g, p) {
    let n = g.players[p].cash;
    for (let i = 0; i < 40; i++) {
      if (g.owner[i] !== p) continue;
      if (SPACES[i].kind === 'prop') n += (g.floors[i] * SPACES[i].floor) / 2;
      if (!g.mortgaged[i]) n += mortgageValue(i);
    }
    return n;
  }

  // Cash + property prices (half if mortgaged) + what the buildings cost.
  function netWorth(g, p) {
    let n = g.players[p].cash;
    for (let i = 0; i < 40; i++) {
      if (g.owner[i] !== p) continue;
      n += g.mortgaged[i] ? mortgageValue(i) : SPACES[i].price;
      if (SPACES[i].kind === 'prop') n += g.floors[i] * SPACES[i].floor;
    }
    return n;
  }

  const holdings = (g, p) => SPACES.map((_, i) => i).filter((i) => g.owner[i] === p);

  // ---------------------------------------------------------------------------
  // Turns

  const roll2 = (rand) => [1 + Math.floor(rand() * 6), 1 + Math.floor(rand() * 6)];

  // After a landing is settled: roll again on doubles, otherwise end the turn.
  function settle(g) {
    if (g.over) return;
    const P_ = g.players[g.turn];
    if (P_.out) return endTurn(g);
    g.phase = g.again && !P_.jail ? 'roll' : 'end';
    if (P_.jail) g.again = false;
  }

  // Charge p `amount`, to player `to`, the bank (-1) or every other player
  // ('each', amount per player). If p can't cover it, the game waits in the
  // debt phase. `then` runs once it's paid (a jail roll moves after the fee).
  function charge(g, p, amount, to, why, then = null) {
    const each = to === 'each' ? alive(g).filter((q) => q !== p) : null;
    const total = each ? amount * each.length : amount;
    if (g.players[p].cash >= total) {
      pay(g, p, total, to, amount);
      return true;
    }
    g.debt = { p, amount: total, to, per: amount, why, then };
    g.phase = 'debt';
    log(g, p, `${verb(p, 'owe', 'owes')} ${money(total)} and ${p === YOU ? 'have' : 'has'} ${money(g.players[p].cash)}.`);
    return false;
  }

  function pay(g, p, total, to, per) {
    g.players[p].cash -= total;
    if (to === 'each') for (const q of alive(g)) q !== p && (g.players[q].cash += per);
    else if (to >= 0) g.players[to].cash += total;
  }

  function sendToJail(g, p) {
    const P_ = g.players[p];
    P_.pos = JAIL;
    P_.jail = true;
    P_.tries = 0;
    g.again = false;
    g.landed = JAIL;
    log(g, p, `${verb(p, 'go', 'goes')} to Compliance Review.`);
  }

  // Move p forward n spaces, collecting Payday on the way past, then land.
  function moveBy(g, p, n, rand, mul) {
    const P_ = g.players[p];
    const from = P_.pos;
    P_.pos = (from + n) % 40;
    if (from + n >= 40) {
      P_.cash += PAYDAY;
      log(g, p, `${verb(p, P_.pos === 0 ? 'land on' : 'pass', P_.pos === 0 ? 'lands on' : 'passes')} Payday: +${money(PAYDAY)}.`);
    }
    land(g, p, rand, mul);
  }

  function land(g, p, rand, mul = 1) {
    const P_ = g.players[p];
    const i = P_.pos;
    const s = SPACES[i];
    g.landed = i;
    if (s.kind === 'corner') {
      if (i === GO_TO_JAIL) {
        log(g, p, `${verb(p, 'land', 'lands')} on Flagged by Compliance.`);
        sendToJail(g, p);
      } else if (i !== 0) log(g, p, `${verb(p, 'land', 'lands')} on ${s.name}${i === JAIL ? ' (just visiting)' : ''}.`);
    } else if (s.kind === 'tax') {
      log(g, p, `${verb(p, 'land', 'lands')} on ${s.name}: pay ${money(s.tax)}.`);
      if (!charge(g, p, s.tax, -1, s.name)) return;
    } else if (s.kind === 'card') {
      if (!draw(g, p, s.deck, rand)) return;
    } else {
      const o = g.owner[i];
      if (o < 0) {
        log(g, p, `${verb(p, 'land', 'lands')} on ${s.name} (for sale, ${money(s.price)}).`);
        g.buy = i;
        g.phase = 'buy';
        return;
      }
      if (o === p) log(g, p, `${verb(p, 'land', 'lands')} on ${s.name} (${p === YOU ? 'yours' : 'theirs'}).`);
      else if (g.mortgaged[i]) log(g, p, `${verb(p, 'land', 'lands')} on ${s.name} (mortgaged, no rent).`);
      else {
        let roll = g.dice ? g.dice[0] + g.dice[1] : 7;
        if (mul === 'util10') {
          const d = roll2(rand);
          roll = d[0] + d[1];
          log(g, p, `${verb(p, 'roll', 'rolls')} ${d[0]} + ${d[1]} for the meter reading.`);
        }
        const r = rent(g, i, roll, mul);
        log(g, p, `${verb(p, 'land', 'lands')} on ${s.name}: ${p === YOU ? 'pay' : 'pays'} ${obj(o)} ${money(r)} rent.`);
        if (!charge(g, p, r, o, `rent on ${s.name}`)) return;
      }
    }
    settle(g);
  }

  // Draw from a deck and do what the card says. Returns false if it left the
  // game waiting (debt), true otherwise.
  function draw(g, p, deck, rand) {
    const P_ = g.players[p];
    const k = g.decks[deck].shift();
    const c = DECKS[deck][k];
    log(g, p, `${DECK_NAMES[deck]}: ${c.text}`);
    if (c.waiver) {
      P_.waivers.push(deck);
      return true;
    }
    g.decks[deck].push(k);
    if (c.to !== undefined) {
      moveBy(g, p, (c.to - P_.pos + 40) % 40 || 40, rand);
      return false; // moveBy landed and settled
    }
    if (c.near) {
      let n = 1;
      while (SPACES[(P_.pos + n) % 40].kind !== c.near) n++;
      moveBy(g, p, n, rand, c.near === 'depot' ? 2 : 'util10');
      return false;
    }
    if (c.back) {
      P_.pos = (P_.pos - c.back + 40) % 40;
      land(g, p, rand);
      return false;
    }
    if (c.jail) {
      sendToJail(g, p);
      return true;
    }
    if (c.cash > 0) P_.cash += c.cash;
    else if (c.cash < 0) return charge(g, p, -c.cash, -1, 'the card');
    if (c.repairs) {
      let fl = 0;
      let towers = 0;
      for (const i of holdings(g, p)) if (g.floors[i] === TOWER) towers++;
      else fl += g.floors[i];
      const due = fl * c.repairs[0] + towers * c.repairs[1];
      if (due) {
        log(g, p, `${fl} floor${fl === 1 ? '' : 's'} and ${towers} tower${towers === 1 ? '' : 's'}: ${money(due)}.`);
        return charge(g, p, due, -1, 'the card');
      }
      log(g, p, 'Nothing to pay: no buildings.');
    }
    if (c.each < 0) return charge(g, p, -c.each, 'each', 'the card');
    if (c.each > 0) {
      // Everyone else pays p; anyone short sells and mortgages, and goes
      // bankrupt to p if that isn't enough.
      for (const q of alive(g)) {
        if (q === p) continue;
        if (g.players[q].cash < c.each) autoRaise(g, q, c.each);
        if (g.players[q].cash >= c.each) pay(g, q, c.each, p);
        else goBankrupt(g, q, p);
        if (g.over) return false;
      }
    }
    return true;
  }

  // Roll for whoever's turn it is. dice: [a, b] to fix the roll (tests).
  function roll(g, dice = null, rand = Math.random) {
    if (g.over || g.phase !== 'roll') return false;
    const p = g.turn;
    const P_ = g.players[p];
    const d = dice || roll2(rand);
    g.dice = d;
    g.roller = p;
    const total = d[0] + d[1];
    const dbl = d[0] === d[1];
    if (P_.jail) {
      g.again = false;
      if (dbl) {
        P_.jail = false;
        P_.tries = 0;
        log(g, p, `${verb(p, 'roll', 'rolls')} ${d[0]} + ${d[1]}, doubles: out of Compliance Review.`);
        moveBy(g, p, total, rand);
        return true;
      }
      P_.tries++;
      if (P_.tries < JAIL_TRIES) {
        log(g, p, `${verb(p, 'roll', 'rolls')} ${d[0]} + ${d[1]}: no doubles, still in Compliance Review.`);
        g.phase = 'end';
        return true;
      }
      log(g, p, `${verb(p, 'roll', 'rolls')} ${d[0]} + ${d[1]}: third try, ${p === YOU ? 'pay' : 'pays'} ${money(JAIL_FEE)} to leave.`);
      P_.jail = false;
      P_.tries = 0;
      if (charge(g, p, JAIL_FEE, -1, 'the Compliance Review fee', { move: total })) moveBy(g, p, total, rand);
      return true;
    }
    if (dbl) {
      g.doubles++;
      if (g.doubles === 3) {
        log(g, p, `${verb(p, 'roll', 'rolls')} ${d[0]} + ${d[1]}: a third doubles.`);
        sendToJail(g, p);
        g.phase = 'end';
        return true;
      }
    }
    g.again = dbl;
    log(g, p, `${verb(p, 'roll', 'rolls')} ${d[0]} + ${d[1]}${dbl ? ', doubles' : ''}.`);
    moveBy(g, p, total, rand);
    return true;
  }

  // Leaving Compliance Review before rolling: pay or use a waiver.
  function payJail(g) {
    const p = g.turn;
    const P_ = g.players[p];
    if (g.over || g.phase !== 'roll' || !P_.jail || P_.cash < JAIL_FEE) return false;
    P_.cash -= JAIL_FEE;
    P_.jail = false;
    P_.tries = 0;
    log(g, p, `${verb(p, 'pay', 'pays')} ${money(JAIL_FEE)} to leave Compliance Review.`);
    return true;
  }
  function useWaiver(g) {
    const p = g.turn;
    const P_ = g.players[p];
    if (g.over || g.phase !== 'roll' || !P_.jail || !P_.waivers.length) return false;
    const deck = P_.waivers.shift();
    g.decks[deck].push(DECKS[deck].findIndex((c) => c.waiver));
    P_.jail = false;
    P_.tries = 0;
    log(g, p, `${verb(p, 'use', 'uses')} a Signed Waiver to leave Compliance Review.`);
    return true;
  }

  function buy(g) {
    if (g.over || g.phase !== 'buy') return false;
    const p = g.turn;
    const i = g.buy;
    if (g.players[p].cash < SPACES[i].price) return false;
    g.players[p].cash -= SPACES[i].price;
    g.owner[i] = p;
    g.buy = null;
    log(g, p, `${verb(p, 'buy', 'buys')} ${SPACES[i].name} for ${money(SPACES[i].price)}.`);
    settle(g);
    return true;
  }
  function pass(g) {
    if (g.over || g.phase !== 'buy') return false;
    log(g, g.turn, `${verb(g.turn, 'pass', 'passes')} on ${SPACES[g.buy].name}.`);
    g.buy = null;
    settle(g);
    return true;
  }

  function payDebt(g, rand = Math.random) {
    const d = g.debt;
    if (g.over || g.phase !== 'debt' || g.players[d.p].cash < d.amount) return false;
    pay(g, d.p, d.amount, d.to, d.per);
    log(g, d.p, `${verb(d.p, 'pay', 'pays')} ${money(d.amount)}${d.to >= 0 ? ` to ${obj(d.to)}` : ''}.`);
    g.debt = null;
    g.phase = 'end'; // until the move below (or settle) says otherwise
    if (d.then?.move) moveBy(g, d.p, d.then.move, rand);
    else settle(g);
    return true;
  }

  // Can't pay: out of the game. Buildings are sold to the bank first. A
  // player creditor gets the cash, properties (mortgages and all) and
  // waivers; the bank takes properties back clear.
  function goBankrupt(g, p, to) {
    const P_ = g.players[p];
    for (const i of holdings(g, p)) {
      if (SPACES[i].kind === 'prop') P_.cash += (g.floors[i] * SPACES[i].floor) / 2;
      g.floors[i] = 0;
    }
    if (to >= 0) {
      g.players[to].cash += P_.cash;
      for (const i of holdings(g, p)) g.owner[i] = to;
      g.players[to].waivers.push(...P_.waivers);
    } else {
      for (const i of holdings(g, p)) {
        g.owner[i] = -1;
        g.mortgaged[i] = false;
      }
      for (const deck of P_.waivers) g.decks[deck].push(DECKS[deck].findIndex((c) => c.waiver));
    }
    P_.cash = 0;
    P_.waivers = [];
    P_.jail = false;
    P_.out = true;
    P_.outAt = ++g.outs;
    log(g, p, `${verb(p, 'go', 'goes')} bankrupt${to >= 0 ? ` to ${obj(to)}` : ''}.`);
    if (p === YOU || alive(g).length === 1) finish(g);
  }

  function bankrupt(g) {
    const d = g.debt;
    if (g.over || g.phase !== 'debt' || raisable(g, d.p) >= d.amount) return false;
    g.debt = null;
    goBankrupt(g, d.p, d.to === 'each' ? -1 : d.to);
    if (!g.over) endTurn(g);
    return true;
  }

  function endTurn(g) {
    if (g.over || (g.phase !== 'end' && !g.players[g.turn].out)) return false;
    g.again = false;
    g.doubles = 0;
    g.traded = false;
    g.mark = true;
    if (g.turn === YOU) {
      g.since = g.seq;
      g.cashThen = g.players[YOU].cash;
    }
    let i = g.turn;
    do {
      i = (i + 1) % 4;
      if (i === g.first) g.round++;
    } while (g.players[i].out);
    if ((g.length && g.round > g.length) || g.round > MAX_ROUNDS) {
      g.round--;
      finish(g);
      return true;
    }
    g.turn = i;
    g.phase = 'roll';
    return true;
  }

  // Ranking: players still in, by net worth, then the bankrupt, last out first.
  function finish(g) {
    g.over = true;
    g.phase = 'over';
    g.buy = null;
    g.debt = null;
    const ids = [0, 1, 2, 3];
    const inGame = ids.filter((i) => !g.players[i].out).sort((a, b) => netWorth(g, b) - netWorth(g, a));
    const outs = ids.filter((i) => g.players[i].out).sort((a, b) => g.players[b].outAt - g.players[a].outAt);
    g.ranking = [...inGame, ...outs];
    log(g, g.ranking[0], `Game over: ${verb(g.ranking[0], 'win', 'wins')}.`);
  }

  // ---------------------------------------------------------------------------
  // Trades. An offer: { from, with, give: { props: [i…], cash, waivers },
  // get: { props, cash, waivers } }: what `from` gives `with` and gets back.
  // `from` defaults to you. Properties in a group with buildings can't be
  // traded; mortgaged ones go as they are.

  const OFFER_GAP = 3; // rounds between computers' offers to you
  const WARY = 0.6; // how much of what a trade does for the other side counts against it

  function tradeProblem(g, o) {
    const from = o.from ?? YOU;
    const q = o.with;
    const ok = (p) => Number.isInteger(p) && p >= 0 && p <= 3 && !g.players[p].out;
    if (g.over || !ok(from) || !ok(q) || from === q) return 'Pick a player to trade with.';
    const side = (s, p) => {
      if (!s || !Array.isArray(s.props)) return 'Bad offer.';
      for (const i of s.props) {
        if (g.owner[i] !== p) return `${SPACES[i]?.name || 'That'} isn’t ${p === YOU ? 'yours' : 'theirs'}.`;
        if (SPACES[i].kind === 'prop' && groupBuilt(g, SPACES[i].group)) return `Sell the floors in ${GROUPS[SPACES[i].group].name} before trading ${SPACES[i].name}.`;
      }
      if (!Number.isInteger(s.cash || 0) || (s.cash || 0) < 0) return 'Cash must be a whole number of dollars.';
      if ((s.cash || 0) > g.players[p].cash) return `${p === YOU ? 'You don’t' : `${name(p)} doesn’t`} have ${money(s.cash)}.`;
      if ((s.waivers || 0) > g.players[p].waivers.length) return 'No waiver to trade.';
      return null;
    };
    const bad = side(o.give, from) || side(o.get, q);
    if (bad) return bad;
    const n = (s) => s.props.length + (s.cash || 0) + (s.waivers || 0);
    if (!n(o.give) && !n(o.get)) return 'Add something to the trade.';
    return null;
  }

  // How much a set of holdings is worth to a player beyond face value: a big
  // bonus for whole groups and a small one for being one short.
  function strategic(g, owner, p) {
    let bonus = 0;
    for (const group of [...PROP_GROUPS, 'depot', 'utility']) {
      const ids = IN_GROUP[group];
      const mine = ids.filter((i) => owner[i] === p).length;
      const total = ids.reduce((s, i) => s + SPACES[i].price, 0);
      if (group === 'depot') bonus += [0, 0, 60, 160, 320][mine];
      else if (group === 'utility') bonus += mine === 2 ? 60 : 0;
      else if (mine === ids.length) bonus += total * 1.2;
      else if (mine === ids.length - 1) bonus += total * 0.15;
    }
    return bonus;
  }
  function faceValue(g, owner, p) {
    let n = 0;
    for (let i = 0; i < 40; i++) if (owner[i] === p) n += g.mortgaged[i] ? mortgageValue(i) : SPACES[i].price;
    return n;
  }
  function ownersAfter(g, o) {
    const after = g.owner.slice();
    for (const i of o.give.props) after[i] = o.with;
    for (const i of o.get.props) after[i] = o.from ?? YOU;
    return after;
  }
  // What a trade is worth to p (one side of it), cash and waivers included.
  function gainFor(g, o, p, after = ownersAfter(g, o)) {
    const sign = p === o.with ? 1 : -1;
    const cash = sign * ((o.give.cash || 0) - (o.get.cash || 0));
    const waivers = sign * ((o.give.waivers || 0) - (o.get.waivers || 0));
    return faceValue(g, after, p) - faceValue(g, g.owner, p) + strategic(g, after, p) - strategic(g, g.owner, p) + cash + 50 * waivers;
  }
  const boostFor = (g, o, p, after = ownersAfter(g, o)) => Math.max(0, strategic(g, after, p) - strategic(g, g.owner, p));
  const volumeOf = (o) => o.give.props.concat(o.get.props).reduce((s, i) => s + SPACES[i].price, 0) + (o.give.cash || 0) + (o.get.cash || 0);

  // A computer's answer to an offer made to it: { ok, reason }. It needs to
  // come out ahead by a margin, counting what the trade does for the other side.
  function judge(g, o) {
    const problem = tradeProblem(g, o);
    if (problem) return { ok: false, reason: problem };
    const from = o.from ?? YOU;
    const q = o.with;
    const after = ownersAfter(g, o);
    const gain = gainFor(g, o, q, after);
    const net = gain - WARY * boostFor(g, o, from, after);
    const need = Math.max(25, volumeOf(o) * 0.1);
    if ((o.get.cash || 0) > 0 && g.players[q].cash - o.get.cash < 50) return { ok: false, reason: 'We can’t spare that much cash.' };
    if (net >= need) return { ok: true, reason: 'Deal.' };
    const completes = PROP_GROUPS.find((gr) => IN_GROUP[gr].every((i) => after[i] === from) && !IN_GROUP[gr].every((i) => g.owner[i] === from));
    if (completes) return { ok: false, reason: `That gives ${obj(from)} all of ${GROUPS[completes].name}. It would take a much better offer.` };
    const breaks = PROP_GROUPS.find((gr) => IN_GROUP[gr].every((i) => g.owner[i] === q) && !IN_GROUP[gr].every((i) => after[i] === q));
    if (breaks) return { ok: false, reason: `We’re not breaking up ${GROUPS[breaks].name}.` };
    return { ok: false, reason: gain > 0 ? 'Close, but not enough.' : 'Not a good deal for us.' };
  }

  const listOf = (s) => [...s.props.map((i) => SPACES[i].name), ...(s.cash ? [money(s.cash)] : []), ...(s.waivers ? [s.waivers > 1 ? `${s.waivers} Signed Waivers` : 'a Signed Waiver'] : [])].join(', ') || 'nothing';

  function execute(g, o) {
    const from = o.from ?? YOU;
    const a = g.players[from];
    const b = g.players[o.with];
    for (const i of o.give.props) g.owner[i] = o.with;
    for (const i of o.get.props) g.owner[i] = from;
    a.cash += (o.get.cash || 0) - (o.give.cash || 0);
    b.cash += (o.give.cash || 0) - (o.get.cash || 0);
    for (let k = 0; k < (o.give.waivers || 0); k++) b.waivers.push(a.waivers.shift());
    for (let k = 0; k < (o.get.waivers || 0); k++) a.waivers.push(b.waivers.shift());
  }

  // You propose a trade to a computer; it goes through if they accept.
  // Returns { ok, reason }.
  function propose(g, o) {
    o = { ...o, from: YOU };
    const a = judge(g, o);
    const q = o.with;
    if (!a.ok) {
      if (!tradeProblem(g, o)) log(g, q, `${name(q)} turns down your trade.`);
      return a;
    }
    execute(g, o);
    log(g, q, `Trade with ${name(q)}: you give ${listOf(o.give)} and get ${listOf(o.get)}.`);
    return a;
  }

  // A computer looks for a trade that gets it a whole group, or closer to
  // one: the pieces another player holds, for cash, or for a property that
  // completes a group of theirs plus cash. The cash is the least the other
  // side would take (as judge sees it). Returns the best offer it would
  // make, or null.
  function findDeal(g, q, toYou = true) {
    const keep = cushion(g, q);
    const budget = g.players[q].cash - keep;
    const tradable = (i) => g.owner[i] >= 0 && !(SPACES[i].kind === 'prop' && groupBuilt(g, SPACES[i].group));
    let best = null;
    for (const gr of PROP_GROUPS) {
      const ids = IN_GROUP[gr];
      if (ids.some((i) => g.owner[i] < 0)) continue; // still for sale: wait
      const others = ids.filter((i) => g.owner[i] !== q);
      if (!others.length || others.length === ids.length || !ids.every(tradable)) continue;
      for (const r of new Set(others.map((i) => g.owner[i]))) {
        if (g.players[r].out || (r === YOU && (!toYou || g.declined.includes(`${q}:${gr}`)))) continue;
        const missing = others.filter((i) => g.owner[i] === r);
        // q's properties that would complete a group for r
        const sweet = holdings(g, q).filter((i) => tradable(i) && SPACES[i].kind === 'prop' && SPACES[i].group !== gr && !ownsGroup(g, q, SPACES[i].group) && IN_GROUP[SPACES[i].group].every((j) => j === i || g.owner[j] === r));
        for (const give of [[], ...sweet.map((i) => [i])]) {
          const o = { from: q, with: r, give: { props: give, cash: 0, waivers: 0 }, get: { props: missing, cash: 0, waivers: 0 }, group: gr };
          const after = ownersAfter(g, o);
          const base = gainFor(g, o, r, after) - WARY * boostFor(g, o, q, after);
          o.give.cash = Math.max(0, Math.ceil(Math.max(25 - base, (volumeOf(o) * 0.1 - base) / 0.9) / 10) * 10);
          while (o.give.cash <= budget && !judge(g, o).ok) o.give.cash += 10;
          if (o.give.cash > budget) continue;
          const worth = gainFor(g, o, q, after) - 0.5 * boostFor(g, o, r, after);
          if (worth > 0 && (!best || worth > best.worth)) best = { o, worth };
        }
      }
    }
    return best && best.o;
  }

  // A computer's offer to you, waiting for your answer.
  function respond(g, yes) {
    const o = g.offer;
    if (!o) return false;
    g.offer = null;
    if (yes && !tradeProblem(g, o)) {
      execute(g, o);
      log(g, o.from, `You accept ${name(o.from)}’s offer: you get ${listOf(o.give)} for ${listOf(o.get)}.`);
    } else {
      g.declined.push(`${o.from}:${o.group}`);
      if (g.declined.length > 30) g.declined.shift();
      log(g, o.from, `You turn down ${name(o.from)}’s offer.`);
    }
    return true;
  }

  // Your counteroffer to a computer's offer: what you give and get, judged
  // like any trade you propose. Accepted, it replaces their offer; turned
  // down, their offer still stands. Returns { ok, reason }.
  function counter(g, o) {
    const offer = g.offer;
    if (!offer) return { ok: false, reason: 'There’s no offer to counter.' };
    o = { ...o, from: YOU, with: offer.from };
    const a = judge(g, o);
    if (tradeProblem(g, o)) return a;
    if (!a.ok) {
      log(g, offer.from, `${name(offer.from)} turns down your counteroffer.`);
      return a;
    }
    g.offer = null;
    execute(g, o);
    log(g, offer.from, `${name(offer.from)} accepts your counteroffer: you give ${listOf(o.give)} and get ${listOf(o.get)}.`);
    return a;
  }

  // A computer's chance to trade, once a turn before it rolls. Returns true
  // if it traded or made you an offer.
  function cpuTrade(g, q) {
    const o = findDeal(g, q, g.round - g.offerRound >= OFFER_GAP);
    if (!o) return false;
    if (o.with === YOU) {
      g.offer = o;
      g.offerRound = g.round;
      log(g, q, `${name(q)} offers you a trade.`);
      return true;
    }
    if (!judge(g, o).ok) return false;
    execute(g, o);
    log(g, q, `${name(q)} and ${name(o.with)} trade: ${name(q)} gives ${listOf(o.give)} for ${listOf(o.get)}.`);
    return true;
  }

  // ---------------------------------------------------------------------------
  // The computer players

  // Cash to keep in hand: grows with the worst rent the others could charge.
  function cushion(g, p) {
    let worst = 0;
    let sold = 0;
    for (let i = 0; i < 40; i++) {
      if (g.owner[i] >= 0) sold++;
      if (g.owner[i] >= 0 && g.owner[i] !== p) worst = Math.max(worst, rent(g, i, 7));
    }
    if (sold < 12) return 60;
    return Math.max(80, Math.min(500, Math.round(worst * 0.5)));
  }

  // Raise cash to `amount` the cheapest way: mortgage loose properties, then
  // sell floors, then mortgage whole groups.
  function autoRaise(g, p, amount) {
    const P_ = g.players[p];
    const loose = () => holdings(g, p).filter((i) => !g.mortgaged[i] && canMortgage(g, p, i) && !(SPACES[i].kind === 'prop' && ownsGroup(g, p, SPACES[i].group))).sort((a, b) => SPACES[a].price - SPACES[b].price);
    const floors = () => holdings(g, p).filter((i) => canSell(g, p, i)).sort((a, b) => SPACES[a].floor - SPACES[b].floor || SPACES[a].price - SPACES[b].price);
    const rest = () => holdings(g, p).filter((i) => canMortgage(g, p, i)).sort((a, b) => SPACES[a].price - SPACES[b].price);
    while (P_.cash < amount) {
      const i = loose()[0] ?? floors()[0] ?? rest()[0];
      if (i === undefined) return false;
      if (canMortgage(g, p, i)) mortgage(g, p, i);
      else sell(g, p, i);
    }
    return true;
  }

  // Between rolls: pay off mortgages and build, keeping a cushion.
  function manage(g, p) {
    const P_ = g.players[p];
    const keep = cushion(g, p);
    const mort = holdings(g, p).filter((i) => g.mortgaged[i]).sort((a, b) => (SPACES[a].kind === 'prop' && ownsGroup(g, p, SPACES[a].group) ? -1 : 0) - (SPACES[b].kind === 'prop' && ownsGroup(g, p, SPACES[b].group) ? -1 : 0));
    for (const i of mort) if (P_.cash - unmortgageCost(i) >= keep + 100) unmortgage(g, p, i);
    for (;;) {
      const opts = holdings(g, p).filter((i) => canBuild(g, p, i) && P_.cash - SPACES[i].floor >= keep);
      if (!opts.length) break;
      opts.sort((a, b) => g.floors[a] - g.floors[b] || SPACES[b].price - SPACES[a].price);
      build(g, p, opts[0]);
    }
  }

  function wantsBuy(g, p, i) {
    const s = SPACES[i];
    const cash = g.players[p].cash;
    if (cash < s.price) return false;
    const group = s.group;
    const mine = count(g, p, group);
    const others = IN_GROUP[group].filter((j) => g.owner[j] >= 0 && g.owner[j] !== p);
    const completes = mine === IN_GROUP[group].length - 1;
    const blocks = others.length && others.every((j) => g.owner[j] === g.owner[others[0]]) && others.length === IN_GROUP[group].length - 1;
    if (completes || blocks) return cash - s.price >= 0;
    return cash - s.price >= cushion(g, p);
  }

  // One step of a computer's turn. Returns false when it isn't a computer's move.
  // any: play your seat too (the engine check simulates whole games).
  function cpuStep(g, rand = Math.random, any = false) {
    if (g.over) return false;
    const p = g.phase === 'debt' ? g.debt.p : g.turn;
    if (g.offer) {
      if (!any) return false; // waiting for your answer
      return respond(g, judge(g, g.offer).ok);
    }
    if (p === YOU && !any) return false;
    const P_ = g.players[p];
    if (g.phase === 'roll') {
      if (!g.traded) {
        g.traded = true;
        if (cpuTrade(g, p)) return true;
      }
      manage(g, p);
      if (P_.jail) {
        const open = SPACES.filter((s, i) => buyable(i) && g.owner[i] < 0).length;
        if (open > 6) {
          if (P_.waivers.length) useWaiver(g);
          else if (P_.cash >= JAIL_FEE + cushion(g, p)) payJail(g);
        }
      }
      return roll(g, null, rand);
    }
    if (g.phase === 'buy') return wantsBuy(g, p, g.buy) ? buy(g) : pass(g);
    if (g.phase === 'debt') {
      autoRaise(g, p, g.debt.amount);
      return payDebt(g, rand) || bankrupt(g);
    }
    if (g.phase === 'end') {
      manage(g, p);
      return endTurn(g);
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // A saved game: the right shape and nothing out of range.

  function valid(s) {
    try {
      if (!s || typeof s !== 'object' || !Array.isArray(s.players) || s.players.length !== 4) return false;
      if (!['roll', 'buy', 'debt', 'end', 'over'].includes(s.phase) || s.over !== (s.phase === 'over')) return false;
      for (const p of s.players) {
        if (!Number.isFinite(p.cash) || p.cash < 0 || !Number.isInteger(p.pos) || p.pos < 0 || p.pos > 39) return false;
        if (!Array.isArray(p.waivers) || !p.waivers.every((w) => w in DECKS)) return false;
      }
      for (const k of ['owner', 'floors', 'mortgaged']) if (!Array.isArray(s[k]) || s[k].length !== 40) return false;
      for (let i = 0; i < 40; i++) {
        if (!Number.isInteger(s.owner[i]) || s.owner[i] < -1 || s.owner[i] > 3 || (s.owner[i] >= 0 && !buyable(i))) return false;
        if (!Number.isInteger(s.floors[i]) || s.floors[i] < 0 || s.floors[i] > TOWER || (s.floors[i] && SPACES[i].kind !== 'prop')) return false;
      }
      for (const d of Object.keys(DECKS)) {
        const held = s.players.reduce((n, p) => n + p.waivers.filter((w) => w === d).length, 0);
        if (!Array.isArray(s.decks?.[d]) || s.decks[d].length + held !== 16) return false;
        if (new Set(s.decks[d]).size !== s.decks[d].length || !s.decks[d].every((k) => Number.isInteger(k) && k >= 0 && k < 16)) return false;
      }
      if (![0, 1, 2, 3].includes(s.turn) || ![0, 1, 2, 3].includes(s.first) || !LENGTHS.includes(s.length)) return false;
      if (s.phase === 'buy' && !(Number.isInteger(s.buy) && buyable(s.buy) && s.owner[s.buy] < 0)) return false;
      if (s.phase === 'debt' && !(s.debt && Number.isFinite(s.debt.amount))) return false;
      return Array.isArray(s.log);
    } catch {
      return false;
    }
  }

  return {
    START_CASH, PAYDAY, JAIL, GO_TO_JAIL, JAIL_FEE, TOWER, LENGTHS, MAX_ROUNDS, YOU, PLAYERS, GROUPS, SPACES, DECKS, DECK_NAMES, IN_GROUP, PROP_GROUPS,
    money, newGame, alive, ownsGroup, rent, unmortgageCost, mortgageValue, canBuild, canSell, canMortgage, canUnmortgage, build, sell, mortgage, unmortgage,
    raisable, netWorth, holdings, roll, payJail, useWaiver, buy, pass, payDebt, bankrupt, endTurn, tradeProblem, judge, propose, findDeal, respond, counter, cpuTrade, autoRaise, cushion, manage, wantsBuy, cpuStep, valid, buyable,
  };
})();

if (typeof module !== 'undefined') module.exports = Landlord;

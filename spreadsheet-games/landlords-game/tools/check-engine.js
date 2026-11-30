// Checks The Landlord's Game's rules and computer players:
//   node spreadsheet-games/landlords-game/tools/check-engine.js [--sim N]
const L = require('../engine.js');
const assert = require('assert');
const { YOU } = L;

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
// A game where you go first, with the decks in order.
function fresh(length = 0) {
  const g = L.newGame(length, rng(1));
  g.first = g.turn = YOU;
  g.decks = { memo: [...Array(16).keys()], audit: [...Array(16).keys()] };
  return g;
}
const cash = (g, p) => g.players[p].cash;
const at = (name) => L.SPACES.findIndex((s) => s.name === name);

// the board: 40 spaces, 22 properties in 8 groups, 4 depots, 2 utilities, 6 cards
{
  const kinds = {};
  for (const s of L.SPACES) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
  assert.deepStrictEqual(kinds, { corner: 4, prop: 22, card: 6, tax: 2, depot: 4, utility: 2 });
  assert.strictEqual(L.SPACES.length, 40);
  assert.deepStrictEqual(L.SPACES[at('Pier 9 Offices')].rents, [7, 35, 105, 280, 385, 490]);
  assert.deepStrictEqual(L.SPACES[at('Apex Place')].rents, [29, 145, 435, 1160, 1595, 2030]);
  assert.ok(L.SPACES.every((s) => !/chance|community|^go$/i.test(s.name)));
  for (const d of Object.values(L.DECKS)) assert.strictEqual(d.length, 16);
}

// moving, buying, passing Payday
{
  const g = fresh();
  assert.ok(L.roll(g, [2, 4])); // to 6, Pier 9
  assert.strictEqual(g.players[YOU].pos, 6);
  assert.strictEqual(g.phase, 'buy');
  assert.ok(L.buy(g));
  assert.strictEqual(g.owner[6], YOU);
  assert.strictEqual(cash(g, YOU), 1500 - 90);
  assert.strictEqual(g.phase, 'end');
  assert.ok(!L.roll(g, [1, 2]), 'no second roll without doubles');
  assert.ok(L.endTurn(g));
  assert.strictEqual(g.turn, 1);
  g.players[1].pos = 38;
  L.roll(g, [1, 3]); // 38 → 2 (Audit #0: advance to Payday)
  assert.strictEqual(g.players[1].pos, 0);
  assert.strictEqual(cash(g, 1), 1500 + 200 + 200, 'passed Payday, then the card advanced to Payday');
}

// rent: base, whole group doubles, floors, mortgaged pays nothing
{
  const g = fresh();
  const [a, b, c] = L.IN_GROUP.harbor;
  g.owner[a] = 1;
  assert.strictEqual(L.rent(g, a), 7);
  g.owner[b] = g.owner[c] = 1;
  assert.strictEqual(L.rent(g, a), 14);
  g.floors[a] = 2;
  assert.strictEqual(L.rent(g, a), 105);
  g.mortgaged[b] = true;
  assert.strictEqual(L.rent(g, b), 0);
  L.roll(g, [3, 4]); // to 7, Dockside, mortgaged
  assert.strictEqual(cash(g, YOU), 1500);
  L.endTurn(g);
  // depots and utilities
  g.owner[5] = g.owner[15] = 2;
  assert.strictEqual(L.rent(g, 5), 50);
  g.owner[12] = 3;
  assert.strictEqual(L.rent(g, 12, 8), 32);
  g.owner[28] = 3;
  assert.strictEqual(L.rent(g, 12, 8), 80);
}

// building evenly, selling evenly, mortgaging
{
  const g = fresh();
  const [a, b] = L.IN_GROUP.mill;
  g.owner[a] = YOU;
  assert.ok(!L.canBuild(g, YOU, a), 'need the whole group');
  g.owner[b] = YOU;
  assert.ok(L.build(g, YOU, a));
  assert.ok(!L.build(g, YOU, a), 'evenly');
  assert.ok(L.build(g, YOU, b));
  assert.ok(L.build(g, YOU, a));
  assert.strictEqual(cash(g, YOU), 1500 - 150);
  assert.ok(!L.canMortgage(g, YOU, b), 'no mortgage with buildings in the group');
  assert.ok(!L.sell(g, YOU, b), 'sell evenly');
  assert.ok(L.sell(g, YOU, a));
  assert.strictEqual(cash(g, YOU), 1500 - 150 + 25);
  for (let k = 0; k < 9; k++) L.build(g, YOU, g.floors[a] <= g.floors[b] ? a : b);
  assert.strictEqual(g.floors[a], 5, 'a tower');
  assert.strictEqual(L.rent(g, a), 280);
  assert.ok(!L.canBuild(g, YOU, a));
  while (L.sell(g, YOU, g.floors[a] >= g.floors[b] ? a : b));
  assert.ok(L.mortgage(g, YOU, a));
  assert.ok(!L.canBuild(g, YOU, b), 'no building with a mortgage in the group');
  const before = cash(g, YOU);
  assert.ok(L.unmortgage(g, YOU, a));
  assert.strictEqual(before - cash(g, YOU), 28);
}

// doubles roll again; a third doubles goes to Compliance Review
{
  const g = fresh();
  L.roll(g, [1, 1]); // 2: Audit (#0, to Payday)
  assert.strictEqual(g.phase, 'roll');
  g.players[YOU].pos = 20;
  L.roll(g, [2, 2]); // 24
  if (g.phase === 'buy') L.pass(g);
  assert.strictEqual(g.phase, 'roll');
  L.roll(g, [3, 3]);
  assert.strictEqual(g.players[YOU].pos, L.JAIL);
  assert.ok(g.players[YOU].jail);
  assert.strictEqual(g.phase, 'end');
}

// Compliance Review: three tries, then pay and move; doubles leave free
{
  const g = fresh();
  g.players[YOU].pos = 25;
  L.roll(g, [2, 3]); // 30: Flagged
  assert.ok(g.players[YOU].jail);
  assert.strictEqual(g.phase, 'end');
  for (let t = 0; t < 2; t++) {
    g.phase = 'roll';
    L.roll(g, [1, 2]);
    assert.ok(g.players[YOU].jail);
  }
  g.phase = 'roll';
  L.roll(g, [1, 2]); // third try: pay 50, move 3 to 13 (Cedar Commons)
  assert.ok(!g.players[YOU].jail);
  assert.strictEqual(g.players[YOU].pos, 13);
  assert.strictEqual(cash(g, YOU), 1450);
  // doubles get out and don't roll again
  const h = fresh();
  h.players[YOU].jail = true;
  h.players[YOU].pos = L.JAIL;
  L.roll(h, [4, 4]); // 18, Innovation Hub
  assert.strictEqual(h.players[YOU].pos, 18);
  L.pass(h);
  assert.strictEqual(h.phase, 'end');
  // pay before rolling
  const k = fresh();
  k.players[YOU].jail = true;
  assert.ok(L.payJail(k));
  assert.strictEqual(cash(k, YOU), 1450);
  assert.strictEqual(k.phase, 'roll');
}

// cards: Memo deck in order
{
  const g = fresh();
  g.decks.memo = [7]; // back 3
  g.players[YOU].pos = 4;
  L.roll(g, [1, 3]); // 8: Memo → back 3 to 5 (North Depot)
  assert.strictEqual(g.players[YOU].pos, 5);
  assert.strictEqual(g.phase, 'buy');
  // nearest depot, double rent
  const h = fresh();
  h.owner[25] = 2;
  h.decks.memo = [4];
  h.players[YOU].pos = 20;
  L.roll(h, [1, 1]); // 22: Memo → nearest depot 25
  assert.strictEqual(h.players[YOU].pos, 25);
  assert.strictEqual(cash(h, 2), 1500 + 50);
  // waiver stays with you, out of the deck
  const w = fresh();
  w.decks.memo = [9, ...[...Array(16).keys()].filter((k) => k !== 9)];
  w.players[YOU].pos = 4;
  L.roll(w, [2, 2]);
  assert.deepStrictEqual(w.players[YOU].waivers, ['memo']);
  assert.strictEqual(w.decks.memo.length, 15);
  w.players[YOU].jail = true;
  w.phase = 'roll';
  assert.ok(L.useWaiver(w));
  assert.strictEqual(w.decks.memo.length, 16);
  assert.ok(L.valid(w));
  // pay each player
  const e = fresh();
  e.decks.memo = [14];
  e.players[YOU].pos = 4;
  L.roll(e, [1, 3]);
  assert.strictEqual(cash(e, YOU), 1350);
  assert.strictEqual(cash(e, 3), 1550);
}

// debt: raise the money, or go bankrupt to the creditor
{
  const g = fresh();
  const [a, b] = L.IN_GROUP.skyline;
  g.owner[a] = g.owner[b] = 1;
  g.floors[a] = g.floors[b] = 5;
  g.owner[6] = YOU;
  g.players[YOU].cash = 100;
  g.players[YOU].pos = 32;
  L.roll(g, [3, 4]); // 39: Apex Place with a tower, 2030
  assert.strictEqual(g.phase, 'debt');
  assert.ok(!L.payDebt(g));
  assert.ok(L.raisable(g, YOU) < 2030);
  assert.ok(L.bankrupt(g));
  assert.ok(g.players[YOU].out);
  assert.ok(g.over, 'your bankruptcy ends the game');
  assert.strictEqual(g.owner[6], 1, 'creditor takes your property');
  assert.strictEqual(g.ranking[3], YOU);
  // enough to raise: autoRaise then pay
  const h = fresh();
  h.owner[a] = h.owner[b] = 1;
  h.floors[a] = h.floors[b] = 1;
  for (const i of L.IN_GROUP.financial) h.owner[i] = YOU;
  h.players[YOU].cash = 50;
  h.players[YOU].pos = 32;
  L.roll(h, [3, 4]); // 145
  assert.strictEqual(h.phase, 'debt');
  assert.ok(!L.bankrupt(h), "can't go bankrupt while you can raise it");
  assert.ok(L.autoRaise(h, YOU, 145));
  assert.ok(L.payDebt(h));
  assert.strictEqual(h.phase, 'end');
  assert.strictEqual(cash(h, 1), 1645);
}

// rounds and the length setting
{
  const g = fresh(20);
  for (let k = 0; k < 20 * 4 && !g.over; k++) {
    g.phase = 'end';
    L.endTurn(g);
  }
  assert.ok(g.over);
  assert.strictEqual(g.round, 20);
  assert.strictEqual(g.ranking.length, 4);
}

// trades
{
  const g = fresh();
  const [a, b, c] = L.IN_GROUP.harbor;
  g.owner[a] = g.owner[b] = YOU;
  g.owner[c] = 2;
  g.owner[5] = 2;
  // the last piece of your group for its price: no
  let r = L.judge(g, { with: 2, give: { props: [], cash: 110 }, get: { props: [c] } });
  assert.ok(!r.ok);
  assert.match(r.reason, /Harbor/);
  // for a lot more: yes
  r = L.propose(g, { with: 2, give: { props: [], cash: 600 }, get: { props: [c] } });
  assert.ok(r.ok, r.reason);
  assert.strictEqual(g.owner[c], YOU);
  assert.strictEqual(cash(g, YOU), 900);
  assert.strictEqual(cash(g, 2), 2100);
  // a fair-ish swap that helps them: yes
  g.owner[16] = 2;
  g.owner[18] = 2;
  g.owner[19] = YOU;
  r = L.judge(g, { with: 2, give: { props: [19] }, get: { props: [5] } });
  assert.ok(r.ok, r.reason);
  // problems
  assert.ok(!L.judge(g, { with: 2, give: { props: [], cash: 5000 }, get: { props: [] } }).ok);
  assert.ok(!L.judge(g, { with: 0, give: { props: [], cash: 5 }, get: { props: [] } }).ok);
  L.build(g, YOU, a);
  assert.match(L.tradeProblem(g, { with: 2, give: { props: [b] }, get: { props: [] } }), /Sell the floors/);
}

// a computer's offer to you, and computers trading together
{
  const g = fresh();
  const [a, b, c] = L.IN_GROUP.harbor;
  g.owner[a] = g.owner[b] = 2;
  g.owner[c] = YOU;
  g.turn = 2;
  assert.ok(L.cpuStep(g, rng(3)), 'Calder Group makes an offer');
  assert.ok(g.offer && g.offer.from === 2 && g.offer.with === YOU);
  assert.deepStrictEqual(g.offer.get.props, [c]);
  assert.ok(g.offer.give.cash > L.SPACES[c].price, 'pays more than face value');
  assert.ok(!L.cpuStep(g, rng(3)), 'waits for your answer');
  assert.ok(L.respond(g, false));
  assert.strictEqual(g.owner[c], YOU);
  assert.strictEqual(L.findDeal(g, 2), null, 'not offered again after a no');
  // accepting
  const h = fresh();
  h.owner[a] = h.owner[b] = 2;
  h.owner[c] = YOU;
  h.turn = 2;
  L.cpuStep(h, rng(3));
  const paid = h.offer.give.cash;
  assert.ok(L.respond(h, true));
  assert.strictEqual(h.owner[c], 2);
  assert.strictEqual(cash(h, YOU), 1500 + paid);
  // a counteroffer: asking for far more is turned down and the offer stands;
  // a bit more is accepted and replaces it
  const m = fresh();
  m.owner[a] = m.owner[b] = 2;
  m.owner[c] = YOU;
  m.turn = 2;
  L.cpuStep(m, rng(3));
  const offered = m.offer.give.cash;
  let r = L.counter(m, { give: { props: [c] }, get: { props: [], cash: offered + 1000 } });
  assert.ok(!r.ok);
  assert.ok(m.offer, 'the original offer still stands');
  r = L.counter(m, { give: { props: [c] }, get: { props: [], cash: offered + 20 } });
  assert.ok(r.ok, r.reason);
  assert.strictEqual(m.offer, null);
  assert.strictEqual(m.owner[c], 2);
  assert.strictEqual(cash(m, YOU), 1500 + offered + 20);
  assert.ok(L.cpuStep(m, rng(3)), 'their turn goes on');
  // between computers
  const k = fresh();
  k.owner[a] = k.owner[b] = 2;
  k.owner[c] = 3;
  k.turn = 2;
  L.cpuStep(k, rng(3));
  assert.strictEqual(k.owner[c], 2, 'Calder Group buys the last Harbor piece from Dunmore Trust');
  assert.ok(k.log.some((x) => / trade: /.test(x.t)));
}

// saved games
{
  const g = fresh();
  assert.ok(L.valid(JSON.parse(JSON.stringify(g))));
  assert.ok(!L.valid({ ...g, owner: g.owner.slice(0, 39) }));
  assert.ok(!L.valid({ ...g, phase: 'nap' }));
  const bad = JSON.parse(JSON.stringify(g));
  bad.owner[0] = 1;
  assert.ok(!L.valid(bad), "Payday can't be owned");
}

// whole games, computers in every seat: they end, money never goes negative
// and every saved state is valid
{
  const N = +(process.argv[process.argv.indexOf('--sim') + 1] || 0) || 200;
  const rounds = [];
  let capped = 0;
  const wins = [0, 0, 0, 0];
  let steps = 0;
  for (let s = 1; s <= N; s++) {
    const rand = rng(s * 977);
    const g = L.newGame(0, rand);
    while (!g.over) {
      assert.ok(L.cpuStep(g, rand, true), `stuck in ${g.phase}`);
      steps++;
      for (const p of g.players) assert.ok(p.cash >= 0, 'negative cash');
      if (steps % 97 === 0) assert.ok(L.valid(JSON.parse(JSON.stringify(g))), 'invalid state');
    }
    // the game ends when you go out or one is left
    if (g.round >= L.MAX_ROUNDS) capped++;
    rounds.push(g.round);
    wins[g.ranking[0]]++;
  }
  rounds.sort((a, b) => a - b);
  console.log(`${N} games: median ${rounds[N >> 1]} rounds, 90th pct ${rounds[Math.floor(N * 0.9)]}, hit the ${L.MAX_ROUNDS}-round cap ${capped}×; wins by seat ${wins.join('/')}`);
  assert.ok(capped < N * 0.1, 'too many games run to the cap');
}

console.log('ok');

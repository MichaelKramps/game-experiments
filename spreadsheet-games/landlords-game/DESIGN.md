# The Landlord's Game

Built 2026-11-30. A property trading game against 3 computer players, at `/spreadsheet-games/landlords-game/`. It goes in the home page's **Multi-Window Games** folder (like Yacht and Spades) and in **Classic Games**.

## Decisions (2026-11-30)

- **Name: The Landlord's Game.** That's the public-domain 1904 game Monopoly came from. "Monopoly" never appears as the name, in the `<title>` or H1, or in the game. It appears only as descriptive text in the meta description and the hidden SEO header ("a Monopoly-style property game"), with a line saying we aren't affiliated with Hasbro. The board layout, names, card decks and corners are all our own. Nothing is called "Chance", "Community Chest" or "GO", and there's no mascot or Monopoly look. See `SEO_PLAN.md` › Legal guardrails.
- **Rules:** the familiar modern ones (rules aren't protected): buying, rent, color groups, building, mortgages, jail, bankruptcy.
- **Players:** you and 3 computer players, always.
- **Trading:**
  - You propose trades of properties and cash (and Signed Waivers), and a computer accepts or declines with a reason.
  - Computers also trade with each other.
  - Now and then a computer offers you a deal. (Added the same day, after simulations showed games stalling. See Computer players.)
- **No auctions.** A property someone passes on stays for sale.
- **Computer turns** play one step at a time (roll, buy, pay, end turn) at a fixed pace, 420 ms a step. There's no speed setting.
- **Length:** a setting with Short (20 rounds), Standard (40 rounds) and Until one's left (the default). A game with a round limit ends when that round is over, and the highest net worth wins.
- **Theme: office real estate.** Properties are office buildings, houses are **floors** and a hotel is a **tower**.
- **Two windows, like Ctrl+Alt+Deal:**
  - a **Spreadsheet** with two tabs: **Board** (the default) and **Ledger**;
  - a **Status** window styled as a Properties panel, like Ctrl+Alt+Deal's Account window. It shows the money and the game state and holds every turn button.

## The players

| | Name | Initial | Color |
|---|---|---|---|
| 1 | You | Y | blue |
| 2 | Birchwood LLC | B | green |
| 3 | Calder Group | C | orange |
| 4 | Dunmore Trust | D | purple |

Everyone starts with $1,500. Who goes first is random, and play then goes in the order above.

## The board

40 spaces: 22 office properties in 8 groups, 4 depots, 2 utilities, 6 card spaces (3 Memo, 3 Audit), 2 taxes and 4 corners. Each group's buildings sit on one side, the same shape as the familiar board, but the card, tax, depot and utility spaces are placed differently.

**Corners**
- **0 Payday:** collect $200 each time you land on it or pass it.
- **10 Compliance Review:** jail. Landing here normally means "Just visiting".
- **20 Coffee Break:** nothing happens.
- **30 Flagged by Compliance:** go straight to Compliance Review without passing Payday.

| # | Space | Group | Price | Floor cost | Rent: base / 1 / 2 / 3 / 4 floors / tower |
|---|---|---|---|---|---|
| 0 | Payday | corner | | | |
| 1 | Old Mill Lofts | Mill Row (brown) | $50 | $50 | 4 / 20 / 60 / 160 / 220 / 280 |
| 2 | Audit | card | | | |
| 3 | Tannery Studios | Mill Row (brown) | $60 | $50 | 5 / 25 / 75 / 200 / 275 / 350 |
| 4 | Payroll Tax | tax | pay $200 | | |
| 5 | North Depot | depot | $200 | | |
| 6 | Pier 9 Offices | Harbor (light blue) | $90 | $50 | 7 / 35 / 105 / 280 / 385 / 490 |
| 7 | Dockside Plaza | Harbor (light blue) | $90 | $50 | 7 / 35 / 105 / 280 / 385 / 490 |
| 8 | Memo | card | | | |
| 9 | Lighthouse Suites | Harbor (light blue) | $110 | $50 | 8 / 40 / 120 / 320 / 440 / 560 |
| 10 | Compliance Review | corner | | | |
| 11 | Maple Court | Midtown (pink) | $130 | $100 | 10 / 50 / 150 / 400 / 550 / 700 |
| 12 | Power Co. | utility | $150 | | |
| 13 | Cedar Commons | Midtown (pink) | $130 | $100 | 10 / 50 / 150 / 400 / 550 / 700 |
| 14 | Birch Center | Midtown (pink) | $150 | $100 | 11 / 55 / 165 / 440 / 605 / 770 |
| 15 | East Depot | depot | $200 | | |
| 16 | Lab Annex | Campus (orange) | $170 | $100 | 13 / 65 / 195 / 520 / 715 / 910 |
| 17 | Audit | card | | | |
| 18 | Innovation Hub | Campus (orange) | $170 | $100 | 13 / 65 / 195 / 520 / 715 / 910 |
| 19 | Research Park | Campus (orange) | $190 | $100 | 14 / 70 / 210 / 560 / 770 / 980 |
| 20 | Coffee Break | corner | | | |
| 21 | Riverfront Exchange | Riverside (red) | $210 | $150 | 16 / 80 / 240 / 640 / 880 / 1,120 |
| 22 | Memo | card | | | |
| 23 | Ferry Point | Riverside (red) | $210 | $150 | 16 / 80 / 240 / 640 / 880 / 1,120 |
| 24 | Bridgeview Center | Riverside (red) | $230 | $150 | 17 / 85 / 255 / 680 / 935 / 1,190 |
| 25 | South Depot | depot | $200 | | |
| 26 | Gallery Row | Uptown (yellow) | $250 | $150 | 19 / 95 / 285 / 760 / 1,045 / 1,330 |
| 27 | Sunset Plaza | Uptown (yellow) | $250 | $150 | 19 / 95 / 285 / 760 / 1,045 / 1,330 |
| 28 | Water Co. | utility | $150 | | |
| 29 | Canal House | Uptown (yellow) | $270 | $150 | 20 / 100 / 300 / 800 / 1,100 / 1,400 |
| 30 | Flagged by Compliance | corner | | | |
| 31 | Ledger Square | Financial (green) | $290 | $200 | 22 / 110 / 330 / 880 / 1,210 / 1,540 |
| 32 | Treasury Court | Financial (green) | $290 | $200 | 22 / 110 / 330 / 880 / 1,210 / 1,540 |
| 33 | Audit | card | | | |
| 34 | Merchant Hall | Financial (green) | $310 | $200 | 23 / 115 / 345 / 920 / 1,265 / 1,610 |
| 35 | West Depot | depot | $200 | | |
| 36 | Memo | card | | | |
| 37 | Meridian One | Skyline (navy) | $340 | $200 | 26 / 130 / 390 / 1,040 / 1,430 / 1,820 |
| 38 | Expense Report | tax | pay $100 | | |
| 39 | Apex Place | Skyline (navy) | $380 | $200 | 29 / 145 / 435 / 1,160 / 1,595 / 2,030 |

**How the prices and rents were worked out:**
- Base rent is 7.5% of the price. Floors pay 5×, 15×, 40× and 55× the base, and a tower pays 70×, rounded to $5.
- Owning a whole group with no floors doubles the base rent.
- Depots cost $200 and rent for $25, $50, $100 or $200 by how many depots the owner has.
- Utilities cost $150 and charge 4× the dice roll, or 10× if the owner has both.
- A tower costs 4 floors plus one more floor's cost. Floors and towers sell back for half.

## Rules

- **Turn:** roll 2 dice and move. Doubles roll again. A third doubles in one turn sends you to Compliance Review.
- **Unowned property:** buy it at its price or pass. There are no auctions: a property someone passes on stays for sale.
- **Owned property:** pay the owner rent. No rent is due on a mortgaged property.
- **Building:** once you own a whole group with none of it mortgaged, you can add floors between rolls. Floors go on evenly, so no building in a group can be more than one floor ahead of another. A building with 4 floors can be topped with a tower. Selling works evenly too. There's no limit on how many floors exist.
- **Mortgage:** a property with no buildings in its group can be mortgaged for half its price. Paying it off costs the mortgage plus 10%.
- **Compliance Review (jail):** you get out by:
  - paying $50 before rolling;
  - using a Signed Waiver card; or
  - rolling doubles, which moves you by that roll.

  After 3 failed tries you pay $50 and move. You still collect rent while you're in.
- **Debt and bankruptcy:** if you owe more than you have, you must raise the money by selling buildings and mortgaging. If you still can't pay, you're out:
  - if you owe a player, they get everything you have;
  - if you owe the bank, your properties go back to it, unmortgaged and with no buildings.
- **Net worth** = cash + property prices (half for mortgaged ones) + building costs. It's used for the ranking on timed games.

## Cards

The decks are written by us. Each is shuffled at the start, and a card goes to the bottom after it's read. A Signed Waiver is kept until it's used, or until it's sold in a trade.

**Memo** (mostly moves you)
1. All-hands at Payday: advance to Payday and collect $200.
2. Client lunch at Apex Place: advance there.
3. Site visit to Riverfront Exchange: advance there (collect $200 if you pass Payday).
4. Walkthrough at Maple Court: advance there (collect $200 if you pass Payday).
5. Catch the next shuttle: advance to the nearest depot. If someone owns it, pay double rent.
6. Catch the next shuttle: the same card again.
7. Meter reading: advance to the nearest utility. If someone owns it, roll and pay 10× the roll.
8. Forgot your badge: go back 3 spaces.
9. Flagged by Compliance: go to Compliance Review without passing Payday.
10. Signed Waiver: keep this card to leave Compliance Review for free.
11. Morning commute: advance to North Depot (collect $200 if you pass Payday).
12. Expense approved: collect $50.
13. Quarterly bonus: collect $150.
14. Building inspection: pay $25 per floor and $100 per tower.
15. Promoted to team lead: pay each player $50.
16. Parking ticket: pay $15.

**Audit** (mostly money)
1. Direct deposit: advance to Payday and collect $200.
2. Accounting error in your favor: collect $200.
3. Consultant's invoice: pay $50.
4. Signed Waiver: keep this card to leave Compliance Review for free.
5. Flagged by Compliance: go to Compliance Review without passing Payday.
6. Stock options vest: collect $100.
7. Holiday bonus: collect $100.
8. Overtime paid: collect $20.
9. Work anniversary: collect $10 from each player.
10. Travel reimbursed: collect $100.
11. Mandatory training course: pay $100.
12. Health plan premium: pay $50.
13. Referral bonus: collect $25.
14. Fire code upgrade: pay $40 per floor and $115 per tower.
15. Sold the old laptops: collect $45.
16. Found an unpaid invoice: collect $100.

## Look

**Portfolio** (`data-app="Spreadsheet"`, "Portfolio - Spreadsheet" on Value). The chrome comes from `../sheet.css`.

- **Toolbar:**
  - **New** (F2) asks first in the message bar if a game is under way.
  - **Length** (Until one's left / Standard 40 rounds / Short 20 rounds) is saved and starts every new game. Changing it mid-game applies to that game too, unless the game is already past that round. Then it starts with the next game, and the message bar says so.
- **Board tab (the default):** A1:K11, with Payday in K11, then counter-clockwise: along row 11 to the left, up column A, along row 1, and down column K.
  - **Space cells** are 78px wide and two lines tall:
    - a stripe in the group's color along the top;
    - the short name (bold; card and tax spaces in muted italic);
    - under it, the price if it's for sale, or the owner's initial in their color with ▮ per floor or ▲ for a tower. A mortgaged property shows "(m)" and its name in italic. Your own properties have a faint blue tint. Corners are shaded like headers.
    - Players on a space are filled circles with their initial, at the right. A space someone just moved to flashes.
  - **The middle** has no gridlines:
    - B2: "Q3 Portfolio Review";
    - row 3: Round, Turn, and Last roll (with the roller's initial);
    - B5: "Activity", then rows 6–10 hold the five newest log lines, newest first, with the round in column B. The text runs across the empty cells.
- **Ledger tab:** one row per space under a header row. The columns are # · Space (with a group stripe) · Group · Price · Owner (in their color) · Floors · Rent (what landing there costs now; "4× roll" / "10× roll" for utilities) · Mortgaged · Here.
- **Formula bar:** for a space it shows what it does, e.g. `=RENT("Lab Annex", 2) → $195 · You · 2 floors`, `=PRICE("Pier 9 Offices") → $90 · for sale` or `=TAX("Payroll Tax") → −$200`.
- **Selecting:** clicking a cell (or using the arrow keys) selects it, and the selected space shows in the Properties window.
- **Status bar:** Ready / Calculating… (during the computers' turns) / Calculation complete, the round, and your net worth.

**Portfolio Properties** (`data-app="Properties"`, 360px wide), laid out like Ctrl+Alt+Deal's Account window. On Value each group is a framed box with its title in the frame.

- **Round** (with "of 40" on timed games, and your record: "won 2 of 5 games"), and **Turn** (whose turn it is, and their roll once they've rolled).
- **Now:** this turn's log lines and the buttons for this moment:
  - **Roll** (F5);
  - in Compliance Review: **Roll for doubles**, **Pay $50** and **Use waiver**;
  - **Buy $90** / **Pass**. If you can't afford it, it says to mortgage or sell first;
  - in debt: **Pay $X** (enabled once you have it), plus **Raise it for me** (sells and mortgages the cheapest way) or, if even that isn't enough, **Go bankrupt**;
  - **End turn** (F5);
  - a computer's **Trade offer** (You get / You give) with **Accept**, **Counter…** and **Decline**. Their turn waits for your answer;
  - on a computer's turn, "Calder Group's turn." and its log lines;
  - **Game over:** who won, where you finished, the standings, **New game** and **Email me new games**.
- **Since your last turn** (added 2026-11-30 at Kramps's request). This shows on your turn when the computers did anything since you last ended a turn.
  - Top line: your cash then → now, with the change in green or red, and how many events involved you.
  - Then each computer's turn under its name, as log lines without the name in front. Lines that involve you ("pays you $35 rent", offers, trades) are in bold.
  - It's open until you roll, then folds into "Show what happened (N events)". If you open or close it yourself, it stays that way for the rest of the turn.
  - The Now box shows only the current turn's events.
  - In the engine, log entries carry `w` (whose turn) and `n` (a running number). `endTurn` records `g.since` and `g.cashThen` when your turn ends.
- **Players:** Player · Cash · Net worth · Owns. The current player is marked, bankrupt players are struck through, and there are tags for CR (in Compliance Review) and W (holding a waiver).
- **The selected space:**
  - its group, price and floor cost, and its owner;
  - its rent table with the current level marked;
  - for one of yours: **Add floor $X** / **Add tower**, **Sell floor +$X**, **Mortgage +$X** or **Pay off $X**. Disabled buttons have a tooltip saying why. These work any time, even during a computer's turn.
- **Buttons:** **Trade…** (your turn only), **New game** and **How to play** (a Notes window with the rules).

**Trade dialog:**
- Pick a computer, then tick properties on each side, enter cash for each side, and add a Signed Waiver if either side has one. Properties in a built-on group are greyed out.
- **Counteroffers** (added 2026-11-30 at Kramps's request):
  - **Counter…** on a computer's offer opens this dialog as "Counteroffer to Calder Group". It's locked to that player and filled in with their offer from your side.
  - **Send counteroffer** is judged like any trade you propose (`counter` in the engine).
  - Accepted, it replaces their offer and their turn goes on. Turned down, the reason shows, their offer still stands, and you can change the counter again or close the dialog and accept or decline.
- **Propose** shows the problem ("You don’t have $5,000.") or the computer's answer ("Birchwood LLC: Not a good deal for us."). If they accept, the dialog closes and the message bar says so.

**Phones:** each window is full-screen, switched with Status / Board tabs at the top, Status first.

**Storage:** `landlords-game-game` (the game), `-settings` (length), `-record` (games played and won), `-sheet` and `-props` (window positions).

## Computer players

(engine.js › The computer players; `cpuStep` does one step.)

- **Cushion:** the cash a computer keeps in hand: $60 while fewer than 12 properties are owned. After that it's half the worst rent anyone else could charge, between $80 and $500.
- **Buying:** a computer buys if it keeps its cushion, or if the purchase completes its group or blocks one player from completing theirs (then it only needs the price).
- **Building:** before rolling and before ending its turn, it pays off mortgages if it can stay $100 above its cushion, then builds evenly on its complete groups, keeping the cushion.
- **Compliance Review:** while more than 6 properties are still for sale, it uses a waiver or pays to leave. After that it stays in and rolls.
- **Raising money:** it mortgages loose properties first (cheapest first), then sells floors (cheapest groups first), then mortgages whole groups. If that still isn't enough, it goes bankrupt.
- **Judging a trade** (`judge`): what a trade is worth to a player is the change in its face value (price, half if mortgaged), plus its strategic value, plus cash. Strategic value:
  - a whole group is worth +1.2× the group's prices;
  - one short of a group is worth +0.15×;
  - 2, 3 or 4 depots are worth +$60, +$160 or +$320;
  - both utilities are worth +$60.

  A computer accepts when its gain, minus 0.6× the strategic gain for the side proposing, is at least $25 or 10% of everything traded, whichever is more. It won't leave itself under $50 in cash. Its reasons:
  - "That gives you all of Harbor. It would take a much better offer."
  - "We're not breaking up …"
  - "Close, but not enough."
  - "Not a good deal for us."
- **Making trades** (`findDeal`, once a turn before rolling):
  - It looks at each group where it owns some pieces and none are still for sale.
  - For each other owner of pieces there, it offers either cash alone, or one of its own properties that would complete a group for them plus cash. The cash is the least the other side would accept.
  - It makes the offer only if the trade is worth more to it than half of what the other side gains.
  - With another computer the trade simply happens, and the log says "Calder Group and Dunmore Trust trade: …".
  - With you it becomes an offer:
    - at most one every 3 rounds, across all computers;
    - never again for a group you've already turned that computer down on.
- **Why computers trade:** in 100 simulated games with no trading between computers, nobody completed a group in 56. 73 ran past 150 rounds. With trading (and the 0.6 factor), the median full game is 43 rounds. Only 1 in 200 games reaches the 150-round safety cap, which ends the game on net worth.

## Checks

`node spreadsheet-games/landlords-game/tools/check-engine.js [--sim N]` checks:
- the board, rents, buying and passing Payday;
- building and selling evenly, mortgages;
- doubles and the three-doubles rule, Compliance Review (tries, fee, waiver);
- cards, debt and bankruptcy;
- the round limit;
- trades both ways and computer-to-computer trades;
- saved-game checks.

Then it plays N whole games (200 by default) with the computer in every seat. It checks that no one's cash goes negative, that saved states stay valid, and that fewer than 10% of games hit the cap.

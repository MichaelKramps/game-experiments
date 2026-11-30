# Spider Solitaire (task board)

Spider Solitaire on a task board, at `/spider-solitaire/`. It's listed on the home page in the **Classic Games** and **Task Board Games** folders as "Spider Solitaire" ("Card game", task board icon). Built 2026-11-30, from the "Next games" list in `SEO_PLAN.md`.

## Decisions (2026-11-30, with Kramps)

- **Suits:** a **Suits** picker in the header (1 suit / 2 suits / 4 suits), like Solitaire's Draw picker. It starts on 1 suit. Changing it starts a new game right away if the current one has no moves or is won. Otherwise the message bar says "2 suits starts with your next new game" with **Start it now**.
- **Numbered deals 1–99999, our own numbering:** Spider has no standard numbering. The number and the suit count seed the shuffle, so "Game #42, 2 suits" always deals the same cards here. There's a **Game #** box like FreeCell's. Not every deal can be won, and the help says so.
- **No score:** moves and time only, like Solitaire and FreeCell. Stats are kept **per suit count**: wins, the current streak with the best streak, and the best time.
- **Full runs go to Done by themselves:** a king-to-ace run of one suit on top of a column moves to the next of the 8 Done lists right away. Undo brings it back along with the move that finished it.

## Look

- The same as Solitaire and FreeCell. The page links `../solitaire/style.css`, and its own `style.css` only overrides what differs: 10 lists per row, one-line tickets 34px tall (30px on phones), and the clickable Deck.
- The board name is "Platform Roadmap" (for show).
- **Top row:** the Deck ("Deal 10 · 5 left", or "5×10" on phones), a gap, then Done 1–Done 8 (D1–D8 on phones). A Done list shows the king of its run; an empty one says "King to ace".
- **Bottom row:** Column 1–Column 10 (1–10 on phones). Face-down cards are slim grey tickets (12px, 10px on phones), and face-up cards are full one-line tickets.

## Rules (`engine.js`)

- **The deal:** 104 cards, which is 8 suits' worth of ace to king spread evenly over the suits in play (8× spades; 4× spades + 4× hearts; or 2× each suit). They're shuffled by mulberry32 seeded with `n × 7 + suits`. 54 cards go round the columns (6 each in columns 1–4, 5 each in 5–10) with only the top card face up. The other 50 make the Deck: 5 deals of 10.
- **Columns:** any card goes on a card one rank higher, of any suit. Any card or run goes in an empty column.
- **Runs:** only face-up cards of one suit, in order, move together. The pickable run is the one on top of a column, so there's no free-space limit as in FreeCell.
- A column's new top card turns face up after a move.
- **The Deck** deals one card face up onto every column. It can't deal while a column is empty (the standard rule). A deal can finish runs.
- **Won:** 8 runs in Done.

## Controls

- **Moving cards:** the same as FreeCell. Click a card to pick it up, then click a highlighted column, or drag it. Esc lets go.
- **Double-click** sends the card (and the cards on it) where it fits best: onto a card of its own suit first, then any suit, then an empty column.
- **Explaining refusals:** clicking a face-up card that's locked under a mixed-suit card says "Only cards of one suit, in order, move together…". Clicking the Deck with an empty column says "Fill every empty column before dealing…".
- **Undo** (Ctrl+Z): moves and deals, any number, for this page visit. It's off once the game is won.
- **Leaving a game:** New game (F2), a different Game # or Start it now ends that suit count's streak if you've moved and haven't won. With a streak going, the message bar asks first, as in FreeCell.
- **The clock** starts with the first move and runs only while the page is visible. Deals count as moves; runs going to Done don't.

## Saving

localStorage, all optional:
- `spider`: the game, which is checked on load.
- `-settings`: `{ suits }`.
- `-stats`: `{ 1: {won, streak, bestStreak, best}, 2: …, 4: … }`.
- `-window`: the window rect.

## Code

- `engine.js` holds the deals, rules, runs, collecting full runs, dealing, double-click targets and save validation, with no DOM.
- `game.js` runs the board, input, stats, the Suits picker and the Game # box. It's adapted from `freecell/game.js`.
- `tools/check-engine.js` checks:
  - the deal shape and suit mix for each suit count, and that the same number deals the same cards;
  - one-suit runs and building on any suit;
  - full runs going to Done and the card under them turning over;
  - the Deck, including its empty-column rule and finishing a run during a deal;
  - winning and save validation;
  - 120 random-play games, checking that no card is ever lost or duplicated.
- Run it with `node spider-solitaire/tools/check-engine.js`. The folder's `package.json` sets `"type": "commonjs"`.

## SEO

- The page has the title "Spider Solitaire at Work: Free, No Ads, Looks Like a Task Board", a meta description, a canonical URL, Open Graph tags, and a hidden header with the H1, how to play, and links to Solitaire, FreeCell, the spreadsheet hub and the originals.
- The page is in `sitemap.xml`, and every page that links FreeCell links it too.
- The keywords haven't been checked yet ("spider solitaire at work", "spider solitaire no ads").

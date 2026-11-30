# Spreadsheet Checkers

American checkers against the computer in a spreadsheet window, at `/spreadsheet-games/checkers/`. It's listed on the home page in the **Classic Games** and **Spreadsheet Games** folders as "Checkers" ("Board game", spreadsheet icon). Built 2026-11-30, from the "Next games" list in `SEO_PLAN.md`. It's built on Reversi's code (`../reversi/`), and moves are picked like in Chess.

## Decisions (2026-11-30, with Kramps)

- **Rules:** American checkers (English draughts), 8×8. Men move and capture forward only, and kings move one square in any direction. "Draughts" appears only in the descriptive SEO text.
- **Captures are forced.** When a jump is on, only the pieces that can jump are tinted, and clicking any other piece says which pieces have to jump.
- **Pieces:** letters, like Reversi and Four in a Row. **x** is you and **o** is the computer, with capitals **X** / **O** for kings (bolder).
- **Computer:** Easy, Medium and Hard, plus **First** (Take turns / You / Computer), the same as Reversi. One player only.

## Rules (`engine.js`)

- **The board:** A1:H8, index y*8+x. Pieces stand on the shaded squares, where x+y is odd (B1, A2…).
  - The computer starts on rows 1–3 and moves down; you start on rows 6–8 and move up. You're crowned on row 1, the computer on row 8.
- **A move** is a path of cells: `[from, to]` for a step, or `[from, land, land…]` for a jump.
  - Jumps are forced, but you choose among them (not necessarily the longest).
  - A jump must go on while it can.
  - Jumped pieces stay on the board until the move ends, so they block landings and can't be jumped twice.
  - A man that lands on the far row is crowned, and that ends the move, even mid-jump.
- **End:** a side with no pieces or no legal move loses. 40 moves each (80 plies) with no jump and no man moving is a draw (`QUIET_DRAW`).
- **Saving:** only the moves are stored, as paths. `replay`, `history` and `valid` rebuild the game from them.

## The computer (`engine.js`)

- **The search:** negamax with alpha-beta. It keeps searching while a jump is pending (up to 6 extra plies), so it never stops in the middle of a trade.
- **Scoring:**
  - a man is worth 100 and a king 160;
  - +3 per row a man has come, and +6 for a man still on its home row (guarding against crowning);
  - +4 for a piece in the middle 4×4;
  - when ahead, fewer pieces on the board scores higher, so the leader trades down.
- **Levels:**
  - **Easy** plays a random move 35% of the time, and otherwise looks one move ahead.
  - **Medium** searches 4 plies.
  - **Hard** searches 2, then 4, 6 and 8 plies, under a 350ms deadline. A search that runs over is dropped, and the deepest one that finished is used.
- **Ties:** among equally good moves it picks at random. A forced move (only one legal) plays at once.
- **Tuning (2026-11-30):**
  - Medium beat Easy 20–0, and Hard beat Medium 16–2 with 2 draws.
  - A plain 8-ply Hard had moves up to about 0.8s in king endings, hence the deadline. The slowest Hard move is now about 350ms.
  - The computer always waits at least 450ms ("Calculating…").

## Look

- **The window:** one spreadsheet window titled "Checkers" ("Checkers - Spreadsheet" on Value, "Checkers — Spreadsheet" on Power), using `../sheet.css`.
- **Board tab:** A1:H8 with a border, 44px cells (sized to fit the width on phones). The playable squares have a faint tint. x is in the text color, o is blue, and kings are bolder.
  - **Your turn:** your movable pieces get a pointer cursor. When a jump is forced, the pieces that can jump are tinted amber and the status bar says "Jump required".
  - **Picking:** the picked piece is green, and the cells it can go to show a green dot.
  - **Multi-jumps** are clicked one hop at a time. The piece shows on its latest cell, and the pieces jumped so far are greyed and struck through. You can't switch pieces mid-jump: clicking elsewhere says "Keep jumping: …", and Esc starts the move over.
  - **The last move:** its cells stay light yellow.
  - **The computer's move** hops along its path, one hop every 180ms, taking each jumped piece as it goes. The status bar shows "Moving…". A click or any key skips to the end.
  - **Count** under the board, in A10:C12: a header row (Pieces | Kings), then You and CPU. The formulas are `=COUNTIF(A1:H8,"x")`, which is case-insensitive so it counts kings too, and `=SUMPRODUCT(--EXACT(A1:H8,"X"))` for kings.
- **Formula bar:** `=PIECE("you","C6")` or `=KING("computer","D3")`.
- **Moves tab:** `Move | Player | Cells | Jumped | King`.
  - Cells use notation like `C6-D5` for a step and `C6xE4xG2` for a jump, with `=MOVE("you","C6","D5")` as the formula.
  - Jumped shows the count, with `=JUMPED(D5,F3)` as the formula. King says "Yes" when the move crowned a piece.
  - A final Result row gives the winner.
- **Toolbar:** **New** (F2), **Undo** (Ctrl+Z), **Level** and **First**, which behave the same as in Reversi.
- **Message bar:**
  - how to play until your first move;
  - "You'll go first from your next new game" with **Start it now**;
  - at the end, "You win: the computer has no pieces left." (or "no move left") or "Draw: 40 moves each with no jump and no man moved.", your record on that level, **New game**, and **Email me new games** after a win.
- **Status bar:** Ready / Jump required / Moving… / Calculating… / Calculation complete, or a short notice ("C7 has no move.", "You have to jump: D6 or F6 can take an o."). Then "Medium · You: x" (hidden on phones) and "x 12 · o 12".
- **Input:** click or tap a piece, then a dotted cell. The arrows move the selection, Enter or Space clicks the selected cell, and Esc lets go.

## Saving

localStorage, all optional:
- `spreadsheet-checkers-game`: who went first, the moves, the board, the turn, the result and the level. It's replayed and checked on load. It's saved before the computer's hops animate.
- `-settings`: level, First, and who goes next when taking turns.
- `-record`: wins, losses and draws per level.
- `-window`: the window rect.

## Code

- `engine.js` holds the rules and the computer player, with no DOM.
- `game.js` runs the sheet, picking and multi-jumps, the hop animation, input and turns. It's adapted from `../reversi/game.js`.
- `tools/check-engine.js` checks:
  - the start and the opening moves;
  - forward-only men and kings that move both ways;
  - forced and continued jumps, and stopping halfway being refused;
  - crowning mid-jump ending the move;
  - a king's loop that doesn't jump a piece twice;
  - winning by no pieces or no moves, and the 40-move draw;
  - 40 random games, with replay, history and save validation;
  - that Hard doesn't give away a piece.
- `--match` plays computer-only matches with timings (about a minute).
- Run it with `node spreadsheet-games/checkers/tools/check-engine.js`. The folder's `package.json` sets `"type": "commonjs"`.

## SEO

- The page has a keyword `<title>` ("Spreadsheet Checkers: Free Checkers Game That Looks Like Excel"), a meta description, a canonical URL, Open Graph tags, and a hidden header with the H1, how to play and links to the hub and sibling games.
- The page is in `sitemap.xml`, and the hub's hidden list and static rows include it.
- The keywords haven't been checked yet ("checkers in excel", "checkers at work", "checkers no ads").

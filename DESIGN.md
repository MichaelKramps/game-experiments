# Site Design

The pitch of the site is **"games that look like work"**, and the site itself should look like work too: every page is a desktop computer.

Status: first version built (2026-10-23). Expect iteration on the look and layout.

## Implementation

- `os/os.js` + `os/os.css`: the shared shell. Every site page and listed game loads both (os.js in `<head>`, before stylesheets). It stamps `<html data-os data-theme data-board>`, adds the desktop icons, the OS bar, a launcher menu and the Settings window, and exposes `window.KG` for games (`os`, `pick`, `prompt`, `path`, `workArea`, `makeWindow`, `fileView`, `onChange`). The comments at the top of each file document the API and color tokens.
- `os/site.css`: contents of the site's own windows (Files, Notes).
- Games keep only content styles and build on the shell's `--w-*` / `--t-*` color tokens. Window chrome comes from the shell.
- Phone layout = viewport under 1080px wide (`max-width: 1079.98px`). That covers every phone either way up (landscape phones are about 667–1000px wide) and tablets in portrait. Tablets in landscape (about 1180px and up) and desktop windows 1080px and wider get the desktop look. In the phone layout the OS is always `phone`, and in-game text uses the Power (unix) style.
- The phone tab bar's height is the `--tabbar-h` CSS variable (64px; 44px on short landscape screens, ≤ 500px tall). Games should use it, not a fixed 64px.

## Navigation

Every site page **and** every listed game shows the same desktop icons:

| Icon | Behavior |
|---|---|
| **Games** | Link to `index.html`, the home page (the games list) |
| **About** | Link to `about.html` |
| **Game Updates** | Not a link. Opens the email signup modal (see Email list). Labeled New Games until 2026-11-30 |
| **Settings** | Not a link. Opens a settings modal |

- Icons sit in a column on the desktop (right side on Quality). Windows are kept out of that column so the icons stay reachable.
- The OS bar's launcher (Start / mark / Activities) opens a menu with the same four items.
- Phone: the icons become a bottom tab bar.

## Pages

- **Home page (`index.html`)**: the games list. One file-explorer window. Games sit directly in it as files, and a game series gets a folder with its games inside.
  - diff guess key (`diff-guess-key/`): listed under this name, with the same name in the browser tab. Since 2026-11-11 it's a plain word-guessing game with no journal (it was Kramps' Journal before that). The folder was `jamies-journal/` until 2026-11-12; the old URL 301-redirects to `/diff-guess-key/`.
  - Since 2026-11-18 the games are a folder tree: **Games** › **Free Games** › folders. The page opens on **Free Games** (no hash); `#games` is the top level, which holds only Free Games for now. Up goes to the parent folder, the path shows parents as links, and the sidebar lists Free Games with its folders indented under it.
  - Since 2026-11-25 Free Games has two kinds of folder (Kramps's call), so a game can be in two folders:
    - **Kramps Games** (`#kramps`): the originals, diff guess key and Ctrl+Alt+Deal (`ctrl-alt-deal/`).
    - **Classic Games** (`#classic`): every classic game reskinned as work: Minesweeper, Sudoku, 2048, Chess, Four in a Row, Mancala, Reversi, Checkers, Word Search, Yacht, Spades, The Landlord's Game, Solitaire, FreeCell, Spider Solitaire and find words.
    - Then one folder per app the game is played in, each game in exactly one of these:
      - **Spreadsheet Games** (`/spreadsheet-games/`, its own page, see below): Minesweeper, Sudoku, 2048, Chess, Four in a Row, Mancala, Reversi, Checkers, Word Search.
      - **Multi-Window Games** (`#multi`): Ctrl+Alt+Deal, Yacht (`spreadsheet-games/yacht/`, dice in a Files window plus a spreadsheet score sheet) Spades (`spreadsheet-games/spades/`, cards in a Files window plus a spreadsheet scorecard) and The Landlord's Game (`spreadsheet-games/landlords-game/`, a spreadsheet board plus a Properties window). Card games built like Spades go here too. Yacht, Spades and The Landlord's Game keep their `/spreadsheet-games/` URLs.
      - **Terminal Games** (`/terminal-games/`, its own page, like the Spreadsheet Games hub): diff guess key and find words (`find-words/`).
      - **Task Board Games** (`#taskboard`): Solitaire (`solitaire/`) FreeCell (`freecell/`) and Spider Solitaire (`spider-solitaire/`), which both share Solitaire's stylesheet.
    - A new game goes in Kramps Games or Classic Games, plus its app folder. In `os/games.js` the app folders hold the game entries, and Kramps/Classic pick them by name.
    - Each game has its own `DESIGN.md`. Spreadsheet games live under `/spreadsheet-games/<game>/` (see `SEO_PLAN.md`).
  - **The explorer is shared** in `os/games.js` (`KGGames.mount()`): the folder tree, icons, rendering, Up, and the window rect. Both pages keep static fallback rows in the HTML for their open folder; keep them in sync with the tree.
  - **Opening a folder never loads a page** (Kramps's call, 2026-11-25): the window switches in place and the address changes with the History API, so Back/Forward work. Only a folder with its own page changes the path: Free Games is `/`, Spreadsheet Games is `/spreadsheet-games/` and Terminal Games is `/terminal-games/`. Every other folder is a hash on the page you're on (`/#classic` from the home page, `/spreadsheet-games/#classic` from the hub), and the tab title and canonical stay that page's. A folder with its own page named in a hash (`/#spreadsheet`) moves to its page with `replaceState`. Ctrl/Cmd-click still opens a new tab.
  - **Folder pages, for SEO:** Google ignores the hash, so only a folder with its own URL can rank. Spreadsheet Games ("spreadsheet games", "excel games") and Terminal Games ("terminal games", 100–1K searches; added 2026-11-25 at Kramps's request, while it has only diff guess key) have one. To add another: give the folder `page:` and `title:` in `os/games.js`, copy `terminal-games/index.html` with its own title, description, canonical, hidden header and static rows, and add it to `sitemap.xml`. Multi-Window, Task Board, Classic and Kramps Games stay hashes (no searches, or overlap with other pages).
  - **Spreadsheet Games hub (`spreadsheet-games/index.html`)**, since 2026-11-25: the same Files window opened to the Spreadsheet Games folder, with its own keyword `<title>`, meta description, canonical and hidden SEO header listing all 11 spreadsheet games (including Yacht and Spades) for "spreadsheet games" and "excel games". Every game page's hidden header links to it as "spreadsheet games that look like work". It replaced the old 302 from `/spreadsheet-games/` to `/#classic`.
  - A game's icon in the list shows the app it's played in: a terminal by default, `icon: 'sheet'` for a spreadsheet (Minesweeper, Sudoku, 2048, Chess, Four in a Row, Mancala, Reversi, Checkers, Word Search), `icon: 'file'` for a file explorer, `icon: 'board'` for a task board (Solitaire, FreeCell, Spider Solitaire), and `icon: 'multi'` (two overlapping windows, added 2026-11-24) for a game played across more than one window/app (Ctrl+Alt+Deal: Account + Files; Yacht and Spades: Spreadsheet + Files; The Landlord's Game: Spreadsheet + Properties).
  - (Changed 2026-11-10: the Word Games, Deckbuilding Games and World of Evergreen folders were removed. Letter Groups and Jo's Discovery are now unlisted, and Jamie's Journal was renamed Kramps' Journal on the list.)
- (Changed 2026-11-12: the Games page became the home page. The old home page's "Welcome" window and the Home desktop icon were removed; the Games icon now links to `/`. `games.html` was deleted and 301-redirected to `/`. A game, one folder down, highlights Games.)
- **About (`about.html`)**: a desktop with a notepad window open holding the about text. Keep the current text minus the full-games/Google-login part (not built yet).
- **`games.html`, `free-games.html`, `full-games.html`**: deleted, and 301-redirected to `/` via `_redirects` (Cloudflare static assets).
- **`experiments.html`**: unlinked, keeps its current look. It and the games it links to will probably be removed eventually.
- **Unlisted games** (everything not on the home page's list, including Evergreen, which is in progress): still reachable by direct URL, not linked anywhere new.

## Settings

The modal holds the visitor's choices, saved in browser storage (`localStorage`) and applied on every page and every listed game, including future visits.

| Setting | Options | Default |
|---|---|---|
| OS | **Value** (Windows-like), **Quality** (Mac-like), **Power** (Linux-like, GNOME/Ubuntu style) | Value |
| Theme | Light, Dark | Light |
| Task board | **Basic** (Trello-like: blue board, rounded light lists, green accent), **Pro** (Evergreen's own: dark navy, neon green, monospace; dark in both themes), **Enterprise** (Jira-like: grey board, white square lists, uppercase headers, blue accent) | Enterprise |

- Each OS look should read as the real OS at a glance, but **never use real trademarks**: no real OS or product names (Windows, macOS, Linux, PowerShell, Finder, Terminal.app…) and no real logos, in labels, window titles or game text.
- The OS setting carries into the listed games: window chrome, terminal styling (Value's terminal looks like PowerShell, etc.), and in-game text such as prompts and commands may change to match.
- The theme setting also carries into the games, including their content, not just the frame.
- The task board setting (added 2026-11-20, ported from the Evergreen game's Agile Board setting) styles games played on a task board, starting with the planned solitaire. os.js stamps `<html data-board>`; os.css sets `--tb-*` tokens per look, with dark-theme versions of Basic and Enterprise. Names follow the OS tiers instead of product names.
- **File views** (`KG.fileView`, added 2026-11-23): any game played in a Files window shows its folder through this. It draws the items as **Large icons** (the default) or **Details** (Name plus the game's own columns) and adds a two-button view switch to the toolbar. The player's choice is saved per game. The styles are in `os/site.css` › File views; a game supplies each item's name, icon HTML (sized in its own CSS under `.fv-tiles` / `.fv-list`), column cells, data attributes and classes (`selected`, `done`, `fresh`, `dim`). Used by Ctrl+Alt+Deal, Yacht and Spades.
- Built-in apps use generic names on every OS: **Terminal**, **Files**, **Notes**, **Spreadsheet**, **Tasks** (the task board). The spreadsheet look (menu row, toolbar, formula bar, lettered grid, sheet tabs, status bar) is shared by the spreadsheet games in `spreadsheet-games/sheet.css`.

## Looks

All modern-era. The desktop is a solid color for now.

| | Value (Windows-like) | Quality (Mac-like) | Power (Linux-like, GNOME/Ubuntu) |
|---|---|---|---|
| Bar | centered bottom taskbar: launcher, search, running apps, tray clock | top menu bar: launcher mark, app name, menus, clock | black top bar: Activities, centered clock, status icons |
| Window buttons | minimize/maximize/close on the right, title left | traffic lights on the left, centered title | single round close button, bold centered title |
| Desktop icons | left column | right column | left column |
| Dark terminal | classic blue shell | dark gray | aubergine |
| In-game shell | `PS C:\Users\jo>`, `dir`, `type`, backslash paths | zsh `jo@host ~ %` | bash `jo@host:~$` |

- **Phone** (under 1080px wide): a generic layout for every OS: windows fill the screen, and Games/About/Game Updates/Settings sit in a bottom tab bar (slimmer in landscape on phones). The Settings window shows the theme and task board options, not the OS.

## Email list

Live since 2026-11-12. This section covers the visitor-facing side. **How it works, how to query the list, and the plan for sending emails to it are all in `WEBSITE_INFRA_PLAN.md` → Phase 1.**

- The **Game Updates** icon (envelope; "New Games" until 2026-11-30) opens a modal built into `os/os.js`: "Get an email when a new game is released, plus occasional updates on games still in the works." Games can open it with `KG.openSignup()`, e.g. from an end screen (none do yet).
- The New Games window and the unsubscribe page's window are draggable and resizable like other windows (`KG.makeWindow`; minimum 340×300 for the signup so its text always fits). On phones they keep the fixed phone layout.
- The email is checked in the browser and again on the server. A Cloudflare Turnstile check runs invisibly unless it needs the visitor to click. After signing up, the modal shows "You're on the list!" on later visits (localStorage flag).
- Signups go to `POST /api/subscribe` in the site's Worker (`src/`), which saves them to the D1 `subscribers` table with the page they signed up from (`source`) and sends a welcome email through Resend (subject "You're on the kramps.games email list"; text in `src/email.js`). The modal's wording and the email's wording differ on purpose; Kramps chose to keep the modal as is.
- `unsubscribe.html` (linked from every email, not from the site) unsubscribes after one click on a button.

## Analytics

- Google Analytics (GA4, `G-Z9KTWQCDD0`) is loaded by `os/os.js`, so it covers every page that loads the shell: site pages and the listed games. The unlinked experiments aren't tracked. Skipped on localhost and `file:`.
- Google Ads (`AW-18583243965`) is configured on the same gtag. A successful email signup sends the "Sign-up" conversion (value $1), but only when this browser hasn't signed up before, since `/api/subscribe` answers OK for addresses already on the list.
- Still open: whether a cookie consent banner is needed.

## SEO

Plan, keywords and game build order are in `SEO_PLAN.md` (kept off the public site by `.assetsignore`).

- Every listed page has a `<meta name="description">` and a `<link rel="canonical">` to its clean URL (`/`, `/about`, `/<game>/`).
- Anything search engines should read (title, description, H1, page text, the home page's game rows) is in the HTML file, not added by JS. The home page's H1 and intro sit in a visually hidden `.sr-only` header (class in `os/os.css`; the listed games use the same pattern for their H1 and how-to-play text); its game rows are written into `#list` and `render()` redraws the same rows from `GAMES`, so keep the two in sync.
- The original games keep their short `<title>`, because the browser tab is part of the disguise. Classic games use a keyword title (e.g. "Spreadsheet Minesweeper: Minesweeper That Looks Like Excel"); Kramps decided 2026-11-18 that showing it in the tab is OK for now.
- The home page's hidden header also lists every game's link, since the Files window shows only folders until one is opened.
- `robots.txt` and `sitemap.xml` are at the root. Add each newly listed page to the sitemap; unlisted games stay out.
- The Games/About icons link to `/` and `/about` on served sites (`index.html`/`about.html` 307-redirect there), and to the `.html` files under `file:`.

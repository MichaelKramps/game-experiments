// The site shell: every page (and every listed game) pretends to be a desktop
// computer. Load this file in <head>, before any stylesheet that depends on
// it, so the OS and theme are stamped on <html> before the first paint:
//
//   <html data-os="value|quality|power|phone" data-theme="light|dark"
//         data-board="basic|pro|enterprise">
//
// Settings (OS, theme, task board look) live in localStorage and apply
// site-wide. The task board look styles games played on a task board, through
// the --tb-* tokens in os.css. Below 1080px
// wide (every phone either way up, most tablets in portrait, narrow desktop
// windows) the OS is always "phone" — a generic layout — and only the theme
// applies.
//
// Once the DOM is ready the shell adds the desktop icons (Games, About,
// New Games, Settings), the OS's bar (taskbar / menu bar / top bar), a launcher
// menu, the Settings window and the New Games (email signup) window. Pages describe their open windows with
// <div class="window" data-app="Terminal|Files|Notes|Spreadsheet|Tasks"> so the bars can list them.
//
// Games use window.KG:
//   KG.os()            effective OS ('phone' on narrow screens)
//   KG.pick({...})     per-OS value; phone falls back to `power`
//   KG.workArea()      viewport rect windows may use (excludes bars + icons)
//   KG.onChange(fn)    called after the OS/theme or phone layout changes
//   KG.makeWindow(el, opts)  drag/resize/maximize within the work area
//   KG.prompt(user, host, dir)  a shell prompt in the current OS's style
//   KG.path(p)         a path written with the current OS's separators
//   KG.openSignup()    open the New Games email signup window
//   KG.fileView(el, opts)  a folder view (Large icons / Details) with a
//                      toolbar switch; see "File views" below
//
// It also loads Google Analytics, so every page that includes it is tracked.

(() => {
  const KEY = 'kramps-os-settings';
  const OSES = { value: 'Value', quality: 'Quality', power: 'Power' };
  const THEMES = { light: 'Light', dark: 'Dark' };
  // Task board looks, named like the OS tiers: Basic is the friendly blue one
  // with rounded lists, Pro the dark one with neon green, Enterprise the grey,
  // square, corporate one. (Ported from the Evergreen game's agile board.)
  const BOARDS = { basic: 'Basic', pro: 'Pro', enterprise: 'Enterprise' };
  const DEFAULTS = { os: 'value', theme: 'light', board: 'enterprise' };
  // The phone layout: anything under 1080px wide. Phones in landscape top out
  // around 1000px, so they all get it.
  const PHONE = window.matchMedia('(max-width: 1079.98px)');
  const ICON_COLUMN = 104;
  const BARS = {
    value: { top: 0, bottom: 48 },
    quality: { top: 26, bottom: 0 },
    power: { top: 32, bottom: 0 },
    phone: { top: 0, bottom: 64 }, // see tabBarHeight()
  };

  const root = document.documentElement;
  const siteRoot = new URL('../', document.currentScript.src);
  const listeners = [];
  let settings = load();

  function load() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      // storage unavailable or corrupt — defaults
    }
    return {
      os: saved.os in OSES ? saved.os : DEFAULTS.os,
      theme: saved.theme in THEMES ? saved.theme : DEFAULTS.theme,
      board: saved.board in BOARDS ? saved.board : DEFAULTS.board,
    };
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      // storage unavailable — settings last for this page only
    }
  }

  function os() {
    return PHONE.matches ? 'phone' : settings.os;
  }

  function stamp() {
    root.dataset.os = os();
    root.dataset.theme = settings.theme;
    root.dataset.board = settings.board;
    if (os() === 'power') loadFonts();
  }

  // Power's look leans on the Ubuntu typeface, which most visitors don't have.
  let fontsLoaded = false;
  function loadFonts() {
    if (fontsLoaded) return;
    fontsLoaded = true;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Ubuntu:wght@400;500;700&family=Ubuntu+Mono&display=swap';
    document.head.append(link);
  }

  // Google Analytics (GA4), skipped for local testing.
  function analytics() {
    const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (local) return;
    const id = 'G-Z9KTWQCDD0';
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(tag);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', id);
    window.gtag('config', ADS_ID);
  }

  // Google Ads: the account's tag, and the conversion sent when someone joins the email list.
  const ADS_ID = 'AW-18583243965';
  const ADS_SIGNUP = 'AW-18583243965/1wiHCNSdhLsdEL2Zl51F';

  function changed() {
    stamp();
    if (document.body) renderShell();
    for (const fn of listeners) fn();
  }

  function set(patch) {
    settings = { ...settings, ...patch };
    save();
    changed();
  }

  stamp();
  analytics();
  PHONE.addEventListener('change', changed);
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    settings = load();
    changed();
  });

  // -------------------------------------------------------------------------
  // Helpers for games

  function pick(map) {
    return map[os()] ?? map.power;
  }

  // The phone tab bar is slimmer on short (landscape) screens; os.css owns the
  // number as --tabbar-h.
  function tabBarHeight() {
    return parseFloat(getComputedStyle(root).getPropertyValue('--tabbar-h')) || BARS.phone.bottom;
  }

  function workArea() {
    const o = os();
    const bar = o === 'phone' ? { top: 0, bottom: tabBarHeight() } : BARS[o];
    let x = 0;
    let w = window.innerWidth;
    if (o !== 'phone') {
      w -= ICON_COLUMN;
      if (o !== 'quality') x = ICON_COLUMN; // Quality keeps its icons on the right
    }
    return { x, y: bar.top, w, h: window.innerHeight - bar.top - bar.bottom };
  }

  // `dir` is written unix-style relative to home: '~', '~/journal'.
  function prompt(user, host, dir = '~') {
    return pick({
      value: `PS ${winPath(user, dir)}> `,
      quality: `${user}@${host} ${dir === '~' ? '~' : dir.split('/').pop()} % `,
      power: `${user}@${host}:${dir}$ `,
    });
  }

  function winPath(user, p) {
    return p.replace(/^~/, `C:\\Users\\${user}`).replace(/\//g, '\\');
  }

  function path(p) {
    return os() === 'value' ? p.replace(/\//g, '\\') : p;
  }

  // -------------------------------------------------------------------------
  // Draggable, resizable windows confined to the work area. Double-click the
  // title bar to maximize/restore. On phones the window is left to CSS.
  // opts: { minW, minH, rect: (area) => rect, storageKey }

  function makeWindow(win, opts = {}) {
    const MIN_W = opts.minW || 320;
    const MIN_H = opts.minH || 200;
    const MARGIN = 24; // how much of the title bar must stay on screen
    const titlebar = win.querySelector('.titlebar');
    const defaultRect = () => {
      const a = workArea();
      if (opts.rect) return opts.rect(a);
      const w = Math.min(760, a.w - 60);
      const h = Math.min(540, a.h - 60);
      return { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2.6, w, h };
    };

    let rect = loadRect() || defaultRect();
    let restoreRect = null; // set while maximized

    function loadRect() {
      if (!opts.storageKey) return null;
      try {
        const saved = JSON.parse(localStorage.getItem(opts.storageKey));
        return saved && typeof saved.w === 'number' ? saved : null;
      } catch {
        return null;
      }
    }

    function saveRect() {
      if (!opts.storageKey) return;
      try {
        localStorage.setItem(opts.storageKey, JSON.stringify(restoreRect || rect));
      } catch {
        // storage unavailable — the window just won't remember its spot
      }
    }

    // Keep the window usable: not smaller than the minimum, not bigger than
    // the work area, never over the desktop icons, and with enough title bar
    // inside it to grab again.
    function clamp(r) {
      const a = workArea();
      const w = Math.max(MIN_W, Math.min(r.w, a.w));
      const h = Math.max(MIN_H, Math.min(r.h, a.h));
      const x = Math.max(a.x, Math.min(r.x, a.x + a.w - w));
      const y = Math.min(Math.max(r.y, a.y), a.y + a.h - MARGIN);
      return { x, y, w, h };
    }

    function apply() {
      if (os() === 'phone') {
        win.style.cssText = '';
        return;
      }
      if (restoreRect) rect = { ...workArea() };
      rect = clamp(rect);
      Object.assign(win.style, {
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.w}px`,
        height: `${rect.h}px`,
      });
    }

    function track(e, onMove) {
      e.preventDefault();
      const start = { px: e.clientX, py: e.clientY, ...rect };
      document.body.classList.add('dragging');
      const move = (ev) => {
        onMove(ev.clientX - start.px, ev.clientY - start.py, start);
        apply();
      };
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.body.classList.remove('dragging');
        saveRect();
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    }

    for (const edge of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
      const grip = document.createElement('div');
      grip.className = `grip ${edge}`;
      win.append(grip);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || os() === 'phone') return;
        restoreRect = null;
        track(e, (dx, dy, s) => {
          let { x, y, w, h } = s;
          if (edge.includes('e')) w = Math.max(MIN_W, s.w + dx);
          if (edge.includes('s')) h = Math.max(MIN_H, s.h + dy);
          if (edge.includes('w')) {
            w = Math.max(MIN_W, s.w - dx);
            x = s.x + s.w - w;
          }
          if (edge.includes('n')) {
            h = Math.max(MIN_H, s.h - dy);
            y = s.y + s.h - h;
          }
          rect = { x, y, w, h };
        });
      });
    }

    titlebar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || os() === 'phone' || e.target.closest('.lights')) return;
      track(e, (dx, dy, s) => {
        if (restoreRect) {
          // Dragging a maximized window restores it under the cursor.
          const frac = (s.px - s.x) / s.w;
          rect = { ...restoreRect, x: s.px + dx - restoreRect.w * frac, y: s.y + dy };
          s.x = rect.x - dx;
          s.w = restoreRect.w;
          restoreRect = null;
          return;
        }
        rect = { ...rect, x: s.x + dx, y: s.y + dy };
      });
    });

    function toggleMax() {
      if (os() === 'phone') return;
      if (restoreRect) {
        rect = restoreRect;
        restoreRect = null;
      } else {
        restoreRect = rect;
      }
      apply();
      saveRect();
    }

    titlebar.addEventListener('dblclick', (e) => {
      if (!e.target.closest('.lights')) toggleMax();
    });
    win.querySelector('.lights .max')?.addEventListener('click', toggleMax);

    window.addEventListener('resize', apply);
    listeners.push(apply);
    apply();
    return { apply, toggleMax };
  }

  // -------------------------------------------------------------------------
  // Shell UI

  const ICONS = {
    games: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M4 12a3 3 0 0 1 3-3h11l4 4h19a3 3 0 0 1 3 3v4H4z" class="i-folder-back"/><rect x="4" y="16" width="40" height="25" rx="3" class="i-folder"/><path d="M17 26h6m-3-3v6" class="i-folder-mark"/><circle cx="29" cy="25" r="1.6" class="i-folder-dot"/><circle cx="32" cy="29" r="1.6" class="i-folder-dot"/></svg>`,
    about: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M11 4.5h18l9.5 9.5v28a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z" class="i-paper"/><path d="M29 4.5V12a2 2 0 0 0 2 2h7.5" class="i-fold"/><path d="M15 21h18M15 26h18M15 31h18M15 36h11" class="i-lines"/></svg>`,
    newgames: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="11" width="40" height="28" rx="3" class="i-paper"/><path d="M5.5 13 24 27 42.5 13" class="i-flap"/><circle cx="39" cy="12" r="6.5" class="i-badge"/><path d="M39 9v3.5" class="i-badge-mark"/><circle cx="39" cy="15" r="0.6" class="i-badge-mark"/></svg>`,
    settings: `<svg viewBox="0 0 48 48" aria-hidden="true"><g class="i-gear">${[0, 45, 90, 135, 180, 225, 270, 315]
      .map((a) => `<rect x="20.5" y="5" width="7" height="10" rx="1.5" transform="rotate(${a} 24 24)"/>`)
      .join('')}<circle cx="24" cy="24" r="13"/></g><circle cx="24" cy="24" r="5.5" class="i-hub"/></svg>`,
    launcher: `<svg viewBox="0 0 20 20" aria-hidden="true">${[3, 10, 17]
      .flatMap((y) => [3, 10, 17].map((x) => `<circle cx="${x}" cy="${y}" r="2"/>`))
      .join('')}</svg>`,
    mark: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2 18 10 10 18 2 10z"/></svg>`,
    search: `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4.5 4.5"/></svg>`,
    wifi: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 8a12 12 0 0 1 16 0M5 11a8 8 0 0 1 10 0M8 14a4 4 0 0 1 4 0"/><circle cx="10" cy="16.5" r="1"/></svg>`,
    volume: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8h3l4-3.5v11L6 12H3z"/><path d="M13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10"/></svg>`,
    battery: `<svg viewBox="0 0 24 20" aria-hidden="true"><rect x="2" y="6" width="18" height="9" rx="2.5"/><path d="M22 9v3"/><rect x="4" y="8" width="11" height="5" rx="1" class="i-fill"/></svg>`,
    power: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v6M6 5.5a6 6 0 1 0 8 0"/></svg>`,
    Terminal: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3" class="i-term"/><path d="m6 9 3 3-3 3M11 15h6" class="i-term-mark"/></svg>`,
    Files: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v1H2z" class="i-folder-back"/><rect x="2" y="9" width="20" height="11" rx="2" class="i-folder"/></svg>`,
    Notes: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2.5" width="16" height="19" rx="2.5" class="i-paper"/><path d="M8 8h8M8 12h8M8 16h5" class="i-lines"/></svg>`,
    Account: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2.5" class="i-paper"/><path d="M7 8h10M7 12h10M7 16h6" class="i-lines"/><path d="M12 8v8" class="i-lines"/></svg>`,
    Spreadsheet: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2.5" class="i-paper"/><path d="M3.5 5.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2V8h-17z" class="i-sheet"/><path d="M4 13h16M4 17.5h16M9.5 8v12.5M15 8v12.5" class="i-lines"/></svg>`,
    Tasks: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2.5" class="i-paper"/><rect x="6" y="6.5" width="3.5" height="11" rx="1" class="i-board"/><rect x="10.25" y="6.5" width="3.5" height="7.5" rx="1" class="i-board"/><rect x="14.5" y="6.5" width="3.5" height="4.5" rx="1" class="i-board"/></svg>`,
  };

  const NAV = [
    // Served sites get the clean URLs (index.html and about.html 307-redirect
    // there, which search engines treat as a wasted hop); file: needs real files.
    { id: 'games', label: 'Games', href: location.protocol === 'file:' ? 'index.html' : './' },
    { id: 'about', label: 'About', href: location.protocol === 'file:' ? 'about.html' : 'about' },
    { id: 'newgames', label: 'Game Updates', opens: 'signup' },
    { id: 'settings', label: 'Settings', opens: 'settings' },
  ];

  const els = {};

  function h(tag, attrs = {}, html = '') {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.innerHTML = html;
    return node;
  }

  function currentPage() {
    const file = location.pathname.split('/').pop() || 'index.html';
    const here = new URL('.', location.href).href;
    if (here !== siteRoot.href) return 'games'; // a game, one folder down
    return { 'index.html': 'games', index: 'games', 'about.html': 'about', about: 'about' }[file];
  }

  function navItem(item, cls) {
    const inner = `<span class="kg-icon-art">${ICONS[item.id]}</span><span class="kg-icon-label">${item.label}</span>`;
    const node = item.href
      ? h('a', { class: cls, href: new URL(item.href, siteRoot).href }, inner)
      : h('button', { class: cls, type: 'button', 'data-kg-open': item.opens }, inner);
    if (item.id === currentPage()) node.setAttribute('aria-current', 'page');
    return node;
  }

  function apps() {
    const names = [...document.querySelectorAll('.window[data-app]:not(.kg-dialog)')].map((w) => w.dataset.app);
    return [...new Set(names)];
  }

  function buildIcons() {
    const nav = h('nav', { class: 'kg-icons', 'aria-label': 'Site' });
    for (const item of NAV) nav.append(navItem(item, 'kg-icon'));
    return nav;
  }

  function buildBar() {
    const o = os();
    const running = apps();
    if (o === 'value') {
      return h(
        'div',
        { class: 'kg-bar kg-taskbar' },
        `<div class="kg-task-center">
          <button class="kg-task-btn kg-start" type="button" data-kg-open="menu" aria-label="Start">${ICONS.launcher}</button>
          <div class="kg-search">${ICONS.search}<span>Search</span></div>
          ${running.map((a) => `<span class="kg-task-btn kg-running" title="${a}">${ICONS[a] || ''}</span>`).join('')}
        </div>
        <div class="kg-tray">${ICONS.wifi}${ICONS.volume}<span class="kg-clock" data-fmt="value"></span></div>`,
      );
    }
    if (o === 'quality') {
      const app = running[0] || 'Files';
      return h(
        'div',
        { class: 'kg-bar kg-menubar' },
        `<button class="kg-mark" type="button" data-kg-open="menu" aria-label="Menu">${ICONS.mark}</button>
        <b>${app}</b>
        ${['File', 'Edit', 'View', 'Window', 'Help'].map((m) => `<span>${m}</span>`).join('')}
        <span class="kg-spacer"></span>
        ${ICONS.battery}${ICONS.wifi}<span class="kg-clock" data-fmt="quality"></span>`,
      );
    }
    if (o === 'power') {
      return h(
        'div',
        { class: 'kg-bar kg-topbar' },
        `<button class="kg-activities" type="button" data-kg-open="menu">Activities</button>
        <span class="kg-clock" data-fmt="power"></span>
        <span class="kg-status">${ICONS.wifi}${ICONS.volume}${ICONS.power}</span>`,
      );
    }
    return null;
  }

  function buildMenu() {
    const menu = h('div', { class: 'kg-menu', hidden: '' });
    menu.append(h('div', { class: 'kg-menu-head' }, 'Kramps Games'));
    for (const item of NAV) menu.append(navItem(item, 'kg-menu-item'));
    return menu;
  }

  function buildSettings() {
    const choice = (name, value, label, extra = '') =>
      `<label class="kg-choice"><input type="radio" name="${name}" value="${value}">${extra}<span>${label}</span></label>`;
    const preview = (o) => `<span class="kg-preview" data-preview="${o}"><i></i><b></b></span>`;
    const modal = h(
      'div',
      { class: 'kg-modal', hidden: '' },
      `<div class="window kg-dialog" data-app="Settings" role="dialog" aria-modal="true" aria-labelledby="kg-settings-title">
        <div class="titlebar">
          <div class="lights"><span class="close" data-kg-close title="Close"></span><span class="min"></span><span class="max"></span></div>
          <div class="window-title" id="kg-settings-title">Settings</div>
        </div>
        <div class="kg-settings-body">
          <fieldset class="kg-field kg-os-field">
            <legend>Operating system</legend>
            <div class="kg-choices">${Object.entries(OSES).map(([v, l]) => choice('kg-os', v, l, preview(v))).join('')}</div>
            <p class="kg-hint">Changes every window on the site, games included.</p>
          </fieldset>
          <fieldset class="kg-field">
            <legend>Theme</legend>
            <div class="kg-choices kg-themes">${Object.entries(THEMES).map(([v, l]) => choice('kg-theme', v, l, `<span class="kg-swatch" data-swatch="${v}"></span>`)).join('')}</div>
          </fieldset>
          <fieldset class="kg-field">
            <legend>Task board</legend>
            <div class="kg-choices">${Object.entries(BOARDS).map(([v, l]) => choice('kg-board', v, l, `<span class="kg-board-preview" data-board-preview="${v}"><i></i><i></i><i></i></span>`)).join('')}</div>
            <p class="kg-hint">Changes games played on a task board.</p>
          </fieldset>
        </div>
        <div class="kg-settings-foot"><button class="kg-btn kg-primary" type="button" data-kg-close>Done</button></div>
      </div>`,
    );
    modal.addEventListener('change', (e) => {
      if (e.target.name === 'kg-os') set({ os: e.target.value });
      if (e.target.name === 'kg-theme') set({ theme: e.target.value });
      if (e.target.name === 'kg-board') set({ board: e.target.value });
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-kg-close]')) closeModals();
    });
    return modal;
  }

  // ---- New Games: email signup ----------------------------------------------

  // Keep in sync with EMAIL_RE in src/http.js.
  const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
  const SIGNED_UP_KEY = 'kramps-signed-up';
  const LOCAL = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  // Site key from Cloudflare → Turnstile; it's public. Locally, Turnstile's
  // always-pass test key is used instead.
  const TURNSTILE_KEY = LOCAL ? '1x00000000000000000000AA' : '0x4AAAAAAF-cf_OfgdTptEGv';

  function signedUp() {
    try {
      return localStorage.getItem(SIGNED_UP_KEY) === '1';
    } catch {
      return false;
    }
  }

  function buildSignup() {
    const modal = h(
      'div',
      { class: 'kg-modal', hidden: '' },
      `<div class="window kg-dialog kg-movable" data-app="New Games" role="dialog" aria-modal="true" aria-labelledby="kg-signup-title">
        <div class="titlebar">
          <div class="lights"><span class="close" data-kg-close title="Close"></span><span class="min"></span><span class="max"></span></div>
          <div class="window-title" id="kg-signup-title">New Games</div>
        </div>
        <form class="kg-signup" novalidate>
          <div class="kg-settings-body">
            <p class="kg-signup-lead">Get an email when a new game is released, plus occasional updates on games still in the works.</p>
            <label class="kg-signup-label" for="kg-signup-email">Email address</label>
            <input class="kg-input" id="kg-signup-email" name="email" type="email" autocomplete="email" maxlength="254" required placeholder="you@example.com">
            <p class="kg-signup-error" role="alert" hidden></p>
            <input class="kg-hp" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
            <div class="kg-turnstile"></div>
            <p class="kg-hint">Emails about new and upcoming Kramps games only. Unsubscribe anytime.</p>
          </div>
          <div class="kg-settings-foot">
            <button class="kg-btn" type="button" data-kg-close>Cancel</button>
            <button class="kg-btn kg-primary" type="submit">Subscribe</button>
          </div>
        </form>
        <div class="kg-signup-done" hidden>
          <div class="kg-settings-body">
            <p class="kg-signup-lead"><b>You're on the list!</b></p>
            <p class="kg-hint">Check your inbox for a confirmation email.</p>
          </div>
          <div class="kg-settings-foot"><button class="kg-btn kg-primary" type="button" data-kg-close>Done</button></div>
        </div>
      </div>`,
    );
    const form = modal.querySelector('form');
    const input = form.elements.email;
    const error = modal.querySelector('.kg-signup-error');
    const submit = form.querySelector('[type=submit]');

    const showError = (msg) => {
      error.textContent = msg;
      error.hidden = !msg;
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    };
    input.addEventListener('input', () => showError(''));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = input.value.trim();
      if (!input.checkValidity() || !EMAIL_RE.test(email)) {
        showError('Please enter a valid email address, like you@example.com.');
        input.focus();
        return;
      }
      const token = window.turnstile?.getResponse(turnstileId);
      if (!token) {
        showError('One moment, still checking that you’re not a bot. Try again in a few seconds.');
        return;
      }
      const ref = new URLSearchParams(location.search).get('ref');
      const source = location.pathname + (ref ? `?ref=${ref}` : '');
      submit.disabled = true;
      submit.textContent = 'Subscribing…';
      try {
        const res = await fetch(new URL('api/subscribe', siteRoot), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, source, token, website: form.elements.website.value }),
        });
        if (res.ok) {
          // The API answers OK for addresses already on the list too, so only
          // count the first signup from this browser.
          if (!signedUp()) window.gtag?.('event', 'conversion', { send_to: ADS_SIGNUP, value: 1.0, currency: 'USD' });
          try {
            localStorage.setItem(SIGNED_UP_KEY, '1');
          } catch {
            // storage unavailable — the window just won't remember
          }
          showDone();
          return;
        }
        const out = await res.json().catch(() => ({}));
        showError(
          {
            invalid_email: 'Please enter a valid email address, like you@example.com.',
            rate_limited: 'Too many tries. Please wait a minute and try again.',
            verification_failed: 'We couldn’t verify you’re not a bot. Please try again.',
          }[out.error] || 'Something went wrong. Please try again later.',
        );
      } catch {
        showError('Couldn’t reach the server. Check your connection and try again.');
      } finally {
        submit.disabled = false;
        submit.textContent = 'Subscribe';
        if (window.turnstile && turnstileId != null) window.turnstile.reset(turnstileId);
      }
    });
    return modal;
  }

  function showDone() {
    els.signup.querySelector('form').hidden = true;
    els.signup.querySelector('.kg-signup-done').hidden = false;
  }

  // Turnstile (Cloudflare's bot check) is loaded the first time the window opens.
  let turnstileId = null;
  let turnstileLoading = false;
  function loadTurnstile() {
    const box = els.signup.querySelector('.kg-turnstile');
    const render = () => {
      if (turnstileId != null) return;
      turnstileId = window.turnstile.render(box, {
        sitekey: TURNSTILE_KEY,
        theme: settings.theme,
        size: 'flexible',
        appearance: 'interaction-only',
      });
    };
    if (window.turnstile) return render();
    if (turnstileLoading) return;
    turnstileLoading = true;
    window.kgTurnstileReady = render;
    const tag = document.createElement('script');
    tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=kgTurnstileReady&render=explicit';
    tag.async = true;
    document.head.append(tag);
  }

  function syncSettings() {
    for (const input of els.settings.querySelectorAll('input')) {
      input.checked = input.value === settings[input.name.slice(3)]; // kg-os, kg-theme, kg-board
    }
  }

  let lastFocus = null;
  function openModal(name) {
    closeMenu();
    closeModals();
    lastFocus = document.activeElement;
    els[name].hidden = false;
    if (name === 'settings') {
      syncSettings();
      els.settings.querySelector('input:checked:not([disabled])')?.focus();
    } else {
      if (signedUp()) {
        showDone();
        els.signup.querySelector('.kg-signup-done .kg-primary').focus();
      } else {
        loadTurnstile();
        els.signup.querySelector('input[type=email]').focus();
      }
    }
  }

  const MODALS = ['settings', 'signup'];
  function openModalName() {
    return MODALS.find((m) => els[m] && !els[m].hidden);
  }

  function closeModals() {
    const open = openModalName();
    if (!open) return false;
    els[open].hidden = true;
    lastFocus?.focus?.();
    return true;
  }

  function toggleMenu() {
    els.menu.hidden = !els.menu.hidden;
  }

  function closeMenu() {
    if (els.menu) els.menu.hidden = true;
  }

  function tick() {
    const now = new Date();
    const time = (opts) => now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...opts });
    const fmt = {
      value: `<span>${time()}</span><span>${now.toLocaleDateString()}</span>`,
      quality: `${now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}&nbsp;&nbsp;${time()}`,
      power: `${now.toLocaleDateString([], { month: 'short', day: 'numeric' })}&nbsp;&nbsp;${time({ hour: '2-digit', hour12: false })}`,
    };
    for (const c of document.querySelectorAll('.kg-clock')) c.innerHTML = fmt[c.dataset.fmt];
  }

  // Rebuilt whenever the OS changes; the Settings window is kept so it stays
  // open while the visitor tries each look.
  function renderShell() {
    for (const k of ['icons', 'bar', 'menu']) els[k]?.remove();
    els.icons = buildIcons();
    els.bar = buildBar();
    els.menu = buildMenu();
    document.body.prepend(els.icons);
    if (els.bar) document.body.append(els.bar);
    document.body.append(els.menu);
    if (!els.settings) {
      els.settings = buildSettings();
      els.signup = buildSignup();
      // Close on a click on the backdrop, but not when a drag or resize that
      // started on the window ends over the backdrop.
      let downOnBackdrop = false;
      els.signup.addEventListener('pointerdown', (e) => (downOnBackdrop = e.target === els.signup));
      els.signup.addEventListener('click', (e) => {
        if ((e.target === els.signup && downOnBackdrop) || e.target.closest('[data-kg-close]')) closeModals();
      });
      document.body.append(els.settings, els.signup);
      // Draggable and resizable like any other window (phones leave it to CSS).
      makeWindow(els.signup.querySelector('.kg-dialog'), {
        minW: 340,
        minH: 300,
        rect: (a) => {
          const w = Math.min(460, a.w - 40);
          const h = Math.min(320, a.h - 40);
          return { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2.6, w, h };
        },
      });
    }
    els.settings.querySelector('.kg-os-field').hidden = os() === 'phone';
    syncSettings();
    tick();
  }

  function init() {
    renderShell();
    setInterval(tick, 15000);
    document.addEventListener('click', (e) => {
      const opener = e.target.closest('[data-kg-open]');
      if (opener?.dataset.kgOpen === 'settings') return openModal('settings');
      if (opener?.dataset.kgOpen === 'signup') return openModal('signup');
      if (opener?.dataset.kgOpen === 'menu') return toggleMenu();
      if (!e.target.closest('.kg-menu')) closeMenu();
    });
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape') return;
        if (openModalName()) {
          e.stopImmediatePropagation();
          closeModals();
        } else closeMenu();
      },
      true,
    );
    // Games listen for keys on the document; keep them out of the shell's windows.
    for (const modal of [els.settings, els.signup]) {
      for (const type of ['keydown', 'keypress', 'keyup']) {
        modal.addEventListener(type, (e) => e.key !== 'Escape' && e.stopPropagation());
      }
    }
  }

  // -------------------------------------------------------------------------
  // File views: a game's folder of items (cards, dice...) shown as Large
  // icons or as a Details list, with a two-button view switch for the
  // toolbar. The choice is saved per game. Styles: site.css › File views.
  //
  //   const fv = KG.fileView(el, {
  //     switchEl,      // an empty element in the toolbar to hold the switch
  //     storageKey,    // where the chosen view is saved ('tiles' | 'list')
  //     defaultView,   // 'tiles' (default) or 'list'
  //     columns,       // Details columns after Name: [{ label, width, phoneWidth }]
  //     onChange,      // called after the player switches views
  //   });
  //   fv.render(items, { empty })  fv.mode()  fv.set('tiles' | 'list')
  //
  // Each item: { name (text), icon (HTML, sized by the game's CSS under
  // .fv-tiles / .fv-list), cells (HTML per column, Details only), attrs
  // ({ 'data-card': 3 }), cls (extra classes: 'done', 'fresh', 'dim'...),
  // selected, title, label (accessible name) }.

  const FV_ICONS = {
    tiles: '<rect x="3" y="3" width="5.5" height="5.5" rx="1"/><rect x="11.5" y="3" width="5.5" height="5.5" rx="1"/><rect x="3" y="11.5" width="5.5" height="5.5" rx="1"/><rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1"/>',
    list: '<path d="M7 5h10M7 10h10M7 15h10"/><path d="M3 5h.5M3 10h.5M3 15h.5"/>',
  };
  const fvEsc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  function fileView(el, opts = {}) {
    const columns = opts.columns || [];
    let mode = opts.defaultView === 'list' ? 'list' : 'tiles';
    try {
      const saved = opts.storageKey && localStorage.getItem(opts.storageKey);
      if (saved === 'tiles' || saved === 'list') mode = saved;
    } catch {
      // storage unavailable — the default view
    }

    const sw = opts.switchEl;
    if (sw) {
      sw.classList.add('fv-switch');
      sw.setAttribute('role', 'group');
      sw.setAttribute('aria-label', 'View');
      sw.innerHTML = [
        ['tiles', 'Large icons'],
        ['list', 'Details'],
      ]
        .map(([m, t]) => `<button type="button" data-fv-view="${m}" title="${t}" aria-label="${t}"><svg viewBox="0 0 20 20" aria-hidden="true">${FV_ICONS[m]}</svg></button>`)
        .join('');
      sw.addEventListener('click', (e) => {
        const b = e.target.closest('[data-fv-view]');
        if (b) set(b.dataset.fvView);
      });
    }

    function syncSwitch() {
      if (sw) for (const b of sw.querySelectorAll('[data-fv-view]')) b.setAttribute('aria-pressed', String(b.dataset.fvView === mode));
    }

    function set(m) {
      if (m !== 'tiles' && m !== 'list') return;
      mode = m;
      try {
        if (opts.storageKey) localStorage.setItem(opts.storageKey, m);
      } catch {
        // storage unavailable — the choice lasts for this page only
      }
      syncSwitch();
      opts.onChange?.(m);
    }

    function render(items, { empty = 'This folder is empty.' } = {}) {
      const list = mode === 'list';
      el.classList.add('fv');
      el.classList.toggle('fv-tiles', !list);
      el.classList.toggle('fv-list', list);
      el.style.setProperty('--fv-cols', columns.map((c) => c.width || 'minmax(60px, 1fr)').join(' ') || '0px');
      el.style.setProperty('--fv-cols-phone', columns.map((c) => c.phoneWidth || c.width || 'minmax(40px, 1fr)').join(' ') || '0px');
      const head = list ? `<div class="fv-head" aria-hidden="true"><span>Name</span>${columns.map((c) => `<span>${fvEsc(c.label)}</span>`).join('')}</div>` : '';
      const body = items.length
        ? items
            .map((it) => {
              const cls = ['fv-item', ...(it.cls || []).filter(Boolean)];
              if (it.selected) cls.push('selected');
              const attrs = Object.entries(it.attrs || {})
                .map(([k, v]) => ` ${k}="${fvEsc(v)}"`)
                .join('');
              const cells = list ? (it.cells || []).map((c) => `<span class="fv-cell">${c ?? ''}</span>`).join('') : '';
              return `<div class="${cls.join(' ')}"${attrs} tabindex="0" role="option" aria-selected="${!!it.selected}"${it.title ? ` title="${fvEsc(it.title)}"` : ''}${it.label ? ` aria-label="${fvEsc(it.label)}"` : ''}><span class="fv-main"><span class="fv-icon">${it.icon || ''}</span><span class="fv-name">${fvEsc(it.name)}</span></span>${cells}</div>`;
            })
            .join('')
        : `<p class="fv-empty">${fvEsc(empty)}</p>`;
      el.innerHTML = head + body;
      syncSwitch();
    }

    syncSwitch();
    return { render, set, mode: () => mode };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.KG = {
    os,
    pick,
    workArea,
    prompt,
    path,
    makeWindow,
    fileView,
    settings: () => ({ ...settings }),
    set,
    openSettings: () => openModal('settings'),
    openSignup: () => openModal('signup'),
    onChange: (fn) => listeners.push(fn),
  };
})();

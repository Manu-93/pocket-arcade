/* Shared helpers: persistent storage (localStorage), stars, toast, service worker. */
window.PA_VERSION = 'v16';

/* Version marker: appended to the hub footer, or a subtle fixed chip on pages
 * without one — so it's always visible which build is running. Keep in sync
 * with the CACHE string in sw.js (bump both on every deploy). */
(function () {
  function renderVersion() {
    var f = document.querySelector('footer');
    if (f) {
      if (f.textContent.indexOf(PA_VERSION) < 0) {
        f.textContent = f.textContent.replace(/\s*·\s*v\d+\S*\s*$/, '') + ' · ' + PA_VERSION;
      }
      return;
    }
    if (!document.querySelector('.pa-version')) {
      var el = document.createElement('div');
      el.className = 'pa-version';
      el.textContent = PA_VERSION;
      document.body.appendChild(el);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderVersion);
  else renderVersion();
})();

window.Store = {
  get: function (key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem('pa:' + key));
      return (v === null || v === undefined) ? fallback : v;
    } catch (e) { return fallback; }
  },
  set: function (key, value) {
    try { localStorage.setItem('pa:' + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }
};

window.starsHtml = function (n, total) {
  total = total || 3;
  var out = '';
  for (var i = 0; i < total; i++) out += '<span class="' + (i < n ? 'on' : 'off') + '">★</span>';
  return out;
};

window.showToast = function (msg, ms) {
  var el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 1600);
};

(function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  var path = location.pathname.indexOf('/games/') !== -1 ? '../sw.js' : 'sw.js';
  window.addEventListener('load', function () {
    // updateViaCache:'none' — reg.update() must revalidate sw.js over the
    // network, never serve it from the browser HTTP cache (GH Pages sends
    // max-age=600, which would delay/deny update checks for 10+ minutes).
    navigator.serviceWorker.register(path, { updateViaCache: 'none' }).catch(function () { /* offline-first still works */ });
  });
})();

/* Update checker: the page verifies it is running the LATEST build itself —
   it fetches the deployed sw.js with cache:'no-store' + a unique query, which
   bypasses BOTH the browser HTTP cache and the SW cache. When a newer version
   is out: install it (reg.update()), wait for the new SW to activate, then
   auto-reload. Runs on load, on foreground return, on focus, on bfcache
   resume, and every 5 min — installed apps update themselves, no cache
   clearing or manual restarts needed. The version source is the CACHE string
   in sw.js, so the deploy rule stays: bump sw.js CACHE + PA_VERSION together. */
(function updateChecker() {
  if (!('serviceWorker' in navigator)) return;
  var hadController = !!navigator.serviceWorker.controller;
  var checking = false, reloading = false;
  var attempts = {}; // remote version -> reload attempts this session (loop guard)
  var SW_PATH = location.pathname.indexOf('/games/') !== -1 ? '../sw.js' : 'sw.js';

  function verNum(v) { var m = /v(\d+)/.exec(v || ''); return m ? +m[1] : 0; }
  function localNum() { return verNum(window.PA_VERSION); }

  function reloadNow() {
    if (reloading) return;
    reloading = true;
    showToast('✨ New version — updating…');
    setTimeout(function () { location.reload(); }, 1200);
  }

  function applyUpdate(remote) {
    if (reloading) return;
    var n = attempts[remote] || 0;
    if (n >= 3) return; // pathological case: stop retrying this session
    attempts[remote] = n + 1;
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg) reg.update(); // new sw.js has skipWaiting -> activates on install
      var waited = 0;
      (function poll() {
        var busy = reg && (reg.installing || reg.waiting);
        if (!busy || waited >= 10000) { reloadNow(); return; } // SW settled (or timeout)
        waited += 500;
        setTimeout(poll, 500);
      })();
    }).catch(reloadNow);
  }

  function check() {
    if (checking || reloading || document.hidden) return; // hidden: retry on foreground
    checking = true;
    fetch(SW_PATH + '?_upd=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (txt) {
        var m = /pocket-arcade-v(\d+)/.exec(txt);
        var remote = m ? +m[1] : 0;
        checking = false;
        if (remote > localNum()) applyUpdate(remote);
      })
      .catch(function () { checking = false; }); // offline: nothing to update to
  }

  // Backstop: if a new SW takes control while this page is open (mid-session
  // deploy), refresh too. First-ever install is skipped — that page is fresh.
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (hadController) reloadNow();
  });

  window.addEventListener('load', function () { setTimeout(check, 3000); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') setTimeout(check, 500);
  });
  window.addEventListener('focus', function () { setTimeout(check, 500); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) setTimeout(check, 500); });
  setInterval(check, 5 * 60 * 1000);
})();

/* In-game menu: ☰ button appended to every game's topbar -> level select,
 * restart, reset progress/best, back to hub. Keep GAMES in sync when adding
 * a game (key = the localStorage key that game's script reads/writes). */
(function () {
  var GAMES = {
    'parking-jam': { key: 'parking', levels: true },
    'bus-out': { key: 'busout', levels: true },
    'lights-out': { key: 'lights', levels: true },
    '2048': { key: 'g2048', levels: false }
  };
  var match = location.pathname.match(/games\/([\w-]+)\.html/);
  var cfg = match && GAMES[match[1]];
  if (!cfg) return;

  var overlay = null;

  function build() {
    var cur = cfg.levels ? (Store.get(cfg.key, { level: 1 }).level || 1) : 0;
    overlay = document.createElement('div');
    overlay.className = 'menu-overlay';
    var html = '<div class="menu-panel"><div class="menu-head"><h3>Menu</h3>' +
      '<button class="menu-x" aria-label="Close">✕</button></div>';
    if (cfg.levels) {
      var shown = Math.max(cur + 5, 10);
      html += '<div class="menu-sec">Levels</div><div class="menu-grid">';
      for (var i = 1; i <= shown; i++) {
        html += i <= cur
          ? '<button class="lvl' + (i === cur ? ' cur' : '') + '" data-lvl="' + i + '">' + i + '</button>'
          : '<button class="lvl locked" data-lvl="' + i + '">🔒</button>';
      }
      html += '</div>';
    }
    html += '<div class="menu-sec">Options</div><div class="menu-actions">' +
      '<button class="btn" data-act="settings">⚙️ Settings</button>' +
      '<button class="btn" data-act="restart">' + (cfg.levels ? '⟲ Restart level' : '↻ New board') + '</button>' +
      '<button class="btn" data-act="reset">🗑 Reset ' + (cfg.levels ? 'progress' : 'best score') + '</button>' +
      '<a class="btn" href="../index.html">← Back to hub</a></div></div>';
    overlay.innerHTML = html;
    document.body.appendChild(overlay);

    overlay.querySelector('.menu-x').addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    var grid = overlay.querySelector('.menu-grid');
    if (grid) grid.addEventListener('click', function (e) {
      var b = e.target.closest('.lvl');
      if (!b) return;
      var n = +b.getAttribute('data-lvl');
      if (b.classList.contains('locked')) { showToast('Finish level ' + cur + ' to unlock'); return; }
      if (n === cur) { close(); return; }
      Store.set(cfg.key, { level: n });
      location.reload();
    });
    overlay.querySelector('[data-act="settings"]').addEventListener('click', function () {
      close(); PA.openSettings();
    });
    overlay.querySelector('[data-act="restart"]').addEventListener('click', function () { location.reload(); });
    overlay.querySelector('[data-act="reset"]').addEventListener('click', function () {
      if (confirm(cfg.levels ? 'Reset all progress for this game?' : 'Reset your best score?')) {
        try { localStorage.removeItem('pa:' + cfg.key); } catch (e) { /* private mode */ }
        location.reload();
      }
    });
  }

  function open() { if (!overlay) build(); overlay.classList.add('show'); }
  function close() { if (overlay) overlay.classList.remove('show'); }
  window.PAMenu = { open: open, close: close };

  document.addEventListener('DOMContentLoaded', function () {
    var bar = document.querySelector('.topbar');
    if (!bar) return;
    var btn = document.createElement('button');
    btn.className = 'menu-btn';
    btn.setAttribute('aria-label', 'Menu');
    btn.textContent = '☰';
    bar.appendChild(btn);
    btn.addEventListener('click', open);
  });
})();
/* Settings: haptics, reduced motion, colorblind markers. Stored per device;
 * applied to <html> data attributes so CSS can react on every page. */
(function settings() {
  var DEFAULTS = { haptics: true, motion: false, cb: false };
  function get() {
    var s = {};
    for (var k in DEFAULTS) s[k] = DEFAULTS[k];
    var saved = Store.get('settings', null) || {};
    for (var k2 in DEFAULTS) if (typeof saved[k2] === 'boolean') s[k2] = saved[k2];
    return s;
  }
  function apply(s) {
    var r = document.documentElement;
    r.setAttribute('data-motion', s.motion ? 'reduced' : 'full');
    r.setAttribute('data-cb', s.cb ? 'on' : 'off');
  }
  function set(patch) {
    var s = get();
    for (var k in patch) if (k in s) s[k] = !!patch[k];
    Store.set('settings', s);
    apply(s);
    return s;
  }
  /* Haptic feedback — no-op on iOS (no navigator.vibrate) or when disabled. */
  function buzz(pattern) {
    if (!get().haptics || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch (e) { /* unsupported */ }
  }
  apply(get());
  /* Shared settings modal — used by the hub button and every game menu.
   * Builds the panel on demand so it exists on all pages. */
  function openSettings() {
    var ov = document.getElementById('set-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'set-overlay';
      ov.className = 'set-overlay';
      ov.hidden = true;
      ov.innerHTML =
        '<div class="set-panel" role="dialog" aria-label="Settings">' +
        '<div class="set-head"><h3>⚙️ Settings</h3><button class="menu-x" id="set-x" aria-label="Close">✕</button></div>' +
        '<label class="set-row"><span>📳 Haptics (vibration)</span><input type="checkbox" id="set-haptics"></label>' +
        '<label class="set-row"><span>🐢 Reduce motion</span><input type="checkbox" id="set-motion"></label>' +
        '<label class="set-row"><span>🎨 Colorblind markers</span><input type="checkbox" id="set-cb"></label>' +
        '<p class="set-note">Applies to every game on this device. Haptics need Android — iPhones don\'t vibrate for web pages.</p>' +
        '</div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target === ov) ov.hidden = true; });
      ov.querySelector('#set-x').addEventListener('click', function () { ov.hidden = true; });
      [['set-haptics', 'haptics'], ['set-motion', 'motion'], ['set-cb', 'cb']].forEach(function (p) {
        ov.querySelector('#' + p[0]).addEventListener('change', function (e) {
          var patch = {}; patch[p[1]] = e.target.checked;
          set(patch);
          if (p[1] === 'haptics' && e.target.checked) buzz(30); // feedback that it works
        });
      });
    }
    var s = get();
    ov.querySelector('#set-haptics').checked = s.haptics;
    ov.querySelector('#set-motion').checked = s.motion;
    ov.querySelector('#set-cb').checked = s.cb;
    ov.hidden = false;
  }
  window.PA = window.PA || {};
  PA.getSettings = get;
  PA.setSettings = set;
  PA.buzz = buzz;
  PA.openSettings = openSettings;
})();
/* Daily-challenge helpers + local session analytics boot. */
(function dailyAndMetrics() {
  function dateKey(offsetDays) {
    return new Date(Date.now() - (offsetDays || 0) * 864e5).toISOString().slice(0, 10);
  }
  /* deterministic PRNG (same seed => same sequence) for daily puzzles */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* deterministic seed per game per day (Wordle-style shared puzzle) */
  function dailySeed(game) {
    var s = dateKey() + '|' + game;
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  function dailyDone() { return Store.get('m.daily.' + dateKey(), {}); }
  /* ISO week key for the weekly City Cup (city-logic.js loads before this) */
  function weekKey() { return window.CITY ? CITY.weekKey() : dateKey().slice(0, 7); }
  function weekDone() { return Store.get('m.week.' + weekKey(), {}); }
  function dailyMark(game, stars) {
    var d = dailyDone();
    var isNew = !d[game];
    d[game] = stars || 1;
    Store.set('m.daily.' + dateKey(), d);
    /* One-shot flag for meta progression (js/meta.js): the first completion
     * of each game's daily today always drops a surprise chest. Consumed by
     * the next PA.meta.onWin for this game, so repeat wins don't re-trigger. */
    if (isNew) Store.set('m.newDaily.' + dateKey(), game);
    /* Full house: all four dailies done in one day */
    if (window.Badges && d.parking && d.busout && d.g2048 && d.lights) {
      var b = Badges.grant('all-daily');
      if (b) setTimeout(function () { showToast('🏅 Badge: ' + b.name + ' — ' + b.desc); }, 900);
    }
    /* Weekly City Cup: all four dailies done in one ISO week */
    var w = weekDone();
    w[game] = stars || 1;
    Store.set('m.week.' + weekKey(), w);
    if (window.Badges && window.CITY && CITY.cupComplete(w)) {
      var cb = Badges.grant('city-cup');
      if (cb) setTimeout(function () {
        showToast('🏆 ' + cb.name + ' earned — all 4 dailies this week!');
        if (window.PA && PA.celebrate) PA.celebrate();
      }, 1200);
    }
  }
  function dailyIsDone(game) { return !!dailyDone()[game]; }

  /* Shared post-win hook for every game: records the win, checks badges and
   * toasts anything freshly earned. `stars` optional (for star badges). */
  function afterWin(game, stars) {
    if (window.Metrics) Metrics.ev(game, 'win');
    if (window.Badges) {
      var fresh = [];
      try { fresh = Badges.check(); } catch (e) { fresh = []; }
      fresh.forEach(function (b, i) {
        setTimeout(function () { showToast('🏅 Badge unlocked: ' + b.name + ' — ' + b.desc); }, 700 + i * 1500);
      });
    }
    if (stars && game === 'lights' && stars === 3) {
      var st = Store.get('m.stats', {});
      var g = st.lights || (st.lights = { plays: 0, wins: 0, nears: 0 });
      g.perfect3 = (g.perfect3 || 0) + 1;
      Store.set('m.stats', st);
    }
    /* Meta progression (season XP, chests, lucky day, milestones) — loaded
     * after common.js on every page; never let it break the win flow. */
    if (window.PA && PA.meta) {
      try { PA.meta.onWin(game, stars); } catch (e) { /* non-fatal */ }
    }
  }

  window.PA = window.PA || {};
  window.PA.dateKey = dateKey;
  window.PA.dailySeed = dailySeed;
  window.PA.dailyDone = dailyDone;
  window.PA.dailyMark = dailyMark;
  window.PA.dailyIsDone = dailyIsDone;
  window.PA.afterWin = afterWin;
  window.PA.mulberry32 = mulberry32;
  window.PA.weekKey = weekKey;
  window.PA.weekDone = weekDone;

  /* every page load = one session; record it + quietly refresh badges */
  function boot() {
    if (window.Metrics) Metrics.boot();
    if (window.Badges) { try { Badges.check(); } catch (e) { /* non-fatal */ } }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* Shared helpers: persistent storage (localStorage), stars, toast, service worker. */
window.PA_VERSION = 'v9';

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

window.showToast = function (msg) {
  var el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.classList.remove('show'); }, 1600);
};

(function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  var path = location.pathname.indexOf('/games/') !== -1 ? '../sw.js' : 'sw.js';
  window.addEventListener('load', function () {
    navigator.serviceWorker.register(path).catch(function () { /* offline-first still works */ });
  });
})();

/* Update checker: when a new version ships, tell the user and force-refresh.
   reg.update() bypasses the HTTP cache, so installed apps pick up updates
   on open / when they come to the foreground / every 10 min while open. */
(function updateChecker() {
  if (!('serviceWorker' in navigator)) return;
  var hadController = !!navigator.serviceWorker.controller;
  var reloading = false;

  function reloadNow() {
    if (reloading) return;
    reloading = true;
    location.reload();
  }

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController) return; // first install — this page is already fresh
    var el = document.createElement('div');
    el.className = 'toast show';
    el.style.pointerEvents = 'auto'; // tappable: force refresh right now
    el.textContent = '✨ New version available — tap to update';
    document.body.appendChild(el);
    el.onclick = reloadNow;
    setTimeout(reloadNow, 2500); // auto-apply even if the user doesn't tap
  });

  function checkForUpdate() {
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg) reg.update();
    }).catch(function () { /* offline or no registration yet */ });
  }

  window.addEventListener('load', function () { setTimeout(checkForUpdate, 3000); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') checkForUpdate();
  });
  setInterval(checkForUpdate, 10 * 60 * 1000);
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
/* Shared helpers: persistent storage (localStorage), stars, toast, service worker. */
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
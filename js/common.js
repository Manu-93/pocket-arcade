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
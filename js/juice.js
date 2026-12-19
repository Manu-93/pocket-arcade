/* Pocket Arcade — shared "juice": level banner, confetti, floating text,
 * re-triggerable pops. All effects are one-shot DOM/CSS animations that
 * clean themselves up, and every particle effect respects
 * prefers-reduced-motion (PA.reduced => particles are skipped).
 * Load AFTER common.js; PA is created by common.js. */
(function () {
  'use strict';
  var PA = window.PA = window.PA || {};

  PA.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* Big level banner: slides in from the top, holds, slides out.
   * hold = ms before it starts leaving (default 950). */
  PA.banner = function (text, hold) {
    if (!text) return;
    hold = hold || 950;
    var old = document.querySelector('.pa-banner');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'pa-banner';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, hold);
    setTimeout(function () { el.remove(); }, hold + 450);
  };

  /* Confetti burst at viewport coords (x, y) in px. Optional palette array
   * overrides COLORS (used by the heart-confetti cosmetic). */
  var COLORS = ['#ff6b6b', '#ffb84d', '#4ecdc4', '#a78bfa', '#ffe66d', '#6ee7de', '#ff9ff3'];
  PA.confetti = function (x, y, n, palette) {
    if (PA.reduced) return;
    n = n || 46;
    var pal = (palette && palette.length) ? palette : COLORS;
    var frag = document.createDocumentFragment();
    var pieces = [];
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i');
      p.className = 'confetti';
      var ang = Math.random() * Math.PI * 2;
      var dist = 70 + Math.random() * 170;
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      p.style.background = pal[i % pal.length];
      if (i % 3 === 0) { p.style.width = '6px'; p.style.height = '6px'; p.style.borderRadius = '50%'; }
      p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(0) + 'px');
      p.style.setProperty('--dy', (Math.sin(ang) * dist * 0.7 - 60).toFixed(0) + 'px');
      p.style.setProperty('--rot', (Math.random() * 760 - 380).toFixed(0) + 'deg');
      p.style.animationDelay = Math.round(Math.random() * 90) + 'ms';
      frag.appendChild(p);
      pieces.push(p);
    }
    document.body.appendChild(frag);
    setTimeout(function () {
      for (var j = 0; j < pieces.length; j++) pieces[j].remove();
    }, 1700);
  };

  /* Win celebration: confetti at top-center of the viewport. */
  PA.celebrate = function () {
    PA.confetti(window.innerWidth / 2, window.innerHeight * 0.32, 52);
  };

  /* Floating text (e.g. "+16") at viewport coords, rises and fades. */
  PA.floatText = function (x, y, text) {
    if (PA.reduced) return;
    var el = document.createElement('div');
    el.className = 'pa-float';
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 950);
  };

  /* Re-triggerable pop on any element (HUD values, counters, scoreboxes). */
  PA.popEl = function (el) {
    if (!el || PA.reduced) return;
    el.classList.remove('pop-once');
    void el.offsetWidth;
    el.classList.add('pop-once');
  };
})();
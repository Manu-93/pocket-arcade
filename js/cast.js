/* Pocket Arcade — The Cast 🎭
 * Colorful hand-drawn SVG characters, one per game district.
 * Pure inline SVG + CSS animation: no images, no network, works offline.
 * Cast.svg(game, cls) -> inline svg string; Cast.mount(el, game) fills el.
 * Browser-only. */
(function () {
  'use strict';

  function wrap(inner, cls) {
    return '<svg class="cast ' + (cls || '') + '" viewBox="0 0 120 120" role="img" aria-hidden="true">' + inner + '</svg>';
  }

  /* shared face: two blinking eyes + smile, centered at (cx, cy) */
  function face(cx, cy, s, eyeDx) {
    s = s || 1; eyeDx = eyeDx || 12;
    return (
      '<g class="blink" style="transform-origin:' + cx + 'px ' + cy + 'px">' +
      '<circle cx="' + (cx - eyeDx * s) + '" cy="' + cy + '" r="' + 6.5 * s + '" fill="#fff"/>' +
      '<circle cx="' + (cx + eyeDx * s) + '" cy="' + cy + '" r="' + 6.5 * s + '" fill="#fff"/>' +
      '<circle cx="' + (cx - eyeDx * s + 1.5 * s) + '" cy="' + (cy + 1 * s) + '" r="' + 3 * s + '" fill="#26243e"/>' +
      '<circle cx="' + (cx + eyeDx * s + 1.5 * s) + '" cy="' + (cy + 1 * s) + '" r="' + 3 * s + '" fill="#26243e"/>' +
      '</g>' +
      '<path d="M ' + (cx - 8 * s) + ' ' + (cy + 10 * s) + ' q ' + (8 * s) + ' ' + (7 * s) + ' 0 0" stroke="#26243e" stroke-width="' + (2.6 * s) + '" fill="none" stroke-linecap="round"/>'
    );
  }

  var CAST = {
    /* Rosa — the pink depot bus (bus-out) */
    busout: function () {
      return wrap(
        '<g class="bob">' +
        '<rect x="18" y="34" width="84" height="52" rx="14" fill="#ff6b9d" stroke="#26243e" stroke-width="3"/>' +
        '<rect x="18" y="52" width="84" height="10" fill="#ffd93d" stroke="#26243e" stroke-width="2"/>' +
        '<rect x="26" y="40" width="20" height="14" rx="4" fill="#bfe9ff" stroke="#26243e" stroke-width="2"/>' +
        '<rect x="74" y="40" width="20" height="14" rx="4" fill="#bfe9ff" stroke="#26243e" stroke-width="2"/>' +
        face(60, 46, 0.9, 10) +
        '<circle cx="38" cy="90" r="10" fill="#26243e"/><circle cx="38" cy="90" r="4" fill="#ffd93d"/>' +
        '<circle cx="82" cy="90" r="10" fill="#26243e"/><circle cx="82" cy="90" r="4" fill="#ffd93d"/>' +
        '<path d="M102 60 q8 4 0 8" stroke="#ff6b9d" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '</g>'
      );
    },
    /* Dash — the blue plaza car (parking-jam) */
    parking: function () {
      return wrap(
        '<g class="bob">' +
        '<path d="M14 62 q2 -14 16 -16 l8 -12 q4 -6 12 -6 h20 q8 0 12 6 l8 12 q14 2 16 16 l0 12 q0 6 -6 6 h-80 q-6 0 -6 -6 z" fill="#4d96ff" stroke="#26243e" stroke-width="3"/>' +
        '<rect x="42" y="34" width="16" height="12" rx="3" fill="#bfe9ff" stroke="#26243e" stroke-width="2"/>' +
        '<rect x="62" y="34" width="16" height="12" rx="3" fill="#bfe9ff" stroke="#26243e" stroke-width="2"/>' +
        face(60, 62, 0.95, 12) +
        '<circle cx="36" cy="86" r="10" fill="#26243e"/><circle cx="36" cy="86" r="4" fill="#ffd93d"/>' +
        '<circle cx="84" cy="86" r="10" fill="#26243e"/><circle cx="84" cy="86" r="4" fill="#ffd93d"/>' +
        '<path d="M8 58 h-6 M10 66 h-8 M8 74 h-6" stroke="#4d96ff" stroke-width="3" stroke-linecap="round" class="zoom"/>' +
        '</g>'
      );
    },
    /* Lumi — the glowing hotel bulb (lights-out) */
    lights: function () {
      return wrap(
        '<g class="bob">' +
        '<g class="rays" stroke="#ffd93d" stroke-width="4" stroke-linecap="round">' +
        '<path d="M60 8 v10 M28 20 l7 7 M92 20 l-7 7 M14 52 h10 M96 52 h10"/>' +
        '</g>' +
        '<circle cx="60" cy="56" r="30" fill="#fff3b0" stroke="#26243e" stroke-width="3"/>' +
        '<circle cx="60" cy="56" r="30" fill="#ffd93d" opacity="0.45"/>' +
        face(60, 54, 1, 11) +
        '<rect x="48" y="86" width="24" height="8" rx="3" fill="#9aa1c9" stroke="#26243e" stroke-width="2"/>' +
        '<rect x="50" y="96" width="20" height="8" rx="3" fill="#9aa1c9" stroke="#26243e" stroke-width="2"/>' +
        '<path d="M54 86 v-8 M66 86 v-8" stroke="#26243e" stroke-width="2"/>' +
        '</g>'
      );
    },
    /* Numby — the city-grid number cube (2048) */
    g2048: function () {
      return wrap(
        '<g class="bob">' +
        '<rect x="22" y="26" width="76" height="76" rx="16" fill="#6bcb77" stroke="#26243e" stroke-width="3"/>' +
        '<rect x="22" y="26" width="76" height="24" rx="12" fill="#8fe39a" opacity="0.7"/>' +
        face(60, 62, 1.1, 14) +
        '<text x="60" y="100" text-anchor="middle" font-size="13" font-weight="900" fill="#26243e" font-family="sans-serif">2048</text>' +
        '<circle cx="16" cy="30" r="4" fill="#ffd93d" class="spark"/><circle cx="104" cy="24" r="3" fill="#ff6b9d" class="spark s2"/>' +
        '</g>'
      );
    }
  };

  var LINES = {
    busout: ['Rosa: "Every rider home — you\'re a natural, dispatcher!" 🚌', 'Rosa: "The depot sings when you work it." ✨', 'Rosa: "High five through the windshield!" 🙌'],
    parking: ['Dash: "Smooth moves! The plaza salutes you." 🚗', 'Dash: "Not a scratch — impressive!" 💯', 'Dash: "Race you to the exit? …you win." 🏁'],
    lights: ['Lumi: "Every light out — the hotel sleeps on you." 💡', 'Lumi: "Darkness is just light taking a nap." 🌙', 'Lumi: "You glow different, hero." ✨'],
    g2048: ['Numby: "Merge on! The grid loves you." 🔢', 'Numby: "Bigger numbers, bigger dreams." 💪', 'Numby: "You + numbers = unstoppable." ⚡']
  };

  function line(game) {
    var l = LINES[game];
    if (!l) return '';
    var n = Math.floor(Math.random() * l.length);
    return l[n];
  }

  function svg(game, cls) {
    var f = CAST[game];
    return f ? f() : '';
  }

  function mount(el, game, cls) {
    if (!el) return;
    el.innerHTML = svg(game, cls);
  }

  var NEAR = {
    busout: 'Rosa: "One rider short of home… run it back!" 🥹',
    lights: 'Lumi: "Two lights from sleep — one more try!" 🌗',
    g2048: 'Numby: "So close to the big one — rematch!" 🔥'
  };

  /* Ready-made overlay row: character + speech line. kind: 'win' | 'near' */
  function row(game, kind) {
    var s = svg(game);
    if (!s) return '';
    var txt = kind === 'near' ? NEAR[game] : line(game);
    return '<div class="cast-row">' + s + '<span class="cast-say">' + (txt || '') + '</span></div>';
  }

  window.Cast = { svg: svg, mount: mount, line: line, row: row };
})();
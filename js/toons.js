/* Sunny City Toons — animated cartoon story scenes.
 * Pure CSS/DOM animation (no canvas, no libraries) so the PWA stays tiny
 * and fully offline. Each scene is a looping tableau; the player walks
 * through them with ◂ ▸ or taps. Optional narration audio is played by
 * the caller (Toons.play only renders + advances).
 * Loaded on the hub + all game pages (after story.js). */
(function () {
  'use strict';

  /* ---------- scene builders ---------- */
  /* Every builder returns { title, caption, html } — html is placed inside
   * a .toon-stage (position:relative, overflow:hidden). All sizing uses %
   * or em so scenes scale with the stage box. Animations live in toons.css. */

  function cityScene() {
    return {
      key: 'city',
      title: 'Welcome to Sunny City 🌇',
      caption: 'Four places need a hero — and the hero is you.',
      html:
        '<div class="ts-sun"></div>' +
        '<div class="ts-cloud ts-c1">☁️</div><div class="ts-cloud ts-c2">☁️</div>' +
        '<div class="ts-skyline">' +
        '<div class="ts-bld ts-b1"></div><div class="ts-bld ts-b2"></div>' +
        '<div class="ts-bld ts-b3"></div><div class="ts-bld ts-b4"></div>' +
        '<div class="ts-bld ts-b5"></div>' +
        '</div>' +
        '<div class="ts-districts">' +
        '<span class="ts-d ts-d1">🚗</span><span class="ts-d ts-d2">🚌</span>' +
        '<span class="ts-d ts-d3">🔢</span><span class="ts-d ts-d4">💡</span>' +
        '</div>'
    };
  }

  function busScene() {
    return {
      key: 'bus',
      title: 'Sunny City Transit 🚌',
      caption: 'The depot is jammed! Free buses in the right order and get every rider home.',
      html:
        '<div class="ts-road"></div>' +
        '<div class="ts-bus ts-busA"><span class="ts-wheel ts-w1"></span><span class="ts-wheel ts-w2"></span><span class="ts-buswin"></span></div>' +
        '<div class="ts-bus ts-busB"><span class="ts-wheel ts-w1"></span><span class="ts-wheel ts-w2"></span><span class="ts-buswin"></span></div>' +
        '<div class="ts-bus ts-busC ts-escape"><span class="ts-wheel ts-w1"></span><span class="ts-wheel ts-w2"></span><span class="ts-buswin"></span></div>' +
        '<div class="ts-pax ts-paxA">🧍</div><div class="ts-pax ts-paxB">🧍‍♀️</div><div class="ts-pax ts-paxC">🧍‍♂️</div>' +
        '<div class="ts-honk ts-honkA">💢</div><div class="ts-honk ts-honkB">💢</div>'
    };
  }

  function parkScene() {
    return {
      key: 'park',
      title: 'Downtown Plaza 🚗',
      caption: 'Find cars with a clear lane and tap them out — no shoving, no reversing!',
      html:
        '<div class="ts-lot">' +
        '<div class="ts-stall ts-s1"></div><div class="ts-stall ts-s2"></div><div class="ts-stall ts-s3"></div>' +
        '</div>' +
        '<div class="ts-tcar ts-tc1"><span class="ts-tw ts-tw1"></span><span class="ts-tw ts-tw2"></span></div>' +
        '<div class="ts-tcar ts-tc2 ts-freecar"><span class="ts-tw ts-tw1"></span><span class="ts-tw ts-tw2"></span></div>' +
        '<div class="ts-tcar ts-tc3"><span class="ts-tw ts-tw1"></span><span class="ts-tw ts-tw2"></span></div>' +
        '<div class="ts-finger">👆</div>' +
        '<div class="ts-exit">➡️</div>'
    };
  }

  function gridScene() {
    return {
      key: 'grid',
      title: 'The City Grid 🔢',
      caption: 'Slide matching numbers together — bigger numbers power the whole city!',
      html:
        '<div class="ts-board">' +
        '<div class="ts-cell"></div><div class="ts-cell"></div><div class="ts-cell"></div><div class="ts-cell"></div>' +
        '</div>' +
        '<div class="ts-tile ts-tileA">2</div>' +
        '<div class="ts-tile ts-tileB">2</div>' +
        '<div class="ts-tile ts-tileM">4</div>' +
        '<div class="ts-spark">✨</div>'
    };
  }

  function hotelScene() {
    return {
      key: 'hotel',
      title: 'The Grand Hotel 💡',
      caption: 'A storm knocked the power out. Flip every light OFF before the city sleeps!',
      html:
        '<div class="ts-hotel">' +
        '<div class="ts-win ts-wi1"></div><div class="ts-win ts-wi2"></div><div class="ts-win ts-wi3"></div>' +
        '<div class="ts-win ts-wi4"></div><div class="ts-win ts-wi5"></div><div class="ts-win ts-wi6"></div>' +
        '</div>' +
        '<div class="ts-storm">⛈️</div>' +
        '<div class="ts-bolt">⚡</div>' +
        '<div class="ts-moon">🌙</div>' +
        '<div class="ts-zzz">💤</div>'
    };
  }

  function finaleScene() {
    return {
      key: 'finale',
      title: 'You did it! 🌟',
      caption: 'Sunny City gleams tonight. Thank you, hero.',
      html:
        '<div class="ts-sun"></div>' +
        '<div class="ts-skyline ts-skyline-lit">' +
        '<div class="ts-bld ts-b1"></div><div class="ts-bld ts-b2"></div>' +
        '<div class="ts-bld ts-b3"></div><div class="ts-bld ts-b4"></div>' +
        '<div class="ts-bld ts-b5"></div>' +
        '</div>' +
        '<div class="ts-confetti ts-cf1">🎉</div><div class="ts-confetti ts-cf2">✨</div>' +
        '<div class="ts-confetti ts-cf3">🎊</div><div class="ts-confetti ts-cf4">⭐</div>' +
        '<div class="ts-hero">🦸</div>'
    };
  }

  var SCENES = [cityScene, busScene, parkScene, gridScene, hotelScene, finaleScene];

  /* Mini scenes for the per-game intro cards (keyed by story game id). */
  var MINIS = { busout: busScene, parking: parkScene, g2048: gridScene, lights: hotelScene };

  /* ---------- stage fitting ---------- */
  /* Scenes are authored on a 320x200 design grid; JS scales the whole
   * stage to fit its container (works on every browser, no container
   * queries needed). */
  var DW = 320, DH = 200;
  function fit(stage) {
    var wrap = stage.parentNode;
    var w = wrap.clientWidth || DW;
    var s = Math.min(w / DW, 1.4);
    stage.style.transform = 'scale(' + s + ')';
    wrap.style.height = (DH * s) + 'px';
  }
  function fitAll(root) {
    var stages = (root || document).querySelectorAll('.toon-stage');
    for (var i = 0; i < stages.length; i++) fit(stages[i]);
  }
  window.addEventListener('resize', function () { fitAll(); });

  function stageHTML(scene) {
    return '<div class="toon-stage-wrap"><div class="toon-stage scene-' + scene.key + '">' + scene.html + '</div></div>';
  }

  /* ---------- player ---------- */
  var player = null, idx = 0, cb = null;

  function ensurePlayer() {
    if (player) return player;
    player = document.createElement('div');
    player.className = 'overlay toon-overlay';
    player.id = 'toon-player';
    player.innerHTML =
      '<div class="panel toon-panel">' +
      '<div class="toon-head"><span id="toon-title"></span>' +
      '<span><button class="toon-snd" id="toon-snd" aria-label="Sound on/off">🔊</button>' +
      '<button class="toon-x" id="toon-x" aria-label="Close">✕</button></span></div>' +
      '<div id="toon-scene"></div>' +
      '<div class="toon-caption" id="toon-caption"></div>' +
      '<div class="toon-dots" id="toon-dots"></div>' +
      '<div class="toon-controls">' +
      '<button class="btn" id="toon-prev">◂ Back</button>' +
      '<button class="btn primary" id="toon-next">Next ▸</button>' +
      '</div></div>';
    document.body.appendChild(player);
    player.querySelector('#toon-x').addEventListener('click', close);
    player.querySelector('#toon-snd').addEventListener('click', function () {
      if (window.ToonAudio) { window.ToonAudio.toggle(); syncSnd(); }
    });
    player.querySelector('#toon-prev').addEventListener('click', function () { go(idx - 1); });
    player.querySelector('#toon-next').addEventListener('click', function () {
      if (idx >= SCENES.length - 1) { close(); } else { go(idx + 1); }
    });
    player.addEventListener('click', function (e) { if (e.target === player) close(); });
    return player;
  }

  function renderDots() {
    var dots = player.querySelector('#toon-dots');
    dots.innerHTML = '';
    for (var i = 0; i < SCENES.length; i++) {
      var d = document.createElement('span');
      d.className = 'toon-dot' + (i === idx ? ' on' : '');
      dots.appendChild(d);
    }
  }

  function syncSnd() {
    var b = player.querySelector('#toon-snd');
    if (b && window.ToonAudio) b.textContent = window.ToonAudio.muted ? '🔇' : '🔊';
  }

  function go(i) {
    idx = Math.max(0, Math.min(SCENES.length - 1, i));
    var sc = SCENES[idx]();
    player.querySelector('#toon-title').textContent = sc.title;
    player.querySelector('#toon-caption').textContent = sc.caption;
    player.querySelector('#toon-scene').innerHTML = stageHTML(sc);
    fit(player.querySelector('.toon-stage'));
    renderDots();
    player.querySelector('#toon-prev').disabled = idx === 0;
    player.querySelector('#toon-next').textContent = idx >= SCENES.length - 1 ? 'Play ▸' : 'Next ▸';
    /* restart caption pop */
    var cap = player.querySelector('.toon-caption');
    cap.classList.remove('pop'); void cap.offsetWidth; cap.classList.add('pop');
    syncSnd();
    if (window.ToonAudio) window.ToonAudio.play(idx);
  }

  function close() {
    if (!player) return;
    player.classList.remove('show');
    if (window.ToonAudio) window.ToonAudio.stop();
    var f = cb; cb = null;
    if (f) f();
  }

  /* ---------- public API ---------- */
  window.Toons = {
    /* Full story player. cb fires when closed/finished. */
    play: function (callback) {
      ensurePlayer();
      cb = callback || null;
      go(0);
      player.classList.add('show');
      var panel = player.querySelector('.toon-panel');
      panel.classList.remove('enter'); void panel.offsetWidth; panel.classList.add('enter');
    },
    /* Mini looping scene for intro cards. Returns HTML string ('' if none). */
    mini: function (gameKey) {
      var fn = MINIS[gameKey];
      if (!fn) return '';
      return stageHTML(fn());
    },
    /* Fit any freshly inserted .toon-stage (e.g. inside a story card). */
    fit: function (root) { fitAll(root); },
    count: function () { return SCENES.length; }
  };
})();
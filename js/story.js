/* Sunny City — the shared story universe of Pocket Arcade.
 * Every game is a district that needs fixing. This module owns:
 *   - Story.intro(game, cb)   full-screen intro card (first play / replay)
 *   - Story.beat(game, lvl)   milestone beat for a level win (shown once)
 *   - Story.scoreBeat(score)  2048 score-threshold beat (shown once)
 *   - Story.flavor(game)      rotating win flavor line
 * Beats/intros are marked seen in the Store, so they never repeat.
 * Browser-only (no node tests) — loaded after common.js on game pages + hub. */
(function () {
  'use strict';

  var CITY = {
    title: 'Welcome to Sunny City 🌇',
    text: 'Four places need you. The transit depot is in chaos, the downtown ' +
      'lot is packed wall-to-wall, the Grand Hotel went dark, and the city ' +
      'grid is running low on power. You are the one who can fix Sunny City — ' +
      'one puzzle at a time.'
  };

  var GAMES = {
    busout: {
      icon: '🚌',
      name: 'Sunny City Transit',
      intro: 'You are the new depot dispatcher. The morning rush has tied ' +
        'every bus up in the depot jam, and riders are lining up at the ' +
        'bays. Free buses in the right order, fill them with the right-colored ' +
        'riders, and get everyone home.',
      beats: {
        3: ['☀️ Shift one down.', 'The riders are already talking about you at the stop — “that dispatcher knows what they are doing.”'],
        7: ['🌉 The bridge cameras caught it.', 'Every bus left the depot on time. The morning rush officially belongs to you.'],
        12: ['🏆 Sunny City Transit earns five stars.', 'The mayor wants to hand you the keys to the whole fleet.'],
        20: ['👑 Legend of the depot.', 'Traffic parts when you walk up. The buses leave before you even call them.']
      },
      flavors: [
        'Everyone home. 🏠',
        'The depot clears — beautiful lines. ✨',
        'Right colors, right buses, right time. 🚌',
        'Not a single rider left waiting. 💛'
      ]
    },
    parking: {
      icon: '🚗',
      name: 'Downtown Plaza',
      intro: 'The Downtown Plaza lot is jam-packed and everyone is waiting ' +
        'to get out. Find the order that lets each car drive straight out — ' +
        'tap a car with a clear lane, no shoving, no reversing.',
      beats: {
        3: ['☕ Coffee at the plaza.', 'The café by the entrance has a new regular: you, watching every car slide out smooth.'],
        7: ['📰 “Miracle at the Plaza.”', 'The local paper runs it on page one. The lot has not been this clear in years.'],
        12: ['🅿️ An offer.', 'The plaza authority offers you the attendant headset. You accept.'],
        20: ['🌟 Clean sweep.', 'Every car out, every time. Downtown Plaza breathes easy now.']
      },
      flavors: [
        'Lot cleared — smooth driving. 🚗',
        'Every car accounted for. 🗝️',
        'The plaza is open again. ✨',
        'Not a single bumper tap. 💯'
      ]
    },
    lights: {
      icon: '💡',
      name: 'The Grand Hotel',
      intro: 'A storm knocked the power at the Grand Hotel and the room ' +
        'lights are flickering. Switch every light OFF — tapping one room ' +
        'flips its neighbors too. Sunny City sleeps easier with you on ' +
        'night shift.',
      beats: {
        3: ['🛎️ The night manager smiles.', '“He did it again,” whispers the front desk. The hotel sleeps soundly.'],
        7: ['🌙 Moonlight check.', 'You glance out the window — every light out, perfect dark.'],
        12: ['⭐ Morning reviews.', 'Five stars: “Best sleep in the city.” The guests never knew your name.'],
        20: ['🌌 Total blackout.', 'The Grand Hotel has never slept better. Neither has Sunny City.']
      },
      flavors: [
        'Lights out, city sleeps. 💤',
        'Every room dark. Perfect. 🌙',
        'The night shift approves. 🛎️',
        'Darkness, delivered on time. ✨'
      ]
    },
    g2048: {
      icon: '🔢',
      name: 'The City Grid',
      intro: 'Sunny City runs on number cells. Slide them together, merge ' +
        'matching pairs, and charge the city grid to 2048 before the ' +
        'blackout spreads.',
      beats: {}, // score-driven, see scoreBeats below
      scoreBeats: [
        [1000, '⚡ The grid hums.', 'Streetlights flicker back on across downtown.'],
        [5000, '🔋 Reserve power at 80%.', 'The tram lines are running again.'],
        [12000, '💡 Full block powered.', 'Even the Grand Hotel glows — you kept the whole block alive.'],
        [30000, '🌆 City of light.', 'The skyline is yours tonight. Sunny City gleams.']
      ],
      flavors: [
        'The grid holds steady. ⚡',
        'Merging like a pro. 🔢',
        'Power flowing through downtown. 🌇',
        'Numbers never looked this good. ✨'
      ]
    }
  };

  function seenKey(game, kind, n) { return 'story.' + game + '.' + kind + (n != null ? '.' + n : ''); }
  function seen(game, kind, n) { return !!Store.get(seenKey(game, kind, n), false); }
  function mark(game, kind, n) { Store.set(seenKey(game, kind, n), true); }

  /* ---------- intro overlay ---------- */
  function ensureOverlay() {
    var ov = document.getElementById('story-overlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.className = 'overlay story-overlay';
    ov.id = 'story-overlay';
    ov.innerHTML =
      '<div class="panel story-card">' +
      '<div class="story-icon" id="story-icon"></div>' +
      '<div class="story-toon" id="story-toon" style="display:none"></div>' +
      '<h3 id="story-title"></h3>' +
      '<p id="story-text"></p>' +
      '<button class="btn primary" id="story-go">Continue ▸</button>' +
      '</div>';
    document.body.appendChild(ov);
    ov.querySelector('#story-go').addEventListener('click', function () {
      ov.classList.remove('show');
      var cb = ov._cb; ov._cb = null;
      if (cb) cb();
    });
    return ov;
  }

  function showCard(icon, title, text, cb, toonKey) {
    var ov = ensureOverlay();
    ov.querySelector('#story-icon').textContent = icon;
    ov.querySelector('#story-title').textContent = title;
    ov.querySelector('#story-text').textContent = text;
    var toonBox = ov.querySelector('#story-toon');
    if (toonBox) {
      var html = (toonKey && window.Toons) ? window.Toons.mini(toonKey) : '';
      toonBox.innerHTML = html;
      toonBox.style.display = html ? '' : 'none';
      if (html && window.Toons) window.Toons.fit(toonBox);
    }
    ov._cb = cb || null;
    // restart the entrance animation
    var panel = ov.querySelector('.story-card');
    panel.classList.remove('enter');
    void panel.offsetWidth;
    panel.classList.add('enter');
    ov.classList.add('show');
  }

  window.Story = {
    /* City-wide intro (hub "📖 Story" button, or first-ever game open). */
    city: function (cb) { showCard('🌇', CITY.title, CITY.text, cb); },

    /* Per-game intro — shows once per game; replays via the hub. */
    intro: function (game, cb) {
      var g = GAMES[game];
      if (!g) { if (cb) cb(); return; }
      if (seen(game, 'intro')) { if (cb) cb(); return; }
      mark(game, 'intro');
      showCard(g.icon + ' ' + g.name, g.name, g.intro, cb, game);
    },

    /* Milestone beat for a level win — returns {title,text} once per beat,
     * null otherwise. Games render it inside the win overlay. */
    beat: function (game, level) {
      var g = GAMES[game];
      if (!g || !g.beats[level] || seen(game, 'beat', level)) return null;
      mark(game, 'beat', level);
      return { title: g.beats[level][0], text: g.beats[level][1] };
    },

    /* 2048: score-threshold beat — returns {title,text} once when crossed. */
    scoreBeat: function (score) {
      var list = GAMES.g2048.scoreBeats;
      for (var i = 0; i < list.length; i++) {
        if (score >= list[i][0] && !seen('g2048', 'score', list[i][0])) {
          mark('g2048', 'score', list[i][0]);
          return { title: list[i][1], text: list[i][2] };
        }
      }
      return null;
    },

    /* Rotating flavor line for win overlays. */
    flavor: function (game) {
      var g = GAMES[game];
      if (!g) return '';
      var n = Store.get('story.' + game + '.flavorN', 0);
      var line = g.flavors[n % g.flavors.length];
      Store.set('story.' + game + '.flavorN', n + 1);
      return line;
    },

    /* Show an arbitrary card (e.g. a 2048 score beat the game already marked). */
    show: function (icon, title, text, cb) { showCard(icon, title, text, cb); },

    /* Has this game been introduced yet? (hub badge) */
    started: function (game) { return seen(game, 'intro'); }
  };
})();
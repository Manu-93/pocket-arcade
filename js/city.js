/* Pocket Arcade — City map 🏙️: four districts grow with your wins.
 * Stage 0 empty lot -> 1 starter build -> 2 built-up -> 3 landmark.
 * Browser-only; pure logic lives in city-logic.js. */
(function () {
  'use strict';

  var DISTRICTS = [
    { game: 'parking', name: 'Plaza Park', icon: '🅿️', cast: 'Dash', href: 'games/parking-jam.html' },
    { game: 'busout', name: 'Depot District', icon: '🚌', cast: 'Rosa', href: 'games/bus-out.html' },
    { game: 'lights', name: 'Neon Hotel', icon: '💡', cast: 'Lumi', href: 'games/lights-out.html' },
    { game: 'g2048', name: 'Grid Tower', icon: '🔢', cast: 'Numby', href: 'games/2048.html' }
  ];
  var BUILD = ['🏗️', '🏠', '🏢', '🏙️'];
  var STAGE_LABEL = ['Empty lot', 'Starter build', 'Built up', 'Landmark'];

  function winsOf(stats, game) { return (stats[game] || {}).wins || 0; }

  function plotHtml(d, wins) {
    var s = window.CITY.stageFor(wins);
    var goal = window.CITY.nextGoal(wins);
    var start = window.CITY.stageStart(wins);
    var pct = goal === null ? 100 : Math.round(((wins - start) / (goal - start)) * 100);
    var meta;
    if (s === 0) meta = 'Win 1× to break ground';
    else if (s === 3) meta = '✨ Landmark — ' + d.cast + ' lives here!';
    else meta = wins + ' win' + (wins === 1 ? '' : 's') + ' · ' + (goal - wins) + ' to ' + (s === 1 ? 'built-up' : 'landmark');
    return '<a class="city-plot s' + s + '" href="' + d.href + '">' +
      (s >= 2 ? '<span class="city-neon">' + d.icon + '</span>' : '') +
      '<span class="city-build">' + BUILD[s] + '</span>' +
      '<span class="city-name">' + d.name + '</span>' +
      '<span class="city-meta">' + meta + '</span>' +
      '<span class="city-bar"><i style="width:' + pct + '%"></i></span>' +
      '<span class="city-stage">' + STAGE_LABEL[s] + '</span>' +
      '</a>';
  }

  function render(el) {
    if (!el || !window.CITY) return;
    var stats = Store.get('m.stats', {});
    var total = 0;
    var plots = '';
    DISTRICTS.forEach(function (d) {
      var w = winsOf(stats, d.game);
      total += window.CITY.stageFor(w);
      plots += plotHtml(d, w);
    });
    var title = window.CITY.cityTitle(total);
    el.innerHTML =
      '<div class="city-wrap">' +
      '<span class="city-cloud c1" aria-hidden="true">☁️</span>' +
      '<span class="city-cloud c2" aria-hidden="true">☁️</span>' +
      '<div class="city-head"><b>' + title + '</b>' +
      '<span>City level ' + total + '/12</span></div>' +
      '<div class="city-plots">' + plots + '</div>' +
      '</div>';
  }

  window.City = { render: render, DISTRICTS: DISTRICTS };
})();
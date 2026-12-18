/* Pocket Arcade — Badges 🏅
 * Collection/completion drive: earn medals for milestones, fill the trophy
 * shelf on the hub. Badges are stored as {id: dateEarned}.
 * Browser-only. */
(function () {
  'use strict';

  var DEFS = [
    { id: 'first-bus', icon: '🚌', name: 'First shift', desc: 'Clear your first depot lot', check: function (s) { return (s.busout || {}).wins >= 1; } },
    { id: 'first-park', icon: '🚗', name: 'Plaza opener', desc: 'Clear your first parking lot', check: function (s) { return (s.parking || {}).wins >= 1; } },
    { id: 'first-lights', icon: '💡', name: 'Night owl', desc: 'Win your first night shift', check: function (s) { return (s.lights || {}).wins >= 1; } },
    { id: 'first-grid', icon: '🔢', name: 'Grid keeper', desc: 'Win your first grid run', check: function (s) { return (s.g2048 || {}).wins >= 1; } },
    { id: 'tile512', icon: '💎', name: 'Diamond hands', desc: 'Reach the 512 tile', check: function () { return Store.get('g2048', 0) >= 512; } },
    { id: 'combo5', icon: '⚡', name: 'Chain reaction', desc: 'Hit a x5 merge combo', check: function () { return Store.get('g2048.bestCombo', 0) >= 5; } },
    { id: 'perfect5', icon: '🌟', name: 'Perfectionist', desc: 'Win 5 three-star nights', check: function (s) { return (s.lights || {}).perfect3 >= 5; } },
    { id: 'daily3', icon: '📅', name: 'Regular', desc: '3-day daily streak', check: function () { return window.Metrics ? Metrics.hook().totals.streak >= 3 : false; } },
    { id: 'daily7', icon: '🗓️', name: 'Week warrior', desc: '7-day daily streak', check: function () { return window.Metrics ? Metrics.hook().totals.streak >= 7 : false; } },
    { id: 'all-daily', icon: '👑', name: 'Full house', desc: 'All 4 dailies in one day', check: function () { return false; } }, // set explicitly by daily logic
    { id: 'city-cup', icon: '🏆', name: 'City Cup', desc: 'All 4 dailies in one week', check: function () { return false; } }, // set by dailyMark via CITY.cupComplete
    { id: 'near10', icon: '🔥', name: 'One more try', desc: 'Chase 10 near misses', check: function (s) { var n = 0; ['busout', 'parking', 'lights', 'g2048'].forEach(function (g) { n += (s[g] || {}).nears || 0; }); return n >= 10; } },
    { id: 'level10', icon: '🏆', name: 'Seasoned pro', desc: 'Reach level 10 in any game', check: function () { return Math.max((Store.get('busout', { level: 0 }).level || 0), (Store.get('parking', { level: 0 }).level || 0), (Store.get('lights', { level: 0 }).level || 0)) >= 10; } }
  ];

  function earned() { return Store.get('badges', {}); }

  /* Check all badges; returns array of newly earned defs. */
  function check() {
    var have = earned();
    var s = (window.Metrics ? Metrics.hook() : null);
    var stats = Store.get('m.stats', {});
    var fresh = [];
    DEFS.forEach(function (b) {
      if (have[b.id]) return;
      var ok = false;
      try { ok = b.check(stats); } catch (e) { ok = false; }
      if (ok) {
        have[b.id] = new Date().toISOString().slice(0, 10);
        fresh.push(b);
      }
    });
    if (fresh.length) Store.set('badges', have);
    return fresh;
  }

  function grant(id) {
    var have = earned();
    if (have[id]) return null;
    var b = DEFS.filter(function (x) { return x.id === id; })[0];
    if (!b) return null;
    have[id] = new Date().toISOString().slice(0, 10);
    Store.set('badges', have);
    return b;
  }

  /* Render trophy shelf into a hub element. */
  function render(el) {
    if (!el) return;
    var have = earned();
    var n = 0;
    var html = DEFS.map(function (b) {
      var got = !!have[b.id];
      if (got) n++;
      return '<div class="tf ' + (got ? 'got' : '') + '" title="' + b.desc + '">' +
        '<span class="tf-i">' + (got ? b.icon : '🔒') + '</span>' +
        '<span class="tf-n">' + (got ? b.name : '???') + '</span></div>';
    }).join('');
    el.innerHTML = '<div class="tf-count">' + n + '/' + DEFS.length + ' collected</div><div class="tf-grid">' + html + '</div>';
  }

  window.Badges = { check: check, grant: grant, render: render, defs: DEFS };
})();
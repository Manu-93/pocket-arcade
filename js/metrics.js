/* Pocket Arcade — Metrics 📊
 * Local, offline player analytics + a "Hook Index" (0-100) that estimates
 * how sticky the arcade feels for THIS player. No server, no tracking:
 * everything lives in localStorage via Store.
 *
 * Hook Index blends four research-backed engagement signals:
 *   habit       — active days in the last 7 (daily-return loop)
 *   replay      — plays today vs the 3-5 sessions/day match-3 benchmark
 *   streak      — daily-challenge streak vs the 7-day habit threshold
 *   completion  — win rate (mastery pulls players back)
 * Benchmarks shown are mobile-puzzle industry medians (D1 38-48%, etc.).
 * Browser-only. */
(function () {
  'use strict';

  var GAMES = ['busout', 'parking', 'lights', 'g2048'];

  function today() { return new Date().toISOString().slice(0, 10); }
  function daysAgo(n) { return new Date(Date.now() - n * 864e5).toISOString().slice(0, 10); }

  function stats() { return Store.get('m.stats', {}); }
  function spd() { return Store.get('m.spd', {}); }
  function days() { return Store.get('m.days', []); }

  /* Every dateKey that has at least one daily challenge completed. Daily marks
   * are stored per-day as 'm.daily.<date>' (see common.js dailyMark), so we
   * reconstruct the set by scanning localStorage. Sorted ascending. */
  function dailyDays() {
    var PREFIX = 'pa:m.daily.';
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf(PREFIX) !== 0) continue;
        try {
          var v = JSON.parse(localStorage.getItem(k));
          if (v && Object.keys(v).length) out.push(k.slice(PREFIX.length));
        } catch (e) { /* skip corrupt entry */ }
      }
    } catch (e) { /* storage unavailable */ }
    out.sort();
    return out;
  }

  function boot() {
    var t = today();
    if (!Store.get('m.first', null)) Store.set('m.first', t);
    var d = days();
    if (d[d.length - 1] !== t) { d.push(t); Store.set('m.days', d.slice(-120)); }
    var s = spd();
    s[t] = (s[t] || 0) + 1;
    var keys = Object.keys(s);
    if (keys.length > 60) { keys.sort(); keys.slice(0, keys.length - 60).forEach(function (k) { delete s[k]; }); }
    Store.set('m.spd', s);
    /* Daily Hook Index snapshot -> history sparkline (keep last 30 days) */
    var hist = Store.get('m.hookhist', {});
    hist[t] = hook().score;
    var hk = Object.keys(hist); hk.sort();
    if (hk.length > 30) hk.slice(0, hk.length - 30).forEach(function (k) { delete hist[k]; });
    Store.set('m.hookhist', hist);
  }

  /* ev(game, 'play'|'win'|'near') */
  function ev(game, type) {
    var s = stats();
    var g = s[game] || (s[game] = { plays: 0, wins: 0, nears: 0 });
    if (type === 'play') g.plays++;
    else if (type === 'win') g.wins++;
    else if (type === 'near') g.nears++;
    Store.set('m.stats', s);
  }

  function dailyStreak() {
    var days = dailyDays();
    var set = {};
    days.forEach(function (k) { set[k] = true; });
    var t = new Date();
    var n = 0;
    // walk backwards; today counts only if already done
    if (!set[today()]) t = new Date(Date.now() - 864e5);
    for (var i = 0; i < 60; i++) {
      var k = t.toISOString().slice(0, 10);
      if (set[k]) n++;
      else break;
      t = new Date(t.getTime() - 864e5);
    }
    return n;
  }

  function hook() {
    var t = today();
    var d = days();
    var active7 = 0;
    for (var i = 0; i < 7; i++) if (d.indexOf(daysAgo(i)) >= 0) active7++;
    var habit = active7 / 7;

    var s = spd();
    var playsToday = (s[t] || 0);
    var replay = Math.min(playsToday / 4, 1); // 4 sessions/day = benchmark ceiling

    var streak = dailyStreak();
    var st = Math.min(streak / 7, 1);

    var st2 = stats();
    var plays = 0, wins = 0, nears = 0;
    GAMES.forEach(function (g) {
      var x = st2[g] || {};
      plays += x.plays || 0; wins += x.wins || 0; nears += x.nears || 0;
    });
    var completion = plays ? wins / plays : 0;
    var pull = plays ? Math.min(nears / plays * 4, 1) : 0; // near-miss pull (bonus signal)

    var score = Math.round((0.28 * habit + 0.22 * replay + 0.25 * st + 0.17 * completion + 0.08 * pull) * 100);
    return {
      score: Math.min(score, 100),
      parts: {
        habit: { v: Math.round(habit * 100), label: 'Daily habit', detail: active7 + '/7 active days' },
        replay: { v: Math.round(replay * 100), label: 'Replay pull', detail: playsToday + ' session' + (playsToday === 1 ? '' : 's') + ' today' },
        streak: { v: Math.round(st * 100), label: 'Daily streak', detail: streak + ' day' + (streak === 1 ? '' : 's') },
        completion: { v: Math.round(completion * 100), label: 'Win rate', detail: plays ? Math.round(completion * 100) + '% of ' + plays + ' runs' : 'no runs yet' }
      },
      totals: { plays: plays, wins: wins, nears: nears, streak: streak, active7: active7 }
    };
  }

  function label(score) {
    if (score >= 85) return '👑 Sunny City Superfan';
    if (score >= 60) return '🔥 Officially hooked';
    if (score >= 30) return '😏 Getting sticky';
    if (score >= 10) return '🌱 Warming up';
    return '🧊 Just visiting';
  }

  /* Render the dashboard into a hub element. */
  function render(el) {
    if (!el) return;
    var h = hook();
    var bars = '';
    Object.keys(h.parts).forEach(function (k) {
      var p = h.parts[k];
      bars += '<div class="hk-row"><span class="hk-name">' + p.label + '</span>' +
        '<span class="hk-bar"><i style="width:' + p.v + '%"></i></span>' +
        '<span class="hk-detail">' + p.detail + '</span></div>';
    });
    var hist14 = Store.get('m.hookhist', {});
    var spark = '';
    for (var i = 13; i >= 0; i--) {
      var k = daysAgo(i);
      var v = hist14[k] || 0;
      spark += '<i class="' + (i === 0 ? 'today' : '') + '" style="height:' + Math.max(v, 4) + '%" title="' + k + ' · ' + v + '"></i>';
    }
    el.innerHTML =
      '<div class="hk-score"><b>' + h.score + '</b><span>/100</span></div>' +
      '<div class="hk-label">' + label(h.score) + '</div>' +
      bars +
      '<div class="hk-hist"><div class="hk-hist-bars">' + spark + '</div><div class="hk-hist-cap">Hook Index — last 14 days</div></div>' +
      '<div class="hk-note">Benchmarks: puzzle games aim for 38–48% day-1 return and 3–5 sessions/day. ' +
      'This index is a local, single-device estimate — no data leaves your phone.</div>';
  }

  window.Metrics = { boot: boot, ev: ev, hook: hook, render: render, label: label, today: today, dailyDays: dailyDays };
})();
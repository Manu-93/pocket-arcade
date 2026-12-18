/* Pocket Arcade — City progression logic (pure, node-testable).
 * Districts grow with wins; the weekly City Cup tracks all-4-dailies-in-one-week. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CITY = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var GAMES = ['parking', 'busout', 'lights', 'g2048'];

  /* Wins needed to REACH stage 1, 2, 3 (stage 0 = empty lot). */
  var STAGE_GOALS = [1, 4, 10];

  /* ISO-8601 week key like '2026-W51' (Monday-start weeks). */
  function weekKey(d) {
    d = d || new Date();
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var day = t.getUTCDay() || 7; /* Sunday -> 7 */
    t.setUTCDate(t.getUTCDate() + 4 - day); /* Thursday of this ISO week */
    var yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    var week = Math.ceil(((t - yearStart) / 864e5 + 1) / 7);
    return t.getUTCFullYear() + '-W' + (week < 10 ? '0' : '') + week;
  }

  /* District stage from win count: 0 lot, 1 starter, 2 built-up, 3 landmark. */
  function stageFor(wins) {
    wins = wins || 0;
    if (wins >= STAGE_GOALS[2]) return 3;
    if (wins >= STAGE_GOALS[1]) return 2;
    if (wins >= STAGE_GOALS[0]) return 1;
    return 0;
  }

  /* Wins still needed for the next stage, or null when maxed. */
  function nextGoal(wins) {
    var s = stageFor(wins);
    return s >= 3 ? null : STAGE_GOALS[s];
  }

  /* Wins at which the CURRENT stage began (for progress bars). */
  function stageStart(wins) {
    var s = stageFor(wins);
    return s === 0 ? 0 : STAGE_GOALS[s - 1];
  }

  /* City title from summed district stages (0..12). */
  function cityTitle(totalStages) {
    if (totalStages >= 11) return 'Metro Metropolis 🌆';
    if (totalStages >= 7) return 'Booming City 🏙️';
    if (totalStages >= 3) return 'Growing Town 🏘️';
    if (totalStages >= 1) return 'Sunny City 🌇';
    return 'Empty Lot 🚧';
  }

  /* Weekly cup: how many of the 4 games are done in a week record. */
  function cupDone(weekRecord) {
    weekRecord = weekRecord || {};
    var n = 0;
    GAMES.forEach(function (g) { if (weekRecord[g]) n++; });
    return n;
  }
  function cupComplete(weekRecord) { return cupDone(weekRecord) === GAMES.length; }

  return {
    GAMES: GAMES,
    STAGE_GOALS: STAGE_GOALS,
    weekKey: weekKey,
    stageFor: stageFor,
    nextGoal: nextGoal,
    stageStart: stageStart,
    cityTitle: cityTitle,
    cupDone: cupDone,
    cupComplete: cupComplete
  };
});
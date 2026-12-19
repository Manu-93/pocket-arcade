/* Pocket Arcade — meta progression PURE logic.
 * Season pass, surprise chests, cosmetics, lucky day, streak freezes,
 * weekly recap and the (dev-only) return-rhythm KPI.
 * No DOM, no storage, no network — every function is deterministic given its
 * inputs, so it is unit-tested in Node (tests/meta.test.js).
 * The browser/storage layer that calls these lives in js/meta.js. */
(function (global) {
  'use strict';
  var M = {};

  /* ---------- deterministic RNG (same idea as city-logic) ---------- */
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  M.hash = hash; M.rng = rng;

  function dayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  M.dayKey = dayKey;
  function parse(key) { return new Date(key + 'T00:00:00'); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  M.daysBetween = daysBetween;

  /* ================= streak freezes 🧊 =================
   * Earn 1 freeze per FREEZE.every lifetime daily completions (cap FREEZE.cap).
   * A freeze auto-covers a missed day so the streak survives a one-day gap. */
  var FREEZE = { every: 5, cap: 3 };
  M.FREEZE = FREEZE;
  M.freezesEarned = function (totalDailies) {
    return Math.min(Math.floor((totalDailies || 0) / FREEZE.every), FREEZE.cap);
  };
  /* Walk back from yesterday, freezing consecutive missed days while the
   * balance allows. dailyMap/usedMap are {dateKey:true}. Already-frozen days
   * are skipped (idempotent), so `consumed` counts only NEWLY spent freezes
   * this call. Returns the new used-map, how many were newly spent, and the
   * remaining balance. */
  M.reconcileFreezes = function (dailyMap, usedMap, balance, todayKey, maxBack) {
    maxBack = maxBack || 7;
    var used = {}, k;
    for (k in usedMap) used[k] = true;
    var spent = 0;
    var d = parse(todayKey);
    d.setDate(d.getDate() - 1); // start at yesterday
    for (var i = 0; i < maxBack; i++) {
      k = dayKey(d);
      if (dailyMap[k]) break;                 // active day — streak intact here
      if (used[k]) { /* already frozen — skip, no new spend */ }
      else if (spent < balance) { used[k] = true; spent++; }
      else break;                             // out of freezes — streak breaks here
      d.setDate(d.getDate() - 1);
    }
    return { used: used, consumed: spent, balance: Math.max(0, balance - spent) };
  };

  /* ================= surprise chests 🎁 =================
   * Weighted reward table. types: 'sparks' | 'cosmetic' | 'confetti'. */
  var CHEST = [
    { w: 45, type: 'sparks',   min: 5,  max: 15, label: 'Sparkle pouch' },
    { w: 22, type: 'confetti', id: 'conf_hearts',  label: 'Heart confetti' },
    { w: 12, type: 'cosmetic', id: 'hat_crown',    label: 'Crown' },
    { w: 9,  type: 'cosmetic', id: 'theme_sunset', label: 'Sunset theme' },
    { w: 8,  type: 'cosmetic', id: 'topper_star',  label: 'Star topper' },
    { w: 4,  type: 'cosmetic', id: 'frame_rainbow',label: 'Rainbow frame' }
  ];
  M.CHEST = CHEST;
  M.chestTotalWeight = function () { return CHEST.reduce(function (a, c) { return a + c.w; }, 0); };
  M.rollChest = function (r) {
    r = r || Math.random;
    var x = r() * M.chestTotalWeight();
    for (var i = 0; i < CHEST.length; i++) {
      x -= CHEST[i].w;
      if (x < 0) {
        var c = CHEST[i], out = { type: c.type, label: c.label };
        if (c.type === 'sparks') out.amount = c.min + Math.floor(r() * (c.max - c.min + 1));
        else out.id = c.id;
        return out;
      }
    }
    return { type: 'sparks', amount: 5, label: 'Sparkle pouch' };
  };
  /* Drop chance after a win; daily wins always drop one. */
  M.chanceFor = function (isDaily) { return isDaily ? 1 : 0.25; };

  /* ================= cosmetics 🎩 =================
   * Categories are all decorative/safe (never touch gameplay colours):
   *  theme   -> hub background palette      hat    -> character headwear
   *  frame   -> hub game-card glow          topper -> bus roof decoration
   *  confetti-> win celebration particles  */
  var COSMETICS = [
    { id: 'hat_cap',        cat: 'hat',      name: 'Cap',          icon: '🧢', rarity: 'common' },
    { id: 'hat_party',      cat: 'hat',      name: 'Party hat',    icon: '🥳', rarity: 'common' },
    { id: 'hat_crown',      cat: 'hat',      name: 'Crown',        icon: '👑', rarity: 'rare' },
    { id: 'theme_sunset',   cat: 'theme',    name: 'Sunset',       icon: '🌇', rarity: 'rare' },
    { id: 'theme_ocean',    cat: 'theme',    name: 'Ocean',        icon: '🌊', rarity: 'epic' },
    { id: 'frame_gold',     cat: 'frame',    name: 'Gold frame',   icon: '✨', rarity: 'rare' },
    { id: 'frame_rainbow',  cat: 'frame',    name: 'Rainbow frame',icon: '🌈', rarity: 'epic' },
    { id: 'topper_balloon', cat: 'topper',   name: 'Balloon',      icon: '🎈', rarity: 'common' },
    { id: 'topper_star',    cat: 'topper',   name: 'Star topper',  icon: '⭐', rarity: 'rare' },
    { id: 'conf_hearts',    cat: 'confetti', name: 'Heart confetti', icon: '🩷', rarity: 'common' }
  ];
  M.COSMETICS = COSMETICS;
  M.cosmetic = function (id) {
    for (var i = 0; i < COSMETICS.length; i++) if (COSMETICS[i].id === id) return COSMETICS[i];
    return null;
  };
  M.byCategory = function (cat) { return COSMETICS.filter(function (c) { return c.cat === cat; }); };
  /* Milestone unlocks: given a win/city context and the set of already-granted
   * ids, return the highest-priority NOT-yet-granted cosmetic the context now
   * qualifies for (or null). Caller grants it, records it, and can call again
   * to collect any further eligible unlocks from the same win. Priority:
   * landmark frame > 10-win topper > first-win cap. */
  M.milestoneUnlock = function (ctx, granted) {
    granted = granted || {};
    var order = [];
    if ((ctx.landmarks || 0) >= 1) order.push('frame_gold');
    if ((ctx.totalWins || 0) >= 10) order.push('topper_balloon');
    if ((ctx.totalWins || 0) >= 1) order.push('hat_cap');
    if ((ctx.totalWins || 0) >= 50) order.push('theme_ocean');
    for (var i = 0; i < order.length; i++) if (!granted[order[i]]) return order[i];
    return null;
  };

  /* ================= season pass 🎫 =================
   * 28-day seasons counted from an epoch. XP accumulates within a season;
   * reaching a tier unlocks a claimable reward. Unclaimed XP resets on roll. */
  var SEASON = { days: 28, epoch: '2026-12-01', tierXp: 60, tiers: 10 };
  M.SEASON = SEASON;
  M.seasonIndex = function (dateKey) {
    return Math.floor(daysBetween(SEASON.epoch, dateKey) / SEASON.days);
  };
  M.seasonDay = function (dateKey) {
    var d = daysBetween(SEASON.epoch, dateKey) % SEASON.days;
    if (d < 0) d += SEASON.days;
    return d + 1; // 1..28
  };
  M.xpForWin = function (stars, lucky) { return (10 + (stars || 0) * 5) * (lucky ? 2 : 1); };
  M.tierFor = function (xp) { return Math.min(SEASON.tiers, Math.floor((xp || 0) / SEASON.tierXp)); };

  /* Journey: where the buddy stands on the season road to the goal.
   * Pure 0-100 progress; 100% = tier 10 = the season goal is reached. */
  M.journeyMax = function () { return SEASON.tierXp * SEASON.tiers; };
  M.journeyPct = function (xp) {
    return Math.max(0, Math.min(100, Math.round((xp || 0) / M.journeyMax() * 100)));
  };
  /* Complete = the goal itself, not a rounded percentage (599/600 XP
   * still rounds to 100% — the buddy must actually arrive). */
  M.journeyComplete = function (xp) { return (xp || 0) >= M.journeyMax(); };
  var TIER_REWARDS = [
    { tier: 1,  type: 'sparks',   amount: 20 },
    { tier: 2,  type: 'cosmetic', id: 'hat_cap' },
    { tier: 3,  type: 'sparks',   amount: 30 },
    { tier: 4,  type: 'cosmetic', id: 'topper_balloon' },
    { tier: 5,  type: 'sparks',   amount: 40 },
    { tier: 6,  type: 'cosmetic', id: 'frame_gold' },
    { tier: 7,  type: 'sparks',   amount: 50 },
    { tier: 8,  type: 'cosmetic', id: 'hat_party' },
    { tier: 9,  type: 'sparks',   amount: 60 },
    { tier: 10, type: 'cosmetic', id: 'theme_sunset' }
  ];
  M.TIER_REWARDS = TIER_REWARDS;
  M.tierReward = function (tier) {
    for (var i = 0; i < TIER_REWARDS.length; i++) if (TIER_REWARDS[i].tier === tier) return TIER_REWARDS[i];
    return null;
  };

  /* ================= lucky day 🍀 =================
   * Deterministic per date: ~1 in 3 days is lucky; the type varies. */
  var LUCKY_TYPES = [
    { id: 'city',  icon: '🍀', label: 'Lucky Day — win today for a free gift chest!' },
    { id: 'xp',    icon: '🍀', label: 'Lucky Day — double season XP today!' },
    { id: 'chest', icon: '🍀', label: 'Lucky Day — chests drop twice as often!' }
  ];
  M.LUCKY_TYPES = LUCKY_TYPES;
  M.luckyFor = function (dateKey) {
    var h = hash('lucky:' + dateKey);
    if (h % 3 !== 0) return null;
    /* Separate hash for the type: on a lucky day h%3===0, so indexing with
     * h%3 would always pick LUCKY_TYPES[0] ('city') — xp/chest days would
     * be unreachable. Re-hash for an even type spread. */
    return LUCKY_TYPES[hash('luckytype:' + dateKey) % LUCKY_TYPES.length];
  };

  /* ================= weekly recap 📸 =================
   * Aggregate a week of play into shareable numbers. Pure. */
  M.buildRecap = function (data) {
    data = data || {};
    var wins = data.wins || {}, totalWins = 0, best = null;
    for (var g in wins) {
      totalWins += wins[g];
      if (!best || wins[g] > best.wins) best = { game: g, wins: wins[g] };
    }
    return {
      totalWins: totalWins,
      bestGame: best,
      dailies: data.dailyCount || 0,
      streak: data.streak || 0,
      cityStages: data.cityStages || 0,
      newBadges: data.newBadges || 0,
      sparksEarned: data.sparksEarned || 0
    };
  };

  /* ================= return rhythm 📈 (dev-only KPI) =================
   * Engagement signals from a list of active-day dateKeys. */
  M.returnRhythm = function (visits, todayKey) {
    var uniq = Array.from(new Set(visits || [])).sort().reverse();
    var daysSince = uniq.length ? daysBetween(uniq[0], todayKey) : null;
    var week = uniq.filter(function (k) { return daysBetween(k, todayKey) < 7; }).length;
    return { daysSinceLast: daysSince, visitsWeek: week, visitsTotal: uniq.length };
  };

  global.MetaLogic = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
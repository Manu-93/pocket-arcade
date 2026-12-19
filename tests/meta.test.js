/* Node unit tests for js/meta-logic.js — run with: node --test tests/meta.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/meta-logic.js');

test('dayKey / daysBetween', () => {
  assert.strictEqual(M.dayKey(new Date(2026, 11, 18)), '2026-12-18');
  assert.strictEqual(M.daysBetween('2026-12-01', '2026-12-18'), 17);
});

test('freezes: earn 1 per 5 dailies, capped at 3', () => {
  assert.strictEqual(M.freezesEarned(0), 0);
  assert.strictEqual(M.freezesEarned(4), 0);
  assert.strictEqual(M.freezesEarned(5), 1);
  assert.strictEqual(M.freezesEarned(14), 2);
  assert.strictEqual(M.freezesEarned(15), 3);
  assert.strictEqual(M.freezesEarned(99), 3); // capped
});

test('freezes: reconcile covers consecutive missed days while balance lasts', () => {
  // streak through 12-16, missed 12-17, today 12-18 not yet played
  const daily = { '2026-12-16': true, '2026-12-15': true };
  const r = M.reconcileFreezes(daily, {}, 1, '2026-12-18');
  assert.deepStrictEqual(r.used, { '2026-12-17': true });
  assert.strictEqual(r.consumed, 1);
  assert.strictEqual(r.balance, 0);
});

test('freezes: runs out — streak breaks at the first uncovered gap', () => {
  const daily = { '2026-12-14': true };
  const r = M.reconcileFreezes(daily, {}, 1, '2026-12-18'); // missed 17,16,15
  assert.deepStrictEqual(r.used, { '2026-12-17': true });   // only 1 freeze available
  assert.strictEqual(r.consumed, 1);
});

test('freezes: no gap -> nothing consumed', () => {
  const daily = { '2026-12-17': true, '2026-12-16': true };
  const r = M.reconcileFreezes(daily, {}, 2, '2026-12-18');
  assert.strictEqual(r.consumed, 0);
  assert.strictEqual(r.balance, 2);
});

test('chests: rollChest respects weights and returns valid rewards', () => {
  const r = M.rng(42);
  const seen = {};
  for (let i = 0; i < 2000; i++) {
    const c = M.rollChest(r);
    seen[c.type] = (seen[c.type] || 0) + 1;
    assert.ok(['sparks', 'cosmetic', 'confetti'].includes(c.type));
    if (c.type === 'sparks') assert.ok(c.amount >= 5 && c.amount <= 15);
    else assert.ok(M.cosmetic(c.id), 'chest references a real cosmetic: ' + c.id);
  }
  assert.ok(seen.sparks > seen.cosmetic, 'sparks most common');
});

test('chests: drop chance — daily always, normal 25%', () => {
  assert.strictEqual(M.chanceFor(true), 1);
  assert.strictEqual(M.chanceFor(false), 0.25);
});

test('cosmetics: catalog integrity — unique ids, known categories', () => {
  const ids = new Set();
  const cats = new Set(['hat', 'theme', 'frame', 'topper', 'confetti']);
  for (const c of M.COSMETICS) {
    assert.ok(!ids.has(c.id), 'unique id ' + c.id);
    ids.add(c.id);
    assert.ok(cats.has(c.cat), 'known category ' + c.cat);
    assert.ok(c.icon && c.name && c.rarity);
  }
  assert.strictEqual(M.byCategory('hat').length, 3);
});

test('cosmetics: milestone unlocks respect priority + granted set', () => {
  // first win, nothing granted -> cap
  assert.strictEqual(M.milestoneUnlock({ totalWins: 1, landmarks: 0 }, {}), 'hat_cap');
  // cap already granted, still only 2 wins -> nothing new
  assert.strictEqual(M.milestoneUnlock({ totalWins: 2, landmarks: 0 }, { hat_cap: true }), null);
  // 10 wins, cap granted -> topper (higher priority than cap)
  assert.strictEqual(M.milestoneUnlock({ totalWins: 10, landmarks: 0 }, { hat_cap: true }), 'topper_balloon');
  // landmark + 10 wins, nothing granted -> frame_gold (top priority)
  assert.strictEqual(M.milestoneUnlock({ totalWins: 10, landmarks: 1 }, {}), 'frame_gold');
  // frame granted -> next in line is topper
  assert.strictEqual(M.milestoneUnlock({ totalWins: 10, landmarks: 1 }, { frame_gold: true }), 'topper_balloon');
  // everything granted -> null
  assert.strictEqual(M.milestoneUnlock({ totalWins: 50, landmarks: 3 }, { frame_gold: true, topper_balloon: true, hat_cap: true, theme_ocean: true }), null);
  // 50-win epic unlocks once the earlier milestones are granted
  assert.strictEqual(M.milestoneUnlock({ totalWins: 50, landmarks: 0 }, { topper_balloon: true, hat_cap: true }), 'theme_ocean');
  assert.strictEqual(M.milestoneUnlock({ totalWins: 49, landmarks: 0 }, { topper_balloon: true, hat_cap: true }), null);
});

test('season: 28-day seasons from epoch', () => {
  assert.strictEqual(M.seasonIndex('2026-12-01'), 0);
  assert.strictEqual(M.seasonDay('2026-12-01'), 1);
  assert.strictEqual(M.seasonDay('2026-12-18'), 18);
  assert.strictEqual(M.seasonDay('2026-12-28'), 28);
  assert.strictEqual(M.seasonIndex('2026-12-29'), 1); // next season
  assert.strictEqual(M.seasonDay('2026-12-29'), 1);
});

test('season: XP and tiers', () => {
  assert.strictEqual(M.xpForWin(3, false), 25);
  assert.strictEqual(M.xpForWin(3, true), 50);   // lucky doubles
  assert.strictEqual(M.tierFor(0), 0);
  assert.strictEqual(M.tierFor(59), 0);
  assert.strictEqual(M.tierFor(60), 1);
  assert.strictEqual(M.tierFor(600), 10);
  assert.strictEqual(M.tierFor(9999), 10);       // capped
  assert.strictEqual(M.tierReward(2).id, 'hat_cap');
  assert.strictEqual(M.tierReward(99), null);
});

test('journey: buddy progress is clamped 0-100 of the full season', () => {
  const max = M.journeyMax();
  assert.strictEqual(max, M.SEASON.tierXp * M.SEASON.tiers);
  assert.strictEqual(M.journeyPct(0), 0);
  assert.strictEqual(M.journeyPct(max), 100);
  assert.strictEqual(M.journeyPct(max * 2), 100); // clamped, never above 100
  assert.strictEqual(M.journeyPct(-10), 0);
  assert.strictEqual(M.journeyPct(undefined), 0);
  assert.strictEqual(M.journeyPct(max / 2), 50);
});

test('journey: complete only at the very end', () => {
  assert.strictEqual(M.journeyComplete(M.journeyMax()), true);
  assert.strictEqual(M.journeyComplete(M.journeyMax() - 1), false);
});

test('lucky day: deterministic, ~1/3 of days, valid type', () => {
  let lucky = 0;
  const d = new Date(2026, 11, 1);
  for (let i = 0; i < 90; i++) {
    const k = M.dayKey(d);
    const l = M.luckyFor(k);
    assert.strictEqual(M.luckyFor(k), l ? M.LUCKY_TYPES.find(t => t.id === l.id) : null, 'stable');
    if (l) { lucky++; assert.ok(['city', 'xp', 'chest'].includes(l.id)); }
    d.setDate(d.getDate() + 1);
  }
  assert.ok(lucky >= 20 && lucky <= 45, 'roughly a third of days: ' + lucky);
});

test('lucky day: all three types actually occur over a year', () => {
  // regression: hashing the type with the same h%3 gate used to always pick
  // LUCKY_TYPES[0] ('city'), making xp/chest lucky days unreachable
  const seen = new Set();
  const d = new Date(2026, 0, 1);
  for (let i = 0; i < 365; i++) {
    const l = M.luckyFor(M.dayKey(d));
    if (l) seen.add(l.id);
    d.setDate(d.getDate() + 1);
  }
  assert.strictEqual(seen.size, 3, 'city/xp/chest all reachable: ' + Array.from(seen).join(','));
});

test('recap: aggregates wins, finds best game', () => {
  const r = M.buildRecap({
    wins: { parking: 3, busout: 7, lights: 1 },
    dailyCount: 4, streak: 5, cityStages: 2, newBadges: 1, sparksEarned: 40
  });
  assert.strictEqual(r.totalWins, 11);
  assert.deepStrictEqual(r.bestGame, { game: 'busout', wins: 7 });
  assert.strictEqual(r.dailies, 4);
  assert.strictEqual(r.streak, 5);
});

test('recap: empty data is safe', () => {
  const r = M.buildRecap({});
  assert.strictEqual(r.totalWins, 0);
  assert.strictEqual(r.bestGame, null);
});

test('return rhythm: days since last visit + weekly count', () => {
  const visits = ['2026-12-10', '2026-12-14', '2026-12-16', '2026-12-16'];
  const r = M.returnRhythm(visits, '2026-12-18');
  assert.strictEqual(r.daysSinceLast, 2);
  assert.strictEqual(r.visitsWeek, 2);      // 16 and 14 are within 7 days; 12-10 is 8 days out
  assert.strictEqual(r.visitsTotal, 3);     // duplicate 12-16 deduped
});
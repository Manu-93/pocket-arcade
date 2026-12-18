import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CITY = require('../js/city-logic.js');

test('weekKey: known ISO weeks', () => {
  // 2026-01-01 is a Thursday -> week 1 of 2026
  assert.equal(CITY.weekKey(new Date(2026, 0, 1)), '2026-W01');
  // 2026-12-31 is a Thursday -> last full-ish week; just assert format
  assert.match(CITY.weekKey(new Date(2026, 11, 31)), /^2026-W\d{2}$/);
});

test('weekKey: Monday..Sunday share a key, adjacent weeks differ', () => {
  // 2026-12-14 is a Monday
  const mon = new Date(2026, 11, 14);
  const keys = new Set();
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon); d.setDate(mon.getDate() + i);
    keys.add(CITY.weekKey(d));
  }
  assert.equal(keys.size, 1, 'one ISO week = one key');
  const nextMon = new Date(mon); nextMon.setDate(mon.getDate() + 7);
  assert.notEqual(CITY.weekKey(mon), CITY.weekKey(nextMon));
});

test('weekKey: year boundary — Mon 2021-12-27 is 2021-W52, not W01', () => {
  assert.equal(CITY.weekKey(new Date(2021, 11, 27)), '2021-W52');
  assert.equal(CITY.weekKey(new Date(2022, 0, 3)), '2022-W01');
});

test('stageFor: boundaries at 1 / 4 / 10 wins', () => {
  assert.equal(CITY.stageFor(0), 0);
  assert.equal(CITY.stageFor(1), 1);
  assert.equal(CITY.stageFor(3), 1);
  assert.equal(CITY.stageFor(4), 2);
  assert.equal(CITY.stageFor(9), 2);
  assert.equal(CITY.stageFor(10), 3);
  assert.equal(CITY.stageFor(99), 3);
  assert.equal(CITY.stageFor(undefined), 0);
});

test('nextGoal / stageStart drive the progress bar', () => {
  assert.equal(CITY.nextGoal(0), 1);
  assert.equal(CITY.nextGoal(2), 4);
  assert.equal(CITY.nextGoal(5), 10);
  assert.equal(CITY.nextGoal(12), null);
  assert.equal(CITY.stageStart(0), 0);
  assert.equal(CITY.stageStart(2), 1);
  assert.equal(CITY.stageStart(6), 4);
  assert.equal(CITY.stageStart(11), 10);
});

test('cityTitle thresholds on summed stages', () => {
  assert.equal(CITY.cityTitle(0), 'Empty Lot 🚧');
  assert.equal(CITY.cityTitle(1), 'Sunny City 🌇');
  assert.equal(CITY.cityTitle(3), 'Growing Town 🏘️');
  assert.equal(CITY.cityTitle(7), 'Booming City 🏙️');
  assert.equal(CITY.cityTitle(11), 'Metro Metropolis 🌆');
  assert.equal(CITY.cityTitle(12), 'Metro Metropolis 🌆');
});

test('cup progress counts the four games', () => {
  assert.equal(CITY.cupDone({}), 0);
  assert.equal(CITY.cupDone(null), 0);
  assert.equal(CITY.cupDone({ parking: 3 }), 1);
  assert.equal(CITY.cupDone({ parking: 1, busout: 2, lights: 3 }), 3);
  assert.equal(CITY.cupComplete({ parking: 1, busout: 1, lights: 1, g2048: 1 }), true);
  assert.equal(CITY.cupComplete({ parking: 1, busout: 1, lights: 1 }), false);
});
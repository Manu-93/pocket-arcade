/* Generator verification — run with: node --test tests/ */
import test from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PJ = require('../js/parking-jam-logic.js');
const BO = require('../js/bus-out-logic.js');

test('Parking Jam: levels 1..15 are deterministic, valid and solvable', () => {
  for (let level = 1; level <= 15; level++) {
    const a = PJ.generate(level);
    const b = PJ.generate(level);
    assert.deepStrictEqual(a, b, `level ${level} not deterministic`);
    assert.ok(a.cars.length >= 7, `level ${level}: too few cars (${a.cars.length})`);

    // Crowded lot is the point of the game: density must ramp up and stay high.
    const density = a.cars.length / (a.size * a.size);
    assert.ok(density >= 0.55, `level ${level}: lot not crowded enough (${Math.round(density * 100)}%)`);
    if (level >= 9) {
      assert.ok(density >= 0.9, `level ${level}: big lots should be packed (${Math.round(density * 100)}%)`);
    }

    const seen = new Set();
    for (const car of a.cars) {
      assert.ok(car.r >= 0 && car.r < a.size && car.c >= 0 && car.c < a.size, `level ${level}: car out of bounds`);
      const key = car.r + ',' + car.c;
      assert.ok(!seen.has(key), `level ${level}: overlapping cars`);
      seen.add(key);
      assert.ok(PJ.DIRS[car.dir], `level ${level}: bad direction`);
    }

    assert.ok(PJ.solvable(a.cars, a.size).solvable, `level ${level} not solvable`);

    // Par play: tapping every exitable car (greedy order) clears the lot.
    let cars = a.cars.slice();
    let taps = 0;
    while (cars.length) {
      const exitable = PJ.exitableCars(cars, a.size);
      assert.ok(exitable.length > 0, `level ${level}: stuck mid-play`);
      const ids = new Set(exitable.map(c => c.id));
      cars = cars.filter(c => !ids.has(c.id));
      taps += ids.size;
    }
    assert.strictEqual(taps, a.cars.length, `level ${level}: par should be one tap per car`);
  }
});

test('Bus Out: levels 1..12 are deterministic and valid', () => {
  for (let level = 1; level <= 12; level++) {
    const a = BO.generate(level);
    const b = BO.generate(level);
    assert.deepStrictEqual(a, b, `level ${level} not deterministic`);
    assert.ok(a.jam.length >= 5, `level ${level}: too few buses`);

    const seen = new Set();
    const ids = new Set();
    for (const bus of a.jam) {
      assert.ok(bus.r >= 0 && bus.r < a.rows && bus.c >= 0 && bus.c < a.cols, `level ${level}: bus out of bounds`);
      const key = bus.r + ',' + bus.c;
      assert.ok(!seen.has(key), `level ${level}: overlapping buses`);
      seen.add(key);
      assert.ok(!ids.has(bus.id), `level ${level}: duplicate bus id ${bus.id}`);
      ids.add(bus.id);
    }
    // Queue must exactly fit the bus capacities.
    const capByColor = {};
    let queueLen = 0;
    for (const bus of a.jam) capByColor[bus.color] = (capByColor[bus.color] || 0) + bus.cap;
    for (const color of a.queue) {
      queueLen++;
      assert.ok(capByColor[color] > 0, `level ${level}: queue color without bus`);
      capByColor[color]--;
    }
    assert.ok(Object.values(capByColor).every(v => v === 0), `level ${level}: capacities must exactly fit the queue`);
  }
});

test('Bus Out: the generated winning order actually wins under real mechanics', () => {
  for (let level = 1; level <= 12; level++) {
    const lvl = BO.generate(level);
    let jam = lvl.jam.slice();
    let bays = new Array(lvl.bays).fill(null);
    let queue = lvl.queue.slice();

    for (const busId of lvl.order) {
      const bus = jam.find(b => b.id === busId);
      assert.ok(bus, `level ${level}: bus ${busId} missing`);
      assert.ok(BO.busFree(bus, jam, lvl.rows, lvl.cols), `level ${level}: bus ${busId} blocked in reference order`);
      const d = BO.dispatchRaw({ jam, bays, queue, rows: lvl.rows, cols: lvl.cols }, busId);
      assert.ok(d, `level ${level}: dispatch of bus ${busId} failed`);
      const n = BO.normalize({ jam: d.jam, bays: d.bays, queue, rows: lvl.rows, cols: lvl.cols });
      jam = n.jam; bays = n.bays; queue = n.queue;
    }
    assert.ok(BO.isWon({ jam, bays, queue }), `level ${level}: reference play did not win`);
  }
});

test('Bus Out: DFS solver agrees on a small level', () => {
  const lvl = BO.generate(1);
  const state = { jam: lvl.jam, bays: new Array(lvl.bays).fill(null), queue: lvl.queue, rows: lvl.rows, cols: lvl.cols };
  assert.ok(BO.solve(state, 200000), 'level 1 should be solvable by DFS too');
});

test('Bus Out: a matching-color dispatch boards and shrinks the queue', () => {
  const lvl = BO.generate(1);
  const state = BO.normalize({ jam: lvl.jam, bays: new Array(lvl.bays).fill(null), queue: lvl.queue, rows: lvl.rows, cols: lvl.cols });
  const front = state.queue[0];
  const free = BO.freeBuses(state.jam, lvl.rows, lvl.cols);
  assert.ok(free.length > 0, 'no free bus at start');
  const bus = free.find(b => b.color === front) || free[0];
  const d = BO.dispatchRaw(state, bus.id);
  assert.ok(d, 'dispatch failed');
  const next = BO.normalize({ jam: d.jam, bays: d.bays, queue: state.queue, rows: lvl.rows, cols: lvl.cols });
  if (bus.color === front) {
    assert.ok(next.queue.length < state.queue.length || BO.isWon(next), 'matching bus should board front riders');
  }
});

test('Bus Out: dead states are detected', () => {
  const state = {
    jam: [{ id: 0, r: 0, c: 0, dir: 'L', color: 'red', cap: 2 }],
    bays: [{ color: 'blue', seats: 1, id: 9 }],
    queue: ['red', 'red'],
    rows: 4, cols: 5
  };
  assert.ok(!BO.canBoard(state));
  assert.ok(!BO.canAct(state)); // no empty bay
  assert.ok(BO.isDead(state));
});
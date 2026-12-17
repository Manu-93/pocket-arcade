/* Parking Jam — pure game logic (no DOM). Usable from browser and node tests.
 * Level generation is verified: every returned layout is proven solvable by
 * greedy simulation (removing a car can only clear paths for others, so the
 * greedy "remove everything exitable, repeat" procedure is complete). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.ParkingJam = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DIRS = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
  var ARROW = { U: '▲', D: '▼', L: '◀', R: '▶' };
  var DIR_KEYS = ['U', 'D', 'L', 'R'];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function occupiedSet(cars) {
    var s = {};
    for (var i = 0; i < cars.length; i++) s[cars[i].r + ',' + cars[i].c] = true;
    return s;
  }

  /* True if every cell strictly ahead of `car` (in its facing direction)
   * is empty up to the grid edge, i.e. the car can drive straight out. */
  function pathClear(car, occ, size) {
    var d = DIRS[car.dir], r = car.r + d[0], c = car.c + d[1];
    while (r >= 0 && c >= 0 && r < size && c < size) {
      if (occ[r + ',' + c]) return false;
      r += d[0]; c += d[1];
    }
    return true;
  }

  function exitableCars(cars, size) {
    var occ = occupiedSet(cars);
    return cars.filter(function (car) { return pathClear(car, occ, size); });
  }

  /* Greedy solvability check. Returns {solvable, removed} — `removed` is the
   * list of car ids that could never get out (used by the generator to prune). */
  function solvable(cars, size) {
    var list = cars.slice();
    var removedIds = [];
    while (list.length) {
      var exitable = exitableCars(list, size);
      if (!exitable.length) {
        return { solvable: false, removed: list.map(function (c) { return c.id; }) };
      }
      var ids = {};
      exitable.forEach(function (c) { ids[c.id] = true; });
      list = list.filter(function (c) { return !ids[c.id]; });
    }
    return { solvable: true, removed: removedIds };
  }

  /* Generate a verified-solvable lot for `level` (1-based).
   * Deterministic for a given level: same seed => same lot, every time. */
  function generate(level, seed) {
    var rng = mulberry32(seed !== undefined ? seed : level * 7919 + 13);
    var size = Math.min(5 + Math.floor((level - 1) / 4), 8);
    var target = Math.min(7 + (level - 1) * 2, size * size - 6);

    var cells = [];
    for (var r = 0; r < size; r++)
      for (var c = 0; c < size; c++) cells.push([r, c]);

    var best = null;
    for (var attempt = 0; attempt < 40; attempt++) {
      var shuffled = shuffle(cells, rng);
      var want = Math.min(target + 8, shuffled.length);
      var cars = [];
      for (var i = 0; i < want; i++) {
        cars.push({
          id: i,
          r: shuffled[i][0],
          c: shuffled[i][1],
          dir: DIR_KEYS[Math.floor(rng() * 4)]
        });
      }

      // Prune cars that make the lot unsolvable until it is solvable.
      var res = solvable(cars, size);
      while (!res.solvable) {
        var stuck = {};
        res.removed.forEach(function (id) { stuck[id] = true; });
        cars = cars.filter(function (c) { return !stuck[c.id]; });
        res = solvable(cars, size);
      }

      // Top up: try adding more cars while the lot stays solvable.
      var occ = occupiedSet(cars);
      var empties = shuffle(cells.filter(function (cell) {
        return !occ[cell[0] + ',' + cell[1]];
      }), rng);
      var nextId = cars.reduce(function (m, c) { return Math.max(m, c.id); }, -1) + 1;
      for (var k = 0; k < empties.length && cars.length < target; k++) {
        var cand = { id: nextId++, r: empties[k][0], c: empties[k][1], dir: DIR_KEYS[Math.floor(rng() * 4)] };
        var trial = cars.concat([cand]);
        if (solvable(trial, size).solvable) cars = trial;
      }

      if (!best || cars.length > best.cars.length) best = cars;
      if (cars.length >= target) break;
    }

    return { level: level, size: size, cars: best || [] };
  }

  return {
    DIRS: DIRS,
    ARROW: ARROW,
    mulberry32: mulberry32,
    occupiedSet: occupiedSet,
    pathClear: pathClear,
    exitableCars: exitableCars,
    solvable: solvable,
    generate: generate
  };
});
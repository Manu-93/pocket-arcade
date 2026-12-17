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

  /* Generate a verified-solvable, fully crowded lot for `level` (1-based).
   * Deterministic for a given level: same seed => same lot, every time.
   *
   * Crowding strategy — "reverse peel": cars are placed so that every car's
   * exit path is clear of all cars placed BEFORE it. Then the reverse of the
   * placement order is a valid escape sequence (the last car placed has a
   * fully clear path and leaves first), so the lot is always solvable — while
   * the grid can be packed right up to the density cap. */
  function generate(level, seed) {
    var rng = mulberry32(seed !== undefined ? seed : level * 7919 + 13);
    var size = Math.min(5 + Math.floor((level - 1) / 4), 8);
    // density cap ramps with level: ~62% at level 1 up to ~96% later on
    var cap = Math.max(7, Math.floor(size * size * Math.min(0.62 + (level - 1) * 0.045, 0.96)));

    var best = null;
    for (var attempt = 0; attempt < 8; attempt++) {
      var cars = peelFill(size, cap, rng);
      cars = polish(size, cap, cars, rng);
      if (!best || cars.length > best.length) best = cars;
      if (best.length >= cap) break;
    }

    // Safety net (construction already guarantees solvability): drop any stuck car.
    var res = solvable(best, size);
    while (!res.solvable) {
      var stuck = {};
      res.removed.forEach(function (id) { stuck[id] = true; });
      best = best.filter(function (c) { return !stuck[c.id]; });
      res = solvable(best, size);
    }
    // re-id contiguously after any pruning
    best.forEach(function (c, i) { c.id = i; });

    return { level: level, size: size, cars: best || [] };
  }

  /* Pack the lot: repeatedly sweep empty cells and place a car whenever one of
   * its directions has a path clear of all already-placed cars. Stops when the
   * cap is reached or no further car can be added without breaking solvability. */
  function peelFill(size, cap, rng) {
    var placed = [];
    var occ = {};
    while (placed.length < cap) {
      var empties = [];
      for (var r = 0; r < size; r++)
        for (var c = 0; c < size; c++)
          if (!occ[r + ',' + c]) empties.push([r, c]);
      empties = shuffle(empties, rng);
      var added = 0;
      for (var i = 0; i < empties.length && placed.length < cap; i++) {
        var dirs = shuffle(DIR_KEYS, rng);
        for (var d = 0; d < 4; d++) {
          var car = { id: placed.length, r: empties[i][0], c: empties[i][1], dir: dirs[d] };
          if (pathClear(car, occ, size)) {
            placed.push(car);
            occ[car.r + ',' + car.c] = true;
            added++;
            break;
          }
        }
      }
      if (!added) break; // jammed: every empty cell is walled in
    }
    return placed;
  }

  /* Polish phase: peel-fill jams when every empty cell is walled in, but a lot
   * can still accept more cars if their escape fits SOME order (not necessarily
   * the peel order). Try each empty cell; keep the car only if the lot stays
   * solvable under the greedy check. */
  function polish(size, cap, cars, rng) {
    cars = cars.slice();
    while (cars.length < cap) {
      var occ = occupiedSet(cars);
      var empties = shuffle(cellsExcept(size, occ), rng);
      var added = 0;
      var nextId = cars.reduce(function (m, c) { return Math.max(m, c.id); }, -1) + 1;
      for (var i = 0; i < empties.length && cars.length < cap; i++) {
        var dir = DIR_KEYS[Math.floor(rng() * 4)];
        var cand = { id: nextId++, r: empties[i][0], c: empties[i][1], dir: dir };
        if (solvable(cars.concat([cand]), size).solvable) {
          cars.push(cand);
          added++;
        }
      }
      if (!added) break;
    }
    return cars;
  }

  function allCells(size) {
    var cells = [];
    for (var r = 0; r < size; r++)
      for (var c = 0; c < size; c++) cells.push([r, c]);
    return cells;
  }

  function cellsExcept(size, occ) {
    return allCells(size).filter(function (cell) {
      return !occ[cell[0] + ',' + cell[1]];
    });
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
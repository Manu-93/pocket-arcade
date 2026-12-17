/* Bus Out — pure game logic (no DOM).
 * Buses stuck in a jam grid; tap a bus whose lane to the edge is clear to
 * dispatch it into a station bay. The passenger queue boards in STRICT order:
 * only the front riders can board, and only a parked bus of their color with
 * a free seat takes them. A full bus departs and frees its bay.
 * Levels are generated CONSTRUCTIVELY: a winning dispatch order is computed
 * first, then buses are placed so that order is executable on the grid. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.BusOut = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var COLORS = ['red', 'blue', 'green', 'yellow', 'purple'];
  var COLOR_HEX = {
    red: '#ff6b6b', blue: '#4d96ff', green: '#5eeb8c',
    yellow: '#ffe66d', purple: '#a78bfa'
  };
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

  function occupiedSet(jam) {
    var s = {};
    for (var i = 0; i < jam.length; i++) s[jam[i].r + ',' + jam[i].c] = true;
    return s;
  }

  function busFree(bus, jam, rows, cols) {
    var occ = occupiedSet(jam);
    var d = DIRS[bus.dir], r = bus.r + d[0], c = bus.c + d[1];
    while (r >= 0 && c >= 0 && r < rows && c < cols) {
      if (occ[r + ',' + c]) return false;
      r += d[0]; c += d[1];
    }
    return true;
  }

  function freeBuses(jam, rows, cols) {
    return jam.filter(function (b) { return busFree(b, jam, rows, cols); });
  }

  function emptyBayIndex(bays) {
    for (var i = 0; i < bays.length; i++) if (bays[i] === null) return i;
    return -1;
  }

  /* Forced auto-boarding: front riders board matching parked buses with free
   * seats; full buses depart. When the queue empties, leftover buses leave. */
  function board(state) {
    var bays = state.bays.map(function (b) { return b ? { color: b.color, seats: b.seats, cap: b.cap, id: b.id } : null; });
    var queue = state.queue.slice();
    var boarded = 0;
    while (queue.length) {
      var front = queue[0];
      var idx = -1;
      for (var i = 0; i < bays.length; i++) {
        if (bays[i] && bays[i].color === front && bays[i].seats > 0) { idx = i; break; }
      }
      if (idx === -1) break;
      bays[idx].seats--;
      queue.shift();
      boarded++;
      if (bays[idx].seats === 0) bays[idx] = null; // full bus departs
    }
    if (!queue.length) bays = bays.map(function () { return null; });
    return { jam: state.jam, bays: bays, queue: queue, boarded: boarded };
  }

  function normalize(state) {
    var r = board(state);
    return { jam: r.jam, bays: r.bays, queue: r.queue, rows: state.rows, cols: state.cols };
  }

  /* Raw dispatch without boarding: bus must be free and a bay must exist. */
  function dispatchRaw(state, busId) {
    var bus = null;
    for (var i = 0; i < state.jam.length; i++) if (state.jam[i].id === busId) bus = state.jam[i];
    if (!bus || !busFree(bus, state.jam, state.rows, state.cols)) return null;
    var bayIdx = emptyBayIndex(state.bays);
    if (bayIdx === -1) return null;
    var bays = state.bays.slice();
    bays[bayIdx] = { color: bus.color, seats: bus.cap, cap: bus.cap, id: bus.id };
    var jam = state.jam.filter(function (b) { return b.id !== busId; });
    return { jam: jam, bays: bays };
  }

  function canBoard(state) {
    if (!state.queue.length) return false;
    var front = state.queue[0];
    return state.bays.some(function (b) { return b && b.color === front && b.seats > 0; });
  }

  /* On a NORMALIZED state the only player action is dispatching a free bus
   * into an empty bay (boarding already happened automatically). */
  function canAct(state) {
    return freeBuses(state.jam, state.rows, state.cols).length > 0 && emptyBayIndex(state.bays) !== -1;
  }

  function isWon(state) {
    return state.queue.length === 0 && state.jam.length === 0;
  }

  function isDead(state) {
    return !canBoard(state) && !canAct(state);
  }

  function stateKey(state) {
    var jam = state.jam.map(function (b) { return b.r + ',' + b.c + ',' + b.dir + ',' + b.color; }).sort().join(';');
    var bays = state.bays.map(function (b) { return b ? b.color + b.seats : '-'; }).join(',');
    return jam + '|' + bays + '|' + state.queue.join(',');
  }

  /* Budgeted DFS solver with memoization. Returns true if the level can be
   * completed from `state` (which is normalized first). */
  function solve(state, budget) {
    budget = budget || 200000;
    var memo = {};
    var nodes = 0;
    var s = normalize(state);

    function dfs(st) {
      if (isWon(st)) return true;
      if (!canAct(st)) return false;
      var key = stateKey(st);
      if (memo[key]) return false;
      memo[key] = true;
      if (++nodes > budget) return false;
      var free = freeBuses(st.jam, st.rows, st.cols);
      for (var i = 0; i < free.length; i++) {
        var d = dispatchRaw(st, free[i].id);
        if (!d) continue;
        if (dfs(normalize({ jam: d.jam, bays: d.bays, queue: st.queue, rows: st.rows, cols: st.cols }))) return true;
      }
      return false;
    }
    return dfs(s);
  }

  /* Reference playthrough: always dispatch a bus matching the front of the
   * queue (boarding happens automatically). Returns the dispatch order (bus
   * ids) or null when the mix gets stuck (bays fill before their color
   * comes up) — the generator then retries with a fresh mix. */
  function referenceOrder(buses, queue, baysCount) {
    var undispatched = buses.map(function (b, i) { return { id: i, color: b.color, cap: b.cap }; });
    var queueLeft = queue.slice();
    var bays = [];
    for (var i = 0; i < baysCount; i++) bays.push(null);
    var order = [];

    function autoBoard() {
      var changed = true;
      while (changed && queueLeft.length) {
        changed = false;
        var front = queueLeft[0];
        for (var i = 0; i < bays.length; i++) {
          if (bays[i] && bays[i].color === front && bays[i].seats > 0) {
            bays[i].seats--;
            queueLeft.shift();
            changed = true;
            if (bays[i].seats === 0) bays[i] = null;
            break; // re-check the (possibly new) front
          }
        }
      }
    }

    while (queueLeft.length) {
      autoBoard();
      if (!queueLeft.length) break;
      var front = queueLeft[0];
      var bus = null;
      for (var j = 0; j < undispatched.length; j++) {
        if (!undispatched[j].dispatched && undispatched[j].color === front) {
          bus = undispatched[j];
          bus.dispatched = true;
          break;
        }
      }
      if (!bus) return null; // cannot happen with exact-fit capacities
      var bayIdx = -1;
      for (var k = 0; k < bays.length; k++) if (bays[k] === null) { bayIdx = k; break; }
      if (bayIdx === -1) return null; // bays full — retry a different mix
      bays[bayIdx] = { color: bus.color, seats: bus.cap, cap: bus.cap, id: bus.id };
      order.push(bus.id);
    }
    return order;
  }

  /* Place buses so the reference order is executable on the grid: a bus at
   * reference position i must have a clear lane while every later bus is
   * still parked. Placing in REVERSE reference order enforces exactly that
   * (a bus only has to dodge the buses placed before it). */
  function placeGrid(order, buses, rows, cols, rng) {
    var taken = {};
    var jam = [];
    var cells = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) cells.push([r, c]);

    function pathEmpty(cell, dir) {
      var d = DIRS[dir], rr = cell[0] + d[0], cc = cell[1] + d[1];
      while (rr >= 0 && cc >= 0 && rr < rows && cc < cols) {
        if (taken[rr + ',' + cc]) return false;
        rr += d[0]; cc += d[1];
      }
      return true;
    }

    for (var i = order.length - 1; i >= 0; i--) {
      var busId = order[i];
      var b = buses[busId];
      var spots = shuffle(cells, rng);
      var placedBus = null;
      for (var s = 0; s < spots.length && !placedBus; s++) {
        if (taken[spots[s][0] + ',' + spots[s][1]]) continue; // cell occupied
        var dirs = shuffle(DIR_KEYS, rng);
        for (var di = 0; di < dirs.length; di++) {
          if (pathEmpty(spots[s], dirs[di])) {
            placedBus = { id: busId, r: spots[s][0], c: spots[s][1], dir: dirs[di], color: b.color, cap: b.cap };
            break;
          }
        }
      }
      if (!placedBus) return null; // no room — retry the round
      taken[placedBus.r + ',' + placedBus.c] = true;
      jam.push(placedBus);
    }
    jam.sort(function (a, b) { return a.id - b.id; });
    return jam;
  }

  /* Generate a verified level. Deterministic for a given level.
   * Solvability is CONSTRUCTIVE: a winning dispatch order is computed first,
   * then buses are placed so that order is executable on the grid. */
  function generate(level, seed) {
    var rng = mulberry32(seed !== undefined ? seed : level * 104729 + 7);
    var nColors = Math.min(3 + Math.floor((level - 1) / 5), 5);
    var colors = shuffle(COLORS, rng).slice(0, nColors);
    var bays = level <= 2 ? 2 : level <= 8 ? 3 : 4;
    var rows = Math.min(4 + Math.floor(level / 3), 6);
    var cols = Math.min(5 + Math.floor(level / 3), 7);
    var busCount = Math.min(5 + level, 12);

    for (var round = 0; round < 40; round++) {
      // Every color gets at least one bus; capacities 2..4.
      var buses = [];
      for (var ci = 0; ci < colors.length; ci++) {
        buses.push({ color: colors[ci], cap: 2 + Math.floor(rng() * 3) });
      }
      while (buses.length < busCount) {
        buses.push({ color: colors[Math.floor(rng() * colors.length)], cap: 2 + Math.floor(rng() * 3) });
      }
      buses = shuffle(buses, rng);

      // Queue: exactly the sum of capacities per color (perfect fit), shuffled.
      var queue = [];
      buses.forEach(function (b) {
        for (var s = 0; s < b.cap; s++) queue.push(b.color);
      });
      queue = shuffle(queue, rng);
      if (queue.length > 34) continue; // keep levels snappy

      var order = referenceOrder(buses, queue, bays);
      if (!order) continue;

      var jam = placeGrid(order, buses, rows, cols, rng);
      if (!jam) continue;

      return { level: level, rows: rows, cols: cols, bays: bays, jam: jam, queue: queue, order: order };
    }
    // Practically unreachable; fall back to a tiny guaranteed level.
    return {
      level: level, rows: 4, cols: 5, bays: 3,
      jam: [
        { id: 0, r: 3, c: 0, dir: 'L', color: 'red', cap: 2 },
        { id: 1, r: 0, c: 4, dir: 'R', color: 'blue', cap: 2 }
      ],
      queue: ['red', 'red', 'blue', 'blue'],
      order: [0, 1]
    };
  }

  return {
    COLORS: COLORS,
    COLOR_HEX: COLOR_HEX,
    DIRS: DIRS,
    ARROW: ARROW,
    mulberry32: mulberry32,
    busFree: busFree,
    freeBuses: freeBuses,
    board: board,
    normalize: normalize,
    dispatchRaw: dispatchRaw,
    canBoard: canBoard,
    canAct: canAct,
    isWon: isWon,
    isDead: isDead,
    solve: solve,
    referenceOrder: referenceOrder,
    generate: generate
  };
});
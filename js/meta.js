/* Pocket Arcade — meta progression (browser layer).
 * Pure rules live in js/meta-logic.js (window.MetaLogic); this file is only
 * storage (Store), DOM and juice. Loaded after common.js (+ badges.js on the
 * hub); on the hub it renders season pass / wardrobe / recap cards, on game
 * pages PA.meta.onWin() is hooked into PA.afterWin by common.js.
 * Rule: nothing in here may ever throw into gameplay — every entry point is
 * try/caught, and the whole system stays dark if MetaLogic is missing. */
(function () {
  'use strict';
  var ML = window.MetaLogic;
  if (!ML) return;
  var PA = (window.PA = window.PA || {});
  var KEY = 'm.meta';
  var GAMES = ['parking', 'busout', 'lights', 'g2048'];
  var GAME_NAMES = { parking: 'Parking Jam', busout: 'Bus Out', lights: 'Lights Out', g2048: '2048' };
  var RARITY_COLOR = { common: '#8f9bb0', rare: '#4da3ff', epic: '#a78bfa' };
  var CATS = ['hat', 'topper', 'theme', 'frame', 'confetti'];
  var HINTS = {
    hat_cap: 'Season tier 2',
    topper_balloon: 'Season tier 4 · 10 total wins',
    frame_gold: 'Season tier 6 · first landmark',
    hat_party: 'Season tier 8',
    theme_sunset: 'Season tier 10 · surprise chest',
    theme_ocean: '50 total wins',
    hat_crown: 'Surprise chest',
    frame_rainbow: 'Surprise chest',
    topper_star: 'Surprise chest',
    conf_hearts: 'Surprise chest'
  };

  function todayKey() { return new Date().toISOString().slice(0, 10); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) { if (window.showToast) window.showToast(msg); }
  function banner(msg) { if (PA.banner) PA.banner(msg); }
  function sfx(name) {
    if (!window.SFX || !SFX[name]) return;
    try { SFX[name](); } catch (e) { /* sound is never fatal */ }
  }

  /* ---------- state ---------- */
  function defaults() {
    return {
      season: -1, xp: 0, claimed: {},          /* season pass */
      sparks: 0, sparkDay: {},                  /* chest currency (+daily ledger) */
      chests: 0,                                /* chests opened (flavour) */
      cosmetics: [],                            /* owned cosmetic ids */
      equipped: { hat: null, theme: null, frame: null, topper: null, confetti: null },
      milestones: {},                           /* granted milestone rewards */
      freezeUsed: {},                           /* dateKey -> true (streak freezes) */
      dayWins: {},                              /* dateKey -> {game: n} (recap, 14d) */
      giftDay: null,                            /* dateKey of lucky-city gift chest */
      recapSeen: null                           /* week key of last auto recap */
    };
  }
  function load() {
    var m = Store.get(KEY, null);
    if (!m || typeof m !== 'object') m = defaults();
    var d = defaults(), k;
    for (k in d) if (!(k in m)) m[k] = d[k];
    return m;
  }
  function save(m) { Store.set(KEY, m); }
  function isHub() { return !!document.getElementById('season-mount'); }

  function seasonRoll(m) {
    var idx = ML.seasonIndex(todayKey());
    if (m.season !== idx) {
      m.season = idx; m.xp = 0; m.claimed = {};
      save(m);
      return true;
    }
    return false;
  }

  /* ---------- streak freezes ---------- */
  function dailyMap() {
    var days = (window.Metrics && Metrics.dailyDays) ? Metrics.dailyDays() : [];
    var map = {};
    for (var i = 0; i < days.length; i++) map[days[i]] = true;
    return map;
  }
  /* Apply earned freezes to streak gaps; returns {consumed, balance, earned}. */
  function reconcile(m) {
    var dm = dailyMap();
    var earned = ML.freezesEarned(Object.keys(dm).length);
    var r = ML.reconcileFreezes(dm, m.freezeUsed, earned, todayKey());
    if (r.consumed > 0) {
      for (var k in r.used) m.freezeUsed[k] = true;
      save(m);
    }
    return { consumed: r.consumed, balance: r.balance, earned: earned };
  }
  function freezeBalance(m) {
    var earned = ML.freezesEarned(Object.keys(dailyMap()).length);
    var used = 0, k;
    for (k in m.freezeUsed) used++;
    return Math.max(0, earned - used);
  }
  /* Freeze-aware streak: a day covered by a freeze counts as active. */
  function freezeStreak(m) {
    var dm = dailyMap();
    var t = new Date();
    var tk = t.toISOString().slice(0, 10);
    if (!dm[tk] && !m.freezeUsed[tk]) t = new Date(t.getTime() - 864e5);
    var n = 0;
    for (var i = 0; i < 60; i++) {
      var k = t.toISOString().slice(0, 10);
      if (dm[k] || m.freezeUsed[k]) n++;
      else break;
      t = new Date(t.getTime() - 864e5);
    }
    return n;
  }

  /* ---------- cosmetics ---------- */
  function owns(m, id) { return m.cosmetics.indexOf(id) >= 0; }
  function grantCosmetic(m, id) {
    if (!owns(m, id) && ML.cosmetic(id)) { m.cosmetics.push(id); return true; }
    return false;
  }
  function equip(id) {
    var m = load();
    var c = ML.cosmetic(id);
    if (!c || !owns(m, id)) return;
    m.equipped[c.cat] = (m.equipped[c.cat] === id) ? null : id; /* tap again = unequip */
    save(m);
    applyCosmetics(m);
    if (isHub()) renderAll();
  }
  function applyCosmetics(m) {
    var root = document.documentElement;
    var theme = m.equipped.theme;
    if (theme === 'theme_sunset') root.setAttribute('data-theme', 'sunset');
    else if (theme === 'theme_ocean') root.setAttribute('data-theme', 'ocean');
    else root.removeAttribute('data-theme');
    var frame = m.equipped.frame;
    if (frame === 'frame_gold') root.setAttribute('data-frame', 'gold');
    else if (frame === 'frame_rainbow') root.setAttribute('data-frame', 'rainbow');
    else root.removeAttribute('data-frame');
    paintAvatar(m);
  }
  /* ---------- cosmetics + buddy mascot ---------- */
  /* The buddy is the player's little companion — a tiny person drawn fresh
   * from the equipped cosmetics: theme = the sky disc behind him, frame =
   * his ring, hat + topper ride on his head. Pure markup, reusable anywhere
   * (hub chip, wardrobe stage, journey widget on game pages). */
  /* One little person: hair + tuft, face with eyes/blush/smile, a neck, a coral
   * tee, arms with hands, legs with shoes. Big-head chibi proportions so he stays
   * readable at 30px. Every part overlaps its neighbour (arms/legs tuck UNDER the
   * torso, the neck bridges chin to collar) so nothing looks detached. Colors are
   * fixed on purpose — cosmetics decorate him, they never repaint him. */
  var PERSON_SVG =
    '<svg class="pb-person" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
    /* legs + shoes first: they start high (y44) so the torso hem covers the tops */
    '<rect x="24" y="44" width="6" height="14" rx="3" fill="#4a5d8a"/>' +
    '<rect x="34" y="44" width="6" height="14" rx="3" fill="#4a5d8a"/>' +
    '<rect x="22.5" y="55" width="9" height="5" rx="2.5" fill="#2f3e5c"/>' +
    '<rect x="32.5" y="55" width="9" height="5" rx="2.5" fill="#2f3e5c"/>' +
    /* arms next: shoulders tuck under the shirt, hands at the ends */
    '<g transform="rotate(20 24 38)"><rect x="16.5" y="36" width="7.5" height="14" rx="3.75" fill="#ff9f68"/><circle cx="20.25" cy="50.5" r="3.3" fill="#ffd9b8"/></g>' +
    '<g transform="rotate(-20 40 38)"><rect x="40" y="36" width="7.5" height="14" rx="3.75" fill="#ff9f68"/><circle cx="43.75" cy="50.5" r="3.3" fill="#ffd9b8"/></g>' +
    /* neck: bridges the chin down to the collar (torso + face cover its ends) */
    '<rect x="29" y="29" width="6" height="8" rx="2" fill="#ffd9b8"/>' +
    /* torso: collar at y34, hem at y50 covers the leg tops */
    '<rect x="21" y="34" width="22" height="16" rx="7" fill="#ff9f68"/>' +
    /* hair + tuft + face: the chin rests on the collar */
    '<circle cx="32" cy="17" r="14" fill="#6b4f3a"/>' +
    '<ellipse cx="34" cy="4" rx="4.4" ry="2.7" fill="#6b4f3a" transform="rotate(-18 34 4)"/>' +
    '<circle cx="32" cy="19" r="12.5" fill="#ffd9b8"/>' +
    '<circle cx="27.4" cy="19.5" r="2.1" fill="#26243e"/><circle cx="26.7" cy="18.8" r="0.75" fill="#fff"/>' +
    '<circle cx="36.6" cy="19.5" r="2.1" fill="#26243e"/><circle cx="35.9" cy="18.8" r="0.75" fill="#fff"/>' +
    '<circle cx="23.6" cy="24" r="2.5" fill="#ff9db8" opacity=".75"/>' +
    '<circle cx="40.4" cy="24" r="2.5" fill="#ff9db8" opacity=".75"/>' +
    '<path d="M28.8,25.5 Q32,29 35.2,25.5" stroke="#26243e" stroke-width="1.7" fill="none" stroke-linecap="round"/>' +
    '</svg>';
  function mascotHTML(m, size) {
    var eq = (m && m.equipped) || {};
    var hat = eq.hat ? ML.cosmetic(eq.hat) : null;
    var topper = eq.topper ? ML.cosmetic(eq.topper) : null;
    var cls = 'pa-buddy pa-buddy--' + (size || 'sm');
    if (eq.theme === 'theme_sunset') cls += ' pb-sunset';
    else if (eq.theme === 'theme_ocean') cls += ' pb-ocean';
    if (eq.frame === 'frame_gold') cls += ' pb-gold';
    else if (eq.frame === 'frame_rainbow') cls += ' pb-rainbow';
    return '<span class="' + cls + '" role="img" aria-label="Your buddy">' +
      PERSON_SVG +
      (hat ? '<span class="pb-hat">' + hat.icon + '</span>' : '') +
      (topper ? '<span class="pb-topper">' + topper.icon + '</span>' : '') +
      '</span>';
  }
  function paintAvatar(m) {
    var el = document.getElementById('avatar-chip');
    if (!el) return;
    el.innerHTML = mascotHTML(m, 'xs');
  }
  /* Equipped confetti cosmetic: extra heart-coloured burst after every PA.celebrate. */
  function wrapConfetti() {
    if (wrapConfetti.done || !PA.celebrate) return;
    wrapConfetti.done = true;
    var orig = PA.celebrate;
    PA.celebrate = function () {
      orig.apply(this, arguments);
      var m;
      try { m = load(); } catch (e) { return; }
      if (m.equipped.confetti === 'conf_hearts' && PA.confetti) {
        setTimeout(function () {
          PA.confetti(window.innerWidth / 2, window.innerHeight * 0.35, 26,
            ['#ff6b9d', '#ff9db8', '#ffd166', '#ffffff']);
        }, 260);
      }
    };
  }

  /* ---------- rewards & chests ---------- */
  function applyReward(m, reward) {
    if (reward.type === 'sparks') {
      m.sparks += reward.amount;
      m.sparkDay[todayKey()] = (m.sparkDay[todayKey()] || 0) + reward.amount;
      prune(m);
      save(m);
      return { kind: 'sparks', text: '✨ ' + reward.amount + ' sparkles' };
    }
    if (reward.type === 'cosmetic') {
      var c = ML.cosmetic(reward.id);
      var isNew = grantCosmetic(m, reward.id);
      save(m);
      return { kind: 'cosmetic', text: c ? c.icon + ' ' + c.name : reward.id, isNew: isNew, cosmetic: c };
    }
    /* confetti wrap */
    wrapConfetti();
    if (!owns(m, 'conf_hearts')) grantCosmetic(m, 'conf_hearts');
    m.equipped.confetti = 'conf_hearts';
    save(m);
    return { kind: 'confetti', text: '🎊 Heart confetti equipped!' };
  }
  function prune(m) {
    var cut = ML.dayKey(new Date(Date.now() - 14 * 864e5));
    var k;
    for (k in m.sparkDay) if (k < cut) delete m.sparkDay[k];
    for (k in m.dayWins) if (k < cut) delete m.dayWins[k];
  }
  function openChest(reward) {
    var ov = document.createElement('div');
    ov.className = 'meta-overlay';
    ov.innerHTML =
      '<div class="chest-card">' +
      '<div class="chest-box">🎁</div>' +
      '<div class="chest-title">Surprise chest!</div>' +
      '<div class="chest-reward">' + esc(reward.text) + '</div>' +
      (reward.kind === 'cosmetic' && reward.isNew
        ? '<div class="chest-new">NEW — open the wardrobe to equip it</div>' : '') +
      '<button class="btn chest-btn" type="button">Nice! ✨</button>' +
      '</div>';
    document.body.appendChild(ov);
    requestAnimationFrame(function () { ov.classList.add('show'); });
    var pal = null;
    if (reward.cosmetic) pal = [RARITY_COLOR[reward.cosmetic.rarity] || '#ffd166', '#ffd166', '#ffffff'];
    if (PA.confetti) PA.confetti(window.innerWidth / 2, window.innerHeight * 0.4, 26, pal);
    sfx('win');
    ov.addEventListener('click', function () {
      ov.classList.remove('show');
      setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 250);
    });
  }

  /* ---------- win hook (called by common.js afterWin) ---------- */
  function onWin(game, stars) {
    try {
      var m = load();
      var rolled = seasonRoll(m);
      if (rolled) toast('🎫 A new season begins — fresh rewards!');
      var tk = todayKey();
      var lucky = ML.luckyFor(tk);
      var luckyXp = !!lucky && lucky.id === 'xp';
      var gain = ML.xpForWin(stars || 1, luckyXp);
      var tierBefore = ML.tierFor(m.xp);
      var wasGoal = ML.journeyComplete(m.xp); /* did this win complete the season road? */
      m.xp += gain;
      var dw = m.dayWins[tk] || (m.dayWins[tk] = {});
      dw[game] = (dw[game] || 0) + 1;
      prune(m);
      save(m);
      var tierAfter = ML.tierFor(m.xp);

      toast('+' + gain + ' XP' + (luckyXp ? ' 🍀' : ''));
      if (tierAfter > tierBefore) banner('🎫 Season tier ' + tierAfter + ' reached!');

      /* surprise chest: guaranteed on a fresh daily completion, else ML.chanceFor */
      var nd = Store.get('m.newDaily.' + tk, null);
      var isDaily = !!nd && nd === game;
      if (isDaily) Store.set('m.newDaily.' + tk, null);
      m.chests++;
      var chance = ML.chanceFor(isDaily);
      if (lucky && lucky.id === 'chest') chance = Math.min(1, chance * 2);
      if (Math.random() < chance) {
        var res = applyReward(m, ML.rollChest(Math.random));
        setTimeout(function () { openChest(res); }, 1200);
      }
      save(m);

      /* lucky-city day: one free gift chest on the first win of the day */
      if (lucky && lucky.id === 'city' && m.giftDay !== tk) {
        m.giftDay = tk;
        save(m);
        setTimeout(function () {
          banner('🍀 Lucky day gift!');
          openChest(applyReward(load(), ML.rollChest(Math.random)));
        }, 2400);
      }

      checkMilestones();
      paintJourney(m); /* buddy walks a step closer to the goal */
      if (!wasGoal && ML.journeyComplete(m.xp)) banner('🏆 Your buddy reached the season goal!');
      if (isHub()) renderAll();
    } catch (e) { /* meta must never break gameplay */ }
  }

  function checkMilestones() {
    try {
      var m = load();
      var st = Store.get('m.stats', {});
      var totalWins = 0, landmarks = 0, g;
      for (var i = 0; i < GAMES.length; i++) {
        g = GAMES[i];
        var wins = (st[g] && st[g].wins) || 0;
        totalWins += wins;
        if (window.CITY && CITY.stageFor) landmarks += CITY.stageFor(wins);
      }
      var guard = 0;
      while (guard++ < 10) {
        var id = ML.milestoneUnlock({ totalWins: totalWins, landmarks: landmarks }, m.milestones);
        if (!id) break;
        m.milestones[id] = true;
        var isNew = grantCosmetic(m, id);
        save(m);
        if (isNew) {
          var c = ML.cosmetic(id);
          if (c) toast('🎁 Milestone reward: ' + c.icon + ' ' + c.name + '!');
        }
      }
    } catch (e) { /* non-fatal */ }
  }

  /* ---------- season pass UI ---------- */
  function hasClaimable(m) {
    var tier = ML.tierFor(m.xp);
    for (var t = 1; t <= tier; t++) if (!m.claimed[t]) return true;
    return false;
  }
  function claimTier(tier, m) {
    m = m || load();
    var reward = ML.tierReward(tier);
    if (!reward || m.claimed[tier]) return null;
    if (ML.tierFor(m.xp) < tier) return null;
    m.claimed[tier] = true;
    var res = applyReward(m, reward);
    save(m);
    return res;
  }
  function claimAll() {
    var m = load();
    var got = [];
    for (var t = 1; t <= 10; t++) {
      var res = claimTier(t, m);
      if (res) got.push(res);
    }
    if (got.length) {
      var texts = [];
      for (var i = 0; i < got.length; i++) texts.push(got[i].text);
      toast('Claimed: ' + texts.join(' · '));
      if (PA.celebrate) PA.celebrate();
      sfx('win');
      if (isHub()) renderAll();
    }
    return got;
  }
  function renderSeason() {
    var mount = document.getElementById('season-mount');
    if (!mount) return;
    var m = load();
    var idx = ML.seasonIndex(todayKey());
    var day = ML.seasonDay(todayKey());
    var tier = ML.tierFor(m.xp);
    var xpInTier = m.xp - tier * 60;
    var pct = Math.max(0, Math.min(100, Math.round(xpInTier / 60 * 100)));
    var track = '';
    for (var t = 1; t <= 10; t++) {
      var rw = ML.tierReward(t);
      var reached = tier >= t;
      var claimed = !!m.claimed[t];
      var c = rw && rw.type === 'cosmetic' ? ML.cosmetic(rw.id) : null;
      /* every tile reads the same: icon on top, tier number below —
         sparkle tiles slot their amount in between, nothing shifts */
      var icon = '?', amt = '';
      if (rw) {
        if (rw.type === 'sparks') { icon = '✨'; amt = '<span class="tn-amt">' + rw.amount + '</span>'; }
        else if (c) { icon = c.icon; }
        else { icon = '🎊'; }
      }
      var tip = c ? c.name : rw && rw.type === 'sparks' ? rw.amount + ' sparkles' : 'Heart confetti';
      track += '<button class="tier-node' + (reached ? ' reached' : '') +
        (claimed ? ' claimed' : '') + (reached && !claimed ? ' claimable' : '') +
        '" data-tier="' + t + '" type="button" title="' + esc(tip) + '">' +
        '<span class="tn-icon">' + (claimed ? '✓' : icon) + '</span>' +
        (claimed ? '' : amt) +
        '<span class="tn-num">' + t + '</span></button>';
    }
    var canClaim = hasClaimable(m);
    mount.innerHTML =
      '<div class="season-head">' +
      '<span class="season-name">Season ' + (idx + 1) + '</span>' +
      '<span class="season-day">Day ' + day + '/28</span>' +
      '<span class="season-sparks">✨ ' + m.sparks + '</span>' +
      '</div>' +
      '<div class="season-bar"><i style="width:' + pct + '%"></i>' +
      '<span class="sb-label">' + (tier < 10 ? 'Tier ' + tier + ' · ' + (60 - xpInTier) + ' XP to next' : 'Tier 10 · MAX') + '</span></div>' +
      '<div class="season-track">' + track + '</div>' +
      '<div class="season-foot"><button class="btn claim-all' + (canClaim ? ' primary' : '') + '" type="button"' +
      (canClaim ? '' : ' disabled') + '>Claim all</button></div>';
    var nodes = mount.querySelectorAll('.tier-node');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].addEventListener('click', (function (btn) {
        return function () {
          var t = parseInt(btn.getAttribute('data-tier'), 10);
          var res = claimTier(t);
          if (res) { toast('Claimed: ' + res.text); sfx('win'); renderAll(); }
          else if (ML.tierFor(load().xp) < t) toast('Reach tier ' + t + ' first!');
          else toast('Already claimed.');
        };
      })(nodes[i]));
    }
    var btn = mount.querySelector('.claim-all');
    if (btn) btn.addEventListener('click', claimAll);
  }

  /* ---------- wardrobe ---------- */
  function renderWardrobeCard() {
    var mount = document.getElementById('wardrobe-mount');
    if (!mount) return;
    var m = load();
    mount.innerHTML =
      '<div class="wd-summary"><span id="avatar-chip" class="avatar-chip"></span>' +
      '<span class="wd-owned">' + m.cosmetics.length + '/' + ML.COSMETICS.length + ' collected</span></div>' +
      '<button class="btn wd-open" type="button">🎩 Open wardrobe</button>';
    paintAvatar(m);
    mount.querySelector('.wd-open').addEventListener('click', openWardrobe);
  }
  function openWardrobe() {
    var ov = document.createElement('div');
    ov.className = 'meta-overlay';
    ov.innerHTML = '<div class="wardrobe-card">' +
      '<div class="wd-head">🎩 Wardrobe <span class="wd-count"></span></div>' +
      '<div class="wd-stage"></div>' +
      '<div class="wd-list"></div>' +
      '<button class="btn wd-close" type="button">Done</button></div>';
    document.body.appendChild(ov);
    requestAnimationFrame(function () { ov.classList.add('show'); });
    ov.querySelector('.wd-close').addEventListener('click', function () { closeOverlay(ov); });
    updateWardrobe(ov, false);
  }
  /* Re-render the wardrobe in place: equipping updates the big buddy
   * preview live (with a happy hop) instead of closing + reopening. */
  function updateWardrobe(ov, hop) {
    var m = load();
    var stage = ov.querySelector('.wd-stage');
    if (stage) {
      stage.innerHTML = '<span class="wd-stage-buddy' + (hop ? ' pb-hop' : '') + '">' +
        mascotHTML(m, 'lg') + '</span>' +
        '<span class="wd-stage-name">Your buddy</span>';
    }
    var count = ov.querySelector('.wd-count');
    if (count) count.textContent = m.cosmetics.length + '/' + ML.COSMETICS.length;
    var rows = '';
    for (var ci = 0; ci < CATS.length; ci++) {
      var cat = CATS[ci];
      var list = ML.byCategory(cat);
      rows += '<div class="wd-cat">' + cat.toUpperCase() + '</div>';
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        var owned = owns(m, c.id);
        var eq = m.equipped[cat] === c.id;
        rows += '<div class="wd-row' + (owned ? '' : ' locked') + (eq ? ' equipped' : '') +
          '" data-id="' + c.id + '">' +
          '<span class="wd-icon">' + c.icon + '</span>' +
          '<span class="wd-name">' + esc(c.name) + '</span>' +
          '<span class="wd-rarity" style="color:' + RARITY_COLOR[c.rarity] + '">' + c.rarity + '</span>' +
          '<span class="wd-state">' + (eq ? 'Equipped ✓' : owned ? 'Equip' : '🔒 ' + esc(HINTS[c.id] || 'Surprise chest')) + '</span>' +
          '</div>';
      }
    }
    var listEl = ov.querySelector('.wd-list');
    listEl.innerHTML = rows;
    var rowEls = listEl.querySelectorAll('.wd-row');
    for (var ri = 0; ri < rowEls.length; ri++) {
      rowEls[ri].addEventListener('click', (function (row) {
        return function () {
          var id = row.getAttribute('data-id');
          if (!owns(load(), id)) { toast('🔒 ' + (HINTS[id] || 'Keep playing!')); return; }
          equip(id);
          updateWardrobe(ov, true); /* hop! preview updates live */
        };
      })(rowEls[ri]));
    }
  }
  function closeOverlay(ov) {
    ov.classList.remove('show');
    setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 250);
  }

  /* ---------- journey widget 🚶 ---------- */
  /* Injected on game pages: the buddy walks the season road from 🏠 to
   * the 🏆 goal. His position = season XP progress, so every win moves
   * him a step closer to the final goal. Pointer-events off — he never
   * blocks play. */
  function injectJourney() {
    if (isHub() || document.getElementById('pa-journey')) return;
    var el = document.createElement('div');
    el.id = 'pa-journey';
    el.className = 'pa-journey';
    el.setAttribute('aria-hidden', 'true');
    var ticks = '';
    for (var t = 1; t <= 10; t++) ticks += '<i class="pj-tick" style="left:' + (t * 10) + '%"></i>';
    el.innerHTML =
      '<span class="pj-end">🏠</span>' +
      '<span class="pj-line">' + ticks + '<i class="pj-fill"></i><span class="pj-buddy"></span></span>' +
      '<span class="pj-end pj-goal">🏆</span>' +
      '<span class="pj-label"></span>';
    document.body.appendChild(el);
  }
  function paintJourney(m) {
    var el = document.getElementById('pa-journey');
    if (!el || !m) return;
    var pct = ML.journeyPct(m.xp);
    var fill = el.querySelector('.pj-fill');
    var buddy = el.querySelector('.pj-buddy');
    var goal = el.querySelector('.pj-goal');
    var label = el.querySelector('.pj-label');
    if (fill) fill.style.width = pct + '%';
    if (buddy) {
      buddy.style.left = Math.min(pct, 94) + '%'; /* stop beside the trophy, not on top of it */
      buddy.innerHTML = mascotHTML(m, 'xs');
    }
    var ticks = el.querySelectorAll('.pj-tick');
    for (var i = 0; i < ticks.length; i++) {
      if (pct >= (i + 1) * 10) ticks[i].classList.add('on');
      else ticks[i].classList.remove('on');
    }
    if (goal) {
      if (pct >= 100) goal.classList.add('pj-done');
      else goal.classList.remove('pj-done');
    }
    if (label) {
      label.textContent = ML.journeyComplete(m.xp) ? '🎉 Season goal reached!'
        : 'Season ' + (ML.seasonIndex(todayKey()) + 1) + ' · Tier ' + ML.tierFor(m.xp) + ' · ' + pct + '% to the goal';
    }
  }

  /* ---------- weekly recap ---------- */
  function last7() {
    var out = [];
    for (var i = 0; i < 7; i++) out.push(new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
    return out;
  }
  function recapData() {
    var m = load();
    var days7 = last7();
    var wins = {}, total = 0;
    for (var i = 0; i < days7.length; i++) {
      var dw = m.dayWins[days7[i]] || {};
      for (var g in dw) { wins[g] = (wins[g] || 0) + dw[g]; total += dw[g]; }
    }
    var dm = dailyMap();
    var dailyCount = 0;
    for (i = 0; i < days7.length; i++) if (dm[days7[i]]) dailyCount++;
    var sparksEarned = 0;
    for (i = 0; i < days7.length; i++) sparksEarned += m.sparkDay[days7[i]] || 0;
    var badges = Store.get('badges', {});
    var newBadges = 0;
    for (var b in badges) if (days7.indexOf(badges[b]) >= 0) newBadges++;
    var cityStages = 0;
    var st = Store.get('m.stats', {});
    if (window.CITY && CITY.stageFor) {
      for (i = 0; i < GAMES.length; i++) cityStages += CITY.stageFor((st[GAMES[i]] && st[GAMES[i]].wins) || 0);
    }
    return {
      wins: wins, dailyCount: dailyCount, streak: freezeStreak(m),
      cityStages: cityStages, newBadges: newBadges, sparksEarned: sparksEarned
    };
  }
  function openRecap() {
    var r = ML.buildRecap(recapData());
    var best = r.bestGame ? (GAME_NAMES[r.bestGame.game] || r.bestGame.game) : null;
    var lines = [
      '🏆 ' + r.totalWins + ' win' + (r.totalWins === 1 ? '' : 's') + ' this week' +
        (best ? ' — best: ' + esc(best) + ' (' + r.bestGame.wins + ')' : ''),
      '📅 ' + r.dailies + '/7 daily challenges',
      '🔥 ' + r.streak + '-day streak',
      '🏙️ ' + r.cityStages + ' city stages built',
      '🏅 ' + r.newBadges + ' new badge' + (r.newBadges === 1 ? '' : 's'),
      '✨ ' + r.sparksEarned + ' sparkles earned'
    ];
    var ov = document.createElement('div');
    ov.className = 'meta-overlay';
    ov.innerHTML = '<div class="meta-modal"><div class="mm-title">📸 Week in review</div>' +
      '<div class="mm-body">' + lines.join('<br>') + '</div>' +
      '<button class="btn mm-btn" type="button">Love it 💛</button></div>';
    document.body.appendChild(ov);
    requestAnimationFrame(function () { ov.classList.add('show'); });
    ov.addEventListener('click', function (e) {
      if (e.target === ov || (e.target.classList && e.target.classList.contains('mm-btn'))) closeOverlay(ov);
    });
  }
  function maybeAutoRecap(m) {
    var wk = PA.weekKey ? PA.weekKey() : todayKey().slice(0, 7);
    if (m.recapSeen === wk) return;
    var r = ML.buildRecap(recapData());
    if (r.totalWins === 0) return; /* nothing to review yet */
    m.recapSeen = wk;
    save(m);
    setTimeout(openRecap, 1600);
  }

  /* ---------- hub cards ---------- */
  function renderRecapCard() {
    var mount = document.getElementById('recap-mount');
    if (!mount) return;
    mount.innerHTML = '<button class="btn recap-btn" type="button">📸 Week in review</button>' +
      '<div class="recap-hint">Your last 7 days, one tap.</div>';
    mount.querySelector('.recap-btn').addEventListener('click', openRecap);
  }
  function renderStreakLine() {
    var el = document.getElementById('daily-streak');
    if (!el) return;
    var m = load();
    var st = freezeStreak(m);
    if (st > 0) {
      var bal = freezeBalance(m);
      el.textContent = '🔥 ' + st + '-day streak' +
        (bal > 0 ? ' · ❄️ ' + bal + ' freeze' + (bal === 1 ? '' : 's') + ' ready' : '');
    } else {
      el.textContent = 'One shared puzzle per game, every day.';
    }
  }
  function renderLucky() {
    var el = document.getElementById('lucky-banner');
    if (!el) return;
    var lucky = ML.luckyFor(todayKey());
    if (!lucky) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = {
      city: '🍀 Lucky day! Win in Sunny City for a free gift chest.',
      xp: '🍀 Lucky day! Double XP on every win today.',
      chest: '🍀 Lucky day! Double chest luck today.'
    }[lucky.id] || '🍀 Lucky day!';
  }
  /* dev-only: return rhythm stats on the hub's hook card */
  function renderRhythm() {
    if (!/[?&]dev=1/.test(location.search)) return;
    var box = document.getElementById('hook-box');
    if (!box) return;
    var visits = Store.get('m.days', []);
    var r = ML.returnRhythm(visits, todayKey());
    var div = document.createElement('div');
    div.className = 'hk-note';
    div.textContent = 'Return rhythm: last visit ' +
      (r.daysSinceLast === 0 ? 'today' : r.daysSinceLast + 'd ago') +
      ' · ' + r.visitsWeek + ' visits/7d · ' + r.visitsTotal + ' total';
    box.appendChild(div);
  }
  function renderAll() {
    renderSeason();
    renderWardrobeCard();
    renderRecapCard();
    renderStreakLine();
    renderLucky();
    renderRhythm();
  }

  /* ---------- boot ---------- */
  function boot() {
    try {
      var m = load();
      seasonRoll(m);
      var r = reconcile(m);
      if (r.consumed > 0) toast('🧊 Streak freeze used — your streak is safe!');
      applyCosmetics(m);
      wrapConfetti();
      if (isHub()) {
        renderAll();
        maybeAutoRecap(m);
      } else {
        injectJourney();
        paintJourney(m);
      }
    } catch (e) { /* meta stays dark, game unaffected */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* public API (used by common.js afterWin + tests/dev) */
  PA.meta = {
    onWin: onWin,
    claimTier: claimTier,
    claimAll: claimAll,
    openWardrobe: openWardrobe,
    openRecap: openRecap,
    equip: equip,
    state: load,
    freezeStreak: freezeStreak
  };
})();
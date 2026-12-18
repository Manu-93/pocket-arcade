/* Pocket Arcade — SFX: tiny WebAudio synth, zero audio files.
 * Every sound is generated on the fly, so there is nothing to precache
 * beyond this script. The AudioContext is created lazily on the first
 * play (iOS only allows audio after a user gesture — every SFX here is
 * triggered by a tap, so playback unlocks cleanly). Mute state persists
 * via Store and is toggled from the hub. */
(function () {
  'use strict';

  var ctx = null, master = null;
  var muted = !!(window.Store && Store.get('sfx.mute', false));

  function ac() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      return ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  /* attack/decay envelope on a gain node */
  function env(g, t0, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  /* one oscillator note; slideTo bends the pitch over the note */
  function tone(freq, type, peak, a, d, when, slideTo) {
    if (muted) return;
    var c = ac(); if (!c) return;
    try {
      var t0 = c.currentTime + (when || 0);
      a = a || 0.01; d = d || 0.15;
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + a + d);
      env(g, t0, a, peak || 0.2, d);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + a + d + 0.06);
    } catch (e) { /* audio hiccup — silent */ }
  }

  /* filtered noise burst (whoosh / thud / slide) */
  function noise(peak, d, when, lp) {
    if (muted) return;
    var c = ac(); if (!c) return;
    try {
      var t0 = c.currentTime + (when || 0);
      d = d || 0.12;
      var len = Math.max(1, Math.floor(c.sampleRate * (d + 0.05)));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp || 1200;
      var g = c.createGain(); env(g, t0, 0.005, peak || 0.15, d);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0);
    } catch (e) { /* silent */ }
  }

  window.SFX = {
    toggle: function () {
      muted = !muted;
      if (window.Store) Store.set('sfx.mute', muted);
      return muted;
    },
    isMuted: function () { return muted; },

    /* soft blip for taps / toggles */
    tap: function () { tone(520, 'triangle', 0.12, 0.005, 0.08); },
    /* airy slide for board moves */
    slide: function () { noise(0.07, 0.1, 0, 900); },
    /* merge chime — pitch rises with the merged tile value */
    merge: function (val) {
      var step = Math.min(12, Math.max(1, Math.round(Math.log2(val || 2)) - 1));
      var f = 330 * Math.pow(2, step / 6);
      tone(f, 'sine', 0.22, 0.008, 0.18);
      tone(f * 1.5, 'sine', 0.09, 0.008, 0.14, 0.02);
    },
    /* one star ding (C-E-G ladder) */
    star: function (i) { tone([523, 659, 784][i % 3], 'triangle', 0.2, 0.01, 0.3); },
    /* win arpeggio */
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 'triangle', 0.17, 0.01, 0.24, i * 0.09); }); },
    /* sad descending tone for game over */
    lose: function () { tone(300, 'sawtooth', 0.1, 0.01, 0.5, 0, 120); },
    /* engine rev — car leaves the lot */
    rev: function () { tone(90, 'sawtooth', 0.13, 0.02, 0.28, 0, 170); noise(0.05, 0.24, 0, 500); },
    /* dull thud — blocked move */
    thud: function () { tone(110, 'square', 0.14, 0.005, 0.12, 0, 60); noise(0.09, 0.08, 0, 300); },
    /* two-tone bus horn */
    horn: function () { tone(440, 'square', 0.07, 0.01, 0.18); tone(554, 'square', 0.07, 0.01, 0.18); },
    /* banner whoosh */
    whoosh: function () { noise(0.09, 0.3, 0, 2200); }
  };
})();
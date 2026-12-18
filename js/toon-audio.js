/* ToonAudio — optional narrator voice for the Sunny City Toons player.
 * Audio files are precached by the service worker, so narration works
 * offline after the first visit. Mute state persists via Store.
 * iOS only allows audio after a user gesture — the story button tap
 * provides that, so playback starts cleanly. */
(function () {
  'use strict';

  /* Resolve assets/ relative to this script so hub and /games/ pages
   * both work without a global base variable. */
  var base = '';
  try {
    var s = document.currentScript;
    if (s && s.src) base = s.src.replace(/[^/]*$/, '');
  } catch (e) { /* ignore */ }

  var files = [];
  for (var i = 0; i < 6; i++) files.push(base + 'assets/audio/toon-' + i + '.mp3');

  var el = null;
  window.ToonAudio = {
    muted: !!(window.Store && Store.get('toon.mute', false)),
    play: function (i) {
      if (this.muted || !files[i]) return;
      this.stop();
      try {
        el = new Audio(files[i]);
        el.play().catch(function () { /* autoplay blocked — silent */ });
      } catch (e) { /* no Web Audio — silent */ }
    },
    stop: function () {
      if (el) { try { el.pause(); } catch (e) {} el = null; }
    },
    toggle: function () {
      this.muted = !this.muted;
      if (window.Store) Store.set('toon.mute', this.muted);
      if (this.muted) this.stop();
      return this.muted;
    }
  };
})();
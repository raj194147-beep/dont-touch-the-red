/* App Bootstrap for DON'T TOUCH THE RED! */
(function () {
  'use strict';

  function boot() {
    const canvas = document.getElementById('gameCanvas');
    if (!canvas) return;

    let ui = null;
    const game = new window.ArcadeGame(canvas, {
      onHud: (data) => ui && ui.onHud(data),
      onBanner: (text, variant) => ui && ui.showBanner(text, variant),
      onGameOver: (run) => ui && ui.onGameOver(run)
    });

    ui = new window.GameUI(game);
    game.startLoop();

    // Expose safe handle for optional external remote leaderboard configuration
    window.DTTR = { game, ui, leaderboard: window.DTTR_LEADERBOARD };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

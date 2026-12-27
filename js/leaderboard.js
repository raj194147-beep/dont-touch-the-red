/* Leaderboard-ready architecture with pluggable Local + Remote REST adapter */
(function (global) {
  'use strict';

  const SEEDED_RIVALS = {
    easy: [
      { name: 'NeonFox', score: 1620, time: 68.4 },
      { name: 'Kairo', score: 1240, time: 52.1 },
      { name: 'ZaraV', score: 910, time: 41.2 },
      { name: 'PixelMomo', score: 650, time: 30.6 },
      { name: 'DriftKid', score: 420, time: 21.3 }
    ],
    normal: [
      { name: 'VortexX', score: 2450, time: 63.2 },
      { name: 'AaravPlays', score: 1840, time: 48.7 },
      { name: 'MinaByte', score: 1320, time: 37.9 },
      { name: 'BlinkZero', score: 890, time: 26.5 },
      { name: 'NoobDodger', score: 540, time: 18.2 }
    ],
    hard: [
      { name: 'GhostPulse', score: 3820, time: 54.0 },
      { name: 'RedHater99', score: 2690, time: 40.3 },
      { name: 'SoraFlash', score: 1750, time: 27.8 },
      { name: 'TurboThumb', score: 1120, time: 19.4 },
      { name: 'BraveSoul', score: 620, time: 11.7 }
    ]
  };

  /**
   * LocalLeaderboardProvider — works offline with zero login.
   * Stores the player's top runs alongside arcade rivals so the board feels competitive.
   */
  class LocalLeaderboardProvider {
    async fetchTop(diff, limit = 10) {
      const store = global.DTTR_STORAGE.get();
      const playerName = store.playerName || 'You';
      const playerRuns = (store.localScores[diff] || []).map((r) => ({
        name: playerName,
        score: Math.round(r.score),
        time: r.time,
        isYou: true,
        at: r.at
      }));
      // Ensure personal best always appears even if localScores were trimmed
      const best = store.bests[diff] || 0;
      if (best > 0 && !playerRuns.some((r) => r.score === Math.round(best))) {
        playerRuns.push({ name: playerName, score: Math.round(best), time: 0, isYou: true });
      }
      const rivals = (SEEDED_RIVALS[diff] || []).map((r) => ({ ...r, isYou: false }));
      const combined = [...rivals, ...playerRuns]
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
      return combined;
    }

    async submitScore(diff, payload) {
      global.DTTR_STORAGE.addLocalScore(diff, {
        score: Math.round(payload.score),
        time: Number(payload.time.toFixed(1)),
        coins: payload.coins,
        at: Date.now()
      });
      return { ok: true, mode: 'local' };
    }
  }

  /**
   * RemoteLeaderboardProvider — drop-in REST adapter for Firestore, Supabase, or custom backend.
   * Usage: DTTR_LEADERBOARD.useProvider(new DTTR_LEADERBOARD.RemoteProvider('https://your-api.example.com'));
   */
  class RemoteLeaderboardProvider {
    constructor(baseUrl, headers = {}) {
      this.baseUrl = String(baseUrl).replace(/\/$/, '');
      this.headers = headers;
    }

    async fetchTop(diff, limit = 10) {
      const res = await fetch(`${this.baseUrl}/scores?diff=${encodeURIComponent(diff)}&limit=${limit}`, {
        headers: { Accept: 'application/json', ...this.headers }
      });
      if (!res.ok) throw new Error(`Leaderboard fetch failed: ${res.status}`);
      return res.json();
    }

    async submitScore(diff, payload) {
      const res = await fetch(`${this.baseUrl}/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...this.headers },
        body: JSON.stringify({ diff, ...payload })
      });
      if (!res.ok) throw new Error(`Leaderboard submit failed: ${res.status}`);
      return res.json();
    }
  }

  let activeProvider = new LocalLeaderboardProvider();

  global.DTTR_LEADERBOARD = {
    LocalProvider: LocalLeaderboardProvider,
    RemoteProvider: RemoteLeaderboardProvider,
    useProvider(provider) {
      activeProvider = provider;
    },
    isRemote() {
      return activeProvider instanceof RemoteLeaderboardProvider;
    },
    fetchTop(diff, limit) {
      return activeProvider.fetchTop(diff, limit);
    },
    submitScore(diff, payload) {
      return activeProvider.submitScore(diff, payload);
    }
  };
})(window);

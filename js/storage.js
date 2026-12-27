/* Safe localStorage persistence for scores, coins, skins, achievements, daily streak, and settings */
(function (global) {
  'use strict';

  const KEY = 'dttr_save_v1';

  const DEFAULT_STATE = {
    playerName: 'You',
    bests: {
      easy: 0,
      normal: 0,
      hard: 0
    },
    bestTime: 0,
    totalRuns: 0,
    totalCoins: 0,
    coinBank: 0,
    selectedDiff: 'normal',
    selectedSkin: 'electric',
    unlockedSkins: ['electric'],
    unlockedAchievements: [],
    daily: {
      completedDate: null,
      bestPctByDate: {},
      streak: 0,
      lastCompletedDate: null
    },
    settings: {
      sfx: true,
      bgm: true
    },
    localScores: {
      easy: [],
      normal: [],
      hard: []
    }
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeDefaults(saved) {
    const base = clone(DEFAULT_STATE);
    if (!saved || typeof saved !== 'object') return base;
    return {
      ...base,
      ...saved,
      bests: { ...base.bests, ...(saved.bests || {}) },
      daily: {
        ...base.daily,
        ...(saved.daily || {}),
        bestPctByDate: { ...((saved.daily && saved.daily.bestPctByDate) || {}) }
      },
      settings: { ...base.settings, ...(saved.settings || {}) },
      localScores: {
        easy: Array.isArray(saved.localScores?.easy) ? saved.localScores.easy : [],
        normal: Array.isArray(saved.localScores?.normal) ? saved.localScores.normal : [],
        hard: Array.isArray(saved.localScores?.hard) ? saved.localScores.hard : []
      },
      unlockedSkins: Array.isArray(saved.unlockedSkins) ? Array.from(new Set(['electric', ...saved.unlockedSkins])) : ['electric'],
      unlockedAchievements: Array.isArray(saved.unlockedAchievements) ? Array.from(new Set(saved.unlockedAchievements)) : []
    };
  }

  let state = load();

  function load() {
    try {
      const raw = global.localStorage.getItem(KEY);
      if (!raw) return clone(DEFAULT_STATE);
      return mergeDefaults(JSON.parse(raw));
    } catch (_) {
      return clone(DEFAULT_STATE);
    }
  }

  function save() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (_) {
      /* Storage disabled or full; keep in-memory state working smoothly */
    }
  }

  function getYesterdayKey(todayKey) {
    const parts = todayKey.split('-').map(Number);
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] - 1));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }

  function getOverallBest() {
    return Math.max(state.bests.easy || 0, state.bests.normal || 0, state.bests.hard || 0);
  }

  function recordDailyProgress(challenge, evalResult) {
    const d = challenge.dateKey;
    const prevPct = state.daily.bestPctByDate[d] || 0;
    if (evalResult.pct > prevPct) {
      state.daily.bestPctByDate[d] = evalResult.pct;
    }

    // Trim old progress map entries to keep storage tiny
    const keys = Object.keys(state.daily.bestPctByDate);
    if (keys.length > 10) {
      keys.sort().slice(0, keys.length - 10).forEach((k) => delete state.daily.bestPctByDate[k]);
    }

    let newlyCompleted = false;
    if (evalResult.done && state.daily.completedDate !== d) {
      const yest = getYesterdayKey(d);
      state.daily.streak = state.daily.lastCompletedDate === yest ? (state.daily.streak || 0) + 1 : 1;
      state.daily.completedDate = d;
      state.daily.lastCompletedDate = d;
      state.coinBank += challenge.reward;
      newlyCompleted = true;
    }
    save();
    return newlyCompleted;
  }

  function unlockAchievement(ach) {
    if (state.unlockedAchievements.includes(ach.id)) return false;
    state.unlockedAchievements.push(ach.id);
    state.coinBank += ach.reward || 0;
    if (ach.id === 'survive_60' && !state.unlockedSkins.includes('phantom')) {
      state.unlockedSkins.push('phantom');
    }
    save();
    return true;
  }

  function buyOrEquipSkin(skin) {
    if (state.unlockedSkins.includes(skin.id)) {
      state.selectedSkin = skin.id;
      save();
      return { ok: true, action: 'equipped' };
    }
    if (skin.unlockType === 'coins' && state.coinBank >= skin.cost) {
      state.coinBank -= skin.cost;
      state.unlockedSkins.push(skin.id);
      state.selectedSkin = skin.id;
      save();
      return { ok: true, action: 'bought' };
    }
    return { ok: false, action: 'locked' };
  }

  global.DTTR_STORAGE = {
    get: () => state,
    save,
    getOverallBest,
    getBestFor: (diff) => state.bests[diff] || 0,
    setBestFor: (diff, score) => {
      const prev = state.bests[diff] || 0;
      if (score > prev) {
        state.bests[diff] = score;
        save();
        return true;
      }
      return false;
    },
    addRunCoins: (coins) => {
      state.totalCoins += coins;
      state.coinBank += coins;
      save();
    },
    incrementRuns: (time) => {
      state.totalRuns += 1;
      if (time > state.bestTime) state.bestTime = time;
      save();
    },
    setDiff: (diff) => {
      state.selectedDiff = diff;
      save();
    },
    setName: (name) => {
      const cleaned = String(name || '').trim().slice(0, 16);
      state.playerName = cleaned || 'You';
      save();
      return state.playerName;
    },
    setSetting: (k, v) => {
      state.settings[k] = !!v;
      save();
    },
    recordDailyProgress,
    unlockAchievement,
    buyOrEquipSkin,
    addLocalScore: (diff, entry) => {
      const arr = state.localScores[diff] || [];
      arr.push(entry);
      arr.sort((a, b) => b.score - a.score);
      state.localScores[diff] = arr.slice(0, 15);
      save();
    }
  };
})(window);

/* Game configuration, roasts, skins, achievements, and daily challenge generator */
(function (global) {
  'use strict';

  const DIFFICULTIES = {
    easy: {
      id: 'easy',
      label: 'CHILL',
      mult: 1.0,
      baseSpeed: 185,
      speedPerLevel: 26,
      maxSpeed: 540,
      spawnBase: 1.02,
      spawnDecay: 0.068,
      spawnMin: 0.42,
      minGapFactor: 3.3,
      coinChance: 0.72,
      allowDriftersAt: 3,
      allowShardsAt: 5,
      allowGatesAt: 2,
      driftSpeed: 42
    },
    normal: {
      id: 'normal',
      label: 'HYPER',
      mult: 1.5,
      baseSpeed: 235,
      speedPerLevel: 34,
      maxSpeed: 680,
      spawnBase: 0.84,
      spawnDecay: 0.058,
      spawnMin: 0.30,
      minGapFactor: 2.9,
      coinChance: 0.68,
      allowDriftersAt: 2,
      allowShardsAt: 3,
      allowGatesAt: 2,
      driftSpeed: 64
    },
    hard: {
      id: 'hard',
      label: 'INSANE',
      mult: 2.5,
      baseSpeed: 300,
      speedPerLevel: 42,
      maxSpeed: 820,
      spawnBase: 0.68,
      spawnDecay: 0.048,
      spawnMin: 0.22,
      minGapFactor: 2.65,
      coinChance: 0.64,
      allowDriftersAt: 1,
      allowShardsAt: 2,
      allowGatesAt: 1,
      driftSpeed: 92
    }
  };

  /* Unlockable orb skins — strictly distinct from red obstacles! */
  const SKINS = [
    {
      id: 'electric',
      name: 'Electric Blue',
      desc: 'Classic glowing cyan plasma orb.',
      core: '#ffffff',
      primary: '#00e5ff',
      secondary: '#0077ff',
      trail: 'rgba(0, 229, 255,',
      cost: 0,
      unlockType: 'free'
    },
    {
      id: 'frost',
      name: 'Arctic Pulse',
      desc: 'Crisp ice-white core with glacier aura.',
      core: '#ffffff',
      primary: '#a5f3fc',
      secondary: '#38bdf8',
      trail: 'rgba(165, 243, 252,',
      cost: 120,
      unlockType: 'coins'
    },
    {
      id: 'emerald',
      name: 'Mint Surge',
      desc: 'Razor neon green dodge engine.',
      core: '#f0fff8',
      primary: '#00e676',
      secondary: '#00b0ff',
      trail: 'rgba(0, 230, 118,',
      cost: 220,
      unlockType: 'coins'
    },
    {
      id: 'solar',
      name: 'Golden Comet',
      desc: 'Pure shimmering starlight gold.',
      core: '#fffdf0',
      primary: '#ffd600',
      secondary: '#00e5ff',
      trail: 'rgba(255, 214, 0,',
      cost: 350,
      unlockType: 'coins'
    },
    {
      id: 'phantom',
      name: 'Pure Photon',
      desc: 'Unlocked by surviving 60 seconds.',
      core: '#ffffff',
      primary: '#e2f1ff',
      secondary: '#64b5f6',
      trail: 'rgba(226, 241, 255,',
      cost: 0,
      unlockType: 'achievement',
      achievementId: 'survive_60'
    }
  ];

  const ACHIEVEMENTS = [
    { id: 'first_run', name: 'First Splash', desc: 'Touch the red for the first time.', reward: 20, icon: '!' },
    { id: 'coin_10', name: 'Shiny Fingers', desc: 'Collect 10 coins in a single run.', reward: 40, icon: '$' },
    { id: 'near_5', name: 'Paper Thin', desc: 'Pull off 5 near-misses in one run.', reward: 50, icon: '~' },
    { id: 'survive_20', name: 'Warming Up', desc: 'Survive 20 seconds in one run.', reward: 40, icon: '20' },
    { id: 'survive_40', name: 'Zone State', desc: 'Survive 40 seconds in one run.', reward: 80, icon: '40' },
    { id: 'survive_60', name: 'Untouchable', desc: 'Survive 60 seconds. Unlocks Pure Photon.', reward: 150, icon: '60' },
    { id: 'streak_4', name: 'Coin Magnet', desc: 'Hit a x4 coin streak.', reward: 60, icon: 'x4' },
    { id: 'score_1000', name: 'Neon Ace', desc: 'Score 1,000+ points in one run.', reward: 100, icon: '1K' },
    { id: 'insane_25', name: 'Chaos Pilot', desc: 'Survive 25 seconds on INSANE.', reward: 140, icon: '!!' },
    { id: 'daily_hero', name: 'Daily Grinder', desc: 'Complete a Daily Challenge.', reward: 75, icon: 'D' }
  ];

  const ROASTS = {
    instant: [
      'Speedrun to Game Over! New record?',
      'You literally blinked and lost.',
      'The title is DON\'T touch the red, not HUG it.',
      'My Wi-Fi lasts longer than that run.',
      'Did your finger slip, or was that a bold strategy?'
    ],
    short: [
      'Warming up, right? Let\'s pretend that didn\'t count.',
      'That red block felt very welcomed by you.',
      'Gravity won that round pretty easily.',
      'Plot twist: the red ones are NOT bonus points.',
      'Good news: restarting takes 0.1 seconds.'
    ],
    mid: [
      'Okay, you\'ve got reflexes. Now stop panicking!',
      'So close to greatness... and then boom.',
      'You dodged 20 threats just to hug the easiest one.',
      'Decent run! Your thumb is officially sweating.',
      'The red blocks are starting to take this personally.'
    ],
    long: [
      'Certified dodge wizard. Your eyes forgot to blink.',
      'Absolute menace! The red rectangles are filing a complaint.',
      'Pure neon instinct. Send that score to your group chat.',
      'Wait... are you secretly an arcade robot?',
      'Legendary survival! Go ruin your friend\'s day with a challenge link.'
    ],
    nearBest: [
      'Painfully close to your Personal Best! One more try!',
      'You were literally inches away from a new record.',
      'That hurt. Run it right back and break it!'
    ],
    newBest: [
      'NEW PERSONAL BEST! Screenshot it before you forget!',
      'Look at you shattering records like glass!',
      'That new high score looks terrifyingly good on you.'
    ],
    challengeFail: [
      'Your friend is still smiling. Don\'t let them win!',
      'Not quite enough to take the crown. Run it back!'
    ],
    challengeWin: [
      'CROWN STOLEN! Send the rematch link immediately.'
    ]
  };

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function getRoast(run, meta) {
    if (meta.challengeBeaten) return pick(ROASTS.challengeWin);
    if (meta.isNewBest && run.score > 0) return pick(ROASTS.newBest);
    if (meta.challengeActive && !meta.challengeBeaten) return pick(ROASTS.challengeFail);
    if (meta.prevBest >= 150 && run.score >= meta.prevBest * 0.85 && run.score < meta.prevBest) {
      return pick(ROASTS.nearBest);
    }
    if (run.time < 4) return pick(ROASTS.instant);
    if (run.time < 15) return pick(ROASTS.short);
    if (run.time < 35) return pick(ROASTS.mid);
    return pick(ROASTS.long);
  }

  /* Deterministic UTC Daily Challenge */
  function getTodayKey() {
    const d = new Date();
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getDailyChallenge(dateKey) {
    const key = dateKey || getTodayKey();
    const h = hashString(key + '::DTTR');
    const pool = [
      {
        type: 'score',
        target: 650 + (h % 5) * 150,
        diff: null,
        reward: 150,
        title: (t) => `Score ${t.toLocaleString()} points in one run`
      },
      {
        type: 'time',
        target: 25 + (h % 4) * 5,
        diff: null,
        reward: 150,
        title: (t) => `Survive ${t} seconds in one run`
      },
      {
        type: 'coins',
        target: 7 + (h % 5),
        diff: null,
        reward: 160,
        title: (t) => `Grab ${t} gold coins in one run`
      },
      {
        type: 'near',
        target: 4 + (h % 4),
        diff: null,
        reward: 170,
        title: (t) => `Trigger ${t} near-misses in one run`
      },
      {
        type: 'time_diff',
        target: 18 + (h % 3) * 4,
        diff: 'hard',
        reward: 220,
        title: (t) => `Survive ${t}s on INSANE mode`
      },
      {
        type: 'score_diff',
        target: 800 + (h % 4) * 150,
        diff: 'normal',
        reward: 180,
        title: (t) => `Score ${t.toLocaleString()} pts on HYPER`
      }
    ];
    const tpl = pool[h % pool.length];
    return {
      dateKey: key,
      type: tpl.type,
      target: tpl.target,
      diff: tpl.diff,
      reward: tpl.reward,
      description: tpl.title(tpl.target)
    };
  }

  function evaluateDailyProgress(challenge, run) {
    if (challenge.diff && run.diff !== challenge.diff) {
      return { value: 0, pct: 0, done: false };
    }
    let val = 0;
    if (challenge.type === 'score' || challenge.type === 'score_diff') val = Math.floor(run.score);
    else if (challenge.type === 'time' || challenge.type === 'time_diff') val = Math.floor(run.time);
    else if (challenge.type === 'coins') val = run.coins;
    else if (challenge.type === 'near') val = run.nearMisses;

    const pct = Math.min(100, Math.round((val / challenge.target) * 100));
    return { value: val, pct, done: val >= challenge.target };
  }

  function getSkinById(id) {
    return SKINS.find((s) => s.id === id) || SKINS[0];
  }

  global.DTTR_DATA = {
    DIFFICULTIES,
    SKINS,
    ACHIEVEMENTS,
    getRoast,
    getTodayKey,
    getDailyChallenge,
    evaluateDailyProgress,
    getSkinById
  };
})(window);

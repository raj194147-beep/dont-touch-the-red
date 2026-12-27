/* UI Controller for menus, HUD, modals, sharing, friend challenges, achievements, and daily missions */
(function (global) {
  'use strict';

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  class GameUI {
    constructor(game) {
      this.game = game;
      this.els = {
        startOverlay: $('startOverlay'),
        pauseOverlay: $('pauseOverlay'),
        gameOverOverlay: $('gameOverOverlay'),
        modalOverlay: $('modalOverlay'),
        modalTitle: $('modalTitle'),
        modalBody: $('modalBody'),
        toast: $('toast'),
        kineticBanner: $('kineticBanner'),
        controlHint: $('controlHint'),
        rampFill: $('rampFill'),

        hudBestWrap: $('hudBestWrap'),
        hudBest: $('hudBest'),
        hudLevelWrap: $('hudLevelWrap'),
        hudLevel: $('hudLevel'),
        hudScoreWrap: $('hudScoreWrap'),
        hudScore: $('hudScore'),
        hudTimer: $('hudTimer'),
        hudCoinCount: $('hudCoinCount'),
        hudStreak: $('hudStreak'),

        btnBgm: $('btnBgm'),
        icoBgmOn: $('icoBgmOn'),
        icoBgmOff: $('icoBgmOff'),
        btnSfx: $('btnSfx'),
        icoSfxOn: $('icoSfxOn'),
        icoSfxOff: $('icoSfxOff'),
        btnPause: $('btnPause'),
        icoPause: $('icoPause'),
        icoResume: $('icoResume'),

        liveChallengeBar: $('liveChallengeBar'),
        liveChallengeText: $('liveChallengeText'),
        liveChallengeFill: $('liveChallengeFill'),
        friendChallengeBanner: $('friendChallengeBanner'),
        friendChallengeCopy: $('friendChallengeCopy'),

        startBestScore: $('startBestScore'),
        startCoinBank: $('startCoinBank'),
        startDailyStreak: $('startDailyStreak'),

        btnOpenDaily: $('btnOpenDaily'),
        dailyStatusLabel: $('dailyStatusLabel'),
        dailyRewardLabel: $('dailyRewardLabel'),
        dailyDescLabel: $('dailyDescLabel'),
        dailyProgressFill: $('dailyProgressFill'),

        goKicker: $('goKicker'),
        goNewBest: $('goNewBest'),
        goChallengeWin: $('goChallengeWin'),
        goScore: $('goScore'),
        goRoast: $('goRoast'),
        goBest: $('goBest'),
        goTime: $('goTime'),
        goCoins: $('goCoins'),
        goNearMiss: $('goNearMiss'),
        goUnlocks: $('goUnlocks'),
        goDailyText: $('goDailyText'),
        goDailyBar: $('goDailyBar')
      };

      this.toastTimer = null;
      this.bannerTimer = null;
      this.hintTimer = null;
      this.lastRun = null;
      this.activeLbDiff = 'normal';
      this.friendChallenge = this._parseChallengeFromUrl();

      if (this.friendChallenge) {
        const store = global.DTTR_STORAGE.get();
        if (global.DTTR_DATA.DIFFICULTIES[this.friendChallenge.diff]) {
          store.selectedDiff = this.friendChallenge.diff;
          global.DTTR_STORAGE.save();
        }
        this.game.setChallengeTarget(this.friendChallenge.score);
      }

      this._syncInitialState();
      this._bindControls();
      this.refreshStartMenu();
    }

    _parseChallengeFromUrl() {
      try {
        const params = new URLSearchParams(global.location.search);
        if (params.get('challenge') !== '1') return null;
        const score = parseInt(params.get('score'), 10);
        if (!Number.isFinite(score) || score <= 0) return null;
        const diff = global.DTTR_DATA.DIFFICULTIES[params.get('diff')] ? params.get('diff') : 'normal';
        const name = (params.get('name') || 'Your friend').slice(0, 18);
        return { score, diff, name };
      } catch (_) {
        return null;
      }
    }

    _syncInitialState() {
      const s = global.DTTR_STORAGE.get();
      this.game.setDifficulty(s.selectedDiff || 'normal');
      this.game.setSkin(global.DTTR_DATA.getSkinById(s.selectedSkin));
      this.activeLbDiff = s.selectedDiff || 'normal';

      global.DTTR_AUDIO.setSfx(s.settings.sfx);
      global.DTTR_AUDIO.setBgm(s.settings.bgm);
      this._updateAudioIcons();
      this._syncDiffButtons(s.selectedDiff || 'normal');
    }

    _updateAudioIcons() {
      const s = global.DTTR_STORAGE.get().settings;
      this.els.btnSfx.classList.toggle('muted', !s.sfx);
      this.els.icoSfxOn.classList.toggle('hidden', !s.sfx);
      this.els.icoSfxOff.classList.toggle('hidden', s.sfx);

      this.els.btnBgm.classList.toggle('muted', !s.bgm);
      this.els.icoBgmOn.classList.toggle('hidden', !s.bgm);
      this.els.icoBgmOff.classList.toggle('hidden', s.bgm);
    }

    _syncDiffButtons(diff) {
      document.querySelectorAll('.diff-btn[data-diff]').forEach((btn) => {
        const isActive = btn.dataset.diff === diff;
        btn.classList.toggle('active', isActive);
        if (btn.hasAttribute('aria-checked')) {
          btn.setAttribute('aria-checked', String(isActive));
        }
      });
    }

    _bindControls() {
      // Difficulty selectors (both start screen and quick-switch on game over)
      document.querySelectorAll('.diff-btn[data-diff]').forEach((btn) => {
        btn.addEventListener('click', () => {
          global.DTTR_AUDIO.unlock();
          global.DTTR_AUDIO.playClick();
          const diff = btn.dataset.diff;
          global.DTTR_STORAGE.setDiff(diff);
          this.game.setDifficulty(diff);
          this.activeLbDiff = diff;
          this._syncDiffButtons(diff);
          this.refreshStartMenu();
          if (this.game.mode === 'gameover') {
            this.els.goBest.textContent = global.DTTR_STORAGE.getBestFor(diff).toLocaleString();
          }
        });
      });

      $('btnStart').addEventListener('click', () => this.startRun());
      $('btnRestart').addEventListener('click', () => this.startRun());

      $('btnPause').addEventListener('click', () => {
        global.DTTR_AUDIO.playClick();
        const paused = this.game.togglePause();
        this.els.pauseOverlay.classList.toggle('hidden', !paused);
        this.els.icoPause.classList.toggle('hidden', paused);
        this.els.icoResume.classList.toggle('hidden', !paused);
      });

      $('btnResume').addEventListener('click', () => {
        global.DTTR_AUDIO.playClick();
        this.game.togglePause();
        this.els.pauseOverlay.classList.add('hidden');
        this.els.icoPause.classList.remove('hidden');
        this.els.icoResume.classList.add('hidden');
      });

      $('btnPauseRestart').addEventListener('click', () => {
        this.els.pauseOverlay.classList.add('hidden');
        this.startRun();
      });

      $('btnPauseHome').addEventListener('click', () => {
        global.DTTR_AUDIO.playClick();
        this.goHome();
      });

      $('btnGoHome').addEventListener('click', () => {
        global.DTTR_AUDIO.playClick();
        this.goHome();
      });

      // Audio toggles
      this.els.btnSfx.addEventListener('click', () => {
        const cur = global.DTTR_STORAGE.get().settings.sfx;
        global.DTTR_STORAGE.setSetting('sfx', !cur);
        global.DTTR_AUDIO.setSfx(!cur);
        if (!cur) global.DTTR_AUDIO.playClick();
        this._updateAudioIcons();
        this.showToast(!cur ? 'Sound FX on' : 'Sound FX muted');
      });

      this.els.btnBgm.addEventListener('click', () => {
        const cur = global.DTTR_STORAGE.get().settings.bgm;
        global.DTTR_STORAGE.setSetting('bgm', !cur);
        global.DTTR_AUDIO.setBgm(!cur);
        global.DTTR_AUDIO.playClick();
        this._updateAudioIcons();
        this.showToast(!cur ? 'Music on' : 'Music muted');
      });

      // Sharing & Viral Friend Challenge
      $('btnShareScore').addEventListener('click', () => {
        global.DTTR_AUDIO.playClick();
        this.shareScore();
      });

      $('btnChallengeFriend').addEventListener('click', () => {
        global.DTTR_AUDIO.playClick();
        this.challengeFriend();
      });

      // Modals
      $('btnLeaderboard').addEventListener('click', () => { global.DTTR_AUDIO.playClick(); this.openLeaderboard(); });
      $('btnGoLeaderboard').addEventListener('click', () => { global.DTTR_AUDIO.playClick(); this.openLeaderboard(); });
      $('btnAchievements').addEventListener('click', () => { global.DTTR_AUDIO.playClick(); this.openAchievements(); });
      $('btnSkins').addEventListener('click', () => { global.DTTR_AUDIO.playClick(); this.openSkins(); });
      $('btnGoSkins').addEventListener('click', () => { global.DTTR_AUDIO.playClick(); this.openSkins(); });
      $('btnHowTo').addEventListener('click', () => { global.DTTR_AUDIO.playClick(); this.openHowTo(); });
      this.els.btnOpenDaily.addEventListener('click', () => { global.DTTR_AUDIO.playClick(); this.openDailyModal(); });

      $('btnCloseModal').addEventListener('click', () => { global.DTTR_AUDIO.playClick(); this.closeModal(); });
      this.els.modalOverlay.addEventListener('click', (e) => {
        if (e.target === this.els.modalOverlay) this.closeModal();
      });

      // Instant keyboard shortcuts
      window.addEventListener('keydown', (e) => {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        const modalOpen = !this.els.modalOverlay.classList.contains('hidden');
        if (e.key === 'Escape') {
          if (modalOpen) this.closeModal();
          else if (this.game.mode === 'playing' || this.game.mode === 'paused') $('btnPause').click();
        } else if ((e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') && !modalOpen) {
          if (this.game.mode === 'gameover' || this.game.mode === 'menu') {
            e.preventDefault();
            this.startRun();
          }
        } else if ((e.key === 'p' || e.key === 'P') && !modalOpen && (this.game.mode === 'playing' || this.game.mode === 'paused')) {
          $('btnPause').click();
        }
      });

      // Auto-pause if user switches tabs/apps mid-run
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.game.mode === 'playing') {
          $('btnPause').click();
        }
      });
    }

    refreshStartMenu() {
      const store = global.DTTR_STORAGE.get();
      const diff = store.selectedDiff || 'normal';
      this.els.startBestScore.textContent = (store.bests[diff] || 0).toLocaleString();
      this.els.startCoinBank.textContent = (store.coinBank || 0).toLocaleString();
      this.els.startDailyStreak.textContent = `${store.daily.streak || 0}d`;

      const ch = global.DTTR_DATA.getDailyChallenge();
      const isDone = store.daily.completedDate === ch.dateKey;
      const pct = isDone ? 100 : (store.daily.bestPctByDate[ch.dateKey] || 0);
      this.els.btnOpenDaily.classList.toggle('completed', isDone);
      this.els.dailyStatusLabel.textContent = isDone ? 'DAILY COMPLETED' : 'DAILY CHALLENGE';
      this.els.dailyRewardLabel.textContent = isDone ? 'CLAIMED' : `+${ch.reward} COINS`;
      this.els.dailyDescLabel.textContent = ch.description;
      this.els.dailyProgressFill.style.width = `${pct}%`;

      if (this.friendChallenge) {
        this.els.friendChallengeBanner.classList.remove('hidden');
        const diffLabel = global.DTTR_DATA.DIFFICULTIES[this.friendChallenge.diff].label;
        this.els.friendChallengeCopy.innerHTML = `${escapeHtml(this.friendChallenge.name)} hit <strong>${this.friendChallenge.score.toLocaleString()}</strong> pts on ${diffLabel}. Beat it!`;
      } else {
        this.els.friendChallengeBanner.classList.add('hidden');
      }
    }

    startRun() {
      const store = global.DTTR_STORAGE.get();
      const diff = store.selectedDiff || 'normal';
      this.game.setDifficulty(diff);
      this.game.setSkin(global.DTTR_DATA.getSkinById(store.selectedSkin));
      this.game.setChallengeTarget(this.friendChallenge ? this.friendChallenge.score : 0);

      this.els.startOverlay.classList.add('hidden');
      this.els.pauseOverlay.classList.add('hidden');
      this.els.gameOverOverlay.classList.add('hidden');
      this.els.modalOverlay.classList.add('hidden');

      this.els.hudBestWrap.classList.remove('hidden');
      this.els.hudLevelWrap.classList.remove('hidden');
      this.els.hudScoreWrap.classList.remove('hidden');
      this.els.btnPause.classList.remove('hidden');
      this.els.icoPause.classList.remove('hidden');
      this.els.icoResume.classList.add('hidden');
      this.els.hudBest.textContent = (store.bests[diff] || 0).toLocaleString();

      if (this.friendChallenge) {
        this.els.liveChallengeBar.classList.remove('hidden');
        this.els.liveChallengeText.textContent = `BEAT ${this.friendChallenge.score.toLocaleString()}`;
        this.els.liveChallengeFill.style.width = '0%';
      } else {
        this.els.liveChallengeBar.classList.add('hidden');
      }

      // Brief non-blocking drag hint for new/early players
      this.els.controlHint.classList.remove('hidden');
      if (this.hintTimer) clearTimeout(this.hintTimer);
      this.hintTimer = setTimeout(() => this.els.controlHint.classList.add('hidden'), 2600);

      this.game.startGame();
    }

    goHome() {
      this.game.returnToMenu();
      this.els.pauseOverlay.classList.add('hidden');
      this.els.gameOverOverlay.classList.add('hidden');
      this.els.hudBestWrap.classList.add('hidden');
      this.els.hudLevelWrap.classList.add('hidden');
      this.els.hudScoreWrap.classList.add('hidden');
      this.els.btnPause.classList.add('hidden');
      this.els.liveChallengeBar.classList.add('hidden');
      this.els.controlHint.classList.add('hidden');
      this.els.rampFill.style.width = '0%';
      this.els.startOverlay.classList.remove('hidden');
      this.refreshStartMenu();
    }

    onHud(data) {
      this.els.hudScore.textContent = data.score.toLocaleString();
      this.els.hudTimer.textContent = `${data.time.toFixed(1)}s`;
      this.els.hudLevel.textContent = String(data.level);
      this.els.hudCoinCount.textContent = String(data.coins);
      this.els.rampFill.style.width = `${data.rampPct.toFixed(1)}%`;

      if (data.streak >= 2) {
        this.els.hudStreak.classList.remove('hidden');
        this.els.hudStreak.textContent = `x${data.streak}`;
      } else {
        this.els.hudStreak.classList.add('hidden');
      }

      if (this.friendChallenge) {
        const pct = Math.min(100, (data.score / this.friendChallenge.score) * 100);
        this.els.liveChallengeFill.style.width = `${pct.toFixed(1)}%`;
        this.els.liveChallengeText.textContent = data.score > this.friendChallenge.score
          ? 'CROWN STOLEN!'
          : `TARGET ${this.friendChallenge.score.toLocaleString()}`;
      }
    }

    showBanner(text, variant = 'speed') {
      const el = this.els.kineticBanner;
      el.className = `kinetic-banner ${variant}`;
      el.textContent = text;
      // Trigger CSS animation restart cleanly
      void el.offsetWidth;
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => el.classList.add('hidden'), 1100);
    }

    onGameOver(run) {
      this.lastRun = run;
      const store = global.DTTR_STORAGE;
      const prevBest = store.getBestFor(run.diff);
      const isNewBest = store.setBestFor(run.diff, run.score);
      store.addRunCoins(run.coins);
      store.incrementRuns(run.time);

      // Submit to leaderboard-ready provider
      global.DTTR_LEADERBOARD.submitScore(run.diff, {
        name: store.get().playerName,
        score: run.score,
        time: run.time,
        coins: run.coins
      }).catch(() => {});

      // Daily Challenge evaluation
      const daily = global.DTTR_DATA.getDailyChallenge();
      const dailyEval = global.DTTR_DATA.evaluateDailyProgress(daily, run);
      const dailyNewlyDone = store.recordDailyProgress(daily, dailyEval);

      // Achievements evaluation
      const newlyUnlocked = [];
      const checkAch = (id, cond) => {
        if (!cond) return;
        const ach = global.DTTR_DATA.ACHIEVEMENTS.find((a) => a.id === id);
        if (ach && store.unlockAchievement(ach)) newlyUnlocked.push(ach);
      };
      checkAch('first_run', true);
      checkAch('coin_10', run.coins >= 10);
      checkAch('near_5', run.nearMisses >= 5);
      checkAch('survive_20', run.time >= 20);
      checkAch('survive_40', run.time >= 40);
      checkAch('survive_60', run.time >= 60);
      checkAch('streak_4', run.maxStreak >= 4);
      checkAch('score_1000', run.score >= 1000);
      checkAch('insane_25', run.diff === 'hard' && run.time >= 25);
      checkAch('daily_hero', dailyNewlyDone || store.get().daily.completedDate === daily.dateKey);

      const challengeBeaten = Boolean(this.friendChallenge && run.score > this.friendChallenge.score);

      // Populate Game Over overlay
      this.els.hudScoreWrap.classList.add('hidden');
      this.els.btnPause.classList.add('hidden');
      this.els.liveChallengeBar.classList.add('hidden');
      this.els.controlHint.classList.add('hidden');
      this.els.rampFill.style.width = '0%';

      this.els.goNewBest.classList.toggle('hidden', !isNewBest);
      this.els.goChallengeWin.classList.toggle('hidden', !challengeBeaten);
      this.els.goKicker.textContent = challengeBeaten ? 'VICTORY!' : isNewBest ? 'RECORD BROKEN' : 'GAME OVER';

      this.els.goScore.textContent = run.score.toLocaleString();
      this.els.goRoast.textContent = `"${global.DTTR_DATA.getRoast(run, {
        isNewBest,
        prevBest,
        challengeActive: Boolean(this.friendChallenge),
        challengeBeaten
      })}"`;
      this.els.goBest.textContent = store.getBestFor(run.diff).toLocaleString();
      this.els.goTime.textContent = `${run.time.toFixed(1)}s`;
      this.els.goCoins.textContent = String(run.coins);
      this.els.goNearMiss.textContent = String(run.nearMisses);

      if (newlyUnlocked.length > 0 || dailyNewlyDone) {
        const chips = [];
        if (dailyNewlyDone) chips.push(`<span class="unlock-chip">Daily Done +${daily.reward}</span>`);
        newlyUnlocked.forEach((a) => chips.push(`<span class="unlock-chip">${escapeHtml(a.name)} +${a.reward}</span>`));
        this.els.goUnlocks.innerHTML = chips.join('');
        this.els.goUnlocks.classList.remove('hidden');
      } else {
        this.els.goUnlocks.classList.add('hidden');
      }

      const dState = store.get().daily;
      const dDone = dState.completedDate === daily.dateKey;
      const dPct = dDone ? 100 : (dState.bestPctByDate[daily.dateKey] || 0);
      this.els.goDailyText.textContent = dDone
        ? `Daily complete! Streak: ${dState.streak} day${dState.streak === 1 ? '' : 's'}`
        : `Daily (${daily.description}): ${dPct}%`;
      this.els.goDailyBar.style.width = `${dPct}%`;

      this._syncDiffButtons(run.diff);
      this.els.gameOverOverlay.classList.remove('hidden');

      if (isNewBest && !challengeBeaten) {
        global.DTTR_AUDIO.playNewBest();
      }
      this.refreshStartMenu();
    }

    _buildChallengeUrl(score, diff) {
      const name = global.DTTR_STORAGE.get().playerName || 'Friend';
      const base = `${global.location.origin}${global.location.pathname}`;
      // Graceful fallback for file:// or srcdoc previews where origin may be 'null'
      if (!global.location.origin || global.location.origin === 'null') {
        return `https://donttouchthered.game/?challenge=1&score=${score}&diff=${diff}&name=${encodeURIComponent(name)}`;
      }
      const url = new URL(base);
      url.searchParams.set('challenge', '1');
      url.searchParams.set('score', String(score));
      url.searchParams.set('diff', diff);
      url.searchParams.set('name', name);
      return url.toString();
    }

    async _shareText(title, text, url) {
      if (navigator.share) {
        try {
          await navigator.share({ title, text, url });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      const full = url ? `${text}\n${url}` : text;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(full);
          this.showToast('Copied to clipboard — go paste it!');
          return;
        } catch (_) {}
      }
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = full;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        this.showToast('Copied to clipboard — go paste it!');
      } catch (_) {
        this.showToast('Score ready! Screenshot to share.');
      }
      document.body.removeChild(ta);
    }

    shareScore() {
      const run = this.lastRun;
      if (!run) return;
      const diffLabel = global.DTTR_DATA.DIFFICULTIES[run.diff].label;
      const blocks = run.score >= 1500 ? '🔥🔥🔥🔥' : run.score >= 750 ? '🔥🔥🔥' : '🔥🔥';
      const text = `DON'T TOUCH THE RED! ${blocks}\nScore: ${run.score.toLocaleString()} pts (${diffLabel})\nSurvived: ${run.time.toFixed(1)}s | Coins: ${run.coins} | Close calls: ${run.nearMisses}\nCan you survive the red?`;
      const url = this._buildChallengeUrl(run.score, run.diff);
      this._shareText("DON'T TOUCH THE RED!", text, url);
    }

    challengeFriend() {
      const run = this.lastRun;
      const diff = run ? run.diff : global.DTTR_STORAGE.get().selectedDiff;
      const target = run ? run.score : global.DTTR_STORAGE.getBestFor(diff);
      const diffLabel = global.DTTR_DATA.DIFFICULTIES[diff].label;
      const url = this._buildChallengeUrl(Math.max(100, target), diff);
      const text = `I dare you to beat my ${Math.max(100, target).toLocaleString()} pts on ${diffLabel} in DON'T TOUCH THE RED!`;
      this._shareText("Beat my score!", text, url);
    }

    openModal(title, html) {
      this.els.modalTitle.textContent = title;
      this.els.modalBody.innerHTML = html;
      this.els.modalOverlay.classList.remove('hidden');
    }

    closeModal() {
      this.els.modalOverlay.classList.add('hidden');
    }

    async openLeaderboard() {
      const store = global.DTTR_STORAGE.get();
      const diff = this.activeLbDiff;
      const rows = await global.DTTR_LEADERBOARD.fetchTop(diff, 10);

      const listHtml = rows.map((r, i) => `
        <div class="lb-row ${r.isYou ? 'you' : ''}">
          <span class="lb-rank tabular">#${i + 1}</span>
          <div>
            <div class="lb-name">${escapeHtml(r.name)}${r.isYou ? ' (You)' : ''}</div>
            <div class="lb-meta">${r.time ? `${Number(r.time).toFixed(1)}s survived` : 'Personal Best'}</div>
          </div>
          <span class="lb-score tabular">${r.score.toLocaleString()}</span>
        </div>
      `).join('');

      const html = `
        <div class="name-edit-row">
          <input id="playerNameInput" class="name-input" maxlength="16" placeholder="Your arcade tag" value="${escapeHtml(store.playerName || 'You')}" />
          <button type="button" class="item-action active" id="btnSaveName">Save</button>
        </div>
        <div class="lb-tabs">
          <button type="button" class="lb-tab ${diff === 'easy' ? 'active' : ''}" data-lb="easy">CHILL</button>
          <button type="button" class="lb-tab ${diff === 'normal' ? 'active' : ''}" data-lb="normal">HYPER</button>
          <button type="button" class="lb-tab ${diff === 'hard' ? 'active' : ''}" data-lb="hard">INSANE</button>
        </div>
        <div class="lb-list">${listHtml}</div>
        <p class="arch-note">${global.DTTR_LEADERBOARD.isRemote() ? 'Connected to live global rankings.' : 'Local rankings active (offline-ready). Plug in a REST endpoint via DTTR_LEADERBOARD.useProvider() for global boards.'}</p>
      `;

      this.openModal('LEADERBOARD', html);

      $('btnSaveName').addEventListener('click', () => {
        const val = $('playerNameInput').value;
        const saved = global.DTTR_STORAGE.setName(val);
        global.DTTR_AUDIO.playClick();
        this.showToast(`Tag saved as ${saved}`);
        this.openLeaderboard();
      });

      this.els.modalBody.querySelectorAll('.lb-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          global.DTTR_AUDIO.playClick();
          this.activeLbDiff = tab.dataset.lb;
          this.openLeaderboard();
        });
      });
    }

    openAchievements() {
      const unlocked = global.DTTR_STORAGE.get().unlockedAchievements;
      const html = `
        <div class="arch-note">${unlocked.length} / ${global.DTTR_DATA.ACHIEVEMENTS.length} unlocked</div>
        <div class="item-list">
          ${global.DTTR_DATA.ACHIEVEMENTS.map((a) => {
            const done = unlocked.includes(a.id);
            return `
              <div class="item-card ${done ? 'unlocked' : ''}">
                <div class="item-orb-swatch" style="background:${done ? 'rgba(255,214,0,0.2)' : 'rgba(255,255,255,0.06)'};color:${done ? '#ffd600' : '#5d6678'};border:1px solid ${done ? 'rgba(255,214,0,0.5)' : 'rgba(255,255,255,0.1)'};">${escapeHtml(a.icon)}</div>
                <div class="item-info">
                  <div class="item-title">${escapeHtml(a.name)}</div>
                  <div class="item-desc">${escapeHtml(a.desc)}</div>
                </div>
                <span class="item-action ${done ? 'gold' : ''}">${done ? 'DONE' : `+${a.reward}`}</span>
              </div>
            `;
          }).join('')}
        </div>
      `;
      this.openModal('ACHIEVEMENTS', html);
    }

    openSkins() {
      const store = global.DTTR_STORAGE.get();
      const html = `
        <div class="arch-note">Coin Bank: <strong style="color:#ffd600">${store.coinBank.toLocaleString()}</strong> coins</div>
        <div class="item-list">
          ${global.DTTR_DATA.SKINS.map((sk) => {
            const owned = store.unlockedSkins.includes(sk.id);
            const equipped = store.selectedSkin === sk.id;
            let btnText = 'EQUIP';
            let btnCls = '';
            let disabled = false;
            if (equipped) {
              btnText = 'EQUIPPED';
              btnCls = 'active';
              disabled = true;
            } else if (!owned) {
              if (sk.unlockType === 'coins') {
                btnText = `${sk.cost} COINS`;
                btnCls = 'gold';
                disabled = store.coinBank < sk.cost;
              } else {
                btnText = 'LOCKED';
                disabled = true;
              }
            }
            return `
              <div class="item-card ${equipped ? 'equipped' : ''}">
                <div class="item-orb-swatch" style="background:radial-gradient(circle at 35% 35%, ${sk.core}, ${sk.primary} 52%, ${sk.secondary});box-shadow:0 0 14px ${sk.trail}0.55);"></div>
                <div class="item-info">
                  <div class="item-title">${escapeHtml(sk.name)}</div>
                  <div class="item-desc">${escapeHtml(sk.desc)}</div>
                </div>
                <button type="button" class="item-action ${btnCls}" data-skin="${sk.id}" ${disabled ? 'disabled' : ''}>${btnText}</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
      this.openModal('ORB SKINS', html);

      this.els.modalBody.querySelectorAll('button[data-skin]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const skin = global.DTTR_DATA.getSkinById(btn.dataset.skin);
          const res = global.DTTR_STORAGE.buyOrEquipSkin(skin);
          if (res.ok) {
            this.game.setSkin(skin);
            global.DTTR_AUDIO.playCoin(res.action === 'bought' ? 4 : 1);
            this.showToast(res.action === 'bought' ? `Unlocked ${skin.name}!` : `Equipped ${skin.name}`);
            this.refreshStartMenu();
            this.openSkins();
          }
        });
      });
    }

    openDailyModal() {
      const store = global.DTTR_STORAGE.get();
      const ch = global.DTTR_DATA.getDailyChallenge();
      const done = store.daily.completedDate === ch.dateKey;
      const pct = done ? 100 : (store.daily.bestPctByDate[ch.dateKey] || 0);
      const html = `
        <div class="item-card ${done ? 'unlocked' : ''}">
          <div class="item-orb-swatch" style="background:rgba(255,214,0,0.16);color:#ffd600;border:1px solid rgba(255,214,0,0.45);">★</div>
          <div class="item-info">
            <div class="item-title">${escapeHtml(ch.description)}</div>
            <div class="item-desc">${done ? 'Completed! New challenge unlocks at 00:00 UTC.' : `Reward: +${ch.reward} coins · Progress: ${pct}%`}</div>
          </div>
        </div>
        <div class="daily-progress-track" style="height:8px">
          <div class="daily-progress-fill" style="width:${pct}%;${done ? 'background:#00e676;' : ''}"></div>
        </div>
        <div class="arch-note">Daily Streak: <strong style="color:#fff">${store.daily.streak || 0} days</strong> · Plays reset daily (UTC).</div>
        <button type="button" class="btn-play btn-compact" id="btnDailyPlay">${done ? 'PLAY ANYWAY' : 'ATTEMPT CHALLENGE'}</button>
      `;
      this.openModal('DAILY CHALLENGE', html);
      $('btnDailyPlay').addEventListener('click', () => {
        if (ch.diff) {
          global.DTTR_STORAGE.setDiff(ch.diff);
          this.game.setDifficulty(ch.diff);
          this._syncDiffButtons(ch.diff);
        }
        this.startRun();
      });
    }

    openHowTo() {
      const html = `
        <div class="howto-list">
          <div class="howto-row">
            <span class="howto-dot" style="background:#00e5ff;box-shadow:0 0 10px #00e5ff"></span>
            <div><strong>Move the blue orb</strong> by dragging your finger (mobile), moving your mouse, or using Arrow/WASD keys.</div>
          </div>
          <div class="howto-row">
            <span class="howto-dot" style="background:#ff1744;box-shadow:0 0 10px #ff1744"></span>
            <div><strong>Never touch the red.</strong> Watch for thin warning lines before fast laser shards drop. One hit = Game Over.</div>
          </div>
          <div class="howto-row">
            <span class="howto-dot" style="background:#ffd600;box-shadow:0 0 10px #ffd600"></span>
            <div><strong>Chain gold coins</strong> within 3.8s to stack multipliers up to <strong>x5</strong> and unlock neon orb skins.</div>
          </div>
          <div class="howto-row">
            <span class="howto-dot" style="background:#ffffff;box-shadow:0 0 10px #ffffff"></span>
            <div><strong>Close calls pay extra.</strong> Grazing past a red obstacle triggers a spark bonus. Speed ramps up every <strong>10 seconds</strong>!</div>
          </div>
        </div>
        <button type="button" class="btn-play btn-compact" id="btnHowToPlay">GOT IT — PLAY</button>
      `;
      this.openModal('HOW TO PLAY', html);
      $('btnHowToPlay').addEventListener('click', () => this.startRun());
    }

    showToast(msg) {
      const t = this.els.toast;
      t.textContent = msg;
      t.classList.remove('hidden');
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => t.classList.add('hidden'), 2200);
    }
  }

  global.GameUI = GameUI;
})(window);

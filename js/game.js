/* High-FPS Neon Arcade Game Engine for DON'T TOUCH THE RED! */
(function (global) {
  'use strict';

  const RAMP_INTERVAL = 10.0; // Speeds up every 10 seconds
  const COIN_STREAK_WINDOW = 3.8; // Seconds to chain coin streak multiplier
  const NEAR_MISS_PAD = 18; // Extra px around hitbox for thrilling close-call bonuses

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function circleRectDistSq(cx, cy, rx, ry, rw, rh) {
    const nx = clamp(cx, rx, rx + rw);
    const ny = clamp(cy, ry, ry + rh);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy;
  }

  class ArcadeGame {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.cb = callbacks || {};

      this.width = 400;
      this.height = 700;
      this.dpr = 1;

      this.mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'dying' | 'gameover'
      this.diffKey = 'normal';
      this.diff = global.DTTR_DATA.DIFFICULTIES.normal;
      this.skin = global.DTTR_DATA.SKINS[0];

      // Simulation entities
      this.player = {
        x: 200,
        y: 540,
        vx: 0,
        vy: 0,
        r: 13,        // visual radius
        hitR: 10.2,   // slightly forgiving hitbox for great arcade feel
        trail: [],
        pulse: 0
      };

      this.obstacles = [];
      this.warnings = [];
      this.coins = [];
      this.particles = [];
      this.floaters = [];
      this.rings = [];
      this.stars = [];

      // Timing & scoring
      this.elapsed = 0;
      this.level = 1;
      this.score = 0;
      this.bonusScore = 0;
      this.coinsCollected = 0;
      this.coinStreak = 0;
      this.maxCoinStreak = 0;
      this.coinStreakTimer = 0;
      this.nearMisses = 0;
      this.spawnTimer = 0.6;
      this.coinTimer = 1.4;
      this.lastPattern = '';

      // Game feel
      this.hitstop = 0;
      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.flashColor = '255, 23, 68';
      this.deathTimer = 0;
      this.crossedBest = false;
      this.crossedChallenge = false;
      this.initialBest = 0;
      this.challengeTarget = 0;

      // Controls
      this.targetX = 200;
      this.targetY = 540;
      this.pointerActive = false;
      this.pointerType = 'mouse';
      this.touchId = null;
      this.touchAnchorX = 0;
      this.touchAnchorY = 0;
      this.playerAnchorX = 0;
      this.playerAnchorY = 0;
      this.keys = new Set();

      // Loop
      this.rafId = null;
      this.lastFrame = 0;
      this.hudAccum = 0;

      this._resizeHandler = this.resize.bind(this);
      this._bindEvents();
      this.resize();
      this._initStars();
      this._resetAttract();
    }

    _initStars() {
      this.stars = [];
      const count = 48;
      for (let i = 0; i < count; i++) {
        this.stars.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          r: rand(0.6, 1.9),
          speed: rand(18, 65),
          alpha: rand(0.1, 0.42),
          tint: Math.random() < 0.14 ? '#00e5ff' : Math.random() < 0.1 ? '#ff4569' : '#c7d2e5'
        });
      }
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(260, Math.round(rect.width));
      this.height = Math.max(360, Math.round(rect.height));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Proportional player size feels crisp on both small phones and large desktops
      const baseR = clamp(this.width * 0.032, 11.5, 14.5);
      this.player.r = baseR;
      this.player.hitR = baseR * 0.77;
      this.player.x = clamp(this.player.x, baseR + 10, this.width - baseR - 10);
      this.player.y = clamp(this.player.y, baseR + 68, this.height - baseR - 20);
      this.targetX = this.player.x;
      this.targetY = this.player.y;
    }

    _canvasPoint(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
    }

    _bindEvents() {
      window.addEventListener('resize', this._resizeHandler);

      // Pointer events (unified smooth touch + mouse support)
      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.mode !== 'playing') return;
        global.DTTR_AUDIO.unlock();
        const pt = this._canvasPoint(e.clientX, e.clientY);
        this.pointerActive = true;
        this.pointerType = e.pointerType || 'touch';
        if (this.pointerType === 'touch') {
          this.touchId = e.pointerId;
          // Relative drag with generous direct responsiveness so thumb doesn't occlude the orb
          this.touchAnchorX = pt.x;
          this.touchAnchorY = pt.y;
          this.playerAnchorX = this.player.x;
          this.playerAnchorY = this.player.y;
          // If touching far away, gently glide orb above thumb immediately
          const dist = Math.hypot(pt.x - this.player.x, pt.y - this.player.y);
          if (dist > 140) {
            this.playerAnchorX = clamp(pt.x, this.player.r + 10, this.width - this.player.r - 10);
            this.playerAnchorY = clamp(pt.y - 46, this.player.r + 74, this.height - this.player.r - 24);
          }
          this.targetX = this.playerAnchorX;
          this.targetY = this.playerAnchorY;
          try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        } else {
          this.targetX = pt.x;
          this.targetY = pt.y;
        }
      }, { passive: true });

      this.canvas.addEventListener('pointermove', (e) => {
        if (this.mode !== 'playing') return;
        const pt = this._canvasPoint(e.clientX, e.clientY);
        if (e.pointerType === 'touch') {
          if (this.pointerActive && this.touchId === e.pointerId) {
            // 1.18x sensitivity feels super snappy on phones so you can reach full width effortlessly
            const dx = (pt.x - this.touchAnchorX) * 1.18;
            const dy = (pt.y - this.touchAnchorY) * 1.18;
            this.targetX = clamp(this.playerAnchorX + dx, this.player.r + 10, this.width - this.player.r - 10);
            this.targetY = clamp(this.playerAnchorY + dy, this.player.r + 74, this.height - this.player.r - 24);
          }
        } else {
          this.pointerType = 'mouse';
          this.pointerActive = true;
          this.targetX = clamp(pt.x, this.player.r + 10, this.width - this.player.r - 10);
          this.targetY = clamp(pt.y, this.player.r + 74, this.height - this.player.r - 24);
        }
      }, { passive: true });

      const endTouch = (e) => {
        if (this.touchId === e.pointerId) {
          this.touchId = null;
          this.pointerActive = false;
        }
      };
      this.canvas.addEventListener('pointerup', endTouch, { passive: true });
      this.canvas.addEventListener('pointercancel', endTouch, { passive: true });

      // Keyboard fallback (desktop)
      window.addEventListener('keydown', (e) => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key)) {
          this.keys.add(e.key.toLowerCase());
          if (this.mode === 'playing') e.preventDefault();
        }
      });
      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.key.toLowerCase());
      });
    }

    setDifficulty(diffKey) {
      if (!global.DTTR_DATA.DIFFICULTIES[diffKey]) return;
      this.diffKey = diffKey;
      this.diff = global.DTTR_DATA.DIFFICULTIES[diffKey];
    }

    setSkin(skin) {
      if (skin) this.skin = skin;
    }

    setChallengeTarget(targetScore) {
      this.challengeTarget = Math.max(0, Number(targetScore) || 0);
    }

    startLoop() {
      if (this.rafId) return;
      this.lastFrame = performance.now();
      const tick = (now) => {
        const rawDt = (now - this.lastFrame) / 1000;
        this.lastFrame = now;
        const dt = Math.min(rawDt, 0.05);
        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    _resetEntities() {
      this.obstacles = [];
      this.warnings = [];
      this.coins = [];
      this.particles = [];
      this.floaters = [];
      this.rings = [];
      this.player.trail = [];
      this.player.x = this.width / 2;
      this.player.y = this.height * 0.78;
      this.player.vx = 0;
      this.player.vy = 0;
      this.targetX = this.player.x;
      this.targetY = this.player.y;
    }

    _resetAttract() {
      this.mode = 'menu';
      this._resetEntities();
      this.elapsed = 0;
      this.level = 1;
      this.spawnTimer = 0.4;
      this.coinTimer = 1.6;
      this.shakeMag = 0;
      this.flashAlpha = 0;
      // Seed a few obstacles so the menu looks immediately alive
      for (let i = 0; i < 3; i++) {
        const w = rand(56, 110);
        this.obstacles.push({
          kind: 'bar',
          x: rand(14, Math.max(20, this.width - w - 14)),
          y: rand(60, this.height * 0.55),
          w,
          h: 18,
          vx: 0,
          vy: 155,
          nearMissed: false,
          huePhase: Math.random() * 6
        });
      }
    }

    returnToMenu() {
      global.DTTR_AUDIO.setLevel(1);
      global.DTTR_AUDIO.stopBgm();
      this._resetAttract();
    }

    startGame() {
      global.DTTR_AUDIO.unlock();
      global.DTTR_AUDIO.playStart();
      global.DTTR_AUDIO.setLevel(1);
      global.DTTR_AUDIO.startBgm();

      this.mode = 'playing';
      this._resetEntities();
      this.elapsed = 0;
      this.level = 1;
      this.score = 0;
      this.bonusScore = 0;
      this.coinsCollected = 0;
      this.coinStreak = 0;
      this.maxCoinStreak = 0;
      this.coinStreakTimer = 0;
      this.nearMisses = 0;
      this.spawnTimer = 0.52;
      this.coinTimer = 1.25;
      this.lastPattern = '';
      this.hitstop = 0;
      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.pointerActive = false;
      this.touchId = null;

      this.initialBest = global.DTTR_STORAGE.getBestFor(this.diffKey);
      this.crossedBest = false;
      this.crossedChallenge = false;

      // Soft spawn glow ring
      this.rings.push({ x: this.player.x, y: this.player.y, r: 8, maxR: 80, alpha: 0.75, color: this.skin.primary });
      this._emitHud(true);
    }

    togglePause() {
      if (this.mode === 'playing') {
        this.mode = 'paused';
        global.DTTR_AUDIO.stopBgm();
        return true;
      }
      if (this.mode === 'paused') {
        this.mode = 'playing';
        this.lastFrame = performance.now();
        global.DTTR_AUDIO.startBgm();
        return false;
      }
      return false;
    }

    _currentFallSpeed() {
      const target = this.diff.baseSpeed + (this.level - 1) * this.diff.speedPerLevel;
      return Math.min(this.diff.maxSpeed, target);
    }

    _currentSpawnInterval() {
      return Math.max(this.diff.spawnMin, this.diff.spawnBase - (this.level - 1) * this.diff.spawnDecay);
    }

    _spawnObstacle(isAttract = false) {
      const w = this.width;
      const baseSpeed = isAttract ? 165 : this._currentFallSpeed();
      const playerDia = this.player.r * 2;
      const minGap = Math.max(playerDia * this.diff.minGapFactor, 76);

      // Weighted fair pattern selection
      const roll = Math.random();
      let pattern = 'bar';
      if (!isAttract) {
        if (this.level >= this.diff.allowGatesAt && roll < 0.27 && this.lastPattern !== 'gate') {
          pattern = 'gate';
        } else if (this.level >= this.diff.allowShardsAt && roll >= 0.27 && roll < 0.44) {
          pattern = 'shard';
        } else if (this.level >= this.diff.allowDriftersAt && roll >= 0.44 && roll < 0.65) {
          pattern = 'orb';
        } else if (roll >= 0.85 && this.level >= 2) {
          pattern = 'double';
        }
      }
      this.lastPattern = pattern;

      if (pattern === 'gate') {
        // Horizontal wall with guaranteed clear corridor gap
        const gapW = clamp(rand(minGap, minGap + 38), minGap, w * 0.42);
        const gapX = rand(22, Math.max(24, w - gapW - 22));
        const h = 20;
        const speed = baseSpeed * 0.92;
        const groupId = Math.random();
        if (gapX > 14) {
          this.obstacles.push({
            kind: 'bar',
            x: 0,
            y: -h - 6,
            w: gapX,
            h,
            vx: 0,
            vy: speed,
            nearMissed: false,
            groupId,
            huePhase: rand(0, 6)
          });
        }
        const rightStart = gapX + gapW;
        if (rightStart < w - 14) {
          this.obstacles.push({
            kind: 'bar',
            x: rightStart,
            y: -h - 6,
            w: w - rightStart,
            h,
            vx: 0,
            vy: speed,
            nearMissed: false,
            groupId,
            huePhase: rand(0, 6)
          });
        }
        // Tempting coin right inside the safe gate gap!
        if (Math.random() < 0.65) {
          this._spawnCoinAt(gapX + gapW / 2, -h - 46);
        }
      } else if (pattern === 'shard') {
        // Laser shard with brief top telegraph line so it always feels fair
        const sx = rand(26, w - 26);
        const sw = 12;
        const sh = 52;
        this.warnings.push({
          x: sx,
          w: sw,
          h: sh,
          timer: 0.54,
          maxTimer: 0.54,
          vy: baseSpeed * 1.48
        });
      } else if (pattern === 'orb') {
        const or = rand(14, 21);
        const ox = rand(or + 18, w - or - 18);
        const dir = Math.random() < 0.5 ? -1 : 1;
        this.obstacles.push({
          kind: 'orb',
          x: ox,
          y: -or - 10,
          r: or,
          vx: dir * (this.diff.driftSpeed + rand(0, 32)),
          vy: baseSpeed * rand(0.92, 1.12),
          nearMissed: false,
          huePhase: rand(0, 6)
        });
      } else if (pattern === 'double') {
        // Two separated bars leaving plenty of space between them
        const bw1 = rand(w * 0.16, w * 0.28);
        const bw2 = rand(w * 0.16, w * 0.28);
        const leftX = rand(8, w * 0.22);
        const rightX = clamp(w - bw2 - rand(8, w * 0.22), leftX + bw1 + minGap * 0.9, w - bw2 - 8);
        const speed = baseSpeed * rand(0.95, 1.08);
        this.obstacles.push({
          kind: 'bar',
          x: leftX,
          y: -24,
          w: bw1,
          h: 18,
          vx: 0,
          vy: speed,
          nearMissed: false,
          huePhase: rand(0, 6)
        });
        if (rightX > leftX + bw1 + playerDia * 2.1) {
          this.obstacles.push({
            kind: 'bar',
            x: rightX,
            y: -24 - rand(0, 26),
            w: bw2,
            h: 18,
            vx: 0,
            vy: speed,
            nearMissed: false,
            huePhase: rand(0, 6)
          });
        }
      } else {
        // Standard glowing red bar
        const bw = clamp(rand(w * 0.16, w * 0.42), 54, Math.min(200, w - minGap));
        const bx = rand(10, Math.max(12, w - bw - 10));
        this.obstacles.push({
          kind: 'bar',
          x: bx,
          y: -26,
          w: bw,
          h: rand(16, 22),
          vx: 0,
          vy: baseSpeed * rand(0.92, 1.15),
          nearMissed: false,
          huePhase: rand(0, 6)
        });
      }
    }

    _spawnCoin() {
      // Pick a safe x away from currently incoming top obstacles
      let cx = rand(30, this.width - 30);
      for (let attempt = 0; attempt < 6; attempt++) {
        const cand = rand(30, this.width - 30);
        const unsafe = this.obstacles.some((o) => {
          if (o.y > 160 || o.y < -90) return false;
          if (o.kind === 'orb') return Math.abs(cand - o.x) < o.r + 30;
          return cand > o.x - 24 && cand < o.x + o.w + 24;
        });
        if (!unsafe) {
          cx = cand;
          break;
        }
      }
      this._spawnCoinAt(cx, -24);
    }

    _spawnCoinAt(x, y) {
      this.coins.push({
        x: clamp(x, 26, this.width - 26),
        y,
        r: 10.5,
        vy: Math.max(150, this._currentFallSpeed() * 0.72),
        spin: rand(0, Math.PI * 2),
        collected: false
      });
    }

    _spawnParticles(x, y, color, count, speedMin = 60, speedMax = 240, sizeMin = 2, sizeMax = 4.5) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = rand(speedMin, speedMax);
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: rand(sizeMin, sizeMax),
          life: rand(0.28, 0.72),
          maxLife: 0.72,
          color
        });
      }
    }

    _addFloater(x, y, text, color) {
      this.floaters.push({
        x: clamp(x, 42, this.width - 42),
        y,
        vy: -56,
        text,
        color,
        life: 0.85,
        maxLife: 0.85
      });
    }

    _triggerCrash() {
      this.mode = 'dying';
      this.hitstop = 0.12;
      this.deathTimer = 0.56;
      this.shakeMag = 14;
      this.flashAlpha = 0.65;
      this.flashColor = '255, 23, 68';
      global.DTTR_AUDIO.stopBgm();
      global.DTTR_AUDIO.playCrash();
      if (navigator.vibrate) {
        try { navigator.vibrate([45, 25, 85]); } catch (_) {}
      }
      this.rings.push({ x: this.player.x, y: this.player.y, r: 8, maxR: 130, alpha: 0.95, color: '#ff1744' });
      this._spawnParticles(this.player.x, this.player.y, this.skin.primary, 28, 90, 340, 2.2, 5.2);
      this._spawnParticles(this.player.x, this.player.y, '#ff1744', 22, 60, 260, 2.0, 4.8);
      this._spawnParticles(this.player.x, this.player.y, '#ffffff', 12, 120, 380, 1.5, 3.2);
    }

    _updatePlayerControl(dt) {
      const p = this.player;
      const moveSpeed = 520;
      let kx = 0;
      let ky = 0;
      if (this.keys.has('arrowleft') || this.keys.has('a')) kx -= 1;
      if (this.keys.has('arrowright') || this.keys.has('d')) kx += 1;
      if (this.keys.has('arrowup') || this.keys.has('w')) ky -= 1;
      if (this.keys.has('arrowdown') || this.keys.has('s')) ky += 1;

      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky);
        this.targetX = clamp(this.player.x + (kx / len) * moveSpeed * dt * 1.4, p.r + 10, this.width - p.r - 10);
        this.targetY = clamp(this.player.y + (ky / len) * moveSpeed * dt * 1.4, p.r + 74, this.height - p.r - 24);
      }

      const prevX = p.x;
      const prevY = p.y;
      // Super responsive spring follow (slightly snappier on touch drag)
      const smoothing = this.pointerType === 'touch' ? 28 : 22;
      const blend = 1 - Math.exp(-smoothing * dt);
      p.x += (this.targetX - p.x) * blend;
      p.y += (this.targetY - p.y) * blend;
      p.x = clamp(p.x, p.r + 10, this.width - p.r - 10);
      p.y = clamp(p.y, p.r + 74, this.height - p.r - 24);

      p.vx = (p.x - prevX) / Math.max(dt, 0.001);
      p.vy = (p.y - prevY) / Math.max(dt, 0.001);
    }

    _updateAttractAI(dt) {
      const p = this.player;
      // Find closest threatening obstacle above player and steer away cleanly
      let desiredX = this.width / 2 + Math.sin(this.elapsed * 0.85) * (this.width * 0.24);
      for (const o of this.obstacles) {
        const oy = o.kind === 'orb' ? o.y : o.y + o.h;
        if (oy > p.y - 210 && oy < p.y + 30) {
          if (o.kind === 'orb') {
            if (Math.abs(o.x - p.x) < o.r + 56) {
              desiredX = o.x < this.width / 2 ? o.x + o.r + 95 : o.x - o.r - 95;
            }
          } else {
            if (p.x > o.x - 36 && p.x < o.x + o.w + 36) {
              const leftSpace = o.x;
              const rightSpace = this.width - (o.x + o.w);
              desiredX = leftSpace > rightSpace ? o.x * 0.5 : o.x + o.w + rightSpace * 0.5;
            }
          }
        }
      }
      desiredX = clamp(desiredX, 34, this.width - 34);
      const prevX = p.x;
      p.x += (desiredX - p.x) * (1 - Math.exp(-5.2 * dt));
      p.y = this.height * 0.78 + Math.sin(this.elapsed * 1.4) * 14;
      p.vx = (p.x - prevX) / Math.max(dt, 0.001);
      p.vy = 0;
    }

    update(dt) {
      if (this.mode === 'paused') return;

      // Hitstop freeze frame for juicy crash impact
      if (this.hitstop > 0) {
        this.hitstop -= dt;
        this.shakeMag = Math.max(0, this.shakeMag - dt * 16);
        return;
      }

      // Decay screen juice
      this.shakeMag = Math.max(0, this.shakeMag - dt * 28);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.1);

      const starBoost = this.mode === 'playing' ? 1 + (this.level - 1) * 0.24 : 0.75;
      for (const s of this.stars) {
        s.y += s.speed * starBoost * dt;
        if (s.y > this.height + 4) {
          s.y = -4;
          s.x = Math.random() * this.width;
        }
      }

      // Particles, floaters, rings always animate smoothly
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.96;
        pt.vy *= 0.96;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const f = this.floaters[i];
        f.y += f.vy * dt;
        f.life -= dt;
        if (f.life <= 0) this.floaters.splice(i, 1);
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.r += (r.maxR - r.r) * Math.min(1, dt * 8.5) + 32 * dt;
        r.alpha -= dt * 1.6;
        if (r.alpha <= 0) this.rings.splice(i, 1);
      }

      if (this.mode === 'dying') {
        this.deathTimer -= dt;
        if (this.deathTimer <= 0) {
          this.mode = 'gameover';
          if (this.cb.onGameOver) {
            this.cb.onGameOver({
              score: Math.floor(this.score),
              time: this.elapsed,
              coins: this.coinsCollected,
              maxStreak: this.maxCoinStreak,
              nearMisses: this.nearMisses,
              level: this.level,
              diff: this.diffKey
            });
          }
        }
        return;
      }

      if (this.mode === 'gameover') return;

      this.elapsed += dt;
      this.player.pulse += dt * 5.2;

      if (this.mode === 'menu') {
        this._updateAttractAI(dt);
      } else {
        this._updatePlayerControl(dt);

        // Speed escalation every 10 seconds
        const newLevel = Math.floor(this.elapsed / RAMP_INTERVAL) + 1;
        if (newLevel > this.level) {
          this.level = newLevel;
          global.DTTR_AUDIO.setLevel(this.level);
          global.DTTR_AUDIO.playLevelUp();
          this.flashAlpha = 0.22;
          this.flashColor = '255, 23, 68';
          this.rings.push({ x: this.width / 2, y: this.height / 2, r: 20, maxR: Math.max(this.width, this.height) * 0.72, alpha: 0.45, color: '#ff1744' });
          if (this.cb.onBanner) this.cb.onBanner(`SPEED UP · LVL ${this.level}`, 'speed');
        }

        // Coin streak countdown
        if (this.coinStreakTimer > 0) {
          this.coinStreakTimer -= dt;
          if (this.coinStreakTimer <= 0) {
            this.coinStreak = 0;
          }
        }

        // Score calculation
        this.score = this.elapsed * 10 * this.diff.mult + this.bonusScore;

        // Live milestone celebrations
        if (this.initialBest > 0 && !this.crossedBest && this.score > this.initialBest) {
          this.crossedBest = true;
          global.DTTR_AUDIO.playNewBest();
          if (this.cb.onBanner) this.cb.onBanner('NEW BEST!', 'gold');
          this._spawnParticles(this.player.x, this.player.y, '#ffd600', 18, 70, 220, 2, 4);
        }
        if (this.challengeTarget > 0 && !this.crossedChallenge && this.score > this.challengeTarget) {
          this.crossedChallenge = true;
          global.DTTR_AUDIO.playNewBest();
          if (this.cb.onBanner) this.cb.onBanner('CROWN STOLEN!', 'cyan');
        }
      }

      // Update plasma trail
      this.player.trail.push({ x: this.player.x, y: this.player.y, r: this.player.r });
      if (this.player.trail.length > 14) this.player.trail.shift();

      // Spawn obstacles
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnObstacle(this.mode === 'menu');
        const nextInterval = this.mode === 'menu' ? 0.92 : this._currentSpawnInterval();
        this.spawnTimer = nextInterval * rand(0.86, 1.14);
      }

      // Spawn gold coins
      this.coinTimer -= dt;
      if (this.coinTimer <= 0) {
        if (Math.random() < this.diff.coinChance) this._spawnCoin();
        this.coinTimer = rand(1.6, 2.75);
      }

      // Advance shard warnings
      for (let i = this.warnings.length - 1; i >= 0; i--) {
        const w = this.warnings[i];
        w.timer -= dt;
        if (w.timer <= 0) {
          this.obstacles.push({
            kind: 'bar',
            isShard: true,
            x: w.x - w.w / 2,
            y: -w.h - 4,
            w: w.w,
            h: w.h,
            vx: 0,
            vy: w.vy,
            nearMissed: false,
            huePhase: 0
          });
          this.warnings.splice(i, 1);
        }
      }

      // Advance & collide obstacles
      const px = this.player.x;
      const py = this.player.y;
      const hr = this.player.hitR;

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const o = this.obstacles[i];
        o.y += o.vy * dt;
        o.huePhase += dt * 4.5;

        if (o.kind === 'orb') {
          o.x += o.vx * dt;
          if (o.x < o.r + 6) {
            o.x = o.r + 6;
            o.vx = Math.abs(o.vx);
          } else if (o.x > this.width - o.r - 6) {
            o.x = this.width - o.r - 6;
            o.vx = -Math.abs(o.vx);
          }
          if (o.y - o.r > this.height + 30) {
            this.obstacles.splice(i, 1);
            continue;
          }
          if (this.mode === 'playing') {
            const d = Math.hypot(px - o.x, py - o.y);
            if (d < hr + o.r * 0.86) {
              this._triggerCrash();
              return;
            }
            if (!o.nearMissed && d < hr + o.r * 0.86 + NEAR_MISS_PAD && o.y > py - 8) {
              o.nearMissed = true;
              this._awardNearMiss(px, py);
            }
          }
        } else {
          if (o.y > this.height + 40) {
            this.obstacles.splice(i, 1);
            continue;
          }
          if (this.mode === 'playing') {
            const distSq = circleRectDistSq(px, py, o.x, o.y, o.w, o.h);
            if (distSq < hr * hr) {
              this._triggerCrash();
              return;
            }
            const nmR = hr + NEAR_MISS_PAD;
            if (!o.nearMissed && distSq < nmR * nmR && o.y + o.h >= py - 6) {
              o.nearMissed = true;
              // Prevent double near-miss on same two-part gate
              if (o.groupId) {
                this.obstacles.forEach((other) => {
                  if (other.groupId === o.groupId) other.nearMissed = true;
                });
              }
              this._awardNearMiss(px, py);
            }
          }
        }
      }

      // Advance & collect gold coins
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        c.y += c.vy * dt;
        c.spin += dt * 4.2;

        if (this.mode === 'playing') {
          const dx = px - c.x;
          const dy = py - c.y;
          const dist = Math.hypot(dx, dy);
          // Subtle magnetic pull when close
          if (dist < this.player.r * 3.8 && dist > 1) {
            const pull = (1 - dist / (this.player.r * 3.8)) * 420 * dt;
            c.x += (dx / dist) * pull;
            c.y += (dy / dist) * pull;
          }
          if (dist < this.player.r + c.r + 3) {
            this.coinsCollected += 1;
            this.coinStreak = Math.min(5, this.coinStreak + 1);
            this.maxCoinStreak = Math.max(this.maxCoinStreak, this.coinStreak);
            this.coinStreakTimer = COIN_STREAK_WINDOW;
            const pts = Math.round(25 * this.coinStreak * this.diff.mult);
            this.bonusScore += pts;
            global.DTTR_AUDIO.playCoin(this.coinStreak);
            this._spawnParticles(c.x, c.y, '#ffd600', 12, 45, 190, 1.8, 3.8);
            this.rings.push({ x: c.x, y: c.y, r: 6, maxR: 38, alpha: 0.7, color: '#ffd600' });
            this._addFloater(c.x, c.y - 10, this.coinStreak > 1 ? `+${pts} x${this.coinStreak}` : `+${pts}`, '#ffea66');
            this.coins.splice(i, 1);
            continue;
          }
        }

        if (c.y > this.height + 30) {
          this.coins.splice(i, 1);
        }
      }

      // Throttled HUD updates (~20Hz) keeps DOM silky and battery-friendly on mobile
      if (this.mode === 'playing') {
        this.hudAccum += dt;
        if (this.hudAccum >= 0.05) {
          this.hudAccum = 0;
          this._emitHud(false);
        }
      }
    }

    _awardNearMiss(x, y) {
      this.nearMisses += 1;
      const pts = Math.round(15 * this.diff.mult);
      this.bonusScore += pts;
      global.DTTR_AUDIO.playNearMiss();
      this.rings.push({ x, y, r: this.player.r + 2, maxR: this.player.r + 28, alpha: 0.55, color: this.skin.primary });
      this._addFloater(x, y - 22, `CLOSE! +${pts}`, this.skin.primary);
    }

    _emitHud() {
      if (!this.cb.onHud) return;
      this.cb.onHud({
        score: Math.floor(this.score),
        time: this.elapsed,
        level: this.level,
        rampPct: ((this.elapsed % RAMP_INTERVAL) / RAMP_INTERVAL) * 100,
        coins: this.coinsCollected,
        streak: this.coinStreak,
        nearMisses: this.nearMisses
      });
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      ctx.save();
      // Micro screen shake
      if (this.shakeMag > 0.2) {
        const sx = (Math.random() - 0.5) * this.shakeMag * 2;
        const sy = (Math.random() - 0.5) * this.shakeMag * 2;
        ctx.translate(sx, sy);
      }

      // Deep dark black arcade background
      ctx.fillStyle = '#030306';
      ctx.fillRect(-20, -20, w + 40, h + 40);

      // Subtle top danger aura intensifies gently at higher levels
      const auraAlpha = Math.min(0.18, 0.05 + (this.level - 1) * 0.015);
      const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.34);
      topGrad.addColorStop(0, `rgba(255, 23, 68, ${auraAlpha})`);
      topGrad.addColorStop(1, 'rgba(255, 23, 68, 0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, w, h * 0.34);

      // Subtle motion dust specks
      for (const s of this.stars) {
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Incoming shard telegraph warnings
      for (const wn of this.warnings) {
        const progress = 1 - wn.timer / wn.maxTimer;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 23, 68, ${0.28 + progress * 0.6})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(wn.x, 0);
        ctx.lineTo(wn.x, h);
        ctx.stroke();
        ctx.setLineDash([]);
        // Top lock chevron
        ctx.fillStyle = '#ff1744';
        ctx.globalAlpha = 0.55 + Math.sin(progress * 26) * 0.4;
        ctx.beginPath();
        ctx.moveTo(wn.x, 18);
        ctx.lineTo(wn.x - 8, 5);
        ctx.lineTo(wn.x + 8, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Gold coins
      for (const c of this.coins) {
        const sx = Math.max(0.24, Math.abs(Math.cos(c.spin)));
        ctx.save();
        ctx.translate(c.x, c.y);
        // Outer golden glow
        const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, c.r * 2.1);
        cg.addColorStop(0, 'rgba(255, 214, 0, 0.5)');
        cg.addColorStop(1, 'rgba(255, 214, 0, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, c.r * 2.1, 0, Math.PI * 2);
        ctx.fill();
        // Spinning coin body
        ctx.scale(sx, 1);
        ctx.fillStyle = '#ffd600';
        ctx.beginPath();
        ctx.arc(0, 0, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffab00';
        ctx.stroke();
        // Inner shine ring
        ctx.fillStyle = '#fff59d';
        ctx.beginPath();
        ctx.arc(-2.5, -2.5, c.r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Red obstacles
      for (const o of this.obstacles) {
        ctx.save();
        if (o.kind === 'orb') {
          const pulse = 1 + Math.sin(o.huePhase) * 0.08;
          const rg = ctx.createRadialGradient(o.x, o.y, o.r * 0.25, o.x, o.y, o.r * 1.95 * pulse);
          rg.addColorStop(0, 'rgba(255, 23, 68, 0.62)');
          rg.addColorStop(1, 'rgba(255, 23, 68, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r * 1.95 * pulse, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ff1744';
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
          ctx.fill();

          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ff708d';
          ctx.stroke();

          ctx.fillStyle = '#ffc1cc';
          ctx.beginPath();
          ctx.arc(o.x - o.r * 0.28, o.y - o.r * 0.28, o.r * 0.28, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.shadowColor = '#ff1744';
          ctx.shadowBlur = 16;
          ctx.fillStyle = o.isShard ? '#ff2a55' : '#ff1744';
          this._roundRect(ctx, o.x, o.y, o.w, o.h, o.isShard ? 6 : 8);
          ctx.fill();
          ctx.shadowBlur = 0;

          // Crisp bright neon top edge highlight for unmistakable readability
          ctx.fillStyle = 'rgba(255, 200, 210, 0.72)';
          this._roundRect(ctx, o.x + 3, o.y + 2, Math.max(4, o.w - 6), 3, 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Shockwave rings
      for (const r of this.rings) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.alpha);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Player orb + smooth plasma trail
      if (this.mode !== 'dying' && this.mode !== 'gameover') {
        const p = this.player;
        const tr = p.trail;
        for (let i = 0; i < tr.length; i++) {
          const t = tr[i];
          const ratio = (i + 1) / tr.length;
          ctx.fillStyle = `${this.skin.trail}${ratio * 0.28})`;
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.r * (0.35 + ratio * 0.55), 0, Math.PI * 2);
          ctx.fill();
        }

        const speed = Math.hypot(p.vx, p.vy);
        const stretch = Math.min(0.24, speed / 2600);
        const angle = speed > 20 ? Math.atan2(p.vy, p.vx) : 0;
        const pulseGlow = 1 + Math.sin(p.pulse) * 0.08;

        ctx.save();
        ctx.translate(p.x, p.y);
        // Wide glowing neon halo
        const pg = ctx.createRadialGradient(0, 0, p.r * 0.2, 0, 0, p.r * 3.1 * pulseGlow);
        pg.addColorStop(0, `${this.skin.trail}0.7)`);
        pg.addColorStop(0.42, `${this.skin.trail}0.24)`);
        pg.addColorStop(1, `${this.skin.trail}0)`);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 3.1 * pulseGlow, 0, Math.PI * 2);
        ctx.fill();

        // Squash & stretch body
        ctx.rotate(angle);
        ctx.scale(1 + stretch, 1 - stretch * 0.65);

        ctx.shadowColor = this.skin.primary;
        ctx.shadowBlur = 18;
        const bodyGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, p.r);
        bodyGrad.addColorStop(0, this.skin.core);
        bodyGrad.addColorStop(0.48, this.skin.primary);
        bodyGrad.addColorStop(1, this.skin.secondary);
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Sharp white inner specular nucleus
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-p.r * 0.22, -p.r * 0.22, p.r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Particles
      for (const pt of this.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating score popups
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 13px ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif';
      for (const f of this.floaters) {
        ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillText(f.text, f.x + 1, f.y + 1);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;

      // Subtle screen flash on crash or level-up
      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(${this.flashColor}, ${this.flashAlpha})`;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }

      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }
  }

  global.ArcadeGame = ArcadeGame;
})(window);

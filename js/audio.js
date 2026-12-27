/* Procedural Web Audio API synthesizer — zero external audio downloads, instant load */
(function (global) {
  'use strict';

  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let bgmGain = null;

  let sfxEnabled = true;
  let bgmEnabled = true;
  let bgmPlaying = false;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmLevel = 1;

  // Punchy minor-key arcade synthwave bass & arp frequencies (A minor / F / G / E)
  const BASS_SEQ = [
    110, 110, 110, 110,
    87.31, 87.31, 87.31, 87.31,
    98.0, 98.0, 98.0, 98.0,
    82.41, 82.41, 98.0, 82.41
  ];
  const ARP_SEQ = [
    440, 523.25, 659.25, 523.25,
    349.23, 440, 523.25, 440,
    392.0, 493.88, 587.33, 493.88,
    329.63, 440, 493.88, 659.25
  ];

  function ensureContext() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.65;
      masterGain.connect(ctx.destination);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = sfxEnabled ? 0.9 : 0;
      sfxGain.connect(masterGain);

      bgmGain = ctx.createGain();
      bgmGain.gain.value = bgmEnabled ? 0.24 : 0;
      bgmGain.connect(masterGain);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function setSfx(enabled) {
    sfxEnabled = !!enabled;
    if (sfxGain && ctx) {
      sfxGain.gain.setTargetAtTime(sfxEnabled ? 0.9 : 0, ctx.currentTime, 0.02);
    }
  }

  function setBgm(enabled) {
    bgmEnabled = !!enabled;
    if (bgmGain && ctx) {
      bgmGain.gain.setTargetAtTime(bgmEnabled ? 0.24 : 0, ctx.currentTime, 0.04);
    }
  }

  function setLevel(level) {
    bgmLevel = Math.max(1, Math.min(12, level || 1));
  }

  function playTone({ freq, endFreq, type = 'sine', dur = 0.12, vol = 0.2, delay = 0, target = 'sfx' }) {
    if (target === 'sfx' && !sfxEnabled) return;
    if (target === 'bgm' && !bgmEnabled) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(target === 'bgm' ? bgmGain : sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function playClick() {
    playTone({ freq: 520, endFreq: 760, type: 'triangle', dur: 0.055, vol: 0.16 });
  }

  function playStart() {
    playTone({ freq: 330, endFreq: 440, type: 'triangle', dur: 0.09, vol: 0.22, delay: 0 });
    playTone({ freq: 440, endFreq: 660, type: 'triangle', dur: 0.11, vol: 0.24, delay: 0.06 });
    playTone({ freq: 660, endFreq: 880, type: 'sine', dur: 0.16, vol: 0.2, delay: 0.12 });
  }

  function playCoin(streak) {
    const pitchBoost = Math.min(streak || 1, 8) * 55;
    playTone({ freq: 780 + pitchBoost, endFreq: 1120 + pitchBoost, type: 'sine', dur: 0.09, vol: 0.24 });
    playTone({ freq: 1175 + pitchBoost, endFreq: 1560 + pitchBoost, type: 'triangle', dur: 0.11, vol: 0.14, delay: 0.045 });
  }

  function playNearMiss() {
    playTone({ freq: 420, endFreq: 980, type: 'sine', dur: 0.11, vol: 0.11 });
  }

  function playLevelUp() {
    playTone({ freq: 293.66, endFreq: 440, type: 'sawtooth', dur: 0.16, vol: 0.08, delay: 0 });
    playTone({ freq: 440, endFreq: 587.33, type: 'triangle', dur: 0.18, vol: 0.15, delay: 0.07 });
    playTone({ freq: 587.33, endFreq: 880, type: 'sine', dur: 0.25, vol: 0.16, delay: 0.14 });
  }

  function playNewBest() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      playTone({ freq: f, type: 'triangle', dur: 0.19, vol: 0.22, delay: i * 0.065 });
    });
  }

  function playCrash() {
    if (!sfxEnabled) return;
    const ac = ensureContext();
    if (!ac) return;
    // Low sub punch
    playTone({ freq: 150, endFreq: 34, type: 'sawtooth', dur: 0.34, vol: 0.36 });
    playTone({ freq: 95, endFreq: 28, type: 'square', dur: 0.26, vol: 0.18 });
    // White noise shatter burst
    const len = Math.floor(ac.sampleRate * 0.26);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const noise = ac.createBufferSource();
    noise.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, ac.currentTime);
    filter.frequency.exponentialRampToValueAtTime(260, ac.currentTime + 0.24);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.32, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.26);
    noise.connect(filter);
    filter.connect(g);
    g.connect(sfxGain);
    noise.start();
  }

  function tickBgm() {
    if (!bgmPlaying) return;
    if (bgmEnabled && ctx && ctx.state === 'running') {
      const idx = bgmStep % 16;
      const bass = BASS_SEQ[idx];
      // Driving bass pulse
      playTone({
        freq: bass,
        endFreq: bass * 0.985,
        type: 'sawtooth',
        dur: 0.14,
        vol: idx % 2 === 0 ? 0.24 : 0.15,
        target: 'bgm'
      });
      // Kick thump on beats 0, 4, 8, 12
      if (idx % 4 === 0) {
        playTone({ freq: 118, endFreq: 42, type: 'sine', dur: 0.11, vol: 0.36, target: 'bgm' });
      }
      // Subtle shimmering arp intensifies as level climbs
      if (bgmLevel >= 2 || idx % 2 === 0) {
        const arp = ARP_SEQ[idx] * (bgmLevel >= 5 && idx % 4 === 3 ? 2 : 1);
        playTone({
          freq: arp,
          type: 'triangle',
          dur: 0.11,
          vol: bgmLevel >= 3 ? 0.13 : 0.085,
          target: 'bgm'
        });
      }
    }
    bgmStep++;
    // Tempo subtly accelerates with level for adrenaline
    const bpm = Math.min(156, 124 + (bgmLevel - 1) * 3.5);
    const stepMs = (60 / bpm / 2) * 1000;
    bgmTimer = global.setTimeout(tickBgm, stepMs);
  }

  function startBgm() {
    ensureContext();
    if (bgmPlaying) return;
    bgmPlaying = true;
    bgmStep = 0;
    tickBgm();
  }

  function stopBgm() {
    bgmPlaying = false;
    if (bgmTimer) {
      global.clearTimeout(bgmTimer);
      bgmTimer = null;
    }
  }

  global.DTTR_AUDIO = {
    unlock,
    setSfx,
    setBgm,
    setLevel,
    startBgm,
    stopBgm,
    playClick,
    playStart,
    playCoin,
    playNearMiss,
    playLevelUp,
    playNewBest,
    playCrash
  };
})(window);

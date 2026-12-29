/**
 * Stone Breaker — 100% Procedural Web Audio Soundscape & AAA Multi-Layer Soundtrack Facade.
 * Zero external audio files.
 * Features:
 * - Shared stereo cavern ConvolverNode reverb (1.25s IR) + reusable noise AudioBuffer
 * - Dual-gated { musicDryGain, musicWetGain } synchronized via _syncMusicGains() (zero wet tail leak!)
 * - 12-voice polyphony cap strictly scoped to SFX (never starves stone clacks)
 * - Autoplay-safe user-gesture unlock (zero Chrome console warnings on boot/hover)
 * - iPadOS 'interrupted'/'suspended' auto-resume + automatic suspend on document.hidden
 * - Delegates multi-layer composed 16-bar themes & adaptive intensity to MusicComposer
 */

import {
  LIVE_MASTER_GAIN,
  LIVE_MUSIC_DRY,
  LIVE_MUSIC_WET,
  MusicComposer,
  SCENE_ROOT_FREQS,
  THEMES,
  buildCavernImpulseBuffer,
  buildSharedNoiseBuffer,
  createMusicAudioGraph,
} from './musicComposer.js';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.reverb = null;
    this.sfxGain = null;
    this.sfxReverbSend = null;
    this.musicDryGain = null;
    this.musicWetGain = null;
    this.noiseBuffer = null;
    this.composer = null;

    this.muted = false;
    this.musicEnabled = true;
    this.currentScene = 'title';
    this.musicIntensity = 0.45;
    this.activeVoices = 0;
    this.maxVoices = 12;
    this._lastHoverMs = 0;

    const unlockGesture = () => {
      if (this.muted) return;
      if (this.ctx?.state === 'running' && (!this.musicEnabled || this.composer?._timer)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const startIfReady = () => {
        if (this.ctx && this.ctx.state === 'running' && !this.muted && this.musicEnabled && !document.hidden) {
          this._startMusicLoop();
        }
      };
      if (ctx.state === 'running') {
        startIfReady();
      } else if (typeof ctx.resume === 'function') {
        ctx.resume().then(startIfReady).catch(() => {});
      }
    };

    const resumeHandler = () => this.resume();

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', unlockGesture, { passive: true });
      window.addEventListener('keydown', unlockGesture, { passive: true });
      window.addEventListener('pageshow', resumeHandler);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this._stopMusicLoop();
          if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
            this.ctx.suspend().catch(() => {});
          }
        } else {
          this.resume();
        }
      });
    }
  }

  _syncMusicGains(immediate = false) {
    if (!this.ctx || !this.musicDryGain || !this.musicWetGain) return;
    const active = !this.muted && this.musicEnabled;
    const dryTarget = active ? LIVE_MUSIC_DRY : 0;
    const wetTarget = active ? LIVE_MUSIC_WET : 0;
    const now = this.ctx.currentTime;
    this.musicDryGain.gain.cancelScheduledValues(now);
    this.musicWetGain.gain.cancelScheduledValues(now);
    if (immediate) {
      this.musicDryGain.gain.setValueAtTime(dryTarget, now);
      this.musicWetGain.gain.setValueAtTime(wetTarget, now);
    } else {
      this.musicDryGain.gain.setTargetAtTime(dryTarget, now, 0.05);
      this.musicWetGain.gain.setTargetAtTime(wetTarget, now, 0.05);
    }
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -10;
      this.limiter.knee.value = 16;
      this.limiter.ratio.value = 6;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.14;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : LIVE_MASTER_GAIN;
      this.master.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);

      if (typeof this.ctx.createConvolver === 'function') {
        this.reverb = this.ctx.createConvolver();
        this.reverb.buffer = buildCavernImpulseBuffer(this.ctx, 1.25);
        this.reverb.connect(this.master);
      }

      // SFX bus -> dry master + reverb wet send
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1.0;
      this.sfxGain.connect(this.master);
      if (this.reverb) {
        this.sfxReverbSend = this.ctx.createGain();
        this.sfxReverbSend.gain.value = 0.22;
        this.sfxGain.connect(this.sfxReverbSend);
        this.sfxReverbSend.connect(this.reverb);
      }

      this.noiseBuffer = buildSharedNoiseBuffer(this.ctx, 1.0);

      // Shared dual-gated music graph (both dry & wet gated together -> 0 wet tail leak!)
      const active = !this.muted && this.musicEnabled;
      const graph = createMusicAudioGraph(this.ctx, this.master, this.reverb, {
        dryGain: active ? LIVE_MUSIC_DRY : 0,
        wetGain: active ? LIVE_MUSIC_WET : 0,
      });
      this.musicDryGain = graph.musicDryGain;
      this.musicWetGain = graph.musicWetGain;

      this.composer = new MusicComposer(this.ctx, this.musicDryGain, this.musicWetGain, this.noiseBuffer);
      this.composer.setScene(this.currentScene);
      this.composer.setIntensity(this.musicIntensity);
    }
    this.resume();
    return this.ctx;
  }

  resume() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().then(() => {
        if (!this.muted && this.musicEnabled && !document.hidden && this.ctx?.state === 'running') {
          this._syncMusicGains();
          this._startMusicLoop();
        }
      }).catch(() => {});
    } else if (this.ctx.state === 'running' && !this.muted && this.musicEnabled && !document.hidden) {
      this._syncMusicGains();
      this._startMusicLoop();
    }
  }

  setMuted(m, fromUserGesture = false) {
    this.muted = Boolean(m);
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : LIVE_MASTER_GAIN, now, 0.015);
    }
    this._syncMusicGains();
    if (this.muted) {
      this._stopMusicLoop();
    } else if (this.musicEnabled && !document.hidden && (this.ctx || fromUserGesture)) {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'running') {
        this._startMusicLoop();
      }
    }
  }

  setMusicEnabled(enabled, fromUserGesture = false) {
    this.musicEnabled = Boolean(enabled);
    this._syncMusicGains();
    if (!this.musicEnabled) {
      this._stopMusicLoop();
    } else if (!this.muted && !document.hidden && (this.ctx || fromUserGesture)) {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'running') {
        this._startMusicLoop();
      }
    }
  }

  setMusicScene(scene) {
    const normalized = THEMES[scene] ? scene : 'title';
    this.currentScene = normalized;
    if (this.composer) {
      this.composer.setScene(normalized);
    }
    if (this.ctx && this.ctx.state === 'running' && !this.muted && this.musicEnabled && !document.hidden) {
      this._startMusicLoop();
    }
  }

  setMusicIntensity(level) {
    this.musicIntensity = Math.max(0, Math.min(1, Number(level) || 0));
    if (this.composer) {
      this.composer.setIntensity(this.musicIntensity);
    }
  }

  playStinger(type) {
    if (this.muted || !this.musicEnabled) return;
    if (!this.ctx || this.ctx.state !== 'running' || !this.composer) return;
    this.composer.playStinger(type);
  }

  _startMusicLoop() {
    if (!this.ctx || !this.composer || this.muted || !this.musicEnabled || document.hidden) return;
    if (this.ctx.state !== 'running') return;
    this._syncMusicGains();
    this.composer.start();
  }

  _stopMusicLoop() {
    if (this.composer) {
      this.composer.stop();
    }
  }

  _trackVoice(durationSec) {
    if (this.activeVoices >= this.maxVoices) return false;
    this.activeVoices++;
    setTimeout(() => { this.activeVoices = Math.max(0, this.activeVoices - 1); }, Math.ceil(durationSec * 1000) + 20);
    return true;
  }

  // Authentic Kaya-board Go Stone Clack ("Pachi!") with cached noise buffer & ±6% organic jitter
  playStoneClack(heavy = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this._trackVoice(0.18)) return;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    if (this.noiseBuffer) {
      const nsrc = ctx.createBufferSource();
      nsrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (heavy ? 1850 : 2850) * jitter;
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.55 : 0.42, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
      nsrc.connect(bp).connect(ng).connect(this.sfxGain);
      nsrc.start(now, Math.random() * 0.25, 0.028);
    }

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime((heavy ? 210 : 300) * jitter, now);
    osc1.frequency.exponentialRampToValueAtTime((heavy ? 115 : 165) * jitter, now + 0.085);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(heavy ? 0.40 : 0.30, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc1.connect(g1).connect(this.sfxGain);
    osc1.start(now);
    osc1.stop(now + 0.12);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = (heavy ? 490 : 680) * jitter;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.16, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc2.connect(g2).connect(this.sfxGain);
    osc2.start(now);
    osc2.stop(now + 0.075);
  }

  // Tactile card hover whisper (autoplay-safe: only fires if AudioContext already running!)
  playCardHover() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const nowMs = performance.now();
    if (nowMs - this._lastHoverMs < 90) return;
    this._lastHoverMs = nowMs;
    if (!this._trackVoice(0.06)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(2800, now + 0.035);
    bp.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    src.connect(bp).connect(g).connect(this.sfxGain);
    src.start(now, Math.random() * 0.25, 0.048);
  }

  // Tactile card cast whoosh + subtle arcane chime
  playCardPlay() {
    const ctx = this.ensureContext();
    if (!ctx || !this._trackVoice(0.22)) return;
    const now = ctx.currentTime;
    const [rootHz] = SCENE_ROOT_FREQS[this.currentScene] || SCENE_ROOT_FREQS.title;
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, now);
      bp.frequency.exponentialRampToValueAtTime(3200, now + 0.11);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      src.connect(bp).connect(g).connect(this.sfxGain);
      src.start(now, Math.random() * 0.2, 0.14);
    }
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(rootHz, now);
    osc.frequency.exponentialRampToValueAtTime(rootHz * 1.5, now + 0.14);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.14, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(cg).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playCapture(count = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this._trackVoice(0.5)) return;
    const now = ctx.currentTime;
    const [rootHz] = SCENE_ROOT_FREQS[this.currentScene] || SCENE_ROOT_FREQS.title;

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(148, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.20);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.45, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    sub.connect(sg).connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.24);

    if (this.noiseBuffer) {
      const nsrc = ctx.createBufferSource();
      nsrc.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.26, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      nsrc.connect(hp).connect(ng).connect(this.sfxGain);
      nsrc.start(now, Math.random() * 0.2, 0.09);
    }

    // Key-locked ascending pentatonic shimmer scaled by capture count
    const ratios = [1.0, 1.189, 1.335, 1.498, 2.0];
    const n = Math.min(5, Math.max(1, count));
    for (let i = 0; i < n; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = rootHz * ratios[i];
      const g = ctx.createGain();
      const t0 = now + i * 0.045;
      g.gain.value = 0.0001;
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.20, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    }
  }

  // Sente Denial resonant bronze temple bell locked to active scene's root + 5th!
  playSente() {
    const ctx = this.ensureContext();
    if (!ctx || !this._trackVoice(0.65)) return;
    const now = ctx.currentTime;
    const [rootHz, fifthHz] = SCENE_ROOT_FREQS[this.currentScene] || SCENE_ROOT_FREQS.title;
    for (const [freq, amp, dur] of [[rootHz, 0.22, 0.56], [fifthHz, 0.17, 0.48], [rootHz * 2.756, 0.06, 0.28]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  playChainLightning(hits = 2) {
    const ctx = this.ensureContext();
    if (!ctx || !this._trackVoice(0.95)) return;
    const now = ctx.currentTime;
    const [rootHz] = SCENE_ROOT_FREQS[this.currentScene] || SCENE_ROOT_FREQS.title;
    const ratios = [1.0, 1.122, 1.335, 1.498, 1.782, 2.0];
    const steps = Math.min(ratios.length, Math.max(2, hits + 1));
    for (let i = 0; i < steps; i++) {
      const t0 = now + i * 0.12;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = rootHz * ratios[i];
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3200, t0);
      lp.frequency.exponentialRampToValueAtTime(620, t0 + 0.24);
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      osc.connect(lp).connect(g).connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.28);

      if (this.noiseBuffer) {
        const nz = ctx.createBufferSource();
        nz.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 3400 + i * 350;
        bp.Q.value = 2.8;
        const ng = ctx.createGain();
        ng.gain.value = 0.0001;
        ng.gain.setValueAtTime(0.0001, 0);
        ng.gain.setValueAtTime(0.0001, t0);
        ng.gain.linearRampToValueAtTime(0.24, t0 + 0.004);
        ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);
        nz.connect(bp).connect(ng).connect(this.sfxGain);
        nz.start(t0, Math.random() * 0.5, 0.085);
      }
    }
  }

  playBomb() {
    const ctx = this.ensureContext();
    if (!ctx || !this._trackVoice(0.62)) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.65, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.52);

    if (this.noiseBuffer) {
      const rumble = ctx.createBufferSource();
      rumble.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, now);
      lp.frequency.exponentialRampToValueAtTime(160, now + 0.42);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.52, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      rumble.connect(lp).connect(rg).connect(this.sfxGain);
      rumble.start(now, 0, 0.46);
    }
  }

  playGong() {
    const ctx = this.ensureContext();
    if (!ctx || !this._trackVoice(1.05)) return;
    const now = ctx.currentTime;
    for (const [f, a, d] of [[96, 0.34, 0.95], [144, 0.20, 0.82], [223, 0.13, 0.65], [312, 0.06, 0.45]]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(a, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + d);
      osc.connect(g).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + d + 0.05);
    }
  }

  playNudge() {
    const ctx = this.ensureContext();
    if (!ctx || !this._trackVoice(0.12)) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(132, now + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }
}

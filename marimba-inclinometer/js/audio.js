(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const config = isNode ? require("./config.js") : root.MarimbaConfig;
  const exported = factory(config);
  if (isNode) {
    module.exports = exported;
  }
  root.MarimbaAudio = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  "use strict";

  const AUDIO_STORAGE_KEY = "marimba_inclinometer_audio_v1";

  const DEFAULT_PREFS = Object.freeze({
    masterVolume: 80,
    musicVolume: 55,
    sfxVolume: 85,
    muted: false,
  });

  // Original calming D-minor pentatonic percussion pattern frequencies (Hz)
  const AMBIENT_PATTERN_HZ = [293.66, 440.0, 349.23, 392.0, 293.66, 329.63, 440.0, 523.25];
  const AMBIENT_BASS_HZ = [146.83, 146.83, 174.61, 130.81];

  function clampPercent(value, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) {
      return fallback;
    }
    return Math.max(0, Math.min(100, Math.round(num)));
  }

  function getSafeStorage(customStorage) {
    if (customStorage && typeof customStorage.getItem === "function") {
      return customStorage;
    }
    try {
      if (typeof globalThis !== "undefined" && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function createAudioEngine(options) {
    const opts = options || {};
    const storage = getSafeStorage(opts.storage);
    const storageKey = opts.storageKey || AUDIO_STORAGE_KEY;

    let ctx = null;
    let masterGain = null;
    let musicGain = null;
    let sfxGain = null;
    let musicTimerId = null;
    let stepIndex = 0;
    let lastOverloadAtMs = 0;

    const prefs = {
      masterVolume: DEFAULT_PREFS.masterVolume,
      musicVolume: DEFAULT_PREFS.musicVolume,
      sfxVolume: DEFAULT_PREFS.sfxVolume,
      muted: DEFAULT_PREFS.muted,
    };

    const sfxHistory = [];
    const sfxCounts = {};

    const engine = {
      isUnlocked: false,
      hasUserInteracted: false,
      musicState: "STOPPED",
      musicContextMode: "MENU",
      lastSfxEvent: null,

      getPreferences() {
        return {
          masterVolume: prefs.masterVolume,
          musicVolume: prefs.musicVolume,
          sfxVolume: prefs.sfxVolume,
          muted: prefs.muted,
        };
      },

      savePreferences() {
        if (!storage) {
          return false;
        }
        try {
          storage.setItem(storageKey, JSON.stringify(this.getPreferences()));
          return true;
        } catch (_err) {
          return false;
        }
      },

      loadPreferences() {
        if (!storage) {
          return false;
        }
        try {
          const raw = storage.getItem(storageKey);
          if (!raw) {
            return false;
          }
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== "object") {
            return false;
          }
          if ("masterVolume" in parsed) {
            prefs.masterVolume = clampPercent(parsed.masterVolume, DEFAULT_PREFS.masterVolume);
          }
          if ("musicVolume" in parsed) {
            prefs.musicVolume = clampPercent(parsed.musicVolume, DEFAULT_PREFS.musicVolume);
          }
          if ("sfxVolume" in parsed) {
            prefs.sfxVolume = clampPercent(parsed.sfxVolume, DEFAULT_PREFS.sfxVolume);
          }
          if ("muted" in parsed) {
            prefs.muted = Boolean(parsed.muted);
          }
          this._applyGains();
          return true;
        } catch (_err) {
          return false;
        }
      },

      resetPreferences() {
        prefs.masterVolume = DEFAULT_PREFS.masterVolume;
        prefs.musicVolume = DEFAULT_PREFS.musicVolume;
        prefs.sfxVolume = DEFAULT_PREFS.sfxVolume;
        prefs.muted = DEFAULT_PREFS.muted;
        this._applyGains();
        this.savePreferences();
        return this.getPreferences();
      },

      _ensureAudioGraph() {
        if (ctx) {
          return true;
        }
        const AudioCtx =
          typeof globalThis !== "undefined" &&
          (globalThis.AudioContext || globalThis.webkitAudioContext);
        if (!AudioCtx) {
          return false;
        }
        try {
          ctx = new AudioCtx();
          masterGain = ctx.createGain();
          musicGain = ctx.createGain();
          sfxGain = ctx.createGain();
          musicGain.connect(masterGain);
          sfxGain.connect(masterGain);
          masterGain.connect(ctx.destination);
          this._applyGains();
          return true;
        } catch (_err) {
          ctx = null;
          return false;
        }
      },

      _applyGains() {
        if (!ctx || !masterGain || !musicGain || !sfxGain) {
          return;
        }
        const now = ctx.currentTime || 0;
        const mGain = prefs.muted ? 0 : prefs.masterVolume / 100;
        const muGain = (prefs.musicVolume / 100) * 0.22;
        const fxGain = (prefs.sfxVolume / 100) * 0.55;
        masterGain.gain.setTargetAtTime(mGain, now, 0.02);
        musicGain.gain.setTargetAtTime(muGain, now, 0.04);
        sfxGain.gain.setTargetAtTime(fxGain, now, 0.015);
      },

      unlock(gestureOptions) {
        const fromGesture = !gestureOptions || gestureOptions.fromUserGesture !== false;
        if (!fromGesture) {
          return false;
        }
        this.hasUserInteracted = true;
        this.isUnlocked = true;

        const graphReady = this._ensureAudioGraph();
        if (graphReady && ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
          try {
            ctx.resume();
          } catch (_err) {
            // Safe fallback in headless / restricted environments
          }
        }
        this._applyGains();
        if (!prefs.muted && this.musicState === "STOPPED") {
          this.startMusic();
        }
        return true;
      },

      setMasterVolume(value) {
        prefs.masterVolume = clampPercent(value, prefs.masterVolume);
        this._applyGains();
        this.savePreferences();
        return prefs.masterVolume;
      },

      setMusicVolume(value) {
        prefs.musicVolume = clampPercent(value, prefs.musicVolume);
        this._applyGains();
        this.savePreferences();
        return prefs.musicVolume;
      },

      setSfxVolume(value) {
        prefs.sfxVolume = clampPercent(value, prefs.sfxVolume);
        this._applyGains();
        this.savePreferences();
        return prefs.sfxVolume;
      },

      setMuted(flag) {
        prefs.muted = Boolean(flag);
        this._applyGains();
        if (prefs.muted) {
          this.pauseMusic("MUTED");
        } else if (this.hasUserInteracted && prefs.musicVolume > 0) {
          this.resumeMusic();
        }
        this.savePreferences();
        return prefs.muted;
      },

      toggleMute() {
        return this.setMuted(!prefs.muted);
      },

      _scheduleBarTone(freqHz, startOffsetSec, durationSec, amplitude, destination, optionsTone) {
        if (!ctx || !destination) {
          return;
        }
        const toneOpts = optionsTone || {};
        const now = (ctx.currentTime || 0) + Math.max(0, startOffsetSec || 0);
        const dur = Math.max(0.04, durationSec || 0.16);
        const amp = Math.max(0.001, amplitude || 0.2);

        try {
          // Fundamental rosewood bar resonance
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = toneOpts.wave || "sine";
          osc.frequency.setValueAtTime(freqHz, now);
          if (toneOpts.endFreqHz) {
            osc.frequency.exponentialRampToValueAtTime(
              Math.max(30, toneOpts.endFreqHz),
              now + dur
            );
          }

          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(amp, now + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

          osc.connect(gain);
          gain.connect(destination);
          osc.start(now);
          osc.stop(now + dur + 0.02);

          // Woody 4th harmonic marimba overtone
          if (!toneOpts.noOvertone) {
            const over = ctx.createOscillator();
            const overGain = ctx.createGain();
            over.type = "triangle";
            over.frequency.setValueAtTime(freqHz * 4, now);
            overGain.gain.setValueAtTime(0.0001, now);
            overGain.gain.linearRampToValueAtTime(amp * 0.26, now + 0.004);
            overGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(0.06, dur * 0.45));
            over.connect(overGain);
            overGain.connect(destination);
            over.start(now);
            over.stop(now + Math.min(0.08, dur * 0.5));
          }
        } catch (_err) {
          // Safe guard if oscillator fails in constrained environment
        }
      },

      _recordAndPlaySfx(name, playFn) {
        const effectiveGain =
          prefs.muted ? 0 : (prefs.masterVolume / 100) * (prefs.sfxVolume / 100);

        let played = false;
        let reason = "OK";
        if (!this.hasUserInteracted || !this.isUnlocked) {
          reason = "AWAITING_USER_INTERACTION";
        } else if (prefs.muted || effectiveGain <= 0.001) {
          reason = "MUTED";
        } else {
          played = true;
          if (ctx && sfxGain && typeof playFn === "function") {
            playFn();
          }
        }

        const record = {
          name,
          played,
          reason,
          effectiveGain: Math.round(effectiveGain * 1000) / 1000,
          timestampMs: Date.now(),
        };
        this.lastSfxEvent = record;
        sfxCounts[name] = (sfxCounts[name] || 0) + 1;
        sfxHistory.push(record);
        if (sfxHistory.length > 64) {
          sfxHistory.shift();
        }
        return record;
      },

      playButtonClick() {
        return this._recordAndPlaySfx("button_click", () => {
          this._scheduleBarTone(659.25, 0, 0.065, 0.24, sfxGain, { wave: "triangle" });
        });
      },

      playNodeSelect() {
        return this._recordAndPlaySfx("node_select", () => {
          this._scheduleBarTone(523.25, 0, 0.11, 0.22, sfxGain);
          this._scheduleBarTone(783.99, 0.02, 0.12, 0.12, sfxGain, { noOvertone: true });
        });
      },

      playNodePlace() {
        return this._recordAndPlaySfx("node_place", () => {
          this._scheduleBarTone(329.63, 0, 0.14, 0.28, sfxGain);
          this._scheduleBarTone(440.0, 0.045, 0.16, 0.2, sfxGain);
        });
      },

      playAdjustmentSuccess() {
        return this._recordAndPlaySfx("adjustment_success", () => {
          this._scheduleBarTone(392.0, 0, 0.16, 0.24, sfxGain);
          this._scheduleBarTone(587.33, 0.055, 0.22, 0.24, sfxGain);
        });
      },

      playInvalidMove() {
        return this._recordAndPlaySfx("invalid_move", () => {
          this._scheduleBarTone(196.0, 0, 0.14, 0.26, sfxGain, { wave: "sawtooth", noOvertone: true });
          this._scheduleBarTone(185.0, 0.04, 0.18, 0.24, sfxGain, { wave: "triangle", endFreqHz: 146.83 });
        });
      },

      playOverloadWarning() {
        const now = Date.now();
        if (now - lastOverloadAtMs < 420) {
          return {
            name: "overload_warning",
            played: false,
            reason: "THROTTLED",
            timestampMs: now,
          };
        }
        lastOverloadAtMs = now;
        return this._recordAndPlaySfx("overload_warning", () => {
          this._scheduleBarTone(164.81, 0, 0.22, 0.3, sfxGain, { wave: "sawtooth", endFreqHz: 110.0, noOvertone: true });
          this._scheduleBarTone(233.08, 0.09, 0.2, 0.22, sfxGain, { wave: "triangle", noOvertone: true });
        });
      },

      playDampenerPulse() {
        return this._recordAndPlaySfx("dampener_pulse", () => {
          this._scheduleBarTone(293.66, 0, 0.09, 0.16, sfxGain, { wave: "sine" });
        });
      },

      playLevelComplete() {
        return this._recordAndPlaySfx("level_complete", () => {
          const notes = [523.25, 659.25, 783.99, 880.0, 1046.5];
          notes.forEach((hz, idx) => {
            this._scheduleBarTone(hz, idx * 0.075, 0.28, 0.24, sfxGain);
          });
        });
      },

      playFinalVictory() {
        return this._recordAndPlaySfx("final_victory", () => {
          const fanfare = [261.63, 392.0, 523.25, 659.25, 783.99, 987.77, 1046.5];
          fanfare.forEach((hz, idx) => {
            this._scheduleBarTone(hz, idx * 0.085, 0.55, 0.24, sfxGain);
          });
          this._scheduleBarTone(523.25, 0.65, 0.9, 0.2, sfxGain, { noOvertone: true });
          this._scheduleBarTone(783.99, 0.65, 0.9, 0.18, sfxGain, { noOvertone: true });
        });
      },

      _tickMusicStep() {
        if (this.musicState !== "PLAYING" || prefs.muted || !this.hasUserInteracted) {
          return;
        }
        const melodyHz = AMBIENT_PATTERN_HZ[stepIndex % AMBIENT_PATTERN_HZ.length];
        if (ctx && musicGain) {
          const isGameplay = this.musicContextMode === "GAMEPLAY";
          const amp = isGameplay ? 0.14 : 0.1;
          this._scheduleBarTone(melodyHz, 0.02, 0.36, amp, musicGain);
          if (stepIndex % 2 === 0) {
            const bassHz = AMBIENT_BASS_HZ[(stepIndex / 2) % AMBIENT_BASS_HZ.length];
            this._scheduleBarTone(bassHz, 0.02, 0.65, amp * 0.85, musicGain, { noOvertone: true });
          }
        }
        stepIndex = (stepIndex + 1) % AMBIENT_PATTERN_HZ.length;
      },

      startMusic() {
        if (!this.hasUserInteracted || !this.isUnlocked) {
          return false;
        }
        if (prefs.muted || prefs.musicVolume <= 0 || prefs.masterVolume <= 0) {
          this.musicState = prefs.muted ? "MUTED" : "PAUSED";
          return false;
        }
        if (this.musicState === "PLAYING" && musicTimerId !== null) {
          return true;
        }
        this.musicState = "PLAYING";
        this._ensureAudioGraph();
        this._applyGains();
        if (musicTimerId !== null) {
          globalThis.clearInterval(musicTimerId);
          musicTimerId = null;
        }
        this._tickMusicStep();
        if (typeof globalThis.setInterval === "function") {
          musicTimerId = globalThis.setInterval(() => {
            this._tickMusicStep();
          }, 420);
        }
        return true;
      },

      pauseMusic(reasonState) {
        if (musicTimerId !== null && typeof globalThis.clearInterval === "function") {
          globalThis.clearInterval(musicTimerId);
          musicTimerId = null;
        }
        this.musicState = reasonState || "PAUSED";
        return this.musicState;
      },

      resumeMusic() {
        if (prefs.muted || !this.hasUserInteracted || prefs.musicVolume <= 0) {
          return false;
        }
        return this.startMusic();
      },

      stopMusic() {
        if (musicTimerId !== null && typeof globalThis.clearInterval === "function") {
          globalThis.clearInterval(musicTimerId);
          musicTimerId = null;
        }
        stepIndex = 0;
        this.musicState = "STOPPED";
        return true;
      },

      syncPlaybackState(context) {
        const c = context || {};
        this.musicContextMode = c.screenState === "GAMEPLAY" ? "GAMEPLAY" : "MENU";
        if (!this.hasUserInteracted || !this.isUnlocked) {
          return this.musicState;
        }
        if (prefs.muted) {
          this.pauseMusic("MUTED");
        } else if (c.isPaused || c.isGameOver || c.pendingConfirm) {
          this.pauseMusic("PAUSED");
        } else if (prefs.musicVolume > 0 && prefs.masterVolume > 0) {
          this.startMusic();
        } else {
          this.pauseMusic("PAUSED");
        }
        return this.musicState;
      },

      getTelemetry() {
        return {
          isUnlocked: this.isUnlocked,
          hasUserInteracted: this.hasUserInteracted,
          musicState: this.musicState,
          musicContextMode: this.musicContextMode,
          preferences: this.getPreferences(),
          sfxCounts: { ...sfxCounts },
          sfxHistory: sfxHistory.slice(),
          lastSfxEvent: this.lastSfxEvent,
        };
      },

      resetHistory() {
        sfxHistory.length = 0;
        Object.keys(sfxCounts).forEach((k) => {
          delete sfxCounts[k];
        });
        this.lastSfxEvent = null;
      },
    };

    engine.loadPreferences();
    return engine;
  }

  return {
    AUDIO_STORAGE_KEY,
    DEFAULT_PREFS,
    createAudioEngine,
  };
});

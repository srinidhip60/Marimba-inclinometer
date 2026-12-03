(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const config = isNode ? require("./config.js") : root.MarimbaConfig;
  const exported = factory(config);
  if (isNode) {
    module.exports = exported;
  }
  root.MarimbaRhythm = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  "use strict";

  const PALETTE = Config.PALETTE;
  const RHYTHM_CFG = Config.RHYTHM_CONFIG || {
    defaultBpm: 92,
    defaultActiveWindowSec: 0.35,
    defaultOffBeatOffset: 0.5,
    holdCheckCooldownSec: 0.32,
    feedbackDurationSec: 0.8,
    percussionCues: {},
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function drawRoundedRectPath(ctx, x, y, width, height, radius) {
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
      return;
    }
    const r = Math.min(radius, width * 0.5, height * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * Subtle percussion sound placeholder dispatcher reserved for Web Audio integration.
   */
  function createPercussionPlaceholder() {
    let customHandler = null;
    const cueHistory = [];

    return {
      lastCue: null,
      cueHistory,

      registerHandler(fn) {
        customHandler = typeof fn === "function" ? fn : null;
      },

      playPercussionCue(cueKey, settings, timestampSec) {
        const enabled = !settings || settings.audioEnabled !== false;
        const volume = settings && typeof settings.volume === "number" ? clamp(settings.volume, 0, 100) / 100 : 0.75;
        const spec = (RHYTHM_CFG.percussionCues && RHYTHM_CFG.percussionCues[cueKey]) || {
          cue: `marimba-${cueKey || "pulse"}`,
          pitchHz: 261.63,
          gain: 0.15,
        };

        const event = {
          key: cueKey,
          cue: spec.cue,
          pitchHz: spec.pitchHz,
          gain: Math.round(spec.gain * volume * 1000) / 1000,
          muted: !enabled || volume <= 0,
          timestampSec: Number(timestampSec) || 0,
        };

        this.lastCue = event;
        cueHistory.push(event);
        if (cueHistory.length > 32) {
          cueHistory.shift();
        }

        if (customHandler && !event.muted) {
          try {
            customHandler(event);
          } catch (_err) {
            // Keep placeholder safe if a downstream audio hook fails
          }
        }
        return event;
      },

      getCueHistory() {
        return cueHistory.slice();
      },

      reset() {
        this.lastCue = null;
        cueHistory.length = 0;
      },
    };
  }

  const audioPlaceholders = createPercussionPlaceholder();

  function computeCycleMetrics(rhythmState, elapsedOverride) {
    const elapsed =
      typeof elapsedOverride === "number" && Number.isFinite(elapsedOverride)
        ? Math.max(0, elapsedOverride)
        : Math.max(0, Number(rhythmState.elapsedSec) || 0);

    const bpm = Math.max(30, Number(rhythmState.bpm) || RHYTHM_CFG.defaultBpm);
    const beatIntervalSec = 60 / bpm;
    const beatIndex = Math.floor(elapsed / beatIntervalSec);
    const beatProgress = (elapsed % beatIntervalSec) / beatIntervalSec;

    const rawOffset =
      typeof rhythmState.offBeatOffsetSec === "number"
        ? rhythmState.offBeatOffsetSec
        : RHYTHM_CFG.defaultOffBeatOffset;
    const offBeatCenter = clamp(
      rawOffset > 1 ? (rawOffset % beatIntervalSec) / beatIntervalSec : rawOffset,
      0.15,
      0.85
    );

    const activeWindowSec = Math.max(
      0.08,
      Number(rhythmState.activeWindowSec) || RHYTHM_CFG.defaultActiveWindowSec
    );
    const halfWindowFrac = clamp((activeWindowSec * 0.5) / beatIntervalSec, 0.08, 0.44);
    const windowStartFrac = offBeatCenter - halfWindowFrac;
    const windowEndFrac = offBeatCenter + halfWindowFrac;
    const inTimingWindow =
      !rhythmState.enabled ||
      (beatProgress >= windowStartFrac && beatProgress <= windowEndFrac);

    let countdownSec = 0;
    let windowStatus = "FREE";
    if (rhythmState.enabled) {
      if (inTimingWindow) {
        countdownSec = Math.max(0, (windowEndFrac - beatProgress) * beatIntervalSec);
        windowStatus = "ACTIVE";
      } else if (beatProgress < windowStartFrac) {
        countdownSec = Math.max(0, (windowStartFrac - beatProgress) * beatIntervalSec);
        windowStatus = "APPROACHING";
      } else {
        countdownSec = Math.max(0, (1 - beatProgress + windowStartFrac) * beatIntervalSec);
        windowStatus = "COOLDOWN";
      }
    } else {
      countdownSec = Math.max(0, (1 - beatProgress) * beatIntervalSec);
      windowStatus = "FREE";
    }

    const timingOffsetSec = (beatProgress - offBeatCenter) * beatIntervalSec;
    const offBeatProximity = clamp(
      1 - Math.abs(beatProgress - offBeatCenter) / Math.max(0.01, halfWindowFrac),
      0,
      1
    );

    return {
      elapsed,
      bpm,
      beatIntervalSec,
      beatIndex,
      beatProgress,
      offBeatCenter,
      halfWindowFrac,
      windowStartFrac,
      windowEndFrac,
      activeWindowSec,
      inTimingWindow,
      countdownSec,
      windowStatus,
      timingOffsetSec,
      offBeatProximity,
    };
  }

  /**
   * Creates the deltaTime-driven rhythm and acoustic dampener state object.
   */
  function createRhythmState(dampenerTiming) {
    const state = {
      enabled: false,
      bpm: RHYTHM_CFG.defaultBpm,
      beatIntervalSec: 60 / RHYTHM_CFG.defaultBpm,
      activeWindowSec: RHYTHM_CFG.defaultActiveWindowSec,
      offBeatOffsetSec: RHYTHM_CFG.defaultOffBeatOffset,
      penaltyMode: "free",
      penaltyPoints: 0,
      phases: [],
      elapsedSec: 0,
      beatIndex: 0,
      beatProgress: 0,
      offBeatCenter: 0.5,
      windowStartFrac: 0.25,
      windowEndFrac: 0.75,
      inTimingWindow: true,
      windowStatus: "FREE",
      countdownSec: 0,
      timingOffsetSec: 0,
      offBeatProximity: 1,
      beatPulse: 0,
      offBeatPulse: 0,
      feedbackType: null,
      feedbackTimer: 0,
      feedbackPulse: 0,
      feedbackMessage: "",
      lastPrecisionLabel: "",
      lastOffsetMs: 0,
      holdCheckCooldown: 0,
      totalAttempts: 0,
      successfulHits: 0,
      missedAttempts: 0,
      precisionSum: 0,
      streak: 0,
      bestStreak: 0,
      accuracyPercent: 100,
      accuracyGrade: "READY",
      activeDampenerRailIds: [],
      armedDampenerRailIds: [],
      lastSoundCue: null,
    };

    if (dampenerTiming) {
      resetRhythmState(state, dampenerTiming);
    }
    return state;
  }

  /**
   * Resets and configures rhythm timing parameters for a level configuration.
   */
  function resetRhythmState(rhythmState, dampenerTiming) {
    if (!rhythmState) {
      return null;
    }
    const cfg = dampenerTiming && typeof dampenerTiming === "object" ? dampenerTiming : {};
    const enabled = Boolean(cfg.enabled);
    const bpm = Math.max(30, Number(cfg.bpm) || RHYTHM_CFG.defaultBpm);
    const beatIntervalSec = Number(cfg.beatIntervalSec) > 0 ? Number(cfg.beatIntervalSec) : 60 / bpm;

    rhythmState.enabled = enabled;
    rhythmState.bpm = bpm;
    rhythmState.beatIntervalSec = beatIntervalSec;
    rhythmState.activeWindowSec =
      Number(cfg.activeWindowSec) > 0
        ? Number(cfg.activeWindowSec)
        : RHYTHM_CFG.defaultActiveWindowSec;
    rhythmState.offBeatOffsetSec =
      typeof cfg.offBeatOffsetSec === "number"
        ? cfg.offBeatOffsetSec
        : RHYTHM_CFG.defaultOffBeatOffset;
    rhythmState.penaltyMode =
      typeof cfg.penaltyMode === "string"
        ? cfg.penaltyMode
        : enabled
          ? "penalize"
          : "free";
    rhythmState.penaltyPoints =
      typeof cfg.penaltyPoints === "number" && cfg.penaltyPoints >= 0
        ? cfg.penaltyPoints
        : enabled
          ? 20
          : 0;
    rhythmState.phases = Array.isArray(cfg.phases)
      ? cfg.phases.map((p) => ({ ...p }))
      : [];

    rhythmState.elapsedSec = 0;
    rhythmState.beatPulse = 0;
    rhythmState.offBeatPulse = 0;
    rhythmState.feedbackType = null;
    rhythmState.feedbackTimer = 0;
    rhythmState.feedbackPulse = 0;
    rhythmState.feedbackMessage = "";
    rhythmState.lastPrecisionLabel = "";
    rhythmState.lastOffsetMs = 0;
    rhythmState.holdCheckCooldown = 0;
    rhythmState.totalAttempts = 0;
    rhythmState.successfulHits = 0;
    rhythmState.missedAttempts = 0;
    rhythmState.precisionSum = 0;
    rhythmState.streak = 0;
    rhythmState.bestStreak = 0;
    rhythmState.accuracyPercent = 100;
    rhythmState.accuracyGrade = enabled ? "ARMED" : "FREE";
    rhythmState.activeDampenerRailIds = [];
    rhythmState.armedDampenerRailIds = [];
    rhythmState.lastSoundCue = null;

    const initial = computeCycleMetrics(rhythmState, 0);
    rhythmState.beatIndex = initial.beatIndex;
    rhythmState.beatProgress = initial.beatProgress;
    rhythmState.offBeatCenter = initial.offBeatCenter;
    rhythmState.windowStartFrac = initial.windowStartFrac;
    rhythmState.windowEndFrac = initial.windowEndFrac;
    rhythmState.inTimingWindow = initial.inTimingWindow;
    rhythmState.windowStatus = initial.windowStatus;
    rhythmState.countdownSec = initial.countdownSec;
    rhythmState.timingOffsetSec = initial.timingOffsetSec;
    rhythmState.offBeatProximity = initial.offBeatProximity;

    return rhythmState;
  }

  /**
   * Advances rhythm beat progress, off-beat windows, countdowns, and visual pulse timers using deltaTime.
   */
  function updateRhythm(rhythmState, deltaTime, settings) {
    if (!rhythmState) {
      return null;
    }

    const dt = Math.max(0, Number(deltaTime) || 0);
    const prevBeatIndex = rhythmState.beatIndex;
    const prevInWindow = rhythmState.inTimingWindow;

    rhythmState.elapsedSec += dt;

    if (rhythmState.holdCheckCooldown > 0) {
      rhythmState.holdCheckCooldown = Math.max(0, rhythmState.holdCheckCooldown - dt);
    }
    if (rhythmState.feedbackTimer > 0) {
      rhythmState.feedbackTimer = Math.max(0, rhythmState.feedbackTimer - dt);
      rhythmState.feedbackPulse = clamp(
        rhythmState.feedbackTimer / RHYTHM_CFG.feedbackDurationSec,
        0,
        1
      );
      if (rhythmState.feedbackTimer === 0) {
        rhythmState.feedbackType = null;
        rhythmState.feedbackMessage = "";
      }
    }

    rhythmState.beatPulse = Math.max(0, rhythmState.beatPulse - dt * 2.6);
    rhythmState.offBeatPulse = Math.max(0, rhythmState.offBeatPulse - dt * 2.4);

    const metrics = computeCycleMetrics(rhythmState);
    rhythmState.beatIntervalSec = metrics.beatIntervalSec;
    rhythmState.beatIndex = metrics.beatIndex;
    rhythmState.beatProgress = metrics.beatProgress;
    rhythmState.offBeatCenter = metrics.offBeatCenter;
    rhythmState.windowStartFrac = metrics.windowStartFrac;
    rhythmState.windowEndFrac = metrics.windowEndFrac;
    rhythmState.inTimingWindow = metrics.inTimingWindow;
    rhythmState.windowStatus = metrics.windowStatus;
    rhythmState.countdownSec = metrics.countdownSec;
    rhythmState.timingOffsetSec = metrics.timingOffsetSec;
    rhythmState.offBeatProximity = metrics.offBeatProximity;

    if (dt > 0 && metrics.beatIndex > prevBeatIndex) {
      rhythmState.beatPulse = 1.0;
      rhythmState.lastSoundCue = audioPlaceholders.playPercussionCue(
        "beat",
        settings,
        rhythmState.elapsedSec
      );
    }

    if (dt > 0 && rhythmState.enabled && !prevInWindow && metrics.inTimingWindow) {
      rhythmState.offBeatPulse = 1.0;
      rhythmState.lastSoundCue = audioPlaceholders.playPercussionCue(
        "offbeat",
        settings,
        rhythmState.elapsedSec
      );
    }

    return rhythmState;
  }

  /**
   * Updates per-rail acoustic dampener zone states on the off-beat rhythm.
   */
  function updateDampener(rhythmState, rails, deltaTime) {
    const safeRails = Array.isArray(rails) ? rails : [];
    if (!rhythmState) {
      return { activeRailIds: [], armedRailIds: [], inTimingWindow: true, beatIndex: 0 };
    }

    const dt = Math.max(0, Number(deltaTime) || 0);
    const activeRailIds = [];
    const armedRailIds = [];
    const phases = Array.isArray(rhythmState.phases) ? rhythmState.phases : [];

    safeRails.forEach((rail, idx) => {
      if (!rail) {
        return;
      }
      if (!rail.dampener) {
        rail.dampener = { enabled: false, beatModulo: 2, activeBeat: 1, isActive: false };
      }

      const railIdx = typeof rail.index === "number" ? rail.index : idx;
      const phaseCfg = phases.find((p) => p && p.railIndex === railIdx);

      if (!rhythmState.enabled || !phaseCfg) {
        rail.dampener.enabled = false;
        rail.dampener.isArmed = false;
        rail.dampener.isActive = false;
        rail.dampener.pulseLevel = Math.max(0, (rail.dampener.pulseLevel || 0) - dt * 4);
        return;
      }

      const beatModulo = Math.max(1, Number(phaseCfg.beatModulo) || 2);
      const activeBeat = Math.max(0, Number(phaseCfg.activeBeat) || 0) % beatModulo;
      const beatMatches = rhythmState.beatIndex % beatModulo === activeBeat;

      rail.dampener.enabled = true;
      rail.dampener.beatModulo = beatModulo;
      rail.dampener.activeBeat = activeBeat;
      rail.dampener.isArmed = beatMatches;
      rail.dampener.isActive = beatMatches && Boolean(rhythmState.inTimingWindow);

      const targetPulse = rail.dampener.isActive
        ? 1.0
        : beatMatches
          ? 0.45
          : 0.14;
      const currentPulse = Number(rail.dampener.pulseLevel) || 0;
      rail.dampener.pulseLevel =
        dt > 0 ? currentPulse + (targetPulse - currentPulse) * Math.min(1, dt * 12) : targetPulse;

      if (rail.dampener.isArmed) {
        armedRailIds.push(rail.id);
      }
      if (rail.dampener.isActive) {
        activeRailIds.push(rail.id);
      }
    });

    rhythmState.armedDampenerRailIds = armedRailIds;
    rhythmState.activeDampenerRailIds = activeRailIds;

    return {
      activeRailIds,
      armedRailIds,
      inTimingWindow: rhythmState.inTimingWindow,
      beatIndex: rhythmState.beatIndex,
    };
  }

  /**
   * Calculates current rhythm accuracy percentage and grade from recorded attempts.
   */
  function calculateRhythmAccuracy(rhythmState) {
    if (!rhythmState) {
      return {
        accuracyPercent: 100,
        successfulHits: 0,
        missedAttempts: 0,
        totalAttempts: 0,
        streak: 0,
        bestStreak: 0,
        grade: "READY",
      };
    }

    const total = Math.max(0, Number(rhythmState.totalAttempts) || 0);
    const hits = Math.max(0, Number(rhythmState.successfulHits) || 0);
    const misses = Math.max(0, Number(rhythmState.missedAttempts) || 0);

    let accuracyPercent = 100;
    if (total > 0) {
      const hitRatio = hits / total;
      const avgPrecision = hits > 0 ? clamp(rhythmState.precisionSum / hits, 0, 1) : 0;
      // Weighted: 80% hit rate + 20% off-beat center precision when hits exist
      const blended = hits > 0 ? hitRatio * 0.8 + hitRatio * avgPrecision * 0.2 : 0;
      accuracyPercent = Math.round(clamp(blended * 100, 0, 100));
    }

    let grade = rhythmState.enabled ? "ARMED" : "FREE";
    if (total > 0) {
      if (accuracyPercent >= 92) {
        grade = "PERFECT";
      } else if (accuracyPercent >= 78) {
        grade = "SHARP";
      } else if (accuracyPercent >= 58) {
        grade = "STEADY";
      } else {
        grade = "OFF-BEAT";
      }
    }

    rhythmState.accuracyPercent = accuracyPercent;
    rhythmState.accuracyGrade = grade;

    return {
      accuracyPercent,
      successfulHits: hits,
      missedAttempts: misses,
      totalAttempts: total,
      streak: rhythmState.streak || 0,
      bestStreak: rhythmState.bestStreak || 0,
      grade,
    };
  }

  /**
   * Evaluates whether an inclinometer adjustment occurs within the allowed off-beat timing window.
   */
  function checkTimingWindow(rhythmState, options) {
    const opts = options || {};
    if (!rhythmState) {
      return {
        allowed: true,
        inWindow: true,
        rejected: false,
        penalized: false,
        penaltyPoints: 0,
        mode: "free",
        timingOffsetSec: 0,
        countdownSec: 0,
        status: "FREE",
        message: "",
        soundCue: "none",
      };
    }

    const metrics = computeCycleMetrics(rhythmState, opts.elapsedSec);
    const recordAttempt = opts.recordAttempt !== false;
    const offsetMs = Math.round(metrics.timingOffsetSec * 1000);
    const signedMs = `${offsetMs >= 0 ? "+" : ""}${offsetMs}ms`;

    if (!rhythmState.enabled || rhythmState.penaltyMode === "free") {
      return {
        allowed: true,
        inWindow: true,
        rejected: false,
        penalized: false,
        penaltyPoints: 0,
        mode: "free",
        timingOffsetSec: metrics.timingOffsetSec,
        precisionLabel: "",
        countdownSec: metrics.countdownSec,
        status: "FREE",
        message: "",
        soundCue: "none",
      };
    }

    if (metrics.inTimingWindow) {
      const precisionGrade =
        metrics.offBeatProximity >= 0.72
          ? "PERFECT"
          : metrics.offBeatProximity >= 0.4
            ? "GREAT"
            : "GOOD";
      const precisionLabel = `${precisionGrade} ${signedMs}`;

      if (recordAttempt) {
        rhythmState.totalAttempts += 1;
        rhythmState.successfulHits += 1;
        rhythmState.precisionSum += metrics.offBeatProximity;
        rhythmState.streak += 1;
        if (rhythmState.streak > rhythmState.bestStreak) {
          rhythmState.bestStreak = rhythmState.streak;
        }
        rhythmState.feedbackType = "success";
        rhythmState.feedbackTimer = RHYTHM_CFG.feedbackDurationSec;
        rhythmState.feedbackPulse = 1.0;
        rhythmState.feedbackMessage =
          rhythmState.streak >= 3 ? `ON-BEAT ×${rhythmState.streak}` : precisionGrade;
        rhythmState.lastPrecisionLabel = precisionLabel;
        rhythmState.lastOffsetMs = offsetMs;
        calculateRhythmAccuracy(rhythmState);
        rhythmState.lastSoundCue = audioPlaceholders.playPercussionCue(
          "success",
          opts.settings,
          metrics.elapsed
        );
      }

      return {
        allowed: true,
        inWindow: true,
        rejected: false,
        penalized: false,
        penaltyPoints: 0,
        mode: rhythmState.penaltyMode,
        timingOffsetSec: metrics.timingOffsetSec,
        precisionLabel,
        countdownSec: metrics.countdownSec,
        status: "HIT",
        message: `${precisionLabel} · ADJUSTMENT ACCEPTED`,
        soundCue: "success",
      };
    }

    // Outside allowed off-beat timing window
    const isReject = rhythmState.penaltyMode === "reject";
    const penaltyPoints = Number(rhythmState.penaltyPoints) || 0;
    const precisionLabel = `${offsetMs < 0 ? "EARLY" : "LATE"} ${signedMs}`;
    const warningMsg = isReject
      ? `DAMPENER ACTIVE (${precisionLabel}) · ADJUST ON OFF-BEAT PULSE (${metrics.countdownSec.toFixed(2)}s)`
      : `OFF-TIMING (${precisionLabel}) · -${penaltyPoints} PTS — WAIT FOR TEAL OFF-BEAT WINDOW`;

    if (recordAttempt) {
      rhythmState.totalAttempts += 1;
      rhythmState.missedAttempts += 1;
      rhythmState.streak = 0;
      rhythmState.feedbackType = "failure";
      rhythmState.feedbackTimer = RHYTHM_CFG.feedbackDurationSec;
      rhythmState.feedbackPulse = 1.0;
      rhythmState.feedbackMessage = isReject ? "DAMPENED" : "OFF-TIMING";
      rhythmState.lastPrecisionLabel = precisionLabel;
      rhythmState.lastOffsetMs = offsetMs;
      calculateRhythmAccuracy(rhythmState);
      rhythmState.lastSoundCue = audioPlaceholders.playPercussionCue(
        isReject ? "reject" : "miss",
        opts.settings,
        metrics.elapsed
      );
    }

    return {
      allowed: !isReject,
      inWindow: false,
      rejected: isReject,
      penalized: true,
      penaltyPoints,
      mode: rhythmState.penaltyMode,
      timingOffsetSec: metrics.timingOffsetSec,
      precisionLabel,
      countdownSec: metrics.countdownSec,
      status: isReject ? "MISS_REJECT" : "MISS_PENALTY",
      message: warningMsg,
      soundCue: isReject ? "reject" : "miss",
    };
  }

  /**
   * Draws the animated Rhythm & Off-Beat Dampener indicator panels flanking the Inclinometer.
   */
  function drawRhythmIndicator(ctx, rhythmState, options) {
    if (!ctx || !rhythmState) {
      return;
    }

    const opts = options || {};
    const panelY = 604;
    const panelH = 46;
    const leftX = 88;
    const leftW = 396;
    const rightX = 796;
    const rightW = 396;

    const isEnabled = Boolean(rhythmState.enabled);
    const inWindow = Boolean(rhythmState.inTimingWindow);
    const isSuccess = rhythmState.feedbackType === "success";
    const isFailure = rhythmState.feedbackType === "failure";
    const feedbackShake = isFailure
      ? Math.sin((rhythmState.elapsedSec || 0) * 58) * 3 * (rhythmState.feedbackPulse || 0)
      : 0;

    ctx.save();

    // --- LEFT PANEL: Pulse Orb + Dampener Timing Track + Moving Marker + Countdown ---
    drawRoundedRectPath(ctx, leftX + feedbackShake, panelY, leftW, panelH, 10);
    ctx.fillStyle = "rgba(8, 15, 29, 0.84)";
    ctx.fill();
    ctx.strokeStyle = isFailure
      ? "rgba(248, 113, 113, 0.72)"
      : isSuccess
        ? "rgba(45, 212, 191, 0.82)"
        : inWindow && isEnabled
          ? "rgba(45, 212, 191, 0.52)"
          : "rgba(148, 179, 214, 0.2)";
    ctx.lineWidth = isFailure || isSuccess ? 1.6 : 1.1;
    ctx.stroke();

    // 1. Rhythm Pulse Indicator Orb
    const orbX = leftX + 26 + feedbackShake;
    const orbY = panelY + panelH * 0.5;
    const pulseBoost = Math.max(rhythmState.offBeatPulse || 0, (rhythmState.beatPulse || 0) * 0.45);
    const orbColor = isFailure
      ? PALETTE.danger
      : isSuccess || (isEnabled && inWindow)
        ? PALETTE.teal
        : PALETTE.gold;
    const orbRgb = isFailure
      ? "248, 113, 113"
      : isSuccess || (isEnabled && inWindow)
        ? "45, 212, 191"
        : "230, 194, 122";

    // Expanding feedback / off-beat shockwave ring
    if (rhythmState.feedbackPulse > 0 || pulseBoost > 0.05) {
      const ringProg = rhythmState.feedbackPulse > 0 ? 1 - rhythmState.feedbackPulse : 1 - pulseBoost;
      const ringR = 11 + ringProg * 15;
      const ringAlpha = (1 - ringProg) * 0.65;
      ctx.beginPath();
      ctx.arc(orbX, orbY, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${orbRgb}, ${ringAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    const orbGlow = ctx.createRadialGradient(orbX, orbY, 1, orbX, orbY, 16 + pulseBoost * 6);
    orbGlow.addColorStop(0, `rgba(${orbRgb}, 0.55)`);
    orbGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 16 + pulseBoost * 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(orbX, orbY, 7.5 + pulseBoost * 1.8, 0, Math.PI * 2);
    ctx.fillStyle = "#0b162b";
    ctx.fill();
    ctx.strokeStyle = orbColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(orbX, orbY, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = orbColor;
    ctx.fill();

    // 2. Timing Track & Acoustic Dampener Zones
    const trackX = leftX + 52 + feedbackShake;
    const trackY = panelY + 18;
    const trackW = 216;
    const trackH = 12;

    drawRoundedRectPath(ctx, trackX, trackY, trackW, trackH, 6);
    ctx.fillStyle = isEnabled && rhythmState.penaltyMode === "reject"
      ? "rgba(42, 16, 26, 0.72)"
      : "rgba(13, 24, 44, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 179, 214, 0.22)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Highlighted Off-Beat Allowed Timing Zone
    const winStartX = trackX + clamp(rhythmState.windowStartFrac, 0, 1) * trackW;
    const winEndX = trackX + clamp(rhythmState.windowEndFrac, 0, 1) * trackW;
    const winW = Math.max(8, winEndX - winStartX);

    drawRoundedRectPath(ctx, winStartX, trackY + 1, winW, trackH - 2, 4);
    ctx.fillStyle = isEnabled
      ? inWindow
        ? "rgba(45, 212, 191, 0.44)"
        : "rgba(45, 212, 191, 0.2)"
      : "rgba(45, 212, 191, 0.16)";
    ctx.fill();
    ctx.strokeStyle = inWindow && isEnabled ? PALETTE.teal : "rgba(45, 212, 191, 0.55)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Center off-beat target notch
    const centerX = trackX + clamp(rhythmState.offBeatCenter, 0, 1) * trackW;
    ctx.beginPath();
    ctx.moveTo(centerX, trackY - 3);
    ctx.lineTo(centerX, trackY + trackH + 3);
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 3. Moving Timing Marker (sweeps 0..1 continuously via deltaTime)
    const markerX = trackX + clamp(rhythmState.beatProgress, 0, 1) * trackW;
    const markerColor = isFailure
      ? PALETTE.danger
      : inWindow && isEnabled
        ? "#5eead4"
        : PALETTE.gold;

    ctx.beginPath();
    ctx.moveTo(markerX, trackY - 5);
    ctx.lineTo(markerX + 5, trackY + trackH * 0.5);
    ctx.lineTo(markerX, trackY + trackH + 5);
    ctx.lineTo(markerX - 5, trackY + trackH * 0.5);
    ctx.closePath();
    ctx.fillStyle = markerColor;
    ctx.fill();
    ctx.strokeStyle = "#060b16";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle track caption above bar with live precision / dampener guard feedback
    ctx.font = "600 8px 'JetBrains Mono', Consolas, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const captionText =
      (isSuccess || isFailure) && rhythmState.lastPrecisionLabel
        ? rhythmState.lastPrecisionLabel
        : !isEnabled
          ? "TEMPO GUIDE (FREE)"
          : rhythmState.penaltyMode === "reject" && !inWindow
            ? "DAMPENER GUARD ACTIVE · WAIT"
            : "OFF-BEAT DAMPENER WINDOW";
    ctx.fillStyle = isFailure
      ? PALETTE.danger
      : isSuccess
        ? PALETTE.teal
        : rhythmState.penaltyMode === "reject" && !inWindow && isEnabled
          ? "rgba(248, 113, 113, 0.85)"
          : "rgba(155, 176, 202, 0.72)";
    ctx.fillText(captionText, trackX, panelY + 9);

    // 4. Timing Countdown & Feedback Readout
    const readoutX = trackX + trackW + 14;
    const readoutW = leftX + leftW - readoutX - 10 + feedbackShake;
    const countdownLabel = isSuccess
      ? rhythmState.feedbackMessage || "ON-BEAT"
      : isFailure
        ? rhythmState.feedbackMessage || "MISSED"
        : !isEnabled
          ? "FREE"
          : inWindow
            ? "OPEN"
            : "NEXT";
    const countdownVal = !isEnabled
      ? `${Math.round(rhythmState.bpm)} BPM`
      : `${(rhythmState.countdownSec || 0).toFixed(2)}s`;

    ctx.textAlign = "center";
    ctx.font = "600 9px 'JetBrains Mono', Consolas, monospace";
    ctx.fillStyle = isFailure
      ? PALETTE.danger
      : isSuccess || (isEnabled && inWindow)
        ? PALETTE.teal
        : PALETTE.gold;
    ctx.fillText(countdownLabel, readoutX + readoutW * 0.5, panelY + 15);

    ctx.font = "600 11px 'JetBrains Mono', Consolas, monospace";
    ctx.fillStyle = "#eef4fb";
    ctx.fillText(countdownVal, readoutX + readoutW * 0.5, panelY + 32);

    // --- RIGHT PANEL: Rhythm Accuracy, Streak & Active Dampener Rail Badges ---
    drawRoundedRectPath(ctx, rightX, panelY, rightW, panelH, 10);
    ctx.fillStyle = "rgba(8, 15, 29, 0.84)";
    ctx.fill();
    ctx.strokeStyle = isSuccess
      ? "rgba(45, 212, 191, 0.65)"
      : isFailure
        ? "rgba(248, 113, 113, 0.65)"
        : "rgba(148, 179, 214, 0.2)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    const accuracyInfo = calculateRhythmAccuracy(rhythmState);
    const cols = [
      {
        label: "ACCURACY",
        value: `${accuracyInfo.accuracyPercent}%`,
        color:
          accuracyInfo.accuracyPercent >= 80
            ? PALETTE.teal
            : accuracyInfo.accuracyPercent >= 60
              ? PALETTE.gold
              : PALETTE.danger,
      },
      {
        label: "STREAK",
        value: `×${accuracyInfo.streak}`,
        color: accuracyInfo.streak > 0 ? PALETTE.teal : "rgba(155, 176, 202, 0.8)",
      },
      {
        label: "TEMPO",
        value: `${Math.round(rhythmState.bpm)} BPM`,
        color: PALETTE.gold,
      },
      {
        label: "DAMPENERS",
        value: !isEnabled
          ? "OFF"
          : rhythmState.activeDampenerRailIds.length > 0
            ? `${rhythmState.activeDampenerRailIds.length} OPEN`
            : rhythmState.penaltyMode === "reject"
              ? "GUARDED"
              : "PENALTY",
        color: !isEnabled
          ? "rgba(155, 176, 202, 0.72)"
          : rhythmState.activeDampenerRailIds.length > 0
            ? PALETTE.teal
            : rhythmState.penaltyMode === "reject"
              ? PALETTE.danger
              : PALETTE.gold,
      },
    ];

    const colW = rightW / cols.length;
    cols.forEach((col, i) => {
      const cx = rightX + colW * (i + 0.5);
      ctx.font = "600 8px 'JetBrains Mono', Consolas, monospace";
      ctx.fillStyle = "rgba(155, 176, 202, 0.7)";
      ctx.textAlign = "center";
      ctx.fillText(col.label, cx, panelY + 14);

      ctx.font = "600 10.5px 'JetBrains Mono', Consolas, monospace";
      ctx.fillStyle = col.color;
      ctx.fillText(col.value, cx, panelY + 32);
    });

    if (opts.showGuides === false) {
      // Guides setting keeps indicator functional while respecting minimal styling
    }

    ctx.restore();
  }

  return {
    createRhythmState,
    resetRhythmState,
    updateRhythm,
    updateDampener,
    checkTimingWindow,
    calculateRhythmAccuracy,
    drawRhythmIndicator,
    audioPlaceholders,
  };
});

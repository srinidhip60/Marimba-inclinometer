(function (root, factory) {
  const config =
    typeof module === "object" && module.exports
      ? require("./config.js")
      : root.MarimbaConfig;
  const exported = factory(config);
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.MarimbaState = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  "use strict";

  const DEFAULT_SETTINGS = Config.DEFAULT_SETTINGS;
  const SCORING_CONFIG = Config.SCORING_CONFIG;
  const COMPLETION_STATUSES = Config.COMPLETION_STATUSES;
  const PROGRESS_STORAGE_KEY =
    (Config.GAME_CONFIG && Config.GAME_CONFIG.progressStorageKey) ||
    "marimba_inclinometer_progress_v1";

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

  function sanitizeLevelIdList(list, totalLevels, includeLevelOne) {
    const maxId = Math.max(1, Number(totalLevels) || 5);
    const set = new Set();
    if (includeLevelOne) {
      set.add(1);
    }
    if (Array.isArray(list)) {
      list.forEach((raw) => {
        const num = Number(raw);
        if (Number.isInteger(num) && num >= 1 && num <= maxId) {
          set.add(num);
        }
      });
    }
    return Array.from(set).sort((a, b) => a - b);
  }

  function sanitizeScoreMap(rawMap, totalLevels, maxVal) {
    const maxId = Math.max(1, Number(totalLevels) || 5);
    const out = {};
    if (!rawMap || typeof rawMap !== "object") {
      return out;
    }
    Object.keys(rawMap).forEach((key) => {
      const id = Number(key);
      if (!Number.isInteger(id) || id < 1 || id > maxId) {
        return;
      }
      const val = Math.max(0, Math.round(Number(rawMap[key]) || 0));
      out[id] = typeof maxVal === "number" ? Math.min(maxVal, val) : val;
    });
    return out;
  }

  /**
   * Game settings structure with safe validation and serialization helpers.
   */
  function createGameSettings(overrides) {
    const base = {
      volume: DEFAULT_SETTINGS.volume,
      showGuides: DEFAULT_SETTINGS.showGuides,
      reducedMotion: DEFAULT_SETTINGS.reducedMotion,
      audioEnabled: DEFAULT_SETTINGS.audioEnabled,
      showLoadValues: DEFAULT_SETTINGS.showLoadValues,
      difficultyAssist: DEFAULT_SETTINGS.difficultyAssist,
    };

    const settings = {
      ...base,
      updateSetting(key, value) {
        if (!(key in base)) {
          return false;
        }
        if (key === "volume") {
          const numeric = Number(value);
          this.volume = Number.isFinite(numeric)
            ? Math.max(0, Math.min(100, Math.round(numeric)))
            : base.volume;
          return true;
        }
        this[key] = Boolean(value);
        return true;
      },
      resetDefaults() {
        Object.keys(base).forEach((key) => {
          this[key] = base[key];
        });
      },
      toJSON() {
        return {
          volume: this.volume,
          showGuides: this.showGuides,
          reducedMotion: this.reducedMotion,
          audioEnabled: this.audioEnabled,
          showLoadValues: this.showLoadValues,
          difficultyAssist: this.difficultyAssist,
        };
      },
      fromJSON(data) {
        if (!data || typeof data !== "object") {
          return;
        }
        Object.keys(base).forEach((key) => {
          if (key in data) {
            this.updateSetting(key, data[key]);
          }
        });
      },
    };

    if (overrides && typeof overrides === "object") {
      settings.fromJSON(overrides);
    }

    return settings;
  }

  /**
   * Player state object tracking active level progress, unlocks, best scores, and localStorage persistence.
   */
  function createPlayerState(initialLevelId, options) {
    const opts = options || {};
    const totalLevels = Math.max(1, Number(Config.GAME_CONFIG.totalLevels) || 5);
    const persistEnabled = opts.persist !== false;
    const storageKey = opts.storageKey || PROGRESS_STORAGE_KEY;
    const storage = persistEnabled ? getSafeStorage(opts.storage) : null;

    const state = {
      currentLevelId: Number(initialLevelId) || 1,
      unlockedLevelIds: [1],
      completedLevelIds: [],
      activeRailIndex: 0,
      selectedNodeId: null,
      moves: 0,
      totalMoves: 0,
      totalScore: 0,
      bestScores: {},
      bestStars: {},
      status: "IDLE",

      isLevelUnlocked(levelId) {
        const id = Number(levelId);
        return this.unlockedLevelIds.includes(id);
      },

      isLevelCompleted(levelId) {
        const id = Number(levelId);
        return this.completedLevelIds.includes(id);
      },

      getBestScore(levelId) {
        const id = Number(levelId);
        return Number(this.bestScores[id]) || 0;
      },

      getBestStars(levelId) {
        const id = Number(levelId);
        return Number(this.bestStars[id]) || 0;
      },

      getProgressSummary() {
        const completedCount = this.completedLevelIds.length;
        const unlockedCount = this.unlockedLevelIds.length;
        const percent = Math.round((completedCount / totalLevels) * 100);
        const totalBestScore = Object.values(this.bestScores).reduce(
          (sum, val) => sum + (Number(val) || 0),
          0
        );
        return {
          completedCount,
          unlockedCount,
          totalLevels,
          percent,
          totalBestScore,
          totalMoves: this.totalMoves,
        };
      },

      toProgressJSON() {
        const summary = this.getProgressSummary();
        return {
          version: 1,
          unlockedLevels: this.unlockedLevelIds.slice(),
          completedLevels: this.completedLevelIds.slice(),
          bestScores: { ...this.bestScores },
          bestStars: { ...this.bestStars },
          totalMoves: this.totalMoves,
          totalScore: summary.totalBestScore,
          totalProgress: summary,
          updatedAt: Date.now(),
        };
      },

      saveProgress() {
        if (!storage) {
          return false;
        }
        try {
          storage.setItem(storageKey, JSON.stringify(this.toProgressJSON()));
          return true;
        } catch (_err) {
          return false;
        }
      },

      loadProgress() {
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
          this.unlockedLevelIds = sanitizeLevelIdList(
            parsed.unlockedLevels || parsed.unlockedLevelIds,
            totalLevels,
            true
          );
          this.completedLevelIds = sanitizeLevelIdList(
            parsed.completedLevels || parsed.completedLevelIds,
            totalLevels,
            false
          );
          // Guarantee next level stays unlocked for every completed level
          this.completedLevelIds.forEach((doneId) => {
            if (doneId + 1 <= totalLevels && !this.unlockedLevelIds.includes(doneId + 1)) {
              this.unlockedLevelIds.push(doneId + 1);
            }
          });
          this.unlockedLevelIds.sort((a, b) => a - b);

          this.bestScores = sanitizeScoreMap(parsed.bestScores, totalLevels);
          this.bestStars = sanitizeScoreMap(parsed.bestStars, totalLevels, 3);
          this.totalMoves = Math.max(0, Math.round(Number(parsed.totalMoves) || 0));
          this.totalScore = Object.values(this.bestScores).reduce((sum, val) => sum + val, 0);
          return true;
        } catch (_err) {
          return false;
        }
      },

      resetProgress() {
        this.unlockedLevelIds = [1];
        this.completedLevelIds = [];
        this.bestScores = {};
        this.bestStars = {};
        this.totalMoves = 0;
        this.totalScore = 0;
        this.moves = 0;
        this.currentLevelId = 1;
        this.status = "IDLE";
        if (storage) {
          try {
            storage.removeItem(storageKey);
          } catch (_err) {
            // ignore storage errors
          }
        }
        this.saveProgress();
        return this.getProgressSummary();
      },

      beginLevel(levelId) {
        this.currentLevelId = Number(levelId) || this.currentLevelId || 1;
        this.activeRailIndex = 0;
        this.selectedNodeId = null;
        this.moves = 0;
        this.status = "ACTIVE";
      },

      selectRail(railIndex, totalRails) {
        const count = Number(totalRails) || 0;
        if (count <= 0) {
          this.activeRailIndex = 0;
          return this.activeRailIndex;
        }
        const idx = Number(railIndex);
        this.activeRailIndex = Math.max(0, Math.min(count - 1, Number.isFinite(idx) ? idx : 0));
        return this.activeRailIndex;
      },

      recordMove() {
        this.moves += 1;
        this.totalMoves += 1;
        this.saveProgress();
        return this.moves;
      },

      recordCompletion(levelId, score, stars) {
        const id = Number(levelId) || this.currentLevelId;
        const safeScore = Math.max(0, Math.round(Number(score) || 0));
        const safeStars = Math.max(0, Math.min(3, Math.round(Number(stars) || 0)));

        if (!this.unlockedLevelIds.includes(id)) {
          this.unlockedLevelIds.push(id);
        }
        if (!this.completedLevelIds.includes(id)) {
          this.completedLevelIds.push(id);
        }
        this.completedLevelIds.sort((a, b) => a - b);

        const nextId = id + 1;
        if (nextId <= totalLevels && !this.unlockedLevelIds.includes(nextId)) {
          this.unlockedLevelIds.push(nextId);
        }
        this.unlockedLevelIds.sort((a, b) => a - b);

        const prevBest = this.bestScores[id] || 0;
        if (safeScore > prevBest) {
          this.bestScores[id] = safeScore;
        }
        const prevStars = this.bestStars[id] || 0;
        if (safeStars > prevStars) {
          this.bestStars[id] = safeStars;
        }

        this.totalScore = Object.values(this.bestScores).reduce((sum, val) => sum + val, 0);
        this.status = "COMPLETED";
        this.saveProgress();
      },
    };

    if (persistEnabled) {
      const loaded = state.loadProgress();
      if (!loaded) {
        state.saveProgress();
      }
    }

    return state;
  }

  /**
   * Scoring system structure tracking balance, move efficiency, rhythm hits, and penalties.
   */
  function createScoringSystem(customConfig) {
    const cfg = customConfig || SCORING_CONFIG;

    return {
      currentScore: 0,
      baseScore: 0,
      balanceBonus: 0,
      efficiencyBonus: 0,
      rhythmBonus: 0,
      penaltyPoints: 0,
      starsEarned: 0,
      movesCount: 0,
      onBeatMoves: 0,
      collisionCount: 0,
      history: [],

      reset(levelConfig) {
        const target = (levelConfig && levelConfig.targetBalance) || {};
        this.baseScore = Number(target.minScore) || cfg.baseCompletionPoints;
        this.currentScore = 0;
        this.balanceBonus = 0;
        this.efficiencyBonus = 0;
        this.rhythmBonus = 0;
        this.penaltyPoints = 0;
        this.starsEarned = 0;
        this.movesCount = 0;
        this.onBeatMoves = 0;
        this.collisionCount = 0;
        this.history = [];
      },

      recordMove(onBeat) {
        this.movesCount += 1;
        if (onBeat) {
          this.onBeatMoves += 1;
          this.rhythmBonus += cfg.rhythmBeatBonus;
          this.history.push({ type: "RHYTHM_BONUS", delta: cfg.rhythmBeatBonus });
        }
      },

      recordCollisionPenalty(customPenalty) {
        const penalty =
          typeof customPenalty === "number" && customPenalty >= 0
            ? customPenalty
            : cfg.collisionPenalty;
        this.collisionCount += 1;
        this.penaltyPoints += penalty;
        this.history.push({ type: "COLLISION_PENALTY", delta: -penalty });
      },

      recordRhythmPenalty(customPenalty) {
        const penalty =
          typeof customPenalty === "number" && customPenalty >= 0
            ? customPenalty
            : 20;
        this.penaltyPoints += penalty;
        this.history.push({ type: "RHYTHM_PENALTY", delta: -penalty });
      },

      calculateScore(balancePercent, movesUsed, elapsedSec, levelConfig) {
        const target = (levelConfig && levelConfig.targetBalance) || {};
        const parMoves = Math.max(1, Number(target.parMoves) || 8);
        const parTimeSec = Math.max(1, Number(target.parTimeSec) || 60);
        const basePoints = Number(target.minScore) || cfg.baseCompletionPoints;

        const normalizedBalance = Math.max(0, Math.min(100, Number(balancePercent) || 0)) / 100;
        const extraMoves = Math.max(0, (Number(movesUsed) || 0) - parMoves);
        const timeFactor = elapsedSec > 0 ? Math.min(1, parTimeSec / Math.max(parTimeSec, elapsedSec)) : 1;

        this.baseScore = basePoints;
        this.balanceBonus = Math.round(cfg.maxBalanceBonus * normalizedBalance);
        this.efficiencyBonus = Math.max(
          0,
          Math.round((cfg.maxEfficiencyBonus - extraMoves * cfg.movePenalty) * timeFactor)
        );

        const rawTotal =
          this.baseScore +
          this.balanceBonus +
          this.efficiencyBonus +
          this.rhythmBonus -
          this.penaltyPoints;

        this.currentScore = Math.max(0, rawTotal);

        const maxPossible =
          this.baseScore + cfg.maxBalanceBonus + cfg.maxEfficiencyBonus;
        const ratio = maxPossible > 0 ? this.currentScore / maxPossible : 0;

        let stars = 0;
        cfg.starThresholds.forEach((threshold) => {
          if (ratio >= threshold) {
            stars += 1;
          }
        });
        this.starsEarned = stars;

        return {
          total: this.currentScore,
          baseScore: this.baseScore,
          balanceBonus: this.balanceBonus,
          efficiencyBonus: this.efficiencyBonus,
          rhythmBonus: this.rhythmBonus,
          penaltyPoints: this.penaltyPoints,
          stars: this.starsEarned,
        };
      },
    };
  }

  /**
   * Level completion state structure tracking equilibrium hold progress and win/fail status.
   */
  function createLevelCompletionState() {
    return {
      status: COMPLETION_STATUSES.NOT_STARTED,
      isCompleted: false,
      isBlocked: false,
      blockedReason: null,
      balanceAchieved: false,
      balanceHoldElapsed: 0,
      requiredHoldSec: Config.PHYSICS_CONFIG.defaultRequiredHoldSec,
      completedAt: null,
      failureReason: null,
      stars: 0,
      finalScore: 0,

      reset(levelConfig) {
        const target = (levelConfig && levelConfig.targetBalance) || {};
        this.status = COMPLETION_STATUSES.NOT_STARTED;
        this.isCompleted = false;
        this.isBlocked = false;
        this.blockedReason = null;
        this.balanceAchieved = false;
        this.balanceHoldElapsed = 0;
        this.requiredHoldSec =
          Number(target.requiredHoldSec) || Config.PHYSICS_CONFIG.defaultRequiredHoldSec;
        this.completedAt = null;
        this.failureReason = null;
        this.stars = 0;
        this.finalScore = 0;
      },

      setCompletionLock(isBlocked, reason) {
        this.isBlocked = Boolean(isBlocked);
        this.blockedReason = this.isBlocked ? reason || "Rail overload detected" : null;
        if (this.isBlocked && !this.isCompleted) {
          this.balanceAchieved = false;
          this.balanceHoldElapsed = 0;
          if (this.status === COMPLETION_STATUSES.HOLDING_BALANCE) {
            this.status = COMPLETION_STATUSES.IN_PROGRESS;
          }
        }
      },

      beginLevel() {
        if (this.status === COMPLETION_STATUSES.NOT_STARTED) {
          this.status = COMPLETION_STATUSES.IN_PROGRESS;
        }
      },

      updateHoldProgress(isBalanced, deltaTime, timestamp) {
        if (this.isCompleted || this.status === COMPLETION_STATUSES.FAILED) {
          return this.status;
        }

        if (this.isBlocked) {
          this.balanceAchieved = false;
          this.balanceHoldElapsed = 0;
          this.status = COMPLETION_STATUSES.IN_PROGRESS;
          return this.status;
        }

        if (isBalanced) {
          this.balanceAchieved = true;
          this.balanceHoldElapsed += Math.max(0, Number(deltaTime) || 0);
          this.status =
            this.balanceHoldElapsed >= this.requiredHoldSec
              ? COMPLETION_STATUSES.COMPLETED
              : COMPLETION_STATUSES.HOLDING_BALANCE;

          if (this.status === COMPLETION_STATUSES.COMPLETED) {
            this.isCompleted = true;
            this.completedAt = Number(timestamp) || Date.now();
          }
        } else {
          this.balanceAchieved = false;
          this.balanceHoldElapsed = 0;
          this.status = COMPLETION_STATUSES.IN_PROGRESS;
        }

        return this.status;
      },

      markCompleted(score, stars, timestamp) {
        if (this.isBlocked) {
          return false;
        }
        this.status = COMPLETION_STATUSES.COMPLETED;
        this.isCompleted = true;
        this.balanceAchieved = true;
        this.finalScore = Math.max(0, Math.round(Number(score) || 0));
        this.stars = Math.max(0, Math.min(3, Math.round(Number(stars) || 0)));
        this.completedAt = Number(timestamp) || Date.now();
        return true;
      },

      markFailed(reason) {
        this.status = COMPLETION_STATUSES.FAILED;
        this.isCompleted = false;
        this.failureReason = reason || "Resonance overload";
      },
    };
  }

  return {
    createGameSettings,
    createPlayerState,
    createScoringSystem,
    createLevelCompletionState,
  };
});

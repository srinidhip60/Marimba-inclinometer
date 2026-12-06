(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const config = isNode ? require("./config.js") : root.MarimbaConfig;
  const entities = isNode ? require("./entities.js") : root.MarimbaEntities;
  const exported = factory(config, entities);
  if (isNode) {
    module.exports = exported;
  }
  root.MarimbaLevels = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Entities) {
  "use strict";

  const TIERS = Config.DIFFICULTY_TIERS;

  /**
   * Data configurations for the five Marimba Inclinometer levels.
   * Each level defines railPositions, nodePositions, nodeCharges, loadValues,
   * difficulty, dampenerTiming, and targetBalance.
   */
  const LEVEL_CONFIGS = Object.freeze([
    {
      id: 1,
      code: "LEVEL 01",
      name: "Beginner Balance",
      subtitle: "Balance two charged nodes across three switchback rails with slow off-beat timing.",
      difficulty: {
        ...TIERS[1],
        level: 1,
        name: "Easy",
      },
      railPositions: [
        {
          id: "l1-rail-1",
          label: "R1",
          start: { x: 240, y: 224 },
          end: { x: 1000, y: 278 },
          thickness: 14,
          barCount: 16,
          maxSafeLoad: 3.0,
          accentColor: "teal",
          nextRailId: "l1-rail-2",
        },
        {
          id: "l1-rail-2",
          label: "R2",
          start: { x: 1040, y: 314 },
          end: { x: 280, y: 376 },
          thickness: 14,
          barCount: 17,
          maxSafeLoad: 3.0,
          accentColor: "gold",
          prevRailId: "l1-rail-1",
          nextRailId: "l1-rail-3",
        },
        {
          id: "l1-rail-3",
          label: "R3",
          start: { x: 240, y: 408 },
          end: { x: 1000, y: 470 },
          thickness: 14,
          barCount: 16,
          maxSafeLoad: 3.0,
          accentColor: "teal",
          prevRailId: "l1-rail-2",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.18, radius: 15, phase: 0.0 },
        { id: "node-2", railIndex: 2, t: 0.82, radius: 15, phase: 2.2 },
      ],
      nodeCharges: [1, -1],
      loadValues: [1, 1],
      dampenerTiming: {
        enabled: true,
        bpm: 64,
        beatIntervalSec: 60 / 64,
        activeWindowSec: 0.58,
        offBeatOffsetSec: 0.5,
        penaltyMode: "penalize",
        penaltyPoints: 10,
        phases: [{ railIndex: 1, beatModulo: 2, activeBeat: 1 }],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 10,
        targetNetTorque: 0,
        requiredHoldSec: 1.5,
        requiredNodeMoves: 1,
        requiredInclinometerAdjustments: 2,
        parMoves: 4,
        parTimeSec: 45,
        minScore: 800,
      },
      objectives: [
        "Drag the <strong>Teal (+)</strong> and <strong>Gold (&minus;)</strong> nodes toward rail centers or share a rail within capacity (3.0 max).",
        "Keep identical charges separated &mdash; never place same-charge nodes on the same rail.",
        "Complete <strong>2 inclinometer adjustments</strong> during the slow 64 BPM off-beat window and hold <strong>&ge;90% balance</strong>.",
      ],
    },
    {
      id: 2,
      code: "LEVEL 02",
      name: "Steep Switchbacks",
      subtitle: "Four steep switchback rails and three charged nodes. Manage heavy slope loads and faster off-beat dampeners.",
      difficulty: {
        ...TIERS[2],
        level: 2,
        name: "Easy–Medium",
      },
      railPositions: [
        {
          id: "l2-rail-1",
          label: "R1",
          start: { x: 240, y: 218 },
          end: { x: 1020, y: 268 },
          thickness: 14,
          barCount: 17,
          maxSafeLoad: 3.2,
          accentColor: "teal",
          nextRailId: "l2-rail-2",
        },
        {
          id: "l2-rail-2",
          label: "R2",
          start: { x: 1040, y: 293 },
          end: { x: 260, y: 365 },
          thickness: 14,
          barCount: 18,
          maxSafeLoad: 2.85,
          accentColor: "gold",
          prevRailId: "l2-rail-1",
          nextRailId: "l2-rail-3",
        },
        {
          id: "l2-rail-3",
          label: "R3",
          start: { x: 240, y: 386 },
          end: { x: 1020, y: 444 },
          thickness: 14,
          barCount: 18,
          maxSafeLoad: 3.5,
          accentColor: "teal",
          prevRailId: "l2-rail-2",
          nextRailId: "l2-rail-4",
        },
        {
          id: "l2-rail-4",
          label: "R4",
          start: { x: 1040, y: 465 },
          end: { x: 260, y: 537 },
          thickness: 14,
          barCount: 18,
          maxSafeLoad: 3.2,
          accentColor: "gold",
          prevRailId: "l2-rail-3",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.20, radius: 15, phase: 0.2 },
        { id: "node-2", railIndex: 1, t: 0.78, radius: 16, phase: 1.5 },
        { id: "node-3", railIndex: 3, t: 0.24, radius: 15, phase: 2.9 },
      ],
      nodeCharges: [1, -1, 1],
      loadValues: [1.5, 2, 1],
      dampenerTiming: {
        enabled: true,
        bpm: 88,
        beatIntervalSec: 60 / 88,
        activeWindowSec: 0.38,
        offBeatOffsetSec: 0.5,
        penaltyMode: "penalize",
        penaltyPoints: 15,
        phases: [
          { railIndex: 1, beatModulo: 2, activeBeat: 1 },
          { railIndex: 3, beatModulo: 2, activeBeat: 0 },
        ],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 8,
        minPerRailBalance: 85,
        targetNetTorque: 0,
        requiredHoldSec: 2.0,
        requiredNodeMoves: 2,
        requiredInclinometerAdjustments: 3,
        parMoves: 6,
        parTimeSec: 55,
        minScore: 1000,
      },
      objectives: [
        "Balance <strong>3 charged nodes</strong> (two Teal <strong>+</strong>, one Gold <strong>&minus;</strong>) across <strong>4 steep switchback rails</strong>.",
        "Keep identical Teal <strong>(+)</strong> charges on separate rails and respect steep rail capacities (<strong>3.0&ndash;3.5 max</strong>) to avoid overload.",
        "Complete <strong>3 inclinometer adjustments</strong> during the faster <strong>88 BPM</strong> off-beat window and hold <strong>&ge;92% balance</strong> on all rails.",
      ],
    },
    {
      id: 3,
      code: "LEVEL 03",
      name: "Charged Node Challenge",
      subtitle: "Five connected switchback rails with limited capacities and colliding like-charges to separate.",
      difficulty: {
        ...TIERS[3],
        level: 3,
        name: "Medium",
      },
      railPositions: [
        {
          id: "l3-rail-1",
          label: "R1",
          start: { x: 240, y: 212 },
          end: { x: 1015, y: 254 },
          thickness: 13,
          barCount: 16,
          maxSafeLoad: 3.5,
          accentColor: "teal",
          nextRailId: "l3-rail-2",
        },
        {
          id: "l3-rail-2",
          label: "R2",
          start: { x: 1040, y: 280 },
          end: { x: 265, y: 330 },
          thickness: 13,
          barCount: 17,
          maxSafeLoad: 3.0,
          accentColor: "gold",
          prevRailId: "l3-rail-1",
          nextRailId: "l3-rail-3",
        },
        {
          id: "l3-rail-3",
          label: "R3",
          start: { x: 240, y: 352 },
          end: { x: 1015, y: 400 },
          thickness: 13,
          barCount: 18,
          maxSafeLoad: 4.0,
          accentColor: "teal",
          prevRailId: "l3-rail-2",
          nextRailId: "l3-rail-4",
        },
        {
          id: "l3-rail-4",
          label: "R4",
          start: { x: 1040, y: 422 },
          end: { x: 265, y: 474 },
          thickness: 13,
          barCount: 17,
          maxSafeLoad: 3.2,
          accentColor: "gold",
          prevRailId: "l3-rail-3",
          nextRailId: "l3-rail-5",
        },
        {
          id: "l3-rail-5",
          label: "R5",
          start: { x: 240, y: 496 },
          end: { x: 1015, y: 544 },
          thickness: 13,
          barCount: 18,
          maxSafeLoad: 3.5,
          accentColor: "teal",
          prevRailId: "l3-rail-4",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.22, radius: 15, phase: 0.1 },
        { id: "node-2", railIndex: 0, t: 0.76, radius: 15, phase: 1.0 },
        { id: "node-3", railIndex: 1, t: 0.24, radius: 15, phase: 2.0 },
        { id: "node-4", railIndex: 1, t: 0.78, radius: 15, phase: 3.1 },
        { id: "node-5", railIndex: 2, t: 0.28, radius: 16, phase: 4.2 },
      ],
      nodeCharges: [-1, -1, 1, 1, -1],
      loadValues: [1.5, 1.5, 1.5, 1.0, 2.0],
      dampenerTiming: {
        enabled: true,
        bpm: 100,
        beatIntervalSec: 60 / 100,
        activeWindowSec: 0.32,
        offBeatOffsetSec: 0.5,
        penaltyMode: "penalize",
        penaltyPoints: 25,
        phases: [
          { railIndex: 1, beatModulo: 2, activeBeat: 1 },
          { railIndex: 3, beatModulo: 4, activeBeat: 3 },
        ],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 8,
        minPerRailBalance: 85,
        minStabilityPercent: 80,
        targetNetTorque: 0,
        requiredHoldSec: 2.2,
        requiredNodeMoves: 2,
        requiredInclinometerAdjustments: 3,
        parMoves: 7,
        parTimeSec: 65,
        minScore: 1200,
      },
      objectives: [
        "Separate colliding like-charges on <strong>R1</strong> (Gold &minus;) and <strong>R2</strong> (Teal +) across the <strong>5 switchback rails</strong>.",
        "Never place two identical charges on the same rail, and respect limited safe rail capacities (<strong>3.0&ndash;4.0 max</strong>).",
        "Balance all rails (&ge;92%), maintain <strong>&ge;80% stability</strong>, and complete <strong>3 off-beat tilts</strong> (100 BPM) for <strong>2.2s</strong>.",
      ],
    },
    {
      id: 4,
      code: "LEVEL 04",
      name: "Acoustic Timing",
      subtitle: "Five complex switchbacks guarded by fast, strict off-beat dampeners and tight load limits.",
      difficulty: {
        ...TIERS[4],
        level: 4,
        name: "Hard",
      },
      railPositions: [
        {
          id: "l4-rail-1",
          label: "R1",
          start: { x: 240, y: 212 },
          end: { x: 1015, y: 254 },
          thickness: 13,
          barCount: 16,
          maxSafeLoad: 4.5,
          accentColor: "teal",
          nextRailId: "l4-rail-2",
        },
        {
          id: "l4-rail-2",
          label: "R2",
          start: { x: 1040, y: 280 },
          end: { x: 265, y: 330 },
          thickness: 13,
          barCount: 17,
          maxSafeLoad: 4.0,
          accentColor: "gold",
          prevRailId: "l4-rail-1",
          nextRailId: "l4-rail-3",
        },
        {
          id: "l4-rail-3",
          label: "R3",
          start: { x: 240, y: 352 },
          end: { x: 1015, y: 400 },
          thickness: 13,
          barCount: 18,
          maxSafeLoad: 5.0,
          accentColor: "teal",
          prevRailId: "l4-rail-2",
          nextRailId: "l4-rail-4",
        },
        {
          id: "l4-rail-4",
          label: "R4",
          start: { x: 1040, y: 422 },
          end: { x: 265, y: 474 },
          thickness: 13,
          barCount: 17,
          maxSafeLoad: 3.8,
          accentColor: "gold",
          prevRailId: "l4-rail-3",
          nextRailId: "l4-rail-5",
        },
        {
          id: "l4-rail-5",
          label: "R5",
          start: { x: 240, y: 496 },
          end: { x: 1015, y: 544 },
          thickness: 13,
          barCount: 18,
          maxSafeLoad: 4.5,
          accentColor: "teal",
          prevRailId: "l4-rail-4",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.18, radius: 15, phase: 0.2 },
        { id: "node-2", railIndex: 0, t: 0.78, radius: 15, phase: 1.1 },
        { id: "node-3", railIndex: 1, t: 0.24, radius: 14, phase: 2.2 },
        { id: "node-4", railIndex: 1, t: 0.76, radius: 16, phase: 3.1 },
        { id: "node-5", railIndex: 2, t: 0.22, radius: 17, phase: 4.0 },
        { id: "node-6", railIndex: 3, t: 0.74, radius: 16, phase: 4.9 },
      ],
      nodeCharges: [1, -1, 1, -1, 1, -1],
      loadValues: [2, 1.5, 1, 2, 2.5, 2],
      dampenerTiming: {
        enabled: true,
        bpm: 112,
        beatIntervalSec: 60 / 112,
        activeWindowSec: 0.26,
        offBeatOffsetSec: 0.5,
        penaltyMode: "reject",
        penaltyPoints: 35,
        phases: [
          { railIndex: 0, beatModulo: 2, activeBeat: 1 },
          { railIndex: 1, beatModulo: 3, activeBeat: 2 },
          { railIndex: 3, beatModulo: 2, activeBeat: 0 },
          { railIndex: 4, beatModulo: 4, activeBeat: 3 },
        ],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 7,
        minPerRailBalance: 86,
        minStabilityPercent: 82,
        minRhythmAccuracy: 70,
        targetNetTorque: 0,
        requiredHoldSec: 2.5,
        requiredNodeMoves: 2,
        requiredInclinometerAdjustments: 4,
        parMoves: 10,
        parTimeSec: 75,
        minScore: 1500,
      },
      objectives: [
        "Redistribute <strong>6 charged nodes</strong> across <strong>5 switchbacks</strong> within tight capacities (<strong>3.8&ndash;5.0 max</strong>) without pairing like charges.",
        "Sync <strong>4 inclinometer tilts</strong> strictly with the fast <strong>112 BPM</strong> off-beat window &mdash; off-window tilts are <strong>dampened &amp; rejected</strong>.",
        "Achieve <strong>&ge;93% balance</strong> on all rails, <strong>&ge;82% stability</strong>, and <strong>&ge;70% rhythm accuracy</strong> for <strong>2.5s</strong>.",
      ],
    },
    {
      id: 5,
      code: "LEVEL 05",
      name: "Grand Amphitheater",
      subtitle: "Five interconnected resonator rails, eight charged nodes, and strict 124 BPM dampeners.",
      difficulty: {
        ...TIERS[5],
        level: 5,
        name: "Expert",
      },
      railPositions: [
        {
          id: "l5-rail-1",
          label: "R1",
          start: { x: 240, y: 212 },
          end: { x: 1015, y: 254 },
          thickness: 13,
          barCount: 16,
          maxSafeLoad: 6.4,
          accentColor: "teal",
          nextRailId: "l5-rail-2",
        },
        {
          id: "l5-rail-2",
          label: "R2",
          start: { x: 1040, y: 280 },
          end: { x: 265, y: 330 },
          thickness: 13,
          barCount: 17,
          maxSafeLoad: 4.8,
          accentColor: "gold",
          prevRailId: "l5-rail-1",
          nextRailId: "l5-rail-3",
        },
        {
          id: "l5-rail-3",
          label: "R3",
          start: { x: 240, y: 352 },
          end: { x: 1015, y: 400 },
          thickness: 13,
          barCount: 18,
          maxSafeLoad: 7.4,
          accentColor: "teal",
          prevRailId: "l5-rail-2",
          nextRailId: "l5-rail-4",
        },
        {
          id: "l5-rail-4",
          label: "R4",
          start: { x: 1040, y: 422 },
          end: { x: 265, y: 474 },
          thickness: 13,
          barCount: 18,
          maxSafeLoad: 4.8,
          accentColor: "gold",
          prevRailId: "l5-rail-3",
          nextRailId: "l5-rail-5",
        },
        {
          id: "l5-rail-5",
          label: "R5",
          start: { x: 240, y: 496 },
          end: { x: 1015, y: 544 },
          thickness: 13,
          barCount: 19,
          maxSafeLoad: 6.4,
          accentColor: "teal",
          prevRailId: "l5-rail-4",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.22, radius: 16, phase: 0.0 },
        { id: "node-2", railIndex: 0, t: 0.76, radius: 15, phase: 0.9 },
        { id: "node-3", railIndex: 1, t: 0.26, radius: 16, phase: 1.8 },
        { id: "node-4", railIndex: 1, t: 0.72, radius: 14, phase: 2.7 },
        { id: "node-5", railIndex: 2, t: 0.32, radius: 15, phase: 3.6 },
        { id: "node-6", railIndex: 2, t: 0.74, radius: 18, phase: 4.5 },
        { id: "node-7", railIndex: 3, t: 0.36, radius: 15, phase: 5.2 },
        { id: "node-8", railIndex: 4, t: 0.68, radius: 16, phase: 6.0 },
      ],
      nodeCharges: [-1, 1, 1, -1, -1, 1, 1, -1],
      loadValues: [3, 2, 3, 1, 2, 4, 2, 3],
      dampenerTiming: {
        enabled: true,
        bpm: 124,
        beatIntervalSec: 60 / 124,
        activeWindowSec: 0.24,
        offBeatOffsetSec: 0.5,
        penaltyMode: "reject",
        penaltyPoints: 50,
        phases: [
          { railIndex: 0, beatModulo: 2, activeBeat: 1 },
          { railIndex: 1, beatModulo: 4, activeBeat: 1 },
          { railIndex: 2, beatModulo: 4, activeBeat: 3 },
          { railIndex: 3, beatModulo: 3, activeBeat: 2 },
          { railIndex: 4, beatModulo: 2, activeBeat: 0 },
        ],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 5,
        minPerRailBalance: 88,
        minStabilityPercent: 80,
        minRhythmAccuracy: 75,
        targetNetTorque: 0,
        requiredHoldSec: 3.0,
        requiredNodeMoves: 3,
        requiredInclinometerAdjustments: 5,
        parMoves: 12,
        parTimeSec: 90,
        minScore: 2000,
      },
      objectives: [
        "Balance <strong>8 charged nodes</strong> across all <strong>5 switchbacks</strong> within strict rail capacities (<strong>4.8&ndash;7.4 max</strong>) and zero like-charge collisions.",
        "Execute <strong>5 inclinometer tilts</strong> strictly inside the rapid <strong>124 BPM</strong> (0.24s) off-beat window.",
        "Hold <strong>&ge;95% balance</strong> on all rails, <strong>&ge;80% stability</strong>, and <strong>&ge;75% accuracy</strong> for <strong>3.0s</strong> to master the Grand Amphitheater.",
      ],
    },
  ]);

  function cloneValue(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * Validates that a level configuration defines all required Phase 3 fields.
   */
  function validateLevelConfig(level) {
    if (!level || typeof level !== "object") {
      return { valid: false, reason: "Level config must be an object." };
    }
    if (!Number.isInteger(level.id) || level.id < 1) {
      return { valid: false, reason: "Level id must be a positive integer." };
    }
    if (typeof level.name !== "string" || !level.name.trim()) {
      return { valid: false, reason: "Level name is required." };
    }
    if (!Array.isArray(level.railPositions) || level.railPositions.length === 0) {
      return { valid: false, reason: "railPositions must be a non-empty array." };
    }
    if (!Array.isArray(level.nodePositions) || level.nodePositions.length === 0) {
      return { valid: false, reason: "nodePositions must be a non-empty array." };
    }
    if (!Array.isArray(level.nodeCharges) || level.nodeCharges.length !== level.nodePositions.length) {
      return { valid: false, reason: "nodeCharges length must match nodePositions length." };
    }
    if (!Array.isArray(level.loadValues) || level.loadValues.length !== level.nodePositions.length) {
      return { valid: false, reason: "loadValues length must match nodePositions length." };
    }
    if (!level.difficulty || typeof level.difficulty !== "object") {
      return { valid: false, reason: "difficulty configuration is required." };
    }
    if (!level.dampenerTiming || typeof level.dampenerTiming !== "object") {
      return { valid: false, reason: "dampenerTiming configuration is required." };
    }
    if (!level.targetBalance || typeof level.targetBalance !== "object") {
      return { valid: false, reason: "targetBalance configuration is required." };
    }

    for (let i = 0; i < level.nodePositions.length; i += 1) {
      const nodePos = level.nodePositions[i];
      if (nodePos.railIndex < 0 || nodePos.railIndex >= level.railPositions.length) {
        return { valid: false, reason: `Node ${i} references invalid railIndex ${nodePos.railIndex}.` };
      }
    }

    return { valid: true, reason: null };
  }

  /**
   * Creates a reusable level data management system for inspecting, selecting, and instantiating levels.
   */
  function createLevelManager(customLevels) {
    const sourceLevels = Array.isArray(customLevels) && customLevels.length > 0
      ? customLevels
      : LEVEL_CONFIGS;

    const levels = sourceLevels.map((lvl) => cloneValue(lvl));
    let currentLevelId = levels[0] ? levels[0].id : 1;

    function getAllLevels() {
      return levels.map((lvl) => cloneValue(lvl));
    }

    function getLevelCount() {
      return levels.length;
    }

    function getLevelById(id) {
      const numericId = Number(id);
      const found = levels.find((lvl) => lvl.id === numericId);
      return found ? cloneValue(found) : null;
    }

    function getCurrentLevel() {
      return getLevelById(currentLevelId) || getLevelById(levels[0].id);
    }

    function setCurrentLevel(id) {
      const target = levels.find((lvl) => lvl.id === Number(id));
      if (!target) {
        return false;
      }
      currentLevelId = target.id;
      return true;
    }

    function hasNextLevel() {
      const idx = levels.findIndex((lvl) => lvl.id === currentLevelId);
      return idx >= 0 && idx < levels.length - 1;
    }

    function getNextLevelId() {
      const idx = levels.findIndex((lvl) => lvl.id === currentLevelId);
      if (idx >= 0 && idx < levels.length - 1) {
        return levels[idx + 1].id;
      }
      return null;
    }

    function buildLevelRuntimeData(id) {
      const config = getLevelById(id != null ? id : currentLevelId) || getCurrentLevel();
      const validation = validateLevelConfig(config);
      if (!validation.valid) {
        throw new Error(`Invalid level configuration (${config && config.id}): ${validation.reason}`);
      }

      const dampenerPhases = Array.isArray(config.dampenerTiming.phases)
        ? config.dampenerTiming.phases
        : [];

      const rails = config.railPositions.map((railSpec, railIdx) => {
        const phaseCfg = dampenerPhases.find((p) => p.railIndex === railIdx);
        return Entities.createRail(
          {
            ...railSpec,
            dampener: phaseCfg
              ? { enabled: Boolean(config.dampenerTiming.enabled), ...phaseCfg }
              : { enabled: false },
          },
          railIdx
        );
      });

      for (let i = 0; i < rails.length; i += 1) {
        if (i > 0 && !rails[i].prevRailId) {
          rails[i].prevRailId = rails[i - 1].id;
        }
        if (i < rails.length - 1 && !rails[i].nextRailId) {
          rails[i].nextRailId = rails[i + 1].id;
        }
      }

      const nodes = config.nodePositions.map((posSpec, nodeIdx) => {
        const rail = rails[posSpec.railIndex];
        const charge = config.nodeCharges[nodeIdx];
        const loadValue = config.loadValues[nodeIdx];
        const node = Entities.createNode(
          {
            ...posSpec,
            charge,
            loadValue,
            animateAppear: true,
            appearDelay: nodeIdx * 0.055,
          },
          rail,
          nodeIdx
        );

        if (rail) {
          rail.assignedNodeIds.push(node.id);
          rail.loadSum += node.loadValue;
          if (!rail.chargeSummary) {
            rail.chargeSummary = { positive: 0, negative: 0 };
          }
          if (node.charge > 0) {
            rail.chargeSummary.positive += 1;
          } else {
            rail.chargeSummary.negative += 1;
          }
        }
        return node;
      });

      return {
        config,
        levelId: config.id,
        levelCode: config.code,
        levelName: config.name,
        difficulty: cloneValue(config.difficulty),
        dampenerTiming: cloneValue(config.dampenerTiming),
        targetBalance: cloneValue(config.targetBalance),
        nodeCharges: cloneValue(config.nodeCharges),
        loadValues: cloneValue(config.loadValues),
        totalLoad: nodes.reduce((sum, node) => sum + node.loadValue, 0),
        rails,
        nodes,
      };
    }

    return {
      getAllLevels,
      getLevelCount,
      getLevelById,
      getCurrentLevel,
      setCurrentLevel,
      hasNextLevel,
      getNextLevelId,
      validateLevelConfig,
      buildLevelRuntimeData,
    };
  }

  return {
    LEVEL_CONFIGS,
    validateLevelConfig,
    createLevelManager,
  };
});

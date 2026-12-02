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
      subtitle: "Gentle three-rail overture for learning mallet pitch and equilibrium.",
      difficulty: {
        ...TIERS[1],
        level: 1,
        name: "Beginner",
      },
      railPositions: [
        {
          id: "rail-1",
          label: "R1",
          start: { x: 255, y: 215 },
          end: { x: 965, y: 270 },
          thickness: 14,
          barCount: 16,
          accentColor: "teal",
        },
        {
          id: "rail-2",
          label: "R2",
          start: { x: 1025, y: 345 },
          end: { x: 285, y: 405 },
          thickness: 14,
          barCount: 17,
          accentColor: "gold",
        },
        {
          id: "rail-3",
          label: "R3",
          start: { x: 255, y: 485 },
          end: { x: 995, y: 540 },
          thickness: 14,
          barCount: 16,
          accentColor: "teal",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.24, radius: 15, phase: 0.0 },
        { id: "node-2", railIndex: 0, t: 0.72, radius: 15, phase: 1.2 },
        { id: "node-3", railIndex: 1, t: 0.30, radius: 16, phase: 2.3 },
        { id: "node-4", railIndex: 2, t: 0.76, radius: 15, phase: 3.6 },
      ],
      nodeCharges: [-1, 1, 1, -1],
      loadValues: [1, 1, 1, 1],
      dampenerTiming: {
        enabled: false,
        bpm: 84,
        beatIntervalSec: 60 / 84,
        activeWindowSec: 0.45,
        offBeatOffsetSec: 0.5,
        phases: [],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 12,
        targetNetTorque: 0,
        requiredHoldSec: 2.0,
        parMoves: 6,
        parTimeSec: 45,
        minScore: 800,
      },
    },
    {
      id: 2,
      code: "LEVEL 02",
      name: "Steep Switchbacks",
      subtitle: "Sharper rail inclines and asymmetric weights across three stepped tiers.",
      difficulty: {
        ...TIERS[2],
        level: 2,
        name: "Easy",
      },
      railPositions: [
        {
          id: "rail-1",
          label: "R1",
          start: { x: 230, y: 185 },
          end: { x: 995, y: 280 },
          thickness: 14,
          barCount: 18,
          accentColor: "teal",
        },
        {
          id: "rail-2",
          label: "R2",
          start: { x: 1050, y: 325 },
          end: { x: 245, y: 425 },
          thickness: 14,
          barCount: 18,
          accentColor: "gold",
        },
        {
          id: "rail-3",
          label: "R3",
          start: { x: 235, y: 465 },
          end: { x: 1015, y: 565 },
          thickness: 14,
          barCount: 18,
          accentColor: "teal",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.22, radius: 15, phase: 0.3 },
        { id: "node-2", railIndex: 0, t: 0.74, radius: 16, phase: 1.4 },
        { id: "node-3", railIndex: 1, t: 0.28, radius: 15, phase: 2.5 },
        { id: "node-4", railIndex: 1, t: 0.76, radius: 16, phase: 3.7 },
        { id: "node-5", railIndex: 2, t: 0.50, radius: 15, phase: 4.8 },
      ],
      nodeCharges: [-1, 1, -1, 1, -1],
      loadValues: [1, 2, 1, 2, 1],
      dampenerTiming: {
        enabled: true,
        bpm: 92,
        beatIntervalSec: 60 / 92,
        activeWindowSec: 0.35,
        offBeatOffsetSec: 0.5,
        phases: [{ railIndex: 1, beatModulo: 2, activeBeat: 1 }],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 10,
        targetNetTorque: 0,
        requiredHoldSec: 2.5,
        parMoves: 8,
        parTimeSec: 55,
        minScore: 1000,
      },
    },
    {
      id: 3,
      code: "LEVEL 03",
      name: "Charged Node Challenge",
      subtitle: "Four switchbacks with paired polarities that demand clean separation.",
      difficulty: {
        ...TIERS[3],
        level: 3,
        name: "Intermediate",
      },
      railPositions: [
        {
          id: "rail-1",
          label: "R1",
          start: { x: 245, y: 175 },
          end: { x: 945, y: 225 },
          thickness: 14,
          barCount: 16,
          accentColor: "teal",
        },
        {
          id: "rail-2",
          label: "R2",
          start: { x: 1030, y: 280 },
          end: { x: 305, y: 335 },
          thickness: 14,
          barCount: 16,
          accentColor: "gold",
        },
        {
          id: "rail-3",
          label: "R3",
          start: { x: 245, y: 395 },
          end: { x: 980, y: 450 },
          thickness: 14,
          barCount: 17,
          accentColor: "teal",
        },
        {
          id: "rail-4",
          label: "R4",
          start: { x: 1035, y: 505 },
          end: { x: 285, y: 565 },
          thickness: 14,
          barCount: 17,
          accentColor: "gold",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.24, radius: 15, phase: 0.1 },
        { id: "node-2", railIndex: 0, t: 0.68, radius: 15, phase: 1.0 },
        { id: "node-3", railIndex: 1, t: 0.30, radius: 16, phase: 2.0 },
        { id: "node-4", railIndex: 1, t: 0.74, radius: 16, phase: 3.1 },
        { id: "node-5", railIndex: 2, t: 0.42, radius: 15, phase: 4.2 },
        { id: "node-6", railIndex: 3, t: 0.64, radius: 17, phase: 5.3 },
      ],
      nodeCharges: [-1, -1, 1, 1, -1, 1],
      loadValues: [2, 1, 2, 2, 1, 3],
      dampenerTiming: {
        enabled: true,
        bpm: 100,
        beatIntervalSec: 60 / 100,
        activeWindowSec: 0.3,
        offBeatOffsetSec: 0.5,
        phases: [
          { railIndex: 1, beatModulo: 2, activeBeat: 1 },
          { railIndex: 2, beatModulo: 4, activeBeat: 3 },
        ],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 8,
        targetNetTorque: 0,
        requiredHoldSec: 3.0,
        parMoves: 10,
        parTimeSec: 65,
        minScore: 1200,
      },
    },
    {
      id: 4,
      code: "LEVEL 04",
      name: "Acoustic Timing",
      subtitle: "Syncopated off-beat dampeners guard alternating marimba spans.",
      difficulty: {
        ...TIERS[4],
        level: 4,
        name: "Hard",
      },
      railPositions: [
        {
          id: "rail-1",
          label: "R1",
          start: { x: 225, y: 170 },
          end: { x: 915, y: 235 },
          thickness: 14,
          barCount: 16,
          accentColor: "teal",
        },
        {
          id: "rail-2",
          label: "R2",
          start: { x: 1055, y: 270 },
          end: { x: 340, y: 345 },
          thickness: 14,
          barCount: 17,
          accentColor: "gold",
        },
        {
          id: "rail-3",
          label: "R3",
          start: { x: 230, y: 390 },
          end: { x: 965, y: 455 },
          thickness: 14,
          barCount: 17,
          accentColor: "teal",
        },
        {
          id: "rail-4",
          label: "R4",
          start: { x: 1045, y: 495 },
          end: { x: 275, y: 575 },
          thickness: 14,
          barCount: 18,
          accentColor: "gold",
        },
      ],
      nodePositions: [
        { id: "node-1", railIndex: 0, t: 0.20, radius: 15, phase: 0.2 },
        { id: "node-2", railIndex: 0, t: 0.78, radius: 17, phase: 1.1 },
        { id: "node-3", railIndex: 1, t: 0.28, radius: 14, phase: 2.2 },
        { id: "node-4", railIndex: 1, t: 0.70, radius: 16, phase: 3.1 },
        { id: "node-5", railIndex: 2, t: 0.34, radius: 17, phase: 4.0 },
        { id: "node-6", railIndex: 2, t: 0.78, radius: 15, phase: 4.9 },
        { id: "node-7", railIndex: 3, t: 0.48, radius: 15, phase: 5.8 },
      ],
      nodeCharges: [1, -1, 1, -1, 1, -1, 1],
      loadValues: [2, 3, 1, 2, 3, 2, 1],
      dampenerTiming: {
        enabled: true,
        bpm: 112,
        beatIntervalSec: 60 / 112,
        activeWindowSec: 0.28,
        offBeatOffsetSec: 0.5,
        phases: [
          { railIndex: 0, beatModulo: 2, activeBeat: 1 },
          { railIndex: 1, beatModulo: 3, activeBeat: 2 },
          { railIndex: 3, beatModulo: 2, activeBeat: 0 },
        ],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 7,
        targetNetTorque: 0,
        requiredHoldSec: 3.2,
        parMoves: 12,
        parTimeSec: 75,
        minScore: 1500,
      },
    },
    {
      id: 5,
      code: "LEVEL 05",
      name: "Grand Amphitheater",
      subtitle: "Five cascading resonator rails demanding full harmonic mastery.",
      difficulty: {
        ...TIERS[5],
        level: 5,
        name: "Master",
      },
      railPositions: [
        {
          id: "rail-1",
          label: "R1",
          start: { x: 245, y: 150 },
          end: { x: 960, y: 198 },
          thickness: 13,
          barCount: 16,
          accentColor: "teal",
        },
        {
          id: "rail-2",
          label: "R2",
          start: { x: 1040, y: 242 },
          end: { x: 265, y: 294 },
          thickness: 13,
          barCount: 17,
          accentColor: "gold",
        },
        {
          id: "rail-3",
          label: "R3",
          start: { x: 225, y: 344 },
          end: { x: 1015, y: 396 },
          thickness: 13,
          barCount: 18,
          accentColor: "teal",
        },
        {
          id: "rail-4",
          label: "R4",
          start: { x: 1045, y: 442 },
          end: { x: 255, y: 496 },
          thickness: 13,
          barCount: 18,
          accentColor: "gold",
        },
        {
          id: "rail-5",
          label: "R5",
          start: { x: 240, y: 542 },
          end: { x: 1020, y: 594 },
          thickness: 13,
          barCount: 19,
          accentColor: "teal",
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
        phases: [
          { railIndex: 0, beatModulo: 2, activeBeat: 1 },
          { railIndex: 1, beatModulo: 4, activeBeat: 1 },
          { railIndex: 2, beatModulo: 4, activeBeat: 3 },
          { railIndex: 4, beatModulo: 2, activeBeat: 0 },
        ],
      },
      targetBalance: {
        targetPercent: 100,
        tolerancePercent: 5,
        targetNetTorque: 0,
        requiredHoldSec: 3.5,
        parMoves: 15,
        parTimeSec: 90,
        minScore: 2000,
      },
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

      const nodes = config.nodePositions.map((posSpec, nodeIdx) => {
        const rail = rails[posSpec.railIndex];
        const charge = config.nodeCharges[nodeIdx];
        const loadValue = config.loadValues[nodeIdx];
        const node = Entities.createNode(
          {
            ...posSpec,
            charge,
            loadValue,
          },
          rail,
          nodeIdx
        );

        if (rail) {
          rail.assignedNodeIds.push(node.id);
          rail.loadSum += node.loadValue;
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

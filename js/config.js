(function (root, factory) {
  const exported = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.MarimbaConfig = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const ASPECT_RATIO = LOGICAL_WIDTH / LOGICAL_HEIGHT;

  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    LEVEL_SELECT: "LEVEL_SELECT",
    HOW_TO_PLAY: "HOW_TO_PLAY",
    SETTINGS: "SETTINGS",
    GAMEPLAY: "GAMEPLAY",
    PAUSED: "PAUSED",
  });

  const COMPLETION_STATUSES = Object.freeze({
    NOT_STARTED: "NOT_STARTED",
    IN_PROGRESS: "IN_PROGRESS",
    HOLDING_BALANCE: "HOLDING_BALANCE",
    COMPLETED: "COMPLETED",
    FAILED: "FAILED",
  });

  const SCREEN_ELEMENT_IDS = Object.freeze({
    [GAME_STATES.MENU]: "screen-menu",
    [GAME_STATES.LEVEL_SELECT]: "screen-level-select",
    [GAME_STATES.HOW_TO_PLAY]: "screen-how-to-play",
    [GAME_STATES.SETTINGS]: "screen-settings",
    [GAME_STATES.GAMEPLAY]: "screen-gameplay",
    [GAME_STATES.PAUSED]: "screen-gameplay",
  });

  const PALETTE = Object.freeze({
    bgTop: "#060b16",
    bgMid: "#0b1426",
    bgBottom: "#08101f",
    archStroke: "rgba(125, 162, 208, 0.14)",
    archHighlight: "rgba(230, 194, 122, 0.14)",
    railBody: "#162540",
    railEdge: "rgba(164, 194, 228, 0.28)",
    railShadow: "rgba(2, 6, 15, 0.55)",
    barTeal: "rgba(45, 212, 191, 0.22)",
    barGold: "rgba(230, 194, 122, 0.22)",
    teal: "#2dd4bf",
    tealSoft: "rgba(45, 212, 191, 0.34)",
    gold: "#e6c27a",
    goldSoft: "rgba(230, 194, 122, 0.32)",
    neutral: "#9fb3cc",
    neutralSoft: "rgba(159, 179, 204, 0.26)",
    danger: "#f87171",
    dangerSoft: "rgba(248, 113, 113, 0.36)",
    tickMuted: "rgba(155, 176, 202, 0.28)",
    tickGold: "rgba(230, 194, 122, 0.55)",
  });

  const DIFFICULTY_TIERS = Object.freeze({
    1: Object.freeze({ tier: 1, code: "BEGINNER", label: "Beginner", tiltMultiplier: 1.0, balanceTolerance: 12 }),
    2: Object.freeze({ tier: 2, code: "EASY", label: "Steep", tiltMultiplier: 1.1, balanceTolerance: 10 }),
    3: Object.freeze({ tier: 3, code: "INTERMEDIATE", label: "Charged", tiltMultiplier: 1.2, balanceTolerance: 8 }),
    4: Object.freeze({ tier: 4, code: "HARD", label: "Syncopated", tiltMultiplier: 1.3, balanceTolerance: 7 }),
    5: Object.freeze({ tier: 5, code: "EXPERT", label: "Expert", tiltMultiplier: 1.4, balanceTolerance: 5 }),
  });

  const DEFAULT_SETTINGS = Object.freeze({
    volume: 75,
    showGuides: true,
    reducedMotion: false,
    audioEnabled: true,
    showLoadValues: true,
    difficultyAssist: false,
  });

  const SCORING_CONFIG = Object.freeze({
    baseCompletionPoints: 1000,
    maxBalanceBonus: 500,
    maxEfficiencyBonus: 400,
    movePenalty: 25,
    collisionPenalty: 50,
    rhythmBeatBonus: 35,
    starThresholds: Object.freeze([0.55, 0.78, 0.92]),
  });

  const PHYSICS_CONFIG = Object.freeze({
    maxDpr: 2,
    maxDeltaSec: 0.1,
    defaultRailThickness: 14,
    defaultBarCount: 16,
    defaultMinTiltRad: -0.32,
    defaultMaxTiltRad: 0.32,
    defaultNodeRadius: 15,
    defaultNodeLoad: 1,
    nodeRailClearance: 5,
    collisionPaddingPx: 4,
    defaultTargetBalancePercent: 100,
    defaultBalanceTolerancePercent: 10,
    defaultRequiredHoldSec: 2.0,
  });

  const AMBIENT_SCENE = Object.freeze({
    pulseRings: Object.freeze([0.0, 0.33, 0.66]),
    rails: Object.freeze([
      Object.freeze({ x: 640, y: 248, width: 520, tilt: -0.075, barCount: 13 }),
      Object.freeze({ x: 640, y: 392, width: 650, tilt: 0.06, barCount: 17 }),
      Object.freeze({ x: 640, y: 536, width: 780, tilt: -0.05, barCount: 21 }),
    ]),
    nodes: Object.freeze([
      Object.freeze({ railIndex: 0, t: 0.22, baseRadius: 8.5, tone: "teal", phase: 0.0 }),
      Object.freeze({ railIndex: 0, t: 0.78, baseRadius: 7.5, tone: "gold", phase: 1.4 }),
      Object.freeze({ railIndex: 1, t: 0.32, baseRadius: 9.0, tone: "gold", phase: 2.3 }),
      Object.freeze({ railIndex: 1, t: 0.68, baseRadius: 8.5, tone: "teal", phase: 3.7 }),
      Object.freeze({ railIndex: 2, t: 0.26, baseRadius: 7.5, tone: "teal", phase: 4.9 }),
      Object.freeze({ railIndex: 2, t: 0.74, baseRadius: 8.0, tone: "gold", phase: 5.8 }),
    ]),
  });

  const ENVIRONMENT_CONFIG = Object.freeze({
    particleCount: 34,
    particleMinRadius: 1.2,
    particleMaxRadius: 3.1,
    particleMinSpeed: 7,
    particleMaxSpeed: 18,
    ambientTransitionSpeed: 0.22,
    waveRibbonCount: 3,
    stageFloor: Object.freeze({
      centerX: LOGICAL_WIDTH * 0.5,
      centerY: 646,
      radiusX: 520,
      radiusY: 94,
    }),
    spotlights: Object.freeze([
      Object.freeze({ x: 240, y: 12, targetX: 430, targetY: 590, width: 210, tone: "teal", phase: 0.0 }),
      Object.freeze({ x: 640, y: 0, targetX: 640, targetY: 595, width: 250, tone: "gold", phase: 1.8 }),
      Object.freeze({ x: 1040, y: 12, targetX: 850, targetY: 590, width: 210, tone: "teal", phase: 3.4 }),
    ]),
  });

  const INCLINOMETER_CONFIG = Object.freeze({
    minAngleDeg: -15,
    maxAngleDeg: 15,
    stepDeg: 1.5,
    keySpeedDegPerSec: 32,
    wheelStepDeg: 1.5,
    smoothingRate: 14,
    gaugeSweepDeg: 54,
    railTiltScale: 0.45,
    pivotX: LOGICAL_WIDTH * 0.5,
    pivotY: 636,
    dialRadius: 45,
    hitRadius: 112,
  });

  const CHARGE_TYPES = Object.freeze({
    POSITIVE: Object.freeze({
      key: "positive",
      label: "POSITIVE",
      shortLabel: "+",
      sign: 1,
      tone: "teal",
      color: PALETTE.teal,
      softColor: PALETTE.tealSoft,
      glowRgb: "45, 212, 191",
    }),
    NEGATIVE: Object.freeze({
      key: "negative",
      label: "NEGATIVE",
      shortLabel: "-",
      sign: -1,
      tone: "gold",
      color: PALETTE.gold,
      softColor: PALETTE.goldSoft,
      glowRgb: "230, 194, 122",
    }),
  });

  const GAMEPLAY_BOUNDS = Object.freeze({
    left: 48,
    right: LOGICAL_WIDTH - 48,
    top: 162,
    bottom: 565,
  });

  const NODE_MOVEMENT_STATES = Object.freeze({
    IDLE: "idle",
    DRAGGING: "dragging",
    MOVING: "moving",
    SETTLING: "settling",
    BLOCKED: "blocked",
    LOCKED: "locked",
  });

  const RHYTHM_CONFIG = Object.freeze({
    defaultBpm: 92,
    defaultActiveWindowSec: 0.35,
    defaultOffBeatOffset: 0.5,
    holdCheckCooldownSec: 0.32,
    feedbackDurationSec: 0.8,
    percussionCues: Object.freeze({
      beat: Object.freeze({ cue: "marimba-downbeat-woodblock", pitchHz: 220, gain: 0.14 }),
      offbeat: Object.freeze({ cue: "marimba-offbeat-chime", pitchHz: 330, gain: 0.16 }),
      success: Object.freeze({ cue: "marimba-harmonic-resonance", pitchHz: 523.25, gain: 0.26 }),
      miss: Object.freeze({ cue: "marimba-dampened-thud", pitchHz: 146.83, gain: 0.22 }),
      reject: Object.freeze({ cue: "marimba-muted-clack", pitchHz: 110, gain: 0.25 }),
    }),
  });

  const GAME_CONFIG = Object.freeze({
    title: "MARIMBA INCLINOMETER",
    phase: 20,
    version: "1.0.0",
    totalLevels: 5,
    progressStorageKey: "marimba_inclinometer_progress_v1",
    stage: Object.freeze({
      logicalWidth: LOGICAL_WIDTH,
      logicalHeight: LOGICAL_HEIGHT,
      aspectRatio: ASPECT_RATIO,
    }),
    gameplayBounds: GAMEPLAY_BOUNDS,
    states: GAME_STATES,
    completionStatuses: COMPLETION_STATUSES,
    screenElementIds: SCREEN_ELEMENT_IDS,
    palette: PALETTE,
    chargeTypes: CHARGE_TYPES,
    nodeMovementStates: NODE_MOVEMENT_STATES,
    rhythm: RHYTHM_CONFIG,
    difficultyTiers: DIFFICULTY_TIERS,
    defaultSettings: DEFAULT_SETTINGS,
    scoring: SCORING_CONFIG,
    physics: PHYSICS_CONFIG,
    ambientScene: AMBIENT_SCENE,
    environment: ENVIRONMENT_CONFIG,
    inclinometer: INCLINOMETER_CONFIG,
  });

  return {
    LOGICAL_WIDTH,
    LOGICAL_HEIGHT,
    ASPECT_RATIO,
    GAMEPLAY_BOUNDS,
    GAME_STATES,
    COMPLETION_STATUSES,
    SCREEN_ELEMENT_IDS,
    PALETTE,
    CHARGE_TYPES,
    NODE_MOVEMENT_STATES,
    RHYTHM_CONFIG,
    DIFFICULTY_TIERS,
    DEFAULT_SETTINGS,
    SCORING_CONFIG,
    PHYSICS_CONFIG,
    AMBIENT_SCENE,
    ENVIRONMENT_CONFIG,
    INCLINOMETER_CONFIG,
    GAME_CONFIG,
  };
});

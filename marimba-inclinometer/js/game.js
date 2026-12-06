(function (global) {
  "use strict";

  const Config = global.MarimbaConfig;
  const Rails = global.MarimbaRails;
  const Nodes = global.MarimbaNodes;
  const Entities = global.MarimbaEntities;
  const Levels = global.MarimbaLevels;
  const State = global.MarimbaState;
  const Environment = global.MarimbaEnvironment;
  const Inclinometer = global.MarimbaInclinometer;
  const Balancing = global.MarimbaBalancing;
  const Rhythm = global.MarimbaRhythm;
  const AudioModule = global.MarimbaAudio || null;

  if (!Config || !Rails || !Nodes || !Entities || !Levels || !State || !Environment || !Inclinometer || !Balancing || !Rhythm) {
    console.error("Marimba Inclinometer: Required architecture modules failed to load.");
    return;
  }

  const LOGICAL_WIDTH = Config.LOGICAL_WIDTH;
  const LOGICAL_HEIGHT = Config.LOGICAL_HEIGHT;
  const ASPECT_RATIO = Config.ASPECT_RATIO;
  const GAME_STATES = Config.GAME_STATES;
  const SCREEN_ELEMENT_IDS = Config.SCREEN_ELEMENT_IDS;
  const PALETTE = Config.PALETTE;

  const levelManager = Levels.createLevelManager();
  const playerState = State.createPlayerState(1);
  const collisionManager = Entities.createCollisionManager();
  const scoringSystem = State.createScoringSystem();
  const levelCompletion = State.createLevelCompletionState();
  const settings = State.createGameSettings();
  const backgroundState = Environment.createBackgroundState();
  const inclinometer = Inclinometer.createInclinometer();
  const rhythmState = Rhythm.createRhythmState();
  const audioEngine = AudioModule ? AudioModule.createAudioEngine() : null;

  function playAudioSfx(methodName) {
    if (audioEngine && typeof audioEngine[methodName] === "function") {
      return audioEngine[methodName]();
    }
    return null;
  }

  function unlockAudioFromGesture() {
    if (!audioEngine) {
      return false;
    }
    const unlocked = audioEngine.unlock({ fromUserGesture: true });
    syncAudioPlaybackState();
    return unlocked;
  }

  function syncAudioPlaybackState() {
    if (!audioEngine) {
      return;
    }
    audioEngine.syncPlaybackState({
      screenState: gameState.currentState,
      isPaused: gameState.currentState === GAME_STATES.PAUSED,
      isGameOver: gameState.gameplay.isGameOver,
      pendingConfirm: gameState.gameplay.pendingConfirm,
    });
  }

  if (audioEngine) {
    const initialPrefs = audioEngine.getPreferences();
    settings.updateSetting("volume", initialPrefs.masterVolume);
    settings.updateSetting("audioEnabled", !initialPrefs.muted);
    Rhythm.audioPlaceholders.registerHandler((cueEvent) => {
      if (!cueEvent) {
        return;
      }
      if (cueEvent.key === "offbeat" || cueEvent.key === "warning") {
        playAudioSfx("playInvalidMove");
      }
    });
  }

  /**
   * Central game state coordinating Phase 3/4/5/6 modular architecture and rendering scene.
   */
  const gameState = {
    currentState: GAME_STATES.MENU,
    previousState: null,
    isInitialized: false,
    isRunning: false,
    elapsedTime: 0,
    lastFrameTime: 0,
    rafId: null,
    dpr: 1,
    pointer: {
      x: LOGICAL_WIDTH * 0.5,
      y: LOGICAL_HEIGHT * 0.5,
      isInside: false,
    },
    settings,
    player: playerState,
    collision: collisionManager,
    scoring: scoringSystem,
    levelCompletion,
    background: backgroundState,
    inclinometer,
    rhythm: rhythmState,
    ambient: {
      inclinometerAngle: 0,
      pulseRings: backgroundState.pulseRings,
      rails: Config.AMBIENT_SCENE.rails.map((rail) => ({ ...rail })),
      nodes: Config.AMBIENT_SCENE.nodes.map((node) => ({ ...node })),
    },
    gameplay: {
      level: 1,
      levelCode: "LEVEL 01",
      levelLabel: "LEVEL 01",
      levelName: "Beginner Balance",
      difficulty: null,
      dampenerTiming: null,
      targetBalance: null,
      totalLoad: 0,
      totalCurrentLoad: 0,
      totalMaxSafeLoad: 0,
      loadStatus: "NORMAL",
      balance: 100,
      stabilityPercent: 100,
      stabilityStatus: "STABLE",
      isOverloaded: false,
      canCompleteLevel: true,
      overloadWarning: "",
      hasChargeConflict: false,
      chargeConflictWarning: "",
      moveWarning: "",
      moveWarningTimer: 0,
      moveFeedback: "",
      moveFeedbackTimer: 0,
      affectedRailIds: [],
      draggedNodeId: null,
      selectedNodeId: null,
      hoveredNodeId: null,
      moves: 0,
      inclinometerAdjustments: 0,
      requiredInclinometerAdjustments: 0,
      requiredNodeMoves: 0,
      introActive: false,
      completionSuccessTimer: 0,
      victoryCelebrationTime: 0,
      overloadFailTimer: 0,
      overloadFailLimitSec: 6.0,
      isGameOver: false,
      gameOverReason: "",
      pendingConfirm: null,
      liveScore: 0,
      displayScore: 0,
      scorePulseTimer: 0,
      levelSelectNotice: "",
      levelSelectNoticeWarning: false,
      currentLevelConfig: null,
      score: 0,
      pitchAngleDeg: 0,
      rhythmStatus: "READY",
      rhythmAccuracy: 100,
      rhythmWarning: "",
      rhythmWarningTimer: 0,
      rhythmRejected: false,
      stageTime: 0,
      rails: [],
      nodes: [],
    },
  };

  const dom = {
    appShell: null,
    stageFrame: null,
    canvas: null,
    ctx: null,
    uiOverlay: null,
    volumeInput: null,
    volumeValue: null,
    musicVolumeInput: null,
    musicVolumeValue: null,
    sfxVolumeInput: null,
    sfxVolumeValue: null,
    btnMute: null,
    btnSettingsMute: null,
    guidesInput: null,
    motionInput: null,
    hudLevel: null,
    hudProgressFill: null,
    hudProgressValue: null,
    hudScore: null,
    hudBalance: null,
    hudBalanceBar: null,
    hudLoad: null,
    hudStability: null,
    hudStabilityBar: null,
    hudNodes: null,
    hudMoves: null,
    hudRhythm: null,
    hudRhythmBar: null,
    hudAngle: null,
    hudStagePill: null,
    overloadWarning: null,
    overloadWarningText: null,
    chargeConflictWarning: null,
    chargeConflictWarningText: null,
    rhythmWarning: null,
    rhythmWarningText: null,
    moveFeedback: null,
    moveFeedbackText: null,
    liveBalanceFill: null,
    liveBalanceLabel: null,
    finalChallengeBadge: null,
    objCharges: null,
    objBalance: null,
    objStability: null,
    objAccuracy: null,
    objMoves: null,
    objTilts: null,
    objHold: null,
    levelIntroOverlay: null,
    introKicker: null,
    introHeading: null,
    introSubtitle: null,
    introObjectives: null,
    levelCompleteOverlay: null,
    completeKicker: null,
    completeHeading: null,
    completeSubtitle: null,
    completeStars: null,
    completeBalance: null,
    completeMovesLabel: null,
    completeMoves: null,
    completeAccuracy: null,
    completeScoreLabel: null,
    completeScore: null,
    nextLevelLabel: null,
    levelSelectNotice: null,
    levelSelectGrid: null,
    levelProgressCount: null,
    levelProgressPercent: null,
    levelProgressFill: null,
    levelTotalBestScore: null,
    menuProgressBadge: null,
    btnPause: null,
    pauseOverlay: null,
    confirmRestartOverlay: null,
    confirmMenuOverlay: null,
    gameOverOverlay: null,
    gameOverReason: null,
    gameOverBalance: null,
    gameOverStability: null,
    gameOverMoves: null,
    gameOverAccuracy: null,
    screens: {},
  };

  let listenersBound = false;
  let inclinometerDragStartDeg = null;
  const domTextCache = typeof WeakMap === "function" ? new WeakMap() : null;
  const domWidthCache = typeof WeakMap === "function" ? new WeakMap() : null;
  let cachedVignetteGrad = null;
  let cachedVignetteCtx = null;

  function setDomText(el, nextText) {
    if (!el) {
      return;
    }
    const str = String(nextText);
    if (domTextCache && domTextCache.get(el) === str) {
      return;
    }
    if (domTextCache) {
      domTextCache.set(el, str);
    }
    if (el.textContent !== str) {
      el.textContent = str;
    }
  }

  function setDomWidth(el, widthPct) {
    if (!el) {
      return;
    }
    const widthStr = `${Math.max(0, Math.min(100, Number(widthPct) || 0))}%`;
    if (domWidthCache && domWidthCache.get(el) === widthStr) {
      return;
    }
    if (domWidthCache) {
      domWidthCache.set(el, widthStr);
    }
    el.style.width = widthStr;
  }

  function cacheDomReferences() {
    dom.appShell = document.getElementById("app");
    dom.stageFrame = document.getElementById("stage-frame");
    dom.canvas = document.getElementById("game-canvas");
    dom.ctx = dom.canvas ? dom.canvas.getContext("2d") : null;
    dom.uiOverlay = document.getElementById("ui-overlay");

    dom.volumeInput = document.getElementById("setting-volume");
    dom.volumeValue = document.getElementById("setting-volume-value");
    dom.musicVolumeInput = document.getElementById("setting-music-volume");
    dom.musicVolumeValue = document.getElementById("setting-music-volume-value");
    dom.sfxVolumeInput = document.getElementById("setting-sfx-volume");
    dom.sfxVolumeValue = document.getElementById("setting-sfx-volume-value");
    dom.btnMute = document.getElementById("btn-mute");
    dom.btnSettingsMute = document.getElementById("btn-settings-mute");
    dom.guidesInput = document.getElementById("setting-guides");
    dom.motionInput = document.getElementById("setting-motion");

    dom.hudLevel = document.getElementById("hud-level");
    dom.hudProgressFill = document.getElementById("hud-progress-fill");
    dom.hudProgressValue = document.getElementById("hud-progress-value");
    dom.hudScore = document.getElementById("hud-score");
    dom.hudBalance = document.getElementById("hud-balance");
    dom.hudBalanceBar = document.getElementById("hud-balance-bar");
    dom.hudLoad = document.getElementById("hud-load");
    dom.hudStability = document.getElementById("hud-stability");
    dom.hudStabilityBar = document.getElementById("hud-stability-bar");
    dom.hudNodes = document.getElementById("hud-nodes");
    dom.hudMoves = document.getElementById("hud-moves");
    dom.hudRhythm = document.getElementById("hud-rhythm");
    dom.hudRhythmBar = document.getElementById("hud-rhythm-bar");
    dom.hudAngle = document.getElementById("hud-angle");
    dom.hudStagePill = document.getElementById("hud-stage-pill");
    dom.overloadWarning = document.getElementById("overload-warning");
    dom.overloadWarningText = document.getElementById("overload-warning-text");
    dom.chargeConflictWarning = document.getElementById("charge-conflict-warning");
    dom.chargeConflictWarningText = document.getElementById("charge-conflict-warning-text");
    dom.rhythmWarning = document.getElementById("rhythm-warning");
    dom.rhythmWarningText = document.getElementById("rhythm-warning-text");
    dom.moveFeedback = document.getElementById("move-feedback");
    dom.moveFeedbackText = document.getElementById("move-feedback-text");
    dom.liveBalanceFill = document.getElementById("live-balance-fill");
    dom.liveBalanceLabel = document.getElementById("live-balance-label");
    dom.finalChallengeBadge = document.getElementById("final-challenge-badge");
    dom.objCharges = document.getElementById("obj-charges");
    dom.objBalance = document.getElementById("obj-balance");
    dom.objStability = document.getElementById("obj-stability");
    dom.objAccuracy = document.getElementById("obj-accuracy");
    dom.objMoves = document.getElementById("obj-moves");
    dom.objTilts = document.getElementById("obj-tilts");
    dom.objHold = document.getElementById("obj-hold");
    dom.levelIntroOverlay = document.getElementById("level-intro-overlay");
    dom.introKicker = document.getElementById("intro-kicker");
    dom.introHeading = document.getElementById("intro-heading");
    dom.introSubtitle = document.getElementById("intro-subtitle");
    dom.introObjectives = document.getElementById("intro-objectives");
    dom.levelCompleteOverlay = document.getElementById("level-complete-overlay");
    dom.completeKicker = document.getElementById("complete-kicker");
    dom.completeHeading = document.getElementById("complete-heading");
    dom.completeSubtitle = document.getElementById("complete-subtitle");
    dom.completeStars = document.getElementById("complete-stars");
    dom.completeBalance = document.getElementById("complete-balance");
    dom.completeMovesLabel = document.getElementById("complete-moves-label");
    dom.completeMoves = document.getElementById("complete-moves");
    dom.completeAccuracy = document.getElementById("complete-accuracy");
    dom.completeScoreLabel = document.getElementById("complete-score-label");
    dom.completeScore = document.getElementById("complete-score");
    dom.nextLevelLabel = document.getElementById("next-level-label");
    dom.levelSelectNotice = document.getElementById("level-select-notice");
    dom.levelSelectGrid = document.getElementById("level-select-grid");
    dom.levelProgressCount = document.getElementById("level-progress-count");
    dom.levelProgressPercent = document.getElementById("level-progress-percent");
    dom.levelProgressFill = document.getElementById("level-progress-fill");
    dom.levelTotalBestScore = document.getElementById("level-total-best-score");
    dom.menuProgressBadge = document.getElementById("menu-progress-badge");
    dom.btnPause = document.getElementById("btn-pause");
    dom.pauseOverlay = document.getElementById("pause-overlay");
    dom.confirmRestartOverlay = document.getElementById("confirm-restart-overlay");
    dom.confirmMenuOverlay = document.getElementById("confirm-menu-overlay");
    dom.gameOverOverlay = document.getElementById("game-over-overlay");
    dom.gameOverReason = document.getElementById("gameover-reason");
    dom.gameOverBalance = document.getElementById("gameover-balance");
    dom.gameOverStability = document.getElementById("gameover-stability");
    dom.gameOverMoves = document.getElementById("gameover-moves");
    dom.gameOverAccuracy = document.getElementById("gameover-accuracy");

    Object.entries(SCREEN_ELEMENT_IDS).forEach(([stateKey, elementId]) => {
      dom.screens[stateKey] = document.getElementById(elementId);
    });
  }

  /**
   * Computes exact 16:9 stage dimensions inside the viewport and scales Canvas backing buffer by DPR.
   */
  function resizeCanvas() {
    if (!dom.appShell || !dom.stageFrame || !dom.canvas || !dom.ctx) {
      return;
    }

    const shellStyle = global.getComputedStyle(dom.appShell);
    const padX = parseFloat(shellStyle.paddingLeft) + parseFloat(shellStyle.paddingRight);
    const padY = parseFloat(shellStyle.paddingTop) + parseFloat(shellStyle.paddingBottom);

    const availableWidth = Math.max(320, dom.appShell.clientWidth - padX);
    const availableHeight = Math.max(180, dom.appShell.clientHeight - padY);

    let stageWidth = Math.min(availableWidth, LOGICAL_WIDTH);
    let stageHeight = stageWidth / ASPECT_RATIO;

    if (stageHeight > availableHeight) {
      stageHeight = availableHeight;
      stageWidth = stageHeight * ASPECT_RATIO;
    }

    stageWidth = Math.floor(stageWidth);
    stageHeight = Math.floor(stageHeight);

    dom.stageFrame.style.width = `${stageWidth}px`;
    dom.stageFrame.style.height = `${stageHeight}px`;

    const dpr = Math.min(global.devicePixelRatio || 1, Config.PHYSICS_CONFIG.maxDpr);
    gameState.dpr = dpr;

    const pixelWidth = Math.max(1, Math.round(stageWidth * dpr));
    const pixelHeight = Math.max(1, Math.round(stageHeight * dpr));

    if (dom.canvas.width !== pixelWidth || dom.canvas.height !== pixelHeight) {
      dom.canvas.width = pixelWidth;
      dom.canvas.height = pixelHeight;
    }

    const scaleX = pixelWidth / LOGICAL_WIDTH;
    const scaleY = pixelHeight / LOGICAL_HEIGHT;
    dom.ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  }

  /**
   * Binds DOM, pointer, keyboard, and window events once to avoid duplicate listeners.
   */
  function bindEvents() {
    if (listenersBound) {
      return;
    }
    listenersBound = true;

    global.addEventListener("resize", resizeCanvas);
    global.addEventListener("keydown", handleKeyDown);
    global.addEventListener("keyup", handleKeyUp);
    global.addEventListener("mousemove", handleCanvasPointerMove);
    global.addEventListener("mouseup", handleCanvasPointerUp);
    global.addEventListener("blur", handleCanvasPointerUp);
    global.addEventListener("pointerdown", unlockAudioFromGesture, { once: true, passive: true });
    global.addEventListener("keydown", unlockAudioFromGesture, { once: true, passive: true });
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    global.addEventListener("pagehide", shutdownGame);

    if (dom.uiOverlay) {
      dom.uiOverlay.addEventListener("click", handleOverlayClick);
      dom.uiOverlay.addEventListener("input", handleSettingsInput);
      dom.uiOverlay.addEventListener("change", handleSettingsInput);
    }

    if (dom.canvas) {
      dom.canvas.addEventListener("mousedown", handleCanvasPointerDown);
      dom.canvas.addEventListener("mouseleave", handleCanvasPointerLeave);
      dom.canvas.addEventListener("wheel", handleCanvasWheel, { passive: false });
    }
  }

  function toLogicalCanvasPoint(event) {
    if (!dom.canvas) {
      return null;
    }
    const rect = dom.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    return {
      x: ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    };
  }

  function syncCanvasCursor() {
    if (!dom.canvas) {
      return;
    }
    if (gameState.currentState !== GAME_STATES.GAMEPLAY) {
      dom.canvas.style.cursor = "default";
      return;
    }
    if (gameState.gameplay.draggedNodeId || inclinometer.isDragging) {
      dom.canvas.style.cursor = "grabbing";
    } else if (gameState.gameplay.hoveredNodeId || inclinometer.isHovered) {
      dom.canvas.style.cursor = "grab";
    } else {
      dom.canvas.style.cursor = "default";
    }
  }

  function getNodeById(nodeId) {
    if (!nodeId) {
      return null;
    }
    return gameState.gameplay.nodes.find((n) => n.id === nodeId) || null;
  }

  function getRailById(railId) {
    if (!railId) {
      return null;
    }
    return gameState.gameplay.rails.find((r) => r.id === railId) || null;
  }

  function clearRailDropStates() {
    gameState.gameplay.rails.forEach((rail) => {
      rail.dropState = null;
    });
  }

  function selectNode(nodeOrId) {
    const prevSelectedId = gameState.gameplay.selectedNodeId;
    const res = Nodes.selectNode(
      nodeOrId,
      gameState.gameplay.nodes,
      gameState.gameplay.rails
    );
    playerState.selectedNodeId = res.selectedNodeId;
    gameState.gameplay.selectedNodeId = res.selectedNodeId;
    if (res.selectedNode && res.selectedNodeId !== prevSelectedId) {
      playAudioSfx("playNodeSelect");
    }
    return res.selectedNode;
  }

  function selectNextNode() {
    const nodes = gameState.gameplay.nodes;
    if (!nodes.length) {
      return null;
    }
    const currentIdx = nodes.findIndex((n) => n.id === gameState.gameplay.selectedNodeId);
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % nodes.length : 0;
    return selectNode(nodes[nextIdx].id);
  }

  function showMoveWarning(message, durationSec) {
    gameState.gameplay.moveWarning = message || "";
    gameState.gameplay.moveWarningTimer = message ? Number(durationSec) || 2.8 : 0;
  }

  function validateNodeMove(nodeOrId, targetRailOrSpec, allNodes, options) {
    const node = typeof nodeOrId === "string" ? getNodeById(nodeOrId) : nodeOrId;
    return Nodes.validateNodeMove(
      node,
      targetRailOrSpec,
      allNodes || gameState.gameplay.nodes,
      {
        rails: gameState.gameplay.rails,
        ...(options || {}),
      }
    );
  }

  function showValidMoveFeedback(message, durationSec) {
    gameState.gameplay.moveFeedback = message || "";
    gameState.gameplay.moveFeedbackTimer = message ? Number(durationSec) || 1.6 : 0;
  }

  function applyMoveOutcome(result, node) {
    if (!result) {
      return result;
    }
    if (result.committed) {
      if (result.changedRail || result.movedAlongRail) {
        playerState.recordMove();
        scoringSystem.recordMove(false);
        gameState.gameplay.moves = playerState.moves;
        const railLabel =
          (result.validation && result.validation.railLabel) ||
          (node && (node.assignedRail || node.railId)) ||
          "RAIL";
        const chargeLabel = node && node.charge > 0 ? "TEAL (+)" : "GOLD (−)";
        showValidMoveFeedback(`VALID MOVE · ${chargeLabel} ASSIGNED TO ${railLabel}`, 1.6);
        playAudioSfx("playNodePlace");
      }
      showMoveWarning("", 0);
    } else if (result.rejected) {
      collisionManager.recordBlockedMove();
      showValidMoveFeedback("", 0);
      showMoveWarning(
        (result.validation && result.validation.warning) || "INVALID MOVE BLOCKED",
        3.0
      );
      playAudioSfx("playInvalidMove");
    }
    if (node && node.isSelected) {
      selectNode(node.id);
    }
    syncSceneToInclinometer();
    return result;
  }

  function moveNode(nodeOrId, target, options) {
    const node = typeof nodeOrId === "string" ? getNodeById(nodeOrId) : nodeOrId;
    const res = Nodes.moveNode(node, target, {
      rails: gameState.gameplay.rails,
      nodes: gameState.gameplay.nodes,
      ...(options || {}),
    });

    if (res.mode === "drag") {
      if (res.candidateRail && res.candidateRail.id !== node.originRailId && res.validation) {
        if (!res.validation.valid) {
          showMoveWarning(res.validation.warning, 0.5);
        } else if (gameState.gameplay.moveWarningTimer <= 0.6) {
          showMoveWarning("", 0);
        }
      } else if (gameState.gameplay.moveWarningTimer <= 0.6) {
        showMoveWarning("", 0);
      }
      syncGameplayControlsUI();
      return res;
    }

    return applyMoveOutcome(res, node);
  }

  function releaseNode(nodeOrId, options) {
    const node = typeof nodeOrId === "string" ? getNodeById(nodeOrId) : nodeOrId;
    gameState.gameplay.draggedNodeId = null;
    const res = Nodes.releaseNode(node, {
      rails: gameState.gameplay.rails,
      nodes: gameState.gameplay.nodes,
      ...(options || {}),
    });
    return applyMoveOutcome(res, node);
  }

  function animateNodeMovement(deltaTime) {
    Nodes.animateNodeMovement(
      gameState.gameplay.nodes,
      gameState.gameplay.rails,
      deltaTime,
      settings
    );
  }

  function moveNodeToRail(nodeOrId, targetRailOrId, targetT) {
    const node = typeof nodeOrId === "string" ? getNodeById(nodeOrId) : nodeOrId;
    const targetRail =
      typeof targetRailOrId === "string" ? getRailById(targetRailOrId) : targetRailOrId;
    return moveNode(node, targetRail, { targetT });
  }

  function renderIntroMetadata(cfg) {
    if (!cfg) {
      return;
    }
    if (dom.introKicker) {
      dom.introKicker.textContent = `${cfg.code} · ${(cfg.difficulty && cfg.difficulty.name ? cfg.difficulty.name : "EASY").toUpperCase()}`;
    }
    if (dom.introHeading) {
      dom.introHeading.textContent = cfg.name.toUpperCase();
    }
    if (dom.introSubtitle) {
      dom.introSubtitle.textContent = cfg.subtitle;
    }
    if (dom.introObjectives && Array.isArray(cfg.objectives) && cfg.objectives.length > 0) {
      dom.introObjectives.innerHTML = cfg.objectives
        .map((line) => `<li>${line}</li>`)
        .join("");
    }
  }

  function showLevelIntro(levelId) {
    const targetId = levelId != null ? Number(levelId) : gameState.gameplay.level;
    const cfg = levelManager.getLevelById(targetId) || gameState.gameplay.currentLevelConfig;
    gameState.gameplay.introActive = true;
    renderIntroMetadata(cfg);
    syncGameplayControlsUI();
  }

  function dismissLevelIntro() {
    if (!gameState.gameplay.introActive) {
      return;
    }
    gameState.gameplay.introActive = false;
    syncGameplayControlsUI();
  }

  function recordInclinometerAdjustment() {
    dismissLevelIntro();
    gameState.gameplay.inclinometerAdjustments += 1;
    syncGameplayControlsUI();
  }

  function handleCanvasPointerDown(event) {
    if (event.button !== 0 || gameState.currentState !== GAME_STATES.GAMEPLAY) {
      return;
    }
    if (
      levelCompletion.isCompleted ||
      gameState.gameplay.isGameOver ||
      gameState.gameplay.pendingConfirm
    ) {
      return;
    }
    const pt = toLogicalCanvasPoint(event);
    if (!pt) {
      return;
    }
    gameState.pointer.x = pt.x;
    gameState.pointer.y = pt.y;
    gameState.pointer.isInside = true;

    const hitNode = Nodes.findNodeAtPoint(gameState.gameplay.nodes, pt.x, pt.y, 10);
    if (hitNode && !hitNode.isLocked) {
      dismissLevelIntro();
      selectNode(hitNode.id);
      gameState.gameplay.draggedNodeId = hitNode.id;
      moveNode(hitNode, { x: pt.x, y: pt.y }, { immediate: true });
      syncCanvasCursor();
      return;
    }

    const onDial = Inclinometer.isPointOnInclinometer(inclinometer, pt.x, pt.y);
    const handledInclinometer = handleInclinometerInput({
      type: "pointerdown",
      x: pt.x,
      y: pt.y,
    });
    if (handledInclinometer) {
      if (onDial) {
        dismissLevelIntro();
        inclinometerDragStartDeg = inclinometer.targetAngleDeg;
      }
      syncCanvasCursor();
      return;
    }

    // Click on a rail while a node is selected to move it there
    const selectedNode = getNodeById(gameState.gameplay.selectedNodeId);
    if (selectedNode) {
      const railHit = Nodes.findNearestRailForPoint(gameState.gameplay.rails, pt.x, pt.y, 34);
      if (railHit) {
        dismissLevelIntro();
        moveNode(selectedNode, railHit.rail, { targetT: railHit.projection.t });
        syncCanvasCursor();
        return;
      }
    }

    selectNode(null);
    syncCanvasCursor();
  }

  function handleCanvasPointerMove(event) {
    const pt = toLogicalCanvasPoint(event);
    if (!pt) {
      return;
    }
    const inBounds =
      pt.x >= 0 && pt.x <= LOGICAL_WIDTH && pt.y >= 0 && pt.y <= LOGICAL_HEIGHT;

    const draggedNode = getNodeById(gameState.gameplay.draggedNodeId);
    if (inBounds || inclinometer.isDragging || draggedNode) {
      gameState.pointer.x = pt.x;
      gameState.pointer.y = pt.y;
      gameState.pointer.isInside = inBounds;
    }

    if (gameState.currentState === GAME_STATES.GAMEPLAY) {
      if (draggedNode) {
        moveNode(draggedNode, { x: pt.x, y: pt.y });
      } else {
        const hovered = Nodes.findNodeAtPoint(gameState.gameplay.nodes, pt.x, pt.y, 10);
        gameState.gameplay.hoveredNodeId = hovered ? hovered.id : null;
        gameState.gameplay.nodes.forEach((n) => {
          n.isHovered = Boolean(hovered && n.id === hovered.id);
        });
        handleInclinometerInput({ type: "pointermove", x: pt.x, y: pt.y });
      }
    }
    syncCanvasCursor();
  }

  function handleCanvasPointerUp() {
    const draggedNode = getNodeById(gameState.gameplay.draggedNodeId);
    if (draggedNode) {
      releaseNode(draggedNode);
    }

    if (inclinometerDragStartDeg !== null) {
      if (Math.abs(inclinometer.targetAngleDeg - inclinometerDragStartDeg) >= 0.5) {
        recordInclinometerAdjustment();
      }
      inclinometerDragStartDeg = null;
    }

    handleInclinometerInput({ type: "pointerup" });
    syncCanvasCursor();
  }

  function handleCanvasPointerLeave() {
    gameState.pointer.isInside = false;
    gameState.gameplay.hoveredNodeId = null;
    gameState.gameplay.nodes.forEach((n) => {
      n.isHovered = false;
    });
    if (!inclinometer.isDragging) {
      handleInclinometerInput({ type: "pointerleave" });
    }
    syncCanvasCursor();
  }

  function handleCanvasWheel(event) {
    if (
      gameState.currentState !== GAME_STATES.GAMEPLAY ||
      gameState.gameplay.pendingConfirm ||
      gameState.gameplay.isGameOver ||
      levelCompletion.isCompleted
    ) {
      return;
    }
    const handled = handleInclinometerInput({
      type: "wheel",
      deltaY: event.deltaY,
    });
    if (handled) {
      event.preventDefault();
    }
  }

  function syncAudioControlsUI() {
    const prefs = audioEngine
      ? audioEngine.getPreferences()
      : {
          masterVolume: settings.volume,
          musicVolume: 55,
          sfxVolume: 85,
          muted: !settings.audioEnabled,
        };

    if (dom.volumeInput) {
      dom.volumeInput.value = String(prefs.masterVolume);
    }
    if (dom.volumeValue) {
      dom.volumeValue.textContent = `${prefs.masterVolume}%`;
    }
    if (dom.musicVolumeInput) {
      dom.musicVolumeInput.value = String(prefs.musicVolume);
    }
    if (dom.musicVolumeValue) {
      dom.musicVolumeValue.textContent = `${prefs.musicVolume}%`;
    }
    if (dom.sfxVolumeInput) {
      dom.sfxVolumeInput.value = String(prefs.sfxVolume);
    }
    if (dom.sfxVolumeValue) {
      dom.sfxVolumeValue.textContent = `${prefs.sfxVolume}%`;
    }

    const muteLabel = prefs.muted ? "MUTED" : "SOUND ON";
    [dom.btnMute, dom.btnSettingsMute].forEach((btn) => {
      if (!btn) {
        return;
      }
      btn.textContent = muteLabel;
      btn.classList.toggle("is-muted", Boolean(prefs.muted));
      btn.setAttribute("aria-pressed", String(Boolean(prefs.muted)));
    });
  }

  function handleOverlayClick(event) {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) {
      return;
    }

    unlockAudioFromGesture();
    const action = actionEl.getAttribute("data-action");
    if (action === "toggle-mute") {
      if (audioEngine) {
        const nowMuted = audioEngine.toggleMute();
        settings.updateSetting("audioEnabled", !nowMuted);
        if (!nowMuted) {
          playAudioSfx("playButtonClick");
        }
      } else {
        settings.updateSetting("audioEnabled", !settings.audioEnabled);
      }
      syncAudioControlsUI();
      syncAudioPlaybackState();
      return;
    }

    playAudioSfx("playButtonClick");
    if (action === "navigate") {
      const targetScreen = actionEl.getAttribute("data-screen");
      gameState.gameplay.levelSelectNotice = "";
      gameState.gameplay.levelSelectNoticeWarning = false;
      if (targetScreen === GAME_STATES.GAMEPLAY) {
        const nextPlayable =
          playerState.unlockedLevelIds.find((id) => !playerState.completedLevelIds.includes(id)) || 1;
        startGameplay(nextPlayable, { showIntro: true });
      } else if (targetScreen && GAME_STATES[targetScreen]) {
        syncLevelSelectUI();
        setGameState(GAME_STATES[targetScreen]);
      }
      return;
    }

    if (action === "select-level") {
      const levelId = Number(actionEl.getAttribute("data-level-id")) || 1;
      if (!playerState.isLevelUnlocked(levelId)) {
        const prevCode = String(Math.max(1, levelId - 1)).padStart(2, "0");
        const targetCode = String(levelId).padStart(2, "0");
        gameState.gameplay.levelSelectNotice =
          `LEVEL ${targetCode} LOCKED · COMPLETE LEVEL ${prevCode} TO UNLOCK`;
        gameState.gameplay.levelSelectNoticeWarning = true;
        syncLevelSelectUI();
        actionEl.classList.remove("is-denied");
        void actionEl.offsetWidth;
        actionEl.classList.add("is-denied");
        return;
      }
      gameState.gameplay.levelSelectNotice = "";
      gameState.gameplay.levelSelectNoticeWarning = false;
      startGameplay(levelId, { showIntro: levelId <= 5 });
      return;
    }

    if (action === "dismiss-intro") {
      dismissLevelIntro();
      return;
    }

    if (action === "next-level") {
      gameState.gameplay.levelSelectNoticeWarning = false;
      if (gameState.gameplay.level === 1 && playerState.isLevelUnlocked(2)) {
        gameState.gameplay.levelSelectNotice = "";
        startGameplay(2, { showIntro: true });
      } else if (gameState.gameplay.level === 2 && playerState.isLevelUnlocked(3)) {
        gameState.gameplay.levelSelectNotice = "";
        startGameplay(3, { showIntro: true });
      } else if (gameState.gameplay.level === 3 && playerState.isLevelUnlocked(4)) {
        gameState.gameplay.levelSelectNotice = "";
        startGameplay(4, { showIntro: true });
      } else if (gameState.gameplay.level === 4 && playerState.isLevelUnlocked(5)) {
        gameState.gameplay.levelSelectNotice = "";
        startGameplay(5, { showIntro: true });
      } else {
        gameState.gameplay.levelSelectNotice =
          "GRAND AMPHITHEATER MASTERED · ALL 5 LEVELS COMPLETED";
        syncLevelSelectUI();
        setGameState(GAME_STATES.LEVEL_SELECT);
      }
      return;
    }

    if (action === "toggle-pause") {
      gameState.gameplay.pendingConfirm = null;
      togglePause();
    } else if (action === "resume-gameplay") {
      gameState.gameplay.pendingConfirm = null;
      resumeGameplay();
    } else if (action === "request-restart") {
      gameState.gameplay.pendingConfirm = "restart";
      syncGameplayControlsUI();
    } else if (action === "request-menu") {
      gameState.gameplay.pendingConfirm = "menu";
      syncGameplayControlsUI();
    } else if (action === "confirm-restart") {
      gameState.gameplay.pendingConfirm = null;
      restartGameplay();
    } else if (action === "confirm-menu") {
      gameState.gameplay.pendingConfirm = null;
      gameState.gameplay.levelSelectNotice = "";
      gameState.gameplay.levelSelectNoticeWarning = false;
      syncLevelSelectUI();
      setGameState(GAME_STATES.MENU);
    } else if (action === "cancel-confirm") {
      gameState.gameplay.pendingConfirm = null;
      syncGameplayControlsUI();
    } else if (action === "restart-gameplay") {
      gameState.gameplay.pendingConfirm = null;
      restartGameplay();
    }
  }

  function handleSettingsInput(event) {
    unlockAudioFromGesture();
    const target = event.target;
    const settingKey = target && target.getAttribute("data-setting");
    if (!settingKey) {
      return;
    }

    if (settingKey === "volume" || settingKey === "masterVolume") {
      const val = Number(target.value);
      settings.updateSetting("volume", val);
      if (audioEngine) {
        audioEngine.setMasterVolume(val);
      }
      syncAudioControlsUI();
      syncAudioPlaybackState();
    } else if (settingKey === "musicVolume") {
      if (audioEngine) {
        audioEngine.setMusicVolume(Number(target.value));
      }
      syncAudioControlsUI();
      syncAudioPlaybackState();
    } else if (settingKey === "sfxVolume") {
      if (audioEngine) {
        audioEngine.setSfxVolume(Number(target.value));
      }
      syncAudioControlsUI();
    } else if (settingKey === "showGuides") {
      settings.updateSetting("showGuides", target.checked);
    } else if (settingKey === "reducedMotion") {
      settings.updateSetting("reducedMotion", target.checked);
    }
  }

  function handleKeyDown(event) {
    const state = gameState.currentState;

    if (event.key === "Escape") {
      if (gameState.gameplay.pendingConfirm) {
        gameState.gameplay.pendingConfirm = null;
        syncGameplayControlsUI();
        return;
      }
      if (gameState.gameplay.isGameOver || levelCompletion.isCompleted) {
        return;
      }
      if (state === GAME_STATES.GAMEPLAY) {
        setGameState(GAME_STATES.PAUSED);
      } else if (state === GAME_STATES.PAUSED) {
        setGameState(GAME_STATES.GAMEPLAY);
      } else if (state !== GAME_STATES.MENU) {
        setGameState(GAME_STATES.MENU);
      }
      return;
    }

    if (gameState.gameplay.pendingConfirm) {
      return;
    }

    if (state === GAME_STATES.GAMEPLAY && !gameState.gameplay.isGameOver) {
      if (gameState.gameplay.introActive && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        dismissLevelIntro();
        return;
      }

      if (levelCompletion.isCompleted) {
        return;
      }

      if (event.key === "Tab") {
        event.preventDefault();
        dismissLevelIntro();
        selectNextNode();
        return;
      }

      if (/^[1-9]$/.test(event.key)) {
        const idx = Number(event.key) - 1;
        if (idx < gameState.gameplay.nodes.length) {
          dismissLevelIntro();
          selectNode(gameState.gameplay.nodes[idx].id);
          return;
        }
      }

      if (event.key === "q" || event.key === "Q" || event.key === "[" || event.key === "e" || event.key === "E" || event.key === "]") {
        const selected = getNodeById(gameState.gameplay.selectedNodeId) || gameState.gameplay.nodes[0];
        const rail = selected ? getRailById(selected.assignedRail || selected.railId) : null;
        if (selected && rail) {
          dismissLevelIntro();
          selectNode(selected.id);
          const step = event.key === "q" || event.key === "Q" || event.key === "[" ? -0.08 : 0.08;
          moveNode(selected, rail, { targetT: selected.t + step, strictPosition: true });
          return;
        }
      }

      if (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "w" || event.key === "W" || event.key === "s" || event.key === "S") {
        const selected = getNodeById(gameState.gameplay.selectedNodeId) || gameState.gameplay.nodes[0];
        if (selected && gameState.gameplay.rails.length > 0) {
          dismissLevelIntro();
          selectNode(selected.id);
          const dir = event.key === "ArrowUp" || event.key === "w" || event.key === "W" ? -1 : 1;
          const nextIdx = Math.max(
            0,
            Math.min(gameState.gameplay.rails.length - 1, (selected.railIndex || 0) + dir)
          );
          if (nextIdx !== selected.railIndex) {
            moveNode(selected, gameState.gameplay.rails[nextIdx], { targetT: selected.t });
          }
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
          }
          return;
        }
      }

      const handled = handleInclinometerInput({
        type: "keydown",
        key: event.key,
        repeat: event.repeat,
      });
      if (handled && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
      }
    }

    if (state === GAME_STATES.GAMEPLAY || state === GAME_STATES.PAUSED) {
      if (event.key === "p" || event.key === "P") {
        togglePause();
      } else if (event.key === "r" || event.key === "R") {
        restartGameplay();
      }
    }
  }

  function handleKeyUp(event) {
    handleInclinometerInput({
      type: "keyup",
      key: event.key,
    });
  }

  /**
   * Transitions cleanly between MENU, LEVEL_SELECT, HOW_TO_PLAY, SETTINGS, GAMEPLAY, and PAUSED.
   */
  function setGameState(nextState) {
    if (!GAME_STATES[nextState] || nextState === gameState.currentState) {
      return;
    }

    const prevElementId = SCREEN_ELEMENT_IDS[gameState.currentState];
    const nextElementId = SCREEN_ELEMENT_IDS[nextState];

    gameState.previousState = gameState.currentState;
    gameState.currentState = nextState;

    if (prevElementId !== nextElementId) {
      const prevEl = document.getElementById(prevElementId);
      const nextEl = document.getElementById(nextElementId);

      if (prevEl) {
        prevEl.classList.remove("is-active");
        prevEl.hidden = true;
      }

      if (nextEl) {
        nextEl.hidden = false;
        void nextEl.offsetWidth;
        nextEl.classList.add("is-active");
      }
    }

    if (nextState !== GAME_STATES.GAMEPLAY) {
      inclinometer.heldKeys.left = false;
      inclinometer.heldKeys.right = false;
      inclinometer.isDragging = false;
      inclinometer.isHovered = false;
      const draggedNode = getNodeById(gameState.gameplay.draggedNodeId);
      if (draggedNode) {
        draggedNode.isDragging = false;
        draggedNode.t = draggedNode.originT;
        draggedNode.movementState = Config.NODE_MOVEMENT_STATES.IDLE;
      }
      gameState.gameplay.draggedNodeId = null;
      selectNode(null);
      clearRailDropStates();
    }

    syncGameplayControlsUI();
    syncAudioPlaybackState();
    syncCanvasCursor();
  }

  function syncLevelSelectUI() {
    const progress = playerState.getProgressSummary();
    if (dom.menuProgressBadge) {
      dom.menuProgressBadge.textContent =
        progress.completedCount === progress.totalLevels
          ? `GRAND AMPHITHEATER MASTERED · ${progress.completedCount}/${progress.totalLevels} · BEST ${progress.totalBestScore}`
          : progress.completedCount > 0
            ? `CAMPAIGN ${progress.completedCount}/${progress.totalLevels} CLEARED · ${progress.percent}%`
            : `CAMPAIGN ${progress.completedCount}/${progress.totalLevels} · READY TO PERFORM`;
    }
    if (dom.levelProgressCount) {
      dom.levelProgressCount.textContent =
        `${progress.completedCount} / ${progress.totalLevels} COMPLETED`;
    }
    if (dom.levelProgressPercent) {
      dom.levelProgressPercent.textContent = `${progress.percent}% PROGRESS`;
    }
    if (dom.levelProgressFill) {
      dom.levelProgressFill.style.width = `${progress.percent}%`;
    }
    if (dom.levelTotalBestScore) {
      dom.levelTotalBestScore.textContent = `TOTAL BEST ${progress.totalBestScore}`;
    }

    if (dom.levelSelectNotice) {
      const notice = gameState.gameplay.levelSelectNotice || "";
      dom.levelSelectNotice.hidden = !notice;
      dom.levelSelectNotice.classList.toggle(
        "is-warning",
        Boolean(gameState.gameplay.levelSelectNoticeWarning)
      );
      if (notice) {
        dom.levelSelectNotice.textContent = notice;
      }
    }
    if (!dom.levelSelectGrid) {
      return;
    }
    const configuredLevels = levelManager.getAllLevels();
    const slots = dom.levelSelectGrid.querySelectorAll(".level-slot");
    slots.forEach((slot, idx) => {
      const lvl = configuredLevels[idx];
      if (!lvl) {
        return;
      }
      const isUnlocked = playerState.isLevelUnlocked(lvl.id);
      const isDone = playerState.isLevelCompleted(lvl.id);
      const bestScore = playerState.getBestScore(lvl.id);
      const bestStars = playerState.getBestStars(lvl.id);
      const paddedId = String(lvl.id).padStart(2, "0");

      slot.setAttribute("data-level-id", String(lvl.id));
      slot.setAttribute("aria-disabled", String(!isUnlocked));
      slot.classList.toggle("is-unlocked", isUnlocked);
      slot.classList.toggle("is-completed", isDone);
      slot.classList.toggle("is-locked", !isUnlocked);
      if (isUnlocked) {
        slot.classList.remove("is-denied");
      }

      const indexEl = slot.querySelector(".level-index");
      const statePillEl = slot.querySelector(".level-state-pill");
      const nameEl = slot.querySelector(".level-name");
      const difficultyEl = slot.querySelector(".level-difficulty");
      const bestScoreEl = slot.querySelector(".level-best-score");
      const starsEl = slot.querySelector(".level-stars");
      const statusEl = slot.querySelector(".level-status");

      if (indexEl) {
        indexEl.textContent = paddedId;
      }
      if (statePillEl) {
        statePillEl.textContent = isDone ? "COMPLETED" : isUnlocked ? "UNLOCKED" : "LOCKED";
      }
      if (nameEl) {
        nameEl.textContent = `${paddedId} — ${lvl.name.toUpperCase()}`;
      }
      if (difficultyEl) {
        difficultyEl.textContent = lvl.difficulty.name;
      }
      if (bestScoreEl) {
        bestScoreEl.textContent = bestScore > 0 ? `BEST ${bestScore}` : "BEST —";
      }
      if (starsEl) {
        starsEl.textContent = bestStars > 0
          ? "★".repeat(bestStars) + "☆".repeat(3 - bestStars)
          : "☆☆☆";
      }
      if (statusEl) {
        statusEl.textContent = isDone
          ? "REPLAY AVAILABLE"
          : isUnlocked
            ? "READY TO PLAY"
            : `COMPLETE ${String(Math.max(1, lvl.id - 1)).padStart(2, "0")} TO UNLOCK`;
      }
    });
  }

  function applyStatusToneClass(element, status) {
    if (!element) {
      return;
    }
    element.classList.remove(
      "hud-stat-value--teal",
      "hud-stat-value--gold",
      "hud-stat-value--danger"
    );
    if (status === "OVERLOADED" || status === "OVERLOAD") {
      element.classList.add("hud-stat-value--danger");
    } else if (status === "CAUTION" || status === "HIGH") {
      element.classList.add("hud-stat-value--gold");
    } else {
      element.classList.add("hud-stat-value--teal");
    }
  }

  function applyMiniBarTone(barEl, percent, statusOrTone) {
    if (!barEl) {
      return;
    }
    const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
    barEl.style.width = `${clamped}%`;
    barEl.classList.remove("is-teal", "is-gold", "is-danger");
    if (statusOrTone === "OVERLOADED" || statusOrTone === "OVERLOAD" || statusOrTone === "danger") {
      barEl.classList.add("is-danger");
    } else if (statusOrTone === "CAUTION" || statusOrTone === "HIGH" || statusOrTone === "gold") {
      barEl.classList.add("is-gold");
    } else {
      barEl.classList.add("is-teal");
    }
  }

  function computeLiveScore() {
    if (levelCompletion.isCompleted) {
      return Number(levelCompletion.finalScore || gameState.gameplay.score) || 0;
    }
    const bal = Math.max(0, Math.min(100, Number(gameState.gameplay.balance) || 0));
    const basePart = Math.round((scoringSystem.baseScore || 0) * 0.25);
    const balPart = Math.round((Config.SCORING_CONFIG.maxBalanceBonus * bal) / 100);
    const rhythmPart = Number(scoringSystem.rhythmBonus) || 0;
    const penalty = Number(scoringSystem.penaltyPoints) || 0;
    return Math.max(0, basePart + balPart + rhythmPart - penalty);
  }

  function triggerGameOver(reason) {
    if (gameState.gameplay.isGameOver || levelCompletion.isCompleted) {
      return false;
    }
    const msg =
      reason || "Sustained rail overload collapsed the acoustic switchback bridge.";
    gameState.gameplay.isGameOver = true;
    gameState.gameplay.gameOverReason = msg;
    gameState.gameplay.pendingConfirm = null;
    levelCompletion.markFailed(msg);
    Rhythm.audioPlaceholders.playPercussionCue(
      "failure",
      settings,
      gameState.gameplay.stageTime
    );
    syncGameplayControlsUI();
    return true;
  }

  function syncGameplayControlsUI() {
    const isPaused = gameState.currentState === GAME_STATES.PAUSED;
    const isOverloaded = Boolean(gameState.gameplay.isOverloaded);
    const pendingConfirm = gameState.gameplay.pendingConfirm;
    const isGameOver = Boolean(gameState.gameplay.isGameOver);
    const progress = playerState.getProgressSummary();

    if (dom.pauseOverlay) {
      dom.pauseOverlay.hidden = !isPaused || Boolean(pendingConfirm) || isGameOver;
    }
    syncAudioPlaybackState();
    if (dom.confirmRestartOverlay) {
      dom.confirmRestartOverlay.hidden = pendingConfirm !== "restart";
    }
    if (dom.confirmMenuOverlay) {
      dom.confirmMenuOverlay.hidden = pendingConfirm !== "menu";
    }
    if (dom.gameOverOverlay) {
      const showGameOver = isGameOver && !isPaused && !pendingConfirm;
      dom.gameOverOverlay.hidden = !showGameOver;
      if (showGameOver) {
        if (dom.gameOverReason) {
          dom.gameOverReason.textContent = gameState.gameplay.gameOverReason;
        }
        if (dom.gameOverBalance) {
          dom.gameOverBalance.textContent = `${gameState.gameplay.balance}%`;
        }
        if (dom.gameOverStability) {
          dom.gameOverStability.textContent = `${gameState.gameplay.stabilityPercent}%`;
        }
        if (dom.gameOverMoves) {
          dom.gameOverMoves.textContent = String(gameState.gameplay.moves);
        }
        if (dom.gameOverAccuracy) {
          dom.gameOverAccuracy.textContent = `${gameState.gameplay.rhythmAccuracy}%`;
        }
      }
    }

    if (dom.btnPause) {
      dom.btnPause.textContent = isPaused ? "RESUME" : "PAUSE";
      dom.btnPause.classList.toggle("is-paused", isPaused);
    }

    if (dom.hudLevel) {
      setDomText(
        dom.hudLevel,
        `${gameState.gameplay.levelCode} · ${gameState.gameplay.levelName.toUpperCase()}`
      );
    }
    if (dom.hudProgressValue) {
      setDomText(dom.hudProgressValue, `${progress.completedCount}/${progress.totalLevels}`);
    }
    if (dom.hudProgressFill) {
      setDomWidth(dom.hudProgressFill, progress.percent);
    }
    if (dom.hudScore) {
      const targetLive = computeLiveScore();
      gameState.gameplay.liveScore = targetLive;
      const shownScore = Math.round(
        Number(gameState.gameplay.displayScore != null ? gameState.gameplay.displayScore : targetLive) || 0
      );
      setDomText(dom.hudScore, shownScore);
      dom.hudScore.classList.toggle("is-updating", gameState.gameplay.scorePulseTimer > 0);
    }
    if (dom.hudBalance) {
      const balTone = isOverloaded
        ? "OVERLOADED"
        : gameState.gameplay.balance < 75
          ? "CAUTION"
          : "STABLE";
      setDomText(dom.hudBalance, `${gameState.gameplay.balance}%`);
      applyStatusToneClass(dom.hudBalance, balTone);
      applyMiniBarTone(dom.hudBalanceBar, gameState.gameplay.balance, balTone);
    }
    if (dom.hudLoad) {
      setDomText(
        dom.hudLoad,
        `${gameState.gameplay.loadStatus} ${gameState.gameplay.totalCurrentLoad.toFixed(1)}/${gameState.gameplay.totalMaxSafeLoad.toFixed(1)}`
      );
      applyStatusToneClass(dom.hudLoad, gameState.gameplay.loadStatus);
    }
    if (dom.hudStability) {
      setDomText(
        dom.hudStability,
        `${gameState.gameplay.stabilityStatus} ${gameState.gameplay.stabilityPercent}%`
      );
      applyStatusToneClass(dom.hudStability, gameState.gameplay.stabilityStatus);
      applyMiniBarTone(
        dom.hudStabilityBar,
        gameState.gameplay.stabilityPercent,
        gameState.gameplay.stabilityStatus
      );
    }
    if (dom.hudNodes) {
      const nodes = gameState.gameplay.nodes || [];
      const posCount = nodes.filter((n) => n.charge > 0).length;
      const negCount = nodes.length - posCount;
      setDomText(dom.hudNodes, `${nodes.length} (${posCount}+/${negCount}−)`);
      applyStatusToneClass(
        dom.hudNodes,
        gameState.gameplay.hasChargeConflict ? "OVERLOADED" : "STABLE"
      );
    }
    if (dom.hudMoves) {
      setDomText(dom.hudMoves, gameState.gameplay.moves);
    }
    if (dom.hudRhythm) {
      if (isPaused) {
        setDomText(dom.hudRhythm, "PAUSED");
      } else if (!rhythmState.enabled) {
        setDomText(dom.hudRhythm, "FREE 100%");
        applyStatusToneClass(dom.hudRhythm, "STABLE");
        applyMiniBarTone(dom.hudRhythmBar, 100, "STABLE");
      } else {
        const acc = Rhythm.calculateRhythmAccuracy(rhythmState);
        const rhythmTone =
          rhythmState.feedbackType === "failure" || acc.accuracyPercent < 60
            ? "OVERLOADED"
            : rhythmState.inTimingWindow
              ? "STABLE"
              : "CAUTION";
        setDomText(dom.hudRhythm, `${rhythmState.inTimingWindow ? "OPEN" : acc.grade} ${acc.accuracyPercent}%`);
        applyStatusToneClass(dom.hudRhythm, rhythmTone);
        applyMiniBarTone(dom.hudRhythmBar, acc.accuracyPercent, rhythmTone);
      }
    }
    if (dom.hudAngle) {
      const ang = Number(inclinometer.currentAngleDeg) || 0;
      const sign = ang > 0.05 ? "+" : "";
      setDomText(dom.hudAngle, `${sign}${ang.toFixed(1)}°`);
      applyStatusToneClass(
        dom.hudAngle,
        isOverloaded || Math.abs(ang) >= 18
          ? "OVERLOADED"
          : Math.abs(ang) >= 10
            ? "CAUTION"
            : "STABLE"
      );
    }
    if (dom.hudStagePill) {
      setDomText(
        dom.hudStagePill,
        `${gameState.gameplay.levelCode} · ${gameState.gameplay.levelName.toUpperCase()}`
      );
    }
    if (dom.overloadWarning) {
      dom.overloadWarning.hidden = !isOverloaded;
      if (dom.overloadWarningText && gameState.gameplay.overloadWarning) {
        const remain = Math.max(
          0,
          (gameState.gameplay.overloadFailLimitSec || 6.0) -
            (gameState.gameplay.overloadFailTimer || 0)
        );
        dom.overloadWarningText.textContent =
          isOverloaded && !gameState.gameplay.introActive && !isGameOver
            ? `${gameState.gameplay.overloadWarning} · ${remain.toFixed(1)}s`
            : gameState.gameplay.overloadWarning;
      }
    }
    if (dom.chargeConflictWarning) {
      const activeConflictText =
        gameState.gameplay.moveWarning || gameState.gameplay.chargeConflictWarning;
      const showConflictBanner = Boolean(activeConflictText);
      dom.chargeConflictWarning.hidden = !showConflictBanner;
      if (dom.chargeConflictWarningText && activeConflictText) {
        dom.chargeConflictWarningText.textContent = activeConflictText;
      }
    }
    if (dom.rhythmWarning) {
      const showRhythmWarning = Boolean(gameState.gameplay.rhythmWarning);
      dom.rhythmWarning.hidden = !showRhythmWarning;
      dom.rhythmWarning.classList.toggle("is-rejected", Boolean(gameState.gameplay.rhythmRejected));
      if (dom.rhythmWarningText && gameState.gameplay.rhythmWarning) {
        dom.rhythmWarningText.textContent = gameState.gameplay.rhythmWarning;
      }
    }
    if (dom.moveFeedback) {
      const showMoveFb =
        Boolean(gameState.gameplay.moveFeedback) && !gameState.gameplay.hasChargeConflict && !gameState.gameplay.moveWarning;
      dom.moveFeedback.hidden = !showMoveFb;
      if (dom.moveFeedbackText && gameState.gameplay.moveFeedback) {
        dom.moveFeedbackText.textContent = gameState.gameplay.moveFeedback;
      }
    }

    const target = gameState.gameplay.targetBalance || {};
    const minBalance = (target.targetPercent || 100) - (target.tolerancePercent || 10);
    const minPerRail = Number(target.minPerRailBalance) || 0;
    const minStability = Number(target.minStabilityPercent) || 0;
    const minAccuracy = Number(target.minRhythmAccuracy) || 0;
    const reqMoves = Number(target.requiredNodeMoves) || 0;
    const reqTilts = Number(target.requiredInclinometerAdjustments) || 0;
    const reqHold = Number(levelCompletion.requiredHoldSec) || 1.5;
    const holdSec = Math.min(reqHold, Number(levelCompletion.balanceHoldElapsed) || 0);
    const chargesOk = !gameState.gameplay.hasChargeConflict && !isOverloaded;
    const allRailsOk =
      !minPerRail ||
      gameState.gameplay.rails.every((r) => (Number(r.balancePercent) || 0) >= minPerRail);
    const balanceOk = gameState.gameplay.balance >= minBalance && allRailsOk;
    const stabilityOk =
      !minStability || gameState.gameplay.stabilityPercent >= minStability;
    const accuracyOk =
      !minAccuracy || gameState.gameplay.rhythmAccuracy >= minAccuracy;
    const movesOk = gameState.gameplay.moves >= reqMoves;
    const tiltsOk = gameState.gameplay.inclinometerAdjustments >= reqTilts;

    if (dom.liveBalanceFill) {
      dom.liveBalanceFill.style.width = `${Math.max(0, Math.min(100, gameState.gameplay.balance))}%`;
      dom.liveBalanceFill.classList.toggle("is-balanced", balanceOk && chargesOk);
      dom.liveBalanceFill.classList.toggle("is-danger", !chargesOk || gameState.gameplay.balance < 60);
    }
    if (dom.liveBalanceLabel) {
      dom.liveBalanceLabel.textContent = `${gameState.gameplay.balance}% / ${minBalance}%`;
    }
    if (dom.finalChallengeBadge) {
      dom.finalChallengeBadge.hidden = gameState.gameplay.level !== 5;
    }
    if (dom.objCharges) {
      dom.objCharges.textContent = gameState.gameplay.hasChargeConflict
        ? "FIX CONFLICT"
        : isOverloaded
          ? "OVERLOADED"
          : "CHARGES VALID";
      dom.objCharges.classList.toggle("is-done", chargesOk);
      dom.objCharges.classList.toggle("is-alert", !chargesOk);
    }
    if (dom.objBalance) {
      dom.objBalance.textContent = minPerRail
        ? `ALL RAILS ≥${minBalance}%`
        : `BALANCE ≥${minBalance}%`;
      dom.objBalance.classList.toggle("is-done", balanceOk && movesOk);
      dom.objBalance.classList.toggle("is-alert", isOverloaded);
    }
    if (dom.objStability) {
      dom.objStability.hidden = !minStability;
      if (minStability) {
        dom.objStability.textContent = `STABILITY ≥${minStability}%`;
        dom.objStability.classList.toggle("is-done", stabilityOk && !isOverloaded);
        dom.objStability.classList.toggle("is-alert", !stabilityOk || isOverloaded);
      }
    }
    if (dom.objAccuracy) {
      dom.objAccuracy.hidden = !minAccuracy;
      if (minAccuracy) {
        dom.objAccuracy.textContent = `ACCURACY ≥${minAccuracy}%`;
        dom.objAccuracy.classList.toggle("is-done", accuracyOk);
        dom.objAccuracy.classList.toggle("is-alert", !accuracyOk);
      }
    }
    if (dom.objMoves) {
      dom.objMoves.hidden = reqMoves <= 0;
      if (reqMoves > 0) {
        const shownMoves = Math.min(reqMoves, gameState.gameplay.moves);
        dom.objMoves.textContent = `MOVES ${shownMoves}/${reqMoves}`;
        dom.objMoves.classList.toggle("is-done", movesOk);
      }
    }
    if (dom.objTilts) {
      const shownTilts = Math.min(reqTilts, gameState.gameplay.inclinometerAdjustments);
      dom.objTilts.textContent = reqTilts > 0 ? `TILTS ${shownTilts}/${reqTilts}` : `TILTS ${gameState.gameplay.inclinometerAdjustments}`;
      dom.objTilts.classList.toggle("is-done", tiltsOk);
    }
    if (dom.objHold) {
      dom.objHold.textContent = levelCompletion.isCompleted
        ? "EQUILIBRIUM HELD"
        : `HOLD ${holdSec.toFixed(1)}/${reqHold.toFixed(1)}s`;
      dom.objHold.classList.toggle("is-done", levelCompletion.isCompleted || holdSec >= reqHold);
    }

    if (dom.levelIntroOverlay) {
      dom.levelIntroOverlay.hidden =
        !gameState.gameplay.introActive || isPaused || levelCompletion.isCompleted;
    }

    if (dom.levelCompleteOverlay) {
      const showComplete = Boolean(levelCompletion.isCompleted) && !isPaused;
      const isGrandFinale = gameState.gameplay.level === 5;
      dom.levelCompleteOverlay.hidden = !showComplete;
      dom.levelCompleteOverlay.classList.toggle("is-grand-finale", showComplete && isGrandFinale);
      if (showComplete) {
        if (dom.completeKicker) {
          dom.completeKicker.textContent = isGrandFinale
            ? "FINAL SYMPHONY COMPLETE"
            : "HARMONIC EQUILIBRIUM ACHIEVED";
        }
        if (dom.completeHeading) {
          dom.completeHeading.textContent = isGrandFinale
            ? "GRAND AMPHITHEATER MASTERED"
            : "LEVEL COMPLETED";
        }
        if (dom.completeSubtitle) {
          dom.completeSubtitle.textContent =
            `${gameState.gameplay.levelCode} — ${gameState.gameplay.levelName.toUpperCase()}`;
        }
        if (dom.completeStars) {
          const stars = Math.max(1, Math.min(3, levelCompletion.stars || 1));
          dom.completeStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
        }
        if (dom.completeBalance) {
          dom.completeBalance.textContent = `${gameState.gameplay.balance}%`;
        }
        if (dom.completeMovesLabel) {
          dom.completeMovesLabel.textContent = isGrandFinale ? "TOTAL MOVES" : "MOVES";
        }
        if (dom.completeMoves) {
          dom.completeMoves.textContent = String(
            isGrandFinale
              ? playerState.totalMoves || gameState.gameplay.moves
              : gameState.gameplay.moves
          );
        }
        if (dom.completeAccuracy) {
          dom.completeAccuracy.textContent = `${gameState.gameplay.rhythmAccuracy}%`;
        }
        if (dom.completeScoreLabel) {
          dom.completeScoreLabel.textContent = isGrandFinale ? "FINAL SCORE" : "SCORE";
        }
        if (dom.completeScore) {
          dom.completeScore.textContent = String(
            levelCompletion.finalScore || gameState.gameplay.score
          );
        }
        if (dom.nextLevelLabel) {
          dom.nextLevelLabel.textContent = isGrandFinale ? "GAME COMPLETED" : "NEXT LEVEL";
        }
      }
    }
  }

  /**
   * Loads a configured level from LevelManager into gameplay, player, collision, scoring, and completion state.
   */
  function loadLevel(levelId, options) {
    const opts = options || {};
    const targetId = levelId != null ? Number(levelId) : playerState.currentLevelId || 1;
    const validId = levelManager.setCurrentLevel(targetId) ? targetId : 1;
    if (validId !== targetId) {
      levelManager.setCurrentLevel(1);
    }

    const runtime = levelManager.buildLevelRuntimeData(validId);

    playerState.beginLevel(runtime.levelId);
    collisionManager.reset();
    scoringSystem.reset(runtime.config);
    levelCompletion.reset(runtime.config);
    levelCompletion.beginLevel();

    collisionManager.updateSnapshot(runtime.rails, runtime.nodes, 0);
    Rhythm.resetRhythmState(rhythmState, runtime.dampenerTiming);
    Rhythm.updateDampener(rhythmState, runtime.rails, 0);

    inclinometerDragStartDeg = null;
    gameState.gameplay.level = runtime.levelId;
    gameState.gameplay.levelCode = runtime.levelCode;
    gameState.gameplay.levelLabel = runtime.levelCode;
    gameState.gameplay.levelName = runtime.levelName;
    gameState.gameplay.currentLevelConfig = runtime.config;
    gameState.gameplay.difficulty = runtime.difficulty;
    gameState.gameplay.dampenerTiming = runtime.dampenerTiming;
    gameState.gameplay.targetBalance = runtime.targetBalance;
    gameState.gameplay.totalLoad = runtime.totalLoad;
    gameState.gameplay.balance = runtime.targetBalance.targetPercent;
    gameState.gameplay.moves = playerState.moves;
    gameState.gameplay.inclinometerAdjustments = 0;
    gameState.gameplay.requiredInclinometerAdjustments =
      Number(runtime.targetBalance.requiredInclinometerAdjustments) || 0;
    gameState.gameplay.requiredNodeMoves =
      Number(runtime.targetBalance.requiredNodeMoves) || 0;
    gameState.gameplay.introActive = Boolean(opts.showIntro);
    gameState.gameplay.completionSuccessTimer = 0;
    gameState.gameplay.victoryCelebrationTime = 0;
    gameState.gameplay.overloadFailTimer = 0;
    gameState.gameplay.isGameOver = false;
    gameState.gameplay.gameOverReason = "";
    gameState.gameplay.pendingConfirm = null;
    gameState.gameplay.score = scoringSystem.currentScore;
    gameState.gameplay.liveScore = computeLiveScore();
    gameState.gameplay.displayScore = gameState.gameplay.liveScore;
    gameState.gameplay.scorePulseTimer = 0;
    gameState.gameplay.rhythmStatus = runtime.dampenerTiming.enabled ? "ARMED" : "FREE";
    gameState.gameplay.rhythmAccuracy = 100;
    gameState.gameplay.rhythmWarning = "";
    gameState.gameplay.rhythmWarningTimer = 0;
    gameState.gameplay.rhythmRejected = false;
    gameState.gameplay.draggedNodeId = null;
    gameState.gameplay.selectedNodeId = null;
    gameState.gameplay.hoveredNodeId = null;
    gameState.gameplay.moveWarning = "";
    gameState.gameplay.moveWarningTimer = 0;
    gameState.gameplay.moveFeedback = "";
    gameState.gameplay.moveFeedbackTimer = 0;
    gameState.gameplay.stageTime = 0;
    gameState.gameplay.rails = runtime.rails;
    gameState.gameplay.nodes = runtime.nodes;

    if (opts.showIntro) {
      renderIntroMetadata(runtime.config);
    }

    resetInclinometer();
    gameState.gameplay.liveScore = computeLiveScore();
    gameState.gameplay.displayScore = gameState.gameplay.liveScore;
    syncGameplayControlsUI();
    syncCanvasCursor();
    return runtime;
  }

  /**
   * Initializes/resets rails, nodes, and architectural state for the active level.
   */
  function initializeGameplay(levelId, options) {
    return loadLevel(levelId, options);
  }

  function startGameplay(levelId, options) {
    const requestedId = Number(levelId) || 1;
    const opts = options || {};
    if (!opts.force && !playerState.isLevelUnlocked(requestedId)) {
      const prevCode = String(Math.max(1, requestedId - 1)).padStart(2, "0");
      const targetCode = String(requestedId).padStart(2, "0");
      gameState.gameplay.levelSelectNotice =
        `LEVEL ${targetCode} LOCKED · COMPLETE LEVEL ${prevCode} TO UNLOCK`;
      gameState.gameplay.levelSelectNoticeWarning = true;
      syncLevelSelectUI();
      return false;
    }
    initializeGameplay(requestedId, opts);
    setGameState(GAME_STATES.GAMEPLAY);
    return true;
  }

  function togglePause() {
    if (gameState.currentState === GAME_STATES.GAMEPLAY) {
      setGameState(GAME_STATES.PAUSED);
    } else if (gameState.currentState === GAME_STATES.PAUSED) {
      setGameState(GAME_STATES.GAMEPLAY);
    }
  }

  function resumeGameplay() {
    if (gameState.currentState === GAME_STATES.PAUSED) {
      setGameState(GAME_STATES.GAMEPLAY);
    }
  }

  function restartGameplay() {
    initializeGameplay(gameState.gameplay.level, { showIntro: false });
    setGameState(GAME_STATES.GAMEPLAY);
  }

  function calculateLoadDistribution(rails, nodes, inclino) {
    return Balancing.calculateLoadDistribution(
      rails || gameState.gameplay.rails,
      nodes || gameState.gameplay.nodes,
      inclino || inclinometer
    );
  }

  function checkOverload(rails) {
    return Balancing.checkOverload(rails || gameState.gameplay.rails);
  }

  function calculateStability(rails, balancePercent, overloadInfo) {
    return Balancing.calculateStability(
      rails || gameState.gameplay.rails,
      balancePercent != null ? balancePercent : gameState.gameplay.balance,
      overloadInfo
    );
  }

  function updateRailBalance(rails, nodes, inclino) {
    const snapshot = Balancing.updateRailBalance(
      rails || gameState.gameplay.rails,
      nodes || gameState.gameplay.nodes,
      inclino || inclinometer
    );

    const collisionSnap = collisionManager.updateSnapshot(
      rails || gameState.gameplay.rails,
      nodes || gameState.gameplay.nodes,
      gameState.gameplay.stageTime
    );

    const wasOverloaded = Boolean(gameState.gameplay.isOverloaded);
    gameState.gameplay.balance = snapshot.balancePercent;
    gameState.gameplay.totalCurrentLoad = snapshot.totalCurrentLoad;
    gameState.gameplay.totalMaxSafeLoad = snapshot.totalMaxSafeLoad;
    gameState.gameplay.loadStatus = snapshot.loadStatus;
    gameState.gameplay.stabilityPercent = snapshot.stabilityPercent;
    gameState.gameplay.stabilityStatus = snapshot.stabilityStatus;
    gameState.gameplay.isOverloaded = snapshot.isOverloaded;
    if (!wasOverloaded && snapshot.isOverloaded) {
      playAudioSfx("playOverloadWarning");
    }
    gameState.gameplay.hasChargeConflict = Boolean(collisionSnap.hasChargeConflict);
    gameState.gameplay.chargeConflictWarning = collisionSnap.conflictWarning || "";
    gameState.gameplay.affectedRailIds = collisionSnap.affectedRailIds || [];
    gameState.gameplay.canCompleteLevel =
      snapshot.canCompleteLevel && !collisionSnap.hasChargeConflict;
    gameState.gameplay.overloadWarning = snapshot.overload.warningMessage;

    const lockReason = collisionSnap.hasChargeConflict
      ? collisionSnap.conflictWarning
      : snapshot.overload.warningMessage;
    levelCompletion.setCompletionLock(
      snapshot.isOverloaded || collisionSnap.hasChargeConflict,
      lockReason
    );

    return snapshot;
  }

  /**
   * Synchronizes switchback rail inclinations, node placements, collision state, and load balance.
   */
  function syncSceneToInclinometer() {
    const rails = gameState.gameplay.rails;
    const nodes = gameState.gameplay.nodes;
    const railTiltDelta =
      inclinometer.currentAngleRad * Config.INCLINOMETER_CONFIG.railTiltScale;

    const railById = {};
    rails.forEach((rail) => {
      Rails.applyRailInclination(rail, railTiltDelta);
      railById[rail.id] = rail;
    });

    Nodes.syncRailNodeAssignments(rails, nodes);

    nodes.forEach((node) => {
      if (node.movementState === Config.NODE_MOVEMENT_STATES.DRAGGING || node.isDragging) {
        return;
      }
      const rail = railById[node.assignedRail || node.railId];
      if (!rail) {
        return;
      }
      const pos = Nodes.computeNodePositionOnRail(rail, node.t, node.radius);
      node.x = pos.x;
      node.y = pos.y;
      node.targetX = pos.x;
      node.targetY = pos.y;
      node.anchorX = pos.anchorX;
      node.anchorY = pos.anchorY;
    });

    gameState.gameplay.pitchAngleDeg = inclinometer.currentAngleDeg;
    updateRailBalance(rails, nodes, inclinometer);
    syncGameplayControlsUI();
  }

  function showRhythmWarning(message, isRejected, durationSec) {
    gameState.gameplay.rhythmWarning = message || "";
    gameState.gameplay.rhythmRejected = Boolean(isRejected);
    gameState.gameplay.rhythmWarningTimer = message ? Number(durationSec) || 2.0 : 0;
  }

  function updateRhythm(deltaTime) {
    const wasInWindow = rhythmState.inTimingWindow;
    Rhythm.updateRhythm(rhythmState, deltaTime, settings);
    if (
      gameState.currentState === GAME_STATES.GAMEPLAY &&
      !gameState.gameplay.introActive &&
      rhythmState.enabled &&
      !wasInWindow &&
      rhythmState.inTimingWindow
    ) {
      playAudioSfx("playDampenerPulse");
    }
    const acc = Rhythm.calculateRhythmAccuracy(rhythmState);
    gameState.gameplay.rhythmAccuracy = acc.accuracyPercent;
    gameState.gameplay.rhythmStatus = !rhythmState.enabled
      ? "FREE"
      : rhythmState.inTimingWindow
        ? "OPEN"
        : acc.grade;
    return rhythmState;
  }

  function updateDampener(deltaTime) {
    return Rhythm.updateDampener(rhythmState, gameState.gameplay.rails, deltaTime);
  }

  function checkTimingWindow(options) {
    return Rhythm.checkTimingWindow(rhythmState, {
      settings,
      ...(options || {}),
    });
  }

  function calculateRhythmAccuracy() {
    return Rhythm.calculateRhythmAccuracy(rhythmState);
  }

  function drawRhythmIndicator(ctx) {
    Rhythm.drawRhythmIndicator(ctx, rhythmState, {
      showGuides: settings.showGuides,
    });
  }

  function evaluateInclinometerTiming() {
    const timing = checkTimingWindow({ recordAttempt: true });
    if (timing.status === "HIT") {
      scoringSystem.recordMove(true);
      showRhythmWarning("", false, 0);
      playAudioSfx("playAdjustmentSuccess");
    } else if (timing.penalized) {
      scoringSystem.recordRhythmPenalty(timing.penaltyPoints);
      showRhythmWarning(timing.message, timing.rejected, 2.2);
      playAudioSfx("playInvalidMove");
    } else if (timing.allowed) {
      playAudioSfx("playAdjustmentSuccess");
    }
    gameState.gameplay.rhythmAccuracy = Rhythm.calculateRhythmAccuracy(rhythmState).accuracyPercent;
    syncGameplayControlsUI();
    return timing;
  }

  function handleInclinometerInput(inputEvent) {
    if (!inputEvent || typeof inputEvent !== "object") {
      return false;
    }

    const isReleaseEvent =
      inputEvent.type === "keyup" ||
      inputEvent.type === "pointerup" ||
      inputEvent.type === "pointerleave";

    if (!isReleaseEvent && gameState.currentState !== GAME_STATES.GAMEPLAY) {
      return false;
    }

    if (rhythmState.enabled && !inputEvent.bypassTiming) {
      if (inputEvent.type === "keydown" && !inputEvent.repeat) {
        const key = String(inputEvent.key || "");
        const lower = key.toLowerCase();
        if (key === "ArrowLeft" || key === "ArrowRight" || lower === "a" || lower === "d") {
          const timing = evaluateInclinometerTiming();
          if (timing.rejected) {
            return false;
          }
        }
      } else if (
        inputEvent.type === "pointerdown" &&
        Inclinometer.isPointOnInclinometer(inclinometer, inputEvent.x, inputEvent.y)
      ) {
        const timing = evaluateInclinometerTiming();
        if (timing.rejected) {
          return false;
        }
      } else if (inputEvent.type === "wheel" && (Number(inputEvent.deltaY) || 0) !== 0) {
        const timing = evaluateInclinometerTiming();
        if (timing.rejected) {
          return false;
        }
      } else if (inputEvent.type === "setAngle") {
        const timing = evaluateInclinometerTiming();
        if (timing.rejected) {
          return false;
        }
      }
    }

    const prevTargetDeg = inclinometer.targetAngleDeg;
    const handled = Inclinometer.handleInclinometerInput(inclinometer, inputEvent);
    if (handled && !inputEvent.bypassTiming) {
      const isDiscreteTilt =
        (inputEvent.type === "keydown" &&
          !inputEvent.repeat &&
          (inputEvent.key === "ArrowLeft" ||
            inputEvent.key === "ArrowRight" ||
            String(inputEvent.key || "").toLowerCase() === "a" ||
            String(inputEvent.key || "").toLowerCase() === "d")) ||
        inputEvent.type === "wheel" ||
        (inputEvent.type === "setAngle" &&
          Math.abs(inclinometer.targetAngleDeg - prevTargetDeg) >= 0.5);
      if (isDiscreteTilt) {
        recordInclinometerAdjustment();
      }
    }
    return handled;
  }

  function updateInclinometer(deltaTime) {
    const isHoldingTilt = Boolean(inclinometer.heldKeys.left || inclinometer.heldKeys.right);
    if (rhythmState.enabled && isHoldingTilt) {
      if (rhythmState.holdCheckCooldown <= 0) {
        evaluateInclinometerTiming();
        rhythmState.holdCheckCooldown = Config.RHYTHM_CONFIG.holdCheckCooldownSec;
      }
      if (rhythmState.penaltyMode === "reject" && !rhythmState.inTimingWindow) {
        const savedLeft = inclinometer.heldKeys.left;
        const savedRight = inclinometer.heldKeys.right;
        inclinometer.heldKeys.left = false;
        inclinometer.heldKeys.right = false;
        Inclinometer.updateInclinometer(inclinometer, deltaTime, settings);
        inclinometer.heldKeys.left = savedLeft;
        inclinometer.heldKeys.right = savedRight;
        syncSceneToInclinometer();
        return inclinometer.currentAngleRad;
      }
    }

    Inclinometer.updateInclinometer(inclinometer, deltaTime, settings);
    syncSceneToInclinometer();
    return inclinometer.currentAngleRad;
  }

  function drawInclinometer(ctx) {
    Inclinometer.drawInclinometer(ctx, inclinometer, {
      showGuides: settings.showGuides,
    });
  }

  function resetInclinometer() {
    Inclinometer.resetInclinometer(inclinometer);
    syncSceneToInclinometer();
  }

  /**
   * Advances Phase 4 amphitheater background animations (particles, lighting, pulses).
   */
  function updateBackground(deltaTime) {
    Environment.updateBackground(backgroundState, deltaTime, settings);
    gameState.elapsedTime = backgroundState.elapsedTime;
    gameState.ambient.inclinometerAngle = backgroundState.inclinometerAngle;
  }

  /**
   * Updates ambient background timers, inclinometer smoothing, and active gameplay stage pulse (frozen when PAUSED).
   */
  function updateGame(deltaTime) {
    const motionFactor = settings.reducedMotion ? 0.2 : 1.0;

    if (gameState.currentState !== GAME_STATES.PAUSED) {
      updateBackground(deltaTime);
    }

    if (
      gameState.currentState === GAME_STATES.GAMEPLAY &&
      !gameState.gameplay.pendingConfirm &&
      !gameState.gameplay.isGameOver
    ) {
      gameState.gameplay.stageTime += deltaTime * motionFactor;

      if (gameState.gameplay.moveWarningTimer > 0) {
        gameState.gameplay.moveWarningTimer = Math.max(
          0,
          gameState.gameplay.moveWarningTimer - deltaTime
        );
        if (gameState.gameplay.moveWarningTimer === 0) {
          gameState.gameplay.moveWarning = "";
        }
      }

      if (gameState.gameplay.moveFeedbackTimer > 0) {
        gameState.gameplay.moveFeedbackTimer = Math.max(
          0,
          gameState.gameplay.moveFeedbackTimer - deltaTime
        );
        if (gameState.gameplay.moveFeedbackTimer === 0) {
          gameState.gameplay.moveFeedback = "";
        }
      }

      if (gameState.gameplay.rhythmWarningTimer > 0) {
        gameState.gameplay.rhythmWarningTimer = Math.max(
          0,
          gameState.gameplay.rhythmWarningTimer - deltaTime
        );
        if (gameState.gameplay.rhythmWarningTimer === 0) {
          gameState.gameplay.rhythmWarning = "";
          gameState.gameplay.rhythmRejected = false;
        }
      }

      gameState.gameplay.rails.forEach((rail) => {
        if (rail.conflictHighlightTimer > 0) {
          rail.conflictHighlightTimer = Math.max(0, rail.conflictHighlightTimer - deltaTime);
        }
        if (rail.placementFlashTimer > 0) {
          rail.placementFlashTimer = Math.max(0, rail.placementFlashTimer - deltaTime);
        }
      });

      updateRhythm(deltaTime);
      updateDampener(deltaTime);
      updateInclinometer(deltaTime);
      animateNodeMovement(deltaTime);

      if (gameState.gameplay.completionSuccessTimer > 0) {
        gameState.gameplay.completionSuccessTimer = Math.max(
          0,
          gameState.gameplay.completionSuccessTimer - deltaTime
        );
      }

      if (levelCompletion.isCompleted) {
        gameState.gameplay.victoryCelebrationTime += deltaTime * motionFactor;
      }

      // Smooth animated score interpolation and highlight pulse
      const desiredScore = computeLiveScore();
      gameState.gameplay.liveScore = desiredScore;
      const diff = desiredScore - (Number(gameState.gameplay.displayScore) || 0);
      if (Math.abs(diff) >= 0.5) {
        const stepFactor = Math.min(1, deltaTime * 10);
        gameState.gameplay.displayScore += diff * stepFactor;
        if (Math.abs(desiredScore - gameState.gameplay.displayScore) < 1) {
          gameState.gameplay.displayScore = desiredScore;
        }
        gameState.gameplay.scorePulseTimer = 0.25;
      } else if (gameState.gameplay.scorePulseTimer > 0) {
        gameState.gameplay.scorePulseTimer = Math.max(
          0,
          gameState.gameplay.scorePulseTimer - deltaTime
        );
      }

      if (!gameState.gameplay.introActive && !levelCompletion.isCompleted && !gameState.gameplay.isGameOver) {
        // Track sustained structural overload for genuine Game Over condition
        if (gameState.gameplay.isOverloaded) {
          gameState.gameplay.overloadFailTimer += deltaTime;
          if (gameState.gameplay.overloadFailTimer >= gameState.gameplay.overloadFailLimitSec) {
            triggerGameOver("Sustained rail overload collapsed the acoustic switchback bridge.");
            return;
          }
        } else if (gameState.gameplay.overloadFailTimer > 0) {
          gameState.gameplay.overloadFailTimer = Math.max(
            0,
            gameState.gameplay.overloadFailTimer - deltaTime * 1.5
          );
        }

        const target = gameState.gameplay.targetBalance || {};
        const minBalance = (target.targetPercent || 100) - (target.tolerancePercent || 10);
        const minPerRail = Number(target.minPerRailBalance) || 0;
        const minStability = Number(target.minStabilityPercent) || 0;
        const minAccuracy = Number(target.minRhythmAccuracy) || 0;
        const allRailsOk =
          !minPerRail ||
          gameState.gameplay.rails.every((r) => (Number(r.balancePercent) || 0) >= minPerRail);
        const stabilityOk =
          !minStability || gameState.gameplay.stabilityPercent >= minStability;
        const accuracyOk =
          !minAccuracy || gameState.gameplay.rhythmAccuracy >= minAccuracy;
        const reqMoves = Number(target.requiredNodeMoves) || 0;
        const reqTilts = Number(target.requiredInclinometerAdjustments) || 0;
        const readyForHold =
          gameState.gameplay.balance >= minBalance &&
          allRailsOk &&
          stabilityOk &&
          accuracyOk &&
          !gameState.gameplay.isOverloaded &&
          !gameState.gameplay.hasChargeConflict &&
          gameState.gameplay.moves >= reqMoves &&
          gameState.gameplay.inclinometerAdjustments >= reqTilts;

        const prevCompleted = levelCompletion.isCompleted;
        levelCompletion.updateHoldProgress(readyForHold, deltaTime, Date.now());
        if (!prevCompleted && levelCompletion.isCompleted) {
          const scoreRes = scoringSystem.calculateScore(
            gameState.gameplay.balance,
            gameState.gameplay.moves,
            gameState.gameplay.stageTime,
            gameState.gameplay.currentLevelConfig
          );
          levelCompletion.markCompleted(scoreRes.total, scoreRes.stars, Date.now());
          playerState.recordCompletion(
            gameState.gameplay.level,
            scoreRes.total,
            scoreRes.stars
          );
          gameState.gameplay.score = scoreRes.total;
          gameState.gameplay.completionSuccessTimer = 1.6;
          Rhythm.audioPlaceholders.playPercussionCue(
            "success",
            settings,
            gameState.gameplay.stageTime
          );
          if (gameState.gameplay.level === 5) {
            playAudioSfx("playFinalVictory");
          } else {
            playAudioSfx("playLevelComplete");
          }
          syncLevelSelectUI();
        }
        syncGameplayControlsUI();
      }
    }
  }

  /**
   * Main Canvas 2D render entry point.
   */
  function drawGame(ctx) {
    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    drawBackground(ctx);

    const inGameplayScene =
      gameState.currentState === GAME_STATES.GAMEPLAY ||
      gameState.currentState === GAME_STATES.PAUSED;

    if (inGameplayScene) {
      drawRails(ctx);
      drawNodes(ctx);
      drawInclinometer(ctx);
      drawRhythmIndicator(ctx);
      drawHUD(ctx);
    } else {
      drawMenuAmbientScene(ctx);
    }

    drawScreenVignette(ctx);
  }

  function isGrandFinaleScene() {
    const inGameplayScene =
      gameState.currentState === GAME_STATES.GAMEPLAY ||
      gameState.currentState === GAME_STATES.PAUSED;
    return inGameplayScene && gameState.gameplay.level === 5;
  }

  function drawAmphitheater(ctx) {
    Environment.drawAmphitheater(ctx, backgroundState, settings, {
      grandFinale: isGrandFinaleScene(),
    });
  }

  function drawStage(ctx) {
    Environment.drawStage(ctx, backgroundState);
  }

  function drawLighting(ctx) {
    Environment.drawLighting(ctx, backgroundState, {
      grandFinale: isGrandFinaleScene(),
    });
  }

  function drawParticles(ctx) {
    Environment.drawParticles(ctx, backgroundState);
  }

  /**
   * Draws the layered Phase 4 percussion amphitheater environment, stage deck, lighting, and particles.
   */
  function drawBackground(ctx) {
    drawAmphitheater(ctx);
    drawStage(ctx);
    drawLighting(ctx);
    drawParticles(ctx);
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

  function createRail(spec, index) {
    return Rails.createRail(spec, index);
  }

  function getRailPosition(rail, t, normalOffset) {
    return Rails.getRailPosition(rail, t, normalOffset);
  }

  function getRailAngle(rail) {
    return Rails.getRailAngle(rail);
  }

  function drawRailConnections(ctx, rails) {
    Rails.drawRailConnections(ctx, rails || gameState.gameplay.rails, {
      time: gameState.gameplay.stageTime,
    });
  }

  function drawRail(ctx, rail) {
    Rails.drawRail(ctx, rail, {
      time: gameState.gameplay.stageTime,
      showMarkings: settings.showGuides,
    });
  }

  /**
   * Draws the interconnected switchback marimba rail network from gameState.gameplay.rails.
   */
  function drawRails(ctx) {
    const rails = gameState.gameplay.rails;
    if (!rails.length) {
      return;
    }

    drawRailConnections(ctx, rails);
    rails.forEach((rail) => {
      drawRail(ctx, rail);
    });
  }

  function createNode(spec, rail, index) {
    return Nodes.createNode(spec, rail, index);
  }

  function drawNode(ctx, node, options) {
    return Nodes.drawNode(ctx, node, {
      time: gameState.gameplay.stageTime,
      ...(options || {}),
    });
  }

  function detectNodeCollision(nodeA, nodeB, options) {
    return Nodes.detectNodeCollision(nodeA, nodeB, options);
  }

  function checkChargeConflict(railOrRails, nodesOrNodeB, candidateNode) {
    return Nodes.checkChargeConflict(railOrRails, nodesOrNodeB, candidateNode);
  }

  function validateRailAssignment(node, targetRail, allNodes, options) {
    return Nodes.validateRailAssignment(node, targetRail, allNodes, options);
  }

  /**
   * Draws all charged nodes on stage, drawing the dragged node on top.
   */
  function drawNodes(ctx) {
    const nodes = gameState.gameplay.nodes;
    if (!nodes.length) {
      return;
    }

    const stageTime = gameState.gameplay.stageTime;
    const railById = {};
    gameState.gameplay.rails.forEach((rail) => {
      railById[rail.id] = rail;
    });

    const dragged = [];
    nodes.forEach((node) => {
      if (node.movementState === Config.NODE_MOVEMENT_STATES.DRAGGING || node.isDragging) {
        dragged.push(node);
        return;
      }
      Nodes.drawNode(ctx, node, {
        time: stageTime,
        rail: railById[node.assignedRail || node.railId],
      });
    });

    dragged.forEach((node) => {
      Nodes.drawNode(ctx, node, {
        time: stageTime,
        rail: railById[node.assignedRail || node.railId],
      });
    });
  }

  /**
   * Renders continuous golden-teal resonance rings and orbiting chimes for the Level 5 finale victory.
   */
  function drawVictoryCelebration(ctx, elapsed) {
    const t = Math.max(0, Number(elapsed) || 0);
    const cx = LOGICAL_WIDTH * 0.5;
    const cy = 345;

    ctx.save();
    ctx.globalCompositeOperation = "screen";

    const halo = ctx.createRadialGradient(cx, cy, 24, cx, cy, 430);
    halo.addColorStop(0, "rgba(230, 194, 122, 0.22)");
    halo.addColorStop(0.5, "rgba(45, 212, 191, 0.12)");
    halo.addColorStop(1, "rgba(45, 212, 191, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 440, 250, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 3; i += 1) {
      const phase = ((t * 0.45 + i * 0.333) % 1);
      const rx = 120 + phase * 390;
      const ry = rx * 0.54;
      const alpha = (1 - phase) * 0.42;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle =
        i % 2 === 0
          ? `rgba(230, 194, 122, ${alpha.toFixed(3)})`
          : `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.4 * (1 - phase * 0.5);
      ctx.stroke();
    }

    for (let j = 0; j < 18; j += 1) {
      const orbitAngle = t * (0.45 + (j % 3) * 0.12) + (j * Math.PI * 2) / 18;
      const rx = 180 + (j % 4) * 72 + Math.sin(t * 1.4 + j) * 18;
      const ry = rx * 0.52;
      const px = cx + Math.cos(orbitAngle) * rx;
      const py = cy + Math.sin(orbitAngle) * ry - ((t * 24 + j * 19) % 42);
      const glow = 0.45 + 0.45 * Math.sin(t * 3.1 + j * 0.9);
      const radius = 2.0 + (j % 3) * 0.9;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle =
        j % 2 === 0
          ? `rgba(245, 217, 155, ${glow.toFixed(3)})`
          : `rgba(94, 234, 212, ${glow.toFixed(3)})`;
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Draws subtle Canvas-side stage framing, inclinometer pitch indicator, and pause veil.
   */
  function drawHUD(ctx) {
    ctx.save();

    // Subtle acoustic stage framing brackets inside the playable viewport
    const left = 36;
    const right = LOGICAL_WIDTH - 36;
    const top = 158;
    const bottom = LOGICAL_HEIGHT - 60;
    const corner = 18;

    ctx.strokeStyle = "rgba(148, 179, 214, 0.22)";
    ctx.lineWidth = 1.25;

    [
      [left, top + corner, left, top, left + corner, top],
      [right - corner, top, right, top, right, top + corner],
      [left, bottom - corner, left, bottom, left + corner, bottom],
      [right - corner, bottom, right, bottom, right, bottom - corner],
    ].forEach(([x1, y1, x2, y2, x3, y3]) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
    });

    // Success feedback radial resonance wave on equilibrium hold / completion
    if (gameState.gameplay.completionSuccessTimer > 0) {
      const prog = 1 - gameState.gameplay.completionSuccessTimer / 1.6;
      const rad = 110 + prog * 360;
      const alpha = Math.max(0, (1 - prog) * 0.45);
      ctx.beginPath();
      ctx.ellipse(LOGICAL_WIDTH * 0.5, 345, rad * 1.25, rad * 0.72, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 3 * (1 - prog * 0.6);
      ctx.stroke();
    }

    // Grand Amphitheater Level 5 victory animation: twin gold/teal harmonic rings & chime sparkles
    if (levelCompletion.isCompleted && gameState.gameplay.level === 5) {
      drawVictoryCelebration(ctx, gameState.gameplay.victoryCelebrationTime);
    }

    // Dim the gameplay canvas slightly when PAUSED so the pause dialog stands out cleanly
    if (gameState.currentState === GAME_STATES.PAUSED) {
      ctx.fillStyle = "rgba(5, 10, 20, 0.52)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    ctx.restore();
  }

  /**
   * Renders the ambient background marimba illustration for MENU and non-gameplay overlays.
   */
  function drawMenuAmbientScene(ctx) {
    const isMenu = gameState.currentState === GAME_STATES.MENU;
    const railOpacity = isMenu ? 0.65 : 0.36;

    ctx.save();
    ctx.globalAlpha = railOpacity;

    gameState.ambient.rails.forEach((rail, railIdx) => {
      const dynamicTilt =
        rail.tilt + Math.sin(gameState.elapsedTime * 0.55 + railIdx * 1.1) * 0.018;

      ctx.save();
      ctx.translate(rail.x, rail.y);
      ctx.rotate(dynamicTilt);

      const halfW = rail.width * 0.5;
      const resonatorCount = Math.floor(rail.barCount * 0.65);

      for (let r = 0; r < resonatorCount; r += 1) {
        const frac = r / Math.max(1, resonatorCount - 1);
        const rx = -halfW * 0.82 + frac * (rail.width * 0.82);
        const tubeHeight = 20 + (1 - frac) * 24;

        ctx.fillStyle = "rgba(18, 34, 60, 0.46)";
        ctx.fillRect(rx - 4, 7, 8, tubeHeight);
        ctx.strokeStyle = "rgba(148, 179, 214, 0.1)";
        ctx.lineWidth = 1;
        ctx.strokeRect(rx - 4, 7, 8, tubeHeight);
      }

      drawRoundedRectPath(ctx, -halfW, -6, rail.width, 12, 6);
      ctx.fillStyle = PALETTE.railBody;
      ctx.fill();
      ctx.strokeStyle = PALETTE.railEdge;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      for (let b = 0; b < rail.barCount; b += 1) {
        const frac = b / Math.max(1, rail.barCount - 1);
        const bx = -halfW + 22 + frac * (rail.width - 44);
        const barH = 24 - frac * 8;
        const isGoldAccent = b % 4 === 0;

        drawRoundedRectPath(ctx, bx - 5, -barH * 0.5, 10, barH, 3);
        ctx.fillStyle = isGoldAccent ? PALETTE.barGold : PALETTE.barTeal;
        ctx.fill();
        ctx.strokeStyle = isGoldAccent
          ? "rgba(230, 194, 122, 0.36)"
          : "rgba(45, 212, 191, 0.3)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      [-halfW + 6, halfW - 6].forEach((px) => {
        ctx.beginPath();
        ctx.arc(px, 0, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#0b1426";
        ctx.fill();
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });

      gameState.ambient.nodes.forEach((node) => {
        if (node.railIndex !== railIdx) {
          return;
        }
        const osc = Math.sin(gameState.elapsedTime * 0.9 + node.phase) * 0.035;
        const clampedT = Math.max(0.12, Math.min(0.88, node.t + osc));
        const nx = -halfW + clampedT * rail.width;
        const ny = -14 + Math.cos(gameState.elapsedTime * 1.4 + node.phase) * 2.5;
        drawAmbientNode(ctx, nx, ny, node.baseRadius, node.tone);
      });

      ctx.restore();
    });

    ctx.restore();
  }

  function drawAmbientNode(ctx, x, y, radius, tone) {
    const color = tone === "gold" ? PALETTE.gold : PALETTE.teal;
    const glowColor = tone === "gold" ? PALETTE.goldSoft : PALETTE.tealSoft;

    const halo = ctx.createRadialGradient(x, y, 1, x, y, radius * 3.1);
    halo.addColorStop(0, glowColor);
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.beginPath();
    ctx.arc(x, y, radius * 3.1, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#0c172b";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, radius * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawScreenVignette(ctx) {
    if (!cachedVignetteGrad || cachedVignetteCtx !== ctx) {
      cachedVignetteGrad = ctx.createRadialGradient(
        LOGICAL_WIDTH * 0.5,
        LOGICAL_HEIGHT * 0.5,
        LOGICAL_WIDTH * 0.25,
        LOGICAL_WIDTH * 0.5,
        LOGICAL_HEIGHT * 0.5,
        LOGICAL_WIDTH * 0.72
      );
      cachedVignetteGrad.addColorStop(0, "rgba(6, 11, 22, 0)");
      cachedVignetteGrad.addColorStop(1, "rgba(4, 8, 17, 0.56)");
      cachedVignetteCtx = ctx;
    }
    ctx.fillStyle = cachedVignetteGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  function handleVisibilityChange() {
    if (typeof document === "undefined") {
      return;
    }
    if (document.visibilityState === "hidden") {
      gameState.lastFrameTime = 0;
      if (audioEngine) {
        audioEngine.pauseMusic("PAUSED");
      }
    } else {
      gameState.lastFrameTime = 0;
      syncAudioPlaybackState();
    }
  }

  function shutdownGame() {
    gameState.isRunning = false;
    if (gameState.rafId !== null && typeof global.cancelAnimationFrame === "function") {
      global.cancelAnimationFrame(gameState.rafId);
      gameState.rafId = null;
    }
    if (audioEngine) {
      audioEngine.stopMusic();
    }
  }

  /**
   * Core requestAnimationFrame loop.
   */
  function gameLoop(timestamp) {
    if (!gameState.isRunning) {
      return;
    }

    if (!gameState.lastFrameTime) {
      gameState.lastFrameTime = timestamp;
    }

    const rawDelta = (timestamp - gameState.lastFrameTime) / 1000;
    const deltaTime = Math.min(Math.max(rawDelta, 0), Config.PHYSICS_CONFIG.maxDeltaSec);
    gameState.lastFrameTime = timestamp;

    updateGame(deltaTime);
    drawGame(dom.ctx);

    gameState.rafId = global.requestAnimationFrame(gameLoop);
  }

  /**
   * Initializes Canvas, DOM bindings, initial state, and game loop.
   */
  function initializeGame() {
    if (gameState.isInitialized) {
      return;
    }

    cacheDomReferences();
    if (!dom.canvas || !dom.ctx) {
      console.error("Marimba Inclinometer: Canvas 2D context unavailable.");
      return;
    }

    bindEvents();
    resizeCanvas();
    syncLevelSelectUI();
    syncAudioControlsUI();
    initializeGameplay();

    // Ensure initial screen visibility matches MENU state cleanly
    const uniqueScreens = new Set(Object.values(SCREEN_ELEMENT_IDS));
    const activeId = SCREEN_ELEMENT_IDS[gameState.currentState];
    uniqueScreens.forEach((elementId) => {
      const el = document.getElementById(elementId);
      if (!el) {
        return;
      }
      const isInitial = elementId === activeId;
      el.hidden = !isInitial;
      el.classList.toggle("is-active", isInitial);
    });

    gameState.isInitialized = true;
    gameState.isRunning = true;
    gameState.lastFrameTime = 0;

    drawGame(dom.ctx);
    gameState.rafId = global.requestAnimationFrame(gameLoop);
  }

  global.MarimbaGame = {
    GAME_STATES,
    SCREENS: GAME_STATES,
    config: Config.GAME_CONFIG,
    levelManager,
    playerState,
    collisionManager,
    scoringSystem,
    levelCompletion,
    settings,
    audio: audioEngine,
    environment: Environment,
    rails: Rails,
    nodes: Nodes,
    Inclinometer,
    Balancing,
    rhythm: Rhythm,
    rhythmState,
    inclinometer,
    backgroundState,
    gameState,
    initializeGame,
    init: initializeGame,
    shutdownGame,
    initializeGameplay,
    loadLevel,
    createRail,
    createNode,
    drawNode,
    detectNodeCollision,
    checkChargeConflict,
    validateRailAssignment,
    validateNodeMove,
    selectNode,
    moveNode,
    releaseNode,
    animateNodeMovement,
    moveNodeToRail,
    getRailPosition,
    getRailAngle,
    calculateLoadDistribution,
    updateRailBalance,
    calculateStability,
    checkOverload,
    updateGame,
    update: updateGame,
    updateBackground,
    updateInclinometer,
    updateRhythm,
    updateDampener,
    checkTimingWindow,
    calculateRhythmAccuracy,
    drawRhythmIndicator,
    drawGame,
    draw: drawGame,
    drawBackground,
    drawAmphitheater,
    drawStage,
    drawLighting,
    drawParticles,
    drawRails,
    drawRail,
    drawRailConnections,
    drawNodes,
    drawInclinometer,
    drawHUD,
    handleInclinometerInput,
    resetInclinometer,
    resizeCanvas,
    setGameState,
    setScreen: setGameState,
    startGameplay,
    triggerGameOver,
    isLevelUnlocked: (levelId) => playerState.isLevelUnlocked(levelId),
    getProgressSummary: () => playerState.getProgressSummary(),
    resetProgress: () => {
      const summary = playerState.resetProgress();
      syncLevelSelectUI();
      return summary;
    },
    syncLevelSelectUI,
    showLevelIntro,
    dismissLevelIntro,
    togglePause,
    toggleMute: () => {
      if (audioEngine) {
        const nowMuted = audioEngine.toggleMute();
        settings.updateSetting("audioEnabled", !nowMuted);
        syncAudioControlsUI();
        syncAudioPlaybackState();
        return nowMuted;
      }
      return false;
    },
    resumeGameplay,
    restartGameplay,
  };
})(window);

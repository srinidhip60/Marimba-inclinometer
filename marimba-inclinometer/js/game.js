(function (global) {
  "use strict";

  const Config = global.MarimbaConfig;
  const Entities = global.MarimbaEntities;
  const Levels = global.MarimbaLevels;
  const State = global.MarimbaState;

  if (!Config || !Entities || !Levels || !State) {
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

  /**
   * Central game state coordinating Phase 3 modular architecture and rendering scene.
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
    ambient: {
      inclinometerAngle: 0,
      pulseRings: Config.AMBIENT_SCENE.pulseRings.slice(),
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
      balance: 100,
      moves: 0,
      score: 0,
      rhythmStatus: "READY",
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
    guidesInput: null,
    motionInput: null,
    hudLevel: null,
    hudBalance: null,
    hudMoves: null,
    hudRhythm: null,
    hudStagePill: null,
    levelSelectGrid: null,
    btnPause: null,
    pauseOverlay: null,
    screens: {},
  };

  let listenersBound = false;

  function cacheDomReferences() {
    dom.appShell = document.getElementById("app");
    dom.stageFrame = document.getElementById("stage-frame");
    dom.canvas = document.getElementById("game-canvas");
    dom.ctx = dom.canvas ? dom.canvas.getContext("2d") : null;
    dom.uiOverlay = document.getElementById("ui-overlay");

    dom.volumeInput = document.getElementById("setting-volume");
    dom.volumeValue = document.getElementById("setting-volume-value");
    dom.guidesInput = document.getElementById("setting-guides");
    dom.motionInput = document.getElementById("setting-motion");

    dom.hudLevel = document.getElementById("hud-level");
    dom.hudBalance = document.getElementById("hud-balance");
    dom.hudMoves = document.getElementById("hud-moves");
    dom.hudRhythm = document.getElementById("hud-rhythm");
    dom.hudStagePill = document.getElementById("hud-stage-pill");
    dom.levelSelectGrid = document.getElementById("level-select-grid");
    dom.btnPause = document.getElementById("btn-pause");
    dom.pauseOverlay = document.getElementById("pause-overlay");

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

    if (dom.uiOverlay) {
      dom.uiOverlay.addEventListener("click", handleOverlayClick);
      dom.uiOverlay.addEventListener("input", handleSettingsInput);
      dom.uiOverlay.addEventListener("change", handleSettingsInput);
    }

    if (dom.canvas) {
      dom.canvas.addEventListener("mousemove", handleCanvasPointerMove);
      dom.canvas.addEventListener("mouseleave", handleCanvasPointerLeave);
    }
  }

  function handleCanvasPointerMove(event) {
    if (!dom.canvas) {
      return;
    }
    const rect = dom.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    gameState.pointer.x = ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
    gameState.pointer.y = ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT;
    gameState.pointer.isInside = true;
  }

  function handleCanvasPointerLeave() {
    gameState.pointer.isInside = false;
  }

  function handleOverlayClick(event) {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) {
      return;
    }

    const action = actionEl.getAttribute("data-action");
    if (action === "navigate") {
      const targetScreen = actionEl.getAttribute("data-screen");
      if (targetScreen === GAME_STATES.GAMEPLAY) {
        startGameplay();
      } else if (targetScreen && GAME_STATES[targetScreen]) {
        setGameState(GAME_STATES[targetScreen]);
      }
      return;
    }

    if (action === "toggle-pause") {
      togglePause();
    } else if (action === "resume-gameplay") {
      resumeGameplay();
    } else if (action === "restart-gameplay") {
      restartGameplay();
    }
  }

  function handleSettingsInput(event) {
    const target = event.target;
    const settingKey = target && target.getAttribute("data-setting");
    if (!settingKey) {
      return;
    }

    if (settingKey === "volume") {
      settings.updateSetting("volume", target.value);
      if (dom.volumeValue) {
        dom.volumeValue.textContent = `${settings.volume}%`;
      }
    } else if (settingKey === "showGuides") {
      settings.updateSetting("showGuides", target.checked);
    } else if (settingKey === "reducedMotion") {
      settings.updateSetting("reducedMotion", target.checked);
    }
  }

  function handleKeyDown(event) {
    const state = gameState.currentState;

    if (event.key === "Escape") {
      if (state === GAME_STATES.GAMEPLAY) {
        setGameState(GAME_STATES.PAUSED);
      } else if (state === GAME_STATES.PAUSED) {
        setGameState(GAME_STATES.GAMEPLAY);
      } else if (state !== GAME_STATES.MENU) {
        setGameState(GAME_STATES.MENU);
      }
      return;
    }

    if (state === GAME_STATES.GAMEPLAY || state === GAME_STATES.PAUSED) {
      if (event.key === "p" || event.key === "P") {
        togglePause();
      } else if (event.key === "r" || event.key === "R") {
        restartGameplay();
      }
    }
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

    syncGameplayControlsUI();
  }

  function syncLevelSelectUI() {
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
      slot.setAttribute("data-level-id", String(lvl.id));
      const indexEl = slot.querySelector(".level-index");
      const nameEl = slot.querySelector(".level-name");
      const statusEl = slot.querySelector(".level-status");
      if (indexEl) {
        indexEl.textContent = String(lvl.id).padStart(2, "0");
      }
      if (nameEl) {
        nameEl.textContent = lvl.name;
      }
      if (statusEl) {
        statusEl.textContent = lvl.difficulty.name;
      }
    });
  }

  function syncGameplayControlsUI() {
    const isPaused = gameState.currentState === GAME_STATES.PAUSED;

    if (dom.pauseOverlay) {
      dom.pauseOverlay.hidden = !isPaused;
    }

    if (dom.btnPause) {
      dom.btnPause.textContent = isPaused ? "RESUME" : "PAUSE";
      dom.btnPause.classList.toggle("is-paused", isPaused);
    }

    if (dom.hudLevel) {
      dom.hudLevel.textContent = gameState.gameplay.levelLabel;
    }
    if (dom.hudBalance) {
      dom.hudBalance.textContent = `${gameState.gameplay.balance}%`;
    }
    if (dom.hudMoves) {
      dom.hudMoves.textContent = String(gameState.gameplay.moves);
    }
    if (dom.hudRhythm) {
      dom.hudRhythm.textContent = isPaused ? "PAUSED" : gameState.gameplay.rhythmStatus;
    }
    if (dom.hudStagePill) {
      dom.hudStagePill.textContent =
        `${gameState.gameplay.levelCode} · ${gameState.gameplay.levelName.toUpperCase()}`;
    }
  }

  /**
   * Loads a configured level from LevelManager into gameplay, player, collision, scoring, and completion state.
   */
  function loadLevel(levelId) {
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

    gameState.gameplay.level = runtime.levelId;
    gameState.gameplay.levelCode = runtime.levelCode;
    gameState.gameplay.levelLabel = runtime.levelCode;
    gameState.gameplay.levelName = runtime.levelName;
    gameState.gameplay.difficulty = runtime.difficulty;
    gameState.gameplay.dampenerTiming = runtime.dampenerTiming;
    gameState.gameplay.targetBalance = runtime.targetBalance;
    gameState.gameplay.totalLoad = runtime.totalLoad;
    gameState.gameplay.balance = runtime.targetBalance.targetPercent;
    gameState.gameplay.moves = playerState.moves;
    gameState.gameplay.score = scoringSystem.currentScore;
    gameState.gameplay.rhythmStatus = runtime.dampenerTiming.enabled ? "ARMED" : "READY";
    gameState.gameplay.stageTime = 0;
    gameState.gameplay.rails = runtime.rails;
    gameState.gameplay.nodes = runtime.nodes;

    syncGameplayControlsUI();
    return runtime;
  }

  /**
   * Initializes/resets rails, nodes, and architectural state for the active level.
   */
  function initializeGameplay(levelId) {
    return loadLevel(levelId);
  }

  function startGameplay(levelId) {
    initializeGameplay(levelId);
    setGameState(GAME_STATES.GAMEPLAY);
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
    initializeGameplay(gameState.gameplay.level);
    setGameState(GAME_STATES.GAMEPLAY);
  }

  /**
   * Updates ambient background timers and active gameplay stage pulse (frozen when PAUSED).
   */
  function updateGame(deltaTime) {
    const motionFactor = settings.reducedMotion ? 0.2 : 1.0;

    if (gameState.currentState !== GAME_STATES.PAUSED) {
      gameState.elapsedTime += deltaTime * motionFactor;
      gameState.ambient.inclinometerAngle = Math.sin(gameState.elapsedTime * 0.48) * 0.045;

      for (let i = 0; i < gameState.ambient.pulseRings.length; i += 1) {
        gameState.ambient.pulseRings[i] =
          (gameState.ambient.pulseRings[i] + deltaTime * 0.14 * motionFactor) % 1;
      }
    }

    if (gameState.currentState === GAME_STATES.GAMEPLAY) {
      gameState.gameplay.stageTime += deltaTime * motionFactor;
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
      drawHUD(ctx);
    } else {
      drawMenuAmbientScene(ctx);
    }

    drawScreenVignette(ctx);
  }

  /**
   * Draws the percussion amphitheater environment, arches, rhythm pulses, and inclinometer markings.
   */
  function drawBackground(ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bgGrad.addColorStop(0, PALETTE.bgTop);
    bgGrad.addColorStop(0.55, PALETTE.bgMid);
    bgGrad.addColorStop(1, PALETTE.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Soft teal/navy amphitheater stage lighting
    const centerGlow = ctx.createRadialGradient(640, 355, 45, 640, 365, 580);
    centerGlow.addColorStop(0, "rgba(25, 76, 98, 0.24)");
    centerGlow.addColorStop(0.5, "rgba(15, 32, 62, 0.14)");
    centerGlow.addColorStop(1, "rgba(6, 11, 22, 0)");
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle warm gold acoustic crown glow at upper center
    const crownGlow = ctx.createRadialGradient(640, 120, 10, 640, 140, 360);
    crownGlow.addColorStop(0, "rgba(230, 194, 122, 0.08)");
    crownGlow.addColorStop(1, "rgba(230, 194, 122, 0)");
    ctx.fillStyle = crownGlow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    drawAmphitheaterArchitecture(ctx);
    drawRhythmPatterns(ctx);

    if (gameState.settings.showGuides) {
      drawInclinometerMarkings(ctx);
    }
  }

  function drawAmphitheaterArchitecture(ctx) {
    const cx = LOGICAL_WIDTH * 0.5;
    const cy = LOGICAL_HEIGHT * 0.86;

    ctx.save();

    const tierRadii = [240, 330, 425, 525, 630, 740];
    tierRadii.forEach((radius, index) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 1.15, radius * 0.68, 0, Math.PI * 1.06, Math.PI * 1.94);
      ctx.strokeStyle = index % 2 === 0 ? PALETTE.archStroke : "rgba(125, 162, 208, 0.08)";
      ctx.lineWidth = index === 2 ? 1.5 : 1;
      ctx.stroke();
    });

    const ribCount = 12;
    for (let i = 0; i <= ribCount; i += 1) {
      const angle = Math.PI * 1.08 + (i / ribCount) * (Math.PI * 0.84);
      const innerR = 235;
      const outerR = 745;
      const x1 = cx + Math.cos(angle) * innerR * 1.15;
      const y1 = cy + Math.sin(angle) * innerR * 0.68;
      const x2 = cx + Math.cos(angle) * outerR * 1.15;
      const y2 = cy + Math.sin(angle) * outerR * 0.68;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = "rgba(110, 148, 196, 0.07)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Proscenium acoustic arch
    ctx.beginPath();
    ctx.ellipse(cx, 370, 520, 295, 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.strokeStyle = PALETTE.archHighlight;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.restore();
  }

  function drawRhythmPatterns(ctx) {
    const cx = LOGICAL_WIDTH * 0.5;
    const cy = LOGICAL_HEIGHT * 0.5;

    ctx.save();

    gameState.ambient.pulseRings.forEach((progress) => {
      const radius = 95 + progress * 380;
      const alpha = (1 - progress) * 0.14;

      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 1.28, radius * 0.68, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    const beatTicks = 24;
    const staveRadiusX = 460;
    const staveRadiusY = 230;
    for (let i = 0; i <= beatTicks; i += 1) {
      const frac = i / beatTicks;
      const angle = Math.PI * 1.18 + frac * (Math.PI * 0.64);
      const isAccent = i % 4 === 0;
      const wave = Math.sin(gameState.elapsedTime * 1.8 - i * 0.45) * 0.5 + 0.5;
      const tickLen = (isAccent ? 12 : 6) + wave * 4;

      const x1 = cx + Math.cos(angle) * staveRadiusX;
      const y1 = 360 + Math.sin(angle) * staveRadiusY;
      const x2 = cx + Math.cos(angle) * (staveRadiusX + tickLen);
      const y2 = 360 + Math.sin(angle) * (staveRadiusY + tickLen);

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = isAccent
        ? `rgba(230, 194, 122, ${(0.18 + wave * 0.22).toFixed(3)})`
        : `rgba(45, 212, 191, ${(0.1 + wave * 0.14).toFixed(3)})`;
      ctx.lineWidth = isAccent ? 1.5 : 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawInclinometerMarkings(ctx) {
    const cx = LOGICAL_WIDTH * 0.5;
    const cy = LOGICAL_HEIGHT * 0.5;
    const dialRadius = 290;

    ctx.save();

    [-1, 1].forEach((dir) => {
      const startAngle = dir === -1 ? Math.PI * 1.32 : Math.PI * 0.32;
      const endAngle = dir === -1 ? Math.PI * 1.68 : Math.PI * 0.68;

      ctx.beginPath();
      ctx.arc(cx, cy, dialRadius, startAngle, endAngle);
      ctx.strokeStyle = "rgba(148, 179, 214, 0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();

      const steps = 18;
      for (let i = 0; i <= steps; i += 1) {
        const angle = startAngle + (i / steps) * (endAngle - startAngle);
        const isMajor = i % 3 === 0;
        const inner = dialRadius - (isMajor ? 10 : 5);
        const outer = dialRadius + (isMajor ? 3 : 0);

        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.strokeStyle = isMajor ? PALETTE.tickGold : PALETTE.tickMuted;
        ctx.lineWidth = isMajor ? 1.3 : 1;
        ctx.stroke();
      }
    });

    ctx.translate(cx, cy);
    ctx.rotate(gameState.ambient.inclinometerAngle);

    ctx.beginPath();
    ctx.moveTo(-360, 0);
    ctx.lineTo(-270, 0);
    ctx.moveTo(270, 0);
    ctx.lineTo(360, 0);
    ctx.strokeStyle = "rgba(45, 212, 191, 0.2)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    [-270, 270].forEach((dx) => {
      ctx.beginPath();
      ctx.moveTo(dx, -4);
      ctx.lineTo(dx + 4, 0);
      ctx.lineTo(dx, 4);
      ctx.lineTo(dx - 4, 0);
      ctx.closePath();
      ctx.fillStyle = "rgba(230, 194, 122, 0.45)";
      ctx.fill();
    });

    ctx.restore();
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
   * Draws the reusable switchback gameplay rails from gameState.gameplay.rails.
   */
  function drawRails(ctx) {
    const rails = gameState.gameplay.rails;
    if (!rails.length) {
      return;
    }

    ctx.save();

    // Subtle switchback flow guides connecting the end of one rail to the start of the next
    for (let i = 0; i < rails.length - 1; i += 1) {
      const from = rails[i].end;
      const to = rails[i + 1].start;
      const midX = (from.x + to.x) * 0.5 + (i % 2 === 0 ? 48 : -48);
      const midY = (from.y + to.y) * 0.5;

      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(midX, midY, to.x, to.y);
      ctx.strokeStyle = "rgba(148, 179, 214, 0.16)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    rails.forEach((rail) => {
      const dx = rail.end.x - rail.start.x;
      const dy = rail.end.y - rail.start.y;
      const length = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const midX = (rail.start.x + rail.end.x) * 0.5;
      const midY = (rail.start.y + rail.end.y) * 0.5;
      const halfLen = length * 0.5;
      const halfThick = rail.thickness * 0.5;

      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(angle);

      // Subtle marimba resonator tube silhouettes underneath the rail
      const resonatorCount = Math.max(6, Math.floor(rail.barCount * 0.6));
      for (let r = 0; r < resonatorCount; r += 1) {
        const frac = r / Math.max(1, resonatorCount - 1);
        const rx = -halfLen * 0.78 + frac * (length * 0.78);
        const tubeHeight = 16 + (1 - frac) * 18;

        ctx.fillStyle = "rgba(14, 26, 48, 0.5)";
        ctx.fillRect(rx - 4, halfThick + 1, 8, tubeHeight);
        ctx.strokeStyle = "rgba(148, 179, 214, 0.1)";
        ctx.lineWidth = 1;
        ctx.strokeRect(rx - 4, halfThick + 1, 8, tubeHeight);
      }

      // Soft drop shadow behind rail beam
      drawRoundedRectPath(ctx, -halfLen, -halfThick + 5, length, rail.thickness, halfThick);
      ctx.fillStyle = PALETTE.railShadow;
      ctx.fill();

      // Main rail body with rounded ends
      drawRoundedRectPath(ctx, -halfLen, -halfThick, length, rail.thickness, halfThick);
      ctx.fillStyle = rail.color;
      ctx.fill();
      ctx.strokeStyle = PALETTE.railEdge;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Delicate accent top highlight line
      ctx.beginPath();
      ctx.moveTo(-halfLen + 14, -halfThick + 2.5);
      ctx.lineTo(halfLen - 14, -halfThick + 2.5);
      ctx.strokeStyle = rail.accentColor === PALETTE.gold
        ? "rgba(230, 194, 122, 0.42)"
        : "rgba(45, 212, 191, 0.42)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Graduated marimba key slats embedded across the rail
      for (let b = 0; b < rail.barCount; b += 1) {
        const frac = b / Math.max(1, rail.barCount - 1);
        const bx = -halfLen + 28 + frac * (length - 56);
        const barH = 22 - frac * 6;
        const isGoldBar = b % 4 === 0;

        drawRoundedRectPath(ctx, bx - 4.5, -barH * 0.5, 9, barH, 3);
        ctx.fillStyle = isGoldBar ? PALETTE.barGold : PALETTE.barTeal;
        ctx.fill();
        ctx.strokeStyle = isGoldBar
          ? "rgba(230, 194, 122, 0.34)"
          : "rgba(45, 212, 191, 0.30)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Rounded end pivot anchors
      [-halfLen + halfThick, halfLen - halfThick].forEach((px) => {
        ctx.beginPath();
        ctx.arc(px, 0, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#091223";
        ctx.fill();
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });

      ctx.restore();

      // Subtle rail identifier badge near start cap
      ctx.font = "600 10px 'JetBrains Mono', Consolas, monospace";
      ctx.fillStyle = "rgba(155, 176, 202, 0.65)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(rail.label, rail.start.x + (dx >= 0 ? -24 : 24), rail.start.y);
    });

    ctx.restore();
  }

  /**
   * Draws decorative placeholder nodes from gameState.gameplay.nodes.
   */
  function drawNodes(ctx) {
    const nodes = gameState.gameplay.nodes;
    if (!nodes.length) {
      return;
    }

    const stageTime = gameState.gameplay.stageTime;

    ctx.save();

    nodes.forEach((node) => {
      const isPositive = node.charge > 0;
      const isNeutral = node.charge === 0;
      const primaryColor = isPositive
        ? PALETTE.gold
        : isNeutral
          ? PALETTE.neutral
          : PALETTE.teal;
      const softGlow = isPositive
        ? PALETTE.goldSoft
        : isNeutral
          ? PALETTE.neutralSoft
          : PALETTE.tealSoft;
      const pulse = 1 + Math.sin(stageTime * 2.1 + node.phase) * 0.08;
      const haloRadius = node.radius * 2.7 * pulse;

      // Soft radial glow halo
      const halo = ctx.createRadialGradient(node.x, node.y, 2, node.x, node.y, haloRadius);
      halo.addColorStop(0, softGlow);
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.beginPath();
      ctx.arc(node.x, node.y, haloRadius, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();

      // Subtle node shadow
      ctx.beginPath();
      ctx.arc(node.x, node.y + 3, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(3, 8, 18, 0.5)";
      ctx.fill();

      // Node core housing
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = "#0b162b";
      ctx.fill();
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Inner harmonic ring
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius * 0.64, 0, Math.PI * 2);
      ctx.strokeStyle = isPositive
        ? "rgba(230, 194, 122, 0.35)"
        : isNeutral
          ? "rgba(159, 179, 204, 0.35)"
          : "rgba(45, 212, 191, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Polarity glyph (+ for gold, - for teal, dot for neutral)
      if (isNeutral) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = primaryColor;
        ctx.fill();
      } else {
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(node.x - 4, node.y);
        ctx.lineTo(node.x + 4, node.y);
        if (isPositive) {
          ctx.moveTo(node.x, node.y - 4);
          ctx.lineTo(node.x, node.y + 4);
        }
        ctx.stroke();
      }
    });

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
    const top = 84;
    const bottom = LOGICAL_HEIGHT - 74;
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

    // Subtle central stage inclinometer pitch readout on the canvas floor
    const pitchAngleDeg = (gameState.ambient.inclinometerAngle * (180 / Math.PI)).toFixed(1);
    ctx.font = "500 11px 'JetBrains Mono', Consolas, monospace";
    ctx.fillStyle = "rgba(155, 176, 202, 0.55)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`INCLINOMETER REF ${pitchAngleDeg}°`, LOGICAL_WIDTH * 0.5, LOGICAL_HEIGHT - 96);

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
    const vignette = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.5,
      LOGICAL_WIDTH * 0.25,
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.5,
      LOGICAL_WIDTH * 0.72
    );
    vignette.addColorStop(0, "rgba(6, 11, 22, 0)");
    vignette.addColorStop(1, "rgba(4, 8, 17, 0.56)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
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
    gameState,
    initializeGame,
    init: initializeGame,
    initializeGameplay,
    loadLevel,
    updateGame,
    update: updateGame,
    drawGame,
    draw: drawGame,
    drawBackground,
    drawRails,
    drawNodes,
    drawHUD,
    resizeCanvas,
    setGameState,
    setScreen: setGameState,
    startGameplay,
    togglePause,
    resumeGameplay,
    restartGameplay,
  };
})(window);

(function (global) {
  "use strict";

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const ASPECT_RATIO = LOGICAL_WIDTH / LOGICAL_HEIGHT;

  const SCREENS = Object.freeze({
    MENU: "MENU",
    GAMEPLAY: "GAMEPLAY",
    LEVEL_SELECT: "LEVEL_SELECT",
    HOW_TO_PLAY: "HOW_TO_PLAY",
    SETTINGS: "SETTINGS",
  });

  const SCREEN_ELEMENT_IDS = Object.freeze({
    [SCREENS.MENU]: "screen-menu",
    [SCREENS.GAMEPLAY]: "screen-gameplay",
    [SCREENS.LEVEL_SELECT]: "screen-level-select",
    [SCREENS.HOW_TO_PLAY]: "screen-how-to-play",
    [SCREENS.SETTINGS]: "screen-settings",
  });

  const PALETTE = Object.freeze({
    bgTop: "#060b16",
    bgMid: "#0b1426",
    bgBottom: "#08101f",
    archFill: "rgba(18, 32, 58, 0.36)",
    archStroke: "rgba(125, 162, 208, 0.14)",
    archHighlight: "rgba(230, 194, 122, 0.14)",
    railWood: "#16243d",
    railEdge: "rgba(164, 194, 228, 0.24)",
    barTeal: "rgba(45, 212, 191, 0.22)",
    barGold: "rgba(230, 194, 122, 0.22)",
    teal: "#2dd4bf",
    tealSoft: "rgba(45, 212, 191, 0.32)",
    gold: "#e6c27a",
    goldSoft: "rgba(230, 194, 122, 0.30)",
    tickMuted: "rgba(155, 176, 202, 0.28)",
    tickGold: "rgba(230, 194, 122, 0.55)",
  });

  /**
   * Core game state object for Phase 1 foundation.
   */
  const gameState = {
    currentScreen: SCREENS.MENU,
    previousScreen: null,
    isInitialized: false,
    isRunning: false,
    elapsedTime: 0,
    lastFrameTime: 0,
    rafId: null,
    dpr: 1,
    settings: {
      volume: 75,
      showGuides: true,
      reducedMotion: false,
    },
    ambient: {
      inclinometerAngle: 0,
      rhythmPhase: 0,
      nodes: [
        { railIndex: 0, t: 0.22, baseRadius: 8.5, tone: "teal", phase: 0.0 },
        { railIndex: 0, t: 0.78, baseRadius: 7.5, tone: "gold", phase: 1.4 },
        { railIndex: 1, t: 0.32, baseRadius: 9.0, tone: "gold", phase: 2.3 },
        { railIndex: 1, t: 0.68, baseRadius: 8.5, tone: "teal", phase: 3.7 },
        { railIndex: 2, t: 0.26, baseRadius: 7.5, tone: "teal", phase: 4.9 },
        { railIndex: 2, t: 0.74, baseRadius: 8.0, tone: "gold", phase: 5.8 },
      ],
      rails: [
        { x: 640, y: 248, width: 520, tilt: -0.075, barCount: 13 },
        { x: 640, y: 392, width: 650, tilt: 0.06, barCount: 17 },
        { x: 640, y: 536, width: 780, tilt: -0.05, barCount: 21 },
      ],
      pulseRings: [0.0, 0.33, 0.66],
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

    Object.entries(SCREEN_ELEMENT_IDS).forEach(([screenKey, elementId]) => {
      dom.screens[screenKey] = document.getElementById(elementId);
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

    const dpr = Math.min(global.devicePixelRatio || 1, 2);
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
   * Binds DOM, keyboard, and window events once to avoid duplicate listeners.
   */
  function bindEvents() {
    if (listenersBound) {
      return;
    }
    listenersBound = true;

    global.addEventListener("resize", resizeCanvas);

    if (dom.uiOverlay) {
      dom.uiOverlay.addEventListener("click", handleOverlayClick);
      dom.uiOverlay.addEventListener("input", handleSettingsInput);
      dom.uiOverlay.addEventListener("change", handleSettingsInput);
    }

    global.addEventListener("keydown", handleKeyDown);
  }

  function handleOverlayClick(event) {
    const button = event.target.closest("[data-action='navigate']");
    if (!button) {
      return;
    }

    const targetScreen = button.getAttribute("data-screen");
    if (targetScreen && SCREENS[targetScreen]) {
      setScreen(SCREENS[targetScreen]);
    }
  }

  function handleSettingsInput(event) {
    const target = event.target;
    const settingKey = target && target.getAttribute("data-setting");
    if (!settingKey) {
      return;
    }

    if (settingKey === "volume") {
      const value = Number(target.value);
      gameState.settings.volume = Number.isFinite(value) ? value : 75;
      if (dom.volumeValue) {
        dom.volumeValue.textContent = `${gameState.settings.volume}%`;
      }
    } else if (settingKey === "showGuides") {
      gameState.settings.showGuides = Boolean(target.checked);
    } else if (settingKey === "reducedMotion") {
      gameState.settings.reducedMotion = Boolean(target.checked);
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Escape" && gameState.currentScreen !== SCREENS.MENU) {
      setScreen(SCREENS.MENU);
    }
  }

  /**
   * Switches active UI screen cleanly with transition state.
   */
  function setScreen(nextScreen) {
    if (!SCREENS[nextScreen] || nextScreen === gameState.currentScreen) {
      return;
    }

    const prevEl = dom.screens[gameState.currentScreen];
    const nextEl = dom.screens[nextScreen];

    if (prevEl) {
      prevEl.classList.remove("is-active");
      prevEl.hidden = true;
    }

    gameState.previousScreen = gameState.currentScreen;
    gameState.currentScreen = nextScreen;

    if (nextEl) {
      nextEl.hidden = false;
      // Trigger reflow so CSS opacity/transform transition plays cleanly
      void nextEl.offsetWidth;
      nextEl.classList.add("is-active");
    }
  }

  function renderMenu() {
    setScreen(SCREENS.MENU);
  }

  function renderGameplayPlaceholder() {
    setScreen(SCREENS.GAMEPLAY);
  }

  function renderLevelSelectPlaceholder() {
    setScreen(SCREENS.LEVEL_SELECT);
  }

  /**
   * Updates ambient background animation and phase timers.
   */
  function update(deltaTime) {
    const motionFactor = gameState.settings.reducedMotion ? 0.2 : 1.0;
    gameState.elapsedTime += deltaTime * motionFactor;

    const t = gameState.elapsedTime;
    gameState.ambient.inclinometerAngle = Math.sin(t * 0.48) * 0.045;
    gameState.ambient.rhythmPhase = (t * 0.22) % 1;

    for (let i = 0; i < gameState.ambient.pulseRings.length; i += 1) {
      gameState.ambient.pulseRings[i] = (gameState.ambient.pulseRings[i] + deltaTime * 0.14 * motionFactor) % 1;
    }
  }

  /**
   * Main Canvas 2D render entry point.
   */
  function draw(ctx) {
    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    drawBackdrop(ctx);
    drawAmphitheaterArchitecture(ctx);
    drawRhythmPatterns(ctx);

    if (gameState.settings.showGuides) {
      drawInclinometerMarkings(ctx);
    }

    drawMarimbaRailsAndNodes(ctx);
    drawScreenVignette(ctx);
  }

  function drawBackdrop(ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bgGrad.addColorStop(0, PALETTE.bgTop);
    bgGrad.addColorStop(0.55, PALETTE.bgMid);
    bgGrad.addColorStop(1, PALETTE.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Soft amphitheater central glow
    const centerGlow = ctx.createRadialGradient(640, 340, 40, 640, 360, 560);
    centerGlow.addColorStop(0, "rgba(25, 76, 98, 0.24)");
    centerGlow.addColorStop(0.5, "rgba(15, 32, 62, 0.14)");
    centerGlow.addColorStop(1, "rgba(6, 11, 22, 0)");
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  function drawAmphitheaterArchitecture(ctx) {
    const cx = LOGICAL_WIDTH * 0.5;
    const cy = LOGICAL_HEIGHT * 0.86;

    ctx.save();

    // Concentric terraced amphitheater arcs
    const tierRadii = [240, 330, 425, 525, 630, 740];
    tierRadii.forEach((radius, index) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 1.15, radius * 0.68, 0, Math.PI * 1.06, Math.PI * 1.94);
      ctx.strokeStyle = index % 2 === 0 ? PALETTE.archStroke : "rgba(125, 162, 208, 0.08)";
      ctx.lineWidth = index === 2 ? 1.5 : 1;
      ctx.stroke();
    });

    // Radial acoustic ribs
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

    // Subtle acoustic proscenium arch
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

    // Expanding soft acoustic pulse rings
    gameState.ambient.pulseRings.forEach((progress) => {
      const radius = 95 + progress * 380;
      const alpha = (1 - progress) * 0.14;

      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 1.28, radius * 0.68, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // Subtle rhythmic beat ticks along an upper stave curve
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

    // Outer inclinometer protractor arc (top & bottom symmetrical arcs)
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

    // Subtle plumb/horizon reference line rotating gently with ambient inclinometer angle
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

    // Small horizon diamonds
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

  function drawMarimbaRailsAndNodes(ctx) {
    const isMenu = gameState.currentScreen === SCREENS.MENU;
    const isGameplay = gameState.currentScreen === SCREENS.GAMEPLAY;
    const railOpacity = isGameplay ? 0.92 : isMenu ? 0.65 : 0.36;

    ctx.save();
    ctx.globalAlpha = railOpacity;

    gameState.ambient.rails.forEach((rail, railIdx) => {
      const dynamicTilt =
        rail.tilt + Math.sin(gameState.elapsedTime * 0.55 + railIdx * 1.1) * 0.018;

      ctx.save();
      ctx.translate(rail.x, rail.y);
      ctx.rotate(dynamicTilt);

      const halfW = rail.width * 0.5;

      // Subtle vertical resonator silhouettes underneath the rail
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

      // Main rail beam
      drawRoundedRectPath(ctx, -halfW, -6, rail.width, 12, 6);
      ctx.fillStyle = PALETTE.railWood;
      ctx.fill();
      ctx.strokeStyle = PALETTE.railEdge;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Graduated marimba key bars across the rail
      for (let b = 0; b < rail.barCount; b += 1) {
        const frac = b / Math.max(1, rail.barCount - 1);
        const bx = -halfW + 22 + frac * (rail.width - 44);
        const barH = 24 - frac * 8;
        const isGoldAccent = b % 4 === 0;

        drawRoundedRectPath(ctx, bx - 5, -barH * 0.5, 10, barH, 3);
        ctx.fillStyle = isGoldAccent ? PALETTE.barGold : PALETTE.barTeal;
        ctx.fill();
        ctx.strokeStyle = isGoldAccent ? "rgba(230, 194, 122, 0.36)" : "rgba(45, 212, 191, 0.3)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // End pivot anchors
      [-halfW + 6, halfW - 6].forEach((px) => {
        ctx.beginPath();
        ctx.arc(px, 0, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#0b1426";
        ctx.fill();
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });

      // Decorative glowing nodes poised on this rail
      gameState.ambient.nodes.forEach((node) => {
        if (node.railIndex !== railIdx) {
          return;
        }
        const osc = Math.sin(gameState.elapsedTime * 0.9 + node.phase) * 0.035;
        const clampedT = Math.max(0.12, Math.min(0.88, node.t + osc));
        const nx = -halfW + clampedT * rail.width;
        const ny = -14 + Math.cos(gameState.elapsedTime * 1.4 + node.phase) * 2.5;
        drawGlowingNode(ctx, nx, ny, node.baseRadius, node.tone);
      });

      ctx.restore();
    });

    ctx.restore();
  }

  function drawGlowingNode(ctx, x, y, radius, tone) {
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
    const deltaTime = Math.min(Math.max(rawDelta, 0), 0.1);
    gameState.lastFrameTime = timestamp;

    update(deltaTime);
    draw(dom.ctx);

    gameState.rafId = global.requestAnimationFrame(gameLoop);
  }

  /**
   * Initializes Canvas, DOM bindings, initial screen, and game loop.
   */
  function init() {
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

    // Ensure initial screen visibility matches state cleanly
    Object.entries(dom.screens).forEach(([screenKey, el]) => {
      if (!el) {
        return;
      }
      const isInitial = screenKey === gameState.currentScreen;
      el.hidden = !isInitial;
      el.classList.toggle("is-active", isInitial);
    });

    gameState.isInitialized = true;
    gameState.isRunning = true;
    gameState.lastFrameTime = 0;

    draw(dom.ctx);
    gameState.rafId = global.requestAnimationFrame(gameLoop);
  }

  global.MarimbaGame = {
    SCREENS,
    gameState,
    init,
    update,
    draw,
    setScreen,
    renderMenu,
    renderGameplayPlaceholder,
    renderLevelSelectPlaceholder,
    resizeCanvas,
  };
})(window);

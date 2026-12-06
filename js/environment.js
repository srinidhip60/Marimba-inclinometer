(function (root, factory) {
  const config =
    typeof module === "object" && module.exports
      ? require("./config.js")
      : root.MarimbaConfig;
  const exported = factory(config);
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.MarimbaEnvironment = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  "use strict";

  const LOGICAL_WIDTH = Config.LOGICAL_WIDTH;
  const LOGICAL_HEIGHT = Config.LOGICAL_HEIGHT;
  const PALETTE = Config.PALETTE;
  const ENV = Config.ENVIRONMENT_CONFIG;

  const staticLayerCache = {
    amphitheaterNormal: null,
    amphitheaterFinale: null,
    stageDeck: null,
  };

  function createStaticCanvas(drawFn) {
    if (typeof document === "undefined" || typeof document.createElement !== "function") {
      return null;
    }
    try {
      const layer = document.createElement("canvas");
      layer.width = LOGICAL_WIDTH;
      layer.height = LOGICAL_HEIGHT;
      const layerCtx = layer.getContext("2d");
      if (!layerCtx) {
        return null;
      }
      drawFn(layerCtx);
      return layer;
    } catch (_err) {
      return null;
    }
  }

  /**
   * Deterministic pseudo-random helper in [0, 1) so particle layout is balanced across refreshes.
   */
  function seededUnit(index, salt) {
    const x = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * Creates the pre-allocated background animation state (particles, pulses, ambient lighting phase).
   */
  function createBackgroundState(customEnvConfig) {
    const cfg = customEnvConfig || ENV;
    const count = cfg.particleCount || 34;
    const particles = [];

    for (let i = 0; i < count; i += 1) {
      const r1 = seededUnit(i, 1.1);
      const r2 = seededUnit(i, 2.3);
      const r3 = seededUnit(i, 3.7);
      const r4 = seededUnit(i, 5.1);
      const r5 = seededUnit(i, 7.9);

      const radius =
        cfg.particleMinRadius + r3 * (cfg.particleMaxRadius - cfg.particleMinRadius);
      const speedY =
        cfg.particleMinSpeed + r4 * (cfg.particleMaxSpeed - cfg.particleMinSpeed);

      particles.push({
        x: r1 * LOGICAL_WIDTH,
        y: r2 * LOGICAL_HEIGHT,
        radius,
        speedY,
        driftAmp: 5 + r5 * 10,
        driftFreq: 0.35 + r4 * 0.45,
        phase: r5 * Math.PI * 2,
        tone: i % 3 === 0 ? "gold" : "teal",
        baseAlpha: 0.24 + r3 * 0.36,
      });
    }

    return {
      elapsedTime: 0,
      lightingPhase: 0,
      goldMix: 0.5,
      inclinometerAngle: 0,
      pulseRings: Config.AMBIENT_SCENE.pulseRings.slice(),
      particles,
    };
  }

  /**
   * Advances ambient lighting transitions, acoustic pulse rings, and drifting light particles.
   */
  function updateBackground(bgState, deltaTime, settings) {
    if (!bgState) {
      return;
    }

    const reduced = Boolean(settings && settings.reducedMotion);
    const motionFactor = reduced ? 0.2 : 1.0;
    const dt = Math.max(0, Number(deltaTime) || 0) * motionFactor;

    bgState.elapsedTime += dt;
    bgState.lightingPhase += dt * ENV.ambientTransitionSpeed;
    bgState.goldMix = 0.5 + 0.5 * Math.sin(bgState.lightingPhase);
    bgState.inclinometerAngle = Math.sin(bgState.elapsedTime * 0.48) * 0.045;

    for (let i = 0; i < bgState.pulseRings.length; i += 1) {
      bgState.pulseRings[i] = (bgState.pulseRings[i] + dt * 0.14) % 1;
    }

    for (let i = 0; i < bgState.particles.length; i += 1) {
      const p = bgState.particles[i];
      p.y -= p.speedY * dt;
      p.x += Math.sin(bgState.elapsedTime * p.driftFreq + p.phase) * p.driftAmp * dt;

      if (p.y < -16) {
        p.y = LOGICAL_HEIGHT + 16;
      }
      if (p.x < -16) {
        p.x = LOGICAL_WIDTH + 16;
      } else if (p.x > LOGICAL_WIDTH + 16) {
        p.x = -16;
      }
    }
  }

  function drawStaticMidnightBase(ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bgGrad.addColorStop(0, "#040812");
    bgGrad.addColorStop(0.52, "#091326");
    bgGrad.addColorStop(1, "#060c19");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  function drawMidnightAtmosphere(ctx, bgState, skipBaseFill) {
    const goldMix = bgState ? bgState.goldMix : 0.5;
    if (!skipBaseFill) {
      drawStaticMidnightBase(ctx);
    }

    // Subtle deep dome vignette glow shifting gently between midnight teal and warm bronze
    const domeGlow = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.42,
      50,
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.46,
      650
    );
    const tealAlpha = 0.17 + (1 - goldMix) * 0.07;
    const goldAlpha = 0.04 + goldMix * 0.05;
    domeGlow.addColorStop(0, `rgba(22, 68, 92, ${tealAlpha.toFixed(3)})`);
    domeGlow.addColorStop(0.55, `rgba(18, 34, 62, ${(0.14 + goldAlpha).toFixed(3)})`);
    domeGlow.addColorStop(1, "rgba(4, 8, 18, 0)");
    ctx.fillStyle = domeGlow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  function drawDecorativeMarimbaWing(ctx, side, time) {
    const isLeft = side === "left";
    const anchorX = isLeft ? 88 : LOGICAL_WIDTH - 88;
    const anchorY = 398;
    const tilt = isLeft ? -0.18 : 0.18;
    const wingWidth = 148;
    const keyCount = 9;

    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.rotate(tilt);

    // Soft cast shadow behind decorative instrument wing
    ctx.fillStyle = "rgba(3, 7, 16, 0.48)";
    ctx.fillRect(-wingWidth * 0.5 - 4, -8, wingWidth + 8, 96);

    // Graduated brass-trimmed resonator tubes descending beneath the wing frame
    for (let i = 0; i < keyCount; i += 1) {
      const frac = i / (keyCount - 1);
      const x = -wingWidth * 0.44 + frac * (wingWidth * 0.88);
      const lengthOrder = isLeft ? 1 - frac : frac;
      const tubeHeight = 24 + lengthOrder * 48;

      ctx.fillStyle = "rgba(13, 25, 48, 0.72)";
      ctx.fillRect(x - 3.5, 4, 7, tubeHeight);
      ctx.strokeStyle =
        i % 3 === 0 ? "rgba(230, 194, 122, 0.16)" : "rgba(45, 212, 191, 0.14)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 3.5, 4, 7, tubeHeight);

      // Resonator cap ring
      ctx.fillStyle = "rgba(230, 194, 122, 0.22)";
      ctx.fillRect(x - 4.5, 4 + tubeHeight - 2, 9, 2);
    }

    // Horizontal marimba wing chassis bar
    ctx.fillStyle = "rgba(18, 32, 58, 0.88)";
    ctx.fillRect(-wingWidth * 0.5, -6, wingWidth, 10);
    ctx.strokeStyle = "rgba(148, 179, 214, 0.2)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-wingWidth * 0.5, -6, wingWidth, 10);

    // Marimba rosewood/slate key bars with subtle breathing shimmer
    for (let i = 0; i < keyCount; i += 1) {
      const frac = i / (keyCount - 1);
      const x = -wingWidth * 0.44 + frac * (wingWidth * 0.88);
      const lengthOrder = isLeft ? 1 - frac : frac;
      const barHeight = 16 + lengthOrder * 10;
      const shimmer = 0.5 + 0.5 * Math.sin(time * 1.1 + i * 0.55 + (isLeft ? 0 : 1.7));
      const isGold = i % 3 === 0;

      ctx.fillStyle = isGold
        ? `rgba(230, 194, 122, ${(0.1 + shimmer * 0.08).toFixed(3)})`
        : `rgba(45, 212, 191, ${(0.09 + shimmer * 0.08).toFixed(3)})`;
      ctx.fillRect(x - 4, -barHeight * 0.5, 8, barHeight);
      ctx.strokeStyle = isGold
        ? "rgba(230, 194, 122, 0.25)"
        : "rgba(45, 212, 191, 0.22)";
      ctx.lineWidth = 0.9;
      ctx.strokeRect(x - 4, -barHeight * 0.5, 8, barHeight);
    }

    ctx.restore();
  }

  function drawMusicalWaves(ctx, bgState) {
    const time = bgState ? bgState.elapsedTime : 0;
    const goldMix = bgState ? bgState.goldMix : 0.5;
    const cx = LOGICAL_WIDTH * 0.5;
    const cy = LOGICAL_HEIGHT * 0.5;

    ctx.save();

    // Expanding elliptical acoustic resonance rings
    if (bgState && Array.isArray(bgState.pulseRings)) {
      bgState.pulseRings.forEach((progress) => {
        const radius = 95 + progress * 390;
        const alpha = (1 - progress) * 0.13;

        ctx.beginPath();
        ctx.ellipse(cx, cy, radius * 1.28, radius * 0.68, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.15;
        ctx.stroke();
      });
    }

    // Subtle flowing musical sine-wave ribbons across upper/lower background bands
    const waveBands = [
      { yBase: 142, amp: 8, freq: 0.0085, speed: 0.9, tone: "gold", alpha: 0.075 + goldMix * 0.035 },
      { yBase: 362, amp: 12, freq: 0.0065, speed: -0.7, tone: "teal", alpha: 0.065 + (1 - goldMix) * 0.03 },
      { yBase: 565, amp: 7, freq: 0.009, speed: 0.6, tone: "teal", alpha: 0.06 },
    ];

    waveBands.forEach((band, idx) => {
      ctx.beginPath();
      for (let x = 70; x <= LOGICAL_WIDTH - 70; x += 24) {
        const envelope = Math.sin(((x - 70) / (LOGICAL_WIDTH - 140)) * Math.PI);
        const y =
          band.yBase +
          Math.sin(x * band.freq + time * band.speed + idx * 1.4) * band.amp * envelope;
        if (x === 70) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle =
        band.tone === "gold"
          ? `rgba(230, 194, 122, ${band.alpha.toFixed(3)})`
          : `rgba(45, 212, 191, ${band.alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // Upper acoustic beat-tick crown arc
    const beatTicks = 24;
    const staveRadiusX = 468;
    const staveRadiusY = 234;
    for (let i = 0; i <= beatTicks; i += 1) {
      const frac = i / beatTicks;
      const angle = Math.PI * 1.18 + frac * (Math.PI * 0.64);
      const isAccent = i % 4 === 0;
      const wave = Math.sin(time * 1.7 - i * 0.45) * 0.5 + 0.5;
      const tickLen = (isAccent ? 12 : 6) + wave * 4;

      const x1 = cx + Math.cos(angle) * staveRadiusX;
      const y1 = 360 + Math.sin(angle) * staveRadiusY;
      const x2 = cx + Math.cos(angle) * (staveRadiusX + tickLen);
      const y2 = 360 + Math.sin(angle) * (staveRadiusY + tickLen);

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = isAccent
        ? `rgba(230, 194, 122, ${(0.17 + wave * 0.2).toFixed(3)})`
        : `rgba(45, 212, 191, ${(0.09 + wave * 0.13).toFixed(3)})`;
      ctx.lineWidth = isAccent ? 1.5 : 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawInclinometerMarkings(ctx, bgState) {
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
    ctx.rotate(bgState ? bgState.inclinometerAngle : 0);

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

  function drawStaticAmphitheaterGeometry(ctx, isGrandFinale) {
    drawStaticMidnightBase(ctx);

    const cx = LOGICAL_WIDTH * 0.5;
    const cy = LOGICAL_HEIGHT * 0.88;

    ctx.save();

    // Curved amphitheater seating tiers with recessed riser shadows
    const tierRadii = [235, 315, 400, 490, 585, 685, 785];
    tierRadii.forEach((radius, index) => {
      const rx = radius * 1.15;
      const ry = radius * 0.67;

      // Soft riser depth shadow below tier arc
      ctx.beginPath();
      ctx.ellipse(cx, cy + 5, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = "rgba(2, 6, 15, 0.55)";
      ctx.lineWidth = 6;
      ctx.stroke();

      // Main terrace arc
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle =
        index % 2 === 0
          ? "rgba(125, 162, 208, 0.15)"
          : "rgba(230, 194, 122, 0.085)";
      ctx.lineWidth = index === 3 ? 1.5 : 1;
      ctx.stroke();
    });

    // Radial structural colonnade ribs
    const ribCount = 14;
    for (let i = 0; i <= ribCount; i += 1) {
      const angle = Math.PI * 1.06 + (i / ribCount) * (Math.PI * 0.88);
      const innerR = 230;
      const outerR = 790;
      const x1 = cx + Math.cos(angle) * innerR * 1.15;
      const y1 = cy + Math.sin(angle) * innerR * 0.67;
      const x2 = cx + Math.cos(angle) * outerR * 1.15;
      const y2 = cy + Math.sin(angle) * outerR * 0.67;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle =
        i % 2 === 0 ? "rgba(110, 148, 196, 0.08)" : "rgba(45, 212, 191, 0.045)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Grand twin proscenium acoustic canopy arches
    ctx.beginPath();
    ctx.ellipse(cx, 376, 545, 308, 0, Math.PI * 1.03, Math.PI * 1.97);
    ctx.strokeStyle = "rgba(230, 194, 122, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(cx, 384, 520, 290, 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.strokeStyle = "rgba(45, 212, 191, 0.13)";
    ctx.lineWidth = 1;
    ctx.stroke();

    if (isGrandFinale) {
      ctx.beginPath();
      ctx.ellipse(cx, 368, 574, 326, 0, Math.PI * 1.02, Math.PI * 1.98);
      ctx.strokeStyle = "rgba(230, 194, 122, 0.28)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Draws the midnight-blue curved amphitheater architecture, decorative marimba wings, and wave motifs.
   */
  function drawAmphitheater(ctx, bgState, settings, options) {
    if (!ctx) {
      return;
    }

    const isGrandFinale = Boolean(options && options.grandFinale);
    const cacheKey = isGrandFinale ? "amphitheaterFinale" : "amphitheaterNormal";
    if (!staticLayerCache[cacheKey]) {
      staticLayerCache[cacheKey] = createStaticCanvas((layerCtx) => {
        drawStaticAmphitheaterGeometry(layerCtx, isGrandFinale);
      });
    }

    if (staticLayerCache[cacheKey]) {
      ctx.drawImage(staticLayerCache[cacheKey], 0, 0);
      drawMidnightAtmosphere(ctx, bgState, true);
    } else {
      drawStaticAmphitheaterGeometry(ctx, isGrandFinale);
      drawMidnightAtmosphere(ctx, bgState, true);
    }

    const cx = LOGICAL_WIDTH * 0.5;
    const time = bgState ? bgState.elapsedTime : 0;

    // Animated medallions for Level 5 Grand Finale crown arch
    if (isGrandFinale) {
      ctx.save();
      const medallionCount = 12;
      for (let m = 0; m <= medallionCount; m += 1) {
        const ang = Math.PI * 1.08 + (m / medallionCount) * (Math.PI * 0.84);
        const mx = cx + Math.cos(ang) * 560;
        const my = 372 + Math.sin(ang) * 316;
        const glowPulse = 0.45 + 0.35 * Math.sin(time * 2.1 + m * 0.5);

        ctx.beginPath();
        ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
        ctx.fillStyle =
          m % 2 === 0
            ? `rgba(230, 194, 122, ${glowPulse.toFixed(3)})`
            : `rgba(45, 212, 191, ${glowPulse.toFixed(3)})`;
        ctx.fill();
      }
      ctx.restore();
    }

    // Decorative flanking marimba instruments on outer amphitheater wings
    drawDecorativeMarimbaWing(ctx, "left", time);
    drawDecorativeMarimbaWing(ctx, "right", time);

    // Subtle musical wave patterns and acoustic beat arc
    drawMusicalWaves(ctx, bgState);

    if (!settings || settings.showGuides) {
      drawInclinometerMarkings(ctx, bgState);
    }
  }

  function drawStaticStageGeometry(ctx) {
    const floor = ENV.stageFloor;
    const cx = floor.centerX;
    const cy = floor.centerY;
    const rx = floor.radiusX;
    const ry = floor.radiusY;

    ctx.save();

    // Deep ambient shadow beneath stage pedestal
    const underShadow = ctx.createRadialGradient(cx, cy + 20, rx * 0.25, cx, cy + 24, rx * 1.08);
    underShadow.addColorStop(0, "rgba(2, 5, 12, 0.72)");
    underShadow.addColorStop(0.7, "rgba(2, 5, 12, 0.35)");
    underShadow.addColorStop(1, "rgba(2, 5, 12, 0)");
    ctx.fillStyle = underShadow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, rx * 1.08, ry * 1.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stage apron drop thickness
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(cx - rx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fillStyle = "#081122";
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 162, 208, 0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Main elliptical stage floor deck
    const deckGrad = ctx.createRadialGradient(cx, cy - 18, 30, cx, cy, rx);
    deckGrad.addColorStop(0, "#12213d");
    deckGrad.addColorStop(0.58, "#0c172d");
    deckGrad.addColorStop(1, "#081020");

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = deckGrad;
    ctx.fill();

    // Clip perspective floor planking and inlays cleanly inside the stage ellipse
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - 1, ry - 1, 0, 0, Math.PI * 2);
    ctx.clip();

    // Subtle radial marimba-deck floor seams converging to vanishing point
    const seamCount = 14;
    for (let i = 0; i <= seamCount; i += 1) {
      const frac = i / seamCount;
      const edgeX = cx - rx + frac * (rx * 2);
      ctx.beginPath();
      ctx.moveTo(cx + (edgeX - cx) * 0.25, cy - ry);
      ctx.lineTo(edgeX, cy + ry);
      ctx.strokeStyle = "rgba(148, 179, 214, 0.065)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Concentric inlaid acoustic brass & teal floor rings
    [0.84, 0.62, 0.38].forEach((scale, idx) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, rx * scale, ry * scale, 0, 0, Math.PI * 2);
      ctx.strokeStyle =
        idx === 1 ? "rgba(230, 194, 122, 0.14)" : "rgba(45, 212, 191, 0.11)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Soft center-stage light pool reflection on floor
    const floorSheen = ctx.createRadialGradient(cx, cy - 8, 12, cx, cy, rx * 0.52);
    floorSheen.addColorStop(0, "rgba(45, 212, 191, 0.085)");
    floorSheen.addColorStop(0.55, "rgba(230, 194, 122, 0.045)");
    floorSheen.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = floorSheen;
    ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

    ctx.restore();

    // Stage floor outer rim stroke
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(230, 194, 122, 0.22)";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws the elliptical amphitheater stage deck, perspective floor seams, inlays, and recessed footlights.
   */
  function drawStage(ctx, bgState) {
    if (!ctx) {
      return;
    }

    if (!staticLayerCache.stageDeck) {
      staticLayerCache.stageDeck = createStaticCanvas((layerCtx) => {
        drawStaticStageGeometry(layerCtx);
      });
    }

    if (staticLayerCache.stageDeck) {
      ctx.drawImage(staticLayerCache.stageDeck, 0, 0);
    } else {
      drawStaticStageGeometry(ctx);
    }

    const floor = ENV.stageFloor;
    const cx = floor.centerX;
    const cy = floor.centerY;
    const rx = floor.radiusX;
    const ry = floor.radiusY;
    const time = bgState ? bgState.elapsedTime : 0;

    ctx.save();

    // Recessed glowing stage footlights along front arc
    const footlightCount = 7;
    for (let i = 0; i < footlightCount; i += 1) {
      const angle = Math.PI * 0.16 + (i / (footlightCount - 1)) * (Math.PI * 0.68);
      const lx = cx + Math.cos(angle) * (rx * 0.96);
      const ly = cy + Math.sin(angle) * (ry * 0.96);
      const pulse = 0.6 + 0.4 * Math.sin(time * 1.4 + i * 0.9);
      const isGold = i % 2 === 1;

      const glow = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, 16);
      glow.addColorStop(
        0,
        isGold
          ? `rgba(230, 194, 122, ${(0.34 * pulse).toFixed(3)})`
          : `rgba(45, 212, 191, ${(0.32 * pulse).toFixed(3)})`
      );
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = isGold ? PALETTE.gold : PALETTE.teal;
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Draws volumetric stage spotlights, ambient gold/teal light transitions, and arch sconces.
   */
  function drawLighting(ctx, bgState, options) {
    if (!ctx) {
      return;
    }

    const isGrandFinale = Boolean(options && options.grandFinale);
    const time = bgState ? bgState.elapsedTime : 0;
    const goldMix = bgState ? bgState.goldMix : 0.5;

    ctx.save();

    // Upper crown ambient warm gold bloom modulated gently over time
    const crownAlpha = 0.065 + goldMix * 0.045;
    const crownGlow = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      90,
      12,
      LOGICAL_WIDTH * 0.5,
      125,
      390
    );
    crownGlow.addColorStop(0, `rgba(230, 194, 122, ${crownAlpha.toFixed(3)})`);
    crownGlow.addColorStop(1, "rgba(230, 194, 122, 0)");
    ctx.fillStyle = crownGlow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Volumetric spotlight beams descending softly from overhead amphitheater rig
    ENV.spotlights.forEach((spot) => {
      const sway = Math.sin(time * 0.35 + spot.phase) * 26;
      const targetX = spot.targetX + sway;
      const isGold = spot.tone === "gold";
      const intensity = isGold
        ? 0.045 + goldMix * 0.032
        : 0.042 + (1 - goldMix) * 0.028;

      const beamGrad = ctx.createLinearGradient(spot.x, spot.y, targetX, spot.targetY);
      beamGrad.addColorStop(
        0,
        isGold
          ? `rgba(230, 194, 122, ${(intensity * 1.45).toFixed(3)})`
          : `rgba(45, 212, 191, ${(intensity * 1.45).toFixed(3)})`
      );
      beamGrad.addColorStop(
        0.55,
        isGold
          ? `rgba(230, 194, 122, ${(intensity * 0.45).toFixed(3)})`
          : `rgba(45, 212, 191, ${(intensity * 0.45).toFixed(3)})`
      );
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.beginPath();
      ctx.moveTo(spot.x - 14, spot.y);
      ctx.lineTo(spot.x + 14, spot.y);
      ctx.lineTo(targetX + spot.width * 0.5, spot.targetY);
      ctx.lineTo(targetX - spot.width * 0.5, spot.targetY);
      ctx.closePath();
      ctx.fillStyle = beamGrad;
      ctx.fill();

      // Overhead emitter lens halo
      const lampHalo = ctx.createRadialGradient(spot.x, spot.y + 8, 1, spot.x, spot.y + 8, 34);
      lampHalo.addColorStop(
        0,
        isGold ? "rgba(230, 194, 122, 0.5)" : "rgba(45, 212, 191, 0.48)"
      );
      lampHalo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = lampHalo;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y + 8, 34, 0, Math.PI * 2);
      ctx.fill();
    });

    // Subtle lateral teal/gold wing accent glows framing the decorative marimba wings
    [
      { x: 92, y: 380, color: "45, 212, 191", alpha: 0.08 + (1 - goldMix) * 0.04 },
      { x: LOGICAL_WIDTH - 92, y: 380, color: "230, 194, 122", alpha: 0.07 + goldMix * 0.04 },
    ].forEach((wingGlow) => {
      const grad = ctx.createRadialGradient(wingGlow.x, wingGlow.y, 8, wingGlow.x, wingGlow.y, 175);
      grad.addColorStop(0, `rgba(${wingGlow.color}, ${wingGlow.alpha.toFixed(3)})`);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(wingGlow.x, wingGlow.y, 175, 0, Math.PI * 2);
      ctx.fill();
    });

    // Special final-level Grand Amphitheater stage lighting & sweeping cross-beams (Level 5)
    if (isGrandFinale) {
      const finaleBloom = ctx.createRadialGradient(
        LOGICAL_WIDTH * 0.5,
        340,
        24,
        LOGICAL_WIDTH * 0.5,
        340,
        460
      );
      finaleBloom.addColorStop(0, `rgba(230, 194, 122, ${(0.08 + goldMix * 0.05).toFixed(3)})`);
      finaleBloom.addColorStop(0.55, `rgba(45, 212, 191, ${(0.06 + (1 - goldMix) * 0.04).toFixed(3)})`);
      finaleBloom.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = finaleBloom;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      [
        { x: 165, targetX: 790 + Math.sin(time * 0.65) * 75, rgb: "230, 194, 122" },
        { x: LOGICAL_WIDTH - 165, targetX: 490 - Math.sin(time * 0.65) * 75, rgb: "45, 212, 191" },
      ].forEach((beam) => {
        const g = ctx.createLinearGradient(beam.x, 0, beam.targetX, 620);
        g.addColorStop(0, `rgba(${beam.rgb}, 0.12)`);
        g.addColorStop(0.6, `rgba(${beam.rgb}, 0.045)`);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.beginPath();
        ctx.moveTo(beam.x - 10, 0);
        ctx.lineTo(beam.x + 10, 0);
        ctx.lineTo(beam.targetX + 110, 620);
        ctx.lineTo(beam.targetX - 110, 620);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
      });
    }

    ctx.restore();
  }

  /**
   * Draws slowly drifting glowing light particles while keeping the central playfield uncluttered.
   */
  function drawParticles(ctx, bgState) {
    if (!ctx || !bgState || !Array.isArray(bgState.particles)) {
      return;
    }

    const time = bgState.elapsedTime || 0;

    ctx.save();

    for (let i = 0; i < bgState.particles.length; i += 1) {
      const p = bgState.particles[i];
      const twinkle = 0.6 + 0.4 * Math.sin(time * 1.6 + p.phase);

      // Slightly soften particles crossing the central gameplay rails so nodes remain dominant
      const inCenterZone =
        p.x > 220 && p.x < LOGICAL_WIDTH - 220 && p.y > 140 && p.y < 590;
      const alpha = p.baseAlpha * twinkle * (inCenterZone ? 0.58 : 1.0);

      const isGold = p.tone === "gold";
      const rgb = isGold ? "230, 194, 122" : "45, 212, 191";
      const glowRadius = p.radius * 4.2;

      const halo = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, glowRadius);
      halo.addColorStop(0, `rgba(${rgb}, ${(alpha * 0.55).toFixed(3)})`);
      halo.addColorStop(1, `rgba(${rgb}, 0)`);

      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(${rgb}, ${Math.min(0.85, alpha * 1.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  return {
    createBackgroundState,
    updateBackground,
    drawAmphitheater,
    drawStage,
    drawLighting,
    drawParticles,
  };
});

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

  const PARTICLE_COUNT = 44;

  function createParticle(index) {
    const seedA = Math.sin(index * 12.9898 + 1.23) * 43758.5453;
    const seedB = Math.sin(index * 78.233 + 4.56) * 24634.6345;
    const randA = seedA - Math.floor(seedA);
    const randB = seedB - Math.floor(seedB);
    const isGold = index % 3 === 0;

    return {
      x: randA * LOGICAL_WIDTH,
      y: randB * LOGICAL_HEIGHT,
      baseX: randA * LOGICAL_WIDTH,
      radius: 1.2 + (index % 4) * 0.65,
      speedY: 7 + (index % 5) * 3.2,
      driftAmp: 10 + (index % 4) * 6,
      driftFreq: 0.35 + (index % 5) * 0.12,
      phase: index * 0.73,
      twinkleSpeed: 0.9 + (index % 6) * 0.25,
      baseAlpha: 0.24 + (index % 4) * 0.11,
      tone: isGold ? "gold" : "teal",
    };
  }

  /**
   * Creates the pre-allocated state for amphitheater background animations.
   */
  function createEnvironmentState() {
    const particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      particles.push(createParticle(i));
    }

    return {
      time: 0,
      lightingPhase: 0,
      wavePhase: 0,
      inclinometerAngle: 0,
      pulseRings: Config.AMBIENT_SCENE.pulseRings.slice(),
      particles,
      spotlights: [
        { x: 250, y: 24, targetX: 460, targetY: 590, width: 220, tone: "teal", phase: 0.0 },
        { x: 640, y: 12, targetX: 640, targetY: 585, width: 320, tone: "gold", phase: 1.5 },
        { x: 1030, y: 24, targetX: 820, targetY: 590, width: 220, tone: "teal", phase: 3.1 },
      ],
      footlights: [
        { x: 350, y: 632, tone: "teal", phase: 0.2 },
        { x: 485, y: 644, tone: "gold", phase: 1.1 },
        { x: 640, y: 648, tone: "teal", phase: 2.0 },
        { x: 795, y: 644, tone: "gold", phase: 2.9 },
        { x: 930, y: 632, tone: "teal", phase: 3.8 },
      ],
    };
  }

  /**
   * Advances particles, ambient lighting transitions, and wave timers smoothly.
   */
  function updateBackground(deltaTime, envState, options) {
    if (!envState) {
      return;
    }

    const isPaused = Boolean(options && options.isPaused);
    if (isPaused) {
      return;
    }

    const reducedMotion = Boolean(options && options.reducedMotion);
    const motionFactor = reducedMotion ? 0.2 : 1.0;
    const dt = Math.max(0, Number(deltaTime) || 0) * motionFactor;

    envState.time += dt;
    envState.lightingPhase = (envState.lightingPhase + dt * 0.24) % (Math.PI * 2);
    envState.wavePhase = (envState.wavePhase + dt * 1.15) % (Math.PI * 2);
    envState.inclinometerAngle = Math.sin(envState.time * 0.48) * 0.045;

    for (let i = 0; i < envState.pulseRings.length; i += 1) {
      envState.pulseRings[i] = (envState.pulseRings[i] + dt * 0.14) % 1;
    }

    const particles = envState.particles;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.y -= p.speedY * dt;
      if (p.y < -18) {
        p.y = LOGICAL_HEIGHT + 18;
      }
      p.x = p.baseX + Math.sin(envState.time * p.driftFreq + p.phase) * p.driftAmp;
      if (p.x < -16) {
        p.x += LOGICAL_WIDTH + 32;
      } else if (p.x > LOGICAL_WIDTH + 16) {
        p.x -= LOGICAL_WIDTH + 32;
      }
    }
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
   * Draws a flanking decorative marimba resonator tower on the left or right stage wing.
   */
  function drawDecorativeMarimbaWing(ctx, side, time) {
    const isLeft = side < 0;
    const anchorX = isLeft ? 88 : LOGICAL_WIDTH - 88;
    const topY = 175;
    const keyCount = 9;
    const shimmer = 0.5 + 0.5 * Math.sin(time * 0.8 + (isLeft ? 0 : 1.7));

    ctx.save();
    ctx.translate(anchorX, topY);

    // Soft cast shadow behind instrument wing
    ctx.fillStyle = "rgba(2, 6, 15, 0.42)";
    drawRoundedRectPath(ctx, -46, 14, 92, 340, 16);
    ctx.fill();

    // Vertical acoustic frame rails
    const frameX = isLeft ? -26 : 20;
    ctx.fillStyle = "rgba(14, 25, 48, 0.84)";
    ctx.strokeStyle = "rgba(148, 179, 214, 0.16)";
    ctx.lineWidth = 1.2;
    drawRoundedRectPath(ctx, frameX, 0, 6, 336, 3);
    ctx.fill();
    ctx.stroke();

    // Graduated horizontal marimba bars and resonator tubes
    for (let i = 0; i < keyCount; i += 1) {
      const frac = i / (keyCount - 1);
      const y = 24 + i * 34;
      const barWidth = 48 + frac * 34;
      const barX = isLeft ? -barWidth * 0.42 : -barWidth * 0.58;
      const isGold = i % 3 === 0;
      const tubeLen = 18 + frac * 14;

      // Resonator pipe silhouette
      const pipeX = isLeft ? barX + barWidth - 10 : barX + 2;
      ctx.fillStyle = "rgba(10, 19, 36, 0.72)";
      ctx.fillRect(pipeX, y + 6, 8, tubeLen);
      ctx.strokeStyle = isGold
        ? "rgba(230, 194, 122, 0.16)"
        : "rgba(45, 212, 191, 0.16)";
      ctx.lineWidth = 1;
      ctx.strokeRect(pipeX, y + 6, 8, tubeLen);

      // Marimba wooden/slate slat
      drawRoundedRectPath(ctx, barX, y - 6, barWidth, 12, 4);
      ctx.fillStyle = isGold
        ? `rgba(230, 194, 122, ${(0.14 + shimmer * 0.06).toFixed(3)})`
        : `rgba(45, 212, 191, ${(0.12 + shimmer * 0.06).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = isGold
        ? "rgba(230, 194, 122, 0.32)"
        : "rgba(45, 212, 191, 0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Brass node pin
      const pinX = isLeft ? barX + 8 : barX + barWidth - 8;
      ctx.beginPath();
      ctx.arc(pinX, y, 2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(230, 194, 122, 0.65)";
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Draws subtle musical wave ribbons and curved harmonic staves across the amphitheater backdrop.
   */
  function drawMusicalWaves(ctx, envState) {
    const cx = LOGICAL_WIDTH * 0.5;
    const wavePhase = envState ? envState.wavePhase : 0;
    const time = envState ? envState.time : 0;

    ctx.save();

    // Flowing harmonic wave ribbons
    const waves = [
      { yBase: 260, amp: 14, freq: 0.0085, speed: 1.0, color: "rgba(45, 212, 191, 0.11)" },
      { yBase: 345, amp: 18, freq: 0.0068, speed: -0.8, color: "rgba(230, 194, 122, 0.085)" },
      { yBase: 430, amp: 12, freq: 0.0105, speed: 0.65, color: "rgba(45, 212, 191, 0.09)" },
    ];

    waves.forEach((wave, idx) => {
      ctx.beginPath();
      for (let x = 90; x <= LOGICAL_WIDTH - 90; x += 24) {
        const envelope = Math.sin(((x - 90) / (LOGICAL_WIDTH - 180)) * Math.PI);
        const y =
          wave.yBase +
          Math.sin(x * wave.freq + wavePhase * wave.speed + idx * 1.4) *
            wave.amp *
            envelope;
        if (x === 90) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = wave.color;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });

    // Expanding subtle resonance pulse ellipses
    const pulseRings = envState ? envState.pulseRings : Config.AMBIENT_SCENE.pulseRings;
    pulseRings.forEach((progress) => {
      const radius = 105 + progress * 390;
      const alpha = (1 - progress) * 0.13;
      ctx.beginPath();
      ctx.ellipse(cx, LOGICAL_HEIGHT * 0.5, radius * 1.28, radius * 0.66, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // Upper acoustic beat stave ticks
    const beatTicks = 28;
    const staveRadiusX = 480;
    const staveRadiusY = 236;
    for (let i = 0; i <= beatTicks; i += 1) {
      const frac = i / beatTicks;
      const angle = Math.PI * 1.16 + frac * (Math.PI * 0.68);
      const isAccent = i % 4 === 0;
      const pulse = Math.sin(time * 1.7 - i * 0.42) * 0.5 + 0.5;
      const tickLen = (isAccent ? 13 : 6) + pulse * 4;

      const x1 = cx + Math.cos(angle) * staveRadiusX;
      const y1 = 362 + Math.sin(angle) * staveRadiusY;
      const x2 = cx + Math.cos(angle) * (staveRadiusX + tickLen);
      const y2 = 362 + Math.sin(angle) * (staveRadiusY + tickLen);

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = isAccent
        ? `rgba(230, 194, 122, ${(0.16 + pulse * 0.2).toFixed(3)})`
        : `rgba(45, 212, 191, ${(0.09 + pulse * 0.13).toFixed(3)})`;
      ctx.lineWidth = isAccent ? 1.5 : 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Draws the midnight-blue amphitheater vault, curved seating tiers, arches, decorative marimbas, and musical waves.
   */
  function drawAmphitheater(ctx, envState) {
    if (!ctx) {
      return;
    }

    const cx = LOGICAL_WIDTH * 0.5;
    const cy = LOGICAL_HEIGHT * 0.88;
    const time = envState ? envState.time : 0;

    // 1. Midnight-blue atmospheric backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bgGrad.addColorStop(0, "#040812");
    bgGrad.addColorStop(0.45, PALETTE.bgMid);
    bgGrad.addColorStop(0.85, "#071020");
    bgGrad.addColorStop(1, "#040710");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.save();

    // 2. Large curved amphitheater seating tiers with subtle terraced shadow depth
    const tierRadii = [235, 315, 400, 490, 585, 685, 790];
    tierRadii.forEach((radius, index) => {
      const rx = radius * 1.18;
      const ry = radius * 0.68;

      // Soft terrace riser shadow
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = "rgba(2, 5, 12, 0.55)";
      ctx.lineWidth = 5;
      ctx.stroke();

      // Main curved stone/acoustic tier edge
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle =
        index % 2 === 0 ? PALETTE.archStroke : "rgba(125, 162, 208, 0.08)";
      ctx.lineWidth = index === 2 || index === 4 ? 1.5 : 1;
      ctx.stroke();
    });

    // Radial aisle ribs sweeping up the curved tiers
    const ribCount = 14;
    for (let i = 0; i <= ribCount; i += 1) {
      const angle = Math.PI * 1.07 + (i / ribCount) * (Math.PI * 0.86);
      const innerR = 230;
      const outerR = 795;
      const x1 = cx + Math.cos(angle) * innerR * 1.18;
      const y1 = cy + Math.sin(angle) * innerR * 0.68;
      const x2 = cx + Math.cos(angle) * outerR * 1.18;
      const y2 = cy + Math.sin(angle) * outerR * 0.68;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle =
        i % 2 === 0 ? "rgba(110, 148, 196, 0.085)" : "rgba(110, 148, 196, 0.045)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Grand proscenium acoustic arches & crown marimba crest
    ctx.beginPath();
    ctx.ellipse(cx, 372, 545, 305, 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.strokeStyle = PALETTE.archHighlight;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(cx, 376, 562, 316, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.strokeStyle = "rgba(45, 212, 191, 0.11)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Curved acoustic crown slats along the upper proscenium arch
    const crownBars = 15;
    for (let i = 0; i < crownBars; i += 1) {
      const frac = i / (crownBars - 1);
      const angle = Math.PI * 1.32 + frac * (Math.PI * 0.36);
      const px = cx + Math.cos(angle) * 545;
      const py = 372 + Math.sin(angle) * 305;
      const isGold = i % 3 === 1;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle + Math.PI * 0.5);
      drawRoundedRectPath(ctx, -10, -3.5, 20, 7, 2.5);
      ctx.fillStyle = isGold ? "rgba(230, 194, 122, 0.24)" : "rgba(45, 212, 191, 0.2)";
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // 3. Subtle musical waves & decorative flanking marimbas
    drawMusicalWaves(ctx, envState);
    drawDecorativeMarimbaWing(ctx, -1, time);
    drawDecorativeMarimbaWing(ctx, 1, time);
  }

  /**
   * Draws the illuminated percussion amphitheater stage floor, inlays, shadows, and inclinometer markings.
   */
  function drawStage(ctx, envState, showGuides) {
    if (!ctx) {
      return;
    }

    const cx = LOGICAL_WIDTH * 0.5;
    const stageY = 635;
    const stageRx = 470;
    const stageRy = 102;

    ctx.save();

    // Soft cast shadow beneath stage apron
    const apronShadow = ctx.createRadialGradient(cx, stageY + 26, 80, cx, stageY + 34, stageRx + 70);
    apronShadow.addColorStop(0, "rgba(2, 5, 12, 0.72)");
    apronShadow.addColorStop(0.7, "rgba(2, 5, 12, 0.38)");
    apronShadow.addColorStop(1, "rgba(2, 5, 12, 0)");
    ctx.fillStyle = apronShadow;
    ctx.fillRect(100, 520, LOGICAL_WIDTH - 200, 200);

    // Stage apron riser wall (curved lower lip)
    ctx.beginPath();
    ctx.ellipse(cx, stageY + 14, stageRx, stageRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#081122";
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 162, 208, 0.16)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Main polished midnight-slate stage floor surface
    const floorGrad = ctx.createRadialGradient(cx, stageY - 22, 30, cx, stageY, stageRx);
    floorGrad.addColorStop(0, "rgba(24, 48, 76, 0.78)");
    floorGrad.addColorStop(0.55, "rgba(13, 25, 48, 0.86)");
    floorGrad.addColorStop(1, "rgba(8, 16, 32, 0.94)");

    ctx.beginPath();
    ctx.ellipse(cx, stageY, stageRx, stageRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = floorGrad;
    ctx.fill();

    // Gold and teal rim trim along stage edge
    ctx.strokeStyle = "rgba(230, 194, 122, 0.28)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Concentric acoustic floor marquetry rings
    [0.78, 0.54, 0.3].forEach((scale, idx) => {
      ctx.beginPath();
      ctx.ellipse(cx, stageY, stageRx * scale, stageRy * scale, 0, 0, Math.PI * 2);
      ctx.strokeStyle =
        idx === 1 ? "rgba(45, 212, 191, 0.2)" : "rgba(230, 194, 122, 0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Radial floor inlay lines (perspective acoustic spokes)
    for (let i = -4; i <= 4; i += 1) {
      const angle = -Math.PI * 0.5 + i * 0.24;
      const x1 = cx + Math.cos(angle) * (stageRx * 0.28);
      const y1 = stageY + Math.sin(angle) * (stageRy * 0.28);
      const x2 = cx + Math.cos(angle) * (stageRx * 0.94);
      const y2 = stageY + Math.sin(angle) * (stageRy * 0.94);

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = "rgba(148, 179, 214, 0.1)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Subtle marimba-key inlay plaques curved along the stage front apron
    const plaqueCount = 13;
    for (let i = 0; i < plaqueCount; i += 1) {
      const frac = i / (plaqueCount - 1);
      const angle = Math.PI * 0.16 + frac * (Math.PI * 0.68);
      const px = cx + Math.cos(angle) * (stageRx * 0.89);
      const py = stageY + Math.sin(angle) * (stageRy * 0.89);
      const isGold = i % 2 === 0;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle - Math.PI * 0.5);
      drawRoundedRectPath(ctx, -9, -3, 18, 6, 2);
      ctx.fillStyle = isGold ? "rgba(230, 194, 122, 0.2)" : "rgba(45, 212, 191, 0.18)";
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    if (showGuides) {
      drawInclinometerMarkings(ctx, envState);
    }
  }

  /**
   * Draws optional inclinometer calibration arcs and reference axis around the central gameplay zone.
   */
  function drawInclinometerMarkings(ctx, envState) {
    const cx = LOGICAL_WIDTH * 0.5;
    const cy = LOGICAL_HEIGHT * 0.5;
    const dialRadius = 290;
    const angleOffset = envState ? envState.inclinometerAngle : 0;

    ctx.save();

    [-1, 1].forEach((dir) => {
      const startAngle = dir === -1 ? Math.PI * 1.32 : Math.PI * 0.32;
      const endAngle = dir === -1 ? Math.PI * 1.68 : Math.PI * 0.68;

      ctx.beginPath();
      ctx.arc(cx, cy, dialRadius, startAngle, endAngle);
      ctx.strokeStyle = "rgba(148, 179, 214, 0.15)";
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
    ctx.rotate(angleOffset);

    ctx.beginPath();
    ctx.moveTo(-360, 0);
    ctx.lineTo(-270, 0);
    ctx.moveTo(270, 0);
    ctx.lineTo(360, 0);
    ctx.strokeStyle = "rgba(45, 212, 191, 0.22)";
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
      ctx.fillStyle = "rgba(230, 194, 122, 0.48)";
      ctx.fill();
    });

    ctx.restore();
  }

  /**
   * Draws ambient gold/teal lighting transitions, volumetric stage beams, and glowing stage lights.
   */
  function drawLighting(ctx, envState) {
    if (!ctx) {
      return;
    }

    const cx = LOGICAL_WIDTH * 0.5;
    const phase = envState ? envState.lightingPhase : 0;
    const time = envState ? envState.time : 0;

    // Smooth ambient transition between warm gold and cool teal emphasis
    const blend = 0.5 + 0.5 * Math.sin(phase);
    const tealBoost = 0.16 + (1 - blend) * 0.1;
    const goldBoost = 0.08 + blend * 0.08;

    ctx.save();

    // Central clarity wash keeping gameplay rails and nodes clearly visible
    const centerGlow = ctx.createRadialGradient(cx, 355, 45, cx, 365, 590);
    centerGlow.addColorStop(0, `rgba(28, 92, 114, ${tealBoost.toFixed(3)})`);
    centerGlow.addColorStop(0.5, "rgba(14, 34, 66, 0.14)");
    centerGlow.addColorStop(1, "rgba(6, 11, 22, 0)");
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Warm gold overhead crown ambient glow
    const crownGlow = ctx.createRadialGradient(cx, 95, 12, cx, 120, 410);
    crownGlow.addColorStop(0, `rgba(230, 194, 122, ${goldBoost.toFixed(3)})`);
    crownGlow.addColorStop(1, "rgba(230, 194, 122, 0)");
    ctx.fillStyle = crownGlow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Volumetric stage spotlight cones from upper rig
    const spotlights = envState ? envState.spotlights : [];
    spotlights.forEach((spot) => {
      const pulse = 0.72 + 0.28 * Math.sin(time * 0.9 + spot.phase);
      const isGold = spot.tone === "gold";
      const beamAlphaTop = (isGold ? 0.085 : 0.075) * pulse;
      const beamAlphaMid = (isGold ? 0.032 : 0.028) * pulse;

      const beamGrad = ctx.createLinearGradient(spot.x, spot.y, spot.targetX, spot.targetY);
      if (isGold) {
        beamGrad.addColorStop(0, `rgba(230, 194, 122, ${beamAlphaTop.toFixed(3)})`);
        beamGrad.addColorStop(0.65, `rgba(230, 194, 122, ${beamAlphaMid.toFixed(3)})`);
        beamGrad.addColorStop(1, "rgba(230, 194, 122, 0)");
      } else {
        beamGrad.addColorStop(0, `rgba(45, 212, 191, ${beamAlphaTop.toFixed(3)})`);
        beamGrad.addColorStop(0.65, `rgba(45, 212, 191, ${beamAlphaMid.toFixed(3)})`);
        beamGrad.addColorStop(1, "rgba(45, 212, 191, 0)");
      }

      ctx.beginPath();
      ctx.moveTo(spot.x - 14, spot.y);
      ctx.lineTo(spot.x + 14, spot.y);
      ctx.lineTo(spot.targetX + spot.width * 0.5, spot.targetY);
      ctx.lineTo(spot.targetX - spot.width * 0.5, spot.targetY);
      ctx.closePath();
      ctx.fillStyle = beamGrad;
      ctx.fill();

      // Overhead rig lamp fixture glow
      const lampHalo = ctx.createRadialGradient(spot.x, spot.y, 1, spot.x, spot.y, 34);
      lampHalo.addColorStop(
        0,
        isGold ? "rgba(230, 194, 122, 0.55)" : "rgba(45, 212, 191, 0.55)"
      );
      lampHalo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 34, 0, Math.PI * 2);
      ctx.fillStyle = lampHalo;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = isGold ? PALETTE.gold : PALETTE.teal;
      ctx.fill();
    });

    // Glowing footlight fixtures along the curved stage apron
    const footlights = envState ? envState.footlights : [];
    footlights.forEach((light) => {
      const shimmer = 0.78 + 0.22 * Math.sin(time * 1.4 + light.phase);
      const isGold = light.tone === "gold";
      const glowRadius = 36 * shimmer;

      const halo = ctx.createRadialGradient(light.x, light.y, 1, light.x, light.y, glowRadius);
      halo.addColorStop(
        0,
        isGold
          ? `rgba(230, 194, 122, ${(0.38 * shimmer).toFixed(3)})`
          : `rgba(45, 212, 191, ${(0.36 * shimmer).toFixed(3)})`
      );
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.beginPath();
      ctx.arc(light.x, light.y, glowRadius, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();

      // Lamp core bulb
      ctx.beginPath();
      ctx.ellipse(light.x, light.y, 5.5, 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = isGold ? PALETTE.gold : PALETTE.teal;
      ctx.fill();
    });

    ctx.restore();
  }

  /**
   * Draws slowly drifting gold and teal light particles with soft radial halos.
   */
  function drawParticles(ctx, envState) {
    if (!ctx || !envState || !Array.isArray(envState.particles)) {
      return;
    }

    const time = envState.time;
    const particles = envState.particles;

    ctx.save();

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const twinkle = 0.6 + 0.4 * Math.sin(time * p.twinkleSpeed + p.phase);
      const alpha = p.baseAlpha * twinkle;
      const isGold = p.tone === "gold";

      const haloRadius = p.radius * 4.2;
      const glow = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, haloRadius);
      glow.addColorStop(
        0,
        isGold
          ? `rgba(230, 194, 122, ${alpha.toFixed(3)})`
          : `rgba(45, 212, 191, ${alpha.toFixed(3)})`
      );
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.beginPath();
      ctx.arc(p.x, p.y, haloRadius, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = isGold
        ? `rgba(248, 226, 178, ${Math.min(1, alpha * 1.7).toFixed(3)})`
        : `rgba(170, 245, 234, ${Math.min(1, alpha * 1.7).toFixed(3)})`;
      ctx.fill();
    }

    ctx.restore();
  }

  return {
    createEnvironmentState,
    updateBackground,
    drawAmphitheater,
    drawStage,
    drawLighting,
    drawParticles,
  };
});

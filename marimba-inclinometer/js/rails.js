(function (root, factory) {
  const config =
    typeof module === "object" && module.exports
      ? require("./config.js")
      : root.MarimbaConfig;
  const exported = factory(config);
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.MarimbaRails = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  "use strict";

  const PALETTE = Config.PALETTE;
  const PHYSICS = Config.PHYSICS_CONFIG;

  let generatedRailCounter = 0;

  function clonePoint(point) {
    return {
      x: Number(point && point.x) || 0,
      y: Number(point && point.y) || 0,
    };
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
   * Computes the angle (in radians) from rail.start to rail.end using coordinate geometry.
   */
  function getRailAngle(rail) {
    if (!rail || !rail.start || !rail.end) {
      return 0;
    }
    const dx = rail.end.x - rail.start.x;
    const dy = rail.end.y - rail.start.y;
    return Math.atan2(dy, dx);
  }

  /**
   * Computes a point along a rail at normalized fraction t in [0, 1], with optional upward normal offset.
   */
  function getRailPosition(rail, t, normalOffset) {
    if (!rail || !rail.start || !rail.end) {
      return { x: 0, y: 0, t: 0, nx: 0, ny: -1, angle: 0 };
    }

    const clampedT = Math.max(0, Math.min(1, Number(t) || 0));
    const dx = rail.end.x - rail.start.x;
    const dy = rail.end.y - rail.start.y;
    const length = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx);

    // Outward normal pointing upward in screen coordinates (negative Y)
    let nx = dy / length;
    let ny = -dx / length;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }

    const offset = Number(normalOffset) || 0;
    const baseX = rail.start.x + dx * clampedT;
    const baseY = rail.start.y + dy * clampedT;

    return {
      x: baseX + nx * offset,
      y: baseY + ny * offset,
      t: clampedT,
      nx,
      ny,
      angle,
    };
  }

  /**
   * Creates a normalized coordinate-based Marimba Rail with unique ID, direction, and switchback links.
   */
  function createRail(spec, index) {
    const start = clonePoint(spec && spec.start);
    const end = clonePoint(spec && spec.end);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    const baseTilt = Math.atan2(dy, dx);
    const railIndex = typeof index === "number" ? index : Number(spec && spec.index) || 0;

    let id = spec && typeof spec.id === "string" ? spec.id.trim() : "";
    if (!id) {
      generatedRailCounter += 1;
      id = `rail-${railIndex + 1}-${generatedRailCounter}`;
    }

    const accentColor =
      spec && spec.accentColor === "gold"
        ? PALETTE.gold
        : spec && spec.accentColor === "teal"
          ? PALETTE.teal
          : (spec && spec.accentColor) || (railIndex % 2 === 1 ? PALETTE.gold : PALETTE.teal);

    const dampenerSpec = (spec && spec.dampener) || {};
    const thickness = Number(spec && spec.thickness) || PHYSICS.defaultRailThickness;

    return {
      id,
      index: railIndex,
      label: (spec && spec.label) || `R${railIndex + 1}`,
      start,
      end,
      baseStart: clonePoint(start),
      baseEnd: clonePoint(end),
      pivot: {
        x: (start.x + end.x) * 0.5,
        y: (start.y + end.y) * 0.5,
      },
      length,
      angle: baseTilt,
      baseTilt,
      currentTilt:
        spec && typeof spec.initialTilt === "number" ? spec.initialTilt : baseTilt,
      minTilt:
        spec && typeof spec.minTilt === "number"
          ? spec.minTilt
          : baseTilt + PHYSICS.defaultMinTiltRad,
      maxTilt:
        spec && typeof spec.maxTilt === "number"
          ? spec.maxTilt
          : baseTilt + PHYSICS.defaultMaxTiltRad,
      direction: dx >= 0 ? "LTR" : "RTL",
      nextRailId: (spec && spec.nextRailId) || null,
      prevRailId: (spec && spec.prevRailId) || null,
      thickness,
      color: (spec && spec.color) || PALETTE.railBody,
      accentColor,
      barCount: Number(spec && spec.barCount) || PHYSICS.defaultBarCount,
      boundaries: {
        minT: 0.06,
        maxT: 0.94,
        startPoint: clonePoint(start),
        endPoint: clonePoint(end),
      },
      dampener: {
        enabled: Boolean(dampenerSpec.enabled),
        beatModulo: Number(dampenerSpec.beatModulo) || 2,
        activeBeat: Number(dampenerSpec.activeBeat) || 1,
        isActive: false,
      },
      assignedNodeIds: [],
      loadSum: 0,
      currentLoad: 0,
      maxSafeLoad:
        spec && typeof spec.maxSafeLoad === "number" && spec.maxSafeLoad > 0
          ? spec.maxSafeLoad
          : 2.5,
      configuredMaxSafeLoad:
        spec && typeof spec.maxSafeLoad === "number" && spec.maxSafeLoad > 0
          ? spec.maxSafeLoad
          : null,
      loadRatio: 0,
      balancePercent: 100,
      tiltValue: 0,
      stabilityStatus: "STABLE",
      isOverloaded: false,
      netTorque: 0,
      hasChargeConflict: false,
      conflictHighlightTimer: 0,
      conflictChargeType: null,
      conflictWarning: "",
      dropState: null,
      targetState: null,
      previewT: null,
      placementFlashTimer: 0,
      chargeSummary: { positive: 0, negative: 0 },
    };
  }

  /**
   * Draws directional chevron glyph pointing along +X in local rail space.
   */
  function drawChevron(ctx, x, y, size, color, alpha) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - size * 0.55, y - size * 0.72);
    ctx.lineTo(x + size * 0.55, y);
    ctx.lineTo(x - size * 0.55, y + size * 0.72);
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws a small engraved musical note/interval glyph on the marimba rail frame.
   */
  function drawMusicalGlyph(ctx, x, y, color, isAccent) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.1;

    if (isAccent) {
      // Beamed eighth-note motif above major octave slat
      ctx.beginPath();
      ctx.ellipse(x - 3, y + 2, 2.3, 1.6, -0.35, 0, Math.PI * 2);
      ctx.ellipse(x + 3, y + 1, 2.3, 1.6, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x - 1, y + 1.5);
      ctx.lineTo(x - 1, y - 6);
      ctx.lineTo(x + 5, y - 7);
      ctx.lineTo(x + 5, y + 0.5);
      ctx.stroke();
    } else {
      // Quarter-note harmonic tick mark
      ctx.beginPath();
      ctx.ellipse(x, y + 1.5, 2.1, 1.4, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x + 1.8, y + 1.2);
      ctx.lineTo(x + 1.8, y - 5.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Draws interconnected switchback pathways between consecutive rails.
   */
  function drawRailConnections(ctx, rails, options) {
    if (!ctx || !Array.isArray(rails) || rails.length < 2) {
      return;
    }

    const time = (options && options.time) || 0;
    const byId = {};
    rails.forEach((rail) => {
      byId[rail.id] = rail;
    });

    ctx.save();

    for (let i = 0; i < rails.length - 1; i += 1) {
      const fromRail = rails[i];
      const toRail =
        (fromRail.nextRailId && byId[fromRail.nextRailId]) || rails[i + 1];
      if (!fromRail || !toRail) {
        continue;
      }

      const from = fromRail.end;
      const to = toRail.start;
      const dirSign = fromRail.start.x <= fromRail.end.x ? 1 : -1;
      const curvePull = 54 * dirSign;
      const ctrlX = (from.x + to.x) * 0.5 + curvePull;
      const ctrlY = (from.y + to.y) * 0.5;

      // Soft outer acoustic glow along the switchback transfer arc
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, to.x, to.y);
      ctx.strokeStyle = "rgba(45, 212, 191, 0.12)";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.stroke();

      // Inner crisp transfer track
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, to.x, to.y);
      ctx.strokeStyle = "rgba(230, 194, 122, 0.42)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -(time * 18);
      ctx.stroke();
      ctx.setLineDash([]);

      // Midpoint directional arrow on the quadratic curve showing flow to next rail
      const tMid = 0.5;
      const mt = 1 - tMid;
      const midX = mt * mt * from.x + 2 * mt * tMid * ctrlX + tMid * tMid * to.x;
      const midY = mt * mt * from.y + 2 * mt * tMid * ctrlY + tMid * tMid * to.y;
      const tanX = 2 * mt * (ctrlX - from.x) + 2 * tMid * (to.x - ctrlX);
      const tanY = 2 * mt * (ctrlY - from.y) + 2 * tMid * (to.y - ctrlY);
      const tangentAngle = Math.atan2(tanY, tanX);

      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(tangentAngle);
      drawChevron(ctx, 0, 0, 5.5, PALETTE.gold, 0.78);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Draws a single sophisticated marimba rail with rounded edges, highlights, musical markings,
   * start/endpoint indicators, direction chevrons, and distinct rail boundaries.
   */
  function drawRail(ctx, rail, options) {
    if (!ctx || !rail || !rail.start || !rail.end) {
      return;
    }

    const dx = rail.end.x - rail.start.x;
    const dy = rail.end.y - rail.start.y;
    const length = Math.hypot(dx, dy);
    if (length <= 0) {
      return;
    }

    const angle = getRailAngle(rail);
    const midX = (rail.start.x + rail.end.x) * 0.5;
    const midY = (rail.start.y + rail.end.y) * 0.5;
    const halfLen = length * 0.5;
    const halfThick = rail.thickness * 0.5;
    const isGoldAccent = rail.accentColor === PALETTE.gold;
    const primaryAccent = isGoldAccent ? PALETTE.gold : PALETTE.teal;
    const time = (options && options.time) || 0;
    const showMarkings = !options || options.showMarkings !== false;

    ctx.save();
    ctx.translate(midX, midY);
    ctx.rotate(angle);

    // 1. Graduated marimba resonator pipes beneath the rail (visual depth & instrument body)
    const resonatorCount = Math.max(7, Math.floor(rail.barCount * 0.65));
    for (let r = 0; r < resonatorCount; r += 1) {
      const frac = r / Math.max(1, resonatorCount - 1);
      const rx = -halfLen * 0.78 + frac * (length * 0.78);
      const tubeHeight = 16 + (1 - frac) * 22;

      ctx.fillStyle = "rgba(11, 21, 41, 0.72)";
      ctx.fillRect(rx - 4, halfThick + 1, 8, tubeHeight);
      ctx.strokeStyle =
        r % 3 === 0 ? "rgba(230, 194, 122, 0.22)" : "rgba(45, 212, 191, 0.16)";
      ctx.lineWidth = 1;
      ctx.strokeRect(rx - 4, halfThick + 1, 8, tubeHeight);

      // Subtle brass resonator rim at tube base
      ctx.fillStyle = "rgba(230, 194, 122, 0.26)";
      ctx.fillRect(rx - 4.5, halfThick + tubeHeight - 1, 9, 2);
    }

    // 2. Soft drop shadow beneath rail body
    drawRoundedRectPath(ctx, -halfLen, -halfThick + 6, length, rail.thickness, halfThick);
    ctx.fillStyle = PALETTE.railShadow;
    ctx.fill();

    // 3. Outer distinct rail boundary aura (shifts to coral on conflict/overload, or teal/gold on valid/available target)
    const hasConflict = Boolean(
      rail.hasChargeConflict || rail.conflictHighlightTimer > 0 || rail.dropState === "invalid"
    );
    const isValidDrop = !hasConflict && rail.dropState === "valid";
    const isAvailableTarget = !hasConflict && !isValidDrop && rail.targetState === "available";
    const isPlacementFlash = !hasConflict && rail.placementFlashTimer > 0;
    const isOverloaded = Boolean(rail.isOverloaded || rail.stabilityStatus === "OVERLOADED");
    const isAlert = hasConflict || isOverloaded;
    const isCaution = !isAlert && rail.stabilityStatus === "CAUTION";
    const auraPulse = isAlert
      ? 0.42 + 0.28 * Math.sin(time * 8)
      : isValidDrop
        ? 0.56 + 0.24 * Math.sin(time * 6)
        : isAvailableTarget
          ? 0.32 + 0.16 * Math.sin(time * 4)
          : isPlacementFlash
            ? 0.65 * Math.min(1, rail.placementFlashTimer * 2.2)
            : 0.24;
    const auraStroke = isAlert
      ? `rgba(248, 113, 113, ${auraPulse.toFixed(3)})`
      : isValidDrop || isPlacementFlash
        ? `rgba(45, 212, 191, ${auraPulse.toFixed(3)})`
        : isAvailableTarget
          ? `rgba(45, 212, 191, ${auraPulse.toFixed(3)})`
          : isCaution
            ? "rgba(230, 194, 122, 0.42)"
            : isGoldAccent
              ? "rgba(230, 194, 122, 0.24)"
              : "rgba(45, 212, 191, 0.24)";

    drawRoundedRectPath(ctx, -halfLen - 2, -halfThick - 2, length + 4, rail.thickness + 4, halfThick + 2);
    ctx.strokeStyle = auraStroke;
    ctx.lineWidth = isAlert ? 2.6 : isValidDrop || isPlacementFlash ? 2.3 : isAvailableTarget ? 1.8 : 1.25;
    ctx.stroke();

    if (hasConflict) {
      drawRoundedRectPath(ctx, -halfLen - 7, -halfThick - 7, length + 14, rail.thickness + 14, halfThick + 7);
      ctx.strokeStyle = `rgba(248, 113, 113, ${(0.36 + 0.24 * Math.sin(time * 9)).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isValidDrop || isAvailableTarget) {
      drawRoundedRectPath(ctx, -halfLen - 6, -halfThick - 6, length + 12, rail.thickness + 12, halfThick + 6);
      ctx.strokeStyle = isValidDrop
        ? "rgba(45, 212, 191, 0.68)"
        : "rgba(45, 212, 191, 0.34)";
      ctx.lineWidth = isValidDrop ? 1.6 : 1.1;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -(time * 16);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4. Main rounded marimba rail chassis
    const bodyGrad = ctx.createLinearGradient(0, -halfThick, 0, halfThick);
    bodyGrad.addColorStop(0, isAlert ? "#3b1828" : isValidDrop || isAvailableTarget ? "#1b3e4f" : "#1c3054");
    bodyGrad.addColorStop(0.55, isAlert ? "#291220" : rail.color || PALETTE.railBody);
    bodyGrad.addColorStop(1, "#0d182d");

    drawRoundedRectPath(ctx, -halfLen, -halfThick, length, rail.thickness, halfThick);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = isAlert
      ? "rgba(248, 113, 113, 0.88)"
      : isValidDrop
        ? "rgba(45, 212, 191, 0.9)"
        : isAvailableTarget
          ? "rgba(45, 212, 191, 0.68)"
          : isCaution
            ? "rgba(230, 194, 122, 0.72)"
            : isGoldAccent
              ? "rgba(230, 194, 122, 0.56)"
              : "rgba(45, 212, 191, 0.56)";
    ctx.lineWidth = isAlert || isValidDrop ? 1.9 : 1.5;
    ctx.stroke();

    // 5. Crisp top edge highlight
    ctx.beginPath();
    ctx.moveTo(-halfLen + 16, -halfThick + 2.2);
    ctx.lineTo(halfLen - 16, -halfThick + 2.2);
    ctx.strokeStyle = isGoldAccent
      ? "rgba(230, 194, 122, 0.52)"
      : "rgba(45, 212, 191, 0.52)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 6. Visually distinct rail boundary stopper ticks near start and end
    const minBoundaryX = -halfLen + 22;
    const maxBoundaryX = halfLen - 22;
    [minBoundaryX, maxBoundaryX].forEach((bx) => {
      ctx.beginPath();
      ctx.moveTo(bx, -halfThick - 5);
      ctx.lineTo(bx, halfThick + 5);
      ctx.strokeStyle = "rgba(230, 194, 122, 0.5)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });

    // 7. Graduated marimba key slats & musical markings across the rail
    for (let b = 0; b < rail.barCount; b += 1) {
      const frac = b / Math.max(1, rail.barCount - 1);
      const bx = -halfLen + 32 + frac * (length - 64);
      const barH = 22 - frac * 6;
      const isOctaveBar = b % 4 === 0;

      drawRoundedRectPath(ctx, bx - 4.5, -barH * 0.5, 9, barH, 3);
      ctx.fillStyle = isOctaveBar ? PALETTE.barGold : PALETTE.barTeal;
      ctx.fill();
      ctx.strokeStyle = isOctaveBar
        ? "rgba(230, 194, 122, 0.44)"
        : "rgba(45, 212, 191, 0.34)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tiny gold mounting pin on each marimba bar
      ctx.beginPath();
      ctx.arc(bx, 0, 1.15, 0, Math.PI * 2);
      ctx.fillStyle = isOctaveBar ? PALETTE.gold : "rgba(180, 210, 240, 0.55)";
      ctx.fill();

      // Small musical markings along the upper stave edge on octave/half-octave intervals
      if (showMarkings && b % 4 === 2) {
        drawMusicalGlyph(
          ctx,
          bx,
          -halfThick - 9,
          b % 8 === 2 ? "rgba(230, 194, 122, 0.65)" : "rgba(45, 212, 191, 0.58)",
          b % 8 === 2
        );
      }
    }

    // 8. Directional chevrons showing flow from start -> end
    const chevronOffsets = [-0.28, 0, 0.28];
    chevronOffsets.forEach((normPos, idx) => {
      const cx = normPos * (length - 96);
      const pulse = 0.45 + 0.35 * Math.sin(time * 2.2 - idx * 0.8);
      drawChevron(ctx, cx, -halfThick - 8, 4.4, primaryAccent, pulse);
    });

    // 8b. Acoustic dampener zones along dampener-equipped rails
    if (rail.dampener && rail.dampener.enabled) {
      const dampActive = Boolean(rail.dampener.isActive);
      const dampArmed = Boolean(rail.dampener.isArmed);
      const dampPulse = typeof rail.dampener.pulseLevel === "number" ? rail.dampener.pulseLevel : 0.2;
      const dampColor = dampActive
        ? `rgba(45, 212, 191, ${(0.45 + dampPulse * 0.4).toFixed(3)})`
        : dampArmed
          ? `rgba(230, 194, 122, ${(0.3 + dampPulse * 0.35).toFixed(3)})`
          : "rgba(148, 179, 214, 0.24)";

      [-0.36, 0.36].forEach((zoneNorm) => {
        const zx = zoneNorm * (length - 120);
        const zw = 52;
        const zh = rail.thickness + 8;

        drawRoundedRectPath(ctx, zx - zw * 0.5, -zh * 0.5, zw, zh, 5);
        ctx.fillStyle = dampActive
          ? "rgba(45, 212, 191, 0.14)"
          : dampArmed
            ? "rgba(230, 194, 122, 0.1)"
            : "rgba(15, 28, 52, 0.32)";
        ctx.fill();
        ctx.strokeStyle = dampColor;
        ctx.lineWidth = dampActive ? 1.7 : 1.1;
        ctx.stroke();

        // Acoustic dampener felt bar ticks
        [-14, 0, 14].forEach((tx) => {
          ctx.beginPath();
          ctx.moveTo(zx + tx, -halfThick - 2);
          ctx.lineTo(zx + tx, halfThick + 2);
          ctx.strokeStyle = dampColor;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        });
      });
    }

    // 9. Clear START indicator (Teal entry halo + ring + origin chevron)
    const startX = -halfLen + halfThick;
    const startGlow = ctx.createRadialGradient(startX, 0, 1, startX, 0, 16);
    startGlow.addColorStop(0, "rgba(45, 212, 191, 0.45)");
    startGlow.addColorStop(1, "rgba(45, 212, 191, 0)");
    ctx.fillStyle = startGlow;
    ctx.beginPath();
    ctx.arc(startX, 0, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(startX, 0, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = "#081224";
    ctx.fill();
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(startX - 2, -2.5);
    ctx.lineTo(startX + 2.8, 0);
    ctx.lineTo(startX - 2, 2.5);
    ctx.closePath();
    ctx.fillStyle = PALETTE.teal;
    ctx.fill();

    // 10. Clear ENDPOINT indicator (Gold target ring + double perimeter collar)
    const endX = halfLen - halfThick;
    const endGlow = ctx.createRadialGradient(endX, 0, 1, endX, 0, 16);
    endGlow.addColorStop(0, "rgba(230, 194, 122, 0.48)");
    endGlow.addColorStop(1, "rgba(230, 194, 122, 0)");
    ctx.fillStyle = endGlow;
    ctx.beginPath();
    ctx.arc(endX, 0, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(endX, 0, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = "#081224";
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(endX, 0, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.gold;
    ctx.fill();

    ctx.restore();

    // 10b. Ghost landing preview reticle on valid/available target rails
    if ((isValidDrop || isAvailableTarget) && typeof rail.previewT === "number") {
      const targetPos = getRailPosition(
        rail,
        rail.previewT,
        halfThick + PHYSICS.defaultNodeRadius + PHYSICS.nodeRailClearance
      );
      const previewAlpha = isValidDrop ? 0.85 : 0.42 + 0.16 * Math.sin(time * 4);
      ctx.save();
      ctx.beginPath();
      ctx.arc(targetPos.x, targetPos.y, PHYSICS.defaultNodeRadius + 2, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(45, 212, 191, ${previewAlpha.toFixed(3)})`;
      ctx.lineWidth = isValidDrop ? 2 : 1.3;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(targetPos.x, targetPos.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(45, 212, 191, ${(previewAlpha * 0.75).toFixed(3)})`;
      ctx.fill();
      ctx.restore();
    }

    // 11. Subtle upright Rail ID / Start & End badges in screen space
    const dirSign = dx >= 0 ? 1 : -1;
    ctx.save();
    ctx.font = "600 10px 'JetBrains Mono', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Start label pill + charge occupancy pips
    const badgeX = rail.start.x - dirSign * 26;
    const badgeY = rail.start.y;
    ctx.fillStyle = hasConflict ? "rgba(42, 12, 22, 0.9)" : "rgba(8, 16, 32, 0.85)";
    drawRoundedRectPath(ctx, badgeX - 14, badgeY - 9, 28, 18, 5);
    ctx.fill();
    ctx.strokeStyle = isAlert
      ? "rgba(248, 113, 113, 0.82)"
      : isValidDrop
        ? "rgba(45, 212, 191, 0.82)"
        : "rgba(45, 212, 191, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = isAlert ? PALETTE.danger : PALETTE.teal;
    ctx.fillText(rail.label, badgeX, badgeY + 0.5);

    if (rail.chargeSummary) {
      const posCount = Number(rail.chargeSummary.positive) || 0;
      const negCount = Number(rail.chargeSummary.negative) || 0;
      const pipY = badgeY + 14;
      const totalPips = posCount + negCount;
      if (totalPips > 0) {
        const startPipX = badgeX - ((totalPips - 1) * 7) * 0.5;
        let pipIdx = 0;
        for (let p = 0; p < posCount; p += 1) {
          ctx.beginPath();
          ctx.arc(startPipX + pipIdx * 7, pipY, 2.4, 0, Math.PI * 2);
          ctx.fillStyle = posCount > 1 ? PALETTE.danger : PALETTE.teal;
          ctx.fill();
          pipIdx += 1;
        }
        for (let n = 0; n < negCount; n += 1) {
          ctx.beginPath();
          ctx.arc(startPipX + pipIdx * 7, pipY, 2.4, 0, Math.PI * 2);
          ctx.fillStyle = negCount > 1 ? PALETTE.danger : PALETTE.gold;
          ctx.fill();
          pipIdx += 1;
        }
      }
    }

    // Per-rail load & stability readout pill near end indicator
    const endBadgeX = rail.end.x + dirSign * 22;
    const endBadgeY = rail.end.y;
    ctx.fillStyle = isAlert
      ? "rgba(248, 113, 113, 0.95)"
      : isCaution
        ? "rgba(230, 194, 122, 0.85)"
        : "rgba(230, 194, 122, 0.72)";
    ctx.font = "600 8px 'JetBrains Mono', Consolas, monospace";
    const endLabel = hasConflict ? "CNFL" : isOverloaded ? "OVLD" : "END";
    ctx.fillText(endLabel, endBadgeX, endBadgeY + 0.5);

    if (typeof rail.currentLoad === "number" && typeof rail.maxSafeLoad === "number") {
      const loadText = `${rail.currentLoad.toFixed(1)}/${rail.maxSafeLoad.toFixed(1)}`;
      ctx.font = "600 8.5px 'JetBrains Mono', Consolas, monospace";
      ctx.fillStyle = isOverloaded
        ? PALETTE.danger
        : isCaution
          ? PALETTE.gold
          : "rgba(155, 176, 202, 0.72)";
      ctx.fillText(loadText, endBadgeX, endBadgeY + 12);

      // Mini per-rail load distribution bar
      const ratio = rail.maxSafeLoad > 0 ? Math.max(0, Math.min(1, rail.currentLoad / rail.maxSafeLoad)) : 0;
      const barW = 32;
      const barH = 3.5;
      const barX = endBadgeX - barW * 0.5;
      const barY = endBadgeY + 19;
      ctx.fillStyle = "rgba(15, 28, 52, 0.85)";
      drawRoundedRectPath(ctx, barX, barY, barW, barH, 1.75);
      ctx.fill();
      if (ratio > 0) {
        ctx.fillStyle = isOverloaded
          ? PALETTE.danger
          : ratio >= 0.78
            ? PALETTE.gold
            : PALETTE.teal;
        drawRoundedRectPath(ctx, barX, barY, Math.max(3, barW * ratio), barH, 1.75);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /**
   * Validates that all rails in a network have unique IDs and valid single-screen coordinates.
   */
  function validateRailNetwork(rails, logicalWidth, logicalHeight) {
    if (!Array.isArray(rails) || rails.length === 0) {
      return { valid: false, reason: "Rail network must contain at least one rail." };
    }

    const width = Number(logicalWidth) || Config.LOGICAL_WIDTH;
    const height = Number(logicalHeight) || Config.LOGICAL_HEIGHT;
    const seenIds = new Set();

    for (let i = 0; i < rails.length; i += 1) {
      const rail = rails[i];
      if (!rail || typeof rail.id !== "string" || !rail.id.trim()) {
        return { valid: false, reason: `Rail at index ${i} is missing a unique id.` };
      }
      if (seenIds.has(rail.id)) {
        return { valid: false, reason: `Duplicate rail id detected: ${rail.id}.` };
      }
      seenIds.add(rail.id);

      const pts = [rail.start, rail.end];
      for (let p = 0; p < pts.length; p += 1) {
        const pt = pts[p];
        if (
          !pt ||
          !Number.isFinite(pt.x) ||
          !Number.isFinite(pt.y) ||
          pt.x < 0 ||
          pt.x > width ||
          pt.y < 0 ||
          pt.y > height
        ) {
          return {
            valid: false,
            reason: `Rail ${rail.id} endpoint is outside single-screen Canvas bounds.`,
          };
        }
      }

      if (Math.hypot(rail.end.x - rail.start.x, rail.end.y - rail.start.y) <= 0) {
        return { valid: false, reason: `Rail ${rail.id} must have non-zero length.` };
      }
    }

    return { valid: true, reason: null, count: rails.length };
  }

  /**
   * Rotates a rail around its center pivot by angleDeltaRad relative to baseStart/baseEnd,
   * clamping within [rail.minTilt, rail.maxTilt].
   */
  function applyRailInclination(rail, angleDeltaRad) {
    if (!rail || !rail.baseStart || !rail.baseEnd || !rail.pivot) {
      return 0;
    }
    const targetTilt = rail.baseTilt + (Number(angleDeltaRad) || 0);
    const clampedTilt = Math.max(rail.minTilt, Math.min(rail.maxTilt, targetTilt));
    const delta = clampedTilt - rail.baseTilt;
    const cos = Math.cos(delta);
    const sin = Math.sin(delta);

    const sx = rail.baseStart.x - rail.pivot.x;
    const sy = rail.baseStart.y - rail.pivot.y;
    const ex = rail.baseEnd.x - rail.pivot.x;
    const ey = rail.baseEnd.y - rail.pivot.y;

    rail.start.x = rail.pivot.x + sx * cos - sy * sin;
    rail.start.y = rail.pivot.y + sx * sin + sy * cos;
    rail.end.x = rail.pivot.x + ex * cos - ey * sin;
    rail.end.y = rail.pivot.y + ex * sin + ey * cos;
    rail.angle = getRailAngle(rail);
    rail.currentTilt = clampedTilt;
    return delta;
  }

  return {
    createRail,
    drawRail,
    drawRailConnections,
    getRailPosition,
    getRailAngle,
    applyRailInclination,
    validateRailNetwork,
  };
});

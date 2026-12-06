(function (root, factory) {
  const config =
    typeof module === "object" && module.exports
      ? require("./config.js")
      : root.MarimbaConfig;
  const exported = factory(config);
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.MarimbaInclinometer = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  "use strict";

  const PALETTE = Config.PALETTE;
  const CFG = Config.INCLINOMETER_CONFIG;

  function clampAngleDeg(inclinometer, angleDeg) {
    const minDeg = inclinometer ? inclinometer.minAngleDeg : CFG.minAngleDeg;
    const maxDeg = inclinometer ? inclinometer.maxAngleDeg : CFG.maxAngleDeg;
    const numeric = Number(angleDeg);
    if (!Number.isFinite(numeric)) {
      return 0;
    }
    return Math.max(minDeg, Math.min(maxDeg, numeric));
  }

  function degToRad(deg) {
    return (deg * Math.PI) / 180;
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
   * Creates the interactive mallet-pitch inclinometer state object.
   */
  function createInclinometer(customConfig) {
    const opts = customConfig || CFG;
    return {
      pivot: {
        x: Number(opts.pivotX) || CFG.pivotX,
        y: Number(opts.pivotY) || CFG.pivotY,
      },
      dialRadius: Number(opts.dialRadius) || CFG.dialRadius,
      hitRadius: Number(opts.hitRadius) || CFG.hitRadius,
      minAngleDeg: Number(opts.minAngleDeg != null ? opts.minAngleDeg : CFG.minAngleDeg),
      maxAngleDeg: Number(opts.maxAngleDeg != null ? opts.maxAngleDeg : CFG.maxAngleDeg),
      stepDeg: Number(opts.stepDeg) || CFG.stepDeg,
      keySpeedDegPerSec: Number(opts.keySpeedDegPerSec) || CFG.keySpeedDegPerSec,
      wheelStepDeg: Number(opts.wheelStepDeg) || CFG.wheelStepDeg,
      smoothingRate: Number(opts.smoothingRate) || CFG.smoothingRate,
      gaugeSweepDeg: Number(opts.gaugeSweepDeg) || CFG.gaugeSweepDeg,
      currentAngleDeg: 0,
      targetAngleDeg: 0,
      currentAngleRad: 0,
      targetAngleRad: 0,
      angularVelocity: 0,
      isDragging: false,
      isHovered: false,
      heldKeys: {
        left: false,
        right: false,
      },
      lastInputSource: "INIT",
    };
  }

  /**
   * Resets the inclinometer to neutral 0° equilibrium and clears active input holds.
   */
  function resetInclinometer(inclinometer) {
    if (!inclinometer) {
      return;
    }
    inclinometer.currentAngleDeg = 0;
    inclinometer.targetAngleDeg = 0;
    inclinometer.currentAngleRad = 0;
    inclinometer.targetAngleRad = 0;
    inclinometer.angularVelocity = 0;
    inclinometer.isDragging = false;
    inclinometer.isHovered = false;
    inclinometer.heldKeys.left = false;
    inclinometer.heldKeys.right = false;
    inclinometer.lastInputSource = "RESET";
  }

  /**
   * Checks whether a Canvas coordinate lies within the interactive inclinometer dial zone.
   */
  function isPointOnInclinometer(inclinometer, x, y) {
    if (!inclinometer || !Number.isFinite(x) || !Number.isFinite(y)) {
      return false;
    }
    const dx = x - inclinometer.pivot.x;
    const dy = y - inclinometer.pivot.y;
    const dist = Math.hypot(dx, dy);
    return dist <= inclinometer.hitRadius && y <= inclinometer.pivot.y + 28;
  }

  /**
   * Maps a Canvas pointer position relative to the pivot onto a clamped angle in degrees.
   */
  function computeAngleDegFromPointer(inclinometer, x, y) {
    const dx = x - inclinometer.pivot.x;
    const dy = Math.min(-8, y - inclinometer.pivot.y);
    // Angle relative to straight-up (-Y axis)
    const rawRad = Math.atan2(dx, -dy);
    const rawDeg = (rawRad * 180) / Math.PI;
    const scaledDeg = (rawDeg / inclinometer.gaugeSweepDeg) * inclinometer.maxAngleDeg;
    return clampAngleDeg(inclinometer, scaledDeg);
  }

  /**
   * Handles keyboard (Left/Right, A/D) and mouse (down/move/up/wheel) inputs for the inclinometer.
   * Returns true when the input affected inclinometer state.
   */
  function handleInclinometerInput(inclinometer, input) {
    if (!inclinometer || !input || typeof input !== "object") {
      return false;
    }

    const type = input.type;

    if (type === "keydown" || type === "keyup") {
      const key = String(input.key || "");
      const lower = key.toLowerCase();
      const isLeft = key === "ArrowLeft" || lower === "a";
      const isRight = key === "ArrowRight" || lower === "d";

      if (!isLeft && !isRight) {
        return false;
      }

      const isDown = type === "keydown";
      if (isLeft) {
        inclinometer.heldKeys.left = isDown;
      }
      if (isRight) {
        inclinometer.heldKeys.right = isDown;
      }

      // Immediate responsive step on initial keydown (not key repeat)
      if (isDown && !input.repeat) {
        const delta = isLeft ? -inclinometer.stepDeg : inclinometer.stepDeg;
        inclinometer.targetAngleDeg = clampAngleDeg(
          inclinometer,
          inclinometer.targetAngleDeg + delta
        );
        inclinometer.targetAngleRad = degToRad(inclinometer.targetAngleDeg);
        inclinometer.lastInputSource = "KEYBOARD";
      }

      return true;
    }

    if (type === "pointerdown") {
      if (!isPointOnInclinometer(inclinometer, input.x, input.y)) {
        return false;
      }
      inclinometer.isDragging = true;
      inclinometer.isHovered = true;
      inclinometer.targetAngleDeg = computeAngleDegFromPointer(inclinometer, input.x, input.y);
      inclinometer.targetAngleRad = degToRad(inclinometer.targetAngleDeg);
      inclinometer.lastInputSource = "MOUSE_DRAG";
      return true;
    }

    if (type === "pointermove") {
      const inside = isPointOnInclinometer(inclinometer, input.x, input.y);
      inclinometer.isHovered = inside || inclinometer.isDragging;
      if (!inclinometer.isDragging) {
        return false;
      }
      inclinometer.targetAngleDeg = computeAngleDegFromPointer(inclinometer, input.x, input.y);
      inclinometer.targetAngleRad = degToRad(inclinometer.targetAngleDeg);
      inclinometer.lastInputSource = "MOUSE_DRAG";
      return true;
    }

    if (type === "pointerup" || type === "pointerleave") {
      const wasDragging = inclinometer.isDragging;
      inclinometer.isDragging = false;
      if (type === "pointerleave") {
        inclinometer.isHovered = false;
      }
      return wasDragging;
    }

    if (type === "wheel") {
      const deltaY = Number(input.deltaY) || 0;
      if (deltaY === 0) {
        return false;
      }
      const dir = deltaY > 0 ? 1 : -1;
      inclinometer.targetAngleDeg = clampAngleDeg(
        inclinometer,
        inclinometer.targetAngleDeg + dir * inclinometer.wheelStepDeg
      );
      inclinometer.targetAngleRad = degToRad(inclinometer.targetAngleDeg);
      inclinometer.lastInputSource = "MOUSE_WHEEL";
      return true;
    }

    if (type === "setAngle") {
      inclinometer.targetAngleDeg = clampAngleDeg(inclinometer, input.angleDeg);
      inclinometer.targetAngleRad = degToRad(inclinometer.targetAngleDeg);
      inclinometer.lastInputSource = "PROGRAMMATIC";
      return true;
    }

    return false;
  }

  /**
   * Advances continuous keyboard hold adjustments and smoothly interpolates the pointer angle.
   */
  function updateInclinometer(inclinometer, deltaTime, settings) {
    if (!inclinometer) {
      return 0;
    }

    const dt = Math.max(0, Number(deltaTime) || 0);
    const axis =
      (inclinometer.heldKeys.right ? 1 : 0) - (inclinometer.heldKeys.left ? 1 : 0);

    if (axis !== 0 && dt > 0) {
      inclinometer.targetAngleDeg = clampAngleDeg(
        inclinometer,
        inclinometer.targetAngleDeg + axis * inclinometer.keySpeedDegPerSec * dt
      );
      inclinometer.lastInputSource = "KEYBOARD";
    }

    inclinometer.targetAngleDeg = clampAngleDeg(inclinometer, inclinometer.targetAngleDeg);
    inclinometer.targetAngleRad = degToRad(inclinometer.targetAngleDeg);

    const prevAngle = inclinometer.currentAngleDeg;
    const reduced = Boolean(settings && settings.reducedMotion);
    if (reduced || dt <= 0) {
      inclinometer.currentAngleDeg = inclinometer.targetAngleDeg;
    } else {
      const lerpFactor = 1 - Math.exp(-inclinometer.smoothingRate * dt);
      inclinometer.currentAngleDeg +=
        (inclinometer.targetAngleDeg - inclinometer.currentAngleDeg) * lerpFactor;
      if (Math.abs(inclinometer.targetAngleDeg - inclinometer.currentAngleDeg) < 0.01) {
        inclinometer.currentAngleDeg = inclinometer.targetAngleDeg;
      }
    }

    inclinometer.currentAngleDeg = clampAngleDeg(inclinometer, inclinometer.currentAngleDeg);
    inclinometer.currentAngleRad = degToRad(inclinometer.currentAngleDeg);
    inclinometer.angularVelocity =
      dt > 0 ? (inclinometer.currentAngleDeg - prevAngle) / dt : 0;

    return inclinometer.currentAngleRad;
  }

  /**
   * Draws the precision mallet-pitch inclinometer dial, ticks, degree labels, horizon bar,
   * rotating needle, central pivot, and live degree readout.
   */
  function drawInclinometer(ctx, inclinometer, options) {
    if (!ctx || !inclinometer) {
      return;
    }

    const cx = inclinometer.pivot.x;
    const cy = inclinometer.pivot.y;
    const radius = inclinometer.dialRadius;
    const maxDeg = inclinometer.maxAngleDeg;
    const sweepRad = degToRad(inclinometer.gaugeSweepDeg);
    const angleDeg = inclinometer.currentAngleDeg;
    const normAngle = maxDeg > 0 ? angleDeg / maxDeg : 0;
    const needleGaugeAngle = -Math.PI * 0.5 + normAngle * sweepRad;

    const isPositive = angleDeg > 0.25;
    const isNegative = angleDeg < -0.25;
    const activeColor = isPositive
      ? PALETTE.gold
      : isNegative
        ? PALETTE.teal
        : "#dce9f8";
    const activeGlow = isPositive
      ? "rgba(230, 194, 122, 0.36)"
      : isNegative
        ? "rgba(45, 212, 191, 0.36)"
        : "rgba(180, 210, 240, 0.25)";

    const isInteractiveFocus = inclinometer.isHovered || inclinometer.isDragging;
    const showAngleLabels = !options || options.showGuides !== false;

    ctx.save();

    // 1. Soft instrument pedestal shadow
    const baseShadow = ctx.createRadialGradient(cx, cy + 4, 10, cx, cy + 4, radius + 24);
    baseShadow.addColorStop(0, "rgba(2, 6, 15, 0.72)");
    baseShadow.addColorStop(1, "rgba(2, 6, 15, 0)");
    ctx.fillStyle = baseShadow;
    ctx.beginPath();
    ctx.arc(cx, cy + 2, radius + 24, Math.PI, Math.PI * 2);
    ctx.fill();

    // 2. Outer brushed instrument housing arc
    const startArc = -Math.PI * 0.5 - sweepRad - 0.16;
    const endArc = -Math.PI * 0.5 + sweepRad + 0.16;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius + 12, startArc, endArc);
    ctx.closePath();
    const housingGrad = ctx.createRadialGradient(cx, cy - 10, 6, cx, cy, radius + 12);
    housingGrad.addColorStop(0, "#12213e");
    housingGrad.addColorStop(1, "#081122");
    ctx.fillStyle = housingGrad;
    ctx.fill();
    ctx.strokeStyle = isInteractiveFocus
      ? "rgba(45, 212, 191, 0.65)"
      : "rgba(148, 179, 214, 0.28)";
    ctx.lineWidth = isInteractiveFocus ? 1.75 : 1.25;
    ctx.stroke();

    // 3. Inner calibrated scale track
    const scaleStart = -Math.PI * 0.5 - sweepRad;
    const scaleEnd = -Math.PI * 0.5 + sweepRad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, scaleStart, scaleEnd);
    ctx.strokeStyle = "rgba(148, 179, 214, 0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Active sweep fill arc from 0° center to current needle position
    if (Math.abs(normAngle) > 0.01) {
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        radius,
        Math.min(-Math.PI * 0.5, needleGaugeAngle),
        Math.max(-Math.PI * 0.5, needleGaugeAngle)
      );
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }

    // 4. Precision degree ticks (-18° to +18° in 3° increments)
    const tickCount = 12;
    for (let i = 0; i <= tickCount; i += 1) {
      const frac = i / tickCount;
      const degVal = -maxDeg + frac * (maxDeg * 2);
      const tickAngle = -Math.PI * 0.5 + (degVal / maxDeg) * sweepRad;
      const isZero = Math.abs(degVal) < 0.01;
      const isMajor = i % 2 === 0;

      const rInner = radius - (isZero ? 11 : isMajor ? 8 : 4);
      const rOuter = radius + (isZero ? 4 : isMajor ? 2 : 0);

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(tickAngle) * rInner, cy + Math.sin(tickAngle) * rInner);
      ctx.lineTo(cx + Math.cos(tickAngle) * rOuter, cy + Math.sin(tickAngle) * rOuter);
      ctx.strokeStyle = isZero
        ? PALETTE.gold
        : degVal < 0
          ? "rgba(45, 212, 191, 0.65)"
          : "rgba(230, 194, 122, 0.65)";
      ctx.lineWidth = isZero ? 1.8 : isMajor ? 1.3 : 1;
      ctx.stroke();

      // Degree numerals on key ticks (-18°, 0°, +18°)
      if (showAngleLabels && (isZero || i === 0 || i === tickCount)) {
        const labelR = radius + 19;
        const lx = cx + Math.cos(tickAngle) * labelR;
        const ly = cy + Math.sin(tickAngle) * labelR;
        const labelText = isZero
          ? "0°"
          : `${degVal > 0 ? "+" : ""}${Math.round(degVal)}°`;
        ctx.font = "600 9px 'JetBrains Mono', Consolas, monospace";
        ctx.fillStyle = isZero
          ? PALETTE.gold
          : degVal < 0
            ? "rgba(45, 212, 191, 0.85)"
            : "rgba(230, 194, 122, 0.85)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(labelText, lx, ly);
      }
    }

    // 5. Inner 1:1 Mallet Horizon Bar visually matching exact rail tilt angle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(inclinometer.currentAngleRad);

    ctx.beginPath();
    ctx.moveTo(-34, 0);
    ctx.lineTo(-10, 0);
    ctx.moveTo(10, 0);
    ctx.lineTo(34, 0);
    ctx.strokeStyle = "rgba(180, 210, 240, 0.48)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    [-34, 34].forEach((bx, idx) => {
      ctx.beginPath();
      ctx.arc(bx, 0, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = idx === 0 ? PALETTE.teal : PALETTE.gold;
      ctx.fill();
    });
    ctx.restore();

    // 6. Rotating Precision Pointer Needle
    const tipR = radius - 3;
    const tipX = cx + Math.cos(needleGaugeAngle) * tipR;
    const tipY = cy + Math.sin(needleGaugeAngle) * tipR;
    const tailX = cx - Math.cos(needleGaugeAngle) * 11;
    const tailY = cy - Math.sin(needleGaugeAngle) * 11;

    // Tip glow halo
    const tipGlow = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, 13);
    tipGlow.addColorStop(0, activeGlow);
    tipGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = tipGlow;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 13, 0, Math.PI * 2);
    ctx.fill();

    // Pointer shaft
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.stroke();

    // 7. Central Pivot Hub
    ctx.beginPath();
    ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = "#081223";
    ctx.fill();
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.gold;
    ctx.fill();

    // 8. Digital Degree Readout Pill below pivot
    const signedDeg = angleDeg >= 0 ? `+${angleDeg.toFixed(1)}°` : `${angleDeg.toFixed(1)}°`;
    const pillW = 104;
    const pillH = 20;
    const pillX = cx - pillW * 0.5;
    const pillY = cy + 12;

    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 6);
    ctx.fillStyle = "rgba(8, 15, 29, 0.9)";
    ctx.fill();
    ctx.strokeStyle = isInteractiveFocus
      ? activeColor
      : isPositive
        ? "rgba(230, 194, 122, 0.42)"
        : isNegative
          ? "rgba(45, 212, 191, 0.42)"
          : "rgba(148, 179, 214, 0.28)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.font = "600 10px 'JetBrains Mono', Consolas, monospace";
    ctx.fillStyle = activeColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`PITCH ${signedDeg}`, cx, pillY + pillH * 0.5 + 0.5);

    ctx.restore();
  }

  return {
    createInclinometer,
    resetInclinometer,
    isPointOnInclinometer,
    computeAngleDegFromPointer,
    handleInclinometerInput,
    updateInclinometer,
    drawInclinometer,
  };
});

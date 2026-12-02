(function (root, factory) {
  const config =
    typeof module === "object" && module.exports
      ? require("./config.js")
      : root.MarimbaConfig;
  const exported = factory(config);
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.MarimbaBalancing = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  "use strict";

  const INCLINO_CFG = Config.INCLINOMETER_CONFIG;

  const STABILITY_STATUSES = Object.freeze({
    STABLE: "STABLE",
    CAUTION: "CAUTION",
    OVERLOADED: "OVERLOADED",
  });

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function roundTo(value, decimals) {
    const factor = Math.pow(10, decimals || 2);
    return Math.round((Number(value) || 0) * factor) / factor;
  }

  /**
   * Computes a rail's safe maximum load capacity if not explicitly configured on the rail.
   */
  function getRailMaxSafeLoad(rail, baseNodeLoad) {
    if (rail && typeof rail.configuredMaxSafeLoad === "number" && rail.configuredMaxSafeLoad > 0) {
      return rail.configuredMaxSafeLoad;
    }
    const base = Math.max(1, Number(baseNodeLoad) || Number(rail && rail.loadSum) || 1);
    return roundTo(base * 1.42, 2);
  }

  /**
   * Calculates physics-inspired load distribution across all rails based on node weights,
   * lever-arm positions around each rail pivot, and current inclinometer tilt angle.
   */
  function calculateLoadDistribution(rails, nodes, inclinometer) {
    const safeRails = Array.isArray(rails) ? rails : [];
    const safeNodes = Array.isArray(nodes) ? nodes : [];
    const angleDeg = inclinometer ? Number(inclinometer.currentAngleDeg) || 0 : 0;
    const maxAngleDeg = Math.max(
      1,
      inclinometer ? Number(inclinometer.maxAngleDeg) || INCLINO_CFG.maxAngleDeg : INCLINO_CFG.maxAngleDeg
    );
    const pitchNorm = clamp(angleDeg / maxAngleDeg, -1, 1);
    const absPitchNorm = Math.abs(pitchNorm);

    const nodesByRail = {};
    safeRails.forEach((rail) => {
      nodesByRail[rail.id] = [];
    });
    safeNodes.forEach((node) => {
      if (node && node.railId && nodesByRail[node.railId]) {
        nodesByRail[node.railId].push(node);
      }
    });

    let totalBaseLoad = 0;
    let totalCurrentLoad = 0;
    let totalMaxSafeLoad = 0;

    const perRail = safeRails.map((rail) => {
      const assigned = nodesByRail[rail.id] || [];
      const halfLength = Math.max(1, (rail.length || 1) * 0.5);
      const pivotX = rail.pivot ? rail.pivot.x : (rail.start.x + rail.end.x) * 0.5;

      let baseLoad = 0;
      let leftLoad = 0;
      let rightLoad = 0;
      let nodeTorque = 0;

      assigned.forEach((node) => {
        const w = Math.max(0.1, Number(node.loadValue) || 1);
        const relX = clamp((node.x - pivotX) / halfLength, -1, 1);
        baseLoad += w;
        nodeTorque += w * relX;
        if (relX < 0) {
          leftLoad += w;
        } else if (relX > 0) {
          rightLoad += w;
        } else {
          leftLoad += w * 0.5;
          rightLoad += w * 0.5;
        }
      });

      const currentTiltRad = Number(rail.currentTilt) || 0;
      const effectiveTiltDeg = roundTo((currentTiltRad * 180) / Math.PI, 2);
      const slopeMagnitude = Math.abs(Math.sin(currentTiltRad));

      // Dynamic load combines static node weight with slope shear & inclinometer pitch stress
      const dynamicMultiplier = 1 + slopeMagnitude * 0.95 + absPitchNorm * 0.42;
      const effectiveBase = baseLoad > 0 ? baseLoad : 0.5;
      const currentLoad = roundTo(effectiveBase * dynamicMultiplier, 2);
      const maxSafeLoad = getRailMaxSafeLoad(rail, effectiveBase);
      const loadRatio = maxSafeLoad > 0 ? roundTo(currentLoad / maxSafeLoad, 3) : 0;

      // Tilt shifts effective center-of-mass laterally along the rail
      const tiltShiftTorque = pitchNorm * effectiveBase * 0.65;
      const netTorque = roundTo(nodeTorque + tiltShiftTorque, 3);

      totalBaseLoad += baseLoad;
      totalCurrentLoad += currentLoad;
      totalMaxSafeLoad += maxSafeLoad;

      return {
        railId: rail.id,
        label: rail.label,
        baseLoad: roundTo(baseLoad, 2),
        leftLoad: roundTo(leftLoad, 2),
        rightLoad: roundTo(rightLoad, 2),
        currentLoad,
        maxSafeLoad,
        loadRatio,
        netTorque,
        tiltValue: roundTo(angleDeg, 2),
        effectiveTiltDeg,
        tiltRad: currentTiltRad,
      };
    });

    const loadUtilizationPercent =
      totalMaxSafeLoad > 0 ? Math.round((totalCurrentLoad / totalMaxSafeLoad) * 100) : 0;

    return {
      angleDeg: roundTo(angleDeg, 2),
      pitchNorm,
      totalBaseLoad: roundTo(totalBaseLoad, 2),
      totalCurrentLoad: roundTo(totalCurrentLoad, 2),
      totalMaxSafeLoad: roundTo(totalMaxSafeLoad, 2),
      loadUtilizationPercent,
      perRail,
    };
  }

  /**
   * Checks whether any rail exceeds its maximum safe load capacity.
   */
  function checkOverload(rails) {
    const safeRails = Array.isArray(rails) ? rails : [];
    const overloadedRails = [];
    let maxLoadRatio = 0;

    safeRails.forEach((rail) => {
      const currentLoad = Number(rail.currentLoad) || 0;
      const maxSafeLoad = Math.max(0.01, Number(rail.maxSafeLoad) || 1);
      const ratio = currentLoad / maxSafeLoad;
      if (ratio > maxLoadRatio) {
        maxLoadRatio = ratio;
      }
      if (currentLoad > maxSafeLoad) {
        overloadedRails.push({
          railId: rail.id,
          label: rail.label,
          currentLoad,
          maxSafeLoad,
          excessLoad: roundTo(currentLoad - maxSafeLoad, 2),
          loadRatio: roundTo(ratio, 3),
        });
      }
    });

    const isOverloaded = overloadedRails.length > 0;
    const labels = overloadedRails.map((r) => r.label).join(", ");
    const warningMessage = isOverloaded
      ? `OVERLOAD WARNING · ${labels} EXCEEDS SAFE LOAD — LEVEL COMPLETION LOCKED`
      : "";

    return {
      isOverloaded,
      overloadedCount: overloadedRails.length,
      overloadedRailIds: overloadedRails.map((r) => r.railId),
      overloadedRails,
      maxLoadRatio: roundTo(maxLoadRatio, 3),
      canCompleteLevel: !isOverloaded,
      warningMessage,
    };
  }

  /**
   * Calculates overall and per-rail stability status & stability percentage (0..100).
   */
  function calculateStability(rails, balancePercent, overloadInfo) {
    const safeRails = Array.isArray(rails) ? rails : [];
    const overload = overloadInfo || checkOverload(safeRails);

    let worstLoadRatio = 0;
    let avgRailBalance = 0;

    safeRails.forEach((rail) => {
      const ratio = Number(rail.loadRatio) || 0;
      if (ratio > worstLoadRatio) {
        worstLoadRatio = ratio;
      }
      avgRailBalance += Number(rail.balancePercent) || 0;
    });

    avgRailBalance = safeRails.length > 0 ? avgRailBalance / safeRails.length : 100;
    const overallBalance =
      typeof balancePercent === "number" ? balancePercent : Math.round(avgRailBalance);

    // Penalize stability as load ratio approaches or exceeds 1.0
    const loadStressPenalty = Math.max(0, (worstLoadRatio - 0.72) * 110);
    const overloadPenalty = overload.isOverloaded ? 22 * overload.overloadedCount : 0;
    const rawStability = overallBalance * 0.85 + 15 - loadStressPenalty - overloadPenalty;
    const stabilityPercent = Math.round(clamp(rawStability, 0, 100));

    let stabilityStatus = STABILITY_STATUSES.STABLE;
    if (overload.isOverloaded || stabilityPercent < 45) {
      stabilityStatus = STABILITY_STATUSES.OVERLOADED;
    } else if (worstLoadRatio >= 0.85 || stabilityPercent < 75) {
      stabilityStatus = STABILITY_STATUSES.CAUTION;
    }

    return {
      stabilityPercent,
      stabilityStatus,
      worstLoadRatio: roundTo(worstLoadRatio, 3),
      isOverloaded: overload.isOverloaded,
    };
  }

  /**
   * Updates every rail's load, balancePercent, tiltValue, stabilityStatus, and overload flags,
   * and returns an aggregated network telemetry snapshot.
   */
  function updateRailBalance(rails, nodes, inclinometer) {
    const distribution = calculateLoadDistribution(rails, nodes, inclinometer);
    const safeRails = Array.isArray(rails) ? rails : [];
    const byId = {};
    distribution.perRail.forEach((entry) => {
      byId[entry.railId] = entry;
    });

    let balanceSum = 0;

    safeRails.forEach((rail) => {
      const metrics = byId[rail.id];
      if (!metrics) {
        return;
      }

      const torqueFactor =
        metrics.baseLoad > 0 ? Math.abs(metrics.netTorque) / metrics.baseLoad : 0;
      const overloadExcess = Math.max(0, metrics.loadRatio - 1) * 95;
      const rawRailBalance = 100 - torqueFactor * 46 - overloadExcess;
      const railBalancePercent = Math.round(clamp(rawRailBalance, 0, 100));
      const isRailOverloaded = metrics.currentLoad > metrics.maxSafeLoad;

      let railStability = STABILITY_STATUSES.STABLE;
      if (isRailOverloaded) {
        railStability = STABILITY_STATUSES.OVERLOADED;
      } else if (metrics.loadRatio >= 0.85 || railBalancePercent < 75) {
        railStability = STABILITY_STATUSES.CAUTION;
      }

      rail.loadSum = metrics.baseLoad;
      rail.currentLoad = metrics.currentLoad;
      rail.maxSafeLoad = metrics.maxSafeLoad;
      rail.loadRatio = metrics.loadRatio;
      rail.netTorque = metrics.netTorque;
      rail.tiltValue = metrics.tiltValue;
      rail.balancePercent = railBalancePercent;
      rail.stabilityStatus = railStability;
      rail.isOverloaded = isRailOverloaded;

      balanceSum += railBalancePercent;
    });

    const overallBalancePercent =
      safeRails.length > 0 ? Math.round(balanceSum / safeRails.length) : 100;
    const overload = checkOverload(safeRails);
    const stability = calculateStability(safeRails, overallBalancePercent, overload);

    let loadStatus = "NORMAL";
    if (overload.isOverloaded) {
      loadStatus = "OVERLOAD";
    } else if (overload.maxLoadRatio >= 0.85) {
      loadStatus = "HIGH";
    }

    return {
      balancePercent: overallBalancePercent,
      totalCurrentLoad: distribution.totalCurrentLoad,
      totalMaxSafeLoad: distribution.totalMaxSafeLoad,
      loadUtilizationPercent: distribution.loadUtilizationPercent,
      loadStatus,
      stabilityPercent: stability.stabilityPercent,
      stabilityStatus: stability.stabilityStatus,
      isOverloaded: overload.isOverloaded,
      canCompleteLevel: overload.canCompleteLevel,
      overload,
      distribution,
    };
  }

  return {
    STABILITY_STATUSES,
    calculateLoadDistribution,
    updateRailBalance,
    calculateStability,
    checkOverload,
  };
});

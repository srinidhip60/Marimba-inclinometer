(function (root, factory) {
  const config =
    typeof module === "object" && module.exports
      ? require("./config.js")
      : root.MarimbaConfig;
  const exported = factory(config);
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.MarimbaEntities = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  "use strict";

  const PALETTE = Config.PALETTE;
  const PHYSICS = Config.PHYSICS_CONFIG;

  function clonePoint(point) {
    return {
      x: Number(point && point.x) || 0,
      y: Number(point && point.y) || 0,
    };
  }

  /**
   * Computes a node's resting coordinates along a rail segment, slightly above its top surface.
   */
  function computeNodePositionOnRail(rail, fraction, radius) {
    const start = rail.start;
    const end = rail.end;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    let nx = dy / length;
    let ny = -dx / length;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }

    const clampedFraction = Math.max(0, Math.min(1, Number(fraction) || 0));
    const px = start.x + dx * clampedFraction;
    const py = start.y + dy * clampedFraction;
    const thickness = Number(rail.thickness) || PHYSICS.defaultRailThickness;
    const nodeRadius = Number(radius) || PHYSICS.defaultNodeRadius;
    const clearance = thickness * 0.5 + nodeRadius + PHYSICS.nodeRailClearance;

    return {
      x: Math.round(px + nx * clearance),
      y: Math.round(py + ny * clearance),
    };
  }

  /**
   * Creates a normalized Rail data structure compatible with Canvas rendering and future tilt physics.
   */
  function createRail(spec, index) {
    const start = clonePoint(spec && spec.start);
    const end = clonePoint(spec && spec.end);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    const baseTilt = Math.atan2(dy, dx);
    const railIndex = typeof index === "number" ? index : Number(spec && spec.index) || 0;
    const accentColor =
      spec && spec.accentColor === "gold"
        ? PALETTE.gold
        : spec && spec.accentColor === "teal"
          ? PALETTE.teal
          : (spec && spec.accentColor) || (railIndex % 2 === 1 ? PALETTE.gold : PALETTE.teal);

    const dampenerSpec = (spec && spec.dampener) || {};

    return {
      id: (spec && spec.id) || `rail-${railIndex + 1}`,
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
      thickness: Number(spec && spec.thickness) || PHYSICS.defaultRailThickness,
      color: (spec && spec.color) || PALETTE.railBody,
      accentColor,
      barCount: Number(spec && spec.barCount) || PHYSICS.defaultBarCount,
      dampener: {
        enabled: Boolean(dampenerSpec.enabled),
        beatModulo: Number(dampenerSpec.beatModulo) || 2,
        activeBeat: Number(dampenerSpec.activeBeat) || 1,
        isActive: false,
      },
      assignedNodeIds: [],
      loadSum: 0,
      netTorque: 0,
    };
  }

  function validateRail(rail) {
    return Boolean(
      rail &&
        typeof rail.id === "string" &&
        rail.start &&
        rail.end &&
        Number.isFinite(rail.start.x) &&
        Number.isFinite(rail.start.y) &&
        Number.isFinite(rail.end.x) &&
        Number.isFinite(rail.end.y) &&
        rail.length > 0 &&
        rail.thickness > 0
    );
  }

  /**
   * Creates a normalized Node data structure with charge, load, and rail placement metadata.
   */
  function createNode(spec, rail, index) {
    const nodeIndex = typeof index === "number" ? index : 0;
    const radius = Number(spec && spec.radius) || PHYSICS.defaultNodeRadius;
    const fraction =
      spec && typeof spec.t === "number" ? Math.max(0, Math.min(1, spec.t)) : 0.5;
    const charge =
      spec && typeof spec.charge === "number" ? Math.sign(spec.charge) : -1;
    const loadValue =
      spec && typeof spec.loadValue === "number" && spec.loadValue > 0
        ? spec.loadValue
        : PHYSICS.defaultNodeLoad;

    const position = rail
      ? computeNodePositionOnRail(rail, fraction, radius)
      : clonePoint(spec);

    const tone = charge > 0 ? "gold" : charge < 0 ? "teal" : "neutral";

    return {
      id: (spec && spec.id) || `node-${nodeIndex + 1}`,
      railId: rail ? rail.id : (spec && spec.railId) || null,
      railIndex:
        rail && typeof rail.index === "number"
          ? rail.index
          : Number(spec && spec.railIndex) || 0,
      t: fraction,
      x: position.x,
      y: position.y,
      charge,
      loadValue,
      radius,
      tone,
      phase: spec && typeof spec.phase === "number" ? spec.phase : nodeIndex * 1.1,
      velocity: 0,
      isLocked: Boolean(spec && spec.isLocked),
      isColliding: false,
    };
  }

  function validateNode(node) {
    return Boolean(
      node &&
        typeof node.id === "string" &&
        Number.isFinite(node.x) &&
        Number.isFinite(node.y) &&
        Number.isFinite(node.radius) &&
        node.radius > 0 &&
        [-1, 0, 1].includes(node.charge) &&
        Number.isFinite(node.loadValue) &&
        node.loadValue > 0
    );
  }

  /**
   * Manages structural collision records, proximity checks, and same-charge rail conflict tracking.
   */
  function createCollisionManager(options) {
    const padding =
      options && typeof options.paddingPx === "number"
        ? options.paddingPx
        : PHYSICS.collisionPaddingPx;

    const manager = {
      paddingPx: padding,
      pairs: [],
      railConflicts: {},
      boundsViolations: [],
      dampenerHits: [],
      totalCollisions: 0,
      activeConflictCount: 0,
      lastCheckedAt: 0,

      reset() {
        this.pairs = [];
        this.railConflicts = {};
        this.boundsViolations = [];
        this.dampenerHits = [];
        this.totalCollisions = 0;
        this.activeConflictCount = 0;
        this.lastCheckedAt = 0;
      },

      checkProximity(nodeA, nodeB) {
        if (!nodeA || !nodeB || nodeA.id === nodeB.id) {
          return { collided: false, distance: Infinity, overlap: 0 };
        }
        const dx = nodeB.x - nodeA.x;
        const dy = nodeB.y - nodeA.y;
        const distance = Math.hypot(dx, dy);
        const minDistance = nodeA.radius + nodeB.radius + this.paddingPx;
        const overlap = Math.max(0, minDistance - distance);
        return {
          collided: distance < minDistance,
          distance,
          overlap,
        };
      },

      evaluateSameChargeOnRails(rails, nodes) {
        const conflicts = {};
        (rails || []).forEach((rail) => {
          conflicts[rail.id] = {
            railId: rail.id,
            positiveCount: 0,
            negativeCount: 0,
            neutralCount: 0,
            sameChargeConflict: false,
            nodeIds: [],
          };
        });

        (nodes || []).forEach((node) => {
          const entry = conflicts[node.railId];
          if (!entry) {
            return;
          }
          entry.nodeIds.push(node.id);
          if (node.charge > 0) {
            entry.positiveCount += 1;
          } else if (node.charge < 0) {
            entry.negativeCount += 1;
          } else {
            entry.neutralCount += 1;
          }
          entry.sameChargeConflict =
            entry.positiveCount > 1 || entry.negativeCount > 1;
        });

        return conflicts;
      },

      updateSnapshot(rails, nodes, timestamp) {
        const safeNodes = Array.isArray(nodes) ? nodes : [];
        const safeRails = Array.isArray(rails) ? rails : [];

        this.pairs = [];
        this.boundsViolations = [];
        safeNodes.forEach((node) => {
          node.isColliding = false;
          if (node.t < 0 || node.t > 1) {
            this.boundsViolations.push(node.id);
          }
        });

        for (let i = 0; i < safeNodes.length; i += 1) {
          for (let j = i + 1; j < safeNodes.length; j += 1) {
            const nodeA = safeNodes[i];
            const nodeB = safeNodes[j];
            const proximity = this.checkProximity(nodeA, nodeB);
            if (proximity.collided) {
              const sameCharge = nodeA.charge !== 0 && nodeA.charge === nodeB.charge;
              nodeA.isColliding = true;
              nodeB.isColliding = true;
              this.pairs.push({
                nodeAId: nodeA.id,
                nodeBId: nodeB.id,
                railId: nodeA.railId === nodeB.railId ? nodeA.railId : null,
                type: sameCharge ? "SAME_CHARGE" : "PROXIMITY",
                distance: proximity.distance,
                overlap: proximity.overlap,
              });
            }
          }
        }

        this.railConflicts = this.evaluateSameChargeOnRails(safeRails, safeNodes);

        const railConflictTotal = Object.values(this.railConflicts).filter(
          (item) => item.sameChargeConflict
        ).length;

        this.activeConflictCount =
          this.pairs.length + railConflictTotal + this.boundsViolations.length;
        this.totalCollisions += this.pairs.length;
        this.lastCheckedAt = Number(timestamp) || 0;

        return {
          pairCount: this.pairs.length,
          railConflictCount: railConflictTotal,
          boundsViolationCount: this.boundsViolations.length,
          activeConflictCount: this.activeConflictCount,
        };
      },
    };

    return manager;
  }

  return {
    computeNodePositionOnRail,
    createRail,
    validateRail,
    createNode,
    validateNode,
    createCollisionManager,
  };
});

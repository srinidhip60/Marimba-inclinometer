(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const config = isNode ? require("./config.js") : root.MarimbaConfig;
  const rails = isNode ? require("./rails.js") : root.MarimbaRails;
  const exported = factory(config, rails);
  if (isNode) {
    module.exports = exported;
  }
  root.MarimbaNodes = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rails) {
  "use strict";

  const PALETTE = Config.PALETTE;
  const PHYSICS = Config.PHYSICS_CONFIG;
  const CHARGE_TYPES = Config.CHARGE_TYPES;
  const MOVEMENT_STATES = Config.NODE_MOVEMENT_STATES;
  const DEFAULT_BOUNDS = Config.GAMEPLAY_BOUNDS || {
    left: 48,
    right: Config.LOGICAL_WIDTH - 48,
    top: 96,
    bottom: 595,
  };

  let generatedNodeCounter = 0;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const x = clamp(t, 0, 1) - 1;
    return 1 + c3 * x * x * x + c1 * x * x;
  }

  function clonePoint(point) {
    return {
      x: Number(point && point.x) || 0,
      y: Number(point && point.y) || 0,
    };
  }

  /**
   * Normalizes charge inputs so Positive = +1 ("positive", teal) and Negative = -1 ("negative", gold).
   */
  function normalizeCharge(chargeInput, chargeTypeInput) {
    const rawType = typeof chargeTypeInput === "string" ? chargeTypeInput.trim().toLowerCase() : "";
    if (rawType === "positive" || rawType === "pos" || rawType === "+" || rawType === "teal") {
      return {
        charge: 1,
        chargeType: CHARGE_TYPES.POSITIVE.key,
        tone: CHARGE_TYPES.POSITIVE.tone,
        color: CHARGE_TYPES.POSITIVE.color,
        softColor: CHARGE_TYPES.POSITIVE.softColor,
        label: CHARGE_TYPES.POSITIVE.label,
      };
    }
    if (rawType === "negative" || rawType === "neg" || rawType === "-" || rawType === "gold") {
      return {
        charge: -1,
        chargeType: CHARGE_TYPES.NEGATIVE.key,
        tone: CHARGE_TYPES.NEGATIVE.tone,
        color: CHARGE_TYPES.NEGATIVE.color,
        softColor: CHARGE_TYPES.NEGATIVE.softColor,
        label: CHARGE_TYPES.NEGATIVE.label,
      };
    }

    const numeric = typeof chargeInput === "number" ? Math.sign(chargeInput) : 0;
    if (numeric > 0 || chargeInput === "+") {
      return {
        charge: 1,
        chargeType: CHARGE_TYPES.POSITIVE.key,
        tone: CHARGE_TYPES.POSITIVE.tone,
        color: CHARGE_TYPES.POSITIVE.color,
        softColor: CHARGE_TYPES.POSITIVE.softColor,
        label: CHARGE_TYPES.POSITIVE.label,
      };
    }
    if (numeric < 0 || chargeInput === "-") {
      return {
        charge: -1,
        chargeType: CHARGE_TYPES.NEGATIVE.key,
        tone: CHARGE_TYPES.NEGATIVE.tone,
        color: CHARGE_TYPES.NEGATIVE.color,
        softColor: CHARGE_TYPES.NEGATIVE.softColor,
        label: CHARGE_TYPES.NEGATIVE.label,
      };
    }

    // Default to positive teal when unspecified
    return {
      charge: 1,
      chargeType: CHARGE_TYPES.POSITIVE.key,
      tone: CHARGE_TYPES.POSITIVE.tone,
      color: CHARGE_TYPES.POSITIVE.color,
      softColor: CHARGE_TYPES.POSITIVE.softColor,
      label: CHARGE_TYPES.POSITIVE.label,
    };
  }

  /**
   * Computes a node's resting coordinates along a rail segment, slightly above its top surface.
   */
  function computeNodePositionOnRail(rail, fraction, radius) {
    const thickness = Number(rail && rail.thickness) || PHYSICS.defaultRailThickness;
    const nodeRadius = Number(radius) || PHYSICS.defaultNodeRadius;
    const clearance = thickness * 0.5 + nodeRadius + PHYSICS.nodeRailClearance;
    const pos = Rails.getRailPosition(rail, fraction, clearance);

    return {
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      anchorX: Math.round(pos.x - pos.nx * (clearance - thickness * 0.5)),
      anchorY: Math.round(pos.y - pos.ny * (clearance - thickness * 0.5)),
      nx: pos.nx,
      ny: pos.ny,
      t: pos.t,
    };
  }

  /**
   * Projects a Canvas coordinate onto a rail segment, returning normalized fraction t and distance.
   */
  function projectPointOntoRail(rail, x, y) {
    if (!rail || !rail.start || !rail.end) {
      return { t: 0.5, distance: Infinity, closestX: 0, closestY: 0 };
    }
    const dx = rail.end.x - rail.start.x;
    const dy = rail.end.y - rail.start.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 0) {
      return {
        t: 0.5,
        distance: Math.hypot(x - rail.start.x, y - rail.start.y),
        closestX: rail.start.x,
        closestY: rail.start.y,
      };
    }

    const minT = rail.boundaries ? rail.boundaries.minT : 0.06;
    const maxT = rail.boundaries ? rail.boundaries.maxT : 0.94;
    const rawT = ((x - rail.start.x) * dx + (y - rail.start.y) * dy) / lenSq;
    const clampedT = clamp(rawT, minT, maxT);
    const closestX = rail.start.x + dx * clampedT;
    const closestY = rail.start.y + dy * clampedT;

    // Also measure distance to the resting surface slightly above the rail
    const restPos = Rails.getRailPosition(
      rail,
      clampedT,
      (rail.thickness || PHYSICS.defaultRailThickness) * 0.5 + PHYSICS.defaultNodeRadius
    );
    const distToRail = Math.hypot(x - closestX, y - closestY);
    const distToRest = Math.hypot(x - restPos.x, y - restPos.y);

    return {
      t: clampedT,
      distance: Math.min(distToRail, distToRest),
      closestX,
      closestY,
    };
  }

  /**
   * Creates a charged Node entity with unique ID, position, radius, charge type,
   * assigned rail, and movement state.
   */
  function createNode(spec, rail, index) {
    const safeSpec = spec && typeof spec === "object" ? spec : {};
    const nodeIndex = typeof index === "number" ? index : 0;

    let id = typeof safeSpec.id === "string" ? safeSpec.id.trim() : "";
    if (!id) {
      generatedNodeCounter += 1;
      id = `node-${nodeIndex + 1}-${generatedNodeCounter}`;
    }

    const radius =
      Number(safeSpec.radius) > 0 ? Number(safeSpec.radius) : PHYSICS.defaultNodeRadius;
    const minT = rail && rail.boundaries ? rail.boundaries.minT : 0.06;
    const maxT = rail && rail.boundaries ? rail.boundaries.maxT : 0.94;
    const fraction =
      typeof safeSpec.t === "number" ? clamp(safeSpec.t, minT, maxT) : 0.5;

    const chargeInfo = normalizeCharge(safeSpec.charge, safeSpec.chargeType);
    const loadValue =
      typeof safeSpec.loadValue === "number" && safeSpec.loadValue > 0
        ? safeSpec.loadValue
        : PHYSICS.defaultNodeLoad;

    const position = rail
      ? computeNodePositionOnRail(rail, fraction, radius)
      : {
          ...clonePoint(safeSpec),
          anchorX: Number(safeSpec.x) || 0,
          anchorY: Number(safeSpec.y) || 0,
        };

    const assignedRailId = rail
      ? rail.id
      : safeSpec.assignedRail || safeSpec.railId || null;
    const assignedRailIndex =
      rail && typeof rail.index === "number"
        ? rail.index
        : Number(safeSpec.railIndex) || 0;

    const isLocked = Boolean(safeSpec.isLocked);
    const movementState =
      typeof safeSpec.movementState === "string" && safeSpec.movementState
        ? safeSpec.movementState
        : isLocked
          ? MOVEMENT_STATES.LOCKED
          : MOVEMENT_STATES.IDLE;

    const appearProgress =
      typeof safeSpec.appearProgress === "number"
        ? clamp(safeSpec.appearProgress, 0, 1)
        : safeSpec.animateAppear
          ? 0
          : 1;

    return {
      id,
      x: position.x,
      y: position.y,
      renderX: position.x,
      renderY: position.y,
      dragTargetX: position.x,
      dragTargetY: position.y,
      targetX: position.x,
      targetY: position.y,
      anchorX: position.anchorX,
      anchorY: position.anchorY,
      radius,
      charge: chargeInfo.charge,
      chargeType: chargeInfo.chargeType,
      tone: chargeInfo.tone,
      color: chargeInfo.color,
      railId: assignedRailId,
      assignedRail: assignedRailId,
      railIndex: assignedRailIndex,
      t: fraction,
      originRailId: assignedRailId,
      originRailIndex: assignedRailIndex,
      originT: fraction,
      movementState,
      velocity: Number(safeSpec.velocity) || 0,
      loadValue,
      phase: typeof safeSpec.phase === "number" ? safeSpec.phase : nodeIndex * 1.1,
      appearProgress,
      appearDelay: Number(safeSpec.appearDelay) || 0,
      appearElapsed: 0,
      blockedTimer: 0,
      placementBounce: 0,
      placementRipple: null,
      idleOffsetY: 0,
      isDragging: movementState === MOVEMENT_STATES.DRAGGING,
      isHovered: false,
      isSelected: false,
      isLocked,
      isColliding: false,
      hasConflict: false,
      conflictReason: null,
    };
  }

  /**
   * Checks whether two nodes physically overlap OR share the same rail with identical charge.
   * Also supports array invocation: detectNodeCollision(nodesArray, railsArray, options).
   */
  function detectNodeCollision(nodeA, nodeB, options) {
    if (Array.isArray(nodeA)) {
      const nodes = nodeA;
      const rails = Array.isArray(nodeB) ? nodeB : [];
      const opts = options || {};
      const pairs = [];
      const physicalCollisions = [];
      const chargeConflicts = [];

      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
          const result = detectNodeCollision(nodes[i], nodes[j], opts);
          if (result.collided) {
            pairs.push(result);
            if (result.physicalCollision) {
              physicalCollisions.push(result);
            }
            if (result.sameChargeConflict) {
              chargeConflicts.push(result);
            }
          }
        }
      }

      const railCheck = rails.length > 0 ? checkChargeConflict(rails, nodes) : null;
      const affectedRailIds = railCheck
        ? railCheck.affectedRailIds
        : Array.from(
            new Set(chargeConflicts.map((c) => c.railId).filter(Boolean))
          );

      return {
        hasCollision: pairs.length > 0 || Boolean(railCheck && railCheck.hasConflict),
        collisionCount: pairs.length,
        pairs,
        physicalCollisions,
        chargeConflicts,
        railConflicts: railCheck ? railCheck.byRailId : {},
        affectedRailIds,
      };
    }

    if (!nodeA || !nodeB || nodeA.id === nodeB.id) {
      return {
        collided: false,
        physicalCollision: false,
        sameChargeConflict: false,
        sameRail: false,
        distance: Infinity,
        minDistance: 0,
        overlap: 0,
        type: "NONE",
        railId: null,
        nodeAId: nodeA ? nodeA.id : null,
        nodeBId: nodeB ? nodeB.id : null,
      };
    }

    const opts = options || {};
    const padding =
      typeof opts.paddingPx === "number" ? opts.paddingPx : PHYSICS.collisionPaddingPx;
    const includeSameChargeRule = opts.includeSameChargeRule !== false;

    const dx = (Number(nodeB.x) || 0) - (Number(nodeA.x) || 0);
    const dy = (Number(nodeB.y) || 0) - (Number(nodeA.y) || 0);
    const distance = Math.hypot(dx, dy);
    const radiusA = Number(nodeA.radius) || PHYSICS.defaultNodeRadius;
    const radiusB = Number(nodeB.radius) || PHYSICS.defaultNodeRadius;
    const minDistance = radiusA + radiusB + padding;
    const overlap = Math.max(0, minDistance - distance);
    const physicalCollision = distance < minDistance;

    const railA = nodeA.assignedRail || nodeA.railId;
    const railB = nodeB.assignedRail || nodeB.railId;
    const sameRail = Boolean(railA && railB && railA === railB);

    const chargeA = normalizeCharge(nodeA.charge, nodeA.chargeType).charge;
    const chargeB = normalizeCharge(nodeB.charge, nodeB.chargeType).charge;
    const sameChargeConflict =
      includeSameChargeRule && sameRail && chargeA !== 0 && chargeA === chargeB;

    const collided = physicalCollision || sameChargeConflict;
    const type = sameChargeConflict
      ? "SAME_CHARGE_RAIL"
      : physicalCollision
        ? "PROXIMITY"
        : "NONE";

    return {
      collided,
      physicalCollision,
      sameChargeConflict,
      sameRail,
      distance,
      minDistance,
      overlap,
      type,
      railId: sameRail ? railA : null,
      nodeAId: nodeA.id,
      nodeBId: nodeB.id,
    };
  }

  /**
   * Checks whether a rail (or rail network, or node pair) has an identical-charge conflict.
   * Supports:
   * - checkChargeConflict(rail, nodes, candidateNode)
   * - checkChargeConflict(railId, nodes, candidateNode)
   * - checkChargeConflict(railsArray, nodes)
   * - checkChargeConflict(nodeA, nodeB)
   */
  function checkChargeConflict(railOrRails, nodesOrNodeB, candidateNode) {
    // Signature: checkChargeConflict(nodeA, nodeB)
    if (
      railOrRails &&
      !Array.isArray(railOrRails) &&
      typeof railOrRails === "object" &&
      "charge" in railOrRails &&
      nodesOrNodeB &&
      !Array.isArray(nodesOrNodeB) &&
      typeof nodesOrNodeB === "object" &&
      "charge" in nodesOrNodeB
    ) {
      const nodeA = railOrRails;
      const nodeB = nodesOrNodeB;
      if (nodeA.id && nodeB.id && nodeA.id === nodeB.id) {
        return { hasConflict: false, sameRail: false, sameCharge: false, warning: "" };
      }
      const railA = nodeA.assignedRail || nodeA.railId;
      const railB = nodeB.assignedRail || nodeB.railId;
      const sameRail = Boolean(railA && railB && railA === railB);
      const infoA = normalizeCharge(nodeA.charge, nodeA.chargeType);
      const infoB = normalizeCharge(nodeB.charge, nodeB.chargeType);
      const sameCharge = infoA.charge === infoB.charge;
      const hasConflict = sameRail && sameCharge;
      const colorName = infoA.charge > 0 ? "TEAL" : "GOLD";
      return {
        hasConflict,
        sameRail,
        sameCharge,
        conflictChargeType: hasConflict ? infoA.chargeType : null,
        railId: sameRail ? railA : null,
        warning: hasConflict
          ? `CHARGE CONFLICT · IDENTICAL ${infoA.label} (${colorName}) NODES ON RAIL ${railA}`
          : "",
      };
    }

    // Signature: checkChargeConflict(railsArray, nodes)
    if (Array.isArray(railOrRails)) {
      const rails = railOrRails;
      const nodes = Array.isArray(nodesOrNodeB) ? nodesOrNodeB : [];
      const byRailId = {};
      const affectedRails = [];
      const affectedRailIds = [];
      const conflictingNodeSet = new Set();

      rails.forEach((rail) => {
        if (!rail || !rail.id) {
          return;
        }
        const entry = checkChargeConflict(rail, nodes, candidateNode);
        byRailId[rail.id] = entry;
        if (entry.hasConflict) {
          affectedRails.push(entry);
          affectedRailIds.push(rail.id);
          entry.conflictingNodeIds.forEach((nid) => conflictingNodeSet.add(nid));
        }
      });

      const railLabels = affectedRails.map((r) => r.railLabel || r.railId).join(", ");
      const warning =
        affectedRails.length > 0
          ? affectedRails.length === 1
            ? affectedRails[0].warning
            : `CHARGE CONFLICT · ${railLabels} HAVE IDENTICAL CHARGES — SEPARATE NODES TO RESOLVE`
          : "";

      return {
        hasConflict: affectedRails.length > 0,
        conflictCount: affectedRails.length,
        affectedRailIds,
        affectedRails,
        byRailId,
        conflictingNodeIds: Array.from(conflictingNodeSet),
        warning,
      };
    }

    // Signature: checkChargeConflict(railOrId, nodes, candidateNode)
    const railObj =
      typeof railOrRails === "object" && railOrRails !== null ? railOrRails : null;
    const railId = railObj ? railObj.id : typeof railOrRails === "string" ? railOrRails : null;
    const railLabel = (railObj && railObj.label) || railId || "RAIL";
    const safeNodes = Array.isArray(nodesOrNodeB) ? nodesOrNodeB : [];

    if (!railId) {
      return {
        hasConflict: false,
        railId: null,
        railLabel,
        positiveCount: 0,
        negativeCount: 0,
        positiveNodeIds: [],
        negativeNodeIds: [],
        conflictingNodeIds: [],
        conflictChargeType: null,
        warning: "",
      };
    }

    const occupants = safeNodes.filter((n) => {
      if (!n) {
        return false;
      }
      if (candidateNode && n.id === candidateNode.id) {
        return false;
      }
      return (n.assignedRail || n.railId) === railId;
    });

    if (candidateNode) {
      occupants.push(candidateNode);
    }

    const positiveNodes = [];
    const negativeNodes = [];
    occupants.forEach((n) => {
      const info = normalizeCharge(n.charge, n.chargeType);
      if (info.charge > 0) {
        positiveNodes.push(n.id);
      } else {
        negativeNodes.push(n.id);
      }
    });

    const posConflict = positiveNodes.length > 1;
    const negConflict = negativeNodes.length > 1;
    const hasConflict = posConflict || negConflict;

    const conflictingNodeIds = [];
    if (posConflict) {
      positiveNodes.forEach((id) => conflictingNodeIds.push(id));
    }
    if (negConflict) {
      negativeNodes.forEach((id) => conflictingNodeIds.push(id));
    }

    let conflictChargeType = null;
    let warning = "";
    if (posConflict && negConflict) {
      conflictChargeType = "both";
      warning = `CHARGE CONFLICT · ${railLabel} HAS MULTIPLE IDENTICAL CHARGES`;
    } else if (posConflict) {
      conflictChargeType = CHARGE_TYPES.POSITIVE.key;
      warning = candidateNode
        ? `CHARGE CONFLICT · ${railLabel} ALREADY HOLDS A POSITIVE (TEAL) NODE`
        : `CHARGE CONFLICT · ${railLabel} HAS IDENTICAL POSITIVE (TEAL) NODES`;
    } else if (negConflict) {
      conflictChargeType = CHARGE_TYPES.NEGATIVE.key;
      warning = candidateNode
        ? `CHARGE CONFLICT · ${railLabel} ALREADY HOLDS A NEGATIVE (GOLD) NODE`
        : `CHARGE CONFLICT · ${railLabel} HAS IDENTICAL NEGATIVE (GOLD) NODES`;
    }

    return {
      hasConflict,
      railId,
      railLabel,
      positiveCount: positiveNodes.length,
      negativeCount: negativeNodes.length,
      positiveNodeIds: positiveNodes,
      negativeNodeIds: negativeNodes,
      conflictingNodeIds,
      conflictChargeType,
      warning,
    };
  }

  /**
   * Computes a non-overlapping normalized position t along targetRail for a node.
   */
  function findCleanPositionOnRail(node, targetRail, occupants, desiredT, strictPosition) {
    const minT = targetRail.boundaries ? targetRail.boundaries.minT : 0.06;
    const maxT = targetRail.boundaries ? targetRail.boundaries.maxT : 0.94;
    const clampedDesired = clamp(typeof desiredT === "number" ? desiredT : node.t || 0.5, minT, maxT);

    if (!Array.isArray(occupants) || occupants.length === 0) {
      return { t: clampedDesired, collided: false };
    }

    const railLen = Math.max(1, targetRail.length || Math.hypot(
      targetRail.end.x - targetRail.start.x,
      targetRail.end.y - targetRail.start.y
    ));
    const nodeRadius = Number(node.radius) || PHYSICS.defaultNodeRadius;

    function overlapsAt(candidateT) {
      const candidatePos = computeNodePositionOnRail(targetRail, candidateT, nodeRadius);
      for (let i = 0; i < occupants.length; i += 1) {
        const other = occupants[i];
        const otherPos = computeNodePositionOnRail(targetRail, other.t, other.radius);
        const minGap = nodeRadius + (Number(other.radius) || PHYSICS.defaultNodeRadius) + PHYSICS.collisionPaddingPx;
        const dist = Math.hypot(candidatePos.x - otherPos.x, candidatePos.y - otherPos.y);
        if (dist < minGap) {
          return true;
        }
      }
      return false;
    }

    if (!overlapsAt(clampedDesired)) {
      return { t: clampedDesired, collided: false };
    }

    if (strictPosition) {
      return { t: clampedDesired, collided: true };
    }

    // Search outward in small steps along the rail for the nearest non-overlapping slot
    const stepT = Math.max(0.03, (nodeRadius * 2.2) / railLen);
    for (let k = 1; k <= 24; k += 1) {
      const rightT = clamp(clampedDesired + k * stepT, minT, maxT);
      if (!overlapsAt(rightT)) {
        return { t: rightT, collided: false };
      }
      const leftT = clamp(clampedDesired - k * stepT, minT, maxT);
      if (!overlapsAt(leftT)) {
        return { t: leftT, collided: false };
      }
    }

    return { t: clampedDesired, collided: true };
  }

  /**
   * Validates whether a node can legally occupy or enter targetRail:
   * - Rejects identical-charge nodes sharing the same rail
   * - Allows opposite-charge nodes to share a rail if load capacity allows it
   * - Checks physical spacing along the rail
   */
  function validateRailAssignment(node, targetRail, allNodes, options) {
    const opts = options || {};
    const resolvedRail =
      typeof targetRail === "string" && Array.isArray(opts.rails)
        ? opts.rails.find((r) => r && r.id === targetRail)
        : targetRail;

    if (!node || !resolvedRail || !resolvedRail.id) {
      return {
        valid: false,
        allowed: false,
        reason: "INVALID_INPUT",
        warning: "INVALID RAIL ASSIGNMENT TARGET",
        railId: resolvedRail ? resolvedRail.id : null,
        railLabel: resolvedRail ? resolvedRail.label : "",
        nodeId: node ? node.id : null,
        chargeType: node ? node.chargeType : null,
        conflictingNodeIds: [],
        projectedBaseLoad: 0,
        maxSafeLoad: null,
        suggestedT: 0.5,
      };
    }

    if (node.isLocked) {
      return {
        valid: false,
        allowed: false,
        reason: "NODE_LOCKED",
        warning: `NODE ${node.id.toUpperCase()} IS LOCKED ON ${resolvedRail.label || resolvedRail.id}`,
        railId: resolvedRail.id,
        railLabel: resolvedRail.label || resolvedRail.id,
        nodeId: node.id,
        chargeType: node.chargeType,
        conflictingNodeIds: [],
        projectedBaseLoad: Number(node.loadValue) || 1,
        maxSafeLoad: resolvedRail.maxSafeLoad || null,
        suggestedT: node.t,
      };
    }

    const safeNodes = Array.isArray(allNodes) ? allNodes : [];
    const occupants = safeNodes.filter(
      (n) => n && n.id !== node.id && (n.assignedRail || n.railId) === resolvedRail.id
    );

    const chargeInfo = normalizeCharge(node.charge, node.chargeType);
    const sameChargeOccupants = occupants.filter(
      (other) => normalizeCharge(other.charge, other.chargeType).charge === chargeInfo.charge
    );

    if (sameChargeOccupants.length > 0) {
      const colorName = chargeInfo.charge > 0 ? "TEAL" : "GOLD";
      const railLabel = resolvedRail.label || resolvedRail.id;
      return {
        valid: false,
        allowed: false,
        reason: "SAME_CHARGE_CONFLICT",
        warning: `CHARGE CONFLICT · ${railLabel} ALREADY HAS A ${chargeInfo.label} (${colorName}) NODE — MOVE BLOCKED`,
        railId: resolvedRail.id,
        railLabel,
        nodeId: node.id,
        chargeType: chargeInfo.chargeType,
        conflictingNodeIds: sameChargeOccupants.map((o) => o.id),
        projectedBaseLoad:
          occupants.reduce((sum, n) => sum + (Number(n.loadValue) || 1), 0) +
          (Number(node.loadValue) || 1),
        maxSafeLoad: resolvedRail.configuredMaxSafeLoad || resolvedRail.maxSafeLoad || null,
        suggestedT: node.t,
      };
    }

    // Load capacity verification for opposite-charge sharing
    const existingBaseLoad = occupants.reduce(
      (sum, n) => sum + Math.max(0.1, Number(n.loadValue) || 1),
      0
    );
    const nodeLoad = Math.max(0.1, Number(node.loadValue) || 1);
    const projectedBaseLoad = Math.round((existingBaseLoad + nodeLoad) * 100) / 100;

    let explicitCapacity = null;
    if (typeof opts.maxSafeLoad === "number" && opts.maxSafeLoad > 0) {
      explicitCapacity = opts.maxSafeLoad;
    } else if (
      typeof resolvedRail.configuredMaxSafeLoad === "number" &&
      resolvedRail.configuredMaxSafeLoad > 0
    ) {
      explicitCapacity = resolvedRail.configuredMaxSafeLoad;
    } else if (
      resolvedRail.configuredMaxSafeLoad === undefined &&
      typeof resolvedRail.maxSafeLoad === "number" &&
      resolvedRail.maxSafeLoad > 0
    ) {
      explicitCapacity = resolvedRail.maxSafeLoad;
    }

    if (explicitCapacity !== null && projectedBaseLoad > explicitCapacity) {
      const railLabel = resolvedRail.label || resolvedRail.id;
      return {
        valid: false,
        allowed: false,
        reason: "LOAD_CAPACITY_EXCEEDED",
        warning: `CAPACITY EXCEEDED · ${railLabel} LOAD ${projectedBaseLoad.toFixed(1)}/${explicitCapacity.toFixed(1)} — MOVE BLOCKED`,
        railId: resolvedRail.id,
        railLabel,
        nodeId: node.id,
        chargeType: chargeInfo.chargeType,
        conflictingNodeIds: [],
        projectedBaseLoad,
        maxSafeLoad: explicitCapacity,
        suggestedT: node.t,
      };
    }

    // Physical non-overlap placement check along the target rail
    const placement = findCleanPositionOnRail(
      node,
      resolvedRail,
      occupants,
      opts.targetT,
      Boolean(opts.strictPosition)
    );

    if (placement.collided) {
      const railLabel = resolvedRail.label || resolvedRail.id;
      return {
        valid: false,
        allowed: false,
        reason: "COLLISION",
        warning: `NODE COLLISION · NO CLEAR SPACE ON ${railLabel}`,
        railId: resolvedRail.id,
        railLabel,
        nodeId: node.id,
        chargeType: chargeInfo.chargeType,
        conflictingNodeIds: occupants.map((o) => o.id),
        projectedBaseLoad,
        maxSafeLoad: explicitCapacity || resolvedRail.maxSafeLoad || null,
        suggestedT: placement.t,
      };
    }

    return {
      valid: true,
      allowed: true,
      reason: null,
      warning: "",
      railId: resolvedRail.id,
      railLabel: resolvedRail.label || resolvedRail.id,
      nodeId: node.id,
      chargeType: chargeInfo.chargeType,
      conflictingNodeIds: [],
      projectedBaseLoad,
      maxSafeLoad: explicitCapacity || resolvedRail.maxSafeLoad || null,
      suggestedT: placement.t,
    };
  }

  /**
   * Synchronizes rail.assignedNodeIds and rail.loadSum from the current node list.
   */
  function syncRailNodeAssignments(rails, nodes) {
    const safeRails = Array.isArray(rails) ? rails : [];
    const safeNodes = Array.isArray(nodes) ? nodes : [];
    const map = {};

    safeRails.forEach((rail) => {
      if (!rail) {
        return;
      }
      rail.assignedNodeIds = [];
      rail.loadSum = 0;
      rail.chargeSummary = { positive: 0, negative: 0 };
      map[rail.id] = rail;
    });

    safeNodes.forEach((node) => {
      if (!node) {
        return;
      }
      const rail = map[node.assignedRail || node.railId];
      if (!rail) {
        return;
      }
      rail.assignedNodeIds.push(node.id);
      rail.loadSum += Number(node.loadValue) || 1;
      const chargeInfo = normalizeCharge(node.charge, node.chargeType);
      if (chargeInfo.charge > 0) {
        rail.chargeSummary.positive += 1;
      } else {
        rail.chargeSummary.negative += 1;
      }
    });
  }

  /**
   * Attempts to assign a node to targetRail, preventing invalid moves when charge conflicts
   * or capacity limits occur.
   */
  function assignNodeToRail(node, targetRail, rails, allNodes, options) {
    const validation = validateRailAssignment(node, targetRail, allNodes, {
      ...(options || {}),
      rails,
    });

    if (!validation.valid) {
      if (node) {
        node.movementState = MOVEMENT_STATES.BLOCKED;
        node.blockedTimer = 0.55;
        node.isDragging = false;
      }
      if (targetRail && typeof targetRail === "object") {
        targetRail.conflictHighlightTimer = 1.8;
      }
      return {
        committed: false,
        rejected: true,
        validation,
      };
    }

    const oldRailId = node.assignedRail || node.railId;
    const prevT = Number(node.t) || 0;
    node.railId = targetRail.id;
    node.assignedRail = targetRail.id;
    node.railIndex = typeof targetRail.index === "number" ? targetRail.index : node.railIndex;
    node.t = validation.suggestedT;
    node.originRailId = targetRail.id;
    node.originRailIndex = node.railIndex;
    node.originT = node.t;
    node.isDragging = false;
    node.movementState = MOVEMENT_STATES.SETTLING;
    node.placementBounce = 1.0;

    const pos = computeNodePositionOnRail(targetRail, node.t, node.radius);
    node.x = pos.x;
    node.y = pos.y;
    node.dragTargetX = pos.x;
    node.dragTargetY = pos.y;
    node.targetX = pos.x;
    node.targetY = pos.y;
    node.anchorX = pos.anchorX;
    node.anchorY = pos.anchorY;
    node.placementRipple = {
      x: pos.x,
      y: pos.y,
      progress: 0,
      color: normalizeCharge(node.charge, node.chargeType).color,
    };
    if (typeof targetRail === "object") {
      targetRail.placementFlashTimer = 0.45;
    }

    syncRailNodeAssignments(rails, allNodes);

    return {
      committed: true,
      rejected: false,
      changedRail: oldRailId !== targetRail.id,
      movedAlongRail: oldRailId === targetRail.id && Math.abs(node.t - prevT) > 0.04,
      validation,
    };
  }

  function clampToGameplayBounds(x, y, radius, customBounds) {
    const b = customBounds || DEFAULT_BOUNDS;
    const pad = Math.min(20, Math.max(0, (Number(radius) || PHYSICS.defaultNodeRadius) * 0.4));
    return {
      x: clamp(Number(x) || 0, b.left + pad, b.right - pad),
      y: clamp(Number(y) || 0, b.top + pad, b.bottom - pad),
    };
  }

  /**
   * Selects a node (or clears selection when null) and updates available rail target highlights.
   */
  function selectNode(nodeOrId, allNodes, rails) {
    const safeNodes = Array.isArray(allNodes) ? allNodes : [];
    const safeRails = Array.isArray(rails) ? rails : [];
    const targetId =
      nodeOrId && typeof nodeOrId === "object"
        ? nodeOrId.id
        : typeof nodeOrId === "string"
          ? nodeOrId
          : null;

    let selectedNode = null;
    safeNodes.forEach((n) => {
      if (!n) {
        return;
      }
      const match = Boolean(targetId && n.id === targetId);
      n.isSelected = match;
      if (match) {
        selectedNode = n;
      }
    });

    const availableRailIds = [];
    const blockedRailIds = [];

    safeRails.forEach((rail) => {
      if (!rail) {
        return;
      }
      if (!selectedNode) {
        rail.targetState = null;
        rail.previewT = null;
        return;
      }

      const currentRailId = selectedNode.assignedRail || selectedNode.railId;
      if (rail.id === currentRailId) {
        rail.targetState = "current";
        rail.previewT = selectedNode.t;
        return;
      }

      const check = validateRailAssignment(selectedNode, rail, safeNodes, {
        targetT: selectedNode.t,
      });
      if (check.valid) {
        rail.targetState = "available";
        rail.previewT = check.suggestedT;
        availableRailIds.push(rail.id);
      } else {
        rail.targetState = "blocked";
        rail.previewT = null;
        blockedRailIds.push(rail.id);
      }
    });

    return {
      selectedNode,
      selectedNodeId: selectedNode ? selectedNode.id : null,
      availableRailIds,
      blockedRailIds,
    };
  }

  /**
   * Validates a proposed node move against rail geometry, gameplay bounds,
   * charge conflict rules, rail capacity, and physical spacing.
   */
  function validateNodeMove(node, targetRailOrSpec, allNodes, options) {
    const opts = options || {};
    if (!node) {
      return validateRailAssignment(null, null, allNodes, opts);
    }

    let targetRail = targetRailOrSpec;
    let targetT = opts.targetT;
    let checkX = opts.x;
    let checkY = opts.y;

    if (
      targetRailOrSpec &&
      typeof targetRailOrSpec === "object" &&
      !targetRailOrSpec.start &&
      (targetRailOrSpec.rail || targetRailOrSpec.railId)
    ) {
      targetRail = targetRailOrSpec.rail || targetRailOrSpec.railId;
      if (typeof targetRailOrSpec.t === "number") {
        targetT = targetRailOrSpec.t;
      }
      if (typeof targetRailOrSpec.x === "number") {
        checkX = targetRailOrSpec.x;
      }
      if (typeof targetRailOrSpec.y === "number") {
        checkY = targetRailOrSpec.y;
      }
    }

    const bounds = opts.bounds || DEFAULT_BOUNDS;
    if (
      typeof checkX === "number" &&
      typeof checkY === "number" &&
      (checkX < bounds.left || checkX > bounds.right || checkY < bounds.top || checkY > bounds.bottom)
    ) {
      return {
        valid: false,
        allowed: false,
        reason: "OUT_OF_BOUNDS",
        warning: "MOVE BLOCKED · NODE MUST STAY WITHIN GAMEPLAY BOUNDARIES",
        railId: targetRail && targetRail.id ? targetRail.id : null,
        railLabel: targetRail && targetRail.label ? targetRail.label : "",
        nodeId: node.id,
        chargeType: node.chargeType,
        conflictingNodeIds: [],
        projectedBaseLoad: Number(node.loadValue) || 1,
        maxSafeLoad: targetRail ? targetRail.maxSafeLoad || null : null,
        suggestedT: node.t,
      };
    }

    const assignmentCheck = validateRailAssignment(node, targetRail, allNodes, {
      ...opts,
      targetT,
    });

    if (assignmentCheck.valid && targetRail && typeof targetRail === "object" && targetRail.start) {
      const targetPos = computeNodePositionOnRail(
        targetRail,
        assignmentCheck.suggestedT,
        node.radius
      );
      if (
        targetPos.x < bounds.left ||
        targetPos.x > bounds.right ||
        targetPos.y < bounds.top ||
        targetPos.y > bounds.bottom
      ) {
        return {
          ...assignmentCheck,
          valid: false,
          allowed: false,
          reason: "OUT_OF_BOUNDS",
          warning: "MOVE BLOCKED · TARGET POSITION OUTSIDE GAMEPLAY BOUNDARIES",
        };
      }
      assignmentCheck.targetPos = targetPos;
    }

    return assignmentCheck;
  }

  /**
   * Moves a node either continuously in drag coordinates ({ x, y }) or to a target rail/t.
   */
  function moveNode(nodeOrId, target, context) {
    const ctxObj = context || {};
    const safeNodes = Array.isArray(ctxObj.nodes) ? ctxObj.nodes : [];
    const safeRails = Array.isArray(ctxObj.rails) ? ctxObj.rails : [];
    const node =
      typeof nodeOrId === "string"
        ? safeNodes.find((n) => n && n.id === nodeOrId) || null
        : nodeOrId;

    if (!node) {
      return { moved: false, committed: false, rejected: false, reason: "NODE_NOT_FOUND" };
    }

    if (node.isLocked) {
      return {
        moved: false,
        committed: false,
        rejected: true,
        validation: validateNodeMove(node, safeRails[node.railIndex] || node.railId, safeNodes),
      };
    }

    // Mode 1: Continuous pointer drag move: moveNode(node, { x, y }, { rails, nodes, bounds })
    if (
      target &&
      typeof target === "object" &&
      typeof target.x === "number" &&
      typeof target.y === "number" &&
      !target.start &&
      !target.rail
    ) {
      const clamped = clampToGameplayBounds(target.x, target.y, node.radius, ctxObj.bounds);
      if (!node.isDragging) {
        node.originRailId = node.assignedRail || node.railId;
        node.originRailIndex = node.railIndex;
        node.originT = node.t;
      }
      node.isDragging = true;
      node.movementState = MOVEMENT_STATES.DRAGGING;
      node.dragTargetX = clamped.x;
      node.dragTargetY = clamped.y;
      node.x = clamped.x;
      node.y = clamped.y;
      if (ctxObj.immediate) {
        node.renderX = clamped.x;
        node.renderY = clamped.y;
      }

      safeRails.forEach((rail) => {
        if (rail) {
          rail.dropState = null;
        }
      });

      const snapLimit = typeof ctxObj.snapDistance === "number" ? ctxObj.snapDistance : 64;
      const candidate = findNearestRailForPoint(safeRails, clamped.x, clamped.y, snapLimit);
      let validation = null;
      if (candidate) {
        validation = validateNodeMove(node, candidate.rail, safeNodes, {
          targetT: candidate.projection.t,
          rails: safeRails,
          bounds: ctxObj.bounds,
        });
        if (candidate.rail.id !== node.originRailId) {
          candidate.rail.dropState = validation.valid ? "valid" : "invalid";
          candidate.rail.previewT = validation.suggestedT;
        } else {
          candidate.rail.previewT = validation.suggestedT;
        }
      }

      return {
        moved: true,
        mode: "drag",
        node,
        x: clamped.x,
        y: clamped.y,
        candidateRail: candidate ? candidate.rail : null,
        candidateT: candidate ? candidate.projection.t : null,
        validation,
      };
    }

    // Mode 2: Target rail / fraction move: moveNode(node, targetRail | { rail, t }, { rails, nodes })
    const targetRail =
      target && typeof target === "object" && !target.start
        ? target.rail || safeRails.find((r) => r && r.id === target.railId)
        : typeof target === "string"
          ? safeRails.find((r) => r && r.id === target)
          : target;
    const targetT =
      target && typeof target === "object" && typeof target.t === "number"
        ? target.t
        : ctxObj.targetT;

    const validation = validateNodeMove(node, targetRail, safeNodes, {
      targetT,
      rails: safeRails,
      bounds: ctxObj.bounds,
      strictPosition: Boolean(ctxObj.strictPosition),
      maxSafeLoad: ctxObj.maxSafeLoad,
    });

    if (!validation.valid) {
      node.movementState = MOVEMENT_STATES.BLOCKED;
      node.blockedTimer = 0.55;
      node.isDragging = false;
      if (targetRail && typeof targetRail === "object") {
        targetRail.conflictHighlightTimer = 1.8;
      }
      return {
        moved: false,
        committed: false,
        rejected: true,
        node,
        validation,
      };
    }

    const oldRailId = node.assignedRail || node.railId;
    const result = assignNodeToRail(node, targetRail, safeRails, safeNodes, {
      targetT: validation.suggestedT,
    });
    if (result.committed) {
      node.movementState = MOVEMENT_STATES.MOVING;
      if (node.isSelected) {
        selectNode(node, safeNodes, safeRails);
      }
    }
    return {
      moved: result.committed,
      committed: result.committed,
      rejected: !result.committed,
      changedRail: oldRailId !== targetRail.id,
      movedAlongRail: Boolean(result.movedAlongRail),
      node,
      validation: result.validation,
    };
  }

  /**
   * Releases a dragged node, committing valid rail assignments or rejecting invalid ones
   * cleanly back to the node's valid origin rail.
   */
  function releaseNode(nodeOrId, context) {
    const ctxObj = context || {};
    const safeNodes = Array.isArray(ctxObj.nodes) ? ctxObj.nodes : [];
    const safeRails = Array.isArray(ctxObj.rails) ? ctxObj.rails : [];
    const node =
      typeof nodeOrId === "string"
        ? safeNodes.find((n) => n && n.id === nodeOrId) || null
        : nodeOrId;

    safeRails.forEach((rail) => {
      if (rail) {
        rail.dropState = null;
      }
    });

    if (!node) {
      return { released: false, committed: false, rejected: false };
    }

    const originRailId = node.originRailId || node.assignedRail || node.railId;
    const originRail = safeRails.find((r) => r && r.id === originRailId) || null;
    const snapLimit = typeof ctxObj.snapDistance === "number" ? ctxObj.snapDistance : 64;

    let candidateRail = ctxObj.targetRail || null;
    let candidateT = typeof ctxObj.targetT === "number" ? ctxObj.targetT : null;

    if (!candidateRail) {
      const hit = findNearestRailForPoint(safeRails, node.x, node.y, snapLimit);
      if (hit) {
        candidateRail = hit.rail;
        candidateT = hit.projection.t;
      }
    }

    node.isDragging = false;

    if (!candidateRail) {
      // Dropped outside snap radius -> return smoothly to origin rail
      node.railId = originRailId;
      node.assignedRail = originRailId;
      node.t = node.originT != null ? node.originT : node.t;
      node.movementState = MOVEMENT_STATES.SETTLING;
      if (originRail) {
        const pos = computeNodePositionOnRail(originRail, node.t, node.radius);
        node.x = pos.x;
        node.y = pos.y;
        node.dragTargetX = pos.x;
        node.dragTargetY = pos.y;
      }
      if (node.isSelected) {
        selectNode(node, safeNodes, safeRails);
      }
      return {
        released: true,
        committed: false,
        rejected: false,
        cancelled: true,
        changedRail: false,
        node,
      };
    }

    // Attempt assignment / repositioning onto candidateRail
    const sameRail = candidateRail.id === originRailId;
    const validation = validateNodeMove(node, candidateRail, safeNodes, {
      targetT: candidateT,
      rails: safeRails,
      bounds: ctxObj.bounds,
    });

    if (!validation.valid) {
      // Reject invalid move and return to valid origin
      node.railId = originRailId;
      node.assignedRail = originRailId;
      node.railIndex = originRail ? originRail.index : node.originRailIndex;
      node.t = node.originT != null ? node.originT : node.t;
      node.movementState = MOVEMENT_STATES.BLOCKED;
      node.blockedTimer = 0.55;
      candidateRail.conflictHighlightTimer = 1.8;

      if (originRail) {
        const originPos = computeNodePositionOnRail(originRail, node.t, node.radius);
        node.x = originPos.x;
        node.y = originPos.y;
        node.dragTargetX = originPos.x;
        node.dragTargetY = originPos.y;
      }
      if (node.isSelected) {
        selectNode(node, safeNodes, safeRails);
      }
      return {
        released: true,
        committed: false,
        rejected: true,
        changedRail: false,
        node,
        targetRail: candidateRail,
        validation,
      };
    }

    const prevT = node.originT != null ? node.originT : node.t;
    const assignRes = assignNodeToRail(node, candidateRail, safeRails, safeNodes, {
      targetT: validation.suggestedT,
    });
    const movedAlongRail = sameRail && Math.abs(node.t - prevT) > 0.04;
    if (node.isSelected) {
      selectNode(node, safeNodes, safeRails);
    }

    return {
      released: true,
      committed: assignRes.committed,
      rejected: false,
      changedRail: !sameRail && assignRes.committed,
      movedAlongRail,
      node,
      targetRail: candidateRail,
      validation: assignRes.validation,
    };
  }

  /**
   * Smoothly animates node entrance, drag tracking, rail-following movement,
   * placement feedback ripples/bounce, blocked shakes, and subtle idle motion.
   */
  function animateNodeMovement(nodesOrNode, railsOrMap, deltaTime, settings) {
    const dt = Math.max(0, Number(deltaTime) || 0);
    const reduced = Boolean(settings && settings.reducedMotion);
    const railMap = {};

    if (Array.isArray(railsOrMap)) {
      railsOrMap.forEach((rail) => {
        if (rail && rail.id) {
          railMap[rail.id] = rail;
        }
      });
    } else if (railsOrMap && typeof railsOrMap === "object" && !railsOrMap.start) {
      Object.assign(railMap, railsOrMap);
    } else if (railsOrMap && railsOrMap.id) {
      railMap[railsOrMap.id] = railsOrMap;
    }

    const list = Array.isArray(nodesOrNode) ? nodesOrNode : nodesOrNode ? [nodesOrNode] : [];

    list.forEach((node) => {
      if (!node) {
        return;
      }

      if (node.appearProgress < 1) {
        node.appearElapsed = (node.appearElapsed || 0) + dt;
        if (reduced) {
          node.appearProgress = 1;
        } else if (node.appearElapsed >= (node.appearDelay || 0)) {
          node.appearProgress = clamp(node.appearProgress + dt * 2.8, 0, 1);
        }
      }

      if (node.blockedTimer > 0) {
        node.blockedTimer = Math.max(0, node.blockedTimer - dt);
        if (node.blockedTimer === 0 && node.movementState === MOVEMENT_STATES.BLOCKED) {
          node.movementState = MOVEMENT_STATES.SETTLING;
        }
      }

      if (node.placementBounce > 0) {
        node.placementBounce = reduced ? 0 : Math.max(0, node.placementBounce - dt * 3.6);
      }

      if (node.placementRipple) {
        node.placementRipple.progress += dt * 2.4;
        if (reduced || node.placementRipple.progress >= 1) {
          node.placementRipple = null;
        }
      }

      if (node.movementState === MOVEMENT_STATES.DRAGGING || node.isDragging) {
        const tx = typeof node.dragTargetX === "number" ? node.dragTargetX : node.x;
        const ty = typeof node.dragTargetY === "number" ? node.dragTargetY : node.y;
        if (reduced || dt <= 0) {
          node.renderX = tx;
          node.renderY = ty;
        } else {
          const dragLerp = 1 - Math.exp(-34 * dt);
          node.renderX += (tx - node.renderX) * dragLerp;
          node.renderY += (ty - node.renderY) * dragLerp;
        }
        node.idleOffsetY = 0;
        return;
      }

      const assignedRail = railMap[node.assignedRail || node.railId];
      if (assignedRail) {
        const pos = computeNodePositionOnRail(assignedRail, node.t, node.radius);
        node.x = pos.x;
        node.y = pos.y;
        node.targetX = pos.x;
        node.targetY = pos.y;
        node.anchorX = pos.anchorX;
        node.anchorY = pos.anchorY;
      }

      if (reduced || dt <= 0) {
        node.renderX = node.x;
        node.renderY = node.y;
        node.idleOffsetY = 0;
        if (
          node.movementState === MOVEMENT_STATES.SETTLING ||
          node.movementState === MOVEMENT_STATES.MOVING
        ) {
          node.movementState = node.isLocked ? MOVEMENT_STATES.LOCKED : MOVEMENT_STATES.IDLE;
        }
        return;
      }

      const speed = node.movementState === MOVEMENT_STATES.MOVING ? 14 : 18;
      const lerp = 1 - Math.exp(-speed * dt);
      node.renderX += (node.x - node.renderX) * lerp;
      node.renderY += (node.y - node.renderY) * lerp;

      const dist = Math.hypot(node.x - node.renderX, node.y - node.renderY);
      if (dist < 0.45) {
        node.renderX = node.x;
        node.renderY = node.y;
        if (
          node.movementState === MOVEMENT_STATES.SETTLING ||
          node.movementState === MOVEMENT_STATES.MOVING
        ) {
          node.movementState = node.isLocked ? MOVEMENT_STATES.LOCKED : MOVEMENT_STATES.IDLE;
        }
      }

      node.idleOffsetY =
        node.movementState === MOVEMENT_STATES.IDLE
          ? Math.sin(((node.appearElapsed || 0) + (node.phase || 0)) * 2.1) * 0.7
          : 0;
    });
  }

  /**
   * Single-node state update wrapper delegating to animateNodeMovement().
   */
  function updateNodeState(node, assignedRail, deltaTime, settings) {
    animateNodeMovement(node, assignedRail, deltaTime, settings);
  }

  function findNodeAtPoint(nodes, x, y, extraHitRadius) {
    if (!Array.isArray(nodes) || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    const pad = typeof extraHitRadius === "number" ? extraHitRadius : 8;
    let best = null;
    let bestDist = Infinity;

    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (!node) {
        continue;
      }
      const nx = typeof node.renderX === "number" ? node.renderX : node.x;
      const ny = typeof node.renderY === "number" ? node.renderY : node.y;
      const dist = Math.hypot(x - nx, y - ny);
      if (dist <= (node.radius || PHYSICS.defaultNodeRadius) + pad && dist < bestDist) {
        best = node;
        bestDist = dist;
      }
    }
    return best;
  }

  function findNearestRailForPoint(rails, x, y, maxDistance) {
    if (!Array.isArray(rails) || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    const limit = typeof maxDistance === "number" ? maxDistance : 58;
    let bestRail = null;
    let bestProj = null;

    for (let i = 0; i < rails.length; i += 1) {
      const rail = rails[i];
      const proj = projectPointOntoRail(rail, x, y);
      if (proj.distance <= limit && (!bestProj || proj.distance < bestProj.distance)) {
        bestRail = rail;
        bestProj = proj;
      }
    }

    return bestRail ? { rail: bestRail, projection: bestProj } : null;
  }

  /**
   * Renders a glowing circular charged node with distinct positive (teal) / negative (gold)
   * charge indicators, smooth appearance easing, and clear rail assignment indicators.
   */
  function drawNode(ctx, node, options) {
    if (!ctx || !node) {
      return;
    }

    const opts = options || {};
    const stageTime = Number(opts.time) || 0;
    const assignedRail = opts.rail || null;
    const chargeInfo = normalizeCharge(node.charge, node.chargeType);
    const isPositive = chargeInfo.charge > 0;
    const primaryColor = chargeInfo.color;
    const softGlow = chargeInfo.softColor;
    const rgb = isPositive
      ? CHARGE_TYPES.POSITIVE.glowRgb
      : CHARGE_TYPES.NEGATIVE.glowRgb;

    const appearRaw =
      typeof node.appearProgress === "number" ? clamp(node.appearProgress, 0, 1) : 1;
    if (appearRaw <= 0.01) {
      return;
    }

    const appearScale = appearRaw < 1 ? easeOutBack(appearRaw) : 1;
    const appearAlpha = appearRaw < 1 ? clamp(appearRaw * 1.25, 0, 1) : 1;

    const isDragging = node.movementState === MOVEMENT_STATES.DRAGGING || node.isDragging;
    const isBlocked = node.movementState === MOVEMENT_STATES.BLOCKED || node.blockedTimer > 0;
    const isConflict = Boolean(node.hasConflict || node.isColliding || isBlocked);
    const isHighlighted = Boolean(node.isHovered || node.isSelected || isDragging);

    const baseX = typeof node.renderX === "number" ? node.renderX : node.x;
    const baseY = (typeof node.renderY === "number" ? node.renderY : node.y) + (node.idleOffsetY || 0);
    const shakeX = isBlocked ? Math.sin(stageTime * 55) * 4.5 : 0;
    const drawX = baseX + shakeX;
    const drawY = baseY - (isDragging ? 5 : 0);

    const bounceScale = node.placementBounce > 0 ? 1 + Math.sin(node.placementBounce * Math.PI) * 0.14 : 1;
    const interactionScale = (isDragging ? 1.16 : node.isHovered ? 1.07 : 1.0) * bounceScale;
    const totalScale = appearScale * interactionScale;
    const r = (Number(node.radius) || PHYSICS.defaultNodeRadius) * totalScale;

    ctx.save();
    ctx.globalAlpha = appearAlpha;

    // 0. Placement feedback ripple ring upon valid rail landing
    if (node.placementRipple && node.placementRipple.progress < 1) {
      const rp = node.placementRipple;
      const ripR = (Number(node.radius) || PHYSICS.defaultNodeRadius) * (1.1 + rp.progress * 1.9);
      const ripAlpha = Math.max(0, (1 - rp.progress) * 0.72);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, ripR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, ${ripAlpha.toFixed(3)})`;
      ctx.lineWidth = 2.2 * (1 - rp.progress * 0.5);
      ctx.stroke();
    }

    // 1. Clear rail assignment indicator (tether/anchor stem connecting node to its assigned rail)
    if (assignedRail) {
      const anchor = computeNodePositionOnRail(
        assignedRail,
        node.t,
        node.radius || PHYSICS.defaultNodeRadius
      );
      const ax = anchor.anchorX;
      const ay = anchor.anchorY;

      if (isDragging) {
        // Dashed tether back to origin rail while dragging
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(drawX, drawY);
        ctx.strokeStyle = isConflict
          ? "rgba(248, 113, 113, 0.55)"
          : `rgba(${rgb}, 0.45)`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Solid glowing stem & rail socket dot showing clear rail attachment
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(drawX, drawY);
        ctx.strokeStyle = isConflict
          ? "rgba(248, 113, 113, 0.72)"
          : `rgba(${rgb}, 0.58)`;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(ax, ay, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = isConflict ? PALETTE.danger : primaryColor;
        ctx.fill();
      }
    }

    // 2. Soft pulsing outer glow halo
    const pulse = 1 + Math.sin(stageTime * 2.2 + (node.phase || 0)) * 0.08;
    const haloRadius = r * (isHighlighted ? 3.1 : 2.65) * pulse;
    const halo = ctx.createRadialGradient(drawX, drawY, 2, drawX, drawY, haloRadius);
    halo.addColorStop(
      0,
      isConflict ? "rgba(248, 113, 113, 0.42)" : softGlow
    );
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.beginPath();
    ctx.arc(drawX, drawY, haloRadius, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();

    // 3. Conflict / selection orbital ring & reticle
    if (isConflict) {
      const alertPulse = 0.55 + 0.45 * Math.sin(stageTime * 9);
      ctx.beginPath();
      ctx.arc(drawX, drawY, r + 5.5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(248, 113, 113, ${alertPulse.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (node.isSelected || isDragging) {
      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.rotate(stageTime * 1.2);
      ctx.beginPath();
      ctx.arc(0, 0, r + 6.5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, 0.84)`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (node.isHovered) {
      ctx.beginPath();
      ctx.arc(drawX, drawY, r + 5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, 0.72)`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 4. Subtle drop shadow
    ctx.beginPath();
    ctx.arc(drawX, drawY + (isDragging ? 7 : 3), r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(3, 8, 18, 0.52)";
    ctx.fill();

    // 5. Glowing circular node core
    const coreGrad = ctx.createRadialGradient(
      drawX - r * 0.25,
      drawY - r * 0.28,
      1,
      drawX,
      drawY,
      r
    );
    coreGrad.addColorStop(0, isPositive ? "#122a3a" : "#221e28");
    coreGrad.addColorStop(1, "#091325");

    ctx.beginPath();
    ctx.arc(drawX, drawY, r, 0, Math.PI * 2);
    ctx.fillStyle = coreGrad;
    ctx.fill();
    ctx.strokeStyle = isConflict ? PALETTE.danger : primaryColor;
    ctx.lineWidth = isHighlighted ? 2.6 : 2.2;
    ctx.stroke();

    // 6. Distinct visual charge indicators:
    //    - Positive (Teal): solid double concentric harmonic ring + bright '+' cross
    //    - Negative (Gold): dashed rotating harmonic ring + crisp '−' bar
    ctx.save();
    ctx.translate(drawX, drawY);
    if (isPositive) {
      ctx.rotate(stageTime * 0.55);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(45, 212, 191, 0.48)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Cardinal positive pips on inner orbital
      [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((ang) => {
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * r * 0.66, Math.sin(ang) * r * 0.66, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.teal;
        ctx.fill();
      });
    } else {
      ctx.rotate(-stageTime * 0.55);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(230, 194, 122, 0.55)";
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Central polarity glyph (+ for teal positive, − for gold negative)
    const glyphSize = Math.max(3.6, r * 0.29);
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(drawX - glyphSize, drawY);
    ctx.lineTo(drawX + glyphSize, drawY);
    if (isPositive) {
      ctx.moveTo(drawX, drawY - glyphSize);
      ctx.lineTo(drawX, drawY + glyphSize);
    }
    ctx.stroke();

    // 7. Clear rail assignment & load tag above/below node when hovered, selected, dragging, or conflicted
    const showBadge =
      opts.showAssignmentBadge !== false &&
      (isHighlighted || isConflict || opts.alwaysShowRailTag);

    if (showBadge && assignedRail) {
      const tagText = `${assignedRail.label || assignedRail.id}·${isPositive ? "+" : "-"}`;
      ctx.font = "600 8.5px 'JetBrains Mono', Consolas, monospace";
      const tagW = Math.max(30, ctx.measureText(tagText).width + 10);
      const tagH = 14;
      const tagX = drawX - tagW * 0.5;
      const tagY = drawY - r - tagH - 6;

      ctx.fillStyle = isConflict ? "rgba(38, 12, 20, 0.92)" : "rgba(8, 16, 32, 0.88)";
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(tagX, tagY, tagW, tagH, 4);
      } else {
        ctx.rect(tagX, tagY, tagW, tagH);
      }
      ctx.fill();
      ctx.strokeStyle = isConflict ? PALETTE.danger : primaryColor;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = isConflict ? "#fecaca" : primaryColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tagText, drawX, tagY + tagH * 0.5 + 0.5);
    }

    ctx.restore();
  }

  return {
    normalizeCharge,
    computeNodePositionOnRail,
    projectPointOntoRail,
    clampToGameplayBounds,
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
    syncRailNodeAssignments,
    assignNodeToRail,
    updateNodeState,
    findNodeAtPoint,
    findNearestRailForPoint,
  };
});

(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const config = isNode ? require("./config.js") : root.MarimbaConfig;
  const rails = isNode ? require("./rails.js") : root.MarimbaRails;
  const nodes = isNode ? require("./nodes.js") : root.MarimbaNodes;
  const exported = factory(config, rails, nodes);
  if (isNode) {
    module.exports = exported;
  }
  root.MarimbaEntities = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rails, Nodes) {
  "use strict";

  const PHYSICS = Config.PHYSICS_CONFIG;

  /**
   * Computes a node's resting coordinates along a rail segment, slightly above its top surface.
   */
  function computeNodePositionOnRail(rail, fraction, radius) {
    return Nodes.computeNodePositionOnRail(rail, fraction, radius);
  }

  /**
   * Delegates rail creation to MarimbaRails to keep a single coordinate-based rail data structure.
   */
  function createRail(spec, index) {
    return Rails.createRail(spec, index);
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
   * Creates a normalized charged Node data structure via MarimbaNodes.
   */
  function createNode(spec, rail, index) {
    return Nodes.createNode(spec, rail, index);
  }

  function drawNode(ctx, node, options) {
    return Nodes.drawNode(ctx, node, options);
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

  function validateNodeMove(node, targetRailOrSpec, allNodes, options) {
    return Nodes.validateNodeMove(node, targetRailOrSpec, allNodes, options);
  }

  function selectNode(nodeOrId, allNodes, rails) {
    return Nodes.selectNode(nodeOrId, allNodes, rails);
  }

  function moveNode(nodeOrId, target, context) {
    return Nodes.moveNode(nodeOrId, target, context);
  }

  function releaseNode(nodeOrId, context) {
    return Nodes.releaseNode(nodeOrId, context);
  }

  function animateNodeMovement(nodesOrNode, railsOrMap, deltaTime, settings) {
    return Nodes.animateNodeMovement(nodesOrNode, railsOrMap, deltaTime, settings);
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
        (node.chargeType === "positive" || node.chargeType === "negative") &&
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
      affectedRailIds: [],
      conflictingNodeIds: [],
      conflictWarning: "",
      boundsViolations: [],
      dampenerHits: [],
      totalCollisions: 0,
      blockedMovesCount: 0,
      activeConflictCount: 0,
      lastCheckedAt: 0,

      reset() {
        this.pairs = [];
        this.railConflicts = {};
        this.affectedRailIds = [];
        this.conflictingNodeIds = [];
        this.conflictWarning = "";
        this.boundsViolations = [];
        this.dampenerHits = [];
        this.totalCollisions = 0;
        this.blockedMovesCount = 0;
        this.activeConflictCount = 0;
        this.lastCheckedAt = 0;
      },

      checkProximity(nodeA, nodeB) {
        const result = Nodes.detectNodeCollision(nodeA, nodeB, {
          paddingPx: this.paddingPx,
          includeSameChargeRule: false,
        });
        return {
          collided: result.physicalCollision,
          distance: result.distance,
          overlap: result.overlap,
        };
      },

      evaluateSameChargeOnRails(rails, nodes) {
        const report = Nodes.checkChargeConflict(rails || [], nodes || []);
        const conflicts = {};

        (rails || []).forEach((rail) => {
          const entry = report.byRailId[rail.id];
          conflicts[rail.id] = {
            railId: rail.id,
            railLabel: rail.label,
            positiveCount: entry ? entry.positiveCount : 0,
            negativeCount: entry ? entry.negativeCount : 0,
            neutralCount: 0,
            sameChargeConflict: Boolean(entry && entry.hasConflict),
            conflictChargeType: entry ? entry.conflictChargeType : null,
            conflictingNodeIds: entry ? entry.conflictingNodeIds.slice() : [],
            warning: entry ? entry.warning : "",
            nodeIds: (nodes || [])
              .filter((n) => n && (n.assignedRail || n.railId) === rail.id)
              .map((n) => n.id),
          };
        });

        return conflicts;
      },

      recordBlockedMove() {
        this.blockedMovesCount += 1;
        this.totalCollisions += 1;
        return this.blockedMovesCount;
      },

      updateSnapshot(rails, nodes, timestamp) {
        const safeNodes = Array.isArray(nodes) ? nodes : [];
        const safeRails = Array.isArray(rails) ? rails : [];

        this.pairs = [];
        this.boundsViolations = [];
        safeNodes.forEach((node) => {
          node.isColliding = false;
          node.hasConflict = false;
          node.conflictReason = null;
          if (node.t < 0 || node.t > 1) {
            this.boundsViolations.push(node.id);
          }
        });

        for (let i = 0; i < safeNodes.length; i += 1) {
          for (let j = i + 1; j < safeNodes.length; j += 1) {
            const nodeA = safeNodes[i];
            const nodeB = safeNodes[j];
            const result = Nodes.detectNodeCollision(nodeA, nodeB, {
              paddingPx: this.paddingPx,
              includeSameChargeRule: false,
            });
            if (result.physicalCollision) {
              const sameCharge = nodeA.charge !== 0 && nodeA.charge === nodeB.charge;
              nodeA.isColliding = true;
              nodeB.isColliding = true;
              this.pairs.push({
                nodeAId: nodeA.id,
                nodeBId: nodeB.id,
                railId: result.railId,
                type: sameCharge ? "SAME_CHARGE" : "PROXIMITY",
                distance: result.distance,
                overlap: result.overlap,
              });
            }
          }
        }

        const chargeReport = Nodes.checkChargeConflict(safeRails, safeNodes);
        this.railConflicts = this.evaluateSameChargeOnRails(safeRails, safeNodes);
        this.affectedRailIds = chargeReport.affectedRailIds.slice();
        this.conflictingNodeIds = chargeReport.conflictingNodeIds.slice();
        this.conflictWarning = chargeReport.warning;

        const conflictingNodeSet = new Set(chargeReport.conflictingNodeIds);
        safeNodes.forEach((node) => {
          if (conflictingNodeSet.has(node.id)) {
            node.hasConflict = true;
            node.conflictReason = "SAME_CHARGE_ON_RAIL";
          }
        });

        safeRails.forEach((rail) => {
          const conflictEntry = chargeReport.byRailId[rail.id];
          rail.hasChargeConflict = Boolean(conflictEntry && conflictEntry.hasConflict);
          rail.conflictChargeType = conflictEntry ? conflictEntry.conflictChargeType : null;
          rail.conflictWarning = conflictEntry ? conflictEntry.warning : "";
        });

        const railConflictTotal = chargeReport.conflictCount;

        this.activeConflictCount =
          this.pairs.length + railConflictTotal + this.boundsViolations.length;
        this.totalCollisions += this.pairs.length;
        this.lastCheckedAt = Number(timestamp) || 0;

        return {
          pairCount: this.pairs.length,
          railConflictCount: railConflictTotal,
          affectedRailIds: this.affectedRailIds,
          conflictingNodeIds: this.conflictingNodeIds,
          hasChargeConflict: chargeReport.hasConflict,
          conflictWarning: chargeReport.warning,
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
    drawNode,
    detectNodeCollision,
    checkChargeConflict,
    validateRailAssignment,
    validateNodeMove,
    selectNode,
    moveNode,
    releaseNode,
    animateNodeMovement,
    validateNode,
    createCollisionManager,
  };
});

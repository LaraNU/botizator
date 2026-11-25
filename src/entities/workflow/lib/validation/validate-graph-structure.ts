import type { AppEdge, AppNode } from '../../model/types';

import { buildForwardAdjacency, buildReverseAdjacency, collectReachableNodeIds } from '../graph';

import type { ValidationIssue } from './types';

/**
 * Validates overall graph topology:
 * - start node existence and uniqueness
 * - end node existence
 * - start node connectivity
 * - node reachability from start
 * - reachability of an end node (or an already reported dead end) from every
 *   node reachable from start
 */
export function validateGraphStructure(nodes: AppNode[], edges: AppEdge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const startNodes = nodes.filter((n) => n.type === 'start');
  const endNodes = nodes.filter((n) => n.type === 'end');

  if (startNodes.length === 0) {
    issues.push({
      severity: 'error',
      code: 'NO_START_NODE',
      messageKey: 'validation.noStartNode',
    });
  } else if (startNodes.length > 1) {
    issues.push({
      severity: 'error',
      code: 'MULTIPLE_START_NODES',
      messageKey: 'validation.multipleStartNodes',
      messageParams: { count: String(startNodes.length) },
    });
  } else {
    const startNode = startNodes[0];
    const startHasOutgoingEdge = edges.some((e) => e.source === startNode.id);

    if (!startHasOutgoingEdge) {
      issues.push({
        severity: 'error',
        code: 'START_NODE_NOT_CONNECTED',
        nodeId: startNode.id,
        messageKey: 'validation.startNodeNotConnected',
      });
    }
  }

  if (endNodes.length === 0) {
    issues.push({
      severity: 'error',
      code: 'NO_END_NODE',
      messageKey: 'validation.noEndNode',
    });
  }

  // Reachability checks only make sense when there is exactly one start node.
  if (startNodes.length === 1) {
    const reachable = collectReachableNodeIds(
      [startNodes[0].id],
      buildForwardAdjacency(nodes, edges)
    );

    for (const node of nodes) {
      if (!reachable.has(node.id)) {
        issues.push({
          severity: 'warning',
          code: 'UNREACHABLE_NODE',
          nodeId: node.id,
          messageKey: 'validation.unreachableNode',
        });
      }
    }

    // Without any end node NO_END_NODE already covers the problem.
    if (endNodes.length > 0) {
      // Built from raw edges on purpose: a node whose only edge points to a
      // missing node is not a dead end, so this check is what reports it.
      const sourceIds = new Set(edges.map((e) => e.source));
      // Dead ends are reported by their own checks, so paths into them are
      // treated as exits to avoid flagging every node upstream of a dead end.
      const exitIds = nodes
        .filter((n) => n.type === 'end' || !sourceIds.has(n.id))
        .map((n) => n.id);
      const canReachExit = collectReachableNodeIds(exitIds, buildReverseAdjacency(nodes, edges));

      for (const node of nodes) {
        // Unreachable nodes are reported as UNREACHABLE_NODE.
        if (reachable.has(node.id) && !canReachExit.has(node.id)) {
          issues.push({
            severity: 'warning',
            code: 'NODE_CANNOT_REACH_END',
            nodeId: node.id,
            messageKey: 'validation.nodeCannotReachEnd',
          });
        }
      }
    }
  }

  return issues;
}

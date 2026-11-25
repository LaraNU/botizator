import type { AppEdge, AppNode } from '../../model/types';

export type Adjacency = Map<string, string[]>;

type EdgeDirection = 'forward' | 'reverse';

/**
 * Adjacency over every node of the graph. `forward` follows edges from source
 * to target, `reverse` from target to source. Edges that reference missing
 * nodes are ignored.
 */
function buildAdjacency(nodes: AppNode[], edges: AppEdge[], direction: EdgeDirection): Adjacency {
  const adjacency: Adjacency = new Map(nodes.map((node) => [node.id, []]));

  for (const edge of edges) {
    const [from, to] =
      direction === 'forward' ? [edge.source, edge.target] : [edge.target, edge.source];
    const neighbors = adjacency.get(from);

    if (neighbors && adjacency.has(to)) {
      neighbors.push(to);
    }
  }

  return adjacency;
}

export function buildForwardAdjacency(nodes: AppNode[], edges: AppEdge[]): Adjacency {
  return buildAdjacency(nodes, edges, 'forward');
}

export function buildReverseAdjacency(nodes: AppNode[], edges: AppEdge[]): Adjacency {
  return buildAdjacency(nodes, edges, 'reverse');
}

/**
 * Iterative BFS from every root. Returns the ids of all nodes reachable from
 * at least one root, roots included. Roots missing from the adjacency are
 * ignored.
 */
export function collectReachableNodeIds(rootIds: string[], adjacency: Adjacency): Set<string> {
  const queue = rootIds.filter((id) => adjacency.has(id));
  const visited = new Set<string>(queue);

  for (let head = 0; head < queue.length; head++) {
    for (const neighborId of adjacency.get(queue[head]) ?? []) {
      if (!visited.has(neighborId)) {
        visited.add(neighborId);
        queue.push(neighborId);
      }
    }
  }

  return visited;
}

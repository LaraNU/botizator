import { describe, test, expect } from 'vitest';

import {
  makeEdge,
  makeMessageNode,
  makeValidLinearWorkflow,
} from '../validation/test-utils/fixtures';

import {
  buildForwardAdjacency,
  buildReverseAdjacency,
  collectReachableNodeIds,
} from './reachability';

describe('collectReachableNodeIds', () => {
  test('should follow a linear chain forward', () => {
    const { nodes, edges } = makeValidLinearWorkflow();

    expect(collectReachableNodeIds(['msg-1'], buildForwardAdjacency(nodes, edges))).toEqual(
      new Set(['msg-1', 'end-1'])
    );
  });

  test('should follow a linear chain in reverse', () => {
    const { nodes, edges } = makeValidLinearWorkflow();

    expect(collectReachableNodeIds(['msg-1'], buildReverseAdjacency(nodes, edges))).toEqual(
      new Set(['msg-1', 'start-1'])
    );
  });

  test('should terminate on a cycle', () => {
    const nodes = [makeMessageNode('msg-a'), makeMessageNode('msg-b')];
    const edges = [makeEdge('e1', 'msg-a', 'msg-b'), makeEdge('e2', 'msg-b', 'msg-a')];

    expect(collectReachableNodeIds(['msg-a'], buildForwardAdjacency(nodes, edges))).toEqual(
      new Set(['msg-a', 'msg-b'])
    );
  });

  test('should merge results of several roots', () => {
    const nodes = [makeMessageNode('a'), makeMessageNode('b'), makeMessageNode('c')];
    const edges = [makeEdge('e1', 'a', 'b')];

    expect(collectReachableNodeIds(['a', 'c'], buildForwardAdjacency(nodes, edges))).toEqual(
      new Set(['a', 'b', 'c'])
    );
  });

  test('should ignore edges and roots that reference missing nodes', () => {
    const nodes = [makeMessageNode('a')];
    const edges = [makeEdge('e1', 'a', 'ghost'), makeEdge('e2', 'ghost', 'a')];
    const adjacency = buildForwardAdjacency(nodes, edges);

    expect(collectReachableNodeIds(['a', 'missing'], adjacency)).toEqual(new Set(['a']));
  });
});

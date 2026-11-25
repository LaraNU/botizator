import { describe, expect, it } from 'vitest';

import { validateGraphStructure } from './validate-graph-structure';
import {
  makeChoiceNode,
  makeConditionNode,
  makeEdge,
  makeEndNode,
  makeMessageNode,
  makeQuestionNode,
  makeStartNode,
  makeValidLinearWorkflow,
} from './test-utils/fixtures';
import type { ValidationIssue } from './types';

function nodeIdsWithCode(issues: ValidationIssue[], code: string): string[] {
  return issues
    .filter((i) => i.code === code)
    .map((i) => i.nodeId ?? '')
    .sort();
}

describe('validateGraphStructure', () => {
  describe('start node', () => {
    it('emits NO_START_NODE error when nodes list is empty', () => {
      const issues = validateGraphStructure([], []);

      expect(issues).toContainEqual(
        expect.objectContaining({ code: 'NO_START_NODE', severity: 'error' })
      );
    });

    it('emits NO_START_NODE error when no start-type node exists', () => {
      const nodes = [makeMessageNode('msg-1'), makeEndNode()];

      const issues = validateGraphStructure(nodes, []);

      expect(issues).toContainEqual(
        expect.objectContaining({ code: 'NO_START_NODE', severity: 'error' })
      );
    });

    it('emits MULTIPLE_START_NODES error when two start nodes are present', () => {
      const nodes = [makeStartNode('start-1'), makeStartNode('start-2'), makeEndNode()];
      const edges = [makeEdge('e1', 'start-1', 'end-1'), makeEdge('e2', 'start-2', 'end-1')];

      const issues = validateGraphStructure(nodes, edges);

      const issue = issues.find((i) => i.code === 'MULTIPLE_START_NODES');
      expect(issue).toBeDefined();
      expect(issue?.severity).toBe('error');
      expect(issue?.messageParams?.count).toBe('2');
    });

    it('emits START_NODE_NOT_CONNECTED error when start has no outgoing edge', () => {
      const nodes = [makeStartNode('start-1'), makeEndNode()];

      const issues = validateGraphStructure(nodes, []);

      expect(issues).toContainEqual(
        expect.objectContaining({
          code: 'START_NODE_NOT_CONNECTED',
          severity: 'error',
          nodeId: 'start-1',
        })
      );
    });

    it('does not emit START_NODE_NOT_CONNECTED when start is connected', () => {
      const { nodes, edges } = makeValidLinearWorkflow();

      const issues = validateGraphStructure(nodes, edges);

      expect(issues.map((i) => i.code)).not.toContain('START_NODE_NOT_CONNECTED');
    });
  });

  describe('end node', () => {
    it('emits NO_END_NODE error when no end-type node exists', () => {
      const nodes = [makeStartNode(), makeMessageNode('msg-1')];
      const edges = [makeEdge('e1', 'start-1', 'msg-1')];

      const issues = validateGraphStructure(nodes, edges);

      expect(issues).toContainEqual(
        expect.objectContaining({ code: 'NO_END_NODE', severity: 'error' })
      );
    });

    it('does not emit NO_END_NODE when an end node is present', () => {
      const { nodes, edges } = makeValidLinearWorkflow();

      const issues = validateGraphStructure(nodes, edges);

      expect(issues.map((i) => i.code)).not.toContain('NO_END_NODE');
    });
  });

  describe('node reachability', () => {
    it('emits UNREACHABLE_NODE warning for a node not connected to the graph', () => {
      const { nodes, edges } = makeValidLinearWorkflow();
      const orphan = makeMessageNode('orphan');

      const issues = validateGraphStructure([...nodes, orphan], edges);

      expect(issues).toContainEqual(
        expect.objectContaining({
          code: 'UNREACHABLE_NODE',
          severity: 'warning',
          nodeId: 'orphan',
        })
      );
    });

    it('does not emit UNREACHABLE_NODE for nodes reachable from start', () => {
      const { nodes, edges } = makeValidLinearWorkflow();

      const issues = validateGraphStructure(nodes, edges);

      expect(issues.map((i) => i.code)).not.toContain('UNREACHABLE_NODE');
    });

    it('skips reachability check when there are multiple start nodes', () => {
      const nodes = [makeStartNode('start-1'), makeStartNode('start-2'), makeEndNode('end-1')];
      const edges = [makeEdge('e1', 'start-1', 'end-1'), makeEdge('e2', 'start-2', 'end-1')];

      const issues = validateGraphStructure(nodes, edges);

      // No UNREACHABLE_NODE — check is skipped when start count ≠ 1
      expect(issues.map((i) => i.code)).not.toContain('UNREACHABLE_NODE');
    });

    it('does not treat the start node itself as unreachable', () => {
      const { nodes, edges } = makeValidLinearWorkflow();

      const issues = validateGraphStructure(nodes, edges);

      const unreachableNodes = issues
        .filter((i) => i.code === 'UNREACHABLE_NODE')
        .map((i) => i.nodeId);

      expect(unreachableNodes).not.toContain('start-1');
    });
  });

  describe('end reachability', () => {
    it('emits NODE_CANNOT_REACH_END warnings for a trap cycle and the chain leading into it', () => {
      const nodes = [
        makeStartNode('start-1'),
        makeMessageNode('m1'),
        makeMessageNode('m2'),
        makeQuestionNode('q'),
        makeEndNode('end-1'),
      ];
      const edges = [
        makeEdge('e1', 'start-1', 'm1'),
        makeEdge('e2', 'm1', 'm2'),
        makeEdge('e3', 'm2', 'q'),
        makeEdge('e4', 'q', 'm2'),
      ];

      const issues = validateGraphStructure(nodes, edges);

      expect(nodeIdsWithCode(issues, 'NODE_CANNOT_REACH_END')).toEqual(
        ['m1', 'm2', 'q', 'start-1'].sort()
      );
      expect(issues).toContainEqual({
        severity: 'warning',
        code: 'NODE_CANNOT_REACH_END',
        nodeId: 'q',
        messageKey: 'validation.nodeCannotReachEnd',
      });
    });

    it('does not emit NODE_CANNOT_REACH_END for a choice loop with an exit to end', () => {
      const nodes = [
        makeStartNode('start-1'),
        makeChoiceNode('choice-1'),
        makeMessageNode('msg-1'),
        makeEndNode('end-1'),
      ];
      const edges = [
        makeEdge('e1', 'start-1', 'choice-1'),
        makeEdge('e2', 'choice-1', 'msg-1', 'btn-a'),
        makeEdge('e3', 'msg-1', 'choice-1'),
        makeEdge('e4', 'choice-1', 'end-1', 'btn-b'),
      ];

      const issues = validateGraphStructure(nodes, edges);

      expect(issues.map((i) => i.code)).not.toContain('NODE_CANNOT_REACH_END');
    });

    it('emits NODE_CANNOT_REACH_END only for the trap behind one choice button', () => {
      const nodes = [
        makeStartNode('start-1'),
        makeChoiceNode('choice-1'),
        makeMessageNode('m1'),
        makeMessageNode('m2'),
        makeEndNode('end-1'),
      ];
      const edges = [
        makeEdge('e1', 'start-1', 'choice-1'),
        makeEdge('e2', 'choice-1', 'm1', 'btn-a'),
        makeEdge('e3', 'm1', 'm2'),
        makeEdge('e4', 'm2', 'm1'),
        makeEdge('e5', 'choice-1', 'end-1', 'btn-b'),
      ];

      const issues = validateGraphStructure(nodes, edges);

      expect(nodeIdsWithCode(issues, 'NODE_CANNOT_REACH_END')).toEqual(['m1', 'm2']);
    });

    it('emits NODE_CANNOT_REACH_END for a node whose only edge points to a missing node', () => {
      const nodes = [makeStartNode('start-1'), makeMessageNode('msg-1'), makeEndNode('end-1')];
      const edges = [makeEdge('e1', 'start-1', 'msg-1'), makeEdge('e2', 'msg-1', 'ghost')];

      const issues = validateGraphStructure(nodes, edges);

      expect(nodeIdsWithCode(issues, 'NODE_CANNOT_REACH_END')).toEqual(['msg-1', 'start-1']);
    });

    it('does not emit NODE_CANNOT_REACH_END when one condition branch loops and the other leads to end', () => {
      const nodes = [
        makeStartNode('start-1'),
        makeQuestionNode('q-1'),
        makeConditionNode('cond-1', { questionNodeId: 'q-1' }),
        makeEndNode('end-1'),
      ];
      const edges = [
        makeEdge('e1', 'start-1', 'q-1'),
        makeEdge('e2', 'q-1', 'cond-1'),
        makeEdge('e3', 'cond-1', 'q-1', 'false'),
        makeEdge('e4', 'cond-1', 'end-1', 'true'),
      ];

      const issues = validateGraphStructure(nodes, edges);

      expect(issues.map((i) => i.code)).not.toContain('NODE_CANNOT_REACH_END');
    });

    it('reports only NO_END_NODE when the graph has no end node', () => {
      const nodes = [makeStartNode('start-1'), makeMessageNode('msg-1')];
      const edges = [makeEdge('e1', 'start-1', 'msg-1')];

      const issues = validateGraphStructure(nodes, edges);

      expect(issues.map((i) => i.code)).toEqual(['NO_END_NODE']);
    });

    it('reports only UNREACHABLE_NODE for an unreachable node that cannot reach end', () => {
      const { nodes, edges } = makeValidLinearWorkflow();
      const orphanNodes = [makeMessageNode('orphan-a'), makeMessageNode('orphan-b')];
      const orphanEdges = [
        makeEdge('o1', 'orphan-a', 'orphan-b'),
        makeEdge('o2', 'orphan-b', 'orphan-a'),
      ];

      const issues = validateGraphStructure([...nodes, ...orphanNodes], [...edges, ...orphanEdges]);

      expect(issues.map((i) => i.code)).not.toContain('NODE_CANNOT_REACH_END');
      expect(nodeIdsWithCode(issues, 'UNREACHABLE_NODE')).toEqual(['orphan-a', 'orphan-b']);
    });

    it('does not emit NODE_CANNOT_REACH_END for a dead end or the nodes leading into it', () => {
      const nodes = [
        makeStartNode('start-1'),
        makeMessageNode('msg-1'),
        makeMessageNode('dead-end'),
        makeEndNode('end-1'),
      ];
      const edges = [makeEdge('e1', 'start-1', 'msg-1'), makeEdge('e2', 'msg-1', 'dead-end')];

      const issues = validateGraphStructure(nodes, edges);

      expect(issues.map((i) => i.code)).not.toContain('NODE_CANNOT_REACH_END');
    });
  });

  describe('valid workflow', () => {
    it('returns no issues for a minimal valid linear workflow', () => {
      const { nodes, edges } = makeValidLinearWorkflow();

      const issues = validateGraphStructure(nodes, edges);

      expect(issues).toHaveLength(0);
    });
  });
});

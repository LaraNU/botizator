import type { AppNode } from '../../../model/types';

import type { NodeDataValidator, ValidationIssue } from '../types';

/**
 * Validates question node data:
 * - Text must be a non-blank string. The runtime handler throws
 *   when asked to send a question without text.
 */
export const questionNodeValidator: NodeDataValidator = (node: AppNode): ValidationIssue[] => {
  if (node.type !== 'question') return [];

  const text: unknown = node.data.text;
  if (typeof text === 'string' && text.trim()) return [];

  return [
    {
      severity: 'error',
      code: 'EMPTY_NODE_TEXT',
      nodeId: node.id,
      messageKey: 'validation.emptyNodeText',
    },
  ];
};

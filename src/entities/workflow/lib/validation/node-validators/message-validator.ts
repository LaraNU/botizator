import type { AppNode } from '../../../model/types';

import type { NodeDataValidator, ValidationIssue } from '../types';

/**
 * Validates message node data:
 * - Text must be a non-blank string. Telegram rejects sendMessage
 *   with empty text, and attachments are not delivered by the runtime yet,
 *   so they do not make an empty message valid.
 */
export const messageNodeValidator: NodeDataValidator = (node: AppNode): ValidationIssue[] => {
  if (node.type !== 'message') return [];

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

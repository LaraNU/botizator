import { TelegramApiError } from '@/shared/api/telegram';
import type { FailureDiagnostic } from '@/shared/lib/observability/server';
import { WorkflowExecutionLimitError } from './execution-limit-error';

export function describeWebhookFailure(
  error: unknown,
  stage: string
): Pick<FailureDiagnostic, 'code' | 'stage' | 'reason' | 'httpStatus'> {
  if (error instanceof TelegramApiError) {
    return {
      code: 'webhook_telegram_send_message_failed',
      stage: 'telegram_api',
      reason: error.reason,
      httpStatus: error.httpStatus,
    };
  }
  if (error instanceof WorkflowExecutionLimitError) {
    const code =
      error.reason === 'cycle' ? 'webhook_workflow_cycle' : 'webhook_workflow_step_limit';
    return { code, stage };
  }
  return { code: 'webhook_processing_failed', stage };
}

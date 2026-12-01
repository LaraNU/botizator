import * as Sentry from '@sentry/nextjs';
import { after } from 'next/server';
import { z } from 'zod';

const DELIVERY_TIMEOUT_MS = 750;
const EVENT_SOURCE = 'server_diagnostics';
const diagnosticCode = z.string().regex(/^[a-z][a-z_]{0,63}$/);

const diagnosticSchema = z.object({
  code: diagnosticCode,
  stage: diagnosticCode,
  requestId: z.string().uuid(),
  botId: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,64}$/)
    .optional()
    .catch(undefined),
  updateId: z.number().int().nonnegative().optional().catch(undefined),
  reason: diagnosticCode.optional().catch(undefined),
  httpStatus: z.number().int().min(100).max(599).optional().catch(undefined),
});

export type FailureDiagnostic = z.infer<typeof diagnosticSchema>;

function filterErrorEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent | null {
  if (event.tags?.source !== EVENT_SOURCE) return null;

  const diagnostic = diagnosticSchema.safeParse(event.extra);
  if (!diagnostic.success) return null;

  const { code, stage, reason, httpStatus } = diagnostic.data;
  const fingerprint = [code, stage];
  if (reason) fingerprint.push(reason);
  if (httpStatus !== undefined) fingerprint.push(String(httpStatus));
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    platform: 'node',
    message: code,
    level: 'error',
    fingerprint,
    tags: { source: EVENT_SOURCE, stage },
    extra: diagnostic.data,
  };
}

export function initializeErrorMonitoring(): void {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    defaultIntegrations: false,
    enableOpenTelemetrySetup: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: filterErrorEvent,
  });
}

export function reportServerFailure(diagnostic: FailureDiagnostic): void {
  const details = diagnosticSchema.parse(diagnostic);
  console.error(
    JSON.stringify({ timestamp: new Date().toISOString(), level: 'error', ...details })
  );

  if (!process.env.SENTRY_DSN) return;

  try {
    after(() => sendFailureEvent(details));
  } catch {
    // The local record remains available if the runtime cannot schedule delivery.
  }
}

async function sendFailureEvent(details: FailureDiagnostic): Promise<void> {
  try {
    Sentry.captureEvent({ tags: { source: EVENT_SOURCE }, extra: details });
    await Sentry.flush(DELIVERY_TIMEOUT_MS);
  } catch {
    // The local record is already available when external monitoring fails.
  }
}

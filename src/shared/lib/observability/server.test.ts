import * as Sentry from '@sentry/nextjs';
import { after } from 'next/server';
import { afterEach, expect, test, vi } from 'vitest';
import { initializeErrorMonitoring, reportServerFailure } from './server';

vi.mock('@sentry/nextjs', () => ({ init: vi.fn(), captureEvent: vi.fn(), flush: vi.fn() }));
vi.mock('next/server', () => ({ after: vi.fn() }));

const diagnostic = {
  requestId: '1c5c8fde-d135-46cb-a7d1-83d35b05f179',
  botId: 'test-bot',
  code: 'webhook_telegram_send_message_failed',
  stage: 'telegram_api',
  httpStatus: 400,
};

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

test('logs synchronously and starts Sentry delivery only in the after callback', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('SENTRY_DSN', 'configured');
  vi.mocked(Sentry.flush).mockRejectedValueOnce(new Error('delivery failed'));

  expect(reportServerFailure(diagnostic)).toBeUndefined();

  expect(JSON.parse(log.mock.calls[0]?.[0])).toMatchObject({ ...diagnostic, level: 'error' });
  expect(Sentry.captureEvent).not.toHaveBeenCalled();
  expect(Sentry.flush).not.toHaveBeenCalled();

  expect(after).toHaveBeenCalledTimes(1);
  const callback = vi.mocked(after).mock.calls[0]?.[0];
  if (typeof callback !== 'function') throw new Error('Expected deferred delivery callback');
  await expect(callback()).resolves.toBeUndefined();

  expect(Sentry.captureEvent).toHaveBeenCalledExactlyOnceWith({
    tags: { source: 'server_diagnostics' },
    extra: diagnostic,
  });
});

test('writes the log without scheduling Sentry when the DSN is missing', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('SENTRY_DSN', '');

  reportServerFailure(diagnostic);

  expect(log).toHaveBeenCalledTimes(1);
  expect(after).not.toHaveBeenCalled();
  expect(Sentry.captureEvent).not.toHaveBeenCalled();
});

test('preserves the local record if after cannot schedule delivery', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('SENTRY_DSN', 'configured');
  vi.mocked(after).mockImplementationOnce(() => {
    throw new Error('No request context');
  });

  expect(() => reportServerFailure(diagnostic)).not.toThrow();
  expect(log).toHaveBeenCalledTimes(1);
  expect(Sentry.captureEvent).not.toHaveBeenCalled();
});

test('allows only diagnostic data in the event sent to Sentry', async () => {
  initializeErrorMonitoring();
  const beforeSend = vi.mocked(Sentry.init).mock.calls[0]?.[0]?.beforeSend;
  if (!beforeSend) throw new Error('Missing Sentry event filter');

  const unsafe = {
    type: undefined,
    request: { url: 'https://api.telegram.org/bot-test-token/sendMessage' },
    breadcrumbs: [{ data: { header: 'test-webhook-secret' } }],
    exception: { values: [{ value: 'test-private-message' }] },
  };
  const event = await beforeSend(
    {
      ...unsafe,
      tags: { source: 'server_diagnostics' },
      extra: { ...diagnostic, ...unsafe },
    },
    {}
  );

  expect(event).toMatchObject({ message: diagnostic.code, extra: diagnostic });
  expect(JSON.stringify(event)).not.toMatch(/test-token|test-webhook-secret|test-private-message/);
  expect(await beforeSend(unsafe, {})).toBeNull();
});

test.each([
  ['network', undefined, ['network']],
  ['http_error', 400, ['http_error', '400']],
  ['http_error', 429, ['http_error', '429']],
  ['http_error', 503, ['http_error', '503']],
  ['invalid_response', 200, ['invalid_response', '200']],
])('groups Telegram failures by %s and HTTP status %s', async (reason, httpStatus, group) => {
  initializeErrorMonitoring();
  const beforeSend = vi.mocked(Sentry.init).mock.calls[0]?.[0]?.beforeSend;
  if (!beforeSend) throw new Error('Missing Sentry event filter');

  const event = await beforeSend(
    {
      type: undefined,
      tags: { source: 'server_diagnostics' },
      extra: { ...diagnostic, reason, httpStatus },
    },
    {}
  );

  expect(event?.fingerprint).toEqual([diagnostic.code, diagnostic.stage, ...group]);
});

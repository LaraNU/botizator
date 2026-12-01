import { afterEach, expect, test, vi } from 'vitest';
import { sendTelegramMessage } from './client';

afterEach(() => vi.unstubAllGlobals());

test('classifies a failed network request without retaining the original error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('private request URL')));

  await expect(sendTelegramMessage('test-token', 1, 'test-message')).rejects.toMatchObject({
    message: 'Telegram sendMessage failed',
    reason: 'network',
  });
});

test.each([
  [429, 'http_error'],
  [200, 'invalid_response'],
])('classifies the Telegram HTTP %s response as %s', async (status, reason) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private response', { status })));

  await expect(sendTelegramMessage('test-token', 1, 'test-message')).rejects.toMatchObject({
    message: 'Telegram sendMessage failed',
    reason,
    httpStatus: status,
  });
});

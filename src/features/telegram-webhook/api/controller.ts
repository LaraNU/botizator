import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

import type { AppNode, AppEdge } from '@/entities/workflow';
import { flowSnapshotRepository } from '@/entities/workflow/server/snapshot-repository';
import { botService } from '@/entities/bot/server';
import { decryptToken, isEncryptedToken } from '@/shared/lib/crypto';
import { consumeWebhookBotRateLimit, consumeWebhookIpRateLimit } from '@/shared/lib/rate-limit';
import { reportServerFailure } from '@/shared/lib/observability/server';

import type { TelegramUpdate, UserContext } from '../model/types';

import { getUserSessionState, saveUserSession, isUpdateAlreadyProcessed } from '../lib/session';
import { runWorkflowEngine } from '../lib/engine';
import { getClientIp } from '../lib/client-ip';
import { describeWebhookFailure } from '../lib/describe-webhook-failure';

const TELEGRAM_SECRET_TOKEN_HEADER = 'x-telegram-bot-api-secret-token';

export async function handleTelegramWebhook(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const botId = searchParams.get('botId');

  if (!botId) {
    return NextResponse.json({ error: 'Missing configuration' }, { status: 400 });
  }

  // Validated before any DB access: the secret is derived purely from `botId` +
  // a server-only key, so a forged/unknown botId is rejected for free.
  const providedSecret = request.headers.get(TELEGRAM_SECRET_TOKEN_HEADER);

  if (!verifyWebhookSecret(botId, providedSecret)) {
    consumeWebhookIpRateLimit(getClientIp(request));
    return NextResponse.json({ error: 'Invalid secret token' }, { status: 401 });
  }

  // Valid Telegram traffic is dropped with 200 (not 429) so Telegram does not
  // retry-storm a bot that is over its best-effort in-memory cap.
  if (!consumeWebhookBotRateLimit(botId).allowed) {
    return NextResponse.json({ success: true });
  }

  const requestId = randomUUID();
  let updateId: number | undefined;
  let stage = 'bot_lookup';

  try {
    // The bot token is read from the database, never trusted from the request —
    // the URL only ever carries `botId`, keeping the live token out of logs/proxies.
    const bot = await botService.getBotById(botId);

    if (!bot?.token) {
      reportServerFailure({ requestId, botId, stage, code: 'webhook_bot_token_missing' });

      return NextResponse.json({ error: 'Bot is not published' }, { status: 500 });
    }

    stage = 'parse_update';
    const update = (await request.json()) as TelegramUpdate;
    updateId = update.update_id;

    const callbackQuery = update.callback_query;

    const hasMessage = Boolean(update.message?.text);
    const hasCallback = Boolean(callbackQuery);

    if (!hasMessage && !hasCallback) {
      return NextResponse.json({ success: true });
    }

    const chatId = callbackQuery ? callbackQuery.message?.chat.id : update.message?.chat.id;

    if (!chatId) {
      return NextResponse.json({ success: true });
    }

    // Idempotency guard (#61): must run before `getUserSessionState`, whose `/start`
    // branch resets the dialog without touching the DB — a retried `/start` would
    // otherwise re-send the welcome step every time. Runs after the message/callback
    // filter above since irrelevant update types have no side effects to deduplicate.
    stage = 'session_deduplication';
    if (await isUpdateAlreadyProcessed(botId, chatId.toString(), update.update_id)) {
      return NextResponse.json({ success: true });
    }

    // Legacy bots (pre-migration) may still have a plaintext token — handle both formats.
    // Run scripts/encrypt-tokens.ts to migrate all existing tokens at once.
    let plaintextToken: string;
    if (isEncryptedToken(bot.token)) {
      try {
        plaintextToken = decryptToken(bot.token);
      } catch {
        reportServerFailure({
          requestId,
          botId,
          updateId,
          stage: 'decrypt_token',
          code: 'webhook_token_decryption_failed',
        });
        return NextResponse.json({ error: 'Bot configuration error' }, { status: 500 });
      }
    } else {
      plaintextToken = bot.token;
    }

    const context: UserContext = {
      botId,
      botToken: plaintextToken,

      chatId: chatId.toString(),
      userText: update.message?.text ?? '',
      callbackData: callbackQuery?.data,

      username: callbackQuery
        ? (callbackQuery.from?.username ?? '')
        : (update.message?.from?.username ?? ''),
    };

    // Webhook reads exclusively from the published snapshot — never from the draft.
    // If no snapshot exists the invariant (token → snapshot) is violated: this is a
    // data integrity error, not a graceful degradation scenario.
    stage = 'load_snapshot';
    const snapshot = await flowSnapshotRepository.findByBotId(botId);

    if (!snapshot) {
      reportServerFailure({
        requestId,
        botId,
        updateId,
        stage,
        code: 'webhook_snapshot_missing',
      });

      return NextResponse.json(
        { error: 'Published workflow snapshot not found.' },
        { status: 500 }
      );
    }

    stage = 'read_session';
    const { currentNodeId: initialNodeId, tempData } = await getUserSessionState(
      context.botId,
      context.chatId,
      context.userText || ''
    );

    stage = 'execute_workflow';
    const finalNodeId = await runWorkflowEngine({
      nodes: snapshot.nodes as AppNode[],
      edges: snapshot.edges as AppEdge[],
      initialNodeId,
      context,
      tempData,
    });

    stage = 'save_session';
    await saveUserSession(context.botId, context.chatId, finalNodeId, tempData, update.update_id);

    return NextResponse.json({ success: true });
  } catch (error) {
    reportServerFailure({
      requestId,
      botId,
      updateId,
      ...describeWebhookFailure(error, stage),
    });

    return NextResponse.json({ success: true });
  }
}

function verifyWebhookSecret(botId: string, providedSecret: string | null): boolean {
  try {
    return botService.verifyWebhookSecret(botId, providedSecret);
  } catch (error) {
    reportServerFailure({
      requestId: randomUUID(),
      stage: 'verify_secret',
      code: 'webhook_secret_verification_failed',
    });
    throw error;
  }
}

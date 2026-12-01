export type TelegramInlineKeyboardButton = {
  text: string;
  callback_data: string;
};

export type TelegramReplyMarkup = {
  inline_keyboard: TelegramInlineKeyboardButton[][];
};

export class TelegramApiError extends Error {
  constructor(
    readonly reason: 'network' | 'http_error' | 'invalid_response',
    readonly httpStatus?: number
  ) {
    super('Telegram sendMessage failed');
    this.name = 'TelegramApiError';
  }
}

export async function sendTelegramMessage(
  token: string,
  chatId: number,
  text: string,
  replyMarkup?: TelegramReplyMarkup
) {
  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
  };

  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {
    throw new TelegramApiError('network');
  });

  if (!response.ok) {
    throw new TelegramApiError('http_error', response.status);
  }

  return response.json().catch(() => {
    throw new TelegramApiError('invalid_response', response.status);
  });
}

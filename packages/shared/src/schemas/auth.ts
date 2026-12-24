import { z } from 'zod';

/**
 * Body accepted by `POST /api/auth/telegram`.
 *
 * `initData` is the raw `Telegram.WebApp.initData` query string. It is
 * verified against the bot token and never trusted as plain input.
 */
export const telegramAuthSchema = z.strictObject({
  initData: z.string().trim().min(1, 'initData is required').max(8_192, 'initData is too long'),
});

export type TelegramAuthInput = z.input<typeof telegramAuthSchema>;
export type TelegramAuthData = z.output<typeof telegramAuthSchema>;

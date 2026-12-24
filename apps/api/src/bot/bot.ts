import { Bot, InlineKeyboard } from 'grammy';

import { DEV_WEB_APP_URL } from '../config/env.js';

export const START_MESSAGE_TEXT = [
  'Welcome to ChorvaBozor — livestock classifieds right inside Telegram.',
  'Tap the button below to browse listings, post animals for sale and manage your ads in the Mini App.',
].join('\n\n');

export interface CreateBotOptions {
  token: string;
  /** HTTPS Mini App URL used by the `/start` web_app button. */
  webAppUrl?: string;
}

/**
 * Creates the Telegram bot and registers its handlers without starting polling.
 *
 * Handlers:
 * - `/start`: replies with an inline `web_app` button that opens the Mini App.
 *
 * Moderation notifications are sent by `TelegramModerationNotifier` through
 * `bot.api.sendMessage`, so they also work before/without polling.
 */
export function createBot(options: CreateBotOptions): Bot;
export function createBot(token: string, webAppUrl?: string): Bot;
export function createBot(
  tokenOrOptions: string | CreateBotOptions,
  legacyWebAppUrl: string = DEV_WEB_APP_URL,
): Bot {
  const options =
    typeof tokenOrOptions === 'string'
      ? { token: tokenOrOptions, webAppUrl: legacyWebAppUrl }
      : {
          token: tokenOrOptions.token,
          webAppUrl: tokenOrOptions.webAppUrl ?? legacyWebAppUrl,
        };

  const bot = new Bot(options.token);

  bot.command('start', async (ctx) => {
    await ctx.reply(START_MESSAGE_TEXT, {
      reply_markup: new InlineKeyboard().webApp('Open ChorvaBozor', options.webAppUrl),
    });
  });

  // Keep polling alive if a single update handler fails (for example a
  // transient Telegram send error).
  bot.catch((error) => {
    console.error('Telegram bot error:', error.error);
  });

  return bot;
}

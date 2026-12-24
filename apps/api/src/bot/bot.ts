import { Bot } from 'grammy';

/**
 * Creates the Telegram bot instance without starting polling.
 *
 * Feature handlers (commands, Mini App launch buttons, notifications) will be
 * registered on this bot in later phases. Keeping construction separate from
 * polling lets the server entrypoint own the start/stop lifecycle.
 */
export function createBot(token: string): Bot {
  return new Bot(token);
}

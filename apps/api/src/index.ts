import 'dotenv/config';

import { buildApp } from './app.js';
import { createBot } from './bot/bot.js';
import { parseEnv, resolveWebAppUrl } from './config/env.js';
import { createPrismaClient } from './db/prisma.js';

async function main(): Promise<void> {
  const env = parseEnv();
  const prisma = createPrismaClient();
  const bot = env.TELEGRAM_BOT_TOKEN
    ? createBot({
        token: env.TELEGRAM_BOT_TOKEN,
        webAppUrl: resolveWebAppUrl(env),
      })
    : null;
  const app = buildApp({ env, prisma, bot });

  try {
    await app.listen({ host: env.HOST, port: env.PORT });
  } catch (error) {
    app.log.error({ err: error }, 'Failed to start HTTP server');
    await prisma.$disconnect();
    process.exitCode = 1;
    return;
  }

  if (bot) {
    void bot
      .start({
        onStart: (botInfo) => {
          app.log.info(
            { botId: botInfo.id, botUsername: botInfo.username },
            'Telegram bot started',
          );
        },
      })
      .catch((error: unknown) => {
        app.log.error({ err: error }, 'Telegram bot polling stopped with an error');
      });
  } else {
    app.log.warn('TELEGRAM_BOT_TOKEN is not set; Telegram bot polling is disabled');
  }

  let isShuttingDown = false;

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    app.log.info({ signal }, 'Shutting down');

    try {
      if (bot?.isRunning()) {
        await bot.stop();
      }
      await app.close();
      await prisma.$disconnect();
    } catch (error) {
      app.log.error({ err: error }, 'Graceful shutdown failed');
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

void main().catch((error: unknown) => {
  console.error('Fatal error during API startup:', error);
  process.exitCode = 1;
});

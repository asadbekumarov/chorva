import { telegramAuthSchema } from '@chorvabozor/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';

import type { AppEnv } from '../../config/env.js';
import { parseInput } from '../../lib/validation.js';
import { authenticateWithTelegram, type TelegramAuthResult } from './auth.service.js';

export interface AuthRoutesOptions {
  prisma: PrismaClient;
  env: AppEnv;
}

export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (app, options) => {
  app.post('/telegram', async (request): Promise<TelegramAuthResult> => {
    const body = parseInput(telegramAuthSchema, request.body, 'body');
    return authenticateWithTelegram({ prisma: options.prisma, env: options.env }, body);
  });
};

import Fastify, { type FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { Bot } from 'grammy';

import {
  createModeratorRecipientResolver,
  TelegramModerationNotifier,
  type ModerationNotifier,
} from './bot/notifications.js';
import { resolveSessionSecret, resolveWebAppUrl, type AppEnv } from './config/env.js';
import { createPrismaClient } from './db/prisma.js';
import { AppError, type ApiErrorCode, type ApiErrorResponse } from './lib/errors.js';
import { createLoggerOptions } from './lib/logger.js';
import { setupAuth } from './modules/auth/auth.plugin.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { listingRoutes } from './modules/listings/listings.routes.js';
import { moderationRoutes } from './modules/moderation/moderation.routes.js';
import { reportRoutes } from './modules/reports/reports.routes.js';

export interface BuildAppOptions {
  env: AppEnv;
  /** Injectable Prisma client (integration tests); a new client is created by default. */
  prisma?: PrismaClient;
  /** Bot used for moderator notifications when polling is enabled. */
  bot?: Bot | null;
  /** Explicit notifier override; pass `null` to disable all notifications. */
  moderationNotifier?: ModerationNotifier | null;
}

function apiErrorCodeForStatus(statusCode: number): ApiErrorCode {
  switch (statusCode) {
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 503:
      return 'SERVICE_UNAVAILABLE';
    default:
      return 'BAD_REQUEST';
  }
}

function isClientHttpError(error: unknown): error is { statusCode: number; message: string } {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const candidate = error as { statusCode?: unknown; message?: unknown };
  return (
    typeof candidate.statusCode === 'number' &&
    candidate.statusCode >= 400 &&
    candidate.statusCode < 500 &&
    typeof candidate.message === 'string'
  );
}

/**
 * Builds the Fastify application without opening a socket so it can be reused
 * by the process entrypoint and by integration tests (`app.inject`).
 */
export function buildApp({
  env,
  prisma: providedPrisma,
  bot = null,
  moderationNotifier: providedNotifier,
}: BuildAppOptions): FastifyInstance {
  const ownsPrisma = providedPrisma === undefined;
  const prisma = providedPrisma ?? createPrismaClient();
  const app = Fastify({
    logger: createLoggerOptions(env),
  });

  const moderationNotifier: ModerationNotifier | null =
    providedNotifier !== undefined
      ? providedNotifier
      : bot === null
        ? null
        : new TelegramModerationNotifier({
            bot,
            webAppUrl: resolveWebAppUrl(env),
            resolveRecipientTelegramIds: createModeratorRecipientResolver({ prisma, env }),
            logger: app.log,
          });

  setupAuth(app, {
    sessionSecret: resolveSessionSecret(env),
    findUserById: (userId) => prisma.user.findUnique({ where: { id: userId } }),
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      const body: ApiErrorResponse = {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details === undefined ? {} : { details: error.details }),
        },
      };
      reply.status(error.statusCode).send(body);
      return;
    }

    // Fastify-level client errors (malformed JSON, unsupported media type, ...).
    if (isClientHttpError(error)) {
      request.log.warn({ err: error }, 'Request rejected');
      const body: ApiErrorResponse = {
        error: {
          code: apiErrorCodeForStatus(error.statusCode),
          message: error.message,
        },
      };
      reply.status(error.statusCode).send(body);
      return;
    }

    request.log.error({ err: error }, 'Unhandled request error');
    const body: ApiErrorResponse = {
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    };
    reply.status(500).send(body);
  });

  app.setNotFoundHandler((_request, reply) => {
    const body: ApiErrorResponse = {
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    };
    reply.status(404).send(body);
  });

  app.register(healthRoutes, { prefix: '/api' });
  app.register(authRoutes, { prefix: '/api/auth', prisma, env });
  app.register(listingRoutes, {
    prefix: '/api/listings',
    prisma,
    moderationNotifier,
  });
  app.register(reportRoutes, { prefix: '/api/listings', prisma });
  app.register(moderationRoutes, { prefix: '/api/moderation', prisma });

  if (ownsPrisma) {
    app.addHook('onClose', async () => {
      await prisma.$disconnect();
    });
  }

  return app;
}

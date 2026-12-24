import Fastify, { type FastifyInstance } from 'fastify';

import type { AppEnv } from './config/env.js';
import { createLoggerOptions } from './lib/logger.js';
import { healthRoutes } from './modules/health/health.routes.js';

export interface BuildAppOptions {
  env: AppEnv;
}

/**
 * Builds the Fastify application without opening a socket so it can be reused
 * by the process entrypoint and by future integration tests.
 */
export function buildApp({ env }: BuildAppOptions): FastifyInstance {
  const app = Fastify({
    logger: createLoggerOptions(env),
  });

  app.register(healthRoutes, { prefix: '/api' });

  return app;
}

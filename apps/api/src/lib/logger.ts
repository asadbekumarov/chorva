import pino from 'pino';

import type { AppEnv } from '../config/env.js';

const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-telegram-init-data"]',
];

/**
 * Structured JSON logging configuration for Fastify/Pino.
 * Secrets and initData headers are redacted before serialization.
 */
export function createLoggerOptions(env: Pick<AppEnv, 'LOG_LEVEL' | 'NODE_ENV'>) {
  return {
    level: env.LOG_LEVEL,
    base: {
      service: 'chorvabozor-api',
      environment: env.NODE_ENV,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: REDACTED_PATHS,
      censor: '[REDACTED]',
    },
  };
}

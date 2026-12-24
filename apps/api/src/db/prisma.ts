import { PrismaClient } from '@prisma/client';

/**
 * Creates the process-wide Prisma client.
 *
 * Prisma connects lazily on the first query, so the HTTP server can boot and
 * serve /api/health even when PostgreSQL is not reachable yet. The entrypoint
 * disconnects this client during graceful shutdown.
 */
export function createPrismaClient(): PrismaClient {
  return new PrismaClient();
}

import type { FastifyPluginAsync } from 'fastify';

export interface HealthResponse {
  status: 'ok';
  service: 'chorvabozor-api';
  timestamp: string;
  uptimeSeconds: number;
}

/**
 * Liveness endpoint. It intentionally does not query the database so that
 * process health and dependency health stay separate concerns.
 */
export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Reply: HealthResponse }>('/health', async () => ({
    status: 'ok',
    service: 'chorvabozor-api',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  }));
};

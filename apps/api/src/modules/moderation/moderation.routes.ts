import { UserRole, listingFilterSchema, moderationDecisionSchema } from '@chorvabozor/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';

import { idParamsSchema } from '../../lib/request-schemas.js';
import { parseInput } from '../../lib/validation.js';
import { decideModeration, listModerationListings } from './moderation.service.js';

export interface ModerationRoutesOptions {
  prisma: PrismaClient;
}

/** Mounted under `/api/moderation`; every route requires MODERATOR or ADMIN. */
export const moderationRoutes: FastifyPluginAsync<ModerationRoutesOptions> = async (
  app,
  options,
) => {
  app.get(
    '/listings',
    { preHandler: [app.requireRole(UserRole.MODERATOR, UserRole.ADMIN)] },
    async (request) => {
      const filter = parseInput(listingFilterSchema, request.query, 'query');
      return listModerationListings(options.prisma, filter);
    },
  );

  app.post(
    '/listings/:id/decision',
    { preHandler: [app.requireRole(UserRole.MODERATOR, UserRole.ADMIN)] },
    async (request) => {
      const { id } = parseInput(idParamsSchema, request.params, 'params');
      const body = parseInput(moderationDecisionSchema, request.body, 'body');
      return decideModeration({
        prisma: options.prisma,
        listingId: id,
        data: body,
      });
    },
  );
};

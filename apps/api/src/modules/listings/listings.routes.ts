import {
  createListingSchema,
  listingFilterSchema,
  transitionListingSchema,
} from '@chorvabozor/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';

import type { ModerationNotifier } from '../../bot/notifications.js';
import { idParamsSchema } from '../../lib/request-schemas.js';
import { parseInput } from '../../lib/validation.js';
import { getAuthUser } from '../auth/auth.plugin.js';
import {
  createListing,
  getListingById,
  listMyListings,
  listPublicListings,
  transitionListingStatus,
} from './listings.service.js';

export interface ListingRoutesOptions {
  prisma: PrismaClient;
  moderationNotifier: ModerationNotifier | null;
}

export const listingRoutes: FastifyPluginAsync<ListingRoutesOptions> = async (app, options) => {
  const { prisma, moderationNotifier } = options;

  // Public feed: always ACTIVE, keyset-paginated.
  app.get('/', async (request) => {
    const filter = parseInput(listingFilterSchema, request.query, 'query');
    return listPublicListings(prisma, filter);
  });

  // Seller's own listings (any status), authenticated.
  app.get('/mine', { preHandler: [app.authenticate] }, async (request) => {
    const actor = getAuthUser(request);
    const filter = parseInput(listingFilterSchema, request.query, 'query');
    return listMyListings(prisma, actor.id, filter);
  });

  // Listing detail by id.
  app.get('/:id', async (request) => {
    const { id } = parseInput(idParamsSchema, request.params, 'params');
    return getListingById({ prisma, listingId: id });
  });

  // Create a listing; starts in PENDING_MODERATION and alerts moderators.
  app.post('/', { preHandler: [app.authenticate] }, async (request, reply) => {
    const actor = getAuthUser(request);
    const body = parseInput(createListingSchema, request.body, 'body');
    const listing = await createListing({
      prisma,
      sellerId: actor.id,
      data: body,
      moderationNotifier,
      log: request.log,
    });
    reply.code(201);
    return listing;
  });

  // Lifecycle transition (ownership + role checks happen in the service).
  app.patch('/:id/status', { preHandler: [app.authenticate] }, async (request) => {
    const actor = getAuthUser(request);
    const { id } = parseInput(idParamsSchema, request.params, 'params');
    const body = parseInput(transitionListingSchema, request.body, 'body');
    return transitionListingStatus({
      prisma,
      actor,
      listingId: id,
      data: body,
      moderationNotifier,
      log: request.log,
    });
  });
};

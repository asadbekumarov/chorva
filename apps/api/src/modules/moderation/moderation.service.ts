import {
  ListingStatus,
  getRejectionReason,
  type ListingFilter,
  type ModerationDecisionData,
} from '@chorvabozor/shared';
import type { Prisma, PrismaClient } from '@prisma/client';

import { conflict, invalidTransition, notFound } from '../../lib/errors.js';
import { listingInclude, serializeListing, type ListingDto } from '../../lib/serializers.js';
import { listListings, type ListingPage } from '../listings/listing-query.js';

/**
 * Moderation queue: defaults to PENDING_MODERATION (newest first) and allows
 * moderators to filter by any other listing status via `status`.
 */
export function listModerationListings(
  prisma: PrismaClient,
  filter: ListingFilter,
): Promise<ListingPage> {
  return listListings({
    prisma,
    filter,
    statusOverride: filter.status ?? ListingStatus.PENDING_MODERATION,
  });
}

export interface DecideModerationArgs {
  prisma: PrismaClient;
  listingId: string;
  data: ModerationDecisionData;
}

/**
 * Applies a moderator decision to a listing that is PENDING_MODERATION:
 * - APPROVE -> ACTIVE (publishedAt set, rejectionReason cleared)
 * - REJECT  -> REJECTED (rejectionReason required by the schema)
 *
 * The update is guarded by the expected current status so concurrent
 * decisions cannot both succeed. Role checks are enforced by the route guard.
 */
export async function decideModeration({
  prisma,
  listingId,
  data,
}: DecideModerationArgs): Promise<ListingDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const current = await tx.listing.findUnique({ where: { id: listingId } });

    if (current === null) {
      throw notFound('Listing not found');
    }

    if (current.status !== ListingStatus.PENDING_MODERATION) {
      throw invalidTransition(
        `Only listings pending moderation can receive a decision (current status: ${current.status})`,
      );
    }

    const now = new Date();
    const updateData: Prisma.ListingUpdateManyMutationInput =
      data.decision === 'APPROVE'
        ? {
            status: ListingStatus.ACTIVE,
            publishedAt: now,
            archivedAt: null,
            rejectionReason: null,
          }
        : {
            status: ListingStatus.REJECTED,
            rejectionReason: getRejectionReason(data),
            publishedAt: null,
            archivedAt: null,
          };

    const result = await tx.listing.updateMany({
      where: { id: listingId, status: ListingStatus.PENDING_MODERATION },
      data: updateData,
    });

    if (result.count === 0) {
      throw conflict('Listing status changed concurrently; reload and try again');
    }

    return tx.listing.findUniqueOrThrow({
      where: { id: listingId },
      include: listingInclude,
    });
  });

  return serializeListing(updated);
}

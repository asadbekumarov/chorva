import {
  ListingStatus,
  UserRole,
  canTransitionListingStatus,
  type CreateListingData,
  type ListingFilter,
  type TransitionListingData,
} from '@chorvabozor/shared';
import { Prisma, type PrismaClient } from '@prisma/client';
import type { FastifyBaseLogger } from 'fastify';

import {
  notifyListingPendingModerationSafely,
  type ModerationNotifier,
} from '../../bot/notifications.js';
import { conflict, forbidden, invalidTransition, notFound } from '../../lib/errors.js';
import { listingInclude, serializeListing, type ListingDto } from '../../lib/serializers.js';
import type { AuthenticatedUser } from '../auth/auth.plugin.js';
import { listListings, type ListingPage } from './listing-query.js';

type ErrorLogger = Pick<FastifyBaseLogger, 'error'>;

function isModeratorRole(role: AuthenticatedUser['role']): boolean {
  return role === UserRole.MODERATOR || role === UserRole.ADMIN;
}

/** Public feed: always ACTIVE regardless of any `status` query parameter. */
export function listPublicListings(
  prisma: PrismaClient,
  filter: ListingFilter,
): Promise<ListingPage> {
  return listListings({ prisma, filter, statusOverride: ListingStatus.ACTIVE });
}

/** Seller dashboard: always scoped to the authenticated seller. */
export function listMyListings(
  prisma: PrismaClient,
  sellerId: string,
  filter: ListingFilter,
): Promise<ListingPage> {
  return listListings({ prisma, filter, sellerIdOverride: sellerId });
}

export interface GetListingArgs {
  prisma: PrismaClient;
  listingId: string;
}

/**
 * Returns a listing and its public seller/media relations by id. Returns 404
 * for unknown ids. Discovery of non-active listings is scoped elsewhere:
 * `GET /api/listings` only lists ACTIVE listings, sellers use
 * `GET /api/listings/mine`, and moderators use the moderation queue.
 */
export async function getListingById({ prisma, listingId }: GetListingArgs): Promise<ListingDto> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: listingInclude,
  });

  if (listing === null) {
    throw notFound('Listing not found');
  }

  return serializeListing(listing);
}

export interface CreateListingArgs {
  prisma: PrismaClient;
  sellerId: string;
  data: CreateListingData;
  moderationNotifier: ModerationNotifier | null;
  log: ErrorLogger;
}

/**
 * Creates a listing owned by the authenticated seller. New listings always
 * start in PENDING_MODERATION and trigger a best-effort moderator alert.
 */
export async function createListing({
  prisma,
  sellerId,
  data,
  moderationNotifier,
  log,
}: CreateListingArgs): Promise<ListingDto> {
  const created = await prisma.listing.create({
    data: {
      sellerId,
      title: data.title,
      description: data.description,
      category: data.category,
      breed: data.breed ?? null,
      sex: data.sex ?? null,
      ageMonths: data.ageMonths ?? null,
      headCount: data.headCount,
      weightKg: data.weightKg === undefined ? null : new Prisma.Decimal(data.weightKg),
      price: new Prisma.Decimal(data.price),
      negotiable: data.negotiable,
      region: data.region,
      district: data.district ?? null,
      status: ListingStatus.PENDING_MODERATION,
      ...(data.media !== undefined && data.media.length > 0
        ? {
            media: {
              create: data.media.map((item, index) => ({
                type: item.type,
                url: item.url,
                sortOrder: index,
              })),
            },
          }
        : {}),
    },
    include: listingInclude,
  });

  const listing = serializeListing(created);
  notifyListingPendingModerationSafely({
    notifier: moderationNotifier,
    listing,
    log,
  });
  return listing;
}

function buildStatusUpdateData(
  data: TransitionListingData,
  now: Date,
): Prisma.ListingUpdateManyMutationInput {
  switch (data.toStatus) {
    case ListingStatus.ACTIVE:
      return {
        status: ListingStatus.ACTIVE,
        publishedAt: now,
        archivedAt: null,
        rejectionReason: null,
      };
    case ListingStatus.REJECTED:
      return {
        status: ListingStatus.REJECTED,
        rejectionReason: data.rejectionReason ?? null,
        publishedAt: null,
        archivedAt: null,
      };
    case ListingStatus.SOLD:
      return { status: ListingStatus.SOLD, soldAt: now };
    case ListingStatus.ARCHIVED:
      return { status: ListingStatus.ARCHIVED, archivedAt: now };
    case ListingStatus.PENDING_MODERATION:
      return {
        status: ListingStatus.PENDING_MODERATION,
        rejectionReason: null,
        archivedAt: null,
        soldAt: null,
        publishedAt: null,
      };
  }
}

export interface TransitionListingArgs {
  prisma: PrismaClient;
  actor: AuthenticatedUser;
  listingId: string;
  data: TransitionListingData;
  moderationNotifier: ModerationNotifier | null;
  log: ErrorLogger;
}

/**
 * Applies a listing lifecycle transition in a transaction.
 *
 * Authorization matrix:
 * - Any authenticated owner may perform seller transitions, except moving a
 *   listing to ACTIVE or REJECTED (moderation outcomes).
 * - MODERATOR and ADMIN may perform any transition allowed by the lifecycle.
 * - Other users receive 403 for existing listings and 404 for unknown ones.
 */
export async function transitionListingStatus({
  prisma,
  actor,
  listingId,
  data,
  moderationNotifier,
  log,
}: TransitionListingArgs): Promise<ListingDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const current = await tx.listing.findUnique({ where: { id: listingId } });

    if (current === null) {
      throw notFound('Listing not found');
    }

    const isModerator = isModeratorRole(actor.role);
    const isOwner = current.sellerId === actor.id;

    if (!isModerator && !isOwner) {
      throw forbidden('You can only change the status of your own listings');
    }

    if (
      !isModerator &&
      (data.toStatus === ListingStatus.ACTIVE || data.toStatus === ListingStatus.REJECTED)
    ) {
      throw forbidden('Only moderators can approve or reject listings');
    }

    if (!canTransitionListingStatus(current.status, data.toStatus)) {
      throw invalidTransition(
        `Cannot change listing status from ${current.status} to ${data.toStatus}`,
      );
    }

    const result = await tx.listing.updateMany({
      where: { id: listingId, status: current.status },
      data: buildStatusUpdateData(data, new Date()),
    });

    if (result.count === 0) {
      throw conflict('Listing status changed concurrently; reload and try again');
    }

    return tx.listing.findUniqueOrThrow({
      where: { id: listingId },
      include: listingInclude,
    });
  });

  const listing = serializeListing(updated);

  // Resubmitting an archived/rejected listing (or a moderator moving a listing
  // back into review) re-enters the moderation queue.
  if (listing.status === ListingStatus.PENDING_MODERATION) {
    notifyListingPendingModerationSafely({
      notifier: moderationNotifier,
      listing,
      log,
    });
  }

  return listing;
}

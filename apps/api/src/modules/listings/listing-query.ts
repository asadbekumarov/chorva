import type { ListingFilter, ListingStatus, ListingSort } from '@chorvabozor/shared';
import { Prisma, type PrismaClient } from '@prisma/client';

import { decodeListingCursor, encodeNewestCursor, encodePriceCursor } from '../../lib/cursor.js';
import {
  listingInclude,
  serializeListing,
  type ListingDto,
  type ListingWithRelations,
} from '../../lib/serializers.js';

export interface ListingPage {
  items: ListingDto[];
  nextCursor: string | null;
}

export interface ListListingsArgs {
  prisma: PrismaClient;
  filter: ListingFilter;
  /** Overrides `filter.status` (for example, public feed forces ACTIVE). */
  statusOverride?: ListingStatus;
  /** Overrides `filter.sellerId` (for example, `/mine` forces the caller). */
  sellerIdOverride?: string;
}

function buildCursorWhere(cursorToken: string, sort: ListingSort): Prisma.ListingWhereInput {
  const cursor = decodeListingCursor(cursorToken, sort);

  if (cursor.sort === 'newest') {
    const createdAt = new Date(cursor.createdAt);
    return {
      OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: cursor.id } }],
    };
  }

  const price = new Prisma.Decimal(cursor.price);
  if (sort === 'price_asc') {
    return {
      OR: [{ price: { gt: price } }, { price, id: { gt: cursor.id } }],
    };
  }

  return {
    OR: [{ price: { lt: price } }, { price, id: { lt: cursor.id } }],
  };
}

function buildWhere(filter: ListingFilter, args: ListListingsArgs): Prisma.ListingWhereInput {
  const conditions: Prisma.ListingWhereInput[] = [];
  const status = args.statusOverride ?? filter.status;
  const sellerId = args.sellerIdOverride ?? filter.sellerId;

  if (status !== undefined) {
    conditions.push({ status });
  }
  if (sellerId !== undefined) {
    conditions.push({ sellerId });
  }
  if (filter.category !== undefined) {
    conditions.push({ category: filter.category });
  }
  if (filter.sex !== undefined) {
    conditions.push({ sex: filter.sex });
  }
  if (filter.region !== undefined) {
    conditions.push({ region: { equals: filter.region, mode: 'insensitive' } });
  }
  if (filter.district !== undefined) {
    conditions.push({ district: { equals: filter.district, mode: 'insensitive' } });
  }
  if (filter.minPrice !== undefined || filter.maxPrice !== undefined) {
    const price: Prisma.DecimalFilter = {};
    if (filter.minPrice !== undefined) {
      price.gte = new Prisma.Decimal(filter.minPrice);
    }
    if (filter.maxPrice !== undefined) {
      price.lte = new Prisma.Decimal(filter.maxPrice);
    }
    conditions.push({ price });
  }
  if (filter.minAgeMonths !== undefined || filter.maxAgeMonths !== undefined) {
    const ageMonths: Prisma.IntFilter = {};
    if (filter.minAgeMonths !== undefined) {
      ageMonths.gte = filter.minAgeMonths;
    }
    if (filter.maxAgeMonths !== undefined) {
      ageMonths.lte = filter.maxAgeMonths;
    }
    conditions.push({ ageMonths });
  }

  const search = filter.search ?? filter.q;
  if (search !== undefined) {
    conditions.push({
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { breed: { contains: search, mode: 'insensitive' } },
        { region: { contains: search, mode: 'insensitive' } },
        { district: { contains: search, mode: 'insensitive' } },
      ],
    });
  }

  if (filter.cursor !== undefined) {
    conditions.push(buildCursorWhere(filter.cursor, filter.sort));
  }

  return conditions.length === 0 ? {} : { AND: conditions };
}

function buildOrderBy(sort: ListingSort): Prisma.ListingOrderByWithRelationInput[] {
  if (sort === 'newest') {
    return [{ createdAt: 'desc' }, { id: 'desc' }];
  }
  if (sort === 'price_asc') {
    return [{ price: 'asc' }, { id: 'asc' }];
  }
  return [{ price: 'desc' }, { id: 'desc' }];
}

function encodeCursorForRow(
  sort: ListingSort,
  row: Pick<ListingWithRelations, 'id' | 'createdAt' | 'price'>,
): string {
  if (sort === 'newest') {
    return encodeNewestCursor({ createdAt: row.createdAt, id: row.id });
  }
  return encodePriceCursor({ sort, price: row.price.toString(), id: row.id });
}

/**
 * Shared keyset-paginated listing query used by the public feed, the seller's
 * own listings and the moderation queue.
 */
export async function listListings(args: ListListingsArgs): Promise<ListingPage> {
  const { prisma, filter } = args;
  const rows = await prisma.listing.findMany({
    where: buildWhere(filter, args),
    orderBy: buildOrderBy(filter.sort),
    take: filter.limit + 1,
    include: listingInclude,
  });

  const hasMore = rows.length > filter.limit;
  const pageRows = hasMore ? rows.slice(0, filter.limit) : rows;
  const lastRow = pageRows.at(-1);
  const nextCursor =
    hasMore && lastRow !== undefined ? encodeCursorForRow(filter.sort, lastRow) : null;

  return {
    items: pageRows.map(serializeListing),
    nextCursor,
  };
}

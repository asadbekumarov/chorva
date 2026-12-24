import type {
  AnimalSex,
  ListingCategory,
  ListingMediaType,
  ListingStatus,
  ReportReason,
  ReportStatus,
  UserRole,
} from '@chorvabozor/shared';
import { Prisma, type Report, type User } from '@prisma/client';

/**
 * Relations returned with every listing response.
 *
 * Seller details are limited to public profile fields (no Telegram id
 * leakage beyond the public Telegram user id, no session data).
 */
export const listingInclude = Prisma.validator<Prisma.ListingInclude>()({
  seller: {
    select: {
      id: true,
      telegramId: true,
      username: true,
      firstName: true,
      lastName: true,
    },
  },
  media: {
    orderBy: { sortOrder: 'asc' },
  },
});

export type ListingWithRelations = Prisma.ListingGetPayload<{
  include: typeof listingInclude;
}>;

export interface ListingSellerDto {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string;
  lastName: string | null;
}

export interface ListingMediaDto {
  id: string;
  type: ListingMediaType;
  url: string;
  sortOrder: number;
}

export interface ListingDto {
  id: string;
  sellerId: string;
  seller: ListingSellerDto;
  category: ListingCategory;
  title: string;
  description: string;
  breed: string | null;
  sex: AnimalSex | null;
  ageMonths: number | null;
  headCount: number;
  weightKg: number | null;
  price: number;
  negotiable: boolean;
  region: string;
  district: string | null;
  status: ListingStatus;
  rejectionReason: string | null;
  publishedAt: string | null;
  soldAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  media: ListingMediaDto[];
}

export interface UserDto {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string;
  lastName: string | null;
  languageCode: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface ReportDto {
  id: string;
  listingId: string;
  reporterId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function serializeNullableDate(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

export function serializeUser(user: User): UserDto {
  return {
    id: user.id,
    // BigInt cannot be JSON-serialized; expose Telegram ids as decimal strings.
    telegramId: user.telegramId.toString(),
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    languageCode: user.languageCode,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function serializeListing(listing: ListingWithRelations): ListingDto {
  return {
    id: listing.id,
    sellerId: listing.sellerId,
    seller: {
      id: listing.seller.id,
      telegramId: listing.seller.telegramId.toString(),
      username: listing.seller.username,
      firstName: listing.seller.firstName,
      lastName: listing.seller.lastName,
    },
    category: listing.category,
    title: listing.title,
    description: listing.description,
    breed: listing.breed,
    sex: listing.sex,
    ageMonths: listing.ageMonths,
    headCount: listing.headCount,
    weightKg: listing.weightKg === null ? null : listing.weightKg.toNumber(),
    price: listing.price.toNumber(),
    negotiable: listing.negotiable,
    region: listing.region,
    district: listing.district,
    status: listing.status,
    rejectionReason: listing.rejectionReason,
    publishedAt: serializeNullableDate(listing.publishedAt),
    soldAt: serializeNullableDate(listing.soldAt),
    archivedAt: serializeNullableDate(listing.archivedAt),
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    media: listing.media.map((item) => ({
      id: item.id,
      type: item.type,
      url: item.url,
      sortOrder: item.sortOrder,
    })),
  };
}

export function serializeReport(report: Report): ReportDto {
  return {
    id: report.id,
    listingId: report.listingId,
    reporterId: report.reporterId,
    reason: report.reason,
    details: report.details,
    status: report.status,
    resolvedAt: serializeNullableDate(report.resolvedAt),
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
  };
}

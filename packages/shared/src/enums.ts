/**
 * Runtime enum-like values shared by the API, bot and Mini App.
 *
 * These MUST stay in sync with the enums declared in
 * `apps/api/prisma/schema.prisma`. The `*_VALUES` tuples are the source of truth
 * for both TypeScript types and Zod schemas.
 */

export const USER_ROLES = ['USER', 'MODERATOR', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const UserRole = {
  USER: 'USER',
  MODERATOR: 'MODERATOR',
  ADMIN: 'ADMIN',
} as const satisfies Record<UserRole, UserRole>;

export const LISTING_STATUSES = [
  'PENDING_MODERATION',
  'ACTIVE',
  'SOLD',
  'ARCHIVED',
  'REJECTED',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export const ListingStatus = {
  PENDING_MODERATION: 'PENDING_MODERATION',
  ACTIVE: 'ACTIVE',
  SOLD: 'SOLD',
  ARCHIVED: 'ARCHIVED',
  REJECTED: 'REJECTED',
} as const satisfies Record<ListingStatus, ListingStatus>;

export const LISTING_CATEGORIES = [
  'CATTLE',
  'SHEEP_AND_GOATS',
  'PIGS',
  'POULTRY',
  'HORSES',
  'OTHER',
] as const;
export type ListingCategory = (typeof LISTING_CATEGORIES)[number];
export const ListingCategory = {
  CATTLE: 'CATTLE',
  SHEEP_AND_GOATS: 'SHEEP_AND_GOATS',
  PIGS: 'PIGS',
  POULTRY: 'POULTRY',
  HORSES: 'HORSES',
  OTHER: 'OTHER',
} as const satisfies Record<ListingCategory, ListingCategory>;

export const ANIMAL_SEXES = ['MALE', 'FEMALE', 'MIXED', 'UNKNOWN'] as const;
export type AnimalSex = (typeof ANIMAL_SEXES)[number];
export const AnimalSex = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
  MIXED: 'MIXED',
  UNKNOWN: 'UNKNOWN',
} as const satisfies Record<AnimalSex, AnimalSex>;

export const LISTING_MEDIA_TYPES = ['IMAGE', 'VIDEO'] as const;
export type ListingMediaType = (typeof LISTING_MEDIA_TYPES)[number];
export const ListingMediaType = {
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
} as const satisfies Record<ListingMediaType, ListingMediaType>;

export const REPORT_REASONS = [
  'FRAUD',
  'SPAM',
  'PROHIBITED_CONTENT',
  'ANIMAL_WELFARE',
  'MISLEADING',
  'OTHER',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const ReportReason = {
  FRAUD: 'FRAUD',
  SPAM: 'SPAM',
  PROHIBITED_CONTENT: 'PROHIBITED_CONTENT',
  ANIMAL_WELFARE: 'ANIMAL_WELFARE',
  MISLEADING: 'MISLEADING',
  OTHER: 'OTHER',
} as const satisfies Record<ReportReason, ReportReason>;

export const REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const ReportStatus = {
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
} as const satisfies Record<ReportStatus, ReportStatus>;

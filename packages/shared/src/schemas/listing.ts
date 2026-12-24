import { z } from 'zod';

import {
  ANIMAL_SEXES,
  LISTING_CATEGORIES,
  LISTING_MEDIA_TYPES,
  LISTING_STATUSES,
  ListingMediaType,
  ListingStatus,
} from '../enums.js';

export const MAX_LISTING_MEDIA_ITEMS = 10;
export const DEFAULT_LISTING_PAGE_SIZE = 20;
export const MAX_LISTING_PAGE_SIZE = 50;

export const MAX_LISTING_AGE_MONTHS = 600;
export const MAX_LISTING_PRICE = 999_999_999_999.99;
export const MAX_LISTING_WEIGHT_KG = 5_000;

/** Status of a listing after it has been submitted for moderation. */
export const listingStatusSchema = z.enum(LISTING_STATUSES);
export const listingCategorySchema = z.enum(LISTING_CATEGORIES);
export const animalSexSchema = z.enum(ANIMAL_SEXES);
export const listingMediaTypeSchema = z.enum(LISTING_MEDIA_TYPES);

const titleSchema = z.string().trim().min(3).max(120);
const descriptionSchema = z.string().trim().min(10).max(5_000);
const breedSchema = z.string().trim().min(1).max(100);
const ageMonthsSchema = z.number().int().min(0).max(MAX_LISTING_AGE_MONTHS);
const headCountSchema = z.number().int().min(1).max(100_000);
/** Average live weight per head, in kilograms. */
const weightKgSchema = z.number().positive().max(MAX_LISTING_WEIGHT_KG);
/** Price in UZS. */
const priceSchema = z.number().positive().max(MAX_LISTING_PRICE);
const regionSchema = z.string().trim().min(2).max(80);
const districtSchema = z.string().trim().min(1).max(80);
const rejectionReasonSchema = z.string().trim().min(3).max(500);

const httpsUrlSchema = z
  .string()
  .trim()
  .max(2_048)
  .url('Media URL must be a valid URL')
  .refine((value) => /^https:\/\//i.test(value), {
    error: 'Media URL must use HTTPS',
  });

export const listingMediaInputSchema = z.strictObject({
  type: listingMediaTypeSchema.default(ListingMediaType.IMAGE),
  url: httpsUrlSchema,
});

export type ListingMediaInput = z.input<typeof listingMediaInputSchema>;
export type ListingMediaData = z.output<typeof listingMediaInputSchema>;

/**
 * Payload accepted when a seller creates a listing.
 *
 * `sellerId` and `status` are intentionally absent: ownership comes from the
 * verified Telegram session and every new listing starts in PENDING_MODERATION.
 */
export const createListingSchema = z.strictObject({
  title: titleSchema,
  description: descriptionSchema,
  category: listingCategorySchema,
  breed: breedSchema.optional(),
  sex: animalSexSchema.optional(),
  ageMonths: ageMonthsSchema.optional(),
  headCount: headCountSchema.default(1),
  weightKg: weightKgSchema.optional(),
  price: priceSchema,
  negotiable: z.boolean().default(false),
  region: regionSchema,
  district: districtSchema.optional(),
  media: z.array(listingMediaInputSchema).max(MAX_LISTING_MEDIA_ITEMS).optional(),
});

export type CreateListingInput = z.input<typeof createListingSchema>;
export type CreateListingData = z.output<typeof createListingSchema>;

/**
 * Payload accepted when a seller edits a listing.
 *
 * Only content fields are editable. Status changes go through
 * `transitionListingSchema`; `sellerId`, `status`, timestamps and media are
 * rejected by the strict schema. State-dependent edit rules (for example,
 * whether a SOLD listing may change price) belong to the service layer.
 *
 * Nullable fields accept `null` so clients can clear an optional value.
 */
export const updateListingSchema = z
  .strictObject({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    category: listingCategorySchema.optional(),
    breed: breedSchema.nullable().optional(),
    sex: animalSexSchema.nullable().optional(),
    ageMonths: ageMonthsSchema.nullable().optional(),
    headCount: headCountSchema.optional(),
    weightKg: weightKgSchema.nullable().optional(),
    price: priceSchema.optional(),
    negotiable: z.boolean().optional(),
    region: regionSchema.optional(),
    district: districtSchema.nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const hasChanges = Object.values(value).some((field) => field !== undefined);

    if (!hasChanges) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one listing field must be provided',
      });
    }
  });

export type UpdateListingInput = z.input<typeof updateListingSchema>;
export type UpdateListingData = z.output<typeof updateListingSchema>;

/**
 * Allowed listing lifecycle transitions.
 *
 * - PENDING_MODERATION -> ACTIVE | REJECTED (moderator) or ARCHIVED (seller)
 * - ACTIVE             -> SOLD | ARCHIVED (seller)
 * - SOLD               -> ARCHIVED (seller)
 * - ARCHIVED           -> PENDING_MODERATION (seller resubmits for moderation)
 * - REJECTED           -> PENDING_MODERATION (seller edits and resubmits) | ARCHIVED
 *
 * Authorization (who may perform a transition) and timestamp updates
 * (`publishedAt`, `soldAt`, `archivedAt`) are enforced by the service layer.
 */
export const LISTING_STATUS_TRANSITIONS = {
  [ListingStatus.PENDING_MODERATION]: [
    ListingStatus.ACTIVE,
    ListingStatus.REJECTED,
    ListingStatus.ARCHIVED,
  ],
  [ListingStatus.ACTIVE]: [ListingStatus.SOLD, ListingStatus.ARCHIVED],
  [ListingStatus.SOLD]: [ListingStatus.ARCHIVED],
  [ListingStatus.ARCHIVED]: [ListingStatus.PENDING_MODERATION],
  [ListingStatus.REJECTED]: [ListingStatus.PENDING_MODERATION, ListingStatus.ARCHIVED],
} as const satisfies Record<ListingStatus, readonly ListingStatus[]>;

export function canTransitionListingStatus(from: ListingStatus, to: ListingStatus): boolean {
  const allowed: readonly ListingStatus[] = LISTING_STATUS_TRANSITIONS[from];
  return allowed.includes(to);
}

/**
 * Payload for a listing status transition.
 *
 * The caller supplies only the target status. The API must load the current
 * status, verify it with `canTransitionListingStatus`, and check permissions
 * before persisting the change. A reason is required for (and only allowed
 * with) a transition to REJECTED.
 */
export const transitionListingSchema = z
  .strictObject({
    toStatus: listingStatusSchema,
    rejectionReason: rejectionReasonSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.toStatus === ListingStatus.REJECTED) {
      if (value.rejectionReason === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['rejectionReason'],
          message: 'A rejection reason is required when rejecting a listing',
        });
      }
      return;
    }

    if (value.rejectionReason !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['rejectionReason'],
        message: 'A rejection reason is only allowed when rejecting a listing',
      });
    }
  });

export type TransitionListingInput = z.input<typeof transitionListingSchema>;
export type TransitionListingData = z.output<typeof transitionListingSchema>;

export const LISTING_SORT_OPTIONS = ['newest', 'price_asc', 'price_desc'] as const;
export type ListingSort = (typeof LISTING_SORT_OPTIONS)[number];
export const listingSortSchema = z.enum(LISTING_SORT_OPTIONS);

/** Treat blank optional query values (`?minPrice=`) as absent instead of coercing them to 0. */
const emptyStringToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalPriceFilterSchema = z.preprocess(
  emptyStringToUndefined,
  z.coerce.number().nonnegative().max(MAX_LISTING_PRICE).optional(),
);

const optionalAgeFilterSchema = z.preprocess(
  emptyStringToUndefined,
  z.coerce.number().int().nonnegative().max(MAX_LISTING_AGE_MONTHS).optional(),
);

const optionalSearchSchema = z.preprocess(
  emptyStringToUndefined,
  z.string().trim().min(1).max(100).optional(),
);

/**
 * Query filters for browsing listings.
 *
 * Designed for query strings (`?minPrice=...&limit=20`), hence numeric
 * coercion. `cursor` is an opaque keyset-pagination token produced by the API.
 * Public browse endpoints should force `status: ACTIVE` when no status is
 * supplied; moderators and sellers may pass other statuses through authorized
 * endpoints.
 */
export const listingFilterSchema = z
  .strictObject({
    q: z.string().trim().min(1).max(100).optional(),
    /** Alias of `q`; when both are supplied, `search` takes precedence. Blank is ignored. */
    search: optionalSearchSchema,
    category: listingCategorySchema.optional(),
    status: listingStatusSchema.optional(),
    sex: animalSexSchema.optional(),
    region: z.string().trim().min(1).max(80).optional(),
    district: z.string().trim().min(1).max(80).optional(),
    sellerId: z.uuid().optional(),
    minPrice: optionalPriceFilterSchema,
    maxPrice: optionalPriceFilterSchema,
    minAgeMonths: optionalAgeFilterSchema,
    maxAgeMonths: optionalAgeFilterSchema,
    sort: listingSortSchema.default('newest'),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_LISTING_PAGE_SIZE)
      .default(DEFAULT_LISTING_PAGE_SIZE),
    cursor: z.string().trim().min(1).max(512).optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.minPrice !== undefined &&
      value.maxPrice !== undefined &&
      value.minPrice > value.maxPrice
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxPrice'],
        message: 'maxPrice must be greater than or equal to minPrice',
      });
    }

    if (
      value.minAgeMonths !== undefined &&
      value.maxAgeMonths !== undefined &&
      value.minAgeMonths > value.maxAgeMonths
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxAgeMonths'],
        message: 'maxAgeMonths must be greater than or equal to minAgeMonths',
      });
    }
  });

export type ListingFilterInput = z.input<typeof listingFilterSchema>;
export type ListingFilter = z.output<typeof listingFilterSchema>;

import {
  ANIMAL_SEXES,
  LISTING_CATEGORIES,
  LISTING_MEDIA_TYPES,
  MAX_LISTING_AGE_MONTHS,
  MAX_LISTING_MEDIA_ITEMS,
  MAX_LISTING_PRICE,
  MAX_LISTING_WEIGHT_KG,
  REPORT_REASONS,
  createListingSchema,
  createReportSchema,
  moderationDecisionSchema,
  type CreateListingData,
  type CreateReportData,
  type ModerationDecisionData,
} from '@chorvabozor/shared';
import { z } from 'zod';

import { REGION_OPTIONS } from './labels';

function hasValue(values: readonly string[], value: string): boolean {
  return values.includes(value);
}

/** Parses a user-entered decimal using spaces as grouping and `,` or `.` as separator. */
export function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (normalized === '' || !/^\d+(?:\.\d+)?$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function isHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw).protocol === 'https:';
  } catch {
    return false;
  }
}

function optionalLimitedText(maxLength: number, message: string) {
  return z.string().superRefine((raw, ctx) => {
    if (raw.trim().length > maxLength) {
      ctx.addIssue({ code: 'custom', message });
    }
  });
}

const ageMonthsFieldSchema = z.string().superRefine((raw, ctx) => {
  const value = raw.trim();
  if (value === '') {
    return;
  }
  if (!/^\d+$/.test(value)) {
    ctx.addIssue({ code: 'custom', message: 'Yoshni butun oylarda kiriting (masalan: 24)' });
    return;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_LISTING_AGE_MONTHS) {
    ctx.addIssue({
      code: 'custom',
      message: `Yosh 0 dan ${MAX_LISTING_AGE_MONTHS} oygacha bo'lishi kerak`,
    });
  }
});

const headCountFieldSchema = z.string().superRefine((raw, ctx) => {
  const value = raw.trim();
  if (value === '') {
    ctx.addIssue({ code: 'custom', message: 'Bosh sonini kiriting' });
    return;
  }
  if (!/^\d+$/.test(value)) {
    ctx.addIssue({ code: 'custom', message: 'Bosh sonini butun son bilan kiriting' });
    return;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100_000) {
    ctx.addIssue({ code: 'custom', message: "Bosh soni 1 dan 100 000 gacha bo'lishi kerak" });
  }
});

const weightFieldSchema = z.string().superRefine((raw, ctx) => {
  const value = raw.trim();
  if (value === '') {
    return;
  }
  const parsed = parseDecimalInput(value);
  if (parsed === null) {
    ctx.addIssue({ code: 'custom', message: 'Vaznni kg da kiriting (masalan: 320 yoki 320.5)' });
    return;
  }
  if (parsed <= 0) {
    ctx.addIssue({ code: 'custom', message: "Vazn 0 dan katta bo'lishi kerak" });
    return;
  }
  if (parsed > MAX_LISTING_WEIGHT_KG) {
    ctx.addIssue({
      code: 'custom',
      message: `Vazn ${MAX_LISTING_WEIGHT_KG} kg dan oshmasligi kerak`,
    });
  }
});

const priceFieldSchema = z.string().superRefine((raw, ctx) => {
  const value = raw.trim();
  if (value === '') {
    ctx.addIssue({ code: 'custom', message: 'Narxni kiriting' });
    return;
  }
  const parsed = parseDecimalInput(value);
  if (parsed === null) {
    ctx.addIssue({ code: 'custom', message: "Narxni to'g'ri kiriting (masalan: 15000000)" });
    return;
  }
  if (parsed <= 0) {
    ctx.addIssue({ code: 'custom', message: "Narx 0 dan katta bo'lishi kerak" });
    return;
  }
  if (parsed > MAX_LISTING_PRICE) {
    ctx.addIssue({ code: 'custom', message: 'Narx juda katta. Iltimos, qiymatni tekshiring' });
  }
});

const mediaItemFormSchema = z.object({
  type: z.string().superRefine((value, ctx) => {
    if (!hasValue(LISTING_MEDIA_TYPES, value)) {
      ctx.addIssue({ code: 'custom', message: 'Media turini tanlang' });
    }
  }),
  url: z.string().superRefine((raw, ctx) => {
    const value = raw.trim();
    if (value === '') {
      ctx.addIssue({ code: 'custom', message: 'Media havolasini kiriting' });
      return;
    }
    if (value.length > 2_048) {
      ctx.addIssue({
        code: 'custom',
        message: 'Havola juda uzun (2048 belgidan oshmasligi kerak)',
      });
      return;
    }
    if (!isHttpsUrl(value)) {
      ctx.addIssue({
        code: 'custom',
        message: "Havola to'g'ri HTTPS URL bo'lishi kerak (https://...)",
      });
    }
  }),
});

/**
 * Create-listing form schema: string-based inputs with Uzbek validation
 * messages, transformed into the API payload and re-validated with the shared
 * `createListingSchema` before submission.
 */
export const createListingFormSchema = z
  .object({
    title: z.string().superRefine((raw, ctx) => {
      const value = raw.trim();
      if (value.length < 3) {
        ctx.addIssue({
          code: 'custom',
          message: "Sarlavha kamida 3 ta belgidan iborat bo'lishi kerak",
        });
      } else if (value.length > 120) {
        ctx.addIssue({
          code: 'custom',
          message: 'Sarlavha 120 ta belgidan oshmasligi kerak',
        });
      }
    }),
    category: z.string().superRefine((value, ctx) => {
      if (value === '') {
        ctx.addIssue({ code: 'custom', message: 'Kategoriyani tanlang' });
        return;
      }
      if (!hasValue(LISTING_CATEGORIES, value)) {
        ctx.addIssue({ code: 'custom', message: "Kategoriyani ro'yxatdan tanlang" });
      }
    }),
    description: z.string().superRefine((raw, ctx) => {
      const value = raw.trim();
      if (value.length < 10) {
        ctx.addIssue({
          code: 'custom',
          message: "Tavsif kamida 10 ta belgidan iborat bo'lishi kerak",
        });
      } else if (value.length > 5_000) {
        ctx.addIssue({
          code: 'custom',
          message: 'Tavsif 5000 ta belgidan oshmasligi kerak',
        });
      }
    }),
    breed: optionalLimitedText(100, 'Zoti 100 ta belgidan oshmasligi kerak'),
    sex: z.string().superRefine((value, ctx) => {
      if (value !== '' && !hasValue(ANIMAL_SEXES, value)) {
        ctx.addIssue({ code: 'custom', message: "Jinsni ro'yxatdan tanlang" });
      }
    }),
    ageMonths: ageMonthsFieldSchema,
    headCount: headCountFieldSchema,
    weightKg: weightFieldSchema,
    price: priceFieldSchema,
    negotiable: z.boolean(),
    region: z.string().superRefine((value, ctx) => {
      if (value === '') {
        ctx.addIssue({ code: 'custom', message: 'Hududni tanlang' });
        return;
      }
      if (!hasValue(REGION_OPTIONS, value)) {
        ctx.addIssue({ code: 'custom', message: "Hududni ro'yxatdan tanlang" });
      }
    }),
    district: optionalLimitedText(80, 'Tuman yoki shahar nomi 80 ta belgidan oshmasligi kerak'),
    media: z.array(mediaItemFormSchema).max(MAX_LISTING_MEDIA_ITEMS, {
      error: `Ko'pi bilan ${MAX_LISTING_MEDIA_ITEMS} ta media qo'shish mumkin`,
    }),
  })
  .transform((data): CreateListingData => {
    const breed = data.breed.trim();
    const district = data.district.trim();
    const ageMonths = data.ageMonths.trim();
    const weightKg = parseDecimalInput(data.weightKg);

    return createListingSchema.parse({
      title: data.title.trim(),
      description: data.description.trim(),
      category: data.category,
      ...(breed === '' ? {} : { breed }),
      ...(data.sex === '' ? {} : { sex: data.sex }),
      ...(ageMonths === '' ? {} : { ageMonths: Number(ageMonths) }),
      headCount: Number(data.headCount.trim()),
      ...(weightKg === null ? {} : { weightKg }),
      price: parseDecimalInput(data.price) ?? 0,
      negotiable: data.negotiable,
      region: data.region.trim(),
      ...(district === '' ? {} : { district }),
      ...(data.media.length === 0
        ? {}
        : {
            media: data.media.map((item) => ({ type: item.type, url: item.url.trim() })),
          }),
    });
  });

export type CreateListingFormValues = z.input<typeof createListingFormSchema>;
export type CreateListingFormOutput = z.output<typeof createListingFormSchema>;

export const CREATE_LISTING_DEFAULT_VALUES: CreateListingFormValues = {
  title: '',
  category: '',
  description: '',
  breed: '',
  sex: '',
  ageMonths: '',
  headCount: '1',
  weightKg: '',
  price: '',
  negotiable: false,
  region: '',
  district: '',
  media: [],
};

/**
 * Report form schema with Uzbek messages, transformed into `CreateReportData`
 * and verified with the shared `createReportSchema`.
 */
export const reportFormSchema = z
  .object({
    reason: z.union([z.literal(''), z.enum(REPORT_REASONS)]),
    details: z.string().superRefine((raw, ctx) => {
      const value = raw.trim();
      if (value !== '' && value.length < 3) {
        ctx.addIssue({
          code: 'custom',
          message: "Qo'shimcha ma'lumot kamida 3 ta belgidan iborat bo'lishi kerak",
        });
      } else if (value.length > 1_000) {
        ctx.addIssue({
          code: 'custom',
          message: "Qo'shimcha ma'lumot 1000 ta belgidan oshmasligi kerak",
        });
      }
    }),
  })
  .superRefine((data, ctx) => {
    if (data.reason === '') {
      ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Shikoyat sababini tanlang' });
    }
  })
  .transform((data): CreateReportData => {
    const details = data.details.trim();
    return createReportSchema.parse({
      reason: data.reason,
      ...(details === '' ? {} : { details }),
    });
  });

export type ReportFormValues = z.input<typeof reportFormSchema>;
export type ReportFormOutput = z.output<typeof reportFormSchema>;

export const REPORT_FORM_DEFAULT_VALUES: ReportFormValues = {
  reason: '',
  details: '',
};

/**
 * Moderator rejection form schema: validates the Uzbek reason and transforms
 * it into a shared `REJECT` moderation decision.
 */
export const rejectModerationFormSchema = z
  .object({
    rejectionReason: z.string().superRefine((raw, ctx) => {
      const value = raw.trim();
      if (value.length < 3) {
        ctx.addIssue({
          code: 'custom',
          message: 'Rad etish sababini kamida 3 ta belgi bilan yozing',
        });
      } else if (value.length > 500) {
        ctx.addIssue({
          code: 'custom',
          message: 'Rad etish sababi 500 ta belgidan oshmasligi kerak',
        });
      }
    }),
  })
  .transform((data): ModerationDecisionData =>
    moderationDecisionSchema.parse({
      decision: 'REJECT',
      rejectionReason: data.rejectionReason.trim(),
    }),
  );

export type RejectModerationFormValues = z.input<typeof rejectModerationFormSchema>;
export type RejectModerationFormOutput = z.output<typeof rejectModerationFormSchema>;

export const REJECT_MODERATION_DEFAULT_VALUES: RejectModerationFormValues = {
  rejectionReason: '',
};

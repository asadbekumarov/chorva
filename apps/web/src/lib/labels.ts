import type {
  AnimalSex,
  ListingCategory,
  ListingSort,
  ListingStatus,
  ReportReason,
  UserRole,
} from '@chorvabozor/shared';

export const CATEGORY_LABELS: Record<ListingCategory, string> = {
  CATTLE: 'Yirik shoxli hayvonlar',
  SHEEP_AND_GOATS: "Qo'y va echkilar",
  PIGS: "Cho'chqalar",
  POULTRY: 'Parrandalar',
  HORSES: 'Otlar',
  OTHER: 'Boshqa',
};

export const CATEGORY_SHORT_LABELS: Record<ListingCategory, string> = {
  CATTLE: 'Chorva',
  SHEEP_AND_GOATS: "Qo'y-echki",
  PIGS: "Cho'chqa",
  POULTRY: 'Parranda',
  HORSES: 'Ot',
  OTHER: 'Boshqa',
};

export const CATEGORY_EMOJI: Record<ListingCategory, string> = {
  CATTLE: '🐄',
  SHEEP_AND_GOATS: '🐑',
  PIGS: '🐖',
  POULTRY: '🐔',
  HORSES: '🐎',
  OTHER: '🐾',
};

export const SEX_LABELS: Record<AnimalSex, string> = {
  MALE: 'Erkak',
  FEMALE: "Urg'ochi",
  MIXED: 'Aralash',
  UNKNOWN: "Noma'lum",
};

export const STATUS_LABELS: Record<ListingStatus, string> = {
  PENDING_MODERATION: 'Moderatsiyada',
  ACTIVE: 'Faol',
  SOLD: 'Sotilgan',
  ARCHIVED: 'Arxivlangan',
  REJECTED: 'Rad etilgan',
};

export const SORT_LABELS: Record<ListingSort, string> = {
  newest: "Yangi e'lonlar",
  price_asc: 'Avval arzoni',
  price_desc: 'Avval qimmati',
};

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  FRAUD: 'Firibgarlik',
  SPAM: "Spam yoki takroriy e'lon",
  PROHIBITED_CONTENT: 'Taqiqlangan kontent',
  ANIMAL_WELFARE: 'Hayvonga shafqatsizlik',
  MISLEADING: "Chalg'ituvchi ma'lumot",
  OTHER: 'Boshqa sabab',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  USER: 'Foydalanuvchi',
  MODERATOR: 'Moderator',
  ADMIN: 'Admin',
};

/** Common administrative regions offered as suggestions and create-form options. */
export const REGION_OPTIONS = [
  'Toshkent',
  'Samarqand',
  'Buxoro',
  "Farg'ona",
  'Andijon',
  'Namangan',
  'Jizzax',
  'Sirdaryo',
  'Qashqadaryo',
  'Surxondaryo',
  'Navoiy',
  'Xorazm',
  "Qoraqalpog'iston",
] as const;

export const MODERATION_TABS: ReadonlyArray<{
  status: ListingStatus;
  label: string;
}> = [
  { status: 'PENDING_MODERATION', label: 'Kutilmoqda' },
  { status: 'REJECTED', label: 'Rad etilgan' },
  { status: 'ACTIVE', label: 'Faol' },
];

export const MY_LISTING_STATUS_TABS: ReadonlyArray<{
  status: ListingStatus | undefined;
  label: string;
}> = [
  { status: undefined, label: 'Barchasi' },
  { status: 'PENDING_MODERATION', label: 'Moderatsiyada' },
  { status: 'ACTIVE', label: 'Faol' },
  { status: 'SOLD', label: 'Sotilgan' },
  { status: 'REJECTED', label: 'Rad etilgan' },
  { status: 'ARCHIVED', label: 'Arxivlangan' },
];

export function categoryLabel(value: ListingCategory): string {
  return CATEGORY_LABELS[value];
}

export function categoryShortLabel(value: ListingCategory): string {
  return CATEGORY_SHORT_LABELS[value];
}

export function categoryEmoji(value: ListingCategory): string {
  return CATEGORY_EMOJI[value];
}

export function sexLabel(value: AnimalSex): string {
  return SEX_LABELS[value];
}

export function statusLabel(value: ListingStatus): string {
  return STATUS_LABELS[value];
}

export function sortLabel(value: ListingSort): string {
  return SORT_LABELS[value];
}

export function reportReasonLabel(value: ReportReason): string {
  return REPORT_REASON_LABELS[value];
}

export function roleLabel(value: UserRole): string {
  return ROLE_LABELS[value];
}

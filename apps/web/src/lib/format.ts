const numberFormatter = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
});

const UZ_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

/** `15000000` -> `15 000 000` (locale grouping, up to 2 fraction digits). */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/** `15000000` -> `15 000 000 so'm`. */
export function formatPrice(value: number): string {
  return `${formatNumber(value)} so'm`;
}

/** `36` -> `3 yil`, `8` -> `8 oy`, `30` -> `2 yil 6 oy`. */
export function formatAge(ageMonths: number | null): string | null {
  if (ageMonths === null) {
    return null;
  }
  if (ageMonths < 12) {
    return `${ageMonths} oy`;
  }
  const years = Math.floor(ageMonths / 12);
  const months = ageMonths % 12;
  return months === 0 ? `${years} yil` : `${years} yil ${months} oy`;
}

/** Human-readable date such as `26 dekabr 2026` (explicit months, independent of ICU data). */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const month = UZ_MONTHS[date.getMonth()] ?? '';
  return `${date.getDate()} ${month} ${date.getFullYear()}`.trim();
}

/** Initials for avatar circles: `('Ali', 'Valiyev')` -> `AV`. */
export function initials(firstName: string, lastName?: string | null): string {
  const first = firstName.trim().charAt(0);
  const last = (lastName ?? '').trim().charAt(0);
  return `${first}${last}`.toUpperCase() || '?';
}

/** Compacts large price figures for preset buttons: `5000000` -> `5 mln`. */
export function formatCompactPrice(value: number): string {
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)} mln`;
  }
  if (value >= 1_000) {
    const thousands = value / 1_000;
    return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)} ming`;
  }
  return String(value);
}

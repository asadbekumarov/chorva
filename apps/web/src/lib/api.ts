import type {
  AnimalSex,
  CreateListingData,
  CreateReportInput,
  ListingCategory,
  ListingMediaType,
  ListingSort,
  ListingStatus,
  ModerationDecisionInput,
  ReportReason,
  ReportStatus,
  TelegramAuthData,
  TransitionListingData,
  UserRole,
} from '@chorvabozor/shared';

/** Base URL of the API origin. Empty means same-origin (`/api/*`, proxied by Vite in dev). */
export const API_BASE_URL = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '');

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INVALID_TRANSITION'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: unknown;

  constructor(status: number, code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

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

export interface ListingPage {
  items: ListingDto[];
  nextCursor: string | null;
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

export interface TelegramAuthResult {
  token: string;
  tokenType: 'Bearer';
  expiresAt: string;
  user: UserDto;
}

export interface ListingQuery {
  q?: string | undefined;
  search?: string | undefined;
  category?: ListingCategory | undefined;
  status?: ListingStatus | undefined;
  sex?: AnimalSex | undefined;
  region?: string | undefined;
  district?: string | undefined;
  sellerId?: string | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  minAgeMonths?: number | undefined;
  maxAgeMonths?: number | undefined;
  sort?: ListingSort | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  token?: string | undefined;
  body?: unknown;
}

function buildQuery(params: object): string {
  const search = new URLSearchParams();

  for (const [key, raw] of Object.entries(params)) {
    if (raw === undefined || raw === null) {
      continue;
    }
    const value = typeof raw === 'string' ? raw.trim() : String(raw);
    if (value === '') {
      continue;
    }
    search.set(key, value);
  }

  const query = search.toString();
  return query === '' ? '' : `?${query}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseErrorEnvelope(payload: unknown): {
  code: ApiErrorCode;
  message: string;
  details?: unknown;
} | null {
  if (!isRecord(payload) || !isRecord(payload.error)) {
    return null;
  }

  const { code, message, details } = payload.error;
  if (typeof message !== 'string') {
    return null;
  }

  return {
    code: typeof code === 'string' ? (code as ApiErrorCode) : 'UNKNOWN',
    message,
    ...(details === undefined ? {} : { details }),
  };
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.token !== undefined && options.token !== '') {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      ...(body === undefined ? {} : { body }),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Server bilan aloqa o‘rnatilmadi');
  }

  let payload: unknown = null;
  try {
    const text = await response.text();
    if (text !== '') {
      payload = JSON.parse(text) as unknown;
    }
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const envelope = parseErrorEnvelope(payload);
    throw new ApiError(
      response.status,
      envelope?.code ?? 'UNKNOWN',
      envelope?.message ?? `So‘rov muvaffaqiyatsiz tugadi (HTTP ${response.status})`,
      envelope?.details,
    );
  }

  if (payload === null) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'Serverdan bo‘sh javob keldi');
  }

  return payload as T;
}

export const api = {
  authTelegram(initData: string): Promise<TelegramAuthResult> {
    const body: TelegramAuthData = { initData };
    return request<TelegramAuthResult>('/api/auth/telegram', { method: 'POST', body });
  },

  listListings(query: ListingQuery = {}): Promise<ListingPage> {
    return request<ListingPage>(`/api/listings${buildQuery(query)}`);
  },

  getListing(listingId: string): Promise<ListingDto> {
    return request<ListingDto>(`/api/listings/${encodeURIComponent(listingId)}`);
  },

  createListing(token: string, data: CreateListingData): Promise<ListingDto> {
    return request<ListingDto>('/api/listings', { method: 'POST', token, body: data });
  },

  listMyListings(token: string, query: ListingQuery = {}): Promise<ListingPage> {
    return request<ListingPage>(`/api/listings/mine${buildQuery(query)}`, { token });
  },

  transitionListing(
    token: string,
    listingId: string,
    data: TransitionListingData,
  ): Promise<ListingDto> {
    return request<ListingDto>(`/api/listings/${encodeURIComponent(listingId)}/status`, {
      method: 'PATCH',
      token,
      body: data,
    });
  },

  createReport(token: string, listingId: string, data: CreateReportInput): Promise<ReportDto> {
    return request<ReportDto>(`/api/listings/${encodeURIComponent(listingId)}/reports`, {
      method: 'POST',
      token,
      body: data,
    });
  },

  listModerationListings(token: string, query: ListingQuery = {}): Promise<ListingPage> {
    return request<ListingPage>(`/api/moderation/listings${buildQuery(query)}`, { token });
  },

  decideModeration(
    token: string,
    listingId: string,
    data: ModerationDecisionInput,
  ): Promise<ListingDto> {
    return request<ListingDto>(
      `/api/moderation/listings/${encodeURIComponent(listingId)}/decision`,
      { method: 'POST', token, body: data },
    );
  },
};

let pendingTelegramLogin: { initData: string; promise: Promise<TelegramAuthResult> } | null = null;

/**
 * Deduplicates concurrent logins for the same initData (React StrictMode mounts
 * effects twice in development).
 */
export function loginWithTelegram(initData: string): Promise<TelegramAuthResult> {
  if (pendingTelegramLogin?.initData === initData) {
    return pendingTelegramLogin.promise;
  }

  const promise = api.authTelegram(initData).finally(() => {
    if (pendingTelegramLogin?.initData === initData) {
      pendingTelegramLogin = null;
    }
  });
  pendingTelegramLogin = { initData, promise };
  return promise;
}

/** Turns any thrown value into an Uzbek, user-facing message. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'INVALID_TRANSITION':
        return "E'lon holati o'zgargan. Ro'yxatni yangilab, qayta urinib ko'ring.";
      case 'CONFLICT':
        return "Amal bajarilmadi: ma'lumot allaqachon mavjud yoki holati o'zgargan.";
      default:
        break;
    }

    if (error.code === 'NETWORK_ERROR') {
      return "Server bilan aloqa o'rnatilmadi. Internet aloqasini tekshirib, qayta urinib ko'ring.";
    }

    switch (error.status) {
      case 400:
        return "Kiritilgan ma'lumotlar noto'g'ri. Maydonlarni tekshirib, qayta urinib ko'ring.";
      case 401:
        return 'Avtorizatsiya talab qilinadi. Iltimos, Telegram orqali qayta kiring.';
      case 403:
        return "Sizda bu amalni bajarish uchun ruxsat yo'q.";
      case 404:
        return "So'ralgan ma'lumot topilmadi.";
      case 409:
        return "Amal bajarilmadi: ma'lumot allaqachon mavjud yoki holati o'zgargan.";
      case 503:
        return "Xizmat vaqtincha mavjud emas. Birozdan so'ng qayta urinib ko'ring.";
      default:
        return "Serverda xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.";
    }
  }

  return "Kutilmagan xatolik yuz berdi. Qayta urinib ko'ring.";
}

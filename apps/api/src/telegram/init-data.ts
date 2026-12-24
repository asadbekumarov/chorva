import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

/**
 * Telegram Mini App initData verification helper (Phase 1).
 *
 * This is a pure, dependency-light helper. It is intentionally NOT wired into
 * Fastify hooks or routes yet; authentication middleware will consume it when
 * user-scoped endpoints are introduced.
 *
 * Algorithm (Telegram Bot API — validating data received via the Mini App):
 *   secret_key        = HMAC_SHA256(key = "WebAppData", data = bot_token)
 *   data_check_string = all received fields except "hash", sorted by key,
 *                       formatted as "key=value" and joined with "\n"
 *   expected_hash     = hex(HMAC_SHA256(key = secret_key, data = data_check_string))
 *
 * The newer "signature" field stays in the data-check-string for bot-side HMAC
 * validation; it is only excluded from Telegram's separate Ed25519 flow.
 */

export const DEFAULT_INIT_DATA_MAX_AGE_SECONDS = 60 * 60;
const MAX_FUTURE_CLOCK_SKEW_SECONDS = 60;
const HEX_SHA256_PATTERN = /^[0-9a-f]{64}$/i;

const telegramWebAppUserSchema = z.object({
  id: z.number().int().positive(),
  first_name: z.string().min(1),
  last_name: z.string().optional(),
  username: z.string().optional(),
  language_code: z.string().optional(),
  is_premium: z.boolean().optional(),
  allows_write_to_pm: z.boolean().optional(),
  photo_url: z.string().optional(),
});

export type TelegramWebAppUser = z.infer<typeof telegramWebAppUserSchema>;

export type TelegramInitDataFailureReason =
  'missing_hash' | 'invalid_signature' | 'invalid_auth_date' | 'expired' | 'invalid_payload';

export interface VerifiedTelegramInitData {
  authDate: number;
  queryId: string | null;
  startParam: string | null;
  user: TelegramWebAppUser | null;
}

export type TelegramInitDataVerificationResult =
  | { valid: true; data: VerifiedTelegramInitData }
  | { valid: false; reason: TelegramInitDataFailureReason };

export interface VerifyTelegramInitDataInput {
  /** Raw `Telegram.WebApp.initData` query string received from the client. */
  initData: string;
  /** Bot token from @BotFather. */
  botToken: string;
  /** Maximum accepted age of `auth_date` in seconds. Use 0 to disable expiry. */
  maxAgeSeconds?: number;
  /** Injectable clock (Unix seconds) for tests. Defaults to the current time. */
  nowSeconds?: number;
}

function buildDataCheckString(params: URLSearchParams): string {
  return [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .sort(([leftKey], [rightKey]) => (leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
}

export function verifyTelegramInitData({
  initData,
  botToken,
  maxAgeSeconds = DEFAULT_INIT_DATA_MAX_AGE_SECONDS,
  nowSeconds = Math.floor(Date.now() / 1000),
}: VerifyTelegramInitDataInput): TelegramInitDataVerificationResult {
  if (!Number.isFinite(maxAgeSeconds) || maxAgeSeconds < 0) {
    throw new RangeError('maxAgeSeconds must be a non-negative finite number');
  }

  const params = new URLSearchParams(initData);
  const receivedHash = params.get('hash');

  if (!receivedHash) {
    return { valid: false, reason: 'missing_hash' };
  }

  if (!HEX_SHA256_PATTERN.test(receivedHash)) {
    return { valid: false, reason: 'invalid_signature' };
  }

  const dataCheckString = buildDataCheckString(params);
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expectedHash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const receivedBuffer = Buffer.from(receivedHash, 'hex');
  const expectedBuffer = Buffer.from(expectedHash, 'hex');

  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    return { valid: false, reason: 'invalid_signature' };
  }

  const authDateRaw = params.get('auth_date');
  if (authDateRaw === null || !/^\d+$/.test(authDateRaw)) {
    return { valid: false, reason: 'invalid_auth_date' };
  }

  const authDate = Number(authDateRaw);
  if (!Number.isSafeInteger(authDate) || authDate <= 0) {
    return { valid: false, reason: 'invalid_auth_date' };
  }

  if (authDate > nowSeconds + MAX_FUTURE_CLOCK_SKEW_SECONDS) {
    return { valid: false, reason: 'invalid_auth_date' };
  }

  if (maxAgeSeconds > 0 && nowSeconds - authDate > maxAgeSeconds) {
    return { valid: false, reason: 'expired' };
  }

  let user: TelegramWebAppUser | null = null;
  const rawUser = params.get('user');

  if (rawUser !== null) {
    let parsedUser: unknown;

    try {
      parsedUser = JSON.parse(rawUser) as unknown;
    } catch {
      return { valid: false, reason: 'invalid_payload' };
    }

    const userResult = telegramWebAppUserSchema.safeParse(parsedUser);
    if (!userResult.success) {
      return { valid: false, reason: 'invalid_payload' };
    }

    user = userResult.data;
  }

  return {
    valid: true,
    data: {
      authDate,
      queryId: params.get('query_id'),
      startParam: params.get('start_param'),
      user,
    },
  };
}

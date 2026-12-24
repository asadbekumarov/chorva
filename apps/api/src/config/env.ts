import { z } from 'zod';

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

export const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
export const MIN_SESSION_SECRET_LENGTH = 32;
export const DEV_SESSION_SECRET = 'chorvabozor-dev-only-session-secret-change-me';
export const DEV_WEB_APP_URL = 'https://localhost:5173';

const emptyStringToUndefined = (value: unknown): unknown => {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

const databaseUrlSchema = z
  .string()
  .trim()
  .min(1, 'DATABASE_URL is required')
  .refine(
    (value) => /^postgres(?:ql)?:\/\//.test(value),
    'DATABASE_URL must start with postgresql:// or postgres://',
  );

const optionalBotTokenSchema = z.preprocess(
  emptyStringToUndefined,
  z
    .string()
    .regex(/^\d+:[A-Za-z0-9_-]+$/, 'TELEGRAM_BOT_TOKEN must look like "<bot_id>:<secret>"')
    .optional(),
);

const optionalSessionSecretSchema = z.preprocess(
  emptyStringToUndefined,
  z
    .string()
    .min(
      MIN_SESSION_SECRET_LENGTH,
      `SESSION_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters`,
    )
    .optional(),
);

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const optionalWebAppUrlSchema = z.preprocess(
  emptyStringToUndefined,
  z
    .string()
    .max(2_048, 'WEB_APP_URL is too long')
    .refine(isHttpsUrl, 'WEB_APP_URL must be a valid https:// URL')
    .optional(),
);

const telegramIdListSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') {
      return value;
    }

    return value
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
  },
  z
    .array(z.string().regex(/^[1-9]\d{0,18}$/, 'Telegram IDs must be positive integers'))
    .max(1_000)
    .default([]),
);

const sessionTtlSecondsSchema = z.preprocess(
  emptyStringToUndefined,
  z.coerce
    .number()
    .int()
    .min(300, 'SESSION_TTL_SECONDS must be at least 300 seconds')
    .max(31_536_000, 'SESSION_TTL_SECONDS must be at most one year')
    .default(DEFAULT_SESSION_TTL_SECONDS),
);

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().trim().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    DATABASE_URL: databaseUrlSchema,
    TELEGRAM_BOT_TOKEN: optionalBotTokenSchema,
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    SESSION_SECRET: optionalSessionSecretSchema,
    SESSION_TTL_SECONDS: sessionTtlSecondsSchema,
    WEB_APP_URL: optionalWebAppUrlSchema,
    ADMIN_TELEGRAM_IDS: telegramIdListSchema,
    MODERATOR_TELEGRAM_IDS: telegramIdListSchema,
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== 'production') {
      return;
    }

    if (value.TELEGRAM_BOT_TOKEN === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['TELEGRAM_BOT_TOKEN'],
        message: 'TELEGRAM_BOT_TOKEN is required in production',
      });
    }

    if (value.SESSION_SECRET === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['SESSION_SECRET'],
        message: 'SESSION_SECRET is required in production',
      });
    }

    if (value.WEB_APP_URL === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_APP_URL'],
        message: 'WEB_APP_URL is required in production',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

/** Signing secret: explicit SESSION_SECRET, or an insecure development fallback. */
export function resolveSessionSecret(env: Pick<AppEnv, 'SESSION_SECRET'>): string {
  return env.SESSION_SECRET ?? DEV_SESSION_SECRET;
}

/** Mini App URL used by bot buttons: explicit WEB_APP_URL, or a development fallback. */
export function resolveWebAppUrl(env: Pick<AppEnv, 'WEB_APP_URL'>): string {
  return env.WEB_APP_URL ?? DEV_WEB_APP_URL;
}

export class EnvValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(
      `Invalid environment configuration:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`,
    );
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

/**
 * Validates environment variables and returns a typed config object.
 * Throws EnvValidationError with every offending variable listed.
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const issues = result.error.issues.map(
      (issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`,
    );
    throw new EnvValidationError(issues);
  }

  return result.data;
}

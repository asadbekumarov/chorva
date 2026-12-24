import { UserRole, type TelegramAuthData } from '@chorvabozor/shared';
import type { PrismaClient, User } from '@prisma/client';

import { resolveSessionSecret, type AppEnv } from '../../config/env.js';
import { serviceUnavailable, unauthorized } from '../../lib/errors.js';
import { serializeUser, type UserDto } from '../../lib/serializers.js';
import { signSessionToken } from '../../lib/session-token.js';
import { verifyTelegramInitData, type TelegramWebAppUser } from '../../telegram/init-data.js';

export interface TelegramAuthResult {
  token: string;
  tokenType: 'Bearer';
  expiresAt: string;
  user: UserDto;
}

export interface TelegramAuthDeps {
  prisma: PrismaClient;
  env: AppEnv;
  /** Injectable clock (Unix seconds) for tests. */
  nowSeconds?: number;
}

function resolveConfiguredRole(
  telegramId: string,
  env: Pick<AppEnv, 'ADMIN_TELEGRAM_IDS' | 'MODERATOR_TELEGRAM_IDS'>,
): UserRole | null {
  if (env.ADMIN_TELEGRAM_IDS.includes(telegramId)) {
    return UserRole.ADMIN;
  }
  if (env.MODERATOR_TELEGRAM_IDS.includes(telegramId)) {
    return UserRole.MODERATOR;
  }
  return null;
}

function buildProfile(telegramUser: TelegramWebAppUser) {
  return {
    username: telegramUser.username ?? null,
    firstName: telegramUser.first_name,
    lastName: telegramUser.last_name ?? null,
    languageCode: telegramUser.language_code ?? null,
  };
}

async function upsertTelegramUser(
  prisma: PrismaClient,
  telegramUser: TelegramWebAppUser,
  env: AppEnv,
): Promise<User> {
  const telegramId = BigInt(telegramUser.id);
  const configuredRole = resolveConfiguredRole(telegramUser.id.toString(), env);
  const profile = buildProfile(telegramUser);

  return prisma.user.upsert({
    where: { telegramId },
    create: {
      telegramId,
      ...profile,
      role: configuredRole ?? UserRole.USER,
    },
    // Env-configured staff are promoted on login. Database roles are kept for
    // everyone else (never silently demoted by logging in).
    update: {
      ...profile,
      ...(configuredRole === null ? {} : { role: configuredRole }),
    },
  });
}

/**
 * Verifies Telegram Mini App initData, upserts the user by Telegram id and
 * issues a stateless signed session token.
 */
export async function authenticateWithTelegram(
  { prisma, env, nowSeconds }: TelegramAuthDeps,
  data: TelegramAuthData,
): Promise<TelegramAuthResult> {
  if (env.TELEGRAM_BOT_TOKEN === undefined) {
    throw serviceUnavailable(
      'Telegram authentication is not configured: TELEGRAM_BOT_TOKEN is missing',
    );
  }

  const verification = verifyTelegramInitData({
    initData: data.initData,
    botToken: env.TELEGRAM_BOT_TOKEN,
    ...(nowSeconds === undefined ? {} : { nowSeconds }),
  });

  if (!verification.valid) {
    throw unauthorized('Telegram initData verification failed', {
      reason: verification.reason,
    });
  }

  if (verification.data.user === null) {
    throw unauthorized('Telegram initData does not include a user');
  }

  const user = await upsertTelegramUser(prisma, verification.data.user, env);
  const issuedAtSeconds = nowSeconds ?? Math.floor(Date.now() / 1_000);
  const signed = signSessionToken({
    userId: user.id,
    secret: resolveSessionSecret(env),
    ttlSeconds: env.SESSION_TTL_SECONDS,
    nowSeconds: issuedAtSeconds,
  });

  return {
    token: signed.token,
    tokenType: 'Bearer',
    expiresAt: signed.expiresAt,
    user: serializeUser(user),
  };
}

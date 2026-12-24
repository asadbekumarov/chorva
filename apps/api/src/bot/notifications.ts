import { UserRole, type ListingCategory } from '@chorvabozor/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyBaseLogger } from 'fastify';
import { InlineKeyboard, type Bot } from 'grammy';

import type { AppEnv } from '../config/env.js';

/** Listing fields needed to render a moderator notification. */
export interface PendingListingNotification {
  id: string;
  title: string;
  category: ListingCategory;
  price: number;
  region: string;
  district: string | null;
  headCount: number;
  seller: {
    firstName: string;
    lastName: string | null;
    username: string | null;
  };
  createdAt: string;
}

/**
 * Outbound moderation notifications. Services depend on this interface so the
 * bot can be omitted in development/tests without changing business logic.
 */
export interface ModerationNotifier {
  notifyListingPendingModeration(listing: PendingListingNotification): Promise<void>;
}

export interface ModerationNotificationContent {
  text: string;
  replyMarkup: InlineKeyboard;
}

const priceFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function formatSeller(seller: PendingListingNotification['seller']): string {
  const fullName = [seller.firstName, seller.lastName].filter(Boolean).join(' ');
  return seller.username === null ? fullName : `${fullName} (@${seller.username})`;
}

function buildModerationWebAppUrl(webAppUrl: string, listingId: string): string {
  const url = new URL(webAppUrl);
  url.searchParams.set('moderation', listingId);
  return url.toString();
}

/** Builds the text and inline keyboard for a pending-moderation alert. */
export function buildModerationNotification(
  listing: PendingListingNotification,
  webAppUrl: string,
): ModerationNotificationContent {
  const location =
    listing.district === null ? listing.region : `${listing.region}, ${listing.district}`;
  const text = [
    'New listing awaiting moderation',
    '',
    `Title: ${listing.title}`,
    `Category: ${listing.category}`,
    `Price: ${priceFormatter.format(listing.price)} UZS`,
    `Head count: ${listing.headCount}`,
    `Location: ${location}`,
    `Seller: ${formatSeller(listing.seller)}`,
    `Listing ID: ${listing.id}`,
  ].join('\n');

  const replyMarkup = new InlineKeyboard().webApp(
    'Review in Mini App',
    buildModerationWebAppUrl(webAppUrl, listing.id),
  );

  return { text, replyMarkup };
}

/**
 * Resolves moderator chat ids from env allow-lists (admins + moderators) and
 * from users whose database role is MODERATOR or ADMIN. Returns sorted,
 * de-duplicated Telegram ids as decimal strings.
 */
export function createModeratorRecipientResolver({
  prisma,
  env,
}: {
  prisma: PrismaClient;
  env: Pick<AppEnv, 'ADMIN_TELEGRAM_IDS' | 'MODERATOR_TELEGRAM_IDS'>;
}): () => Promise<string[]> {
  return async () => {
    const recipientIds = new Set<string>([
      ...env.ADMIN_TELEGRAM_IDS,
      ...env.MODERATOR_TELEGRAM_IDS,
    ]);

    const staff = await prisma.user.findMany({
      where: { role: { in: [UserRole.MODERATOR, UserRole.ADMIN] } },
      select: { telegramId: true },
    });

    for (const user of staff) {
      recipientIds.add(user.telegramId.toString());
    }

    return [...recipientIds].sort();
  };
}

export const MODERATION_NOTIFICATION_TIMEOUT_MS = 10_000;

async function sendModerationMessage(
  bot: Bot,
  chatId: string,
  text: string,
  replyMarkup: InlineKeyboard,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Telegram sendMessage timed out'));
    }, MODERATION_NOTIFICATION_TIMEOUT_MS);
  });

  const send = bot.api.sendMessage(chatId, text, { reply_markup: replyMarkup });
  // Mark as handled so a late failure cannot surface as an unhandled rejection
  // when the timeout wins the race.
  send.catch(() => undefined);

  try {
    await Promise.race([send, timeout]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export interface TelegramModerationNotifierOptions {
  bot: Bot;
  webAppUrl: string;
  resolveRecipientTelegramIds: () => Promise<readonly string[]> | readonly string[];
  logger?: Pick<FastifyBaseLogger, 'warn' | 'error'>;
}

/**
 * Sends pending-moderation alerts directly through the Bot API. Individual
 * delivery failures are logged and do not prevent delivery to other
 * moderators; recipient resolution failures are thrown to the caller.
 */
export class TelegramModerationNotifier implements ModerationNotifier {
  private readonly bot: Bot;
  private readonly webAppUrl: string;
  private readonly resolveRecipientTelegramIds: () =>
    Promise<readonly string[]> | readonly string[];
  private readonly logger: Pick<FastifyBaseLogger, 'warn' | 'error'> | undefined;

  constructor(options: TelegramModerationNotifierOptions) {
    this.bot = options.bot;
    this.webAppUrl = options.webAppUrl;
    this.resolveRecipientTelegramIds = options.resolveRecipientTelegramIds;
    this.logger = options.logger;
  }

  async notifyListingPendingModeration(listing: PendingListingNotification): Promise<void> {
    const recipients = await this.resolveRecipientTelegramIds();

    if (recipients.length === 0) {
      this.logger?.warn(
        { listingId: listing.id },
        'No Telegram moderator recipients configured; skipping moderation notification',
      );
      return;
    }

    const { text, replyMarkup } = buildModerationNotification(listing, this.webAppUrl);
    const results = await Promise.allSettled(
      recipients.map((chatId) => sendModerationMessage(this.bot, chatId, text, replyMarkup)),
    );

    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger?.warn(
          {
            err: result.reason,
            chatId: recipients[index],
            listingId: listing.id,
          },
          'Failed to send moderation notification to Telegram recipient',
        );
      }
    });
  }
}

/**
 * Best-effort notification wrapper for request handlers: notification errors
 * are logged and never fail the listing mutation that triggered them. Delivery
 * runs in the background so a slow or unavailable Telegram API never delays
 * the HTTP response.
 */
export function notifyListingPendingModerationSafely({
  notifier,
  listing,
  log,
}: {
  notifier: ModerationNotifier | null;
  listing: PendingListingNotification;
  log: Pick<FastifyBaseLogger, 'error'>;
}): void {
  if (notifier === null) {
    return;
  }

  const logFailure = (error: unknown): void => {
    log.error(
      { err: error, listingId: listing.id },
      'Failed to notify moderators about a listing pending moderation',
    );
  };

  try {
    void notifier.notifyListingPendingModeration(listing).catch(logFailure);
  } catch (error) {
    logFailure(error);
  }
}

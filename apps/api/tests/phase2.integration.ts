import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import type { Prisma, PrismaClient } from '@prisma/client';
import { config as loadDotenv } from 'dotenv';
import type { FastifyInstance } from 'fastify';

import { buildApp } from '../src/app.js';
import type { ModerationNotifier } from '../src/bot/notifications.js';
import { parseEnv } from '../src/config/env.js';
import { createPrismaClient } from '../src/db/prisma.js';
import type { ApiErrorCode, ApiErrorResponse } from '../src/lib/errors.js';
import type { ListingDto, ReportDto } from '../src/lib/serializers.js';
import type { TelegramAuthResult } from '../src/modules/auth/auth.service.js';

/**
 * Phase 2 end-to-end integration suite against a REAL PostgreSQL database
 * (no fake Prisma). Every row it creates uses a unique run tag / Telegram id
 * block and is removed in the `after` hook, including when tests fail.
 *
 * Prerequisites:
 *   - DATABASE_URL in apps/api/.env points at PostgreSQL
 *   - `pnpm db:deploy` has applied the migrations
 *
 * Run with: `pnpm --filter @chorvabozor/api test:integration`
 */

loadDotenv({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const TEST_BOT_TOKEN = '123456:INTEGRATION_TEST_TOKEN_abcdef';
const TEST_SESSION_SECRET = 'chorvabozor-integration-test-session-secret-0123456789';
const TEST_WEB_APP_URL = 'https://app.example.test/mini-app';

const runTag = randomUUID().replaceAll('-', '').slice(0, 10);
const titlePrefix = `IT ${runTag}`;
const titleFor = (suffix: string): string => `${titlePrefix} ${suffix}`;
const tokenFor = (key: string): string => `tok-${runTag}-${key}`;
const usernameFor = (role: string): string => `it_${runTag}_${role}`;

// Four unique positive Telegram ids in a 15-digit block below
// Number.MAX_SAFE_INTEGER. Timestamp + random keeps concurrent runs apart.
const telegramBase =
  800_000_000_000n + BigInt(Date.now()) * 100n + BigInt(Math.floor(Math.random() * 100));
const TELEGRAM_IDS = {
  seller: (telegramBase + 1n).toString(),
  other: (telegramBase + 2n).toString(),
  moderator: (telegramBase + 3n).toString(),
  admin: (telegramBase + 4n).toString(),
} as const;

type TelegramUserPayload = {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
};

const telegramUsers = {
  seller: {
    id: Number(TELEGRAM_IDS.seller),
    first_name: 'Integration',
    last_name: 'Seller',
    username: usernameFor('seller'),
    language_code: 'uz',
  },
  other: {
    id: Number(TELEGRAM_IDS.other),
    first_name: 'Integration',
    last_name: 'Other',
    username: usernameFor('other'),
    language_code: 'uz',
  },
  moderator: {
    id: Number(TELEGRAM_IDS.moderator),
    first_name: 'Integration',
    last_name: 'Moderator',
    username: usernameFor('moderator'),
    language_code: 'uz',
  },
  admin: {
    id: Number(TELEGRAM_IDS.admin),
    first_name: 'Integration',
    last_name: 'Admin',
    username: usernameFor('admin'),
    language_code: 'uz',
  },
} satisfies Record<string, TelegramUserPayload>;

const SELLER_UPDATED_LAST_NAME = 'Seller Updated';

function signInitData(user: TelegramUserPayload): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(Math.floor(Date.now() / 1_000)));
  params.set('query_id', `AAE-${runTag}`);
  params.set('user', JSON.stringify(user));

  const dataCheckString = [...params.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(TEST_BOT_TOKEN).digest();
  const hash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

interface CallOptions {
  token?: string;
  payload?: unknown;
  rawBody?: string;
}

interface CallResult<T> {
  status: number;
  body: T;
}

interface ListingPageResponse {
  items: ListingDto[];
  nextCursor: string | null;
}

interface Counts {
  users: number;
  listings: number;
  listingMedia: number;
  reports: number;
}

let app: FastifyInstance | undefined;
let prismaClient: PrismaClient | undefined;
let baselineCounts: Counts | undefined;

const notifications: Parameters<ModerationNotifier['notifyListingPendingModeration']>[0][] = [];
const trackedUserIds = new Set<string>();
const trackedListingIds = new Set<string>();

const state = {
  sellerToken: '',
  otherToken: '',
  moderatorToken: '',
  adminToken: '',
  sellerId: '',
  otherId: '',
  moderatorId: '',
  adminId: '',
};

const listingIds = {
  pending: '',
  qochqor: '',
  tovuq: '',
  ot: '',
  chochqa: '',
  qoraQoy: '',
  rejectedReason: '',
  rejectedAlias: '',
  lifecycle: '',
};

function db(): PrismaClient {
  if (prismaClient === undefined) {
    throw new Error('Prisma client is not initialized');
  }
  return prismaClient;
}

async function call<T = unknown>(
  method: 'GET' | 'POST' | 'PATCH',
  url: string,
  options: CallOptions = {},
): Promise<CallResult<T>> {
  const currentApp = app;
  if (currentApp === undefined) {
    throw new Error('Fastify app is not initialized');
  }

  const headers: Record<string, string> = {};
  if (options.token !== undefined) {
    headers.authorization = `Bearer ${options.token}`;
  }
  let payload: string | undefined;
  if (options.rawBody !== undefined) {
    payload = options.rawBody;
    headers['content-type'] = 'application/json';
  } else if (options.payload !== undefined) {
    payload = JSON.stringify(options.payload);
    headers['content-type'] = 'application/json';
  }

  const response = await currentApp.inject({
    method,
    url,
    headers,
    ...(payload === undefined ? {} : { payload }),
  });

  let body: unknown;
  try {
    body = response.json();
  } catch {
    body = response.body;
  }

  return { status: response.statusCode, body: body as T };
}

function expectStatus<T>(result: CallResult<T>, expected: number, context: string): T {
  assert.equal(
    result.status,
    expected,
    `${context}: expected HTTP ${expected}, got ${result.status} ${JSON.stringify(result.body)}`,
  );
  return result.body;
}

function expectError(
  result: CallResult<unknown>,
  expectedStatus: number,
  expectedCode: ApiErrorCode,
  context: string,
): void {
  const body = expectStatus(result, expectedStatus, context);
  assert.ok(typeof body === 'object' && body !== null && 'error' in body, `${context}: error body`);
  const error = (body as ApiErrorResponse).error;
  assert.equal(error.code, expectedCode, `${context}: unexpected error code`);
  assert.equal(typeof error.message, 'string', `${context}: missing error message`);
}

function listingQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      search.set(key, String(value));
    }
  }
  return search.toString();
}

async function countAll(client: PrismaClient): Promise<Counts> {
  const [users, listings, listingMedia, reports] = await Promise.all([
    client.user.count(),
    client.listing.count(),
    client.listingMedia.count(),
    client.report.count(),
  ]);
  return { users, listings, listingMedia, reports };
}

async function cleanupTestRows(client: PrismaClient): Promise<{
  deleted: Counts;
  remaining: Counts;
}> {
  const telegramIds = Object.values(TELEGRAM_IDS).map((id) => BigInt(id));
  const usersByTelegramId = await client.user.findMany({
    where: { telegramId: { in: telegramIds } },
    select: { id: true },
  });
  const userIds = [...new Set([...trackedUserIds, ...usersByTelegramId.map((user) => user.id)])];

  const listings = await client.listing.findMany({
    where: {
      OR: [
        { id: { in: [...trackedListingIds] } },
        { title: { startsWith: titlePrefix } },
        { sellerId: { in: userIds } },
      ],
    },
    select: { id: true },
  });
  const listingIdsToDelete = [
    ...new Set([...trackedListingIds, ...listings.map((listing) => listing.id)]),
  ];

  const deletedReports = await client.report.deleteMany({
    where: {
      OR: [{ listingId: { in: listingIdsToDelete } }, { reporterId: { in: userIds } }],
    },
  });
  const deletedMedia = await client.listingMedia.deleteMany({
    where: { listingId: { in: listingIdsToDelete } },
  });
  const deletedListings = await client.listing.deleteMany({
    where: { id: { in: listingIdsToDelete } },
  });
  const deletedUsers = await client.user.deleteMany({
    where: { id: { in: userIds } },
  });

  const [remainingUsers, remainingListings, remainingReports] = await Promise.all([
    client.user.count({ where: { telegramId: { in: telegramIds } } }),
    client.listing.count({
      where: {
        OR: [{ id: { in: listingIdsToDelete } }, { title: { startsWith: titlePrefix } }],
      },
    }),
    client.report.count({
      where: {
        OR: [{ listingId: { in: listingIdsToDelete } }, { reporterId: { in: userIds } }],
      },
    }),
  ]);

  return {
    deleted: {
      users: deletedUsers.count,
      listings: deletedListings.count,
      listingMedia: deletedMedia.count,
      reports: deletedReports.count,
    },
    remaining: {
      users: remainingUsers,
      listings: remainingListings,
      listingMedia: 0,
      reports: remainingReports,
    },
  };
}

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL must be configured in apps/api/.env');

  const env = parseEnv({
    ...process.env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    TELEGRAM_BOT_TOKEN: TEST_BOT_TOKEN,
    SESSION_SECRET: TEST_SESSION_SECRET,
    SESSION_TTL_SECONDS: '3600',
    WEB_APP_URL: TEST_WEB_APP_URL,
    ADMIN_TELEGRAM_IDS: TELEGRAM_IDS.admin,
    MODERATOR_TELEGRAM_IDS: TELEGRAM_IDS.moderator,
  });

  prismaClient = createPrismaClient();
  await prismaClient.$connect();

  const expectedDatabase = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));
  const databaseInfo = await prismaClient.$queryRaw<
    Array<{ database: string; schema: string; user: string; version: string }>
  >`SELECT current_database() AS database, current_schema() AS schema, current_user AS "user", version() AS version`;
  const info = databaseInfo[0];
  assert.ok(info, 'PostgreSQL did not return connection information');
  assert.equal(info.database, expectedDatabase, 'Connected to the wrong PostgreSQL database');
  assert.equal(info.schema, 'public', 'Expected the public schema');

  const migrations = await prismaClient.$queryRaw<Array<{ migration_name: string }>>`
    SELECT migration_name
    FROM "_prisma_migrations"
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
    ORDER BY finished_at
  `;
  assert.ok(
    migrations.some((row) => row.migration_name === '20261225000000_init'),
    'Initial migration 20261225000000_init is not applied',
  );

  baselineCounts = await countAll(prismaClient);
  console.log(
    `# PostgreSQL ${info.database} as ${info.user} schema=${info.schema} (${
      info.version.split(',')[0]
    }); migrations=${migrations.map((row) => row.migration_name).join(',')}; baseline=${JSON.stringify(
      baselineCounts,
    )}`,
  );

  const moderatorNotifier: ModerationNotifier = {
    notifyListingPendingModeration(listing) {
      notifications.push(listing);
      return Promise.resolve();
    },
  };

  app = buildApp({
    env,
    prisma: prismaClient,
    moderationNotifier: moderatorNotifier,
  });
  await app.ready();
});

after(async () => {
  const failures: unknown[] = [];

  if (prismaClient !== undefined && baselineCounts !== undefined) {
    try {
      const { deleted, remaining } = await cleanupTestRows(prismaClient);
      const afterCounts = await countAll(prismaClient);
      console.log(
        `# cleanup deleted=${JSON.stringify(deleted)} after=${JSON.stringify(
          afterCounts,
        )} remainingTestRows=${JSON.stringify(remaining)}`,
      );
      assert.deepEqual(afterCounts, baselineCounts, 'Row counts did not return to baseline');
      assert.equal(remaining.users, 0, 'Leftover test users');
      assert.equal(remaining.listings, 0, 'Leftover test listings');
      assert.equal(remaining.reports, 0, 'Leftover test reports');
      assert.equal(deleted.listings >= trackedListingIds.size, true, 'Expected tracked listings');
    } catch (error) {
      failures.push(error);
    }
  }

  if (app !== undefined) {
    try {
      await app.close();
    } catch (error) {
      failures.push(error);
    }
  }
  if (prismaClient !== undefined) {
    try {
      await prismaClient.$disconnect();
    } catch (error) {
      failures.push(error);
    }
  }

  if (failures.length > 0) {
    throw failures[0];
  }
});

describe('ChorvaBozor Phase 2 PostgreSQL integration', () => {
  test('database: real PostgreSQL connection, schema and migration are live', async () => {
    const rows = await db().$queryRaw<Array<{ one: number }>>`SELECT 1 AS one`;
    assert.equal(rows[0]?.one, 1);

    const tables = await db().$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `;
    const tableNames = tables.map((row) => row.table_name);
    for (const expected of [
      '_prisma_migrations',
      'listing_media',
      'listings',
      'reports',
      'users',
    ]) {
      assert.ok(tableNames.includes(expected), `Missing table ${expected}`);
    }
  });

  test('GET /api/health returns 200 without touching the database', async () => {
    const result = await call<{ status: string; service: string }>('GET', '/api/health');
    const body = expectStatus(result, 200, 'health');
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'chorvabozor-api');
  });

  test('POST /api/auth/telegram verifies initData, upserts users and promotes roles', async () => {
    const invalid = await call('POST', '/api/auth/telegram', {
      payload: { initData: `auth_date=1&hash=${'0'.repeat(64)}` },
    });
    expectError(invalid, 401, 'UNAUTHORIZED', 'invalid initData');

    const missing = await call('POST', '/api/auth/telegram', { payload: {} });
    expectError(missing, 400, 'VALIDATION_ERROR', 'missing initData');

    const login = async (user: TelegramUserPayload): Promise<TelegramAuthResult> => {
      const result = await call<TelegramAuthResult>('POST', '/api/auth/telegram', {
        payload: { initData: signInitData(user) },
      });
      return expectStatus(result, 200, `login ${String(user.username ?? user.id)}`);
    };

    const sellerAuth = await login(telegramUsers.seller);
    assert.equal(sellerAuth.tokenType, 'Bearer');
    assert.equal(typeof sellerAuth.token, 'string');
    assert.ok(sellerAuth.token.length > 20);
    assert.ok(!Number.isNaN(Date.parse(sellerAuth.expiresAt)));
    assert.ok(Date.parse(sellerAuth.expiresAt) > Date.now());
    assert.equal(sellerAuth.user.telegramId, TELEGRAM_IDS.seller);
    assert.equal(sellerAuth.user.role, 'USER');
    assert.equal(sellerAuth.user.firstName, 'Integration');
    assert.equal(sellerAuth.user.username, usernameFor('seller'));
    state.sellerToken = sellerAuth.token;
    state.sellerId = sellerAuth.user.id;
    trackedUserIds.add(sellerAuth.user.id);

    const otherAuth = await login(telegramUsers.other);
    assert.equal(otherAuth.user.role, 'USER');
    state.otherToken = otherAuth.token;
    state.otherId = otherAuth.user.id;
    trackedUserIds.add(otherAuth.user.id);

    const moderatorAuth = await login(telegramUsers.moderator);
    assert.equal(moderatorAuth.user.role, 'MODERATOR');
    state.moderatorToken = moderatorAuth.token;
    state.moderatorId = moderatorAuth.user.id;
    trackedUserIds.add(moderatorAuth.user.id);

    const adminAuth = await login(telegramUsers.admin);
    assert.equal(adminAuth.user.role, 'ADMIN');
    state.adminToken = adminAuth.token;
    state.adminId = adminAuth.user.id;
    trackedUserIds.add(adminAuth.user.id);

    // Re-login updates the profile in place without duplicating the user.
    const sellerUpdated = await login({
      ...telegramUsers.seller,
      last_name: SELLER_UPDATED_LAST_NAME,
    });
    assert.equal(sellerUpdated.user.id, state.sellerId);
    assert.equal(sellerUpdated.user.telegramId, TELEGRAM_IDS.seller);
    assert.equal(sellerUpdated.user.lastName, SELLER_UPDATED_LAST_NAME);
    assert.equal(sellerUpdated.user.role, 'USER');

    const sellerRow = await db().user.findUnique({
      where: { telegramId: BigInt(TELEGRAM_IDS.seller) },
    });
    assert.ok(sellerRow !== null);
    assert.equal(sellerRow.id, state.sellerId);
    assert.equal(sellerRow.role, 'USER');
    assert.equal(sellerRow.firstName, 'Integration');
    assert.equal(sellerRow.lastName, SELLER_UPDATED_LAST_NAME);
    assert.equal(sellerRow.username, usernameFor('seller'));
    assert.equal(sellerRow.languageCode, 'uz');

    for (const [role, telegramId, expectedRole] of [
      ['moderator', TELEGRAM_IDS.moderator, 'MODERATOR'],
      ['admin', TELEGRAM_IDS.admin, 'ADMIN'],
      ['other', TELEGRAM_IDS.other, 'USER'],
    ] as const) {
      const row = await db().user.findUnique({ where: { telegramId: BigInt(telegramId) } });
      assert.ok(row !== null, `User ${role} was not persisted`);
      assert.equal(row.role, expectedRole, `Unexpected DB role for ${role}`);
      assert.equal(row.username, usernameFor(role));
    }

    const persistedUsers = await db().user.count({
      where: {
        telegramId: {
          in: Object.values(TELEGRAM_IDS).map((id) => BigInt(id)),
        },
      },
    });
    assert.equal(persistedUsers, 4);

    // Session token guards.
    expectStatus(await call('GET', '/api/listings/mine'), 401, 'mine without token');
    expectError(
      await call('GET', '/api/listings/mine', { token: 'not.a.valid.token' }),
      401,
      'UNAUTHORIZED',
      'mine with invalid token',
    );
    const mine = await call<ListingPageResponse>('GET', '/api/listings/mine', {
      token: state.sellerToken,
    });
    const minePage = expectStatus(mine, 200, 'mine with seller token');
    assert.ok(Array.isArray(minePage.items));
  });

  const payloadFor = (
    key: string,
    suffix: string,
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    title: titleFor(suffix),
    description: `Integration listing ${tokenFor(key)} for real PostgreSQL verification.`,
    category: 'CATTLE',
    price: 1_000_000,
    region: 'Tashkent',
    ...overrides,
  });

  const createTestListing = async (payload: Record<string, unknown>): Promise<ListingDto> => {
    const result = await call<ListingDto>('POST', '/api/listings', {
      token: state.sellerToken,
      payload,
    });
    const listing = expectStatus(result, 201, `create listing ${String(payload.title)}`);
    trackedListingIds.add(listing.id);
    return listing;
  };

  const assertPendingListing = (listing: ListingDto, expectedTitle: string): void => {
    assert.equal(listing.title, expectedTitle);
    assert.equal(listing.status, 'PENDING_MODERATION');
    assert.equal(listing.sellerId, state.sellerId);
    assert.equal(listing.publishedAt, null);
    assert.equal(listing.soldAt, null);
    assert.equal(listing.archivedAt, null);
    assert.equal(listing.rejectionReason, null);
    assert.equal(listing.seller.id, state.sellerId);
    assert.equal(listing.seller.telegramId, TELEGRAM_IDS.seller);
    assert.equal(listing.seller.firstName, 'Integration');
    assert.equal(listing.seller.lastName, SELLER_UPDATED_LAST_NAME);
    assert.equal(listing.seller.username, usernameFor('seller'));
    assert.ok(!Number.isNaN(Date.parse(listing.createdAt)));
    assert.ok(!Number.isNaN(Date.parse(listing.updatedAt)));
  };

  test('POST /api/listings creates PENDING_MODERATION rows with media and notifies moderators', async () => {
    expectError(
      await call('POST', '/api/listings', { payload: payloadFor('l1', 'Unauthorized') }),
      401,
      'UNAUTHORIZED',
      'create listing without token',
    );
    expectError(
      await call('POST', '/api/listings', {
        token: state.sellerToken,
        payload: payloadFor('l1', 'Bad media', {
          media: [{ type: 'IMAGE', url: 'http://insecure.example.test/a.jpg' }],
        }),
      }),
      400,
      'VALIDATION_ERROR',
      'create listing with insecure media URL',
    );
    expectError(
      await call('POST', '/api/listings', {
        token: state.sellerToken,
        payload: { ...payloadFor('l1', 'Extra field'), status: 'ACTIVE' },
      }),
      400,
      'VALIDATION_ERROR',
      'create listing with forbidden status field',
    );

    const pending = await createTestListing(
      payloadFor('l1', 'Holstein sigir', {
        description: `Sog‘lom sut beruvchi sigir. ${tokenFor('l1')} alpha.`,
        category: 'CATTLE',
        breed: 'Holstein',
        sex: 'FEMALE',
        ageMonths: 36,
        headCount: 2,
        weightKg: 450.5,
        price: 15_000_000.5,
        negotiable: true,
        region: 'Tashkent',
        district: 'Yunusobod',
        media: [
          { type: 'IMAGE', url: `https://cdn.example.test/${runTag}/l1-a.jpg` },
          { type: 'IMAGE', url: `https://cdn.example.test/${runTag}/l1-b.jpg` },
        ],
      }),
    );
    listingIds.pending = pending.id;
    assertPendingListing(pending, titleFor('Holstein sigir'));
    assert.equal(pending.category, 'CATTLE');
    assert.equal(pending.breed, 'Holstein');
    assert.equal(pending.sex, 'FEMALE');
    assert.equal(pending.ageMonths, 36);
    assert.equal(pending.headCount, 2);
    assert.equal(pending.weightKg, 450.5);
    assert.equal(pending.price, 15_000_000.5);
    assert.equal(pending.negotiable, true);
    assert.equal(pending.region, 'Tashkent');
    assert.equal(pending.district, 'Yunusobod');
    assert.deepEqual(
      pending.media.map((item) => ({
        type: item.type,
        url: item.url,
        sortOrder: item.sortOrder,
      })),
      [
        {
          type: 'IMAGE',
          url: `https://cdn.example.test/${runTag}/l1-a.jpg`,
          sortOrder: 0,
        },
        {
          type: 'IMAGE',
          url: `https://cdn.example.test/${runTag}/l1-b.jpg`,
          sortOrder: 1,
        },
      ],
    );

    const qochqor = await createTestListing(
      payloadFor('l2', 'Qo‘chqor', {
        category: 'SHEEP_AND_GOATS',
        breed: 'Qorako‘l',
        sex: 'MALE',
        ageMonths: 24,
        headCount: 1,
        weightKg: 70,
        price: 500_000,
        region: 'Samarkand',
        district: 'Kattakurgan',
        media: [
          { type: 'IMAGE', url: `https://cdn.example.test/${runTag}/l2-a.jpg` },
          { type: 'VIDEO', url: `https://cdn.example.test/${runTag}/l2-b.mp4` },
        ],
      }),
    );
    listingIds.qochqor = qochqor.id;
    assertPendingListing(qochqor, titleFor('Qo‘chqor'));
    assert.equal(qochqor.media.length, 2);

    const tovuq = await createTestListing(
      payloadFor('l3', 'Tovuq', {
        category: 'POULTRY',
        breed: 'Lohmann',
        sex: 'MIXED',
        ageMonths: 8,
        headCount: 50,
        weightKg: 2.5,
        price: 30_000,
        region: 'Bukhara',
        district: 'Buxoro',
      }),
    );
    listingIds.tovuq = tovuq.id;
    assertPendingListing(tovuq, titleFor('Tovuq'));
    assert.deepEqual(tovuq.media, []);

    const ot = await createTestListing(
      payloadFor('l4', 'Ot zoti', {
        category: 'HORSES',
        breed: 'Qoraqirg‘oq',
        sex: 'MALE',
        ageMonths: 60,
        headCount: 1,
        weightKg: 420,
        price: 20_000_000,
        region: 'Tashkent',
        district: 'Chirchiq',
      }),
    );
    listingIds.ot = ot.id;
    assertPendingListing(ot, titleFor('Ot zoti'));

    const chochqa = await createTestListing(
      payloadFor('l5', 'Cho‘chqa', {
        category: 'PIGS',
        breed: 'Landrace',
        sex: 'MIXED',
        ageMonths: 14,
        headCount: 4,
        weightKg: 110,
        price: 2_000_000,
        region: 'Fergana',
        district: 'Margilan',
      }),
    );
    listingIds.chochqa = chochqa.id;
    assertPendingListing(chochqa, titleFor('Cho‘chqa'));

    const qoraQoy = await createTestListing(
      payloadFor('l6', 'Qora qo‘y', {
        category: 'SHEEP_AND_GOATS',
        breed: 'Qorako‘l',
        sex: 'FEMALE',
        ageMonths: 18,
        headCount: 3,
        weightKg: 55,
        price: 500_000,
        region: 'Samarkand',
        district: 'Kattakurgan',
      }),
    );
    listingIds.qoraQoy = qoraQoy.id;
    assertPendingListing(qoraQoy, titleFor('Qora qo‘y'));

    const rejectedReason = await createTestListing(
      payloadFor('l7', 'Nosog‘lom qo‘y', {
        category: 'SHEEP_AND_GOATS',
        breed: 'Qorako‘l',
        sex: 'FEMALE',
        ageMonths: 20,
        headCount: 2,
        weightKg: 50,
        price: 800_000,
        region: 'Jizzakh',
        district: 'Jizzakh',
      }),
    );
    listingIds.rejectedReason = rejectedReason.id;
    assertPendingListing(rejectedReason, titleFor('Nosog‘lom qo‘y'));

    const rejectedAlias = await createTestListing(
      payloadFor('l8', 'Sifatsiz tovuq', {
        category: 'POULTRY',
        breed: 'Lohmann',
        sex: 'FEMALE',
        ageMonths: 10,
        headCount: 20,
        weightKg: 2,
        price: 45_000,
        region: 'Xorazm',
        district: 'Urganch',
      }),
    );
    listingIds.rejectedAlias = rejectedAlias.id;
    assertPendingListing(rejectedAlias, titleFor('Sifatsiz tovuq'));

    // Persisted rows, decimal columns and ordered media.
    const storedRows = await db().listing.findMany({
      where: { id: { in: [...trackedListingIds] } },
      include: { media: { orderBy: { sortOrder: 'asc' } } },
    });
    assert.equal(storedRows.length, 8);
    assert.ok(storedRows.every((row) => row.status === 'PENDING_MODERATION'));
    assert.ok(storedRows.every((row) => row.sellerId === state.sellerId));

    const storedPending = storedRows.find((row) => row.id === pending.id);
    assert.ok(storedPending !== undefined);
    assert.equal(storedPending.price.toNumber(), 15_000_000.5);
    assert.equal(storedPending.weightKg?.toNumber(), 450.5);
    assert.equal(storedPending.publishedAt, null);
    assert.equal(storedPending.rejectionReason, null);
    assert.equal(storedPending.media.length, 2);
    assert.deepEqual(
      storedPending.media.map((item) => item.url),
      [
        `https://cdn.example.test/${runTag}/l1-a.jpg`,
        `https://cdn.example.test/${runTag}/l1-b.jpg`,
      ],
    );

    const storedQochqor = storedRows.find((row) => row.id === qochqor.id);
    assert.ok(storedQochqor !== undefined);
    assert.equal(storedQochqor.price.toNumber(), 500_000);
    assert.deepEqual(
      storedQochqor.media.map((item) => ({ type: item.type, sortOrder: item.sortOrder })),
      [
        { type: 'IMAGE', sortOrder: 0 },
        { type: 'VIDEO', sortOrder: 1 },
      ],
    );

    // Every creation notified moderators exactly once for that listing.
    assert.equal(notifications.length, 8);
    assert.deepEqual(
      [...new Set(notifications.map((item) => item.id))].sort(),
      [...trackedListingIds].sort(),
    );
  });

  test('GET /api/moderation/listings requires staff role and paginates the pending queue', async () => {
    expectError(
      await call('GET', `/api/moderation/listings?search=${runTag}`),
      401,
      'UNAUTHORIZED',
      'moderation queue without token',
    );
    expectError(
      await call('GET', `/api/moderation/listings?search=${runTag}`, {
        token: state.sellerToken,
      }),
      403,
      'FORBIDDEN',
      'moderation queue as seller',
    );

    const expectedOrder = (
      await db().listing.findMany({
        where: { id: { in: [...trackedListingIds] } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true },
      })
    ).map((row) => row.id);

    const moderatorQueueResult = await call<ListingPageResponse>(
      'GET',
      `/api/moderation/listings?${listingQuery({ search: runTag, limit: 50 })}`,
      { token: state.moderatorToken },
    );
    const moderatorQueue = expectStatus(moderatorQueueResult, 200, 'moderator queue');
    assert.equal(moderatorQueue.items.length, 8);
    assert.ok(moderatorQueue.items.every((item) => item.status === 'PENDING_MODERATION'));
    assert.deepEqual(
      moderatorQueue.items.map((item) => item.id),
      expectedOrder,
    );
    assert.equal(moderatorQueue.nextCursor, null);

    const adminQueueResult = await call<ListingPageResponse>(
      'GET',
      `/api/moderation/listings?${listingQuery({ search: runTag, limit: 50 })}`,
      { token: state.adminToken },
    );
    const adminQueue = expectStatus(adminQueueResult, 200, 'admin queue');
    assert.equal(adminQueue.items.length, 8);

    // Cursor pagination across the pending queue against real PostgreSQL.
    const visited: string[] = [];
    const pageSizes: number[] = [];
    let cursor: string | null = null;
    for (let pageNumber = 0; pageNumber < 10; pageNumber += 1) {
      const query = listingQuery({
        search: runTag,
        limit: 3,
        ...(cursor === null ? {} : { cursor }),
      });
      const result = await call<ListingPageResponse>('GET', `/api/moderation/listings?${query}`, {
        token: state.moderatorToken,
      });
      const page = expectStatus(result, 200, `moderation queue page ${pageNumber + 1}`);
      pageSizes.push(page.items.length);
      visited.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor;
      if (cursor === null) {
        break;
      }
    }
    assert.deepEqual(pageSizes, [3, 3, 2]);
    assert.deepEqual(visited, expectedOrder);

    for (const status of ['ACTIVE', 'REJECTED']) {
      const filteredResult = await call<ListingPageResponse>(
        'GET',
        `/api/moderation/listings?${listingQuery({ search: runTag, status, limit: 50 })}`,
        { token: state.moderatorToken },
      );
      const filtered = expectStatus(filteredResult, 200, `moderation queue status=${status}`);
      assert.deepEqual(filtered.items, []);
      assert.equal(filtered.nextCursor, null);
    }
  });

  test('POST /api/moderation/listings/:id/decision persists APPROVE and REJECT outcomes', async () => {
    const beforeNotifications = notifications.length;
    assert.equal(beforeNotifications, 8);

    expectError(
      await call('POST', `/api/moderation/listings/${listingIds.qochqor}/decision`, {
        token: state.sellerToken,
        payload: { decision: 'APPROVE' },
      }),
      403,
      'FORBIDDEN',
      'seller decision',
    );
    expectError(
      await call('POST', `/api/moderation/listings/${listingIds.qochqor}/decision`, {
        token: state.otherToken,
        payload: { decision: 'APPROVE' },
      }),
      403,
      'FORBIDDEN',
      'regular user decision',
    );
    expectError(
      await call('POST', `/api/moderation/listings/${listingIds.pending}/decision`, {
        token: state.moderatorToken,
        payload: { decision: 'MAYBE' },
      }),
      400,
      'VALIDATION_ERROR',
      'unknown decision',
    );
    expectError(
      await call('POST', `/api/moderation/listings/${listingIds.pending}/decision`, {
        token: state.moderatorToken,
        payload: { decision: 'REJECT' },
      }),
      400,
      'VALIDATION_ERROR',
      'reject without reason',
    );
    expectError(
      await call('POST', `/api/moderation/listings/${listingIds.pending}/decision`, {
        token: state.moderatorToken,
        payload: { decision: 'REJECT', rejectionReason: 'Valid reason', reason: 'Also valid' },
      }),
      400,
      'VALIDATION_ERROR',
      'reject with both reason fields',
    );
    expectError(
      await call('POST', `/api/moderation/listings/${randomUUID()}/decision`, {
        token: state.moderatorToken,
        payload: { decision: 'APPROVE' },
      }),
      404,
      'NOT_FOUND',
      'decision for unknown listing',
    );

    const approvals: Array<[string, string]> = [
      [listingIds.qochqor, state.moderatorToken],
      [listingIds.tovuq, state.moderatorToken],
      [listingIds.ot, state.adminToken],
      [listingIds.chochqa, state.moderatorToken],
      [listingIds.qoraQoy, state.adminToken],
    ];
    for (const [listingId, token] of approvals) {
      const result = await call<ListingDto>(
        'POST',
        `/api/moderation/listings/${listingId}/decision`,
        { token, payload: { decision: 'APPROVE' } },
      );
      const approved = expectStatus(result, 200, `approve ${listingId}`);
      assert.equal(approved.status, 'ACTIVE');
      assert.equal(approved.rejectionReason, null);
      assert.equal(approved.archivedAt, null);
      assert.equal(approved.soldAt, null);
      const publishedAt = approved.publishedAt;
      assert.ok(publishedAt !== null, 'APPROVE must set publishedAt');
      assert.ok(!Number.isNaN(Date.parse(publishedAt)));
      const row = await db().listing.findUnique({ where: { id: listingId } });
      assert.ok(row !== null, 'approved listing must exist in PostgreSQL');
      assert.equal(row.status, 'ACTIVE');
      assert.equal(row.rejectionReason, null);
      assert.equal(row.archivedAt, null);
      assert.equal(row.publishedAt?.toISOString(), publishedAt);
    }

    const reasonForL7 = 'Rasmlar sifatsiz';
    const rejectL7Result = await call<ListingDto>(
      'POST',
      `/api/moderation/listings/${listingIds.rejectedReason}/decision`,
      {
        token: state.moderatorToken,
        payload: { decision: 'REJECT', rejectionReason: reasonForL7 },
      },
    );
    const rejectedL7 = expectStatus(rejectL7Result, 200, 'reject l7');
    assert.equal(rejectedL7.status, 'REJECTED');
    assert.equal(rejectedL7.rejectionReason, reasonForL7);
    assert.equal(rejectedL7.publishedAt, null);
    assert.equal(rejectedL7.archivedAt, null);
    const rowL7 = await db().listing.findUnique({
      where: { id: listingIds.rejectedReason },
    });
    assert.ok(rowL7 !== null);
    assert.equal(rowL7.status, 'REJECTED');
    assert.equal(rowL7.rejectionReason, reasonForL7);
    assert.equal(rowL7.publishedAt, null);

    const reasonForL8 = 'Narx noto‘g‘ri ko‘rsatilgan';
    const rejectL8Result = await call<ListingDto>(
      'POST',
      `/api/moderation/listings/${listingIds.rejectedAlias}/decision`,
      {
        token: state.adminToken,
        payload: { decision: 'REJECT', reason: reasonForL8 },
      },
    );
    const rejectedL8 = expectStatus(rejectL8Result, 200, 'reject l8 with reason alias');
    assert.equal(rejectedL8.status, 'REJECTED');
    assert.equal(rejectedL8.rejectionReason, reasonForL8);
    assert.equal(rejectedL8.publishedAt, null);
    const rowL8 = await db().listing.findUnique({
      where: { id: listingIds.rejectedAlias },
    });
    assert.ok(rowL8 !== null);
    assert.equal(rowL8.status, 'REJECTED');
    assert.equal(rowL8.rejectionReason, reasonForL8);
    assert.equal(rowL8.publishedAt, null);

    // Decisions only apply to PENDING_MODERATION listings.
    const duplicateApprove = await call(
      'POST',
      `/api/moderation/listings/${listingIds.qochqor}/decision`,
      {
        token: state.moderatorToken,
        payload: { decision: 'APPROVE' },
      },
    );
    expectError(duplicateApprove, 409, 'INVALID_TRANSITION', 'duplicate approve');
    const duplicateReject = await call(
      'POST',
      `/api/moderation/listings/${listingIds.rejectedReason}/decision`,
      { token: state.moderatorToken, payload: { decision: 'REJECT', reason: 'Yana bir sabab' } },
    );
    expectError(duplicateReject, 409, 'INVALID_TRANSITION', 'duplicate reject');

    const rowL7After = await db().listing.findUnique({
      where: { id: listingIds.rejectedReason },
    });
    assert.equal(rowL7After?.rejectionReason, reasonForL7);
    assert.equal(notifications.length, beforeNotifications);

    // Queue now reflects persisted statuses.
    const pendingQueueResult = await call<ListingPageResponse>(
      'GET',
      `/api/moderation/listings?${listingQuery({ search: runTag, limit: 50 })}`,
      { token: state.moderatorToken },
    );
    const pendingQueue = expectStatus(pendingQueueResult, 200, 'queue after decisions');
    assert.deepEqual(
      pendingQueue.items.map((item) => item.id),
      [listingIds.pending],
    );

    const rejectedQueueResult = await call<ListingPageResponse>(
      'GET',
      `/api/moderation/listings?${listingQuery({ search: runTag, status: 'REJECTED', limit: 50 })}`,
      { token: state.moderatorToken },
    );
    const rejectedQueue = expectStatus(rejectedQueueResult, 200, 'rejected queue');
    assert.deepEqual(
      rejectedQueue.items.map((item) => item.id).sort(),
      [listingIds.rejectedReason, listingIds.rejectedAlias].sort(),
    );

    const activeQueueResult = await call<ListingPageResponse>(
      'GET',
      `/api/moderation/listings?${listingQuery({ search: runTag, status: 'ACTIVE', limit: 50 })}`,
      { token: state.adminToken },
    );
    const activeQueue = expectStatus(activeQueueResult, 200, 'active queue');
    assert.deepEqual(
      activeQueue.items.map((item) => item.id).sort(),
      [
        listingIds.qochqor,
        listingIds.tovuq,
        listingIds.ot,
        listingIds.chochqa,
        listingIds.qoraQoy,
      ].sort(),
    );
  });

  const activeTestListingIds = (): string[] => [
    listingIds.qochqor,
    listingIds.tovuq,
    listingIds.ot,
    listingIds.chochqa,
    listingIds.qoraQoy,
  ];

  const fetchPublicPage = async (
    params: Record<string, string | number | undefined>,
  ): Promise<ListingPageResponse> => {
    const result = await call<ListingPageResponse>('GET', `/api/listings?${listingQuery(params)}`);
    return expectStatus(result, 200, `GET /api/listings?${listingQuery(params)}`);
  };

  const feedParams = (
    extra: Record<string, string | number | undefined> = {},
  ): Record<string, string | number | undefined> => ({
    search: runTag,
    limit: 50,
    ...extra,
  });

  const assertSameIdSet = (page: ListingPageResponse, expected: string[], label: string): void => {
    assert.deepEqual(
      page.items.map((item) => item.id).sort(),
      [...expected].sort(),
      `${label}: unexpected listing ids (got ${JSON.stringify(page.items.map((item) => item.title))})`,
    );
  };

  const walkPublicPages = async (
    params: Record<string, string | number | undefined>,
  ): Promise<{
    pageSizes: number[];
    items: ListingDto[];
    cursors: Array<string | null>;
  }> => {
    const pageSizes: number[] = [];
    const items: ListingDto[] = [];
    const cursors: Array<string | null> = [];
    let cursor: string | null = null;

    for (let pageNumber = 0; pageNumber < 20; pageNumber += 1) {
      const page = await fetchPublicPage({
        ...params,
        ...(cursor === null ? {} : { cursor }),
      });
      pageSizes.push(page.items.length);
      items.push(...page.items);
      cursors.push(page.nextCursor);
      if (page.nextCursor === null) {
        break;
      }
      cursor = page.nextCursor;
    }

    return { pageSizes, items, cursors };
  };

  test('GET /api/listings returns only persisted ACTIVE listings and applies filters', async () => {
    const activeIds = activeTestListingIds();

    const unfiltered = await fetchPublicPage({ limit: 50 });
    assert.ok(unfiltered.items.length >= 5);
    assert.ok(unfiltered.items.every((item) => item.status === 'ACTIVE'));
    const unfilteredIds = unfiltered.items.map((item) => item.id);
    for (const hiddenId of [
      listingIds.pending,
      listingIds.rejectedReason,
      listingIds.rejectedAlias,
    ]) {
      assert.ok(!unfilteredIds.includes(hiddenId), 'Non-active listing leaked into the feed');
    }

    const runFeed = await fetchPublicPage(feedParams());
    assertSameIdSet(runFeed, activeIds, 'search by run tag');
    assert.ok(runFeed.items.every((item) => item.status === 'ACTIVE'));
    assert.equal(runFeed.nextCursor, null);

    // Public feed forces ACTIVE even when another status is requested.
    const forcedActive = await fetchPublicPage(feedParams({ status: 'REJECTED' }));
    assertSameIdSet(forcedActive, activeIds, 'public status override');
    assert.ok(forcedActive.items.every((item) => item.status === 'ACTIVE'));

    const filterCases: Array<[string, Record<string, string | number | undefined>, string[]]> = [
      [
        'category SHEEP_AND_GOATS',
        { category: 'SHEEP_AND_GOATS' },
        [listingIds.qochqor, listingIds.qoraQoy],
      ],
      ['sex FEMALE', { sex: 'FEMALE' }, [listingIds.qoraQoy]],
      ['sex MALE', { sex: 'MALE' }, [listingIds.qochqor, listingIds.ot]],
      ['region lowercase', { region: 'samarkand' }, [listingIds.qochqor, listingIds.qoraQoy]],
      ['region uppercase', { region: 'SAMARKAND' }, [listingIds.qochqor, listingIds.qoraQoy]],
      [
        'district case-insensitive',
        { district: 'kattakurgan' },
        [listingIds.qochqor, listingIds.qoraQoy],
      ],
      [
        'exact price range 500000',
        { minPrice: 500_000, maxPrice: 500_000 },
        [listingIds.qochqor, listingIds.qoraQoy],
      ],
      ['minPrice 500001', { minPrice: 500_001 }, [listingIds.ot, listingIds.chochqa]],
      ['maxPrice 30000', { maxPrice: 30_000 }, [listingIds.tovuq]],
      ['minPrice 15000001', { minPrice: 15_000_001 }, [listingIds.ot]],
      [
        'combined filters',
        {
          category: 'SHEEP_AND_GOATS',
          sex: 'MALE',
          region: 'Samarkand',
          district: 'Kattakurgan',
          minPrice: 400_000,
          maxPrice: 600_000,
        },
        [listingIds.qochqor],
      ],
    ];

    for (const [label, extra, expectedIds] of filterCases) {
      const page = await fetchPublicPage(feedParams(extra));
      assertSameIdSet(page, expectedIds, `filter ${label}`);
      assert.ok(
        page.items.every((item) => item.status === 'ACTIVE'),
        label,
      );
    }

    // Search matches description case-insensitively; `search` beats `q`.
    const descriptionSearch = await fetchPublicPage({
      search: tokenFor('l2'),
      limit: 50,
    });
    assertSameIdSet(descriptionSearch, [listingIds.qochqor], 'description token search');

    const qAlias = await fetchPublicPage({ q: tokenFor('l3'), limit: 50 });
    assertSameIdSet(qAlias, [listingIds.tovuq], 'q alias search');

    const searchPrecedence = await fetchPublicPage({
      search: tokenFor('l2'),
      q: tokenFor('l3'),
      limit: 50,
    });
    assertSameIdSet(searchPrecedence, [listingIds.qochqor], 'search precedence over q');

    const upperCaseSearch = await fetchPublicPage({
      search: runTag.toUpperCase(),
      limit: 50,
    });
    assertSameIdSet(upperCaseSearch, activeIds, 'case-insensitive title search');

    for (const query of [
      'minPrice=200&maxPrice=100',
      'unknownParam=1',
      'limit=0',
      'limit=51',
      'cursor=not-a-cursor',
      'minPrice=abc',
      'category=NOT_A_CATEGORY',
    ]) {
      expectError(
        await call('GET', `/api/listings?${query}`),
        400,
        'VALIDATION_ERROR',
        `invalid query ${query}`,
      );
    }
  });

  test('GET /api/listings paginates with keyset cursors for newest, price_asc and price_desc', async () => {
    const activeIds = activeTestListingIds();
    const dbOrder = async (
      orderBy: Prisma.ListingOrderByWithRelationInput[],
    ): Promise<string[]> => {
      const rows = await db().listing.findMany({
        where: { id: { in: activeIds } },
        orderBy,
        select: { id: true },
      });
      return rows.map((row) => row.id);
    };

    const newestExpected = await dbOrder([{ createdAt: 'desc' }, { id: 'desc' }]);
    const newest = await walkPublicPages({ search: runTag, limit: 2 });
    assert.deepEqual(newest.pageSizes, [2, 2, 1]);
    assert.equal(newest.cursors.at(-1), null);
    assert.ok(newest.cursors.slice(0, -1).every((cursor) => typeof cursor === 'string'));
    assert.deepEqual(
      newest.items.map((item) => item.id),
      newestExpected,
    );
    assert.equal(new Set(newest.items.map((item) => item.id)).size, 5);
    assert.ok(newest.items.every((item) => item.status === 'ACTIVE'));

    const priceAscExpected = await dbOrder([{ price: 'asc' }, { id: 'asc' }]);
    const priceAsc = await walkPublicPages({
      search: runTag,
      sort: 'price_asc',
      limit: 2,
    });
    assert.deepEqual(priceAsc.pageSizes, [2, 2, 1]);
    assert.equal(priceAsc.cursors.at(-1), null);
    assert.deepEqual(
      priceAsc.items.map((item) => item.id),
      priceAscExpected,
    );
    assert.deepEqual(
      priceAsc.items.map((item) => item.price),
      [30_000, 500_000, 500_000, 2_000_000, 20_000_000],
    );

    const priceDescExpected = await dbOrder([{ price: 'desc' }, { id: 'desc' }]);
    const priceDesc = await walkPublicPages({
      search: runTag,
      sort: 'price_desc',
      limit: 2,
    });
    assert.deepEqual(priceDesc.pageSizes, [2, 2, 1]);
    assert.equal(priceDesc.cursors.at(-1), null);
    assert.deepEqual(
      priceDesc.items.map((item) => item.id),
      priceDescExpected,
    );
    assert.deepEqual(
      priceDesc.items.map((item) => item.price),
      [20_000_000, 2_000_000, 500_000, 500_000, 30_000],
    );

    // A cursor is bound to its sort order and validated on decode.
    const firstAsc = await fetchPublicPage({
      search: runTag,
      sort: 'price_asc',
      limit: 2,
    });
    assert.ok(firstAsc.nextCursor !== null);
    expectError(
      await call(
        'GET',
        `/api/listings?${listingQuery({
          search: runTag,
          sort: 'price_desc',
          limit: 2,
          cursor: firstAsc.nextCursor,
        })}`,
      ),
      400,
      'VALIDATION_ERROR',
      'cursor reused with another sort',
    );

    const firstNewest = await fetchPublicPage({ search: runTag, limit: 2 });
    assert.ok(firstNewest.nextCursor !== null);
    expectError(
      await call(
        'GET',
        `/api/listings?${listingQuery({
          search: runTag,
          sort: 'price_asc',
          limit: 2,
          cursor: firstNewest.nextCursor,
        })}`,
      ),
      400,
      'VALIDATION_ERROR',
      'newest cursor reused with price sort',
    );
  });

  test('GET /api/listings/:id and GET /api/listings/mine return persisted relations and scoped rows', async () => {
    const detailResult = await call<ListingDto>('GET', `/api/listings/${listingIds.qochqor}`);
    const detail = expectStatus(detailResult, 200, 'listing detail');
    const dbRow = await db().listing.findUnique({
      where: { id: listingIds.qochqor },
      include: { seller: true, media: { orderBy: { sortOrder: 'asc' } } },
    });
    assert.ok(dbRow !== null);

    assert.equal(detail.id, dbRow.id);
    assert.equal(detail.title, titleFor('Qo‘chqor'));
    assert.equal(detail.title, dbRow.title);
    assert.equal(detail.description, dbRow.description);
    assert.equal(detail.category, dbRow.category);
    assert.equal(detail.breed, dbRow.breed);
    assert.equal(detail.sex, dbRow.sex);
    assert.equal(detail.ageMonths, dbRow.ageMonths);
    assert.equal(detail.headCount, dbRow.headCount);
    assert.equal(detail.weightKg, dbRow.weightKg?.toNumber() ?? null);
    assert.equal(detail.price, dbRow.price.toNumber());
    assert.equal(detail.negotiable, dbRow.negotiable);
    assert.equal(detail.region, dbRow.region);
    assert.equal(detail.district, dbRow.district);
    assert.equal(detail.status, 'ACTIVE');
    assert.equal(detail.status, dbRow.status);
    assert.equal(detail.rejectionReason, dbRow.rejectionReason);
    assert.equal(detail.publishedAt, dbRow.publishedAt?.toISOString() ?? null);
    assert.equal(detail.soldAt, dbRow.soldAt?.toISOString() ?? null);
    assert.equal(detail.archivedAt, dbRow.archivedAt?.toISOString() ?? null);
    assert.equal(detail.createdAt, dbRow.createdAt.toISOString());
    assert.equal(detail.updatedAt, dbRow.updatedAt.toISOString());
    assert.deepEqual(detail.seller, {
      id: dbRow.seller.id,
      telegramId: dbRow.seller.telegramId.toString(),
      username: usernameFor('seller'),
      firstName: 'Integration',
      lastName: SELLER_UPDATED_LAST_NAME,
    });
    assert.equal(detail.seller.id, state.sellerId);
    assert.equal(detail.seller.telegramId, TELEGRAM_IDS.seller);
    assert.deepEqual(
      detail.media.map((item) => ({
        type: item.type,
        url: item.url,
        sortOrder: item.sortOrder,
      })),
      [
        {
          type: 'IMAGE',
          url: `https://cdn.example.test/${runTag}/l2-a.jpg`,
          sortOrder: 0,
        },
        {
          type: 'VIDEO',
          url: `https://cdn.example.test/${runTag}/l2-b.mp4`,
          sortOrder: 1,
        },
      ],
    );

    // Media is returned in sortOrder even for a pending listing fetched by id.
    const pendingDetailResult = await call<ListingDto>(
      'GET',
      `/api/listings/${listingIds.pending}`,
    );
    const pendingDetail = expectStatus(pendingDetailResult, 200, 'pending listing detail');
    assert.equal(pendingDetail.status, 'PENDING_MODERATION');
    assert.deepEqual(
      pendingDetail.media.map((item) => ({ url: item.url, sortOrder: item.sortOrder })),
      [
        { url: `https://cdn.example.test/${runTag}/l1-a.jpg`, sortOrder: 0 },
        { url: `https://cdn.example.test/${runTag}/l1-b.jpg`, sortOrder: 1 },
      ],
    );

    expectError(
      await call('GET', `/api/listings/${randomUUID()}`),
      404,
      'NOT_FOUND',
      'unknown listing detail',
    );
    expectError(
      await call('GET', '/api/listings/not-a-uuid'),
      400,
      'VALIDATION_ERROR',
      'malformed listing id',
    );

    // /mine is authenticated and scoped to the caller.
    expectError(await call('GET', '/api/listings/mine'), 401, 'UNAUTHORIZED', 'mine without token');
    const otherMineResult = await call<ListingPageResponse>(
      'GET',
      `/api/listings/mine?${listingQuery({ search: runTag, limit: 50 })}`,
      { token: state.otherToken },
    );
    const otherMine = expectStatus(otherMineResult, 200, 'other mine');
    assert.deepEqual(otherMine.items, []);
    assert.equal(otherMine.nextCursor, null);

    const mineResult = await call<ListingPageResponse>(
      'GET',
      `/api/listings/mine?${listingQuery({ search: runTag, limit: 50 })}`,
      { token: state.sellerToken },
    );
    const mine = expectStatus(mineResult, 200, 'seller mine');
    const expectedMineRows = await db().listing.findMany({
      where: { sellerId: state.sellerId, id: { in: [...trackedListingIds] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    assert.deepEqual(
      mine.items.map((item) => item.id),
      expectedMineRows.map((row) => row.id),
    );
    assert.equal(mine.items.length, 8);
    assert.equal(mine.nextCursor, null);
    assert.ok(mine.items.every((item) => item.sellerId === state.sellerId));
    const statusCounts = mine.items.reduce<Record<string, number>>((counts, item) => {
      counts[item.status] = (counts[item.status] ?? 0) + 1;
      return counts;
    }, {});
    assert.deepEqual(statusCounts, {
      PENDING_MODERATION: 1,
      ACTIVE: 5,
      REJECTED: 2,
    });

    const mineRejected = expectStatus(
      await call<ListingPageResponse>(
        'GET',
        `/api/listings/mine?${listingQuery({ search: runTag, status: 'REJECTED', limit: 50 })}`,
        { token: state.sellerToken },
      ),
      200,
      'mine rejected',
    );
    assertSameIdSet(
      mineRejected,
      [listingIds.rejectedReason, listingIds.rejectedAlias],
      'mine rejected status',
    );

    const minePending = expectStatus(
      await call<ListingPageResponse>(
        'GET',
        `/api/listings/mine?${listingQuery({
          search: runTag,
          status: 'PENDING_MODERATION',
          limit: 50,
        })}`,
        { token: state.sellerToken },
      ),
      200,
      'mine pending',
    );
    assertSameIdSet(minePending, [listingIds.pending], 'mine pending status');

    // Exact DECIMAL(14,2) filtering on the seller's own pending listing.
    const mineDecimal = expectStatus(
      await call<ListingPageResponse>(
        'GET',
        `/api/listings/mine?${listingQuery({
          search: runTag,
          minPrice: 15_000_000.5,
          maxPrice: 15_000_000.5,
          limit: 50,
        })}`,
        { token: state.sellerToken },
      ),
      200,
      'mine decimal price',
    );
    assertSameIdSet(mineDecimal, [listingIds.pending], 'mine exact decimal price');

    // A foreign sellerId cannot escape the caller scope on /mine.
    const mineForeignSeller = expectStatus(
      await call<ListingPageResponse>(
        'GET',
        `/api/listings/mine?${listingQuery({
          search: runTag,
          sellerId: state.otherId,
          limit: 50,
        })}`,
        { token: state.sellerToken },
      ),
      200,
      'mine foreign sellerId',
    );
    assert.equal(mineForeignSeller.items.length, 8);
    assert.ok(mineForeignSeller.items.every((item) => item.sellerId === state.sellerId));

    // Cursor pagination on /mine follows the same keyset order.
    const minePageSizes: number[] = [];
    const minePageIds: string[] = [];
    let mineCursor: string | null = null;
    for (let pageNumber = 0; pageNumber < 10; pageNumber += 1) {
      const page = expectStatus(
        await call<ListingPageResponse>(
          'GET',
          `/api/listings/mine?${listingQuery({
            search: runTag,
            limit: 3,
            ...(mineCursor === null ? {} : { cursor: mineCursor }),
          })}`,
          { token: state.sellerToken },
        ),
        200,
        `mine page ${pageNumber + 1}`,
      );
      minePageSizes.push(page.items.length);
      minePageIds.push(...page.items.map((item) => item.id));
      mineCursor = page.nextCursor;
      if (mineCursor === null) {
        break;
      }
    }
    assert.deepEqual(minePageSizes, [3, 3, 2]);
    assert.deepEqual(
      minePageIds,
      expectedMineRows.map((row) => row.id),
    );
  });

  test('POST /api/listings/:id/reports persists OPEN reports and returns 409 on duplicates', async () => {
    expectError(
      await call('POST', `/api/listings/${listingIds.qochqor}/reports`, {
        payload: { reason: 'MISLEADING' },
      }),
      401,
      'UNAUTHORIZED',
      'report without token',
    );
    expectError(
      await call('POST', `/api/listings/${listingIds.qochqor}/reports`, {
        token: state.otherToken,
        payload: { reason: 'NOT_A_REASON' },
      }),
      400,
      'VALIDATION_ERROR',
      'report with invalid reason',
    );
    expectError(
      await call('POST', `/api/listings/${listingIds.qochqor}/reports`, {
        token: state.otherToken,
        payload: { reason: 'SPAM', details: 'ab' },
      }),
      400,
      'VALIDATION_ERROR',
      'report with too short details',
    );
    expectError(
      await call('POST', `/api/listings/${randomUUID()}/reports`, {
        token: state.otherToken,
        payload: { reason: 'SPAM' },
      }),
      404,
      'NOT_FOUND',
      'report for unknown listing',
    );

    const details = `Narx va ma’lumotlar mos emas (${runTag})`;
    const reportResult = await call<ReportDto>(
      'POST',
      `/api/listings/${listingIds.qochqor}/reports`,
      {
        token: state.otherToken,
        payload: { reason: 'MISLEADING', details },
      },
    );
    const report = expectStatus(reportResult, 201, 'create report');
    assert.equal(typeof report.id, 'string');
    assert.ok(report.id.length > 0);
    assert.equal(report.listingId, listingIds.qochqor);
    assert.equal(report.reporterId, state.otherId);
    assert.equal(report.reason, 'MISLEADING');
    assert.equal(report.details, details);
    assert.equal(report.status, 'OPEN');
    assert.equal(report.resolvedAt, null);
    assert.ok(!Number.isNaN(Date.parse(report.createdAt)));
    assert.ok(!Number.isNaN(Date.parse(report.updatedAt)));

    const storedReport = await db().report.findUnique({ where: { id: report.id } });
    assert.ok(storedReport !== null);
    assert.equal(storedReport.listingId, listingIds.qochqor);
    assert.equal(storedReport.reporterId, state.otherId);
    assert.equal(storedReport.reason, 'MISLEADING');
    assert.equal(storedReport.details, details);
    assert.equal(storedReport.status, 'OPEN');
    assert.equal(storedReport.resolvedAt, null);
    assert.equal(storedReport.createdAt.toISOString(), report.createdAt);
    assert.equal(storedReport.updatedAt.toISOString(), report.updatedAt);

    // The unique (listingId, reporterId) index maps to a 409 CONFLICT.
    expectError(
      await call('POST', `/api/listings/${listingIds.qochqor}/reports`, {
        token: state.otherToken,
        payload: { reason: 'SPAM' },
      }),
      409,
      'CONFLICT',
      'duplicate report by same user',
    );
    const sameReporterCount = await db().report.count({
      where: { listingId: listingIds.qochqor, reporterId: state.otherId },
    });
    assert.equal(sameReporterCount, 1);

    // A different reporter may report the same listing.
    const secondReportResult = await call<ReportDto>(
      'POST',
      `/api/listings/${listingIds.qochqor}/reports`,
      {
        token: state.adminToken,
        payload: { reason: 'OTHER', details: 'Ikkinchi shikoyat' },
      },
    );
    const secondReport = expectStatus(secondReportResult, 201, 'second reporter');
    assert.notEqual(secondReport.id, report.id);
    assert.equal(secondReport.listingId, listingIds.qochqor);
    assert.equal(secondReport.reporterId, state.adminId);
    assert.equal(secondReport.reason, 'OTHER');
    assert.equal(secondReport.details, 'Ikkinchi shikoyat');
    assert.equal(secondReport.status, 'OPEN');
    const storedSecond = await db().report.findUnique({ where: { id: secondReport.id } });
    assert.ok(storedSecond !== null);
    assert.equal(storedSecond.reporterId, state.adminId);
    assert.equal(storedSecond.listingId, listingIds.qochqor);

    const listingReportCount = await db().report.count({
      where: { listingId: listingIds.qochqor },
    });
    assert.equal(listingReportCount, 2);
  });

  test('PATCH /api/listings/:id/status enforces ownership, roles and transactional lifecycle transitions', async () => {
    const notificationsBefore = notifications.length;
    assert.equal(notificationsBefore, 8);

    const lifecycle = await createTestListing(
      payloadFor('l9', 'Sinov hayvoni', {
        category: 'OTHER',
        breed: 'Mahalliy',
        sex: 'MALE',
        ageMonths: 30,
        headCount: 1,
        weightKg: 300,
        price: 1_500_000,
        region: 'Tashkent',
        district: 'Yunusobod',
      }),
    );
    listingIds.lifecycle = lifecycle.id;
    assertPendingListing(lifecycle, titleFor('Sinov hayvoni'));
    assert.equal(notifications.length, notificationsBefore + 1);
    assert.equal(notifications.at(-1)?.id, lifecycle.id);

    const storedLifecycle = async () => {
      const row = await db().listing.findUnique({ where: { id: lifecycle.id } });
      assert.ok(row !== null, 'Lifecycle listing missing from PostgreSQL');
      return row;
    };

    const patchStatus = (
      listingId: string,
      payload: Record<string, unknown>,
      token?: string,
    ): Promise<CallResult<ListingDto>> =>
      call<ListingDto>('PATCH', `/api/listings/${listingId}/status`, {
        ...(token === undefined ? {} : { token }),
        payload,
      });

    // Auth, ownership and role guards.
    expectError(
      await patchStatus(lifecycle.id, { toStatus: 'ARCHIVED' }),
      401,
      'UNAUTHORIZED',
      'PATCH without token',
    );
    expectError(
      await patchStatus(lifecycle.id, { toStatus: 'ACTIVE' }, state.sellerToken),
      403,
      'FORBIDDEN',
      'seller cannot self-approve via PATCH',
    );
    expectError(
      await patchStatus(lifecycle.id, { toStatus: 'ARCHIVED' }, state.otherToken),
      403,
      'FORBIDDEN',
      'non-owner cannot change status',
    );
    expectError(
      await patchStatus(randomUUID(), { toStatus: 'ARCHIVED' }, state.sellerToken),
      404,
      'NOT_FOUND',
      'PATCH unknown listing',
    );
    expectError(
      await patchStatus(
        lifecycle.id,
        { toStatus: 'REJECTED', rejectionReason: 'Taqiqlangan sabab' },
        state.sellerToken,
      ),
      403,
      'FORBIDDEN',
      'seller cannot reject via PATCH',
    );
    assert.equal((await storedLifecycle()).status, 'PENDING_MODERATION');

    // Moderator approves through PATCH; timestamps persist.
    const approvedPatch = expectStatus(
      await patchStatus(lifecycle.id, { toStatus: 'ACTIVE' }, state.moderatorToken),
      200,
      'moderator PATCH ACTIVE',
    );
    assert.equal(approvedPatch.status, 'ACTIVE');
    const publishedAt = approvedPatch.publishedAt;
    assert.ok(publishedAt !== null, 'PATCH to ACTIVE must set publishedAt');
    assert.ok(!Number.isNaN(Date.parse(publishedAt)));
    let row = await storedLifecycle();
    assert.equal(row.status, 'ACTIVE');
    assert.equal(row.publishedAt?.toISOString(), publishedAt);
    assert.equal(row.rejectionReason, null);
    assert.equal(row.archivedAt, null);
    assert.equal(row.soldAt, null);
    assert.equal(notifications.length, notificationsBefore + 1);

    // Owner sells the active listing.
    const sold = expectStatus(
      await patchStatus(lifecycle.id, { toStatus: 'SOLD' }, state.sellerToken),
      200,
      'owner PATCH SOLD',
    );
    assert.equal(sold.status, 'SOLD');
    const soldAt = sold.soldAt;
    assert.ok(soldAt !== null, 'PATCH to SOLD must set soldAt');
    assert.ok(!Number.isNaN(Date.parse(soldAt)));
    row = await storedLifecycle();
    assert.equal(row.status, 'SOLD');
    assert.equal(row.soldAt?.toISOString(), soldAt);
    assert.equal(row.publishedAt?.toISOString(), publishedAt);

    // Invalid lifecycle edges return 409 INVALID_TRANSITION without writes.
    expectError(
      await patchStatus(lifecycle.id, { toStatus: 'SOLD' }, state.sellerToken),
      409,
      'INVALID_TRANSITION',
      'SOLD -> SOLD',
    );
    expectError(
      await patchStatus(lifecycle.id, { toStatus: 'PENDING_MODERATION' }, state.sellerToken),
      409,
      'INVALID_TRANSITION',
      'SOLD -> PENDING_MODERATION',
    );
    expectError(
      await patchStatus(lifecycle.id, { toStatus: 'ACTIVE' }, state.moderatorToken),
      409,
      'INVALID_TRANSITION',
      'moderator SOLD -> ACTIVE',
    );
    row = await storedLifecycle();
    assert.equal(row.status, 'SOLD');
    assert.equal(row.soldAt?.toISOString(), soldAt);

    // Owner archives, then resubmits; pending clears stale timestamps/reasons.
    const archived = expectStatus(
      await patchStatus(lifecycle.id, { toStatus: 'ARCHIVED' }, state.sellerToken),
      200,
      'owner PATCH ARCHIVED',
    );
    assert.equal(archived.status, 'ARCHIVED');
    const archivedAt = archived.archivedAt;
    assert.ok(archivedAt !== null, 'PATCH to ARCHIVED must set archivedAt');
    assert.ok(!Number.isNaN(Date.parse(archivedAt)));
    row = await storedLifecycle();
    assert.equal(row.status, 'ARCHIVED');
    assert.equal(row.archivedAt?.toISOString(), archivedAt);
    assert.equal(row.soldAt?.toISOString(), soldAt);
    assert.equal(row.publishedAt?.toISOString(), publishedAt);

    const resubmitted = expectStatus(
      await patchStatus(lifecycle.id, { toStatus: 'PENDING_MODERATION' }, state.sellerToken),
      200,
      'owner PATCH PENDING_MODERATION',
    );
    assert.equal(resubmitted.status, 'PENDING_MODERATION');
    assert.equal(resubmitted.rejectionReason, null);
    assert.equal(resubmitted.publishedAt, null);
    assert.equal(resubmitted.soldAt, null);
    assert.equal(resubmitted.archivedAt, null);
    row = await storedLifecycle();
    assert.equal(row.status, 'PENDING_MODERATION');
    assert.equal(row.rejectionReason, null);
    assert.equal(row.publishedAt, null);
    assert.equal(row.soldAt, null);
    assert.equal(row.archivedAt, null);
    assert.equal(notifications.length, notificationsBefore + 2);
    assert.equal(notifications.at(-1)?.id, lifecycle.id);
    assert.equal(notifications.at(-1)?.status, 'PENDING_MODERATION');

    // Only moderators/admins can reject; rejectionReason is mandatory.
    expectError(
      await patchStatus(
        lifecycle.id,
        { toStatus: 'REJECTED', rejectionReason: 'Taqiqlangan sabab' },
        state.sellerToken,
      ),
      403,
      'FORBIDDEN',
      'seller REJECTED attempt after resubmission',
    );
    expectError(
      await patchStatus(lifecycle.id, { toStatus: 'REJECTED' }, state.moderatorToken),
      400,
      'VALIDATION_ERROR',
      'PATCH REJECTED without reason',
    );
    assert.equal((await storedLifecycle()).status, 'PENDING_MODERATION');

    const rejectionReason = 'Rasmlar talabga mos emas';
    const rejected = expectStatus(
      await patchStatus(
        lifecycle.id,
        { toStatus: 'REJECTED', rejectionReason },
        state.moderatorToken,
      ),
      200,
      'moderator PATCH REJECTED',
    );
    assert.equal(rejected.status, 'REJECTED');
    assert.equal(rejected.rejectionReason, rejectionReason);
    assert.equal(rejected.publishedAt, null);
    assert.equal(rejected.archivedAt, null);
    row = await storedLifecycle();
    assert.equal(row.status, 'REJECTED');
    assert.equal(row.rejectionReason, rejectionReason);
    assert.equal(row.publishedAt, null);
    assert.equal(row.archivedAt, null);
    assert.equal(notifications.length, notificationsBefore + 2);

    // Rejected listings can re-enter moderation (clears reason) and be approved.
    const restored = expectStatus(
      await patchStatus(lifecycle.id, { toStatus: 'PENDING_MODERATION' }, state.moderatorToken),
      200,
      'moderator PATCH PENDING_MODERATION from REJECTED',
    );
    assert.equal(restored.status, 'PENDING_MODERATION');
    assert.equal(restored.rejectionReason, null);
    assert.equal(restored.archivedAt, null);
    assert.equal(restored.soldAt, null);
    assert.equal(restored.publishedAt, null);
    row = await storedLifecycle();
    assert.equal(row.status, 'PENDING_MODERATION');
    assert.equal(row.rejectionReason, null);
    assert.equal(row.archivedAt, null);
    assert.equal(row.soldAt, null);
    assert.equal(row.publishedAt, null);
    assert.equal(notifications.length, notificationsBefore + 3);
    assert.equal(notifications.at(-1)?.id, lifecycle.id);
    assert.equal(notifications.at(-1)?.status, 'PENDING_MODERATION');

    const finalApproval = expectStatus(
      await call<ListingDto>('POST', `/api/moderation/listings/${lifecycle.id}/decision`, {
        token: state.moderatorToken,
        payload: { decision: 'APPROVE' },
      }),
      200,
      'approve resubmitted listing',
    );
    assert.equal(finalApproval.status, 'ACTIVE');
    const finalPublishedAt = finalApproval.publishedAt;
    assert.ok(finalPublishedAt !== null);
    row = await storedLifecycle();
    assert.equal(row.status, 'ACTIVE');
    assert.equal(row.publishedAt?.toISOString(), finalPublishedAt);
    assert.equal(row.rejectionReason, null);
    assert.equal(row.archivedAt, null);
    assert.equal(row.soldAt, null);
    assert.equal(notifications.length, notificationsBefore + 3);

    // Admins may also perform lifecycle transitions via PATCH.
    const adminArchived = expectStatus(
      await patchStatus(lifecycle.id, { toStatus: 'ARCHIVED' }, state.adminToken),
      200,
      'admin PATCH ARCHIVED',
    );
    assert.equal(adminArchived.status, 'ARCHIVED');
    assert.ok(adminArchived.archivedAt !== null);
    row = await storedLifecycle();
    assert.equal(row.status, 'ARCHIVED');
    assert.equal(row.archivedAt?.toISOString(), adminArchived.archivedAt);
    assert.equal(notifications.length, notificationsBefore + 3);
  });
});

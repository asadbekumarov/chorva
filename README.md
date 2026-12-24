# ChorvaBozor

Livestock classifieds as a Telegram Mini App and Bot. This repository is a
pnpm workspaces monorepo with strict TypeScript, shared Zod contracts and a
PostgreSQL/Prisma data layer.

> **Phase 2 status:** backend API and Telegram bot are implemented —
> Telegram Mini App authentication with signed session tokens, role/ownership
> guards, listing browse/search/create/status flows with keyset pagination,
> reports, the moderation queue and decisions, and bot `/start` plus inline
> moderation notifications. The Mini App UI is intentionally still a minimal
> placeholder.

## Stack

| Area              | Technology                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| `apps/web`        | React 19, TypeScript, Vite 7, Tailwind CSS 4, TanStack Query, React Hook Form, Zod, Telegram SDK |
| `apps/api`        | Node.js, TypeScript, Fastify 5, grammY, Pino structured logging, Zod env validation              |
| `packages/shared` | Shared enums, types and Zod schemas (ESM, compiled with declarations)                            |
| Database          | PostgreSQL + Prisma ORM 6.19 (`prisma-client-js`)                                                |
| Tooling           | pnpm 10, ESLint 10 (flat config), Prettier 3, TypeScript 5.9 (strict)                            |

## Workspace layout

```text
chorvabozor/
├─ apps/
│  ├─ api/
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma
│  │  │  └─ migrations/20261225000000_init/migration.sql
│  │  └─ src/
│  │     ├─ app.ts                 # Fastify app factory + error handling
│  │     ├─ index.ts               # Entrypoint: env, Prisma, bot, HTTP, shutdown
│  │     ├─ bot/
│  │     │  ├─ bot.ts              # grammY bot factory (`/start` Mini App button)
│  │     │  └─ notifications.ts    # Inline moderation alerts for moderators
│  │     ├─ config/env.ts          # Zod-validated environment
│  │     ├─ db/prisma.ts           # PrismaClient factory
│  │     ├─ lib/                   # Errors, validation, serializers, tokens, cursors
│  │     ├─ modules/
│  │     │  ├─ auth/               # Telegram login + session/role guards
│  │     │  ├─ health/             # GET /api/health
│  │     │  ├─ listings/           # Public feed, mine, detail, create, status
│  │     │  ├─ reports/            # POST /api/listings/:id/reports
│  │     │  └─ moderation/         # Queue + approve/reject decisions
│  │     └─ telegram/init-data.ts  # initData HMAC verification helper
│  └─ web/
│     ├─ index.html
│     ├─ vite.config.ts
│     └─ src/
│        ├─ app/                   # App shell and QueryClient
│        ├─ lib/telegram.ts        # SDK bootstrap (safe no-op outside Telegram)
│        ├─ styles/index.css       # Tailwind entry
│        └─ main.tsx
├─ packages/
│  └─ shared/
│     └─ src/
│        ├─ enums.ts               # Runtime enum objects + unions
│        ├─ schemas/
│        │  ├─ auth.ts             # Telegram auth request
│        │  ├─ listing.ts          # Listing Zod schemas + lifecycle helpers
│        │  ├─ report.ts           # Report creation schema
│        │  └─ moderation.ts       # Moderation decision schema
│        └─ index.ts
├─ eslint.config.js
├─ tsconfig.base.json
├─ pnpm-workspace.yaml
└─ package.json
```

## Requirements

- Node.js `>=22.13` (`.nvmrc` pins `24`)
- pnpm `10.15.1` (declared via `packageManager`)
- PostgreSQL 15+ (local instance or hosted database)

## Getting started

```bash
pnpm install

# Configure the API
cp apps/api/.env.example apps/api/.env
# Edit apps/api/.env: set DATABASE_URL. For Telegram login and bot polling also
# set TELEGRAM_BOT_TOKEN; for production set SESSION_SECRET, WEB_APP_URL and
# TELEGRAM_BOT_TOKEN. See the environment table below.

# pnpm install generated the Prisma client via apps/api postinstall.
# Apply the initial migration
pnpm db:migrate

# Run API (port 3000) + Mini App dev server (port 5173) together
pnpm dev
```

Verify the API:

```bash
curl http://localhost:3000/api/health
# {"status":"ok","service":"chorvabozor-api","timestamp":"...","uptimeSeconds":...}
```

`pnpm dev:api` and `pnpm dev:web` run each app on its own. Both build
`@chorvabozor/shared` first, because workspace packages consume its compiled
`dist` output and declarations.

### Environment variables (`apps/api/.env`)

| Variable                 | Required              | Default                  | Notes                                                                                          |
| ------------------------ | --------------------- | ------------------------ | ---------------------------------------------------------------------------------------------- |
| `NODE_ENV`               | No                    | `development`            | `development`, `test` or `production`                                                          |
| `HOST`                   | No                    | `0.0.0.0`                | HTTP bind address                                                                              |
| `PORT`                   | No                    | `3000`                   | HTTP port                                                                                      |
| `LOG_LEVEL`              | No                    | `info`                   | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`                                   |
| `DATABASE_URL`           | Yes                   | —                        | `postgresql://` or `postgres://` connection string for Prisma                                  |
| `TELEGRAM_BOT_TOKEN`     | Prod; for auth in dev | —                        | BotFather token (`<bot_id>:<secret>`). Verifies initData; polling is skipped if unset          |
| `SESSION_SECRET`         | Prod                  | dev-only fallback        | HMAC secret for session tokens (min 32 chars). Generate a random value for production          |
| `SESSION_TTL_SECONDS`    | No                    | `604800` (7 days)        | Session lifetime, `300`–`31536000` seconds                                                     |
| `WEB_APP_URL`            | Prod                  | `https://localhost:5173` | HTTPS Mini App URL for `/start` and moderation buttons                                         |
| `ADMIN_TELEGRAM_IDS`     | No                    | empty                    | Comma-separated Telegram user IDs promoted to `ADMIN` on login and notified for moderation     |
| `MODERATOR_TELEGRAM_IDS` | No                    | empty                    | Comma-separated Telegram user IDs promoted to `MODERATOR` on login and notified for moderation |

Invalid configuration fails fast with every offending variable listed. In
production `TELEGRAM_BOT_TOKEN`, `SESSION_SECRET` and `WEB_APP_URL` are
mandatory. Without `TELEGRAM_BOT_TOKEN` in development the HTTP server and
public endpoints still boot, bot polling is disabled and `POST /api/auth/telegram`
returns `503`. `.env` files are git-ignored; only `.env.example` is tracked.

## Root scripts

| Script                  | Purpose                                                               |
| ----------------------- | --------------------------------------------------------------------- |
| `pnpm dev`              | Build shared, then run API + web dev servers in parallel              |
| `pnpm dev:api`          | Shared build, Prisma generate, then API + bot in watch mode (`tsx`)   |
| `pnpm dev:web`          | Shared build, then Vite dev server                                    |
| `pnpm build`            | Topological workspace build (shared → api, web)                       |
| `pnpm typecheck`        | Build shared, then strict `tsc --noEmit` in every package             |
| `pnpm lint`             | ESLint across the repository, zero warnings allowed                   |
| `pnpm format`           | Prettier write                                                        |
| `pnpm format:check`     | Prettier check                                                        |
| `pnpm db:generate`      | Regenerate Prisma Client (also runs automatically on `pnpm install`)  |
| `pnpm db:validate`      | Validate `schema.prisma` (needs `DATABASE_URL` in env)                |
| `pnpm db:format`        | Format `schema.prisma`                                                |
| `pnpm db:migrate`       | `prisma migrate dev` (development)                                    |
| `pnpm db:deploy`        | `prisma migrate deploy` (staging/production)                          |
| `pnpm db:studio`        | Prisma Studio                                                         |
| `pnpm test:integration` | Phase 2 API integration suite against real PostgreSQL (self-cleaning) |

Prisma Client generation runs on `pnpm install` (via the `apps/api` postinstall
script) and before API `dev`, `build` and `typecheck` through
`apps/api/scripts/prisma-generate.mjs`. On Windows, if the dev server is already
running and holds the query-engine DLL, regeneration is skipped with a warning
when the existing generated client already matches `schema.prisma`; stop the
dev server and run `pnpm db:generate` to force regeneration after schema edits.

`pnpm test:integration` runs `apps/api/tests/phase2.integration.ts` via
`tsx --test` against the PostgreSQL database configured in `apps/api/.env`
(apply migrations with `pnpm db:deploy` first). It uses no fake Prisma: auth,
listings, filters/pagination, moderation decisions, reports and lifecycle
transitions are exercised through `app.inject()` and asserted against database
rows. Every test row is tagged with a unique run id and removed in teardown.

## Shared contracts (`@chorvabozor/shared`)

Everything shared between the Mini App, API and bot comes from this package:

- Enum-like constants and matching union types: `ListingStatus`,
  `ListingCategory`, `AnimalSex`, `ListingMediaType`, `ReportReason`,
  `ReportStatus`, `UserRole`.
- `LISTING_STATUSES`: `PENDING_MODERATION`, `ACTIVE`, `SOLD`, `ARCHIVED`,
  `REJECTED`.
- Zod schemas:
  - `createListingSchema` — trim/limits validation for seller-editable fields,
    optional media (up to 10 HTTPS items), defaults `headCount = 1`,
    `negotiable = false`. Strict object: `status`, `sellerId` and unknown keys
    are rejected.
  - `updateListingSchema` — all editable content fields optional, at least one
    required; nullable fields (`breed`, `sex`, `ageMonths`, `weightKg`,
    `district`) can be cleared with `null`. Strict; status and ownership cannot
    be patched here.
  - `transitionListingSchema` — target `toStatus` plus `rejectionReason`
    (required only when transitioning to `REJECTED`). Strict.
  - `listingFilterSchema` — `search` (alias `q`), `category`, `status`, `sex`,
    `region`, `district`, `sellerId`, price range (`minPrice`/`maxPrice`), age
    range (`minAgeMonths`/`maxAgeMonths`), `sort`
    (`newest` | `price_asc` | `price_desc`), `limit` (1–50, default 20) and
    opaque `cursor` for keyset pagination. Numeric query-string values are
    coerced; blank optional numeric values (`?minPrice=`) and blank `search`
    are treated as absent; ranges are cross-validated; unknown query keys are
    rejected.
  - `telegramAuthSchema` — `{ initData }` body for `POST /api/auth/telegram`.
  - `createReportSchema` — `{ reason, details? }` body for reporting a listing.
  - `moderationDecisionSchema` — `{ decision: 'APPROVE' }` or
    `{ decision: 'REJECT', rejectionReason }` (with `reason` accepted as an
    alias); `getRejectionReason()` normalizes the rejection reason.
- Helpers: `canTransitionListingStatus(from, to)` and
  `LISTING_STATUS_TRANSITIONS`.
- Input/output TypeScript types for every schema
  (`CreateListingInput` / `CreateListingData`, `UpdateListingInput` /
  `UpdateListingData`, `TransitionListingInput` / `TransitionListingData`,
  `ListingFilterInput` / `ListingFilter`, `TelegramAuthInput` /
  `TelegramAuthData`, `CreateReportInput` / `CreateReportData`,
  `ModerationDecisionInput` / `ModerationDecisionData`, plus media types).

### Listing lifecycle

| From                 | Allowed next statuses            |
| -------------------- | -------------------------------- |
| `PENDING_MODERATION` | `ACTIVE`, `REJECTED`, `ARCHIVED` |
| `ACTIVE`             | `SOLD`, `ARCHIVED`               |
| `SOLD`               | `ARCHIVED`                       |
| `ARCHIVED`           | `PENDING_MODERATION`             |
| `REJECTED`           | `PENDING_MODERATION`, `ARCHIVED` |

`transitionListingSchema` validates the request payload;
`PATCH /api/listings/:id/status` then enforces the lifecycle transition inside
a transaction with a status-guarded update. Sellers (owners) may perform seller
transitions (`ARCHIVED`, `SOLD`, resubmission to `PENDING_MODERATION`) on their
own listings but cannot set `ACTIVE` or `REJECTED`; those outcomes, and any
other allowed transition, require `MODERATOR` or `ADMIN`. Resubmitting or
creating a listing in `PENDING_MODERATION` triggers moderator notifications.
Timestamp bookkeeping: `ACTIVE` sets `publishedAt` and clears
`rejectionReason`/`archivedAt`, `SOLD` sets `soldAt`, `ARCHIVED` sets
`archivedAt`, `REJECTED` stores `rejectionReason`, and `PENDING_MODERATION`
clears rejection/archive/sale/publish timestamps.

## Database (`apps/api/prisma/schema.prisma`)

Models: `User`, `Listing`, `ListingMedia`, `Report`.

- `User`: Telegram identity (`telegramId` unique `BigInt`), profile fields,
  `UserRole`, timestamps; owns `listings` and submitted `reports`.
- `Listing`: seller relation, content, livestock attributes, `price` in UZS
  (`DECIMAL(14,2)`), `status` (default `PENDING_MODERATION`), moderation
  fields, lifecycle timestamps, media and reports.
- `ListingMedia`: belongs to a listing; `IMAGE`/`VIDEO`; HTTPS URL; ordering via
  `sortOrder`; `(listingId, sortOrder)` is unique and cascades on delete.
- `Report`: belongs to a listing and a reporter (`User`); reason, details,
  `ReportStatus`, resolution timestamp; one report per user per listing.

Shared enums in `packages/shared/src/enums.ts` intentionally mirror the Prisma
enums; keep both files in sync when changing them.

### Index strategy

| Index                                                   | Query pattern                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| `listing_media(listing_id, sort_order)` unique          | Media ordered per listing (also covers `listing_id` lookups)             |
| `listings(status, created_at DESC, id DESC)`            | Default public feed, newest-first keyset pagination                      |
| `listings(status, category, created_at DESC, id DESC)`  | Category browsing, newest first                                          |
| `listings(status, region, created_at DESC, id DESC)`    | Regional browsing, newest first                                          |
| `listings(status, category, region, price, id)`         | Price range filtering and price-sorted keyset pages in category + region |
| `listings(seller_id, status, created_at DESC, id DESC)` | Seller dashboard / "my listings" by status                               |
| `reports(listing_id, status)`                           | Open reports for a listing                                               |
| `reports(status, created_at DESC, id DESC)`             | Moderation queue, newest first                                           |
| `reports(reporter_id, created_at DESC)`                 | Reports submitted by a user                                              |
| `reports(listing_id, reporter_id)` unique               | Prevents duplicate reports from the same user                            |

Keyset pagination uses `(createdAt, id)` (or the relevant sort key + `id`) so
pages do not drift or degrade like large `OFFSET` scans. The initial migration
is checked in at `apps/api/prisma/migrations/20261225000000_init`.

## API

All endpoints return JSON. Expected failures use a stable error shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid body", "details": [] } }
```

Error codes: `BAD_REQUEST`, `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`,
`NOT_FOUND`, `CONFLICT`, `INVALID_TRANSITION`, `SERVICE_UNAVAILABLE`,
`INTERNAL_ERROR`. `buildApp({ env, prisma?, bot?, moderationNotifier? })` has no
socket side effects so integration tests can use `app.inject()` with injected
dependencies.

### Authentication and roles

- `POST /api/auth/telegram` — body `{ "initData": "<Telegram.WebApp.initData>" }`.
  Verifies the HMAC-SHA256 signature and `auth_date` freshness with
  `verifyTelegramInitData` and `TELEGRAM_BOT_TOKEN`, upserts the `User` by
  `telegramId`, promotes users listed in `ADMIN_TELEGRAM_IDS` /
  `MODERATOR_TELEGRAM_IDS`, and returns
  `{ token, tokenType: "Bearer", expiresAt, user }`. `telegramId` is serialized
  as a decimal string. Invalid initData returns `401`; missing bot token
  returns `503`.
- Session tokens are stateless HS256 tokens signed with `SESSION_SECRET` and
  expire after `SESSION_TTL_SECONDS`. Every authenticated request sends
  `Authorization: Bearer <token>`; the auth hook reloads the user from
  PostgreSQL, so role changes and deleted accounts take effect immediately.
- Roles: `USER`, `MODERATOR`, `ADMIN`. Missing/invalid tokens return `401`;
  authenticated users without the required role receive `403`.
- Health: `GET /api/health` (no database access).

### Listings

| Endpoint                         | Auth   | Behaviour                                                                                                                                                                                                                           |
| -------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/listings`              | Public | Always returns only `ACTIVE` listings (a `status` query value is ignored). Filters: `category`, `sex`, `region`, `district`, `minPrice`, `maxPrice`, `search` (alias `q`), age range, `sort`, `limit` (1–50, default 20), `cursor`. |
| `GET /api/listings/:id`          | Public | Returns the listing by id with seller and ordered media; `404` for unknown ids. Discovery by status stays scoped to the feed (`ACTIVE` only), `/mine`, and moderation endpoints.                                                    |
| `POST /api/listings`             | Bearer | Validates with `createListingSchema` (media included, up to 10 HTTPS items), sets `sellerId` from the session, always starts in `PENDING_MODERATION`, returns `201` and notifies moderators (best effort).                          |
| `GET /api/listings/mine`         | Bearer | The seller's own listings in any status; same filters/sort/cursor as the feed, always scoped to the caller.                                                                                                                         |
| `PATCH /api/listings/:id/status` | Bearer | Body `{ toStatus, rejectionReason? }`; enforces ownership, role and `canTransitionListingStatus` inside a transaction; notifies moderators when the listing enters `PENDING_MODERATION`.                                            |

List responses are `{ "items": [...], "nextCursor": string | null }`. Cursors
are opaque base64url keyset tokens bound to the requested sort (`newest` by
`createdAt`/`id`, or price with `id` tie-breaker); malformed or misused cursors
return `400`. Region/district filters and search are case-insensitive; search
matches title, description, breed, region and district. Listings embed their
seller's public profile and ordered `media`.

### Reports and moderation

- `POST /api/listings/:id/reports` — Bearer; body `{ reason, details? }`.
  Returns `201` with the `OPEN` report. A second report by the same user for the
  same listing returns `409` (unique `(listingId, reporterId)`); unknown listing
  returns `404`.
- `GET /api/moderation/listings` — `MODERATOR` or `ADMIN`; lists the moderation
  queue, defaulting to `status=PENDING_MODERATION` newest-first with cursor
  pagination. Any other status/filter can be passed via the listing filters.
- `POST /api/moderation/listings/:id/decision` — `MODERATOR` or `ADMIN`; body
  `{ "decision": "APPROVE" }` or
  `{ "decision": "REJECT", "rejectionReason": "..." }` (`reason` is accepted as
  an alias). Only `PENDING_MODERATION` listings can be decided (`409` otherwise).
  `APPROVE` sets `ACTIVE` + `publishedAt` and clears rejection; `REJECT` sets
  `REJECTED` + `rejectionReason` and clears `publishedAt`. Returns the updated
  listing. `PATCH /api/listings/:id/status` also allows moderators/admins to
  approve/reject (with `rejectionReason` required by the transition schema).

### Telegram bot

- `createBot({ token, webAppUrl })` (or `createBot(token, webAppUrl?)`) builds
  the grammY bot without starting polling. `/start` replies with an inline
  `web_app` button that opens the Mini App URL.
- When a bot token is configured, `TelegramModerationNotifier` sends an inline
  moderation alert (listing details + `web_app` button pointing at
  `${WEB_APP_URL}?moderation=<listingId>`) to every unique Telegram ID from
  `ADMIN_TELEGRAM_IDS`, `MODERATOR_TELEGRAM_IDS` and users whose database role
  is `MODERATOR`/`ADMIN`. Delivery failures are logged per recipient and never
  fail the listing request; when no token is configured notifications are
  skipped.
- `src/index.ts` loads `.env`, validates env, creates Prisma and the bot, starts
  Fastify, starts grammY long polling when a token exists, and stops both on
  `SIGINT`/`SIGTERM`. Structured logs redact `authorization`, `cookie` and
  `x-telegram-init-data` headers.

## Web skeleton

`apps/web` contains only the Vite + React entrypoint, Tailwind entry CSS, a
configured `QueryClientProvider`, and a guarded Telegram SDK bootstrap. It
renders a single placeholder heading; no product screens or forms were built in
this phase. All required frontend libraries (TanStack Query, React Hook Form,
`@hookform/resolvers`, Zod, `@telegram-apps/sdk-react`) are installed and
type-checked.

## Next steps

1. Mini App screens and forms built on `@chorvabozor/shared` schemas and the
   Phase 2 API (login with initData, browse/filter feed, listing detail,
   create listing, my listings, reporting, moderation queue/decisions).
2. Seller listing editing endpoint using `updateListingSchema` and a media
   upload/storage pipeline.
3. Report review/resolution endpoints and seller-facing moderation decision
   notifications in the bot.
4. Additional automated test coverage (including browser/E2E and CI wiring),
   rate limiting and abuse protection.

# ChorvaBozor

Livestock classifieds as a Telegram Mini App and Bot. This repository is a
pnpm workspaces monorepo with strict TypeScript, shared Zod contracts and a
PostgreSQL/Prisma data layer.

> **Phase 1 status:** foundation only. The workspace, database schema, shared
> listing contracts, API/bot skeleton and health endpoint are in place. Listing
> endpoints, authentication middleware, bot handlers and product UI are not
> implemented yet.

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
│  │     ├─ app.ts                 # Fastify app factory
│  │     ├─ index.ts               # Entrypoint: env, Prisma, bot, HTTP, shutdown
│  │     ├─ bot/bot.ts             # grammY bot factory (no handlers yet)
│  │     ├─ config/env.ts          # Zod-validated environment
│  │     ├─ db/prisma.ts           # PrismaClient factory
│  │     ├─ lib/logger.ts          # Pino/Fastify structured logging
│  │     ├─ modules/health/        # GET /api/health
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
│        ├─ schemas/listing.ts     # Listing Zod schemas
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
# Edit apps/api/.env: set DATABASE_URL and, optionally, TELEGRAM_BOT_TOKEN

# Generate the Prisma client and apply the initial migration
pnpm db:generate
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

| Variable             | Required              | Default       | Notes                                                              |
| -------------------- | --------------------- | ------------- | ------------------------------------------------------------------ |
| `NODE_ENV`           | No                    | `development` | `development`, `test` or `production`                              |
| `HOST`               | No                    | `0.0.0.0`     | HTTP bind address                                                  |
| `PORT`               | No                    | `3000`        | HTTP port                                                          |
| `LOG_LEVEL`          | No                    | `info`        | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`       |
| `DATABASE_URL`       | Yes                   | —             | `postgresql://` or `postgres://` connection string for Prisma      |
| `TELEGRAM_BOT_TOKEN` | Prod; optional in dev | —             | BotFather token (`<bot_id>:<secret>`). Polling is skipped if unset |

Invalid configuration fails fast with every offending variable listed.
`.env` files are git-ignored; only `.env.example` is tracked.

## Root scripts

| Script              | Purpose                                                             |
| ------------------- | ------------------------------------------------------------------- |
| `pnpm dev`          | Build shared, then run API + web dev servers in parallel            |
| `pnpm dev:api`      | Shared build, Prisma generate, then API + bot in watch mode (`tsx`) |
| `pnpm dev:web`      | Shared build, then Vite dev server                                  |
| `pnpm build`        | Topological workspace build (shared → api, web)                     |
| `pnpm typecheck`    | Build shared, then strict `tsc --noEmit` in every package           |
| `pnpm lint`         | ESLint across the repository, zero warnings allowed                 |
| `pnpm format`       | Prettier write                                                      |
| `pnpm format:check` | Prettier check                                                      |
| `pnpm db:generate`  | `prisma generate`                                                   |
| `pnpm db:validate`  | Validate `schema.prisma` (needs `DATABASE_URL` in env)              |
| `pnpm db:format`    | Format `schema.prisma`                                              |
| `pnpm db:migrate`   | `prisma migrate dev` (development)                                  |
| `pnpm db:deploy`    | `prisma migrate deploy` (staging/production)                        |
| `pnpm db:studio`    | Prisma Studio                                                       |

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
  - `listingFilterSchema` — `q`, `category`, `status`, `sex`, `region`,
    `district`, `sellerId`, price range, age range, `sort`
    (`newest` | `price_asc` | `price_desc`), `limit` (1–50, default 20) and
    opaque `cursor` for keyset pagination. Numeric query-string values are
    coerced; blank optional numeric values (`?minPrice=`) are treated as
    absent; ranges are cross-validated; unknown query keys are rejected.
- Helpers: `canTransitionListingStatus(from, to)` and
  `LISTING_STATUS_TRANSITIONS`.
- Input/output TypeScript types for every schema
  (`CreateListingInput` / `CreateListingData`, `UpdateListingInput` /
  `UpdateListingData`, `TransitionListingInput` / `TransitionListingData`,
  `ListingFilterInput` / `ListingFilter`, plus media types).

### Listing lifecycle

| From                 | Allowed next statuses            |
| -------------------- | -------------------------------- |
| `PENDING_MODERATION` | `ACTIVE`, `REJECTED`, `ARCHIVED` |
| `ACTIVE`             | `SOLD`, `ARCHIVED`               |
| `SOLD`               | `ARCHIVED`                       |
| `ARCHIVED`           | `PENDING_MODERATION`             |
| `REJECTED`           | `PENDING_MODERATION`, `ARCHIVED` |

`transitionListingSchema` only validates the request payload. When listing
endpoints are implemented, the service layer must load the current status,
check `canTransitionListingStatus(current, next)` and enforce who may perform
the transition (seller vs moderator) inside a transaction.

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

## API skeleton

- `src/app.ts` exports `buildApp({ env })`, a Fastify factory with no socket
  side effects (ready for integration tests with `app.inject`).
- `src/index.ts` loads `.env`, validates env, creates the Prisma client, starts
  Fastify, starts grammY long polling when a bot token exists, and stops both on
  `SIGINT`/`SIGTERM`.
- Structured JSON logs are emitted by Fastify/Pino with ISO timestamps, a
  `service: "chorvabozor-api"` base and redaction for `authorization`, `cookie`
  and `x-telegram-init-data` headers.
- `GET /api/health` returns liveness information without touching PostgreSQL.
- `src/telegram/init-data.ts` contains a pure
  `verifyTelegramInitData({ initData, botToken, maxAgeSeconds?, nowSeconds? })`
  helper implementing Telegram's HMAC-SHA256 WebAppData validation with
  constant-time comparison, `auth_date` freshness/future-skew checks and user
  payload parsing. It returns a typed `{ valid: true, data }` /
  `{ valid: false, reason }` result. **It is deliberately not wired into any
  route or Fastify hook yet.**
- `createBot(token)` in `src/bot/bot.ts` builds the grammY `Bot` without
  starting it; command/Mini App handlers will be attached in the next phase.

## Web skeleton

`apps/web` contains only the Vite + React entrypoint, Tailwind entry CSS, a
configured `QueryClientProvider`, and a guarded Telegram SDK bootstrap. It
renders a single placeholder heading; no mock screens or product UI were built.
All required frontend libraries (TanStack Query, React Hook Form,
`@hookform/resolvers`, Zod, `@telegram-apps/sdk-react`) are installed and
type-checked, ready for Phase 2 screens.

## Next steps (out of Phase 1 scope)

1. Telegram auth plugin/middleware using `verifyTelegramInitData` + `/api/auth/me`.
2. Listing CRUD, moderation queue, status transitions, report endpoints and
   keyset cursor encoding/decoding.
3. Media upload/storage pipeline and bot handlers (Mini App launch button, notifications).
4. Mini App screens and forms built on `@chorvabozor/shared` schemas.

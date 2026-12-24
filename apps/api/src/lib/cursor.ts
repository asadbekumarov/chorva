import type { ListingSort } from '@chorvabozor/shared';
import { z } from 'zod';

import { validationError } from './errors.js';

/**
 * Opaque keyset-pagination cursors.
 *
 * Each cursor stores the sort key of the last item on the page plus the
 * listing id as a deterministic tie-breaker. Cursors are bound to their sort
 * mode; passing a cursor generated for another sort returns a validation error.
 */

const cursorIdSchema = z.uuid();

const newestCursorSchema = z.strictObject({
  v: z.literal(1),
  sort: z.literal('newest'),
  createdAt: z.iso.datetime(),
  id: cursorIdSchema,
});

const priceCursorSchema = z.strictObject({
  v: z.literal(1),
  sort: z.enum(['price_asc', 'price_desc']),
  price: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/),
  id: cursorIdSchema,
});

export type NewestListingCursor = z.infer<typeof newestCursorSchema>;
export type PriceListingCursor = z.infer<typeof priceCursorSchema>;
export type ListingCursor = NewestListingCursor | PriceListingCursor;

function invalidCursor(): never {
  throw validationError('Invalid cursor', [
    {
      path: 'cursor',
      message: 'Cursor is malformed or does not match the requested sort order',
      code: 'custom',
    },
  ]);
}

function encodeCursor(payload: ListingCursor): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function encodeNewestCursor({ createdAt, id }: { createdAt: Date; id: string }): string {
  return encodeCursor({ v: 1, sort: 'newest', createdAt: createdAt.toISOString(), id });
}

export function encodePriceCursor({
  sort,
  price,
  id,
}: {
  sort: 'price_asc' | 'price_desc';
  price: string;
  id: string;
}): string {
  return encodeCursor({ v: 1, sort, price, id });
}

export function decodeListingCursor(token: string, expectedSort: ListingSort): ListingCursor {
  let raw: unknown;

  try {
    raw = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as unknown;
  } catch {
    invalidCursor();
  }

  if (expectedSort === 'newest') {
    const result = newestCursorSchema.safeParse(raw);
    if (!result.success) {
      invalidCursor();
    }
    return result.data;
  }

  const result = priceCursorSchema.safeParse(raw);
  if (!result.success || result.data.sort !== expectedSort) {
    invalidCursor();
  }
  return result.data;
}

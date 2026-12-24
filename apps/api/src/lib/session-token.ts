import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

/**
 * Stateless HS256 session tokens (JWT shape).
 *
 * Only `sub` (the database user id), `iat` and `exp` are stored. Role checks
 * reload the user from PostgreSQL on every authenticated request, so role
 * changes take effect without waiting for the token to expire or rotating the
 * signing secret.
 */

const JWT_HEADER_SEGMENT = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
  'base64url',
);

const jwtHeaderSchema = z.strictObject({
  alg: z.literal('HS256'),
  typ: z.literal('JWT'),
});

const sessionPayloadSchema = z
  .strictObject({
    sub: z.uuid(),
    iat: z.number().int().nonnegative(),
    exp: z.number().int().positive(),
  })
  .refine((payload) => payload.exp > payload.iat, {
    message: 'Token expiry must be after its issue time',
  });

export type SessionTokenPayload = z.infer<typeof sessionPayloadSchema>;

export type SessionTokenFailureReason =
  'malformed' | 'invalid_signature' | 'invalid_payload' | 'expired';

export type SessionTokenVerificationResult =
  | { valid: true; payload: SessionTokenPayload }
  | { valid: false; reason: SessionTokenFailureReason };

export interface SignSessionTokenInput {
  userId: string;
  secret: string;
  ttlSeconds: number;
  nowSeconds?: number;
}

export interface SignedSessionToken {
  token: string;
  expiresAt: string;
  expiresAtEpochSeconds: number;
}

export interface VerifySessionTokenInput {
  token: string;
  secret: string;
  nowSeconds?: number;
}

function sign(signingInput: string, secret: string): string {
  return createHmac('sha256', secret).update(signingInput).digest('base64url');
}

export function signSessionToken({
  userId,
  secret,
  ttlSeconds,
  nowSeconds = Math.floor(Date.now() / 1_000),
}: SignSessionTokenInput): SignedSessionToken {
  if (!Number.isInteger(ttlSeconds) || ttlSeconds <= 0) {
    throw new RangeError('ttlSeconds must be a positive integer');
  }

  const expiresAtEpochSeconds = nowSeconds + ttlSeconds;
  const payload = sessionPayloadSchema.parse({
    sub: userId,
    iat: nowSeconds,
    exp: expiresAtEpochSeconds,
  });
  const payloadSegment = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signingInput = `${JWT_HEADER_SEGMENT}.${payloadSegment}`;

  return {
    token: `${signingInput}.${sign(signingInput, secret)}`,
    expiresAt: new Date(expiresAtEpochSeconds * 1_000).toISOString(),
    expiresAtEpochSeconds,
  };
}

export function verifySessionToken({
  token,
  secret,
  nowSeconds = Math.floor(Date.now() / 1_000),
}: VerifySessionTokenInput): SessionTokenVerificationResult {
  const segments = token.split('.');

  if (segments.length !== 3) {
    return { valid: false, reason: 'malformed' };
  }

  const [headerSegment, payloadSegment, signatureSegment] = segments;

  if (!headerSegment || !payloadSegment || !signatureSegment) {
    return { valid: false, reason: 'malformed' };
  }

  const signingInput = `${headerSegment}.${payloadSegment}`;
  const expectedSignature = sign(signingInput, secret);
  const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
  const receivedBuffer = Buffer.from(signatureSegment, 'utf8');

  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    return { valid: false, reason: 'invalid_signature' };
  }

  let header: unknown;
  let payload: unknown;

  try {
    header = JSON.parse(Buffer.from(headerSegment, 'base64url').toString('utf8')) as unknown;
    payload = JSON.parse(Buffer.from(payloadSegment, 'base64url').toString('utf8')) as unknown;
  } catch {
    return { valid: false, reason: 'malformed' };
  }

  if (!jwtHeaderSchema.safeParse(header).success) {
    return { valid: false, reason: 'malformed' };
  }

  const payloadResult = sessionPayloadSchema.safeParse(payload);

  if (!payloadResult.success) {
    return { valid: false, reason: 'invalid_payload' };
  }

  if (payloadResult.data.exp <= nowSeconds) {
    return { valid: false, reason: 'expired' };
  }

  return { valid: true, payload: payloadResult.data };
}

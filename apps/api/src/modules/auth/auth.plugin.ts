import type { UserRole } from '@chorvabozor/shared';
import type { User } from '@prisma/client';
import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';

import { forbidden, unauthorized } from '../../lib/errors.js';
import { verifySessionToken } from '../../lib/session-token.js';

export type AuthenticatedUser = User;

declare module 'fastify' {
  interface FastifyInstance {
    /** Requires a valid `Authorization: Bearer <session token>` header. */
    authenticate: preHandlerAsyncHookHandler;
    /**
     * Resolves the session user when an Authorization header is present;
     * allows anonymous requests when the header is absent. A malformed or
     * expired token is still rejected with 401 so clients can re-authenticate.
     */
    optionalAuthenticate: preHandlerAsyncHookHandler;
    /** Authenticates and requires one of the given roles. */
    requireRole: (...roles: UserRole[]) => preHandlerAsyncHookHandler;
  }

  interface FastifyRequest {
    authUser: AuthenticatedUser | null;
  }
}

export interface AuthPluginOptions {
  sessionSecret: string;
  findUserById: (userId: string) => Promise<User | null>;
}

/** Returns the authenticated user or throws 401 (for use after an auth guard). */
export function getAuthUser(request: FastifyRequest): AuthenticatedUser {
  if (request.authUser === null) {
    throw unauthorized();
  }
  return request.authUser;
}

function extractBearerToken(header: string): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

async function resolveRequestUser(
  request: FastifyRequest,
  options: AuthPluginOptions,
  required: boolean,
): Promise<void> {
  const authorization = request.headers.authorization;

  if (authorization === undefined || authorization.trim() === '') {
    if (required) {
      throw unauthorized('Authentication required');
    }
    return;
  }

  const token = extractBearerToken(authorization);
  if (token === null) {
    throw unauthorized('Authorization header must use the Bearer scheme');
  }

  const verification = verifySessionToken({ token, secret: options.sessionSecret });
  if (!verification.valid) {
    throw unauthorized('Invalid or expired session token', { reason: verification.reason });
  }

  // Roles and account existence are reloaded from PostgreSQL on every request
  // so demotions, promotions and deletions take effect immediately.
  const user = await options.findUserById(verification.payload.sub);
  if (user === null) {
    throw unauthorized('Session user no longer exists');
  }

  request.authUser = user;
}

/**
 * Registers request decoration and auth guards directly on the root Fastify
 * instance so every route plugin inherits them without `fastify-plugin`.
 */
export function setupAuth(app: FastifyInstance, options: AuthPluginOptions): void {
  app.decorateRequest('authUser', null);

  app.decorate('authenticate', async (request) => {
    await resolveRequestUser(request, options, true);
  });

  app.decorate('optionalAuthenticate', async (request) => {
    await resolveRequestUser(request, options, false);
  });

  app.decorate('requireRole', (...roles: UserRole[]): preHandlerAsyncHookHandler => {
    return async (request) => {
      await resolveRequestUser(request, options, true);
      const user = getAuthUser(request);
      if (!roles.includes(user.role)) {
        throw forbidden('Insufficient role permissions');
      }
    };
  });
}

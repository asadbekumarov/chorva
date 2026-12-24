import type { z } from 'zod';

import { validationError } from './errors.js';

/**
 * Validates untrusted input (body, query string, route params) with a Zod
 * schema and throws a 400 AppError listing every issue when invalid.
 */
export function parseInput<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
  source: string,
): z.output<TSchema> {
  const result = schema.safeParse(input);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.') || source,
      message: issue.message,
      code: issue.code,
    }));

    throw validationError(`Invalid ${source}`, details);
  }

  return result.data;
}

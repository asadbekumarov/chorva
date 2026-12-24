import { z } from 'zod';

/** Route params for endpoints addressing a single entity by UUID. */
export const idParamsSchema = z.strictObject({
  id: z.uuid(),
});

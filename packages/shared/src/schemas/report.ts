import { z } from 'zod';

import { REPORT_REASONS } from '../enums.js';

export const reportReasonSchema = z.enum(REPORT_REASONS);

export const createReportSchema = z.strictObject({
  reason: reportReasonSchema,
  details: z.string().trim().min(3).max(1_000).optional(),
});

export type CreateReportInput = z.input<typeof createReportSchema>;
export type CreateReportData = z.output<typeof createReportSchema>;

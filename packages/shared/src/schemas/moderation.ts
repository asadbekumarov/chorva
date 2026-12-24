import { z } from 'zod';

export const MODERATION_DECISIONS = ['APPROVE', 'REJECT'] as const;
export type ModerationDecision = (typeof MODERATION_DECISIONS)[number];

const rejectionReasonSchema = z.string().trim().min(3).max(500);

const approveDecisionSchema = z.strictObject({
  decision: z.literal('APPROVE'),
});

const rejectDecisionSchema = z
  .strictObject({
    decision: z.literal('REJECT'),
    rejectionReason: rejectionReasonSchema.optional(),
    /** Alias of `rejectionReason` accepted for client convenience. */
    reason: rejectionReasonSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const hasRejectionReason = value.rejectionReason !== undefined;
    const hasReason = value.reason !== undefined;

    if (!hasRejectionReason && !hasReason) {
      ctx.addIssue({
        code: 'custom',
        path: ['rejectionReason'],
        message: 'A rejection reason is required when rejecting a listing',
      });
    }

    if (hasRejectionReason && hasReason) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'Provide either rejectionReason or reason, not both',
      });
    }
  });

/**
 * Payload for a moderator decision on a listing that is pending moderation.
 *
 * - APPROVE publishes the listing (ACTIVE).
 * - REJECT moves the listing to REJECTED and requires a rejection reason
 *   (`rejectionReason`, or its alias `reason`).
 */
export const moderationDecisionSchema = z.discriminatedUnion('decision', [
  approveDecisionSchema,
  rejectDecisionSchema,
]);

export type ModerationDecisionInput = z.input<typeof moderationDecisionSchema>;
export type ModerationDecisionData = z.output<typeof moderationDecisionSchema>;

/** Extracts the normalized rejection reason from a validated REJECT decision. */
export function getRejectionReason(
  data: Extract<ModerationDecisionData, { decision: 'REJECT' }>,
): string {
  const reason = data.rejectionReason ?? data.reason;
  if (reason === undefined) {
    // Unreachable after schema validation.
    throw new Error('REJECT moderation decision requires a rejection reason');
  }
  return reason;
}

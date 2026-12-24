import type { CreateReportData } from '@chorvabozor/shared';
import { Prisma, type PrismaClient } from '@prisma/client';

import { conflict, notFound } from '../../lib/errors.js';
import { serializeReport, type ReportDto } from '../../lib/serializers.js';

export interface CreateListingReportArgs {
  prisma: PrismaClient;
  listingId: string;
  reporterId: string;
  data: CreateReportData;
}

/**
 * Files an OPEN report against a listing. A user may report the same listing
 * only once (enforced by the unique index; duplicates return 409).
 */
export async function createListingReport({
  prisma,
  listingId,
  reporterId,
  data,
}: CreateListingReportArgs): Promise<ReportDto> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true },
  });

  if (listing === null) {
    throw notFound('Listing not found');
  }

  try {
    const report = await prisma.report.create({
      data: {
        listingId,
        reporterId,
        reason: data.reason,
        details: data.details ?? null,
      },
    });
    return serializeReport(report);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflict('You have already reported this listing');
    }
    throw error;
  }
}

import { createReportSchema } from '@chorvabozor/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';

import { idParamsSchema } from '../../lib/request-schemas.js';
import { parseInput } from '../../lib/validation.js';
import { getAuthUser } from '../auth/auth.plugin.js';
import { createListingReport } from './reports.service.js';

export interface ReportRoutesOptions {
  prisma: PrismaClient;
}

/** Mounted under `/api/listings`, exposing `POST /api/listings/:id/reports`. */
export const reportRoutes: FastifyPluginAsync<ReportRoutesOptions> = async (app, options) => {
  app.post('/:id/reports', { preHandler: [app.authenticate] }, async (request, reply) => {
    const actor = getAuthUser(request);
    const { id } = parseInput(idParamsSchema, request.params, 'params');
    const body = parseInput(createReportSchema, request.body, 'body');

    const report = await createListingReport({
      prisma: options.prisma,
      listingId: id,
      reporterId: actor.id,
      data: body,
    });

    reply.code(201);
    return report;
  });
};

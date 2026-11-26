import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { importerLeadSchema, importerLeadUpdateSchema, LEAD_STATUSES } from '@amazon-trade/shared'
import { requirePlatformRole } from '../../plugins/auth'
import * as service from './service'

export const leadRoutes: FastifyPluginAsyncZod = async (app) => {
  const ctx = app.ctx
  const staff = requirePlatformRole('OPERATIONS', 'COMPLIANCE')
  const params = z.object({ id: z.uuid() })

  /** Público: pré-cadastro de importadores (limite por IP). */
  app.post('/public/importer-leads', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } }, schema: { body: importerLeadSchema, tags: ['leads'] } }, async (req, reply) => {
    await service.submitLead(ctx, req.body, req.ip)
    reply.code(201)
    return { ok: true }
  })

  app.get('/admin/importer-leads', { preHandler: staff, schema: { querystring: z.object({ status: z.enum(LEAD_STATUSES).optional(), search: z.string().trim().max(100).optional() }), tags: ['admin'] } }, async (req) =>
    service.listLeads(ctx, req.query),
  )

  app.get('/admin/importer-leads/export.csv', { preHandler: staff, schema: { tags: ['admin'] } }, async (_req, reply) => {
    reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="pre-cadastros.csv"').header('cache-control', 'private, no-store')
    return reply.send(await service.leadsCsv(ctx))
  })

  app.patch('/admin/importer-leads/:id', { preHandler: staff, schema: { params, body: importerLeadUpdateSchema, tags: ['admin'] } }, async (req) =>
    service.updateLead(ctx, req.auth!, req.params.id, req.body),
  )

  app.post('/admin/importer-leads/:id/invite', { preHandler: staff, schema: { params, tags: ['admin'] } }, async (req) => service.inviteLead(ctx, req.auth!, req.params.id))
}

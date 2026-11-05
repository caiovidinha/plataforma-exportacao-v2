import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import { invoiceInputSchema, issueInvoiceSchema } from '@amazon-trade/shared'
import { notFound } from '../../lib/errors'
import { requireAuth } from '../../plugins/auth'
import { canAccessShipment } from '../shipments/service'
import * as service from './service'

export const invoiceRoutes: FastifyPluginAsyncZod = async (app) => {
  const ctx = app.ctx
  const participant = async (req: FastifyRequest) => {
    await requireAuth(req)
    if (!(await canAccessShipment(ctx, req.auth!, (req.params as { id: string }).id))) throw notFound('shipment_not_found')
  }
  const idParams = z.object({ id: z.uuid() })

  app.get('/shipments/:id/invoices', { preHandler: participant, schema: { params: idParams, tags: ['invoices'] } }, async (req) => service.listInvoices(ctx, req.params.id))

  app.post('/shipments/:id/invoices', { preHandler: participant, schema: { params: idParams, body: invoiceInputSchema, tags: ['invoices'] } }, async (req, reply) => {
    reply.code(201)
    return service.createInvoice(ctx, req.auth!, req.params.id, req.body)
  })

  app.get('/fiscal/status', { preHandler: async (req) => void (await requireAuth(req)), schema: { tags: ['invoices'] } }, async () => service.fiscalStatus(ctx))

  app.post('/shipments/:id/invoices/issue', { preHandler: participant, schema: { params: idParams, body: issueInvoiceSchema, tags: ['invoices'] } }, async (req, reply) => {
    reply.code(201)
    return service.issueInvoice(ctx, req.auth!, req.params.id, req.body)
  })

  app.post('/shipments/:id/invoices/:invoiceId/transmit', { preHandler: participant, schema: { params: z.object({ id: z.uuid(), invoiceId: z.uuid() }), tags: ['invoices'] } }, async (req) =>
    service.transmitInvoice(ctx, req.auth!, req.params.id, req.params.invoiceId),
  )

  app.delete('/shipments/:id/invoices/:invoiceId', { preHandler: participant, schema: { params: z.object({ id: z.uuid(), invoiceId: z.uuid() }), tags: ['invoices'] } }, async (req) =>
    service.cancelInvoice(ctx, req.auth!, req.params.id, req.params.invoiceId),
  )
}

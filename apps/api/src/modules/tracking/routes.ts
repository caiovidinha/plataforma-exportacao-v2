import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { LOCALES, type Locale } from '@amazon-trade/shared'
import { forbidden, notFound } from '../../lib/errors'
import { requireAuth } from '../../plugins/auth'
import { and, eq } from 'drizzle-orm'
import { shipmentDocuments } from '../../db/schema'
import { createSignedFileUrl } from '../files/service'
import { listShipmentDocuments } from '../shipments/documents'
import { canAccessShipment } from '../shipments/service'
import { buildTracking, docLabel, myTracking, shipmentIdByCode } from './service'

const langQ = z.object({ lang: z.enum(LOCALES as [Locale, ...Locale[]]).default('pt') })

/**
 * Rastreio (app de acompanhamento) — SEMPRE autenticado (Bearer do app ou cookie do site):
 * só exportador/importador do pedido e a equipe enxergam um embarque. O código AT-XXXX-XXXX é só uma
 * referência para buscar o embarque; sozinho não dá acesso a nada.
 */
export const trackingRoutes: FastifyPluginAsyncZod = async (app) => {
  const ctx = app.ctx

  app.get(
    '/track/code/:code',
    { preHandler: requireAuth, config: { rateLimit: { max: 30, timeWindow: '1 minute' } }, schema: { params: z.object({ code: z.string().min(6).max(20) }), querystring: langQ, tags: ['tracking'] } },
    async (req) => {
      const id = await shipmentIdByCode(ctx, req.params.code)
      // mesmo 404 para código inexistente e para embarque de outra empresa (não revela que existe)
      if (!id || !(await canAccessShipment(ctx, req.auth!, id))) throw notFound('tracking_not_found', 'Código de rastreio não encontrado')
      return buildTracking(ctx, id, req.query.lang, true)
    },
  )

  app.get('/track/mine', { preHandler: requireAuth, schema: { querystring: langQ, tags: ['tracking'] } }, async (req) => {
    const company = req.auth!.company
    if (!company) throw forbidden('company_required', 'Disponível para contas de exportador ou importador')
    return myTracking(ctx, company, req.query.lang)
  })

  app.get(
    '/track/shipments/:id',
    { preHandler: requireAuth, schema: { params: z.object({ id: z.uuid() }), querystring: langQ, tags: ['tracking'] } },
    async (req) => {
      if (!(await canAccessShipment(ctx, req.auth!, req.params.id))) throw notFound('shipment_not_found')
      const tracking = await buildTracking(ctx, req.params.id, req.query.lang, true)
      const documents = (await listShipmentDocuments(ctx, req.params.id)).map((d) => ({
        id: d.id,
        type: d.type,
        label: docLabel(d.type, req.query.lang),
        fileName: d.fileName,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        createdAt: d.createdAt,
      }))
      return { ...tracking, documents }
    },
  )

  /** Link curto (5 min) para o app abrir o PDF no navegador do aparelho, sem enviar o token de acesso. */
  app.post(
    '/track/shipments/:id/documents/:docId/link',
    { preHandler: requireAuth, schema: { params: z.object({ id: z.uuid(), docId: z.uuid() }), tags: ['tracking'] } },
    async (req) => {
      if (!(await canAccessShipment(ctx, req.auth!, req.params.id))) throw notFound('shipment_not_found')
      const [doc] = await ctx.db
        .select({ fileId: shipmentDocuments.fileId })
        .from(shipmentDocuments)
        .where(and(eq(shipmentDocuments.id, req.params.docId), eq(shipmentDocuments.shipmentId, req.params.id)))
        .limit(1)
      if (!doc) throw notFound('document_not_found')
      return { url: await createSignedFileUrl(ctx, doc.fileId, 300, 'app') }
    },
  )
}

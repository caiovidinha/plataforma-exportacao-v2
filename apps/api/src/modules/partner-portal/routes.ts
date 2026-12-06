import { and, eq } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { partnerActionSubmitSchema, partnerIssueSchema, partnerTrackingUpdateSchema, partnerUserInviteSchema, shipmentDocumentUploadFieldsSchema, type PartnerUserDto } from '@amazon-trade/shared'
import { partners, users } from '../../db/schema'
import { audit } from '../../lib/audit'
import { hashPassword, randomToken } from '../../lib/crypto'
import { AppError, badRequest, conflict, forbidden, notFound, unprocessable } from '../../lib/errors'
import { trySend } from '../../lib/mail'
import { requirePartner, requirePlatformRole } from '../../plugins/auth'
import { createEmailToken } from '../auth/service'
import { applyPartnerEvents } from '../integrations/events'
import { portalActionEvent } from '../integrations/portal'
import { partnerRef } from '../integrations/public-routes'
import type { NormalizedPartnerEvent } from '../integrations/types'
import { getShipmentDocumentFile, uploadShipmentDocumentFromPart } from '../shipments/documents'
import * as service from './service'

const tags = ['partner-portal']
const idParams = z.object({ id: z.uuid() })

/** Portal do parceiro com login (despachante, transportadoras, câmbio, seguradora). */
export const partnerPortalRoutes: FastifyPluginAsyncZod = async (app) => {
  const ctx = app.ctx
  const me = (req: { auth: { partner: service.PortalPartner | null } | null }) => req.auth!.partner!

  const loadRef = async (partnerId: string) => {
    const [row] = await ctx.db.select().from(partners).where(eq(partners.id, partnerId)).limit(1)
    if (!row || !row.active) throw forbidden('not_a_partner')
    return partnerRef(row)
  }

  /** Aplica um evento do parceiro e devolve erro 422 legível se nada foi aplicado. */
  const apply = async (partnerId: string, shipmentId: string, ev: NormalizedPartnerEvent, userId: string, action: string) => {
    const ref = await loadRef(partnerId)
    const result = await applyPartnerEvents(ctx, ref, [ev], { shipmentId, taskKey: ev.taskKey })
    if (result.applied === 0) throw unprocessable(result.skipped[0]?.reason ?? 'not_applied', 'Não foi possível aplicar a atualização')
    await audit(ctx.db, { actorUserId: userId, action: `partner_portal.${action}`, entityType: 'shipment', entityId: shipmentId, meta: { partnerId, taskKey: ev.taskKey ?? null } })
    return { ok: true }
  }

  app.get('/partner-portal/overview', { preHandler: requirePartner, schema: { tags } }, async (req) => service.partnerOverview(ctx, me(req)))

  app.get('/partner-portal/shipments', { preHandler: requirePartner, schema: { tags } }, async (req) => service.listPartnerShipments(ctx, me(req)))

  app.get('/partner-portal/shipments/:id', { preHandler: requirePartner, schema: { params: idParams, tags } }, async (req) => service.partnerShipmentDetail(ctx, me(req), req.params.id))

  app.post(
    '/partner-portal/shipments/:id/actions',
    { preHandler: requirePartner, config: { rateLimit: { max: 120, timeWindow: '1 minute' } }, schema: { params: idParams, body: partnerActionSubmitSchema, tags } },
    async (req) => {
      const partner = me(req)
      await service.assertPartnerShipment(ctx, partner, req.params.id)
      const ev = portalActionEvent(req.body, req.body.taskKey, ctx.now().toISOString(), 'portal do parceiro')
      return apply(partner.id, req.params.id, ev, req.auth!.user.id, req.body.action.toLowerCase())
    },
  )

  app.post(
    '/partner-portal/shipments/:id/tracking',
    { preHandler: requirePartner, config: { rateLimit: { max: 60, timeWindow: '1 minute' } }, schema: { params: idParams, body: partnerTrackingUpdateSchema, tags } },
    async (req) => {
      const partner = me(req)
      if (partner.type !== 'TRANSPORTE_MARITIMO' && partner.type !== 'TRANSPORTE_TERRESTRE') throw forbidden('tracking_not_allowed', 'Só transportadoras atualizam o rastreio')
      await service.assertPartnerShipment(ctx, partner, req.params.id)
      const { note, ...tracking } = req.body
      const clean = Object.fromEntries(Object.entries(tracking).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)))
      if (!Object.keys(clean).length) throw badRequest('tracking_empty', 'Informe ao menos um dado de rastreio')
      const ev: NormalizedPartnerEvent = { type: 'TRACKING_UPDATE', message: note || `${partner.name}: rastreio atualizado`, occurredAt: ctx.now().toISOString(), tracking: clean }
      return apply(partner.id, req.params.id, ev, req.auth!.user.id, 'tracking')
    },
  )

  app.post(
    '/partner-portal/shipments/:id/issue',
    { preHandler: requirePartner, config: { rateLimit: { max: 30, timeWindow: '1 minute' } }, schema: { params: idParams, body: partnerIssueSchema, tags } },
    async (req) => {
      const partner = me(req)
      await service.assertPartnerShipment(ctx, partner, req.params.id)
      const ev: NormalizedPartnerEvent = { type: 'ISSUE_REPORTED', taskKey: req.body.taskKey, message: req.body.message, occurredAt: ctx.now().toISOString() }
      return apply(partner.id, req.params.id, ev, req.auth!.user.id, 'issue')
    },
  )

  app.post('/partner-portal/shipments/:id/documents', { preHandler: requirePartner, schema: { params: idParams, tags, consumes: ['multipart/form-data'] } }, async (req, reply) => {
    const partner = me(req)
    await service.assertPartnerShipment(ctx, partner, req.params.id)
    const part = await req.file()
    if (!part) throw badRequest('file_required', 'Envie um arquivo')
    const raw: Record<string, string> = {}
    for (const [k, v] of Object.entries(part.fields)) {
      const f = v as { value?: unknown; type?: string } | undefined
      if (f && f.type === 'field' && typeof f.value === 'string') raw[k] = f.value
    }
    const fields = shipmentDocumentUploadFieldsSchema.safeParse(raw)
    if (!fields.success) throw badRequest('validation_error', 'Dados inválidos', fields.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })))
    try {
      const doc = await uploadShipmentDocumentFromPart(ctx, req.params.id, part, fields.data, { source: 'PARTNER', partnerId: partner.id, partnerType: partner.type, userId: req.auth!.user.id })
      await audit(ctx.db, { actorUserId: req.auth!.user.id, action: 'partner_portal.document', entityType: 'shipment', entityId: req.params.id, meta: { type: fields.data.type } })
      reply.code(201)
      return { id: doc.id }
    } catch (e) {
      if (e instanceof AppError) throw e
      throw badRequest('upload_failed')
    }
  })

  app.get(
    '/partner-portal/shipments/:id/documents/:docId/download',
    { preHandler: requirePartner, schema: { params: z.object({ id: z.uuid(), docId: z.uuid() }), tags } },
    async (req, reply) => {
      await service.assertPartnerDocument(ctx, me(req), req.params.id, req.params.docId)
      const { file, buffer } = await getShipmentDocumentFile(ctx, req.params.id, req.params.docId)
      reply.header('content-type', file.mimeType).header('content-disposition', `attachment; filename="${encodeURIComponent(file.originalName)}"`)
      return reply.send(buffer)
    },
  )

  // ------------------------------------------------------------ backoffice: acessos ao portal
  const ops = requirePlatformRole('OPERATIONS')
  const toUserDto = (u: typeof users.$inferSelect): PartnerUserDto => ({
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    disabled: !!u.disabledAt,
    createdAt: u.createdAt.toISOString(),
  })

  app.get('/admin/partners/:id/users', { preHandler: ops, schema: { params: idParams, tags: ['admin'] } }, async (req) => {
    const rows = await ctx.db.select().from(users).where(eq(users.partnerId, req.params.id))
    return rows.map(toUserDto)
  })

  app.post('/admin/partners/:id/users', { preHandler: ops, schema: { params: idParams, body: partnerUserInviteSchema, tags: ['admin'] } }, async (req, reply) => {
    const [partner] = await ctx.db.select().from(partners).where(eq(partners.id, req.params.id)).limit(1)
    if (!partner) throw notFound('partner_not_found')
    const [existing] = await ctx.db.select().from(users).where(eq(users.email, req.body.email)).limit(1)
    if (existing && !(existing.disabledAt && !existing.partnerId && existing.platformRole === 'NONE')) throw conflict('email_in_use', 'E-mail já cadastrado')
    const passwordHash = await hashPassword(randomToken(24))
    const [user] = existing
      ? await ctx.db.update(users).set({ fullName: req.body.fullName, passwordHash, partnerId: partner.id, disabledAt: null, failedLogins: 0, lockedUntil: null }).where(eq(users.id, existing.id)).returning()
      : await ctx.db.insert(users).values({ email: req.body.email, fullName: req.body.fullName, passwordHash, partnerId: partner.id, locale: 'pt' }).returning()
    const token = await createEmailToken(ctx, user!.id, 'INVITE', 7 * 24 * 3600)
    const link = `${ctx.config.WEB_ORIGIN.split(',')[0]!.trim()}/reset-password?token=${token}`
    const emailSent = await trySend(ctx.mailer, {
      to: user!.email,
      subject: `Acesso ao portal de parceiros Amazon Trade — ${partner.name}`,
      text: `Olá, ${user!.fullName}.\n\nVocê recebeu acesso ao portal de parceiros da Amazon Trade como ${partner.name}.\nDefina sua senha neste link (válido por 7 dias):\n${link}\n\nNo portal você vê os embarques em que foi acionado, atualiza o status das suas tarefas e envia documentos.`,
    })
    await audit(ctx.db, { actorUserId: req.auth!.user.id, action: 'partner.user_invited', entityType: 'partner', entityId: partner.id, meta: { userId: user!.id } })
    reply.code(201)
    return { ...toUserDto(user!), emailSent }
  })

  app.delete('/admin/partners/:id/users/:userId', { preHandler: ops, schema: { params: z.object({ id: z.uuid(), userId: z.uuid() }), tags: ['admin'] } }, async (req) => {
    const [u] = await ctx.db.select().from(users).where(and(eq(users.id, req.params.userId), eq(users.partnerId, req.params.id))).limit(1)
    if (!u) throw notFound('user_not_found')
    await ctx.db.update(users).set({ disabledAt: ctx.now(), partnerId: null }).where(eq(users.id, u.id))
    await audit(ctx.db, { actorUserId: req.auth!.user.id, action: 'partner.user_removed', entityType: 'partner', entityId: req.params.id, meta: { userId: u.id } })
    return { ok: true }
  })
}

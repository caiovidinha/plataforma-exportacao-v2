import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { PARTNER_TYPES } from '@amazon-trade/shared'
import { setAuthCookies } from '../../plugins/auth'
import { startDemoSession } from '../auth/service'
import { assertDemo, demoPartnerUserId, demoUserId, ensureDemoWorld, partnerStep, portalLink } from './service'

const tags = ['demo']
const idParams = z.object({ id: z.uuid() })

/** Modo demonstração (DEMO_MODE=true). Fora dele, tudo aqui responde 404 — exceto o status. */
export const demoRoutes: FastifyPluginAsyncZod = async (app) => {
  const ctx = app.ctx
  const guard = async () => assertDemo(ctx)

  app.get('/demo/status', { schema: { tags } }, async () => ({ enabled: ctx.config.DEMO_MODE }))

  app.post('/demo/prepare', { preHandler: guard, config: { rateLimit: { max: 20, timeWindow: '1 minute' } }, schema: { tags } }, async () => ensureDemoWorld(ctx))

  app.post(
    '/demo/session',
    { preHandler: guard, config: { rateLimit: { max: 30, timeWindow: '1 minute' } }, schema: { body: z.object({ actor: z.enum(['IMPORTER', 'EXPORTER', 'DESPACHANTE', 'TRANSPORTE_MARITIMO', 'TRANSPORTE_TERRESTRE', 'CAMBIO', 'SEGURO']) }), tags } },
    async (req, reply) => {
      const actor = req.body.actor
      const userId = actor === 'IMPORTER' || actor === 'EXPORTER' ? await demoUserId(ctx, actor) : await demoPartnerUserId(ctx, actor)
      const session = await startDemoSession(ctx, userId, { ip: req.ip, userAgent: String(req.headers['user-agent'] ?? '') })
      setAuthCookies(ctx, reply, session.access, session.refresh)
      return { ok: true }
    },
  )

  app.post(
    '/demo/shipments/:id/partner-step',
    { preHandler: guard, config: { rateLimit: { max: 120, timeWindow: '1 minute' } }, schema: { params: idParams, body: z.object({ taskKey: z.string().max(60).optional() }).optional(), tags } },
    async (req) => partnerStep(ctx, req.params.id, req.body?.taskKey),
  )

  app.post(
    '/demo/shipments/:id/portal-link',
    { preHandler: guard, config: { rateLimit: { max: 20, timeWindow: '1 minute' } }, schema: { params: idParams, body: z.object({ partnerType: z.enum(PARTNER_TYPES) }), tags } },
    async (req) => portalLink(ctx, req.params.id, req.body.partnerType),
  )
}

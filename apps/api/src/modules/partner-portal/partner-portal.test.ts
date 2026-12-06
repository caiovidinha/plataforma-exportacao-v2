import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PartnerPortalOverviewDto, PartnerPortalShipmentDetailDto, PartnerPortalShipmentDto, PartnerType, SessionUser } from '@amazon-trade/shared'
import { users } from '../../db/schema'
import { hashPassword } from '../../lib/crypto'
import { bearer, loginToken, makeTestApp, PASSWORD, registerUser, uniqueEmail, type TestApp } from '../../test/helpers'
import { createActor, createConfirmedShipment, createPartner, createPublishedProduct, multipartBody, PDF, seedSampleTariffs, type Actor } from '../../test/fixtures'

let t: TestApp
let exporter: Actor
let importer: Actor
let shipmentId: string
const h: Partial<Record<PartnerType | 'OTHER_DESPACHANTE', Record<string, string>>> = {}

async function partnerUser(type: PartnerType, partnerId: string) {
  const email = uniqueEmail(type.toLowerCase())
  await t.ctx.db.insert(users).values({ email, fullName: `Usuário ${type}`, passwordHash: await hashPassword(PASSWORD), partnerId, emailVerifiedAt: new Date(), locale: 'pt' })
  return bearer(await loginToken(t, email))
}

const get = (url: string, headers?: Record<string, string>) => t.app.inject({ method: 'GET', url, headers })
const post = (url: string, headers: Record<string, string> | undefined, payload: unknown) => t.app.inject({ method: 'POST', url, headers, payload: payload as never })

beforeAll(async () => {
  t = await makeTestApp()
  await seedSampleTariffs(t)
  exporter = await createActor(t, { type: 'EXPORTER', approved: true })
  importer = await createActor(t, { type: 'IMPORTER', approved: true })
  for (const type of ['DESPACHANTE', 'TRANSPORTE_MARITIMO', 'TRANSPORTE_TERRESTRE', 'CAMBIO', 'SEGURO'] as const) {
    const { partner } = await createPartner(t, { type, mode: 'MANUAL', adapter: 'manual' })
    h[type] = await partnerUser(type, partner.id)
  }
  // segundo despachante: nunca acionado neste embarque
  const other = await createPartner(t, { type: 'DESPACHANTE', mode: 'MANUAL', adapter: 'manual' })
  h.OTHER_DESPACHANTE = await partnerUser('DESPACHANTE', other.partner.id)
  const product = await createPublishedProduct(t, exporter)
  shipmentId = (await createConfirmedShipment(t, { exporter, importer, productId: product.id })).shipmentId
})
afterAll(async () => {
  await t.close()
})

describe('portal do parceiro (com login)', () => {
  it('identifica o usuário como parceiro na sessão', async () => {
    const me = (await get('/auth/me', h.DESPACHANTE)).json() as SessionUser
    expect(me.partner?.type).toBe('DESPACHANTE')
    expect(me.company).toBeNull()
  })

  it('mostra só os embarques e as tarefas do próprio parceiro', async () => {
    const overview = (await get('/partner-portal/overview', h.DESPACHANTE)).json() as PartnerPortalOverviewDto
    expect(overview.partner.type).toBe('DESPACHANTE')
    expect(overview.pending.map((p) => p.task.key)).toContain('CUSTOMS_PROCESS_OPENED')
    const list = (await get('/partner-portal/shipments', h.DESPACHANTE)).json() as PartnerPortalShipmentDto[]
    expect(list).toHaveLength(1)
    expect(list[0]!.tasks.every((task) => task.partnerType === 'DESPACHANTE')).toBe(true)

    const detail = (await get(`/partner-portal/shipments/${shipmentId}`, h.DESPACHANTE)).json() as PartnerPortalShipmentDetailDto
    expect((detail.request.payload.shipment as { number: string }).number).toBe(detail.number)
    expect(detail.events.length).toBeGreaterThan(0)

    // outro despachante não vê nada, e empresas não entram no portal
    expect(((await get('/partner-portal/shipments', h.OTHER_DESPACHANTE)).json() as unknown[]).length).toBe(0)
    expect((await get(`/partner-portal/shipments/${shipmentId}`, h.OTHER_DESPACHANTE)).statusCode).toBe(404)
    expect((await get('/partner-portal/overview', exporter.h)).statusCode).toBe(403)
  })

  it('aceita e conclui as próprias tarefas, mas não as de outro tipo de parceiro', async () => {
    const url = `/partner-portal/shipments/${shipmentId}/actions`
    expect((await post(url, h.DESPACHANTE, { action: 'ACCEPT', taskKey: 'CUSTOMS_PROCESS_OPENED', reference: 'PROC-77' })).statusCode).toBe(200)
    expect((await post(url, h.DESPACHANTE, { action: 'UPDATE_STATUS', taskKey: 'CUSTOMS_PROCESS_OPENED', taskStatus: 'DONE' })).statusCode).toBe(200)
    expect((await post(url, h.DESPACHANTE, { action: 'UPDATE_STATUS', taskKey: 'MARITIME_BOOKING_CONFIRMED', taskStatus: 'DONE' })).statusCode).toBe(422)
    const list = (await get('/partner-portal/shipments', h.DESPACHANTE)).json() as PartnerPortalShipmentDto[]
    expect(list[0]!.tasks.find((task) => task.key === 'CUSTOMS_PROCESS_OPENED')!.status).toBe('DONE')
  })

  it('só transportadoras atualizam o rastreio', async () => {
    const url = `/partner-portal/shipments/${shipmentId}/tracking`
    expect((await post(url, h.DESPACHANTE, { vesselName: 'X' })).statusCode).toBe(403)
    expect((await post(url, h.TRANSPORTE_MARITIMO, { vesselName: 'MV TESTE', voyage: '12N', etd: '2026-12-20' })).statusCode).toBe(200)
    const s = (await get(`/shipments/${shipmentId}`, exporter.h)).json()
    expect(s.tracking).toMatchObject({ vesselName: 'MV TESTE', voyage: '12N', etd: '2026-12-20' })
  })

  it('envia documentos e só mostra a cada parceiro os documentos de que ele precisa', async () => {
    const mp = multipartBody({ type: 'INSURANCE_POLICY' }, { name: 'apolice.pdf', buffer: PDF })
    const up = await t.app.inject({ method: 'POST', url: `/partner-portal/shipments/${shipmentId}/documents`, headers: { ...h.SEGURO, ...mp.headers }, payload: mp.payload })
    expect(up.statusCode).toBe(201)
    const docId = up.json().id as string
    expect((await get(`/partner-portal/shipments/${shipmentId}/documents/${docId}/download`, h.SEGURO)).statusCode).toBe(200)
    expect((await get(`/partner-portal/shipments/${shipmentId}/documents/${docId}/download`, h.DESPACHANTE)).statusCode).toBe(404)
    const seen = (await get(`/partner-portal/shipments/${shipmentId}`, h.TRANSPORTE_TERRESTRE)).json() as PartnerPortalShipmentDetailDto
    expect(seen.documents.some((d) => d.id === docId)).toBe(false)
  })

  it('relata problema numa tarefa (bloqueia e avisa operações)', async () => {
    const r = await post(`/partner-portal/shipments/${shipmentId}/issue`, h.TRANSPORTE_TERRESTRE, { taskKey: 'LAND_TRANSPORT_SCHEDULED', message: 'Caminhão indisponível na data pedida' })
    expect(r.statusCode).toBe(200)
    const list = (await get('/partner-portal/shipments', h.TRANSPORTE_TERRESTRE)).json() as PartnerPortalShipmentDto[]
    expect(list[0]!.tasks.find((task) => task.key === 'LAND_TRANSPORT_SCHEDULED')!.status).toBe('BLOCKED')
  })

  it('backoffice dá e retira acesso ao portal', async () => {
    const { email } = await registerUser(t)
    await t.ctx.db.update(users).set({ platformRole: 'OPERATIONS', emailVerifiedAt: new Date() }).where(eq(users.email, email))
    const ops = bearer(await loginToken(t, email))
    const { partner } = await createPartner(t, { type: 'CAMBIO', mode: 'MANUAL', adapter: 'manual' })
    const inv = await post(`/admin/partners/${partner.id}/users`, ops, { email: 'Fx.Team@Banco.test', fullName: 'Equipe Câmbio' })
    expect(inv.statusCode).toBe(201)
    expect(inv.json().email).toBe('fx.team@banco.test')
    expect((await post(`/admin/partners/${partner.id}/users`, ops, { email: 'fx.team@banco.test', fullName: 'Repetido' })).statusCode).toBe(409)
    const list = (await get(`/admin/partners/${partner.id}/users`, ops)).json() as { id: string }[]
    expect(list).toHaveLength(1)
    const del = await t.app.inject({ method: 'DELETE', url: `/admin/partners/${partner.id}/users/${list[0]!.id}`, headers: ops })
    expect(del.statusCode).toBe(200)
    expect((await post(`/admin/partners/${partner.id}/users`, h.CAMBIO, { email: 'x@y.test', fullName: 'Intruso' })).statusCode).toBe(403)
  })
})

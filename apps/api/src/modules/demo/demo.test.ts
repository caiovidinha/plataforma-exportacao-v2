import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ShipmentDto, TrackingDto } from '@amazon-trade/shared'
import { partners, users } from '../../db/schema'
import { makeTestApp, PASSWORD, type TestApp } from '../../test/helpers'
import { createActor, createConfirmedShipment, createPartner, createPublishedProduct, seedSampleTariffs, type Actor } from '../../test/fixtures'
import { DEMO_ACCOUNTS } from './service'

let t: TestApp
let exporter: Actor
let importer: Actor
let shipmentId: string

const post = (url: string, payload?: unknown, headers: Record<string, string> = {}) => t.app.inject({ method: 'POST', url, payload: payload as never, headers })
const get = (url: string, headers: Record<string, string> = {}) => t.app.inject({ method: 'GET', url, headers })

beforeAll(async () => {
  t = await makeTestApp()
  await seedSampleTariffs(t)
  exporter = await createActor(t, { type: 'EXPORTER', approved: true })
  importer = await createActor(t, { type: 'IMPORTER', approved: true })
  await t.ctx.db.update(users).set({ email: DEMO_ACCOUNTS.EXPORTER }).where(eq(users.id, exporter.userId))
  await t.ctx.db.update(users).set({ email: DEMO_ACCOUNTS.IMPORTER }).where(eq(users.id, importer.userId))
  await createPublishedProduct(t, exporter, { name: 'Castanha-do-Brasil Crua In Natura' })
  // um parceiro simulado (sandbox) já existente deve ser desligado pelo modo demonstração
  await createPartner(t, { type: 'SEGURO', adapter: 'sandbox', key: 'sandbox-seguro' })
})
afterAll(async () => {
  await t.close()
})

describe('modo demonstração', () => {
  it('fica fechado (404) sem DEMO_MODE', async () => {
    expect((await get('/demo/status')).json()).toEqual({ enabled: false })
    expect((await post('/demo/prepare')).statusCode).toBe(404)
    expect((await post('/demo/session', { actor: 'IMPORTER' })).statusCode).toBe(404)
  })

  it('prepara o ambiente e abre sessões das contas de demonstração', async () => {
    t.ctx.config.DEMO_MODE = true
    const prep = await post('/demo/prepare')
    expect(prep.statusCode).toBe(200)
    expect(prep.json().product.name).toMatch(/Crua/)
    const active = await t.ctx.db.select().from(partners).where(eq(partners.active, true))
    expect(active.map((p) => p.key).sort()).toEqual(['atlantico-sul', 'guajara-despachos', 'ponte-cambio', 'rio-mar-seguros', 'via-norte'])

    const s = await post('/demo/session', { actor: 'EXPORTER' })
    expect(s.statusCode).toBe(200)
    const cookie = String(s.headers['set-cookie'])
    expect(cookie).toMatch(/at_access=/)
    const access = cookie.match(/at_access=([^;]+)/)![1]!
    const me = (await get('/auth/me', { cookie: `at_access=${access}` })).json()
    expect(me.email).toBe(DEMO_ACCOUNTS.EXPORTER)
  })

  it('conduz o embarque de ponta a ponta como os parceiros fariam', async () => {
    const productId = (await post('/demo/prepare')).json().product.id
    shipmentId = (await createConfirmedShipment(t, { exporter, importer, productId })).shipmentId
    const step = async () => (await post(`/demo/shipments/${shipmentId}/partner-step`, {})).json() as { taskKey: string | null; stageDone: boolean; shipment: ShipmentDto }

    let r = await step()
    expect(r.taskKey).toBeTruthy()
    for (let i = 0; i < 10 && r.shipment.stage === 'NEGOCIO'; i++) r = await step()
    expect(r.shipment.stage).toBe('MERCADORIA_PRONTA')
    expect(r.shipment.tracking.vesselName).toBe('MV RIO TAPAJÓS')

    // a nota fiscal é tarefa do exportador: os parceiros concluem as deles, mas a etapa só avança com ela
    for (let i = 0; i < 6; i++) r = await step()
    expect(r.shipment.stage).toBe('MERCADORIA_PRONTA')
    expect(r.taskKey).toBeNull()
    const inv = await t.app.inject({ method: 'PATCH', url: `/shipments/${shipmentId}/tasks/INVOICE_ISSUED`, headers: exporter.h, payload: { status: 'DONE' } })
    expect(inv.statusCode).toBe(200)

    for (let i = 0; i < 20 && r.shipment.status === 'IN_PROGRESS'; i++) r = await step()
    expect(r.shipment.status).toBe('COMPLETED')
    const docs = (await get(`/shipments/${shipmentId}/documents`, exporter.h)).json() as { type: string }[]
    expect(docs.map((d) => d.type).sort()).toEqual(['BILL_OF_LADING', 'CONTRACT', 'DU_E', 'FX_CONTRACT', 'INSURANCE_POLICY', 'LAB_REPORT_AFLATOXIN', 'PACKING_LIST', 'PHYTOSANITARY_CERTIFICATE', 'SWIFT_PROOF'])
  })

  it('gera o link do portal do parceiro e recusa embarques fora da demonstração', async () => {
    const link = (await post(`/demo/shipments/${shipmentId}/portal-link`, { partnerType: 'DESPACHANTE' })).json()
    expect(link.path).toMatch(/^\/partner\//)
    expect(link.partner).toBe('Guajará Despachos Aduaneiros')

    const other = await createActor(t, { type: 'IMPORTER', approved: true })
    const productId = (await post('/demo/prepare')).json().product.id
    const foreign = (await createConfirmedShipment(t, { exporter, importer: other, productId })).shipmentId
    expect((await post(`/demo/shipments/${foreign}/partner-step`, {})).statusCode).toBe(404)
  })
})

describe('rastreio', () => {
  it('exige login: o código só encontra embarques da própria empresa', async () => {
    const s = (await get(`/shipments/${shipmentId}`, importer.h)).json() as ShipmentDto
    expect(s.trackingCode).toMatch(/^AT-[2-9A-Z]{4}-[2-9A-Z]{4}$/)
    const loose = encodeURIComponent(s.trackingCode!.toLowerCase().replace(/-/g, ' '))

    // sem login: não existe rastreio público
    expect((await get(`/public/track/${loose}`)).statusCode).toBe(404)
    expect((await get(`/track/code/${loose}`)).statusCode).toBe(401)

    // participante: vê tudo, em qualquer idioma e formato digitado
    const res = await get(`/track/code/${loose}?lang=en`, importer.h)
    expect(res.statusCode).toBe(200)
    const tr = res.json() as TrackingDto
    expect(tr.number).toBe(s.number)
    expect(tr.shipmentId).toBe(shipmentId)
    expect(tr.importer).toBeTruthy()
    expect(tr.progress).toBe(100)
    expect(tr.stages.map((x) => x.state)).toEqual(['done', 'done', 'done', 'done', 'done'])
    expect(tr.stages[0]!.title).toBe('Deal')
    expect(tr.events.some((e) => e.title === 'Document available: Bill of Lading (BL)')).toBe(true)
    expect(tr.vessel).toMatchObject({ name: 'MV RIO TAPAJÓS', statusLabel: 'Arrived at destination port' })

    // outra empresa: mesmo 404 de código inexistente
    const outsider = await createActor(t, { type: 'IMPORTER', approved: true })
    expect((await get(`/track/code/${loose}`, outsider.h)).statusCode).toBe(404)
    expect((await get('/track/code/AT-ZZZZ-ZZZZ', importer.h)).statusCode).toBe(404)
    expect((await get('/track/code/nao-e-codigo', importer.h)).statusCode).toBe(404)
  })

  it('lista os embarques da empresa no app (token) com documentos', async () => {
    const tok = await post('/auth/token', { email: DEMO_ACCOUNTS.IMPORTER, password: PASSWORD })
    expect(tok.statusCode).toBe(200)
    const { accessToken, refreshToken } = tok.json()
    expect(tok.headers['set-cookie']).toBeUndefined()
    const mine = (await get('/track/mine?lang=es', { authorization: `Bearer ${accessToken}` })).json() as TrackingDto[]
    expect(mine.length).toBe(1)
    expect(mine.every((m) => m.importer)).toBe(true)
    const detail = (await get(`/track/shipments/${shipmentId}?lang=pt`, { authorization: `Bearer ${accessToken}` })).json()
    const due = detail.documents.find((d: { type: string }) => d.type === 'DU_E')
    expect(due.label).toBe('DU-E (declaração de exportação)')
    const link = (await post(`/track/shipments/${shipmentId}/documents/${due.id}/link`, {}, { authorization: `Bearer ${accessToken}` })).json()
    const pdf = await get(new URL(link.url).pathname.replace(/^\/api/, ''))
    expect(pdf.statusCode).toBe(200)
    expect(pdf.headers['content-type']).toMatch(/pdf/)

    const refreshed = await post('/auth/token/refresh', { refreshToken })
    expect(refreshed.statusCode).toBe(200)
    expect(refreshed.json().refreshToken).not.toBe(refreshToken)
    // reuso do refresh antigo revoga a família
    expect((await post('/auth/token/refresh', { refreshToken })).statusCode).toBe(401)
    expect((await post('/auth/token/refresh', { refreshToken: refreshed.json().refreshToken })).statusCode).toBe(401)
  })
})

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isValidNfeKey } from '@amazon-trade/shared'
import { loginToken, makeTestApp, PASSWORD, type TestApp } from '../../test/helpers'
import { createActor, createConfirmedShipment, createPublishedProduct, seedSampleTariffs, type Actor } from '../../test/fixtures'

let t: TestApp
let exporter: Actor
let importer: Actor
let ops: Actor
let shipmentId: string

/** Gera uma chave de acesso válida (43 dígitos + DV módulo 11). */
function nfeKey(seed: number) {
  const base = `3526${String(seed).padStart(39, '0')}`.slice(0, 43)
  let sum = 0
  let w = 2
  for (let i = 42; i >= 0; i--) {
    sum += Number(base[i]) * w
    w = w === 9 ? 2 : w + 1
  }
  const r = sum % 11
  return base + String(r < 2 ? 0 : 11 - r)
}

const post = (a: Actor, payload: Record<string, unknown>) => t.app.inject({ method: 'POST', url: `/shipments/${shipmentId}/invoices`, headers: a.h, payload })
const nfe = (over: Record<string, unknown> = {}) => ({ kind: 'NF_E', number: '1234', series: '1', accessKey: nfeKey(1), issueDate: '2026-03-10', amount: 650000, currency: 'BRL', ...over })

beforeAll(async () => {
  t = await makeTestApp()
  await seedSampleTariffs(t)
  exporter = await createActor(t, { type: 'EXPORTER', approved: true })
  importer = await createActor(t, { type: 'IMPORTER', approved: true })
  ops = await createActor(t, { type: 'IMPORTER', platformRole: 'OPERATIONS' })
  const productId = (await createPublishedProduct(t, exporter)).id
  shipmentId = (await createConfirmedShipment(t, { exporter, importer, productId })).shipmentId
})
afterAll(async () => {
  await t.close()
})

describe('cadastro de notas do embarque', () => {
  it('valida a chave de acesso da NF-e (44 dígitos + dígito verificador)', async () => {
    expect(isValidNfeKey(nfeKey(7))).toBe(true)
    expect(isValidNfeKey(nfeKey(7).slice(0, 43) + '0'.replace(/0/, String((Number(nfeKey(7)[43]) + 1) % 10)))).toBe(false)
    expect((await post(exporter, nfe({ accessKey: '123' }))).json().error.code).toBe('validation_error')
    expect((await post(exporter, nfe({ accessKey: undefined }))).statusCode).toBe(400)
    expect((await post(exporter, { kind: 'COMMERCIAL_INVOICE', number: 'INV-1', accessKey: nfeKey(2), issueDate: '2026-03-10', amount: 100, currency: 'USD' })).statusCode).toBe(400)
  })

  it('exportador cadastra a NF-e: lista, conclui a tarefa "Nota fiscal emitida" e registra na timeline', async () => {
    const res = await post(exporter, nfe())
    expect(res.statusCode, res.body).toBe(201)
    expect(res.json()).toMatchObject({ kind: 'NF_E', number: '1234', amount: 650000, currency: 'BRL', status: 'ACTIVE' })

    const shipment = (await t.app.inject({ method: 'GET', url: `/shipments/${shipmentId}`, headers: ops.h })).json()
    expect(shipment.tasks.find((x: { key: string }) => x.key === 'INVOICE_ISSUED').status).toBe('DONE')
    const events = (await t.app.inject({ method: 'GET', url: `/shipments/${shipmentId}/events`, headers: ops.h })).json()
    expect(events.some((e: { type: string }) => e.type === 'INVOICE_REGISTERED')).toBe(true)

    // chave duplicada
    expect((await post(exporter, nfe({ number: '9999' }))).json().error.code).toBe('invoice_key_in_use')
  })

  it('fatura comercial (invoice) não exige chave; importador só consulta; operação cadastra', async () => {
    expect((await post(exporter, { kind: 'COMMERCIAL_INVOICE', number: 'INV-2026-01', issueDate: '2026-03-12', amount: 131530, currency: 'USD' })).statusCode).toBe(201)
    expect((await post(importer, { kind: 'COMMERCIAL_INVOICE', number: 'X', issueDate: '2026-03-12', amount: 1, currency: 'USD' })).statusCode).toBe(403)
    expect((await post(ops, { kind: 'PROFORMA', number: 'PF-1', issueDate: '2026-03-01', amount: 5, currency: 'EUR' })).statusCode).toBe(201)

    const list = (await t.app.inject({ method: 'GET', url: `/shipments/${shipmentId}/invoices`, headers: importer.h })).json()
    expect(list).toHaveLength(3)
    const outsider = await createActor(t, { type: 'IMPORTER', approved: true })
    expect((await t.app.inject({ method: 'GET', url: `/shipments/${shipmentId}/invoices`, headers: outsider.h })).statusCode).toBe(404)
  })

  it('cancelamento mantém o histórico (status CANCELLED)', async () => {
    const list = (await t.app.inject({ method: 'GET', url: `/shipments/${shipmentId}/invoices`, headers: exporter.h })).json()
    const target = list.find((i: { kind: string }) => i.kind === 'PROFORMA')
    expect((await t.app.inject({ method: 'DELETE', url: `/shipments/${shipmentId}/invoices/${target.id}`, headers: importer.h })).statusCode).toBe(403)
    const res = await t.app.inject({ method: 'DELETE', url: `/shipments/${shipmentId}/invoices/${target.id}`, headers: exporter.h })
    expect(res.json().status).toBe('CANCELLED')
    const after = (await t.app.inject({ method: 'GET', url: `/shipments/${shipmentId}/invoices`, headers: exporter.h })).json()
    expect(after.find((i: { id: string }) => i.id === target.id).status).toBe('CANCELLED')
  })
})

describe('emissão de NF-e pela plataforma', () => {
  let sid: string
  let invoiceId: string
  const url = (p = '') => `/shipments/${sid}/invoices${p}`
  const task = async () => (await t.app.inject({ method: 'GET', url: `/shipments/${sid}`, headers: ops.h })).json().tasks.find((x: { key: string }) => x.key === 'INVOICE_ISSUED')

  beforeAll(async () => {
    const productId = (await createPublishedProduct(t, exporter)).id
    sid = (await createConfirmedShipment(t, { exporter, importer, productId })).shipmentId
  })

  it('sem SEFAZ gera NF-e PROVISÓRIA: sem chave, com PDF nos documentos e sem concluir a tarefa fiscal', async () => {
    const st = (await t.app.inject({ method: 'GET', url: '/fiscal/status', headers: exporter.h })).json()
    expect(st).toMatchObject({ sefazAvailable: false, willIssue: 'PROVISIONAL' })

    expect((await t.app.inject({ method: 'POST', url: url('/issue'), headers: importer.h, payload: {} })).statusCode).toBe(403)
    const res = await t.app.inject({ method: 'POST', url: url('/issue'), headers: exporter.h, payload: { cfop: '7101' } })
    expect(res.statusCode, res.body).toBe(201)
    const inv = res.json()
    expect(inv).toMatchObject({ kind: 'NF_E', origin: 'PLATFORM', fiscalStatus: 'PROVISIONAL', accessKey: null, protocol: null, currency: 'USD' })
    expect(inv.number).toMatch(/^NFP-\d{4}-\d{6}$/)
    expect(inv.documentId).toBeTruthy()
    invoiceId = inv.id

    const docs = (await t.app.inject({ method: 'GET', url: `/shipments/${sid}/documents`, headers: importer.h })).json()
    const doc = docs.find((d: { id: string }) => d.id === inv.documentId)
    expect(doc).toMatchObject({ type: 'NF_E', mimeType: 'application/pdf' })
    expect(doc.note).toContain('PROVISÓRIA')
    expect((await task()).status).not.toBe('DONE')

    // uma só NF-e ativa por embarque
    expect((await t.app.inject({ method: 'POST', url: url('/issue'), headers: exporter.h, payload: {} })).json().error.code).toBe('nfe_already_issued')
  })

  it('transmitir à SEFAZ indisponível retorna 503 e mantém a nota provisória', async () => {
    const res = await t.app.inject({ method: 'POST', url: url(`/${invoiceId}/transmit`), headers: exporter.h })
    expect(res.statusCode).toBe(503)
    expect(res.json().error.code).toBe('sefaz_unavailable')
    const list = (await t.app.inject({ method: 'GET', url: url(), headers: exporter.h })).json()
    expect(list.find((i: { id: string }) => i.id === invoiceId).fiscalStatus).toBe('PROVISIONAL')
  })

  it('com a SEFAZ disponível a nota provisória é autorizada: chave, protocolo, DANFE e tarefa concluída', async () => {
    const key = nfeKey(77)
    t.ctx.fiscalSefaz = {
      name: 'SEFAZ',
      status: () => ({ available: true }),
      issue: async () => ({ status: 'AUTHORIZED', number: '5001', series: '1', accessKey: key, protocol: '135260000000001' }),
    }
    try {
      const res = await t.app.inject({ method: 'POST', url: url(`/${invoiceId}/transmit`), headers: exporter.h })
      expect(res.statusCode, res.body).toBe(200)
      expect(res.json()).toMatchObject({ fiscalStatus: 'AUTHORIZED', accessKey: key, protocol: '135260000000001', number: '5001' })
      expect((await task()).status).toBe('DONE')
      // autorizada não pode ser cancelada localmente nem retransmitida
      expect((await t.app.inject({ method: 'DELETE', url: url(`/${invoiceId}`), headers: exporter.h })).json().error.code).toBe('nfe_cancel_requires_sefaz')
      expect((await t.app.inject({ method: 'POST', url: url(`/${invoiceId}/transmit`), headers: exporter.h })).statusCode).toBe(409)
    } finally {
      delete t.ctx.fiscalSefaz
    }
  })

  it('FISCAL_MODE=SEFAZ sem conexão recusa emitir (não cai para provisória)', async () => {
    const productId = (await createPublishedProduct(t, exporter)).id
    const other = (await createConfirmedShipment(t, { exporter, importer, productId })).shipmentId
    const prev = t.ctx.config.FISCAL_MODE
    t.ctx.config.FISCAL_MODE = 'SEFAZ'
    try {
      const res = await t.app.inject({ method: 'POST', url: `/shipments/${other}/invoices/issue`, headers: exporter.h, payload: {} })
      expect(res.statusCode).toBe(503)
    } finally {
      t.ctx.config.FISCAL_MODE = prev
    }
  })
})

describe('pré-cadastro de importadores', () => {
  const payload = { companyName: 'Hamburg Nuts GmbH', country: 'DE', taxId: 'DE999888777', contactName: 'Anna Schmidt', email: 'anna@hamburgnuts.example', locale: 'en' }

  it('só a equipe faz o pré-cadastro; país precisa ser estrangeiro', async () => {
    for (const a of [exporter, importer]) expect((await t.app.inject({ method: 'POST', url: '/admin/importers/pre-register', headers: a.h, payload })).statusCode).toBe(403)
    expect((await t.app.inject({ method: 'POST', url: '/admin/importers/pre-register', headers: ops.h, payload: { ...payload, country: 'BR' } })).statusCode).toBe(400)
  })

  it('cria empresa em rascunho + convite por e-mail; contato ativa pelo link e conclui o fluxo normal', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/admin/importers/pre-register', headers: ops.h, payload })
    expect(res.statusCode, res.body).toBe(201)
    expect(res.json()).toMatchObject({ legalName: 'Hamburg Nuts GmbH', onboardingStatus: 'DRAFT', activated: false, contact: { email: payload.email } })

    const mail = t.mailer.last(payload.email)!
    expect(mail.subject).toContain('pre-registration')
    const token = mail.text.match(/token=([\w-]+)/)![1]!

    const list = (await t.app.inject({ method: 'GET', url: '/admin/importers/pre-registered', headers: ops.h })).json()
    expect(list.find((c: { id: string }) => c.id === res.json().id).activated).toBe(false)

    // e-mail repetido
    expect((await t.app.inject({ method: 'POST', url: '/admin/importers/pre-register', headers: ops.h, payload })).statusCode).toBe(409)

    // contato define a senha e entra: já vem com a empresa e a seção "company" preenchidas
    expect((await t.app.inject({ method: 'POST', url: '/auth/reset-password', payload: { token, password: PASSWORD } })).statusCode).toBe(200)
    const bearerToken = await loginToken(t, payload.email)
    const me = (await t.app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${bearerToken}` } })).json()
    expect(me.company).toMatchObject({ type: 'IMPORTER', legalName: 'Hamburg Nuts GmbH', memberRole: 'OWNER', onboardingStatus: 'DRAFT' })
    const onboarding = (await t.app.inject({ method: 'GET', url: '/onboarding', headers: { authorization: `Bearer ${bearerToken}` } })).json()
    expect(onboarding.sections.company).toMatchObject({ legalName: 'Hamburg Nuts GmbH', taxId: 'DE999888777' })

    const after = (await t.app.inject({ method: 'GET', url: '/admin/importers/pre-registered', headers: ops.h })).json()
    expect(after.find((c: { id: string }) => c.id === res.json().id).activated).toBe(true)
    // convite já usado não pode ser reenviado
    expect((await t.app.inject({ method: 'POST', url: `/admin/importers/${res.json().id}/resend-invite`, headers: ops.h })).statusCode).toBe(409)
  })

  it('reenvia o convite enquanto o contato não ativou', async () => {
    const created = await t.app.inject({ method: 'POST', url: '/admin/importers/pre-register', headers: ops.h, payload: { ...payload, taxId: 'DE111222333', email: 'bruno@hamburgnuts.example' } })
    expect(created.statusCode, created.body).toBe(201)
    const before = t.mailer.sent.length
    expect((await t.app.inject({ method: 'POST', url: `/admin/importers/${created.json().id}/resend-invite`, headers: ops.h })).statusCode).toBe(200)
    expect(t.mailer.sent.length).toBe(before + 1)
  })
})

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DbStorage } from '../../lib/storage'
import { createActor, multipartBody, PDF, requiredDocs, type Actor } from '../../test/fixtures'
import { makeTestApp, PASSWORD, uniqueEmail, type TestApp } from '../../test/helpers'

let t: TestApp
let ops: Actor
let exporter: Actor

beforeAll(async () => {
  t = await makeTestApp()
  ops = await createActor(t, { type: 'IMPORTER', platformRole: 'OPERATIONS' })
  exporter = await createActor(t, { type: 'EXPORTER', approved: true })
})
afterAll(async () => {
  await t.close()
})

const lead = (over: Record<string, unknown> = {}) => ({
  companyName: 'Rotterdam Foods BV',
  country: 'NL',
  contactName: 'Jan de Vries',
  email: 'jan@rotterdamfoods.example',
  locale: 'en',
  products: ['RAW', 'ORGANIC'],
  annualVolume: 'FROM_20_TO_100',
  destinationPort: 'NLRTM',
  incoterm: 'CIF',
  message: 'Looking for a 2027 supply agreement',
  consent: true,
  ...over,
})
const submit = (payload: Record<string, unknown>) => t.app.inject({ method: 'POST', url: '/public/importer-leads', payload })
const list = async (q = '') => (await t.app.inject({ method: 'GET', url: `/admin/importer-leads${q}`, headers: ops.h })).json()

describe('pré-cadastro público de importadores', () => {
  it('exige consentimento, país estrangeiro e ao menos um produto', async () => {
    expect((await submit(lead({ consent: false }))).statusCode).toBe(400)
    expect((await submit(lead({ country: 'BR' }))).statusCode).toBe(400)
    expect((await submit(lead({ products: [] }))).statusCode).toBe(400)
  })

  it('grava sem login, confirma por e-mail sem repetir o que foi digitado e avisa a equipe', async () => {
    const res = await submit(lead({ website: '', taxId: '' }))
    expect(res.statusCode, res.body).toBe(201)
    const data = await list()
    expect(data.counts.NEW).toBe(1)
    expect(data.items[0]).toMatchObject({ companyName: 'Rotterdam Foods BV', status: 'NEW', hasAccount: false, website: null, products: ['RAW', 'ORGANIC'] })
    const mail = t.mailer.last('jan@rotterdamfoods.example')!
    expect(mail.text).not.toContain('Rotterdam')
    const notifications = (await t.app.inject({ method: 'GET', url: '/notifications', headers: ops.h })).json()
    expect(notifications.items.some((n: { link: string }) => n.link === '/admin/importers')).toBe(true)
  })

  it('reenvio do mesmo e-mail atualiza o registro; campo-isca descarta robôs', async () => {
    await submit(lead({ message: 'updated' }))
    await submit(lead({ email: 'bot@spam.example', fax: '123' }))
    const data = await list()
    expect(data.items).toHaveLength(1)
    expect(data.items[0].message).toBe('updated')
  })

  it('só a equipe vê, filtra, anota e exporta (CSV sem injeção de fórmula)', async () => {
    expect((await t.app.inject({ method: 'GET', url: '/admin/importer-leads', headers: exporter.h })).statusCode).toBe(403)
    expect((await t.app.inject({ method: 'GET', url: '/admin/importer-leads' })).statusCode).toBe(401)
    await submit(lead({ email: 'evil@x.example', companyName: '=HYPERLINK("http://x")' }))
    const id = (await list('?search=jan@')).items[0].id
    const patched = await t.app.inject({ method: 'PATCH', url: `/admin/importer-leads/${id}`, headers: ops.h, payload: { status: 'CONTACTED', staffNotes: 'Ligar sexta' } })
    expect(patched.json()).toMatchObject({ status: 'CONTACTED', staffNotes: 'Ligar sexta' })
    expect((await list('?status=CONTACTED')).items).toHaveLength(1)
    const csv = await t.app.inject({ method: 'GET', url: '/admin/importer-leads/export.csv', headers: ops.h })
    expect(csv.headers['content-type']).toContain('text/csv')
    expect(csv.body).toContain(`"'=HYPERLINK`)
  })

  it('convidar cria a empresa pré-cadastrada, manda o convite e o importador ativa o acesso', async () => {
    const id = (await list('?search=jan@')).items[0].id
    const res = await t.app.inject({ method: 'POST', url: `/admin/importer-leads/${id}/invite`, headers: ops.h })
    expect(res.statusCode, res.body).toBe(200)
    expect(res.json()).toMatchObject({ emailSent: true, lead: { status: 'INVITED', hasAccount: true } })
    expect((await t.app.inject({ method: 'POST', url: `/admin/importer-leads/${id}/invite`, headers: ops.h })).statusCode).toBe(409)

    const token = /token=([\w-]+)/.exec(t.mailer.last('jan@rotterdamfoods.example')!.text)![1]!
    expect((await t.app.inject({ method: 'POST', url: '/auth/reset-password', payload: { token, password: PASSWORD } })).statusCode).toBe(200)
    const login = await t.app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'jan@rotterdamfoods.example', password: PASSWORD } })
    const me = (await t.app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${login.json().accessToken}` } })).json()
    expect(me).toMatchObject({ emailVerified: true, company: { type: 'IMPORTER', legalName: 'Rotterdam Foods BV' } })
  })
})

describe('cadastro de contas', () => {
  const account = (over: Record<string, unknown>) => ({ email: uniqueEmail(), password: PASSWORD, fullName: 'Pessoa Teste', companyType: 'IMPORTER', companyName: 'Empresa X', country: 'DE', acceptTerms: true, ...over })

  it('importador não pode ser do Brasil e exportador precisa ser', async () => {
    expect((await t.app.inject({ method: 'POST', url: '/auth/register', payload: account({ country: 'BR' }) })).statusCode).toBe(400)
    expect((await t.app.inject({ method: 'POST', url: '/auth/register', payload: account({ companyType: 'EXPORTER', country: 'DE' }) })).statusCode).toBe(400)
  })

  it('falha no provedor de e-mail não derruba o cadastro; o reenvio avisa o erro', async () => {
    const original = t.mailer.send.bind(t.mailer)
    t.mailer.send = async () => {
      throw new Error('smtp down')
    }
    try {
      const res = await t.app.inject({ method: 'POST', url: '/auth/register', payload: account({}) })
      expect(res.statusCode, res.body).toBe(201)
      const cookie = res.cookies.map((c) => `${c.name}=${c.value}`).join('; ')
      const resend = await t.app.inject({ method: 'POST', url: '/auth/resend-verification', headers: { cookie, 'x-requested-with': 'amazon-trade' } })
      expect(resend.json().error.code).toBe('email_send_failed')
    } finally {
      t.mailer.send = original
    }
  })

  it('membro removido da equipe pode ser convidado de novo; usuário ativo não', async () => {
    const email = uniqueEmail('membro')
    const invite = () => t.app.inject({ method: 'POST', url: '/team/invite', headers: exporter.h, payload: { email, fullName: 'Membro Teste', role: 'OPERATOR' } })
    const first = await invite()
    expect(first.statusCode, first.body).toBe(201)
    expect((await invite()).statusCode).toBe(409)
    expect((await t.app.inject({ method: 'DELETE', url: `/team/${first.json().id}`, headers: exporter.h })).statusCode).toBe(200)
    const again = await invite()
    expect(again.statusCode, again.body).toBe(201)
    expect(again.json().id).toBe(first.json().id)
  })
})

describe('arquivos no banco (STORAGE_DRIVER=db)', () => {
  it('upload de documento (dentro de transação) funciona e o download devolve o arquivo', async () => {
    const original = t.ctx.storage
    t.ctx.storage = new DbStorage(t.ctx.db)
    try {
      const a = await createActor(t, { type: 'EXPORTER' })
      const def = requiredDocs('EXPORTER')[0]!
      const body = multipartBody({ typeKey: def.key, ...(def.requiresExpiry ? { expiresAt: '2030-01-01' } : {}) }, { name: 'doc.pdf', buffer: PDF })
      const up = await t.app.inject({ method: 'POST', url: '/documents', headers: { ...a.h, ...body.headers }, payload: body.payload })
      expect(up.statusCode, up.body).toBe(201)
      const down = await t.app.inject({ method: 'GET', url: `/documents/${up.json().id}/download`, headers: a.h })
      expect(Buffer.compare(down.rawPayload, PDF)).toBe(0)
    } finally {
      t.ctx.storage = original
    }
  }, 20_000)

  it('grava, lê byte a byte e apaga', async () => {
    const storage = new DbStorage(t.ctx.db)
    const data = Buffer.from([0, 1, 2, 250, 255, 37, 80, 68, 70])
    await storage.put('a/b.pdf', data)
    expect(Buffer.compare(await storage.get('a/b.pdf'), data)).toBe(0)
    await storage.delete('a/b.pdf')
    await expect(storage.get('a/b.pdf')).rejects.toThrow()
  })
})

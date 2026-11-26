/**
 * Captura as telas reais da plataforma para o vídeo.
 *
 * Sobe o build de produção (API + web) com um banco temporário, cria dados de demonstração pela própria API,
 * navega com o Chrome instalado e grava os PNGs em `public/shots` + `src/shots.json` (retângulos de destaque).
 *
 * Pré-requisito (na raiz do repositório):
 *   npm run build -w @amazon-trade/api
 *   RENDER=true API_INTERNAL_URL=http://localhost:4100 npm run build -w @amazon-trade/web
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const video = path.resolve(import.meta.dirname, '..')
const repo = path.resolve(video, '..')
const apiDir = path.join(repo, 'apps/api')
const webDir = path.join(repo, 'apps/web')
const shotsDir = path.join(video, 'public/shots')
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const API = 'http://localhost:4100'
const WEB = 'http://localhost:3100'
const PASS = 'Apresentacao#2026'
const VIEW = { width: 1440, height: 900 }

mkdirSync(shotsDir, { recursive: true })
for (const f of ['logo-branca.png', 'logo-verde.webp', 'banner-lp.jpg']) copyFileSync(path.join(webDir, 'public/img', f), path.join(video, 'public', f))

const dataDir = mkdtempSync(path.join(tmpdir(), 'at-video-'))
const env = {
  ...process.env,
  NODE_ENV: 'production', DB_DRIVER: 'pglite', PGLITE_DATA_DIR: dataDir, STORAGE_DRIVER: 'db', PORT: '4100',
  JWT_SECRET: randomBytes(32).toString('base64'), SECRETS_MASTER_KEY: randomBytes(32).toString('base64'),
  WEB_ORIGIN: WEB, PUBLIC_API_URL: `${WEB}/api`, MAIL_DRIVER: 'console', COOKIE_SECURE: 'false',
  SEED_PROFILE: 'full', ALLOW_SANDBOX: 'true', SEED_DEMO_PASSWORD: PASS, INTEGRATION_WORKER_INTERVAL_MS: '800',
  TRADE_LEGAL_NAME: 'Amazon Trade (dados de demonstração)',
}
delete env.API_PORT

const seed = spawnSync(process.execPath, ['dist/db/seed.js'], { cwd: apiDir, env, encoding: 'utf8', timeout: 180000 })
if (seed.status !== 0) throw new Error(`seed falhou:\n${seed.stdout}\n${seed.stderr}`)

let apiLog = ''
const api = spawn(process.execPath, ['dist/server.js'], { cwd: apiDir, env })
api.stdout.on('data', (d) => (apiLog += d))
api.stderr.on('data', (d) => (apiLog += d))
const web = spawn(process.execPath, [path.join(repo, 'node_modules/next/dist/bin/next'), 'start'], { cwd: webDir, env: { ...process.env, NODE_ENV: 'production', PORT: '3100', RENDER: 'true' } })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(url) {
  for (let i = 0; i < 90; i++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await sleep(1000)
  }
  throw new Error(`sem resposta: ${url}`)
}

async function call(p, { method = 'GET', as, body, form, expect } = {}) {
  const res = await fetch(API + p, {
    method,
    headers: { 'x-requested-with': 'amazon-trade', ...(as ? { authorization: `Bearer ${as.token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  })
  const text = await res.text()
  const json = text ? JSON.parse(text) : null
  if (!res.ok && expect !== false) throw new Error(`${method} ${p} → ${res.status} ${text.slice(0, 300)}`)
  return { status: res.status, json, cookies: res.headers.getSetCookie() }
}
async function login(email) {
  const r = await call('/auth/login', { method: 'POST', body: { email, password: PASS } })
  return { email, token: r.json.accessToken, cookies: r.cookies }
}

const shots = {}
let browser
try {
  await waitFor(`${API}/health`)
  await waitFor(`${WEB}/login`)

  // ---------------------------------------------------------------- dados de demonstração (tudo fictício)
  const leads = [
    ['Rotterdam Foods BV', 'NL', 'Jan de Vries', 'jan@rotterdamfoods.example', ['RAW', 'ORGANIC'], 'FROM_100_TO_500', 'NLRTM'],
    ['Iberia Frutos Secos SL', 'ES', 'Lucía Romero', 'lucia@iberiafrutos.example', ['PREMIUM'], 'FROM_20_TO_100', 'ESALG'],
    ['Hanse Naturkost GmbH', 'DE', 'Anna Schmidt', 'anna@hansenaturkost.example', ['ORGANIC'], 'LT_20', 'DEHAM'],
    ['Pacific Nut Traders LLC', 'US', 'Michael Chen', 'michael@pacificnut.example', ['RAW', 'PROCESSED'], 'GT_500', 'USNYC'],
  ]
  for (const [companyName, country, contactName, email, products, annualVolume, destinationPort] of leads) {
    await call('/public/importer-leads', { method: 'POST', body: { companyName, country, contactName, email, products, annualVolume, destinationPort, incoterm: 'CIF', locale: 'en', consent: true, message: 'We are looking for a supply agreement for the next harvest.' } })
  }

  const ops = await login('ops@amazontrade.local')
  const compliance = await login('compliance@amazontrade.local')
  const exporter = await login('exportador@demo.local')
  const importer = await login('importador@demo.local')

  const leadList = (await call('/admin/importer-leads', { as: ops })).json.items
  await call(`/admin/importer-leads/${leadList.find((l) => l.companyName.startsWith('Iberia')).id}/invite`, { method: 'POST', as: ops })
  await call(`/admin/importer-leads/${leadList.find((l) => l.companyName.startsWith('Hanse')).id}`, { method: 'PATCH', as: ops, body: { status: 'CONTACTED', staffNotes: 'Enviar amostras antes do convite.' } })

  // exportador novo, no meio do cadastro (tela do assistente)
  const shared = await loadShared()
  async function newExporter(email, name, sectionsToFill, submit) {
    const reg = await call('/auth/register', { method: 'POST', body: { email, password: PASS, fullName: name === 'Amazônia Origens Ltda.' ? 'Rafael Nunes' : 'Beatriz Lima', companyType: 'EXPORTER', companyName: name, country: 'BR', acceptTerms: true, locale: 'pt' } })
    const token = (await login(email)).token
    const actor = { email, token, cookies: reg.cookies }
    const sections = shared.sectionsFor('EXPORTER')
    for (const [i, s] of sections.slice(0, sectionsToFill ?? sections.length).entries()) {
      const data = shared.sampleSectionData(s, 'EXPORTER', i + (submit ? 40 : 70))
      if (s.key === 'company') Object.assign(data, { legalName: name, tradeName: name.replace(' Ltda.', ''), cnpj: cnpj(submit ? '274185360001' : '385296470001') })
      await call(`/onboarding/sections/${s.key}`, { method: 'PUT', as: actor, body: realistic(data) })
    }
    const docs = shared.documentTypesFor('EXPORTER').filter((d) => d.required)
    for (const d of submit ? docs : docs.slice(0, 3)) {
      const form = new FormData()
      form.set('typeKey', d.key)
      if (d.requiresExpiry) form.set('expiresAt', '2028-12-31')
      form.set('file', new Blob([Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')], { type: 'application/pdf' }), `${d.key.toLowerCase()}.pdf`)
      await call('/documents', { method: 'POST', as: actor, form })
    }
    if (submit) {
      const link = new RegExp(`to=${email.replace('.', '\\.')}[\\s\\S]*?verify-email\\?token=([\\w-]+)`).exec(apiLog)
      await call('/auth/verify-email', { method: 'POST', body: { token: link[1] } })
      await call('/onboarding/submit', { method: 'POST', as: actor })
    }
    return actor
  }
  const submitted = await newExporter('rafael@amazoniaorigens.example', 'Amazônia Origens Ltda.', undefined, true)
  const drafting = await newExporter('beatriz@coletivotapajos.example', 'Coletivo Tapajós Ltda.', 5, false)
  void submitted

  // pedidos e embarque
  const catalog = (await call('/catalog', { as: importer })).json.items
  const pick = (n) => catalog.find((p) => p.name.includes(n)) ?? catalog[0]
  async function order(product, quantityKg, destinationPort) {
    const sim = (await call('/simulations', { method: 'POST', as: importer, body: { productId: product.id, quantityKg, destinationPort, incoterm: 'CIF', currency: 'USD', containerType: '40HC' } })).json
    return (await call('/orders', { method: 'POST', as: importer, body: { simulationId: sim.id } })).json
  }
  const main = await order(pick('Crua'), 20000, 'DEHAM')
  const { shipmentId } = (await call(`/orders/${main.id}/decision`, { method: 'POST', as: exporter, body: { decision: 'ACCEPT' } })).json
  await order(pick('Premium'), 12000, 'NLRTM') // fica aguardando o exportador

  // avança o embarque até o porto (parceiros simulados + tarefas manuais concluídas pela operação)
  for (let round = 0; round < 30; round++) {
    await sleep(1200)
    const s = (await call(`/shipments/${shipmentId}`, { as: ops })).json
    if (s.stage === 'MERCADORIA_PORTO') break
    const pending = s.tasks.filter((t) => t.stage === s.stage && !['DONE', 'SKIPPED'].includes(t.status))
    for (const task of pending.filter((t) => !t.partnerType)) await call(`/shipments/${shipmentId}/tasks/${task.key}`, { method: 'PATCH', as: ops, body: { status: 'DONE' }, expect: false })
    if (pending.some((t) => t.partnerType)) await call(`/admin/shipments/${shipmentId}/sandbox/simulate`, { method: 'POST', as: ops, expect: false })
  }
  await call(`/shipments/${shipmentId}/invoices/issue`, { method: 'POST', as: exporter, body: { cfop: '7101' }, expect: false })

  const queue = (await call('/admin/compliance/queue?status=SUBMITTED', { as: compliance })).json
  const reviewId = queue[0].id
  const product = pick('Orgânica')

  // ---------------------------------------------------------------- capturas
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars', '--lang=pt-BR'] })

  async function session(actor) {
    const context = await browser.createBrowserContext()
    const page = await context.newPage()
    await page.setViewport({ ...VIEW, deviceScaleFactor: 1.5 })
    const cookies = (actor?.cookies ?? []).map((c) => {
      const [pair, ...attrs] = c.split(';')
      const i = pair.indexOf('=')
      const p = attrs.map((a) => a.trim()).find((a) => a.toLowerCase().startsWith('path='))
      return { name: pair.slice(0, i), value: pair.slice(i + 1), domain: 'localhost', path: p ? p.slice(5) : '/', httpOnly: true }
    })
    if (cookies.length) await context.setCookie(...cookies)
    return page
  }
  async function open(page, url) {
    await page.goto(WEB + url, { waitUntil: 'networkidle0', timeout: 60000 })
    await sleep(900)
  }
  /** Clica no primeiro elemento (botão/aba/linha) cujo texto bate. */
  async function click(page, text, selector = 'button,[role=tab],a,tr') {
    const ok = await page.evaluate((text, selector) => {
      const el = [...document.querySelectorAll(selector)].find((e) => e.textContent.trim().includes(text))
      el?.click()
      return !!el
    }, text, selector)
    if (!ok) console.warn(`  (não achei para clicar: ${text})`)
    await sleep(1400)
  }
  /** marks: { nome: [texto, seletorDoContêiner?] } → retângulo (frações da tela) do menor elemento com o texto. */
  async function shot(page, name, { scrollTo, marks = {} } = {}) {
    if (scrollTo) {
      await page.evaluate((text) => {
        const els = [...document.querySelectorAll('h1,h2,h3,p,span,button,th,td,label,li,div')].filter((e) => e.textContent.trim().startsWith(text))
        const el = els.sort((a, b) => a.textContent.length - b.textContent.length)[0]
        if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140)
      }, scrollTo)
      await sleep(600)
    }
    await page.addStyleTag({ content: '[data-rht-toaster],[class*="toast"],nextjs-portal{display:none!important}' })
    const rects = {}
    for (const [key, [text, container]] of Object.entries(marks)) {
      const r = await page.evaluate((text, container) => {
        const els = [...document.querySelectorAll('h1,h2,h3,p,span,button,a,th,td,label,li,div,b,dt')].filter((e) => e.textContent.includes(text) && e.getBoundingClientRect().height > 0)
        let el = els.sort((a, b) => a.textContent.length - b.textContent.length)[0]
        if (el && container) el = el.closest(container) ?? el
        if (!el) return null
        const b = el.getBoundingClientRect()
        return { x: b.left, y: b.top, w: b.width, h: b.height }
      }, text, container)
      if (r && r.y < VIEW.height && r.y + r.h > 0) rects[key] = { x: r.x / VIEW.width, y: Math.max(0, r.y) / VIEW.height, w: Math.min(r.w, VIEW.width - r.x) / VIEW.width, h: Math.min(r.h, VIEW.height - Math.max(0, r.y)) / VIEW.height }
      else console.warn(`  (destaque fora da tela ou ausente: ${name}.${key} "${text}")`)
    }
    await page.screenshot({ path: path.join(shotsDir, `${name}.png`) })
    shots[name] = rects
    console.log('captura', name)
  }

  const anon = await session()
  await open(anon, '/pre-cadastro')
  await anon.evaluate(() => {
    const set = (el, v) => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v)
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    }
    const inputs = [...document.querySelectorAll('form input:not([type=checkbox]):not([name=fax])')]
    const values = ['Antwerp Nuts NV', 'BE0123456789', 'www.antwerpnuts.example', 'Lotte Peeters', 'Purchasing manager', 'lotte@antwerpnuts.example', '+32 3 000 00 00']
    values.forEach((v, i) => inputs[i] && set(inputs[i], v))
    set(document.querySelector('form select'), 'BE')
  })
  await sleep(500)
  await shot(anon, '01-precadastro', { marks: { titulo: ['Pré-cadastro de importadores'], empresa: ['Nome da empresa', 'section'] } })

  const o = await session(ops)
  await open(o, '/admin/importers')
  await shot(o, '02-leads', { marks: { filtros: ['Todos (', 'div'], tabela: ['Rotterdam Foods', 'table'] } })
  await click(o, 'Rotterdam Foods', 'tbody tr')
  await shot(o, '03-lead', { marks: { convite: ['Enviar convite', 'button'], modal: ['Anotações da equipe', '[role=dialog]'] } })

  const d = await session(drafting)
  await open(d, '/exporter/onboarding')
  await shot(d, '04-cadastro', { marks: { etapas: ['Quadro societário', 'nav'], progresso: ['%', 'div'] } })

  const c = await session(compliance)
  await open(c, `/admin/compliance/${reviewId}`)
  await shot(c, '05-compliance', { marks: { decisao: ['Aprovar', 'button'], documentos: ['Documentos', 'section'] } })

  const e = await session(exporter)
  await open(e, '/exporter')
  await shot(e, '06-painel-exportador', { marks: {} })
  await open(e, '/exporter/products')
  await shot(e, '07-produtos', { marks: {} })

  const i = await session(importer)
  await open(i, '/store')
  await shot(i, '08-catalogo', { marks: {} })
  await open(i, `/store/products/${product.id}`)
  await click(i, 'Simular custo', 'button')
  await sleep(1500)
  // o simulador fica numa coluna fixa: solta para enquadrar o resultado
  await i.addStyleTag({ content: 'aside{position:static!important}' })
  await shot(i, '09-simulacao', { scrollTo: 'Mercadoria (base FOB)', marks: { total: ['Custo total', 'tr'], tabela: ['Mercadoria (base FOB)', 'table'] } })

  await open(e, `/exporter/orders/${main.id}`)
  await shot(e, '10-pedido', { marks: { contrato: ['Baixar contrato', 'button'], abas: ['Evolução do pedido', '[role=tablist]'] } })
  await click(e, 'Simulação completa', '[role=tab],button')
  await shot(e, '11-tributos', { scrollTo: 'Valor da fatura', marks: { imposto: ['Visível somente', 'div'] } })
  await e.evaluate(() => window.scrollTo(0, 0))
  await click(e, 'Notas', '[role=tab]')
  await shot(e, '12-notas', { marks: { provisoria: ['sem valor fiscal', 'li'] } })
  await e.evaluate(() => window.scrollTo(0, 0))
  await click(e, 'Evolução do pedido', '[role=tab]')
  await shot(e, '13-evolucao', { marks: {} })

  await open(o, '/admin/partners')
  await shot(o, '14-conectores', { marks: { central: ['Central de conectores', 'section'] } })
  await open(o, '/admin/pricing')
  await shot(o, '15-precos', { marks: {} })

  writeFileSync(path.join(video, 'src/shots.json'), `${JSON.stringify(shots, null, 2)}\n`)
  console.log(`ok: ${Object.keys(shots).length} capturas`)
} finally {
  await browser?.close()
  api.kill()
  web.kill()
  await sleep(1500)
  if (existsSync(dataDir)) rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

/** Definições do cadastro + gerador de dados de exemplo (TypeScript do monorepo, carregado via tsx). */
async function loadShared() {
  const { tsImport } = await import(new URL(`file:///${path.join(repo, 'node_modules/tsx/dist/esm/api/index.mjs').replace(/\\/g, '/')}`).href)
  const url = (p) => new URL(`file:///${path.join(repo, p).replace(/\\/g, '/')}`).href
  const shared = await tsImport(url('packages/shared/src/index.ts'), import.meta.url)
  const demo = await tsImport(url('apps/api/src/db/demo-data.ts'), import.meta.url)
  return { sectionsFor: shared.sectionsFor, documentTypesFor: shared.documentTypesFor, sampleSectionData: demo.sampleSectionData }
}

/** Troca os textos genéricos do gerador de exemplo por valores fictícios apresentáveis. */
function realistic(value, key = '') {
  const FAKE = {
    stateRegistration: '15.482.907-3', municipalRegistration: '204.118-6', cnaePrimary: '4632-0/01', cnaeSecondary: '1031-7/00', legalNature: '206-2 Sociedade Empresária Limitada',
    description: 'Beneficiamento e exportação de castanha-do-brasil de origem extrativista.', website: 'https://amazoniaorigens.example', street: 'Rodovia Arthur Bernardes', number: '1200', district: 'Pratinha', city: 'Belém', zip: '66816-000', complement: 'Galpão 3',
  }
  if (Array.isArray(value)) return value.map((v) => realistic(v, key))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, realistic(v, k)]))
  if (typeof value !== 'string') return value
  if (FAKE[key] && (value.startsWith('Sample') || value === 'Texto de exemplo' || value === 'tag' || value.startsWith('https://example'))) return FAKE[key]
  if (value.startsWith('Sample ') || value === 'tag') return 'Informado pela empresa'
  if (value === 'Texto de exemplo') return 'Informações fornecidas pela empresa.'
  return value
}

/** CNPJ fictício com dígitos verificadores válidos. */
function cnpj(base) {
  const digit = (s) => {
    const weights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2].slice(13 - s.length)
    const r = [...s].reduce((sum, d, i) => sum + Number(d) * weights[i], 0) % 11
    return r < 2 ? 0 : 11 - r
  }
  const a = base + digit(base)
  return a + digit(a)
}

/**
 * Captura as telas reais da plataforma para o vídeo, em português e inglês.
 *
 * Sobe o build de produção (API + web) com um banco temporário, cria dados fictícios pela própria API, executa os
 * fluxos clicando de verdade no Chrome e grava, para cada estado: a tela visível, a página inteira (para rolagem) e
 * os retângulos dos elementos que o vídeo destaca/clica.
 *
 * Saída: `public/shots/<idioma>/*.png` e `src/shots/<idioma>.json`.
 * Uso:   node scripts/capture.mjs            (pt e en)
 *        node scripts/capture.mjs en
 *
 * Pré-requisito (na raiz do repositório):
 *   npm run build -w @amazon-trade/api
 *   RENDER=true API_INTERNAL_URL=http://localhost:4100 npm run build -w @amazon-trade/web
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import puppeteer from 'puppeteer-core'

const video = path.resolve(import.meta.dirname, '..')
const repo = path.resolve(video, '..')
const apiDir = path.join(repo, 'apps/api')
const webDir = path.join(repo, 'apps/web')
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const API = 'http://localhost:4100'
const WEB = 'http://localhost:3100'
const PASS = 'Apresentacao#2026'
const VIEW = { width: 1440, height: 900 }
const MAX_PAGE = 3400

mkdirSync(path.join(video, 'src/shots'), { recursive: true })
mkdirSync(path.join(video, 'public'), { recursive: true })
for (const f of ['logo-branca.png', 'banner-lp.jpg']) copyFileSync(path.join(webDir, 'public/img', f), path.join(video, 'public', f))

const { tsImport } = await import(pathToFileURL(path.join(repo, 'node_modules/tsx/dist/esm/api/index.mjs')).href)
const load = (p) => tsImport(pathToFileURL(path.join(repo, p)).href, import.meta.url)
const shared = await load('packages/shared/src/index.ts')
const demo = await load('apps/api/src/db/demo-data.ts')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const langs = process.argv[2] ? [process.argv[2]] : ['pt', 'en']
for (const lang of langs) await captureLanguage(lang)
process.exit(0)

async function captureLanguage(lang) {
  console.log(`\n=== ${lang} ===`)
  const messages = (await load(`apps/web/src/messages/${lang}.ts`))[lang]
  const t = (key) => {
    if (!messages[key]) throw new Error(`texto inexistente: ${key}`)
    return messages[key]
  }
  const L = (pt, en) => (lang === 'en' ? en : pt)
  const shotsDir = path.join(video, 'public/shots', lang)
  rmSync(shotsDir, { recursive: true, force: true })
  mkdirSync(shotsDir, { recursive: true })

  const dataDir = mkdtempSync(path.join(tmpdir(), 'at-video-'))
  const env = {
    ...process.env,
    NODE_ENV: 'production', DB_DRIVER: 'pglite', PGLITE_DATA_DIR: dataDir, STORAGE_DRIVER: 'db', PORT: '4100',
    JWT_SECRET: randomBytes(32).toString('base64'), SECRETS_MASTER_KEY: randomBytes(32).toString('base64'),
    WEB_ORIGIN: WEB, PUBLIC_API_URL: `${WEB}/api`, MAIL_DRIVER: 'console', COOKIE_SECURE: 'false',
    SEED_PROFILE: 'full', ALLOW_SANDBOX: 'true', SEED_DEMO_PASSWORD: PASS, INTEGRATION_WORKER_INTERVAL_MS: '500',
    TRADE_LEGAL_NAME: 'Amazon Trade', VIDEO_LANG: lang,
  }
  delete env.API_PORT
  const run = (args, label) => {
    const r = spawnSync(process.execPath, args, { cwd: apiDir, env, encoding: 'utf8', timeout: 180000 })
    if (r.status !== 0) throw new Error(`${label} falhou:\n${r.stdout}\n${r.stderr}`)
  }
  run(['dist/db/seed.js'], 'seed')
  run([path.join(repo, 'node_modules/tsx/dist/cli.mjs'), path.join(video, 'scripts/demo-prep.ts')], 'demo-prep')

  let apiLog = ''
  const api = spawn(process.execPath, ['dist/server.js'], { cwd: apiDir, env })
  api.stdout.on('data', (d) => (apiLog += d))
  api.stderr.on('data', (d) => (apiLog += d))
  const web = spawn(process.execPath, [path.join(repo, 'node_modules/next/dist/bin/next'), 'start'], { cwd: webDir, env: { ...process.env, NODE_ENV: 'production', PORT: '3100', RENDER: 'true' } })

  const shots = {}
  let browser
  try {
    await waitFor(`${API}/health`)
    await waitFor(`${WEB}/login`)

    async function call(p, { method = 'GET', as, body, form, expect, headers } = {}) {
      const res = await fetch(API + p, {
        method,
        headers: { 'x-requested-with': 'amazon-trade', ...(as ? { authorization: `Bearer ${as.token}` } : {}), ...(body !== undefined && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...headers },
        body: form ?? (typeof body === 'string' ? body : body !== undefined ? JSON.stringify(body) : undefined),
      })
      const text = await res.text()
      if (!res.ok && expect !== false) throw new Error(`${method} ${p} → ${res.status} ${text.slice(0, 300)}`)
      return { status: res.status, json: text ? JSON.parse(text) : null, cookies: res.headers.getSetCookie() }
    }
    async function login(email) {
      const r = await call('/auth/login', { method: 'POST', body: { email, password: PASS } })
      return { email, token: r.json.accessToken, cookies: r.cookies }
    }

    // ------------------------------------------------------------ dados fictícios
    const leads = [
      ['Rotterdam Foods BV', 'NL', 'Jan de Vries', 'jan@rotterdamfoods.example', ['RAW', 'ORGANIC'], 'FROM_100_TO_500', 'NLRTM'],
      ['Iberia Frutos Secos SL', 'ES', 'Lucía Romero', 'lucia@iberiafrutos.example', ['PREMIUM'], 'FROM_20_TO_100', 'ESALG'],
      ['Hanse Naturkost GmbH', 'DE', 'Anna Schmidt', 'anna@hansenaturkost.example', ['ORGANIC'], 'LT_20', 'DEHAM'],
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
    await call(`/admin/importer-leads/${leadList.find((l) => l.companyName.startsWith('Hanse')).id}`, { method: 'PATCH', as: ops, body: { status: 'CONTACTED' } })

    async function newExporter(email, person, name, taxBase, sectionsToFill, submit) {
      const reg = await call('/auth/register', { method: 'POST', body: { email, password: PASS, fullName: person, companyType: 'EXPORTER', companyName: name, country: 'BR', acceptTerms: true, locale: lang } })
      const actor = { email, token: (await login(email)).token, cookies: reg.cookies }
      const sections = shared.sectionsFor('EXPORTER')
      for (const [i, s] of sections.slice(0, sectionsToFill ?? sections.length).entries()) {
        const data = demo.sampleSectionData(s, 'EXPORTER', i + (submit ? 40 : 70))
        if (s.key === 'company') Object.assign(data, { legalName: name, tradeName: name.replace(' Ltda.', ''), cnpj: cnpj(taxBase) })
        await call(`/onboarding/sections/${s.key}`, { method: 'PUT', as: actor, body: realistic(data, '', lang) })
      }
      const docs = shared.documentTypesFor('EXPORTER').filter((d) => d.required)
      const ids = []
      for (const d of submit ? docs : docs.slice(0, 2)) {
        const form = new FormData()
        form.set('typeKey', d.key)
        if (d.requiresExpiry) form.set('expiresAt', '2028-12-31')
        form.set('file', new Blob([Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')], { type: 'application/pdf' }), `${d.key.toLowerCase()}.pdf`)
        ids.push((await call('/documents', { method: 'POST', as: actor, form })).json.id)
      }
      // confirma o e-mail (sem isso não há envio e a tela exibe um aviso)
      const link = new RegExp(`to=${email.replace('.', '\\.')}[\\s\\S]*?verify-email\\?token=([\\w-]+)`).exec(apiLog)
      await call('/auth/verify-email', { method: 'POST', body: { token: link[1] } })
      if (submit) await call('/onboarding/submit', { method: 'POST', as: actor })
      return { ...actor, docIds: ids }
    }
    const submitted = await newExporter('rafael@amazoniaorigens.example', 'Rafael Nunes', 'Amazônia Origens Ltda.', '274185360001', undefined, true)
    const drafting = await newExporter('beatriz@coletivotapajos.example', 'Beatriz Lima', 'Coletivo Tapajós Ltda.', '385296470001', 5, false)
    // deixa um único documento pendente (o primeiro da lista) para o compliance aprovar na gravação
    for (const id of submitted.docIds.slice(1)) await call(`/admin/documents/${id}/review`, { method: 'POST', as: compliance, body: { decision: 'APPROVE' } })

    // pedido principal, já em andamento até o porto
    const catalog = (await call('/catalog', { as: importer })).json.items
    const pick = (pt, en) => catalog.find((p) => p.name.includes(L(pt, en))) ?? catalog[0]
    const sim = (await call('/simulations', { method: 'POST', as: importer, body: { productId: pick('Crua', 'Raw').id, quantityKg: 20000, destinationPort: 'DEHAM', incoterm: 'CIF', currency: 'USD', containerType: '40HC' } })).json
    const main = (await call('/orders', { method: 'POST', as: importer, body: { simulationId: sim.id } })).json
    const { shipmentId } = (await call(`/orders/${main.id}/decision`, { method: 'POST', as: exporter, body: { decision: 'ACCEPT' } })).json
    for (let round = 0; round < 20; round++) {
      await sleep(900)
      const s = (await call(`/shipments/${shipmentId}`, { as: ops })).json
      if (s.stage === 'MERCADORIA_PORTO') break
      for (const task of s.tasks.filter((x) => x.stage === s.stage && !['DONE', 'SKIPPED'].includes(x.status))) {
        await call(`/shipments/${shipmentId}/tasks/${task.key}`, { method: 'PATCH', as: ops, body: { status: 'DONE' }, expect: false })
      }
    }
    await sendTracking(call, ops, shipmentId, lang)

    // ------------------------------------------------------------ navegador
    browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars', `--lang=${lang}`] })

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
      await context.setCookie(...cookies, { name: 'locale', value: lang, domain: 'localhost', path: '/' })
      return page
    }
    async function open(page, url) {
      await page.goto(WEB + url, { waitUntil: 'networkidle0', timeout: 60000 })
      await sleep(700)
    }
    // localizador executado dentro da página: (texto | null, { sel, closest, nth, last })
    const finder = `(text, o) => {
      const sel = o.sel || 'h1,h2,h3,p,span,button,a,th,td,label,li,div,b,dt'
      const els = [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().height > 0 && (!text || e.textContent.includes(text)))
      if (text) els.sort((a, b) => a.textContent.length - b.textContent.length)
      let el = o.last ? els[els.length - 1] : els[o.nth || 0]
      if (el && o.closest) el = el.closest(o.closest) || el
      return el
    }`
    async function click(page, text, o = {}) {
      const ok = await page.evaluate(
        (finder, text, o) => {
          const el = eval(finder)(text, o)
          el?.click()
          return !!el
        },
        finder, text, o,
      )
      if (!ok) throw new Error(`não achei para clicar: ${text ?? o.sel}`)
      await sleep(1300)
    }
    /** Preenche o n-ésimo campo que casa com o seletor (dispara os eventos do React). */
    async function fill(page, css, nth, value) {
      await page.evaluate(
        (css, nth, value) => {
          const el = document.querySelectorAll(css)[nth]
          Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value)
          el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
        },
        css, nth, value,
      )
      await sleep(80)
    }

    async function shot(page, name, marks = {}, { viewportOnly = false } = {}) {
      // esconde avisos flutuantes
      await page.addStyleTag({ content: 'nextjs-portal{display:none!important} body > div[style*="z-index: 9999"]{display:none!important}' })
      if (!viewportOnly) await page.evaluate(() => window.scrollTo(0, 0))
      await sleep(350)
      const info = await page.evaluate(
        (finder, marks, viewportOnly, maxPage) => {
          const height = viewportOnly ? window.innerHeight : Math.min(document.documentElement.scrollHeight, maxPage)
          // faixas fixas (menu lateral e topo) ficam paradas durante a rolagem
          const fixed = viewportOnly
            ? []
            : [...document.querySelectorAll('aside,header')]
                .filter((e) => ['fixed', 'sticky'].includes(getComputedStyle(e).position))
                .map((e) => e.getBoundingClientRect())
                .filter((r) => r.height > 0 && r.width > 0 && r.top < 2 && (r.left < 2 || r.width > 600))
                .map((r) => ({ x: r.left, y: 0, w: r.width, h: Math.min(r.height, window.innerHeight) }))
          const out = {}
          for (const [key, [text, o]] of Object.entries(marks)) {
            const el = eval(finder)(text, o || {})
            if (!el) continue
            const r = el.getBoundingClientRect()
            const cx = r.left + r.width / 2
            const cy = r.top + r.height / 2
            const isFixed = !viewportOnly && fixed.some((f) => cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h)
            out[key] = { x: r.left, y: r.top, w: r.width, h: r.height, fixed: isFixed }
          }
          return { height, fixed, marks: out }
        },
        finder, marks, viewportOnly, MAX_PAGE,
      )
      for (const key of Object.keys(marks)) if (!info.marks[key]) console.warn(`  (destaque ausente: ${name}.${key})`)
      const full = info.height > VIEW.height + 4
      await page.screenshot({ path: path.join(shotsDir, `${name}.png`) })
      if (full) await page.screenshot({ path: path.join(shotsDir, `${name}.full.png`), clip: { x: 0, y: 0, width: VIEW.width, height: info.height }, captureBeyondViewport: true })
      shots[name] = { ...info, full }
      console.log('captura', name, full ? `(rolagem ${info.height}px)` : '')
    }
    const dialogBtn = (label) => [label, { sel: '[role=dialog] button', last: true }]

    // 1) pré-cadastro
    const anon = await session()
    await open(anon, '/pre-cadastro')
    const fields = 'form input:not([type=checkbox]):not([name=fax])'
    await shot(anon, 'pre0', { company: [null, { sel: fields }] })
    await fill(anon, fields, 0, 'Antwerp Nuts NV')
    await fill(anon, 'form select', 0, 'BE')
    await fill(anon, fields, 1, 'BE0123456789')
    await fill(anon, fields, 2, 'www.antwerpnuts.example')
    for (const [i, v] of ['Lotte Peeters', 'Purchasing manager', 'lotte@antwerpnuts.example', '+32 3 000 00 00'].entries()) await fill(anon, fields, 3 + i, v)
    const chips = 'form button[aria-pressed]'
    await shot(anon, 'pre1', { chip: [null, { sel: chips }], chip2: [null, { sel: chips, nth: 2 }] })
    await click(anon, null, { sel: chips })
    await click(anon, null, { sel: chips, nth: 2 })
    await fill(anon, 'form select', 1, 'FROM_20_TO_100')
    await fill(anon, 'form select', 2, 'NLRTM')
    await fill(anon, 'form select', 3, 'CIF')
    await click(anon, null, { sel: 'input[type=checkbox]' })
    await shot(anon, 'pre2', { consent: [null, { sel: 'input[type=checkbox]' }], submit: [t('prelead.submit'), { sel: 'button[type=submit]' }] })
    await click(anon, t('prelead.submit'), { sel: 'button[type=submit]' })
    await shot(anon, 'pre3', { done: [t('prelead.done.title'), { closest: '.card-pad' }] })

    // 2) triagem e convite
    const o = await session(ops)
    await open(o, '/admin/importers')
    const newRow = ['Antwerp Nuts', { sel: 'tbody tr' }]
    await shot(o, 'leads0', { row: newRow, filters: [t('admin.leads.all'), { sel: 'button', closest: 'div' }] })
    await click(o, ...newRow)
    await shot(o, 'lead1', { invite: dialogBtn(t('admin.leads.invite')) }, { viewportOnly: true })
    await click(o, ...dialogBtn(t('admin.leads.invite')))
    await shot(o, 'lead2', { confirm: dialogBtn(t('admin.leads.invite')) }, { viewportOnly: true })
    await click(o, ...dialogBtn(t('admin.leads.invite')))
    await open(o, '/admin/importers')
    await shot(o, 'leads1', { row: newRow })

    // 3) cadastro guiado
    const d = await session(drafting)
    await open(d, '/exporter/onboarding')
    await shot(d, 'onb0', { stepper: [null, { sel: 'nav[aria-label=steps]' }], docs: [t('onboarding.step.documents'), { sel: 'nav[aria-label=steps] button' }] })
    await click(d, t('onboarding.step.documents'), { sel: 'nav[aria-label=steps] button' })
    await shot(d, 'onb1', { list: [null, { sel: 'main ul' }] })

    // 4) compliance
    const c = await session(compliance)
    const reviewId = (await call('/admin/compliance/queue?status=SUBMITTED', { as: compliance })).json[0].id
    await open(c, `/admin/compliance/${reviewId}`)
    const approve = [t('admin.review.approve'), { sel: 'main button.btn-primary:not(.btn-sm)' }]
    const check = [null, { sel: 'li button.btn-primary' }]
    await shot(c, 'comp0', { check, approve })
    await click(c, ...check)
    await shot(c, 'comp1', { approve })
    await click(c, ...approve)
    await shot(c, 'comp2', { confirm: [null, { sel: '[role=dialog] button', last: true }] }, { viewportOnly: true })
    await click(c, null, { sel: '[role=dialog] button', last: true })
    await open(c, `/admin/compliance/${reviewId}`)
    await shot(c, 'comp3', { status: [null, { sel: 'h1' }] })

    // 5) painel e produtos do exportador
    const e = await session(exporter)
    await open(e, '/exporter')
    await shot(e, 'dash', { title: [null, { sel: 'main h1' }], products: [t('nav.products'), { sel: 'aside a' }] })
    await open(e, '/exporter/products')
    await shot(e, 'prod0', { table: [null, { sel: '.table-wrap' }], add: [null, { sel: 'main a[href="/exporter/products/new"]' }] })
    await click(e, null, { sel: 'main a[href="/exporter/products/new"]' })
    await sleep(900)
    await shot(e, 'prod1', {})

    // 6) compra: catálogo → simulação → pedido
    const i = await session(importer)
    const organic = L('Orgânica', 'Organic')
    await open(i, '/store')
    await shot(i, 'store0', { card: [organic, { sel: 'main a, a[href^="/store/products/"]' }] })
    await click(i, organic, { sel: 'a[href^="/store/products/"]' })
    await sleep(1200)
    // o simulador fica numa coluna fixa: solta para a rolagem do vídeo
    await i.addStyleTag({ content: 'main aside, aside.lg\\:sticky{position:static!important}' })
    await i.waitForSelector('aside input[type=number]')
    await fill(i, 'aside input[type=number]', 0, '18000')
    await shot(i, 'sim0', { qty: [null, { sel: 'aside input[type=number]' }], run: [t('sim.run'), { sel: 'aside button' }] })
    await click(i, t('sim.run'), { sel: 'aside button' })
    await sleep(1500)
    await shot(i, 'sim1', { table: [null, { sel: 'aside table' }], total: [t('sim.total'), { sel: 'tr' }], order: [t('sim.placeOrder'), { sel: 'aside button' }] })
    await click(i, t('sim.placeOrder'), { sel: 'aside button' })
    await sleep(2500)
    const newOrderPath = new URL(i.url()).pathname
    await open(i, newOrderPath)
    await shot(i, 'buy0', { status: [null, { sel: 'h1' }] })

    const newOrderId = newOrderPath.split('/').pop()
    await open(e, `/exporter/orders/${newOrderId}`)
    const accept = [t('orders.accept'), { sel: 'button.btn-primary' }]
    await shot(e, 'acc0', { accept })
    await click(e, ...accept)
    await shot(e, 'acc1', { confirm: dialogBtn(t('orders.accept')) }, { viewportOnly: true })
    await click(e, ...dialogBtn(t('orders.accept')))
    await sleep(1500)
    await open(e, `/exporter/orders/${newOrderId}`)
    await shot(e, 'acc2', { contract: [t('orders.contract.download'), { sel: 'button' }] })

    // 7) painel do pedido
    await open(e, `/exporter/orders/${main.id}`)
    const tab = (key) => [t(`orderPanel.tab.${key}`), { sel: '[role=tab]' }]
    await shot(e, 'ord0', { simulation: tab('simulation'), contract: [t('orders.contract.download'), { sel: 'button' }] })
    await click(e, ...tab('simulation'))
    await shot(e, 'ord1', { invoices: tab('invoices'), tax: [t('sim.tax.title'), { closest: 'div.border-dashed' }], table: [null, { sel: 'main table' }] })
    await click(e, ...tab('invoices'))
    // apresentação do produto: sem o texto explicativo sobre a emissão provisória
    const hideHint = (page) => page.evaluate((text) => { for (const p of document.querySelectorAll('main p')) if (p.textContent.trim() === text) p.remove() }, t('invoices.subtitle'))
    await hideHint(e)
    const add = [t('invoices.add'), { sel: 'main button' }]
    await shot(e, 'inv0', { add })
    await click(e, ...add)
    // NF-e já emitida pelo exportador, cadastrada com a chave de acesso (validada pela plataforma)
    const dialog = '[role=dialog] input:not([type=date])'
    await fill(e, dialog, 0, '4821')
    await fill(e, dialog, 1, '1')
    await fill(e, dialog, 2, nfeKey('15', '2611', cnpj('112223330001'), '001', '000004821'))
    await fill(e, dialog, 3, '612480')
    await shot(e, 'inv1', { key: [null, { sel: '[role=dialog] input.font-mono' }], save: dialogBtn(t('common.save')) }, { viewportOnly: true })
    await click(e, ...dialogBtn(t('common.save')))
    await sleep(1500)
    await open(e, `/exporter/orders/${main.id}`)
    await click(e, ...tab('invoices'))
    await hideHint(e)
    await shot(e, 'inv2', { note: ['4821', { sel: 'main li' }], progress: tab('progress') })
    await click(e, ...tab('progress'))
    await sleep(1200)
    await shot(e, 'evo', { stepper: [null, { sel: 'main ol' }], tracking: [t('shipment.tracking'), { sel: 'h2', closest: 'section' }], timeline: [t('shipment.timeline'), { sel: 'h2', closest: 'section' }] })

    // 8) portal do parceiro: o despachante abre o link do embarque, conclui a tarefa e envia documentos
    const current = (await call(`/shipments/${shipmentId}`, { as: ops })).json
    const pending = current.tasks.filter((x) => x.stage === current.stage && x.partnerType && !['DONE', 'SKIPPED'].includes(x.status))
    const jobs = (await call(`/admin/jobs?shipmentId=${shipmentId}&limit=100`, { as: ops })).json
    // o portal mostra todas as tarefas do parceiro no embarque: basta um job desse parceiro (de qualquer etapa)
    const partnerType = Object.fromEntries((await call('/admin/partners', { as: ops })).json.map((p) => [p.id, p.type]))
    const wanted = new Set(pending.map((x) => x.partnerType))
    const job = jobs.find((j) => partnerType[j.partnerId] === 'DESPACHANTE' && wanted.has('DESPACHANTE')) ?? jobs.find((j) => wanted.has(partnerType[j.partnerId]))
    if (!job) throw new Error(`nenhum job para o portal (tarefas: ${pending.map((x) => `${x.key}/${x.partnerType}`).join(', ')}; jobs: ${jobs.map((j) => `${partnerType[j.partnerId]}:${j.taskKey}`).join(', ')})`)
    const portalUrl = new URL((await call(`/admin/jobs/${job.id}/portal-link`, { method: 'POST', as: ops })).json.url)
    const partnerPage = await session()
    await open(partnerPage, portalUrl.pathname)
    const portalMarks = { tasks: [t('portal.tasks'), { sel: 'h2', closest: 'section' }], done: [t('portal.markDone'), { sel: 'main button' }], docs: [t('portal.documents'), { sel: 'h2', closest: 'section' }] }
    await shot(partnerPage, 'portal0', portalMarks)
    await click(partnerPage, ...portalMarks.done)
    await sleep(1200)
    await shot(partnerPage, 'portal1', { tasks: portalMarks.tasks, docs: portalMarks.docs })

    // (antigo) conectores e preços — fora da apresentação
    if (process.env.CAPTURE_ADMIN_EXTRAS) {
    await open(o, '/admin/partners')
    // ambientes ainda não configurados (linha de teste) não entram na apresentação
    await o.evaluate(() => {
      for (const badge of document.querySelectorAll('main .badge')) if (badge.textContent.trim() === 'Sandbox') badge.parentElement.remove()
    })
    const edit = [t('common.edit'), { sel: 'main button' }]
    await shot(o, 'con0', { hub: [t('admin.connectors.title'), { sel: 'h2', closest: 'section' }], edit })
    await click(o, ...edit)
    await shot(o, 'con1', { mode: [null, { sel: '[role=dialog] select' }] }, { viewportOnly: true })
    await open(o, '/admin/pricing')
    const apiMode = [t('admin.pricing.mode.PARTNER_API'), { sel: '[role=radio]' }]
    await shot(o, 'price0', { api: apiMode })
    await click(o, ...apiMode)
    await sleep(900)
    await shot(o, 'price1', { api: apiMode })
    }

    writeFileSync(path.join(video, `src/shots/${lang}.json`), `${JSON.stringify(shots, null, 1)}\n`)
    console.log(`ok: ${Object.keys(shots).length} capturas (${lang})`)
  } finally {
    await browser?.close()
    api.kill()
    web.kill()
    await sleep(2000)
    if (existsSync(dataDir)) rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
  }
}

async function waitFor(url) {
  for (let i = 0; i < 90; i++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await sleep(1000)
  }
  throw new Error(`sem resposta: ${url}`)
}

/** Rastreio do navio entra pelo mesmo webhook assinado que um parceiro real usaria; depois o parceiro volta a manual. */
async function sendTracking(call, ops, shipmentId, lang) {
  const partner = (await call('/admin/partners', { as: ops })).json.find((p) => p.type === 'TRANSPORTE_MARITIMO')
  const integration = (mode, adapter) => ({ mode, environment: 'PRODUCTION', enabled: true, config: { adapter }, timeoutMs: 15000, maxAttempts: 6 })
  const saved = (await call(`/admin/partners/${partner.id}/integrations`, { method: 'PUT', as: ops, body: integration('WEBHOOK_ONLY', 'http-generic') })).json
  const secret = (await call(`/admin/integrations/${saved.id}/rotate-webhook-secret`, { method: 'POST', as: ops })).json.webhookSecret
  const shipment = (await call(`/shipments/${shipmentId}`, { as: ops })).json
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
  const body = JSON.stringify({
    eventId: `video-${Date.now()}`,
    events: [{ type: 'TRACKING_UPDATE', shipmentRef: shipment.number, message: lang === 'en' ? 'Booking confirmed: vessel and containers assigned' : 'Booking confirmado: navio e contêiner definidos', tracking: { status: lang === 'en' ? 'Booking confirmed' : 'Booking confirmado', vesselName: 'MV Atlantic Pearl', voyage: 'AP-214', containerNumbers: ['ATPU4821937'], blNumber: 'ATP-BEL-00214', etd: day(9), eta: day(27) } }],
  })
  const ts = Math.floor(Date.now() / 1000)
  await call(`/webhooks/${partner.key}`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-at-timestamp': String(ts), 'x-at-signature': `sha256=${createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex')}` } })
  await call(`/admin/partners/${partner.id}/integrations`, { method: 'PUT', as: ops, body: { ...integration('MANUAL', 'manual'), secrets: { webhookSecret: '' } } })
}

/** Troca os textos genéricos do gerador de exemplo por valores fictícios apresentáveis. */
function realistic(value, key, lang) {
  const FAKE = {
    stateRegistration: '15.482.907-3', municipalRegistration: '204.118-6', cnaePrimary: '4632-0/01', cnaeSecondary: '1031-7/00', legalNature: '206-2 Sociedade Empresária Limitada',
    description: lang === 'en' ? 'Processing and export of wild-harvested Brazil nuts.' : 'Beneficiamento e exportação de castanha-do-brasil de origem extrativista.',
    website: 'https://amazoniaorigens.example', street: 'Rodovia Arthur Bernardes', number: '1200', district: 'Pratinha', city: 'Belém', zip: '66816-000', complement: 'Galpão 3',
  }
  if (Array.isArray(value)) return value.map((v) => realistic(v, key, lang))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, realistic(v, k, lang)]))
  if (typeof value !== 'string') return value
  const generic = value.startsWith('Sample') || value === 'Texto de exemplo' || value === 'tag' || value.startsWith('https://example')
  if (!generic) return value
  return FAKE[key] ?? (lang === 'en' ? 'Provided by the company' : 'Informado pela empresa')
}

/** Chave de acesso de NF-e fictícia com dígito verificador válido (módulo 11). */
function nfeKey(uf, yymm, cnpjDigits, series, number) {
  const base = `${uf}${yymm}${cnpjDigits}55${series}${number}1${'48213977'}`
  let sum = 0
  let weight = 2
  for (let i = base.length - 1; i >= 0; i--) {
    sum += Number(base[i]) * weight
    weight = weight === 9 ? 2 : weight + 1
  }
  const rest = sum % 11
  return base + (rest < 2 ? 0 : 11 - rest)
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

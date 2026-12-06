import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { and, count, eq } from 'drizzle-orm'
import { CORE_PARTNER_TYPES, PARTNER_META, PRICING_SERVICES, productInputSchema, sectionsFor, tariffInputSchema, type CompanyType, type PartnerType } from '@amazon-trade/shared'
import { createContext } from '../bootstrap'
import type { AppContext } from '../context'
import { hashPassword } from '../lib/crypto'
import { createProduct } from '../modules/catalog/service'
import { storeFile } from '../modules/files/service'
import type { AuthContext } from '../plugins/auth'
import { sampleSectionData, applyDemoProfile } from './demo-data'
import { SAMPLE_TARIFFS } from './sample-tariffs'
import { companies, companyMembers, companySections, partnerIntegrations, partners, pricingConfig, products, tariffs, users } from './schema'
import { ensureDemoWorld } from '../modules/demo/service'

/**
 * SEED idempotente (pode rodar a cada deploy).
 *
 * PERFIL COMPLETO (`--demo` ou SEED_PROFILE=full) — igual ao ambiente local: equipe, parceiros SANDBOX, empresas
 *   aprovadas, produtos com foto. Em produção exige ALLOW_SANDBOX=true e SEED_DEMO_PASSWORD (>= 12 caracteres;
 *   nenhuma senha fixa em código é usada). Para ambientes de demonstração/teste — não misture com dados reais.
 *
 * PRODUÇÃO (NODE_ENV=production) — perfil enxuto, tudo o que a operação precisa, sem clientes falsos:
 *   - equipe: SEED_ADMIN_* (obrigatório), SEED_OPS_* e SEED_COMPLIANCE_* (opcionais)
 *   - parceiros: um por tipo do núcleo, em modo MANUAL (a operação recebe a tarefa no backoffice até a
 *     integração real ser configurada); e-mail de contato opcional em SEED_PARTNER_EMAIL
 *   - preços: chave por serviço em TABELA e tarifas — as do arquivo SEED_TARIFFS_FILE (JSON de TariffInput[])
 *     ou, na falta dele, as tarifas de AMOSTRA marcadas `isSample`
 *
 * DESENVOLVIMENTO — usuários de equipe, parceiros SANDBOX e, com `--demo`, empresas/produtos de demonstração.
 * As credenciais fixas abaixo existem SOMENTE fora de produção.
 */
const DEV_PASSWORD = 'AmazonTrade#2026'
const isProd = (ctx: AppContext) => ctx.config.NODE_ENV === 'production'
const wantsFull = () => process.argv.includes('--demo') || process.env.SEED_PROFILE === 'full'

/** Senha das contas de equipe/demonstração do perfil completo: fixa só fora de produção. */
function demoPasswordFor(ctx: AppContext) {
  if (!isProd(ctx)) return DEV_PASSWORD
  const pw = process.env.SEED_DEMO_PASSWORD
  if (!pw || pw.length < 12) throw new Error('Perfil completo em produção exige SEED_DEMO_PASSWORD com ao menos 12 caracteres')
  if (!ctx.config.ALLOW_SANDBOX) throw new Error('Perfil completo em produção exige ALLOW_SANDBOX=true (parceiros simulados)')
  return pw
}

async function ensureUser(ctx: AppContext, u: { email: string; fullName: string; password: string; platformRole?: 'COMPLIANCE' | 'OPERATIONS' | 'PLATFORM_ADMIN' }) {
  const [existing] = await ctx.db.select().from(users).where(eq(users.email, u.email)).limit(1)
  if (existing) return existing
  const [row] = await ctx.db
    .insert(users)
    .values({ email: u.email, fullName: u.fullName, passwordHash: await hashPassword(u.password), platformRole: u.platformRole ?? 'NONE', emailVerifiedAt: ctx.now(), locale: 'pt' })
    .returning()
  console.log(`[seed] usuário criado: ${u.email}`)
  return row!
}

async function seedTariffs(ctx: AppContext) {
  const [{ n }] = await ctx.db.select({ n: count() }).from(tariffs)
  if (n > 0) return
  const file = process.env.SEED_TARIFFS_FILE
  if (file) {
    const list = tariffInputSchema.array().parse(JSON.parse(readFileSync(file, 'utf8')))
    await ctx.db.insert(tariffs).values(list.map((x) => ({ service: x.service, match: x.match, pricing: x.pricing, validFrom: x.validFrom, validTo: x.validTo ?? null, label: x.label, isSample: x.isSample })))
    console.log(`[seed] ${list.length} tarifas carregadas de ${file}`)
    return
  }
  await ctx.db.insert(tariffs).values(SAMPLE_TARIFFS.map((x) => ({ service: x.service, match: x.match, pricing: x.pricing, validFrom: x.validFrom, validTo: x.validTo ?? null, label: x.label, isSample: x.isSample })))
  console.log(`[seed] ${SAMPLE_TARIFFS.length} tarifas de AMOSTRA criadas (substitua pelas tabelas reais no backoffice)`)
}

async function seedStaff(ctx: AppContext) {
  if (isProd(ctx)) {
    const staff = [
      ['SEED_ADMIN', 'Administrador', 'PLATFORM_ADMIN'],
      ['SEED_OPS', 'Operações', 'OPERATIONS'],
      ['SEED_COMPLIANCE', 'Compliance', 'COMPLIANCE'],
    ] as const
    for (const [prefix, fullName, platformRole] of staff) {
      const email = process.env[`${prefix}_EMAIL`]
      const password = process.env[`${prefix}_PASSWORD`]
      if (email && password) {
        if (password.length < 12) throw new Error(`${prefix}_PASSWORD precisa ter ao menos 12 caracteres`)
        await ensureUser(ctx, { email: email.toLowerCase(), password, fullName, platformRole })
      } else if (prefix === 'SEED_ADMIN' && !wantsFull()) console.log('[seed] ATENÇÃO: defina SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD para criar o administrador')
    }
    if (!wantsFull()) return
  }
  const password = demoPasswordFor(ctx)
  await ensureUser(ctx, { email: 'admin@amazontrade.local', fullName: 'Admin Amazon Trade', password, platformRole: 'PLATFORM_ADMIN' })
  await ensureUser(ctx, { email: 'ops@amazontrade.local', fullName: 'Operações', password, platformRole: 'OPERATIONS' })
  await ensureUser(ctx, { email: 'compliance@amazontrade.local', fullName: 'Compliance', password, platformRole: 'COMPLIANCE' })
}

const SANDBOX_PARTNERS: { type: PartnerType; key: string; name: string }[] = [
  { type: 'DESPACHANTE', key: 'sandbox-despachante', name: '[SANDBOX] Despachante Aduaneiro' },
  { type: 'TRANSPORTE_MARITIMO', key: 'sandbox-maritimo', name: '[SANDBOX] Transportadora Marítima' },
  { type: 'TRANSPORTE_TERRESTRE', key: 'sandbox-terrestre', name: '[SANDBOX] Transportadora Terrestre' },
  { type: 'CAMBIO', key: 'sandbox-cambio', name: '[SANDBOX] Câmbio' },
  { type: 'SEGURO', key: 'sandbox-seguro', name: '[SANDBOX] Seguradora' },
]

async function seedSandboxPartners(ctx: AppContext) {
  if (isProd(ctx) && !wantsFull()) return
  for (const p of SANDBOX_PARTNERS) {
    const [existing] = await ctx.db.select().from(partners).where(eq(partners.key, p.key)).limit(1)
    if (existing) continue
    const [row] = await ctx.db.insert(partners).values({ ...p, contactEmail: `${p.key}@example.test`, notes: 'Parceiro SIMULADO para desenvolvimento. Não é integração real.' }).returning()
    await ctx.db.insert(partnerIntegrations).values({ partnerId: row!.id, mode: 'API', environment: 'SANDBOX', enabled: true, config: { adapter: 'sandbox', autoComplete: true } })
    console.log(`[seed] parceiro sandbox: ${p.key}`)
  }
}

/** Produção: um parceiro por tipo do núcleo em modo MANUAL, para o fluxo funcionar de ponta a ponta antes das integrações reais. */
async function seedCorePartners(ctx: AppContext) {
  if (!isProd(ctx) || wantsFull()) return
  const email = process.env.SEED_PARTNER_EMAIL
  for (const type of CORE_PARTNER_TYPES) {
    const key = `parceiro-${type.toLowerCase().replace(/_/g, '-')}`
    const [existing] = await ctx.db.select().from(partners).where(eq(partners.key, key)).limit(1)
    if (existing) continue
    const [row] = await ctx.db
      .insert(partners)
      .values({ type, key, name: `${PARTNER_META[type].label.pt} (a definir)`, contactEmail: email, notes: 'Parceiro provisório: atualize nome/contato e configure a integração real em Backoffice → Parceiros.' })
      .returning()
    await ctx.db.insert(partnerIntegrations).values({ partnerId: row!.id, mode: 'MANUAL', environment: 'PRODUCTION', enabled: true, config: { adapter: 'manual' } })
    console.log(`[seed] parceiro provisório (manual): ${key}`)
  }
}

/** Chave tabela × API explícita por serviço (TABELA até haver API de parceiro estável). */
async function seedPricingConfig(ctx: AppContext) {
  for (const service of PRICING_SERVICES) {
    await ctx.db.insert(pricingConfig).values({ service, mode: 'TABLE', fallbackToTable: true }).onConflictDoNothing({ target: pricingConfig.service })
  }
}

// ------------------------------------------------------------------ demonstração
let demoPassword = DEV_PASSWORD
async function ensureDemoCompany(ctx: AppContext, a: { email: string; fullName: string; company: string; type: CompanyType; country: string; extra?: Record<string, unknown> }) {
  const user = await ensureUser(ctx, { email: a.email, fullName: a.fullName, password: demoPassword })
  let [member] = await ctx.db.select().from(companyMembers).where(eq(companyMembers.userId, user.id)).limit(1)
  if (!member) {
    const [company] = await ctx.db.insert(companies).values({ type: a.type, legalName: a.company, tradeName: a.company.replace(/ (Ltda\.|GmbH)$/, ''), country: a.country, onboardingStatus: 'APPROVED', reviewedAt: ctx.now() }).returning()
    ;[member] = await ctx.db.insert(companyMembers).values({ companyId: company!.id, userId: user.id, role: 'OWNER' }).returning()
    for (const [i, s] of sectionsFor(a.type).entries()) {
      const data = sampleSectionData(s, a.type, i) as Record<string, unknown>
      if (s.key === 'company') Object.assign(data, { legalName: a.company, ...(a.extra ?? {}) })
      await ctx.db.insert(companySections).values({ companyId: company!.id, sectionKey: s.key, data: applyDemoProfile(a.type, s.key, data) as never, updatedBy: user.id })
    }
    console.log(`[seed] empresa demo (${a.type}) aprovada: ${a.company}`)
  }
  const [company] = await ctx.db.select().from(companies).where(eq(companies.id, member!.companyId))
  const auth: AuthContext = {
    via: 'bearer',
    user: { id: user.id, email: user.email, fullName: user.fullName, locale: 'pt', platformRole: 'NONE', emailVerifiedAt: user.emailVerifiedAt },
    company: { id: company!.id, type: company!.type, legalName: company!.legalName, onboardingStatus: company!.onboardingStatus, country: company!.country },
    memberRole: 'OWNER',
    partner: null,
  }
  return auth
}

const imageDir = () => path.resolve(import.meta.dirname, '../../../web/public/img')

async function seedDemo(ctx: AppContext) {
  demoPassword = demoPasswordFor(ctx)
  const exporter = await ensureDemoCompany(ctx, { email: 'exportador@demo.local', fullName: 'Marina Tavares', company: 'Castanhas do Xingu Ltda.', type: 'EXPORTER', country: 'BR', extra: { cnpj: '11222333000181' } })
  await ensureDemoCompany(ctx, { email: 'importador@demo.local', fullName: 'Lars Becker', company: 'Nordic Nuts GmbH', type: 'IMPORTER', country: 'DE', extra: { taxId: 'DE811234567' } })

  const catalog = [
    { name: 'Castanha-do-Brasil Crua In Natura', file: 'offer-castanha-crua.webp', price: 6.4, available: 90000, desc: 'Castanha crua, selecionada e descascada, safra do Pará. Baixa umidade e controle de aflatoxina por lote.' },
    { name: 'Castanha-do-Brasil Orgânica Certificada', file: 'offer-castanha-organica.webp', price: 8.9, available: 40000, desc: 'Origem extrativista com certificação orgânica e rastreabilidade por comunidade.' },
    { name: 'Castanha-do-Brasil Premium Tipo 1', file: 'offer-castanha-premium.webp', price: 7.6, available: 60000, desc: 'Calibre superior, seleção eletrônica e embalagem a vácuo para varejo.' },
  ]
  for (const c of catalog) {
    const [existing] = await ctx.db.select().from(products).where(and(eq(products.companyId, exporter.company!.id), eq(products.name, c.name))).limit(1)
    const imageFileIds: string[] = [...(existing?.imageFileIds ?? [])]
    const file = path.join(imageDir(), c.file)
    if (!imageFileIds.length && existsSync(file)) {
      const stored = await storeFile(ctx, ctx.db, { ownerCompanyId: exporter.company!.id, kind: 'PRODUCT_IMAGE', buffer: readFileSync(file), mimeType: 'image/webp', originalName: c.file, createdBy: exporter.user.id })
      imageFileIds.push(stored.id)
    }
    if (existing) {
      if (imageFileIds.length && !existing.imageFileIds.length) await ctx.db.update(products).set({ imageFileIds }).where(eq(products.id, existing.id))
      continue
    }
    const input = productInputSchema.parse({
      name: c.name,
      category: 'Castanha-do-Brasil',
      description: c.desc,
      ncm: '0801.21.00',
      packaging: 'Sacos de 25 kg em big bag',
      originPort: 'BRBEL',
      originState: 'PA',
      harvestYear: 2026,
      basePriceUsdPerKg: c.price,
      minOrderKg: 5000,
      availableKg: c.available,
      leadTimeDays: 25,
      incoterms: ['FOB', 'CFR', 'CIF'],
      destinationCountries: ['DE', 'NL', 'US', 'ES'],
      technicalSheet: { physicochemical: { maxMoisturePct: 5, aflatoxinTolerance: [{ country: 'DE', ppb: 4 }, { country: 'NL', ppb: 4 }, { country: 'US', ppb: 10 }] } },
      status: 'PUBLISHED',
      imageFileIds,
    })
    const created = await createProduct(ctx, exporter, input)
    if (imageFileIds.length) await ctx.db.update(products).set({ imageFileIds }).where(eq(products.id, created.id))
  }
  console.log(`[seed] ${catalog.length} produtos de demonstração publicados`)
}

const ctx = await createContext()
try {
  await seedPricingConfig(ctx)
  await seedTariffs(ctx)
  await seedStaff(ctx)
  await seedSandboxPartners(ctx)
  await seedCorePartners(ctx)
  if (wantsFull()) await seedDemo(ctx)
  if (ctx.config.DEMO_MODE && wantsFull()) {
    await ensureDemoWorld(ctx)
    console.log('[seed] modo demonstração: parceiros de demonstração ativos, sandbox desativado')
  }
  console.log('[seed] concluído')
} finally {
  await ctx.close()
}

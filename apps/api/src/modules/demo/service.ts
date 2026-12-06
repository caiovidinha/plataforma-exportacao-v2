import { and, eq, inArray, like } from 'drizzle-orm'
import { STAGE_DEFS, type PartnerType, type ShipmentDocumentType, type ShipmentTrackingDto } from '@amazon-trade/shared'
import type { AppContext } from '../../context'
import { applyDemoProfile, hasPlaceholders } from '../../db/demo-data'
import { companies, companyMembers, companySections, integrationJobs, orders, partnerIntegrations, partners, products, shipmentTasks, shipments, tariffs, users } from '../../db/schema'
import { hashPassword, randomToken } from '../../lib/crypto'
import { conflict, notFound } from '../../lib/errors'
import { issueActionToken } from '../integrations/portal'
import { addShipmentDocument } from '../shipments/documents'
import { addEvent, getShipmentDto, mergeTracking, updateTask } from '../shipments/service'
import { renderDemoDocument } from './pdf'

/**
 * MODO DEMONSTRAÇÃO (DEMO_MODE=true, só staging).
 * O tour do site usa as contas de demonstração e "parceiros de demonstração" em modo manual:
 * o próprio tour conclui as tarefas dos parceiros (com rastreio e documentos), como fariam pelo portal ou pela API deles.
 */
export const DEMO_ACCOUNTS = { IMPORTER: 'importador@demo.local', EXPORTER: 'exportador@demo.local' } as const
export type DemoActor = keyof typeof DEMO_ACCOUNTS

export const DEMO_PARTNERS: { type: PartnerType; key: string; name: string; user: { email: string; fullName: string } }[] = [
  { type: 'DESPACHANTE', key: 'guajara-despachos', name: 'Guajará Despachos Aduaneiros', user: { email: 'despachante@demo.local', fullName: 'Renato Guajará' } },
  { type: 'TRANSPORTE_MARITIMO', key: 'atlantico-sul', name: 'Atlântico Sul Navegação', user: { email: 'maritimo@demo.local', fullName: 'Helena Prado' } },
  { type: 'TRANSPORTE_TERRESTRE', key: 'via-norte', name: 'Via Norte Transportes', user: { email: 'terrestre@demo.local', fullName: 'Júlio Barros' } },
  { type: 'CAMBIO', key: 'ponte-cambio', name: 'Ponte Câmbio', user: { email: 'cambio@demo.local', fullName: 'Sofia Mendes' } },
  { type: 'SEGURO', key: 'rio-mar-seguros', name: 'Rio Mar Seguros', user: { email: 'seguro@demo.local', fullName: 'André Lobato' } },
]

export function assertDemo(ctx: AppContext) {
  if (!ctx.config.DEMO_MODE) throw notFound('not_found')
}

async function demoCompany(ctx: AppContext, actor: DemoActor) {
  const [row] = await ctx.db
    .select({ user: users, company: companies })
    .from(users)
    .innerJoin(companyMembers, eq(companyMembers.userId, users.id))
    .innerJoin(companies, eq(companies.id, companyMembers.companyId))
    .where(eq(users.email, DEMO_ACCOUNTS[actor]))
    .limit(1)
  if (!row) throw conflict('demo_not_seeded', 'Contas de demonstração ausentes: rode o seed com SEED_PROFILE=full')
  return row
}

export const demoUserId = async (ctx: AppContext, actor: DemoActor) => (await demoCompany(ctx, actor)).user.id

/**
 * Deixa o ambiente pronto para o tour (idempotente): parceiros de demonstração ativos em modo manual,
 * parceiros simulados (sandbox) desativados e tarifas sem o selo de amostra.
 */
/**
 * Parceiros de demonstração ativos (modo manual), cada um com um usuário do portal do parceiro.
 * Os embarques de demonstração que estavam com parceiros simulados (sandbox) passam para eles,
 * para o portal de cada parceiro já mostrar trabalho.
 */
export async function ensureDemoPartners(ctx: AppContext) {
  const password = process.env.SEED_DEMO_PASSWORD && process.env.SEED_DEMO_PASSWORD.length >= 12 ? process.env.SEED_DEMO_PASSWORD : ctx.config.NODE_ENV === 'production' ? randomToken(24) : 'AmazonTrade#2026'
  const byType = new Map<PartnerType, string>()
  for (const p of DEMO_PARTNERS) {
    let [row] = await ctx.db.select().from(partners).where(eq(partners.key, p.key)).limit(1)
    if (!row) {
      ;[row] = await ctx.db
        .insert(partners)
        .values({ type: p.type, key: p.key, name: p.name, contactName: p.user.fullName, contactEmail: `operacoes@${p.key}.example`, active: true, notes: 'Parceiro de demonstração (DEMO_MODE).' })
        .returning()
    } else if (!row.active) await ctx.db.update(partners).set({ active: true }).where(eq(partners.id, row.id))
    byType.set(p.type, row!.id)
    const [integration] = await ctx.db.select().from(partnerIntegrations).where(eq(partnerIntegrations.partnerId, row!.id)).limit(1)
    if (!integration) await ctx.db.insert(partnerIntegrations).values({ partnerId: row!.id, mode: 'MANUAL', environment: 'PRODUCTION', enabled: true, config: { adapter: 'manual' } })
    const [user] = await ctx.db.select().from(users).where(eq(users.email, p.user.email)).limit(1)
    if (!user) {
      await ctx.db.insert(users).values({ email: p.user.email, fullName: p.user.fullName, passwordHash: await hashPassword(password), partnerId: row!.id, emailVerifiedAt: ctx.now(), locale: 'pt' })
    } else if (user.partnerId !== row!.id || user.disabledAt) {
      await ctx.db.update(users).set({ partnerId: row!.id, disabledAt: null }).where(eq(users.id, user.id))
    }
  }
  const sandbox = await ctx.db.select().from(partners).where(like(partners.key, 'sandbox-%'))
  if (sandbox.length) {
    await ctx.db.update(partners).set({ active: false }).where(and(like(partners.key, 'sandbox-%'), eq(partners.active, true)))
    const exporter = await demoCompany(ctx, 'EXPORTER').catch(() => null)
    const importer = await demoCompany(ctx, 'IMPORTER').catch(() => null)
    if (exporter && importer) {
      const demoShipments = await ctx.db
        .select({ id: shipments.id })
        .from(shipments)
        .innerJoin(orders, eq(orders.id, shipments.orderId))
        .where(and(eq(orders.exporterCompanyId, exporter.company.id), eq(orders.importerCompanyId, importer.company.id)))
      const ids = demoShipments.map((s) => s.id)
      if (ids.length) {
        for (const sb of sandbox) {
          const target = byType.get(sb.type)
          if (target) await ctx.db.update(integrationJobs).set({ partnerId: target }).where(and(eq(integrationJobs.partnerId, sb.id), inArray(integrationJobs.shipmentId, ids)))
        }
      }
    }
  }
}

export async function demoPartnerUserId(ctx: AppContext, type: PartnerType) {
  const email = DEMO_PARTNERS.find((p) => p.type === type)!.user.email
  let [row] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
  if (!row) {
    await ensureDemoPartners(ctx)
    ;[row] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
  }
  return row!.id
}

export async function ensureDemoWorld(ctx: AppContext) {
  await ensureDemoPartners(ctx)
  await ctx.db.update(tariffs).set({ isSample: false, label: null }).where(eq(tariffs.isSample, true))

  const exporter = await demoCompany(ctx, 'EXPORTER')
  const importer = await demoCompany(ctx, 'IMPORTER')
  // cadastro das empresas de demonstração com dados verossímeis (troca valores "Sample …" de seeds antigos)
  for (const c of [exporter.company, importer.company]) {
    const rows = await ctx.db.select().from(companySections).where(eq(companySections.companyId, c.id))
    for (const r of rows) {
      if (!hasPlaceholders(r.data)) continue
      await ctx.db.update(companySections).set({ data: applyDemoProfile(c.type, r.sectionKey, r.data as Record<string, unknown>) as never }).where(and(eq(companySections.companyId, c.id), eq(companySections.sectionKey, r.sectionKey)))
    }
  }
  const list = await ctx.db.select().from(products).where(and(eq(products.companyId, exporter.company.id), eq(products.status, 'PUBLISHED')))
  const product = list.find((p) => /crua|raw/i.test(p.name)) ?? list[0]
  if (!product) throw conflict('demo_not_seeded', 'Produto de demonstração ausente')
  return {
    product: { id: product.id, name: product.name, minOrderKg: product.minOrderKg },
    exporter: { name: exporter.company.tradeName || exporter.company.legalName, person: exporter.user.fullName },
    importer: { name: importer.company.tradeName || importer.company.legalName, person: importer.user.fullName },
  }
}

/** Só embarques entre as empresas de demonstração podem ser movidos pelo tour. */
async function demoShipment(ctx: AppContext, shipmentId: string) {
  const [row] = await ctx.db.select({ s: shipments, o: orders }).from(shipments).innerJoin(orders, eq(orders.id, shipments.orderId)).where(eq(shipments.id, shipmentId)).limit(1)
  if (!row) throw notFound('shipment_not_found')
  const exporter = await demoCompany(ctx, 'EXPORTER')
  const importer = await demoCompany(ctx, 'IMPORTER')
  if (row.o.exporterCompanyId !== exporter.company.id || row.o.importerCompanyId !== importer.company.id) throw notFound('shipment_not_found')
  return row
}

async function demoPartner(ctx: AppContext, type: PartnerType) {
  const key = DEMO_PARTNERS.find((p) => p.type === type)!.key
  const [row] = await ctx.db.select().from(partners).where(eq(partners.key, key)).limit(1)
  if (!row) throw conflict('demo_not_ready', 'Rode /demo/prepare antes')
  return row
}

// ------------------------------------------------------------------ efeitos por tarefa (rastreio + documento)
const inDays = (n: number, now: Date) => new Date(now.getTime() + n * 86400_000).toISOString().slice(0, 10)
const seq = (shipmentNumber: string) => shipmentNumber.replace(/\D/g, '').slice(-4).padStart(4, '0')

interface Effect {
  tracking?: (n: string, now: Date) => ShipmentTrackingDto
  document?: { type: ShipmentDocumentType; title: string; subtitle: string; ref: (n: string) => string; rows: (x: DocContext) => [string, string][] }
}
interface DocContext {
  number: string
  product: string
  quantityKg: number
  origin: string
  destination: string
  exporter: string
  importer: string
  incoterm: string
  tracking: ShipmentTrackingDto
  now: Date
}
const kg = (n: number) => `${n.toLocaleString('pt-BR')} kg`

const EFFECTS: Record<string, Effect> = {
  INSURANCE_ISSUED: {
    document: {
      type: 'INSURANCE_POLICY',
      title: 'Apólice de seguro de transporte internacional',
      subtitle: 'International cargo insurance policy',
      ref: (n) => `RMS-TI-2026-${seq(n)}`,
      rows: (x) => [
        ['Segurado / Insured', x.exporter],
        ['Beneficiário / Beneficiary', x.importer],
        ['Mercadoria / Goods', `${x.product} · ${kg(x.quantityKg)}`],
        ['Trajeto / Route', `${x.origin} → ${x.destination}`],
        ['Cobertura / Coverage', 'Cláusulas ICC (A) — todos os riscos / all risks, armazém a armazém'],
        ['Vigência / Validity', `${inDays(0, x.now)} a ${inDays(60, x.now)}`],
      ],
    },
  },
  MARITIME_BOOKING_CONFIRMED: { tracking: (n, now) => ({ status: 'BOOKING_CONFIRMED', vesselName: 'MV RIO TAPAJÓS', voyage: `${seq(n).slice(-3)}N`, etd: inDays(12, now), eta: inDays(34, now) }) },
  CARGO_DELIVERED_TO_PORT: { tracking: (n) => ({ status: 'GATE_IN', containerNumbers: [`ASNU${seq(n)}417`] }) },
  EXPORT_DOCS_PREPARED: {
    document: {
      type: 'PACKING_LIST',
      title: 'Romaneio de carga',
      subtitle: 'Packing list',
      ref: (n) => `PL-${seq(n)}`,
      rows: (x) => [
        ['Exportador / Exporter', x.exporter],
        ['Importador / Consignee', x.importer],
        ['Mercadoria / Goods', `${x.product} · NCM 0801.21.00`],
        ['Volumes / Packages', `${Math.ceil(x.quantityKg / 25)} sacos de 25 kg em ${Math.ceil(x.quantityKg / 1000)} big bags`],
        ['Peso líquido / Net weight', kg(x.quantityKg)],
        ['Peso bruto / Gross weight', kg(Math.round(x.quantityKg * 1.02))],
        ['Contêiner / Container', x.tracking.containerNumbers?.join(', ') ?? '—'],
      ],
    },
  },
  AFLATOXIN_LAB_REPORT: {
    document: {
      type: 'LAB_REPORT_AFLATOXIN',
      title: 'Laudo de análise — aflatoxinas',
      subtitle: 'Aflatoxin analysis report (HPLC)',
      ref: (n) => `LAB-${seq(n)}-26`,
      rows: (x) => [
        ['Amostra / Sample', `${x.product} · lote ${seq(x.number)}`],
        ['Aflatoxina B1', '0,9 µg/kg'],
        ['Aflatoxinas totais / Total', '1,6 µg/kg'],
        ['Limite do destino / Destination limit', '≤ 4,0 µg/kg (UE)'],
        ['Umidade / Moisture', '4,1 %'],
        ['Resultado / Result', 'APROVADO / APPROVED'],
      ],
    },
  },
  PHYTOSANITARY_CERTIFICATE: {
    document: {
      type: 'PHYTOSANITARY_CERTIFICATE',
      title: 'Certificado fitossanitário',
      subtitle: 'Phytosanitary certificate',
      ref: (n) => `CF-PA-2026-${seq(n)}`,
      rows: (x) => [
        ['Exportador / Exporter', x.exporter],
        ['Destinatário / Consignee', x.importer],
        ['Produto / Product', `${x.product} (Bertholletia excelsa)`],
        ['Quantidade / Quantity', kg(x.quantityKg)],
        ['Ponto de saída / Point of exit', x.origin],
        ['Declaração / Declaration', 'Inspecionado e considerado livre de pragas quarentenárias / free from quarantine pests'],
      ],
    },
  },
  EXPORT_DECLARATION_REGISTERED: {
    document: {
      type: 'DU_E',
      title: 'Declaração Única de Exportação (DU-E)',
      subtitle: 'Export declaration — registered and cleared',
      ref: (n) => `26BR000${seq(n)}417-3`,
      rows: (x) => [
        ['Exportador / Exporter', x.exporter],
        ['Mercadoria / Goods', `${x.product} · NCM 0801.21.00`],
        ['Quantidade / Quantity', kg(x.quantityKg)],
        ['Incoterm', x.incoterm],
        ['Local de embarque / Port of loading', x.origin],
        ['Situação / Status', 'Desembaraçada / Cleared'],
      ],
    },
  },
  CARGO_LOADED: { tracking: () => ({ status: 'LOADED' }) },
  BL_ISSUED: {
    tracking: (n) => ({ status: 'SAILING', blNumber: `ASNV26${seq(n)}0417` }),
    document: {
      type: 'BILL_OF_LADING',
      title: 'Conhecimento de embarque marítimo',
      subtitle: 'Bill of Lading',
      ref: (n) => `ASNV26${seq(n)}0417`,
      rows: (x) => [
        ['Embarcador / Shipper', x.exporter],
        ['Consignatário / Consignee', x.importer],
        ['Navio · viagem / Vessel · voyage', [x.tracking.vesselName, x.tracking.voyage].filter(Boolean).join(' · ') || '—'],
        ['Porto de embarque / Port of loading', x.origin],
        ['Porto de descarga / Port of discharge', x.destination],
        ['Contêiner / Container', x.tracking.containerNumbers?.join(', ') ?? '—'],
        ['Descrição / Description', `${x.product} · ${kg(x.quantityKg)}`],
      ],
    },
  },
  FX_CONTRACT_SIGNED: {
    document: {
      type: 'FX_CONTRACT',
      title: 'Contrato de câmbio de exportação',
      subtitle: 'Export FX contract',
      ref: (n) => `PC-26-${seq(n)}`,
      rows: (x) => [
        ['Exportador / Exporter', x.exporter],
        ['Pagador / Payer', x.importer],
        ['Natureza / Nature', 'Exportação de mercadorias'],
        ['Liquidação / Settlement', 'D+2 após recebimento do SWIFT'],
      ],
    },
  },
  PAYMENT_RECEIVED: {
    document: {
      type: 'SWIFT_PROOF',
      title: 'Comprovante de recebimento (SWIFT MT103)',
      subtitle: 'Payment received',
      ref: (n) => `MT103-${seq(n)}`,
      rows: (x) => [
        ['Ordenante / Ordering customer', x.importer],
        ['Beneficiário / Beneficiary', x.exporter],
        ['Referência / Reference', x.number],
        ['Situação / Status', 'Crédito confirmado / Credit confirmed'],
      ],
    },
  },
}

const ARRIVAL: ShipmentTrackingDto = { status: 'ARRIVED' }

/**
 * Conclui a próxima tarefa de parceiro da etapa atual (ou a indicada), como o parceiro faria:
 * atualiza o rastreio, anexa o documento e marca a tarefa como concluída (o que pode avançar a etapa).
 */
export async function partnerStep(ctx: AppContext, shipmentId: string, taskKey?: string) {
  const { s } = await demoShipment(ctx, shipmentId)
  if (s.status !== 'IN_PROGRESS') return { taskKey: null, stageDone: true, shipment: await getShipmentDto(ctx, shipmentId) }
  const open = (await ctx.db.select().from(shipmentTasks).where(and(eq(shipmentTasks.shipmentId, shipmentId), eq(shipmentTasks.stage, s.stage)))).filter(
    (t) => t.partnerType && t.status !== 'DONE' && t.status !== 'SKIPPED',
  )
  const task = taskKey ? open.find((t) => t.key === taskKey) : open[0]
  if (!task) return { taskKey: null, stageDone: open.length === 0, shipment: await getShipmentDto(ctx, shipmentId) }
  const partner = await demoPartner(ctx, task.partnerType!)
  const fx = EFFECTS[task.key] ?? {}
  const now = ctx.now()
  const ref = { source: 'PARTNER' as const, partnerId: partner.id, partnerType: partner.type }

  if (fx.tracking) {
    const patch = fx.tracking(s.number, now)
    await mergeTracking(ctx, shipmentId, patch)
    await addEvent(ctx.db, { shipmentId, type: 'TRACKING_UPDATE', ...ref, message: `${partner.name}: ${patch.status}`, data: patch as Record<string, unknown> })
  }
  if (fx.document) {
    const dto = await getShipmentDto(ctx, shipmentId)
    const d = fx.document
    const buffer = await renderDemoDocument({
      title: d.title,
      subtitle: d.subtitle,
      issuer: partner.name,
      reference: d.ref(s.number),
      issuedAt: now,
      shipmentNumber: s.number,
      rows: d.rows({ number: s.number, product: dto.productName, quantityKg: dto.quantityKg, origin: dto.originPort, destination: dto.destinationPort, exporter: dto.exporter.name, importer: dto.importer.name, incoterm: dto.incoterm, tracking: dto.tracking, now }),
    })
    await addShipmentDocument(ctx, shipmentId, { type: d.type, source: 'PARTNER', partnerId: partner.id, partnerType: partner.type, file: { buffer, mimeType: 'application/pdf', originalName: `${d.ref(s.number)}.pdf` } })
  }
  const title = STAGE_DEFS.flatMap((x) => x.tasks).find((x) => x.key === task.key)?.title.pt ?? task.key
  const shipment = await updateTask(ctx, shipmentId, task.key, 'DONE', { ...ref, message: `${partner.name}: ${title}`, externalRef: fx.document?.ref(s.number) })
  if (task.key === 'PAYMENT_RECEIVED' || shipment.status === 'COMPLETED') {
    await mergeTracking(ctx, shipmentId, ARRIVAL)
  }
  return { taskKey: task.key, stageDone: shipment.stage !== s.stage || shipment.status !== 'IN_PROGRESS', shipment: await getShipmentDto(ctx, shipmentId) }
}

/** Link do portal do parceiro (sem login) para uma tarefa aberta da etapa atual. */
export async function portalLink(ctx: AppContext, shipmentId: string, partnerType: PartnerType) {
  const { s } = await demoShipment(ctx, shipmentId)
  const partner = await demoPartner(ctx, partnerType)
  const [task] = await ctx.db
    .select()
    .from(shipmentTasks)
    .where(and(eq(shipmentTasks.shipmentId, shipmentId), eq(shipmentTasks.stage, s.stage), eq(shipmentTasks.partnerType, partnerType), inArray(shipmentTasks.status, ['PENDING', 'IN_PROGRESS'])))
    .limit(1)
  const { token } = await issueActionToken(ctx, { partnerId: partner.id, shipmentId, taskKey: task?.key ?? null, ttlDays: 1 })
  return { path: `/partner/${token}`, partner: partner.name, taskKey: task?.key ?? null }
}

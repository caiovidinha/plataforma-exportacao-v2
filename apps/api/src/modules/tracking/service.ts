import { asc, desc, eq } from 'drizzle-orm'
import {
  getStageDef,
  L,
  MAIN_FLOW,
  portByCode,
  STAGE_DEFS,
  tr,
  type Locale,
  type ShipmentStage,
  type TrackingDto,
  type TrackingStageState,
} from '@amazon-trade/shared'
import type { AppContext } from '../../context'
import { companies, orders, products, shipmentEvents, shipmentTasks, shipments } from '../../db/schema'
import { normalizeTrackingCode } from '../../lib/crypto'
import { notFound } from '../../lib/errors'

const TASK_TITLES = new Map(STAGE_DEFS.flatMap((s) => s.tasks.map((t) => [t.key, t.title] as const)))

const DOC_LABELS: Record<string, L> = {
  BILL_OF_LADING: L('Conhecimento de embarque (BL)', 'Bill of Lading (BL)', 'Conocimiento de embarque (BL)'),
  CERTIFICATE_OF_ORIGIN: L('Certificado de origem', 'Certificate of origin', 'Certificado de origen'),
  COMMERCIAL_INVOICE: L('Fatura comercial', 'Commercial invoice', 'Factura comercial'),
  CONTRACT: L('Contrato', 'Contract', 'Contrato'),
  DU_E: L('DU-E (declaração de exportação)', 'DU-E (export declaration)', 'DU-E (declaración de exportación)'),
  FX_CONTRACT: L('Contrato de câmbio', 'FX contract', 'Contrato de cambio'),
  INSURANCE_POLICY: L('Apólice de seguro', 'Insurance policy', 'Póliza de seguro'),
  LAB_REPORT_AFLATOXIN: L('Laudo de aflatoxina', 'Aflatoxin lab report', 'Informe de aflatoxina'),
  NF_E: L('Nota fiscal (NF-e)', 'Invoice (NF-e)', 'Factura (NF-e)'),
  PACKING_LIST: L('Romaneio (packing list)', 'Packing list', 'Lista de empaque'),
  PHYTOSANITARY_CERTIFICATE: L('Certificado fitossanitário', 'Phytosanitary certificate', 'Certificado fitosanitario'),
  SANITARY_CERTIFICATE: L('Certificado sanitário', 'Sanitary certificate', 'Certificado sanitario'),
  SWIFT_PROOF: L('Comprovante SWIFT', 'SWIFT proof', 'Comprobante SWIFT'),
  OTHER: L('Documento', 'Document', 'Documento'),
}

export const docLabel = (type: string, lang: Locale) => tr(DOC_LABELS[type] ?? DOC_LABELS.OTHER!, lang)

const VESSEL_STATUS: Record<string, L> = {
  BOOKING_CONFIRMED: L('Reserva no navio confirmada', 'Booking confirmed', 'Reserva confirmada'),
  GATE_IN: L('Contêiner no terminal', 'Container at terminal', 'Contenedor en terminal'),
  LOADED: L('Carga embarcada', 'Cargo loaded', 'Carga embarcada'),
  SAILING: L('Em navegação', 'Sailing', 'En navegación'),
  TRANSSHIPMENT: L('Em transbordo', 'In transshipment', 'En transbordo'),
  ARRIVED: L('Chegou ao porto de destino', 'Arrived at destination port', 'Llegó al puerto de destino'),
  DISCHARGED: L('Descarregada no destino', 'Discharged at destination', 'Descargada en destino'),
  DELIVERED: L('Entregue', 'Delivered', 'Entregada'),
}

const T = {
  created: L('Embarque criado a partir do pedido', 'Shipment created from the order', 'Embarque creado a partir del pedido'),
  completed: L('Embarque concluído', 'Shipment completed', 'Embarque concluido'),
  closed: L('Ocorrência tratada; embarque encerrado', 'Issue resolved; shipment closed', 'Incidencia resuelta; embarque cerrado'),
  stage: L('Etapa iniciada: {x}', 'Stage started: {x}', 'Etapa iniciada: {x}'),
  doc: L('Documento disponível: {x}', 'Document available: {x}', 'Documento disponible: {x}'),
  vessel: L('Atualização do navio: {x}', 'Vessel update: {x}', 'Actualización del buque: {x}'),
}
const fill = (text: L, lang: Locale, x: string) => tr(text, lang).replace('{x}', x)

const PUBLIC_EVENTS = ['SHIPMENT_CREATED', 'STAGE_ENTERED', 'TASK_DONE', 'TRACKING_UPDATE', 'DOCUMENT_ADDED', 'SHIPMENT_COMPLETED', 'SHIPMENT_CLOSED']

const port = (code: string) => {
  const p = portByCode(code)
  return { code, name: p?.name ?? code, country: p?.country ?? '' }
}

/** Monta a visão de rastreio. `participant` inclui empresas e o id (para documentos); o acesso por código não. */
export async function buildTracking(ctx: AppContext, shipmentId: string, lang: Locale, participant: boolean): Promise<TrackingDto> {
  const [row] = await ctx.db
    .select({ s: shipments, o: orders, p: products })
    .from(shipments)
    .innerJoin(orders, eq(orders.id, shipments.orderId))
    .innerJoin(products, eq(products.id, orders.productId))
    .where(eq(shipments.id, shipmentId))
    .limit(1)
  if (!row) throw notFound('shipment_not_found')
  const { s, o, p } = row
  const tasks = await ctx.db.select().from(shipmentTasks).where(eq(shipmentTasks.shipmentId, s.id))
  const events = await ctx.db
    .select()
    .from(shipmentEvents)
    .where(eq(shipmentEvents.shipmentId, s.id))
    .orderBy(asc(shipmentEvents.occurredAt), asc(shipmentEvents.createdAt))

  const entered = new Map<ShipmentStage, string>()
  for (const e of events) {
    const st = (e.data as { stage?: ShipmentStage }).stage
    if (e.type === 'STAGE_ENTERED' && st && !entered.has(st)) entered.set(st, e.occurredAt.toISOString())
  }
  const exception = !MAIN_FLOW.includes(s.stage)
  const flow: ShipmentStage[] = exception ? [...MAIN_FLOW.slice(0, MAIN_FLOW.indexOf('MERCADORIA_LIBERADA') + 1), s.stage] : MAIN_FLOW
  const idx = flow.indexOf(s.stage)
  const closed = s.status === 'COMPLETED' || s.status === 'CANCELLED'

  const stages = flow.map((stage, i) => {
    const def = getStageDef(stage)
    const state: TrackingStageState = closed || i < idx ? 'done' : i === idx ? 'current' : 'upcoming'
    const next = flow[i + 1]
    const completedAt = state === 'done' ? (next ? entered.get(next) : null) ?? s.completedAt?.toISOString() ?? null : null
    return {
      stage,
      title: tr(def.title, lang),
      description: tr(def.description, lang),
      state,
      enteredAt: entered.get(stage) ?? (i === 0 ? s.createdAt.toISOString() : null),
      completedAt,
      tasks: tasks
        .filter((t) => t.stage === stage)
        .map((t) => ({ key: t.key, title: tr(TASK_TITLES.get(t.key) ?? L(t.key, t.key), lang), done: t.status === 'DONE' || t.status === 'SKIPPED', completedAt: t.completedAt?.toISOString() ?? null })),
    }
  })
  const required = tasks.filter((t) => t.required && flow.includes(t.stage))
  const progress = closed ? 100 : required.length ? Math.round((required.filter((t) => t.status === 'DONE' || t.status === 'SKIPPED').length / required.length) * 100) : 0

  const timeline: TrackingDto['events'] = []
  for (const e of events) {
    if (!PUBLIC_EVENTS.includes(e.type)) continue
    const data = e.data as { stage?: ShipmentStage; type?: string; status?: string }
    let title: string | null = null
    let kind: TrackingDto['events'][number]['kind'] = 'shipment'
    if (e.type === 'SHIPMENT_CREATED') title = tr(T.created, lang)
    else if (e.type === 'SHIPMENT_COMPLETED') title = tr(T.completed, lang)
    else if (e.type === 'SHIPMENT_CLOSED') title = tr(T.closed, lang)
    else if (e.type === 'STAGE_ENTERED' && data.stage) {
      if (data.stage === 'NEGOCIO' && events.some((x) => x.type === 'SHIPMENT_CREATED')) continue
      title = fill(T.stage, lang, tr(getStageDef(data.stage).title, lang))
      kind = 'stage'
    } else if (e.type === 'TASK_DONE' && e.taskKey) {
      const t = TASK_TITLES.get(e.taskKey)
      if (!t) continue
      title = tr(t, lang)
      kind = 'task'
    } else if (e.type === 'TRACKING_UPDATE') {
      const st = data.status ? VESSEL_STATUS[data.status] : undefined
      if (!st) continue
      title = fill(T.vessel, lang, tr(st, lang))
      kind = 'tracking'
    } else if (e.type === 'DOCUMENT_ADDED' && data.type) {
      title = fill(T.doc, lang, docLabel(data.type, lang))
      kind = 'document'
    }
    if (title) timeline.push({ id: e.id, at: e.occurredAt.toISOString(), title, kind })
  }
  timeline.reverse()

  const v = s.tracking
  const extra: Partial<TrackingDto> = {}
  if (participant) {
    const [exp] = await ctx.db.select().from(companies).where(eq(companies.id, o.exporterCompanyId))
    const [imp] = await ctx.db.select().from(companies).where(eq(companies.id, o.importerCompanyId))
    Object.assign(extra, { exporter: exp?.tradeName || exp?.legalName, importer: imp?.tradeName || imp?.legalName, shipmentId: s.id })
  }
  const last = events.at(-1)?.occurredAt ?? s.createdAt
  return {
    code: s.trackingCode ?? '',
    number: s.number,
    status: s.status,
    stage: s.stage,
    stageTitle: tr(getStageDef(s.stage).title, lang),
    product: p.name,
    quantityKg: o.quantityKg,
    incoterm: o.incoterm,
    origin: port(o.originPort),
    destination: port(o.destinationPort),
    ...extra,
    progress,
    stages,
    vessel: {
      name: v.vesselName,
      voyage: v.voyage,
      containers: v.containerNumbers,
      bl: v.blNumber,
      etd: v.etd,
      eta: v.eta,
      status: v.status,
      statusLabel: v.status && VESSEL_STATUS[v.status] ? tr(VESSEL_STATUS[v.status]!, lang) : v.status,
    },
    events: timeline,
    createdAt: s.createdAt.toISOString(),
    updatedAt: last.toISOString(),
    completedAt: s.completedAt?.toISOString() ?? null,
  }
}

export async function trackByCode(ctx: AppContext, input: string, lang: Locale) {
  const code = normalizeTrackingCode(input)
  if (!code) throw notFound('tracking_not_found', 'Código de rastreio não encontrado')
  const [s] = await ctx.db.select({ id: shipments.id }).from(shipments).where(eq(shipments.trackingCode, code)).limit(1)
  if (!s) throw notFound('tracking_not_found', 'Código de rastreio não encontrado')
  return buildTracking(ctx, s.id, lang, false)
}

/** Embarques da empresa do usuário (exportador ou importador), mais recentes primeiro. */
export async function myTracking(ctx: AppContext, company: { id: string; type: string }, lang: Locale) {
  const col = company.type === 'EXPORTER' ? orders.exporterCompanyId : orders.importerCompanyId
  const rows = await ctx.db
    .select({ id: shipments.id })
    .from(shipments)
    .innerJoin(orders, eq(orders.id, shipments.orderId))
    .where(eq(col, company.id))
    .orderBy(desc(shipments.createdAt))
    .limit(50)
  return Promise.all(rows.map((r) => buildTracking(ctx, r.id, lang, true)))
}


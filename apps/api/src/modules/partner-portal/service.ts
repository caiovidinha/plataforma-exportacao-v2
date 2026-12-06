import { and, desc, eq, inArray, isNotNull, or } from 'drizzle-orm'
import {
  STAGE_DEFS,
  type IntegrationOperation,
  type PartnerPortalOverviewDto,
  type PartnerPortalShipmentDetailDto,
  type PartnerPortalShipmentDto,
  type PartnerType,
  type ShipmentDocumentType,
  type ShipmentDto,
} from '@amazon-trade/shared'
import type { AppContext } from '../../context'
import { integrationJobs, partnerActionTokens, partnerIntegrations, partners, shipmentDocuments, shipmentEvents } from '../../db/schema'
import { notFound } from '../../lib/errors'
import { buildDispatchPayload } from '../integrations/payloads'
import { listShipmentDocuments } from '../shipments/documents'
import { getShipmentDto, listShipmentEvents } from '../shipments/service'

export interface PortalPartner {
  id: string
  type: PartnerType
  key: string
  name: string
}

/**
 * PORTAL DO PARCEIRO (com login). O parceiro só enxerga os embarques em que foi acionado
 * (fila de integração, eventos ou link do portal-lite) e, em cada um, só as tarefas do seu tipo,
 * os documentos necessários para a sua parte e os dados que a plataforma repassa a ele.
 */

/** Documentos do embarque que cada tipo de parceiro precisa ver (além dos que ele mesmo enviou). */
export const VISIBLE_DOCUMENTS: Record<PartnerType, ShipmentDocumentType[]> = {
  DESPACHANTE: ['COMMERCIAL_INVOICE', 'PACKING_LIST', 'NF_E', 'CERTIFICATE_OF_ORIGIN', 'PHYTOSANITARY_CERTIFICATE', 'SANITARY_CERTIFICATE', 'LAB_REPORT_AFLATOXIN', 'DU_E', 'BILL_OF_LADING'],
  TRANSPORTE_MARITIMO: ['COMMERCIAL_INVOICE', 'PACKING_LIST', 'DU_E', 'BILL_OF_LADING'],
  TRANSPORTE_TERRESTRE: ['NF_E', 'PACKING_LIST'],
  CAMBIO: ['COMMERCIAL_INVOICE', 'DU_E', 'BILL_OF_LADING', 'FX_CONTRACT', 'SWIFT_PROOF'],
  SEGURO: ['COMMERCIAL_INVOICE', 'PACKING_LIST', 'BILL_OF_LADING', 'INSURANCE_POLICY'],
} as Record<PartnerType, ShipmentDocumentType[]>

const visibleTypes = (type: PartnerType) => VISIBLE_DOCUMENTS[type] ?? []

/** Embarques em que este parceiro foi acionado. */
export async function partnerShipmentIds(ctx: AppContext, partnerId: string): Promise<string[]> {
  const [jobs, events, tokens] = await Promise.all([
    ctx.db.selectDistinct({ id: integrationJobs.shipmentId }).from(integrationJobs).where(and(eq(integrationJobs.partnerId, partnerId), isNotNull(integrationJobs.shipmentId))),
    ctx.db.selectDistinct({ id: shipmentEvents.shipmentId }).from(shipmentEvents).where(eq(shipmentEvents.partnerId, partnerId)),
    ctx.db.selectDistinct({ id: partnerActionTokens.shipmentId }).from(partnerActionTokens).where(and(eq(partnerActionTokens.partnerId, partnerId), isNotNull(partnerActionTokens.shipmentId))),
  ])
  return [...new Set([...jobs, ...events, ...tokens].map((r) => r.id).filter((x): x is string => !!x))]
}

export async function assertPartnerShipment(ctx: AppContext, partner: PortalPartner, shipmentId: string) {
  const ids = await partnerShipmentIds(ctx, partner.id)
  // resposta idêntica para "não existe" e "não é seu"
  if (!ids.includes(shipmentId)) throw notFound('shipment_not_found')
}

const isOpen = (s: ShipmentDto) => s.status === 'IN_PROGRESS' || s.status === 'DISPUTE'

function toPortalShipment(s: ShipmentDto, type: PartnerType): PartnerPortalShipmentDto {
  const tasks = s.tasks.filter((t) => t.partnerType === type)
  const openTasks = isOpen(s) ? tasks.filter((t) => t.stage === s.stage && t.status !== 'DONE' && t.status !== 'SKIPPED').length : 0
  return {
    id: s.id,
    number: s.number,
    status: s.status,
    stage: s.stage,
    productName: s.productName,
    quantityKg: s.quantityKg,
    incoterm: s.incoterm,
    originPort: s.originPort,
    destinationPort: s.destinationPort,
    exporterName: s.exporter.name,
    importerName: s.importer.name,
    tracking: s.tracking,
    tasks,
    openTasks,
    createdAt: s.createdAt,
  }
}

export async function listPartnerShipments(ctx: AppContext, partner: PortalPartner): Promise<PartnerPortalShipmentDto[]> {
  const ids = await partnerShipmentIds(ctx, partner.id)
  const list = await Promise.all(ids.map((id) => getShipmentDto(ctx, id)))
  return list
    .map((s) => toPortalShipment(s, partner.type))
    .sort((a, b) => b.openTasks - a.openTasks || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 200)
}

/** Eventos que interessam ao parceiro: os dele, os do seu tipo e a evolução das etapas. */
const relevantEvent = (partner: PortalPartner) =>
  or(eq(shipmentEvents.partnerId, partner.id), eq(shipmentEvents.partnerType, partner.type), inArray(shipmentEvents.type, ['STAGE_ENTERED', 'SHIPMENT_COMPLETED', 'EXCEPTION_DECLARED']))

export async function partnerOverview(ctx: AppContext, partner: PortalPartner): Promise<PartnerPortalOverviewDto> {
  const [row] = await ctx.db.select().from(partners).where(eq(partners.id, partner.id)).limit(1)
  if (!row) throw notFound('partner_not_found')
  const integrations = await ctx.db.select().from(partnerIntegrations).where(eq(partnerIntegrations.partnerId, partner.id))
  const integration = integrations.find((i) => i.enabled) ?? integrations[0] ?? null
  const shipments = await listPartnerShipments(ctx, partner)
  const ids = shipments.map((s) => s.id)
  const docs = await ctx.db.select({ id: shipmentDocuments.id }).from(shipmentDocuments).where(eq(shipmentDocuments.partnerId, partner.id))
  const byId = new Map(shipments.map((s) => [s.id, s]))
  const pending = shipments.flatMap((s) =>
    s.openTasks
      ? s.tasks
          .filter((t) => t.stage === s.stage && t.status !== 'DONE' && t.status !== 'SKIPPED')
          .map((task) => ({ shipmentId: s.id, shipmentNumber: s.number, productName: s.productName, route: `${s.originPort} → ${s.destinationPort}`, task }))
      : [],
  )
  const recent = ids.length
    ? await ctx.db
        .select()
        .from(shipmentEvents)
        .where(and(inArray(shipmentEvents.shipmentId, ids), or(eq(shipmentEvents.partnerId, partner.id), eq(shipmentEvents.partnerType, partner.type))))
        .orderBy(desc(shipmentEvents.occurredAt))
        .limit(12)
    : []
  return {
    partner: { id: row.id, type: row.type, key: row.key, name: row.name, contactEmail: row.contactEmail },
    integration: integration ? { mode: integration.mode, environment: integration.environment, enabled: integration.enabled } : null,
    webhookUrl: `${ctx.config.PUBLIC_API_URL}/webhooks/${row.key}`,
    counts: {
      openTasks: pending.length,
      activeShipments: shipments.filter((s) => s.status === 'IN_PROGRESS' || s.status === 'DISPUTE').length,
      completedShipments: shipments.filter((s) => s.status === 'COMPLETED').length,
      documents: docs.length,
    },
    pending,
    recent: recent.map((e) => ({
      id: e.id,
      type: e.type,
      source: e.source,
      partnerType: e.partnerType,
      message: e.message,
      taskKey: e.taskKey,
      data: e.data,
      occurredAt: e.occurredAt.toISOString(),
      shipmentId: e.shipmentId,
      shipmentNumber: byId.get(e.shipmentId)?.number ?? '',
    })),
  }
}

/** Operação que a plataforma pede a este tipo de parceiro (para montar a prévia dos dados repassados). */
function operationFor(type: PartnerType): IntegrationOperation {
  for (const s of STAGE_DEFS) for (const t of s.tasks) if (t.partner === type && t.operation) return t.operation
  return 'SYNC_STATUS'
}

export async function partnerShipmentDetail(ctx: AppContext, partner: PortalPartner, shipmentId: string): Promise<PartnerPortalShipmentDetailDto> {
  await assertPartnerShipment(ctx, partner, shipmentId)
  const s = await getShipmentDto(ctx, shipmentId)
  const base = toPortalShipment(s, partner.type)
  const allEvents = await ctx.db
    .select({ id: shipmentEvents.id })
    .from(shipmentEvents)
    .where(and(eq(shipmentEvents.shipmentId, shipmentId), relevantEvent(partner)))
  const keep = new Set(allEvents.map((e) => e.id))
  const events = (await listShipmentEvents(ctx, shipmentId)).filter((e) => keep.has(e.id))
  const documents = await listPartnerDocuments(ctx, partner, shipmentId)
  const built = await buildDispatchPayload(ctx, { partnerId: partner.id, partnerType: partner.type, operation: operationFor(partner.type), shipmentId }, { preview: true })
  return {
    ...base,
    events,
    documents,
    request: { payload: built.payload, fields: built.fields, documents: built.documents.map((d) => ({ type: d.type, fileName: d.fileName })) },
  }
}

export async function listPartnerDocuments(ctx: AppContext, partner: PortalPartner, shipmentId: string) {
  const rows = await ctx.db.select({ id: shipmentDocuments.id, partnerId: shipmentDocuments.partnerId, type: shipmentDocuments.type }).from(shipmentDocuments).where(eq(shipmentDocuments.shipmentId, shipmentId))
  const allowed = new Set(rows.filter((r) => r.partnerId === partner.id || visibleTypes(partner.type).includes(r.type)).map((r) => r.id))
  return (await listShipmentDocuments(ctx, shipmentId)).filter((d) => allowed.has(d.id))
}

export async function assertPartnerDocument(ctx: AppContext, partner: PortalPartner, shipmentId: string, documentId: string) {
  await assertPartnerShipment(ctx, partner, shipmentId)
  const docs = await listPartnerDocuments(ctx, partner, shipmentId)
  if (!docs.some((d) => d.id === documentId)) throw notFound('document_not_found')
}

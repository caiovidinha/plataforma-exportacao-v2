import { and, desc, eq, ne } from 'drizzle-orm'
import type { InvoiceDto, InvoiceInput, IssueInvoiceInput } from '@amazon-trade/shared'
import type { AppContext } from '../../context'
import { companies, companySections, invoices, orders, products, shipmentTasks } from '../../db/schema'
import { audit } from '../../lib/audit'
import { AppError, badRequest, conflict, forbidden, isUniqueViolation, notFound } from '../../lib/errors'
import type { AuthContext } from '../../plugins/auth'
import { renderDanfePdf } from '../fiscal/danfe'
import { ProvisionalFiscalProvider, SefazFiscalProvider } from '../fiscal/providers'
import type { FiscalAddress, FiscalDocumentData, FiscalParty, FiscalProvider } from '../fiscal/types'
import { addShipmentDocument } from '../shipments/documents'
import { addEvent, getShipmentRow, nextNumber, updateTask } from '../shipments/service'

type Row = typeof invoices.$inferSelect

const toDto = (r: Row): InvoiceDto => ({
  id: r.id,
  shipmentId: r.shipmentId,
  kind: r.kind,
  number: r.number,
  series: r.series,
  accessKey: r.accessKey,
  issueDate: r.issueDate,
  amount: r.amount,
  currency: r.currency,
  notes: r.notes,
  status: r.status,
  origin: r.origin,
  fiscalStatus: r.fiscalStatus,
  protocol: r.protocol,
  fiscalMessage: r.fiscalMessage,
  documentId: r.documentId,
  createdAt: r.createdAt.toISOString(),
})

const RANK = { VIEWER: 1, OPERATOR: 2, ADMIN: 3, OWNER: 4 } as const

/** Exportador do pedido (papel mínimo OPERATOR) ou operação. */
async function assertCanWrite(ctx: AppContext, auth: AuthContext, shipmentId: string) {
  const { o } = await getShipmentRow(ctx, shipmentId)
  const staff = ['OPERATIONS', 'PLATFORM_ADMIN'].includes(auth.user.platformRole)
  const exporter = auth.company?.id === o.exporterCompanyId && !!auth.memberRole && RANK[auth.memberRole] >= RANK.OPERATOR
  if (!staff && !exporter) throw forbidden('invoice_not_allowed', 'Somente o exportador do pedido ou a operação cadastram notas')
}

export async function listInvoices(ctx: AppContext, shipmentId: string): Promise<InvoiceDto[]> {
  const rows = await ctx.db.select().from(invoices).where(eq(invoices.shipmentId, shipmentId)).orderBy(desc(invoices.issueDate), desc(invoices.createdAt))
  return rows.map(toDto)
}

export async function createInvoice(ctx: AppContext, auth: AuthContext, shipmentId: string, input: InvoiceInput) {
  await assertCanWrite(ctx, auth, shipmentId)
  const { s } = await getShipmentRow(ctx, shipmentId)
  if (s.status === 'CANCELLED') throw conflict('shipment_closed', 'Embarque encerrado')

  let row: Row
  try {
    const key = input.accessKey ? input.accessKey.replace(/\D/g, '') : null
    ;[row] = await ctx.db
      .insert(invoices)
      .values({ shipmentId, kind: input.kind, number: input.number, series: input.series ?? null, accessKey: key, issueDate: input.issueDate, amount: input.amount, currency: input.currency, notes: input.notes ?? null, createdBy: auth.user.id })
      .returning() as [Row]
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('invoice_key_in_use', 'Esta chave de acesso já foi cadastrada')
    throw e
  }
  await addEvent(ctx.db, { shipmentId, type: 'INVOICE_REGISTERED', source: 'USER', message: `${input.kind === 'NF_E' ? 'NF-e' : 'Fatura'} ${input.number}${input.series ? `/${input.series}` : ''} cadastrada`, data: { invoiceId: row.id, kind: input.kind, amount: input.amount, currency: input.currency } })
  await audit(ctx.db, { actorUserId: auth.user.id, companyId: auth.company?.id, action: 'invoice.created', entityType: 'shipment', entityId: shipmentId, meta: { invoiceId: row.id, kind: input.kind } })

  // NF-e cadastrada conclui a tarefa "Nota fiscal emitida" do exportador
  if (input.kind === 'NF_E') {
    const [task] = await ctx.db.select().from(shipmentTasks).where(and(eq(shipmentTasks.shipmentId, shipmentId), eq(shipmentTasks.key, 'INVOICE_ISSUED'))).limit(1)
    if (task && task.status !== 'DONE' && s.status === 'IN_PROGRESS') {
      await updateTask(ctx, shipmentId, 'INVOICE_ISSUED', 'DONE', { source: 'USER', userId: auth.user.id, message: `Nota fiscal emitida: NF-e ${input.number}` }).catch(() => undefined)
    }
  }
  return toDto(row)
}

// ---------------------------------------------------------------- emissão pela plataforma
const sefazOf = (ctx: AppContext): FiscalProvider => ctx.fiscalSefaz ?? new SefazFiscalProvider(ctx.config)

/** Escolhe o provedor: SEFAZ (se configurado/forçado) ou provisório. */
function pickProvider(ctx: AppContext): FiscalProvider {
  const sefaz = sefazOf(ctx)
  const mode = ctx.config.FISCAL_MODE
  if (mode === 'PROVISIONAL') return new ProvisionalFiscalProvider()
  const st = sefaz.status()
  if (st.available) return sefaz
  if (mode === 'SEFAZ') throw new AppError(503, 'sefaz_unavailable', st.reason ?? 'SEFAZ indisponível')
  return new ProvisionalFiscalProvider()
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

/** Dados fiscais do emitente a partir do cadastro (KYC) do exportador. */
async function exporterParty(ctx: AppContext, companyId: string): Promise<FiscalParty> {
  const [co] = await ctx.db.select().from(companies).where(eq(companies.id, companyId))
  const sections = await ctx.db.select().from(companySections).where(eq(companySections.companyId, companyId))
  const company = (sections.find((s) => s.sectionKey === 'company')?.data ?? {}) as Record<string, unknown>
  const items = ((sections.find((s) => s.sectionKey === 'addresses')?.data as { items?: Record<string, unknown>[] } | undefined)?.items ?? []) as Record<string, unknown>[]
  const hq = items.find((a) => a.kind === 'HEADQUARTERS') ?? items[0] ?? {}
  const address: FiscalAddress = { street: str(hq.street), number: str(hq.number), complement: str(hq.complement), district: str(hq.district), city: str(hq.city), state: str(hq.state), zip: str(hq.zip), country: 'BR' }
  return { legalName: co!.legalName, taxId: co!.taxId, stateRegistration: str(company.stateRegistration) ?? null, taxRegime: str(company.taxRegime) ?? null, address }
}

async function importerParty(ctx: AppContext, companyId: string): Promise<FiscalParty> {
  const [co] = await ctx.db.select().from(companies).where(eq(companies.id, companyId))
  const sections = await ctx.db.select().from(companySections).where(eq(companySections.companyId, companyId))
  const items = ((sections.find((s) => s.sectionKey === 'addresses')?.data as { items?: Record<string, unknown>[] } | undefined)?.items ?? []) as Record<string, unknown>[]
  const a = items[0] ?? {}
  return { legalName: co!.legalName, taxId: co!.taxId, address: { street: str(a.street), number: str(a.number), city: str(a.city), state: str(a.state), zip: str(a.zip ?? a.postalCode), country: co!.country } }
}

async function buildFiscalData(ctx: AppContext, shipmentId: string, input: IssueInvoiceInput): Promise<FiscalDocumentData> {
  const { s, o } = await getShipmentRow(ctx, shipmentId)
  const [order] = await ctx.db.select().from(orders).where(eq(orders.id, o.id))
  const [product] = await ctx.db.select().from(products).where(eq(products.id, order!.productId))
  if (!product) throw notFound('product_not_found')
  const total = order!.invoiceValueUsd
  const qty = order!.quantityKg
  return {
    orderNumber: order!.number,
    shipmentNumber: s.number,
    issueDate: input.issueDate ?? ctx.now().toISOString().slice(0, 10),
    natureOfOperation: 'Exportação de mercadoria',
    cfop: input.cfop,
    emitter: await exporterParty(ctx, order!.exporterCompanyId),
    recipient: await importerParty(ctx, order!.importerCompanyId),
    items: [{ description: product.name, ncm: product.ncm, cfop: input.cfop, unit: 'KG', quantity: qty, unitPrice: qty > 0 ? Math.round((total / qty) * 1e4) / 1e4 : 0, total }],
    currency: 'USD',
    totalValue: total,
    incoterm: order!.incoterm,
    originPort: order!.originPort,
    destinationPort: order!.destinationPort,
    notes: input.notes,
  }
}

async function attachDanfe(ctx: AppContext, auth: AuthContext, shipmentId: string, inv: Row, data: FiscalDocumentData) {
  const status = inv.fiscalStatus ?? 'PROVISIONAL'
  const pdf = await renderDanfePdf({ data, status, number: inv.number, series: inv.series, accessKey: inv.accessKey, protocol: inv.protocol })
  const doc = await addShipmentDocument(ctx, shipmentId, {
    type: 'NF_E',
    note: status === 'AUTHORIZED' ? `DANFE da NF-e ${inv.number}` : `NF-e PROVISÓRIA ${inv.number} (sem valor fiscal)`,
    source: 'PLATFORM',
    userId: auth.user.id,
    file: { buffer: pdf, mimeType: 'application/pdf', originalName: `${status === 'AUTHORIZED' ? 'danfe' : 'nfe-provisoria'}-${inv.number}.pdf` },
  })
  const [u] = await ctx.db.update(invoices).set({ documentId: doc.id }).where(eq(invoices.id, inv.id)).returning()
  return u!
}

async function completeInvoiceTask(ctx: AppContext, auth: AuthContext, shipmentId: string, number: string) {
  const { s } = await getShipmentRow(ctx, shipmentId)
  const [task] = await ctx.db.select().from(shipmentTasks).where(and(eq(shipmentTasks.shipmentId, shipmentId), eq(shipmentTasks.key, 'INVOICE_ISSUED'))).limit(1)
  if (task && task.status !== 'DONE' && s.status === 'IN_PROGRESS') {
    await updateTask(ctx, shipmentId, 'INVOICE_ISSUED', 'DONE', { source: 'USER', userId: auth.user.id, message: `Nota fiscal emitida: NF-e ${number}` }).catch(() => undefined)
  }
}

/** Emite a NF-e do pedido pelo provedor ativo. Sem SEFAZ, gera a nota PROVISÓRIA (não conclui a tarefa fiscal). */
export async function issueInvoice(ctx: AppContext, auth: AuthContext, shipmentId: string, input: IssueInvoiceInput) {
  await assertCanWrite(ctx, auth, shipmentId)
  const { s } = await getShipmentRow(ctx, shipmentId)
  if (s.status === 'CANCELLED') throw conflict('shipment_closed', 'Embarque encerrado')
  const open = await ctx.db.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.shipmentId, shipmentId), eq(invoices.origin, 'PLATFORM'), eq(invoices.status, 'ACTIVE'), ne(invoices.fiscalStatus, 'REJECTED')))
  if (open.length) throw conflict('nfe_already_issued', 'Já existe uma NF-e emitida pela plataforma para este embarque')

  const provider = pickProvider(ctx)
  const data = await buildFiscalData(ctx, shipmentId, input)
  const alloc = provider.name === 'PROVISIONAL' ? { number: await nextNumber(ctx.db, 'nfe-prov', 'NFP', ctx.now()), series: null } : { number: '', series: null }
  const res = await provider.issue(data, alloc)

  let row: Row
  try {
    ;[row] = (await ctx.db
      .insert(invoices)
      .values({ shipmentId, kind: 'NF_E', number: res.number, series: res.series, accessKey: res.accessKey ?? null, issueDate: data.issueDate, amount: data.totalValue, currency: data.currency, notes: input.notes ?? null, origin: 'PLATFORM', fiscalStatus: res.status, protocol: res.protocol ?? null, fiscalMessage: res.message ?? null, fiscalData: data as unknown as Record<string, unknown>, createdBy: auth.user.id })
      .returning()) as [Row]
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('invoice_key_in_use', 'Esta chave de acesso já foi cadastrada')
    throw e
  }
  row = await attachDanfe(ctx, auth, shipmentId, row, data)
  await addEvent(ctx.db, { shipmentId, type: 'INVOICE_REGISTERED', source: 'PLATFORM', message: res.status === 'AUTHORIZED' ? `NF-e ${res.number} emitida e autorizada pela SEFAZ` : `NF-e provisória ${res.number} gerada (sem valor fiscal)`, data: { invoiceId: row.id, fiscalStatus: res.status } })
  await audit(ctx.db, { actorUserId: auth.user.id, companyId: auth.company?.id, action: 'invoice.issued', entityType: 'shipment', entityId: shipmentId, meta: { invoiceId: row.id, provider: provider.name, fiscalStatus: res.status } })
  if (res.status === 'AUTHORIZED') await completeInvoiceTask(ctx, auth, shipmentId, res.number)
  return toDto(row)
}

/** Transmite à SEFAZ uma nota provisória (quando a conexão existir): ganha chave de acesso, protocolo e DANFE válida. */
export async function transmitInvoice(ctx: AppContext, auth: AuthContext, shipmentId: string, invoiceId: string) {
  await assertCanWrite(ctx, auth, shipmentId)
  const [r] = await ctx.db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.shipmentId, shipmentId))).limit(1)
  if (!r) throw notFound('invoice_not_found')
  if (r.origin !== 'PLATFORM' || r.status !== 'ACTIVE' || r.fiscalStatus === 'AUTHORIZED') throw conflict('invoice_not_transmittable', 'Esta nota não pode ser transmitida')
  if (!r.fiscalData) throw badRequest('invoice_without_fiscal_data')
  const sefaz = sefazOf(ctx)
  const st = sefaz.status()
  if (!st.available) throw new AppError(503, 'sefaz_unavailable', st.reason ?? 'SEFAZ indisponível')

  const res = await sefaz.issue(r.fiscalData as unknown as FiscalDocumentData, { number: '', series: null })
  const [u] = await ctx.db
    .update(invoices)
    .set({ number: res.number, series: res.series, accessKey: res.accessKey ?? null, protocol: res.protocol ?? null, fiscalStatus: res.status, fiscalMessage: res.message ?? null })
    .where(eq(invoices.id, r.id))
    .returning()
  let row = u!
  if (res.status === 'AUTHORIZED') {
    row = await attachDanfe(ctx, auth, shipmentId, row, r.fiscalData as unknown as FiscalDocumentData)
    await completeInvoiceTask(ctx, auth, shipmentId, res.number)
  }
  await addEvent(ctx.db, { shipmentId, type: 'INVOICE_REGISTERED', source: 'PLATFORM', message: res.status === 'AUTHORIZED' ? `NF-e ${res.number} autorizada pela SEFAZ` : `NF-e rejeitada pela SEFAZ: ${res.message ?? ''}`, data: { invoiceId: row.id, fiscalStatus: res.status } })
  await audit(ctx.db, { actorUserId: auth.user.id, companyId: auth.company?.id, action: 'invoice.transmitted', entityType: 'shipment', entityId: shipmentId, meta: { invoiceId: row.id, fiscalStatus: res.status } })
  return toDto(row)
}

/** Estado da conexão fiscal (para a tela). */
export function fiscalStatus(ctx: AppContext) {
  const st = sefazOf(ctx).status()
  const mode = ctx.config.FISCAL_MODE
  return { mode, environment: ctx.config.FISCAL_ENVIRONMENT, sefazAvailable: st.available, sefazReason: st.reason ?? null, willIssue: mode === 'PROVISIONAL' || (mode === 'AUTO' && !st.available) ? ('PROVISIONAL' as const) : st.available ? ('SEFAZ' as const) : ('UNAVAILABLE' as const) }
}

export async function cancelInvoice(ctx: AppContext, auth: AuthContext, shipmentId: string, invoiceId: string) {
  await assertCanWrite(ctx, auth, shipmentId)
  const [r] = await ctx.db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.shipmentId, shipmentId))).limit(1)
  if (!r) throw notFound('invoice_not_found')
  if (r.status === 'CANCELLED') return toDto(r)
  if (r.origin === 'PLATFORM' && r.fiscalStatus === 'AUTHORIZED') throw conflict('nfe_cancel_requires_sefaz', 'NF-e autorizada só pode ser cancelada por evento na SEFAZ')
  const [u] = await ctx.db.update(invoices).set({ status: 'CANCELLED' }).where(eq(invoices.id, invoiceId)).returning()
  await addEvent(ctx.db, { shipmentId, type: 'INVOICE_CANCELLED', source: 'USER', message: `Nota ${r.number} cancelada`, data: { invoiceId } })
  await audit(ctx.db, { actorUserId: auth.user.id, companyId: auth.company?.id, action: 'invoice.cancelled', entityType: 'shipment', entityId: shipmentId, meta: { invoiceId } })
  return toDto(u!)
}

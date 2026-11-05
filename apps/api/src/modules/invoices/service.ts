import { and, desc, eq } from 'drizzle-orm'
import type { InvoiceDto, InvoiceInput } from '@amazon-trade/shared'
import type { AppContext } from '../../context'
import { invoices, shipmentTasks } from '../../db/schema'
import { audit } from '../../lib/audit'
import { conflict, forbidden, isUniqueViolation, notFound } from '../../lib/errors'
import type { AuthContext } from '../../plugins/auth'
import { addEvent, getShipmentRow, updateTask } from '../shipments/service'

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

export async function cancelInvoice(ctx: AppContext, auth: AuthContext, shipmentId: string, invoiceId: string) {
  await assertCanWrite(ctx, auth, shipmentId)
  const [r] = await ctx.db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.shipmentId, shipmentId))).limit(1)
  if (!r) throw notFound('invoice_not_found')
  if (r.status === 'CANCELLED') return toDto(r)
  const [u] = await ctx.db.update(invoices).set({ status: 'CANCELLED' }).where(eq(invoices.id, invoiceId)).returning()
  await addEvent(ctx.db, { shipmentId, type: 'INVOICE_CANCELLED', source: 'USER', message: `Nota ${r.number} cancelada`, data: { invoiceId } })
  await audit(ctx.db, { actorUserId: auth.user.id, companyId: auth.company?.id, action: 'invoice.cancelled', entityType: 'shipment', entityId: shipmentId, meta: { invoiceId } })
  return toDto(u!)
}

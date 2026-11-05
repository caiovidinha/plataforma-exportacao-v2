import { desc, eq } from 'drizzle-orm'
import type { AppContext } from '../../context'
import { companies, contracts, orders, shipments, users } from '../../db/schema'
import { notFound } from '../../lib/errors'
import { addShipmentDocument } from '../shipments/documents'
import { renderContractPdf, type ContractData } from './pdf'

type Terms = {
  orderNumber: string
  product: { name: string; ncm?: string; packaging?: string; harvestYear?: number }
  parties?: { exporter: { legalName: string; taxId: string | null; country: string }; importer: { legalName: string; taxId: string | null; country: string } }
  lines: { label: string; amountUsd: number; includedInInvoice: boolean; source: string; code?: string; detail?: { unitPriceUsdPerKg?: number } }[]
}

/** Monta os dados do contrato a partir dos termos congelados no pedido + aceites registrados. */
export async function buildContractData(ctx: AppContext, orderId: string): Promise<ContractData> {
  const [o] = await ctx.db.select().from(orders).where(eq(orders.id, orderId)).limit(1)
  if (!o) throw notFound('order_not_found')
  const [c] = await ctx.db.select().from(contracts).where(eq(contracts.orderId, orderId)).orderBy(desc(contracts.version)).limit(1)
  if (!c) throw notFound('contract_not_found')
  const [exp] = await ctx.db.select().from(companies).where(eq(companies.id, o.exporterCompanyId))
  const [imp] = await ctx.db.select().from(companies).where(eq(companies.id, o.importerCompanyId))
  const [shipment] = await ctx.db.select({ number: shipments.number }).from(shipments).where(eq(shipments.orderId, orderId)).limit(1)
  const userName = async (id: string | null) => (id ? (await ctx.db.select({ n: users.fullName, e: users.email }).from(users).where(eq(users.id, id)).limit(1))[0] : undefined)
  const [ui, ue] = await Promise.all([userName(c.importerAcceptedBy), userName(c.exporterAcceptedBy)])
  const t = c.terms as unknown as Terms
  const parties = t.parties ?? {
    exporter: { legalName: exp!.legalName, taxId: exp!.taxId, country: exp!.country },
    importer: { legalName: imp!.legalName, taxId: imp!.taxId, country: imp!.country },
  }
  const signed = !!c.importerAcceptedAt && !!c.exporterAcceptedAt
  const productLine = t.lines.find((l) => l.code === 'PRODUCT')
  return {
    contractNumber: `${o.number}-C`,
    orderNumber: o.number,
    shipmentNumber: shipment?.number ?? null,
    issuedAt: (signed ? c.exporterAcceptedAt! : c.createdAt).toISOString(),
    status: signed ? 'SIGNED' : 'DRAFT',
    termsHash: c.termsHash,
    exporter: parties.exporter,
    importer: parties.importer,
    trade: { legalName: ctx.config.TRADE_LEGAL_NAME, taxId: ctx.config.TRADE_TAX_ID || undefined, address: ctx.config.TRADE_ADDRESS || undefined },
    product: t.product,
    quantityKg: o.quantityKg,
    unitPriceUsdPerKg: productLine?.detail?.unitPriceUsdPerKg,
    incoterm: o.incoterm,
    originPort: o.originPort,
    destinationPort: o.destinationPort,
    requestedShipDate: o.requestedShipDate,
    currency: o.currency,
    invoiceValueUsd: o.invoiceValueUsd,
    totalLandedUsd: o.totalLandedUsd,
    lines: t.lines.filter((l) => l.code !== 'IMPORT_CHARGES').map((l) => ({ label: l.label, amountUsd: l.amountUsd, includedInInvoice: l.includedInInvoice, source: l.source })),
    acceptance: {
      importer: { at: c.importerAcceptedAt?.toISOString(), by: ui ? `${ui.n} <${ui.e}>` : null, ip: c.importerAcceptedIp },
      exporter: { at: c.exporterAcceptedAt?.toISOString(), by: ue ? `${ue.n} <${ue.e}>` : null, ip: c.exporterAcceptedIp },
    },
  }
}

export async function renderOrderContract(ctx: AppContext, orderId: string) {
  const data = await buildContractData(ctx, orderId)
  return { data, pdf: await renderContractPdf(data) }
}

/** Ao confirmar o pedido: grava o contrato ASSINADO nos documentos do embarque (visível a importador, exportador e operação). */
export async function attachSignedContract(ctx: AppContext, orderId: string, shipmentId: string, userId?: string) {
  const { data, pdf } = await renderOrderContract(ctx, orderId)
  await addShipmentDocument(ctx, shipmentId, {
    type: 'CONTRACT',
    note: `Contrato ${data.contractNumber} entre importador, exportador e Trade (aceite eletrônico)`,
    source: 'PLATFORM',
    userId,
    file: { buffer: pdf, mimeType: 'application/pdf', originalName: `contrato-${data.contractNumber}.pdf` },
  })
}

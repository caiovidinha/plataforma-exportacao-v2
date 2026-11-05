import type { Currency } from '@amazon-trade/shared'

export interface FiscalAddress {
  street?: string
  number?: string
  complement?: string
  district?: string
  city?: string
  state?: string
  zip?: string
  country: string
}

export interface FiscalParty {
  legalName: string
  /** CNPJ do emitente / Tax ID do destinatário no exterior. */
  taxId: string | null
  stateRegistration?: string | null
  taxRegime?: string | null
  address: FiscalAddress
}

export interface FiscalItem {
  description: string
  ncm: string
  cfop: string
  unit: 'KG'
  quantity: number
  unitPrice: number
  total: number
}

/** Tudo que a NF-e de exportação precisa; gravado em `invoices.fiscal_data` para transmitir à SEFAZ depois. */
export interface FiscalDocumentData {
  orderNumber: string
  shipmentNumber: string
  issueDate: string
  natureOfOperation: string
  cfop: string
  emitter: FiscalParty
  recipient: FiscalParty
  items: FiscalItem[]
  currency: Currency
  totalValue: number
  incoterm: string
  originPort: string
  destinationPort: string
  notes?: string
}

export type FiscalStatus = 'PROVISIONAL' | 'AUTHORIZED' | 'REJECTED'

export interface FiscalIssueResult {
  status: FiscalStatus
  number: string
  series: string | null
  /** Só quando AUTORIZADA pela SEFAZ. */
  accessKey?: string
  protocol?: string
  message?: string
}

export interface FiscalProvider {
  readonly name: 'PROVISIONAL' | 'SEFAZ'
  /** Se o provedor pode emitir agora (ex.: SEFAZ exige certificado e integração implementada). */
  status(): { available: boolean; reason?: string }
  issue(data: FiscalDocumentData, alloc: { number: string; series: string | null }): Promise<FiscalIssueResult>
}

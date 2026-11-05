import type { Config } from '../../config'
import { AppError } from '../../lib/errors'
import type { FiscalDocumentData, FiscalIssueResult, FiscalProvider } from './types'

/** NF-e provisória: documento interno SEM valor fiscal, usado enquanto não há conexão com a SEFAZ. */
export class ProvisionalFiscalProvider implements FiscalProvider {
  readonly name = 'PROVISIONAL' as const
  status() {
    return { available: true }
  }
  async issue(_data: FiscalDocumentData, alloc: { number: string; series: string | null }): Promise<FiscalIssueResult> {
    return {
      status: 'PROVISIONAL',
      number: alloc.number,
      series: alloc.series,
      message: 'Nota provisória, sem valor fiscal. Será transmitida à SEFAZ quando a conexão estiver ativa.',
    }
  }
}

/**
 * Conexão com a SEFAZ (NFeAutorizacao4, layout 4.00).
 *
 * Ainda NÃO implementada: falta montar o XML da NF-e, assinar com o certificado A1 do emitente, enviar ao web service da
 * UF e tratar o retorno (autorização/rejeição/protocolo). O contrato `FiscalProvider` já está pronto — basta
 * implementar `issue` e `IMPLEMENTED = true`; o restante (rotas, telas, transmissão da nota provisória) já funciona.
 */
export class SefazFiscalProvider implements FiscalProvider {
  readonly name = 'SEFAZ' as const
  static readonly IMPLEMENTED = false
  constructor(private readonly config: Pick<Config, 'FISCAL_CERT_PATH' | 'FISCAL_CERT_PASSWORD' | 'FISCAL_ENVIRONMENT'>) {}

  status() {
    if (!SefazFiscalProvider.IMPLEMENTED) return { available: false, reason: 'A conexão com a SEFAZ ainda não foi implementada' }
    if (!this.config.FISCAL_CERT_PATH || !this.config.FISCAL_CERT_PASSWORD) return { available: false, reason: 'Certificado digital A1 do emitente não configurado (FISCAL_CERT_PATH / FISCAL_CERT_PASSWORD)' }
    return { available: true }
  }

  async issue(): Promise<FiscalIssueResult> {
    const s = this.status()
    throw new AppError(503, 'sefaz_unavailable', s.reason ?? 'SEFAZ indisponível')
  }
}

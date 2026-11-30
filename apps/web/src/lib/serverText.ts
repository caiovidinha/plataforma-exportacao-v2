'use client'
import { useCallback } from 'react'
import { getStageDef, STAGE_DEFS, type ShipmentEventDto, type ShipmentStage, type SimulationLine } from '@amazon-trade/shared'
import { useEnumLabel, useL, useT } from '@/lib/i18n'
import { hasKey } from '@/lib/i18n-core'

const TASKS = STAGE_DEFS.flatMap((s) => s.tasks)

/**
 * A API grava algumas frases em português (linhas de custo, linha do tempo). Aqui elas são reescritas no idioma da
 * tela a partir do CÓDIGO/tipo; texto livre digitado por pessoas ou parceiros é mantido como veio.
 */
export function useSimLineLabel() {
  const t = useT()
  return useCallback(
    (line: Pick<SimulationLine, 'code' | 'label'>) => {
      const key = `sim.line.${line.code}`
      return hasKey(key) ? t(key as never) : line.label
    },
    [t],
  )
}

export function useEventText() {
  const t = useT()
  const tl = useL()
  const enumLabel = useEnumLabel()
  return useCallback(
    (e: ShipmentEventDto): string => {
      const def = e.taskKey ? TASKS.find((x) => x.key === e.taskKey) : undefined
      const task = def ? tl(def.title) : ''
      const data = e.data as { stage?: ShipmentStage; type?: string; kind?: string; fiscalStatus?: string; note?: string }
      switch (e.type) {
        case 'TASK_DONE':
        case 'TASK_UPDATED':
        case 'TASK_BLOCKED': {
          if (!task) return e.message
          const status = enumLabel('task', e.type === 'TASK_DONE' ? 'DONE' : e.type === 'TASK_BLOCKED' ? 'BLOCKED' : 'IN_PROGRESS')
          return `${task} — ${status}${data.note ? ` · ${data.note}` : ''}`
        }
        case 'STAGE_ENTERED':
          return data.stage ? t('event.STAGE_ENTERED', { stage: tl(getStageDef(data.stage).title) }) : e.message
        case 'PARTNER_REQUESTED':
          return task ? t('event.PARTNER_REQUESTED', { task }) : e.message
        case 'PARTNER_REQUEST_SENT':
          return task ? t('event.PARTNER_REQUEST_SENT', { task }) : e.message
        case 'DOCUMENT_ADDED':
          return data.type ? t('event.DOCUMENT_ADDED', { doc: enumLabel('shipDoc', data.type) }) : e.message
        case 'INVOICE_REGISTERED':
          if (data.fiscalStatus === 'PROVISIONAL') return t('event.INVOICE_PROVISIONAL')
          if (data.fiscalStatus === 'AUTHORIZED') return t('event.INVOICE_AUTHORIZED')
          return data.kind ? t('event.INVOICE_REGISTERED', { kind: enumLabel('invoiceKind', data.kind) }) : e.message
        case 'INVOICE_CANCELLED':
          return t('event.INVOICE_CANCELLED')
        case 'TRACKING_UPDATE': {
          const status = (e.data as { status?: string }).status
          return status ? t('event.TRACKING_UPDATE', { status: enumLabel('trackStatus', status) }) : e.message
        }
        case 'SHIPMENT_CREATED':
          return t('event.SHIPMENT_CREATED')
        case 'SHIPMENT_COMPLETED':
          return t('event.SHIPMENT_COMPLETED')
        case 'SHIPMENT_CLOSED':
          return t('event.SHIPMENT_CLOSED')
        default:
          return e.message
      }
    },
    [t, tl, enumLabel],
  )
}

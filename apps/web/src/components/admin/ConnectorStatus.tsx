'use client'
import { CORE_PARTNER_TYPES, type PartnerDto, type PartnerType } from '@amazon-trade/shared'
import { Badge, Section, type Tone } from '@/components/ui/primitives'
import { useEnumLabel, useT } from '@/lib/i18n'

type State = 'NO_PARTNER' | 'NO_INTEGRATION' | 'MANUAL' | 'SIMULATED' | 'PENDING_TEST' | 'CONNECTED'
const TONE: Record<State, Tone> = { NO_PARTNER: 'red', NO_INTEGRATION: 'red', MANUAL: 'amber', SIMULATED: 'blue', PENDING_TEST: 'blue', CONNECTED: 'green' }

/** Como cada tipo de parceiro está sendo atendido hoje (o mesmo critério do worker: 1º parceiro ativo, produção antes de sandbox). */
function stateOf(partners: PartnerDto[], type: PartnerType): { state: State; name?: string } {
  const active = partners.filter((p) => p.type === type && p.active)
  if (!active.length) return { state: 'NO_PARTNER' }
  const partner = active[0]!
  const enabled = partner.integrations.filter((i) => i.enabled)
  const i = enabled.find((x) => x.environment === 'PRODUCTION') ?? enabled[0]
  if (!i) return { state: 'NO_INTEGRATION', name: partner.name }
  if (i.config.adapter === 'sandbox') return { state: 'SIMULATED', name: partner.name }
  if (i.mode === 'MANUAL' || i.mode === 'EMAIL' || i.mode === 'WHATSAPP') return { state: 'MANUAL', name: partner.name }
  return { state: i.lastHealthOk ? 'CONNECTED' : 'PENDING_TEST', name: partner.name }
}

export function ConnectorStatus({ partners }: { partners: PartnerDto[] }) {
  const t = useT()
  const enumLabel = useEnumLabel()
  return (
    <Section title={t('admin.connectors.title')} description={t('admin.connectors.subtitle')}>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CORE_PARTNER_TYPES.map((type) => {
          const s = stateOf(partners, type)
          return (
            <li key={type} className="border border-ink-200 p-3">
              <p className="text-sm font-semibold text-ink-900">{enumLabel('partner', type)}</p>
              <p className="text-xs text-ink-500">{s.name ?? '—'}</p>
              <div className="mt-2"><Badge tone={TONE[s.state]}>{t(`admin.connectors.${s.state}` as never)}</Badge></div>
              <p className="mt-1.5 text-xs text-ink-500">{t(`admin.connectors.${s.state}.hint` as never)}</p>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

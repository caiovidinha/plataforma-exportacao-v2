'use client'
import { Copy, Link2, MonitorSmartphone, Webhook } from 'lucide-react'
import toast from 'react-hot-toast'
import type { PartnerPortalOverviewDto } from '@amazon-trade/shared'
import { Badge, Dl, PageHeader, PageLoader, Section } from '@/components/ui/primitives'
import { useEnumLabel, useT } from '@/lib/i18n'
import { useGet } from '@/lib/query'

const EXAMPLE = (shipment: string) =>
  JSON.stringify(
    {
      eventId: 'evt-000123',
      events: [
        { type: 'TASK_STATUS', shipmentRef: shipment, taskKey: 'CUSTOMS_PROCESS_OPENED', status: 'DONE', externalRef: 'PROC-2026-0417', message: 'Processo aberto' },
        { type: 'TRACKING_UPDATE', shipmentRef: shipment, message: 'Navio confirmado', tracking: { vesselName: 'MV RIO TAPAJÓS', voyage: '041N', etd: '2026-12-20' } },
      ],
    },
    null,
    2,
  )

function CopyLine({ value }: { value: string }) {
  const t = useT()
  return (
    <div className="flex items-center gap-2 rounded-lg border border-ink-200 bg-ink-50 px-3 py-2">
      <code className="min-w-0 flex-1 truncate text-xs text-ink-800">{value}</code>
      <button type="button" className="rounded p-1 text-ink-500 hover:bg-white hover:text-brand-700" aria-label={t('common.copy')} onClick={() => navigator.clipboard?.writeText(value).then(() => toast.success(t('common.copied')), () => undefined)}>
        <Copy className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export default function PartnerIntegration() {
  const t = useT()
  const enumLabel = useEnumLabel()
  const { data } = useGet<PartnerPortalOverviewDto>('/partner-portal/overview')
  if (!data) return <PageLoader />
  const ways = [
    { icon: MonitorSmartphone, title: t('pp.int.portal.title'), text: t('pp.int.portal.text'), active: true },
    { icon: Link2, title: t('pp.int.link.title'), text: t('pp.int.link.text'), active: data.integration?.mode === 'EMAIL' || data.integration?.mode === 'WHATSAPP' || data.integration?.mode === 'MANUAL' },
    { icon: Webhook, title: t('pp.int.api.title'), text: t('pp.int.api.text'), active: data.integration?.mode === 'API' || data.integration?.mode === 'WEBHOOK_ONLY' },
  ]
  return (
    <div className="space-y-6">
      <PageHeader title={t('pp.nav.integration')} subtitle={t('pp.int.subtitle')} />
      <Section title={t('pp.int.current')}>
        <Dl
          items={[
            { label: t('pp.int.partner'), value: `${data.partner.name} · ${enumLabel('partner', data.partner.type)}` },
            { label: t('pp.int.mode'), value: data.integration ? enumLabel('integrationMode', data.integration.mode) : t('pp.connection.none') },
            { label: t('pp.int.environment'), value: data.integration ? enumLabel('environment', data.integration.environment) : '—' },
            { label: t('pp.int.key'), value: <code className="text-xs">{data.partner.key}</code> },
          ]}
        />
      </Section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {ways.map((w) => (
          <div key={w.title} className="card-pad">
            <div className="flex items-center justify-between">
              <div className="rounded-lg bg-brand-50 p-2 text-brand-700"><w.icon className="h-5 w-5" /></div>
              {w.active && <Badge tone="green">{t('pp.int.inUse')}</Badge>}
            </div>
            <p className="mt-3 text-sm font-semibold text-ink-900">{w.title}</p>
            <p className="mt-1 text-sm text-ink-600">{w.text}</p>
          </div>
        ))}
      </div>

      <Section title={t('pp.int.webhook.title')} description={t('pp.int.webhook.hint')}>
        <div className="space-y-4 text-sm">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-400">Endpoint</p>
            <CopyLine value={`POST ${data.webhookUrl}`} />
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-400">{t('pp.int.webhook.signature')}</p>
            <ul className="list-disc space-y-1 pl-5 text-ink-700">
              <li><code className="text-xs">x-at-timestamp</code>: {t('pp.int.webhook.ts')}</li>
              <li><code className="text-xs">x-at-signature: sha256=HMAC_SHA256(segredo, &quot;&lt;timestamp&gt;.&lt;corpo&gt;&quot;)</code></li>
              <li>{t('pp.int.webhook.secret')}</li>
            </ul>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-400">{t('pp.int.webhook.events')}</p>
            <div className="flex flex-wrap gap-1.5">
              {['REQUEST_ACCEPTED', 'REQUEST_REJECTED', 'TASK_STATUS', 'TRACKING_UPDATE', 'DOCUMENT_AVAILABLE', 'QUOTE_RECEIVED', 'ISSUE_REPORTED'].map((e) => <Badge key={e}>{e}</Badge>)}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-400">{t('pp.int.webhook.example')}</p>
            <pre className="overflow-x-auto rounded-lg bg-ink-900 p-4 text-xs leading-relaxed text-ink-100">{EXAMPLE('SH-2026-000001')}</pre>
          </div>
        </div>
      </Section>
    </div>
  )
}

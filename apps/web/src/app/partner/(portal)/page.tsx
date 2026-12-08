'use client'
import { ArrowRight, CheckCircle2, ClipboardList, FileUp, PlugZap, Ship } from 'lucide-react'
import Link from 'next/link'
import { getStageDef, type PartnerPortalOverviewDto } from '@amazon-trade/shared'
import { PartnerTaskActions } from '@/components/partner/PartnerTaskActions'
import { Badge, EmptyState, PageHeader, PageLoader, Section, Stat, StatusBadge } from '@/components/ui/primitives'
import { fmtDate, portName } from '@/lib/format'
import { useEnumLabel, useIntlLocale, useL, useT } from '@/lib/i18n'
import { useGet } from '@/lib/query'
import { useEventText } from '@/lib/serverText'
import { useSession } from '@/lib/session'

export default function PartnerHome() {
  const t = useT()
  const tl = useL()
  const enumLabel = useEnumLabel()
  const locale = useIntlLocale()
  const eventText = useEventText()
  const user = useSession().data
  const { data, isLoading } = useGet<PartnerPortalOverviewDto>('/partner-portal/overview', { refetchInterval: 20_000 })
  if (isLoading || !data) return <PageLoader />
  const c = data.counts

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('dashboard.hello', { name: user?.fullName.split(' ')[0] ?? '' })}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {data.partner.name} <Badge tone="brand">{enumLabel('partner', data.partner.type)}</Badge>
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label={t('pp.stat.pending')} value={c.openTasks} hint={t('pp.stat.pendingHint')} icon={<ClipboardList className="h-4 w-4" />} />
        <Stat label={t('pp.stat.active')} value={c.activeShipments} icon={<Ship className="h-4 w-4" />} />
        <Stat label={t('pp.stat.completed')} value={c.completedShipments} icon={<CheckCircle2 className="h-4 w-4" />} />
        <Stat label={t('pp.stat.documents')} value={c.documents} icon={<FileUp className="h-4 w-4" />} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title={t('pp.pending.title')} description={t('pp.pending.hint')} actions={<Link href="/partner/shipments" className="text-xs font-medium text-brand-700 hover:underline">{t('common.viewAll')}</Link>}>
          {!data.pending.length ? (
            <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title={t('pp.pending.empty')} description={t('pp.pending.emptyHint')} />
          ) : (
            <ul className="divide-y divide-ink-100" data-demo="partner-pending">
              {data.pending.map((p) => (
                <li key={`${p.shipmentId}-${p.task.key}`} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-900">{tl(getStageDef(p.task.stage).tasks.find((x) => x.key === p.task.key)?.title ?? { pt: p.task.title, en: p.task.title })}</p>
                      <p className="text-xs text-ink-500">
                        <Link href={`/partner/shipments/${p.shipmentId}`} className="font-medium text-brand-700 hover:underline">{p.shipmentNumber}</Link> · {p.productName} · {p.route.split(' → ').map(portName).join(' → ')}
                      </p>
                    </div>
                    <StatusBadge group="task" value={p.task.status} />
                  </div>
                  <PartnerTaskActions shipmentId={p.shipmentId} task={p.task} compact />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <div className="space-y-6">
          <Section title={t('pp.connection.title')}>
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-brand-50 p-2 text-brand-700"><PlugZap className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium text-ink-900">
                  {data.integration ? enumLabel('integrationMode', data.integration.mode) : t('pp.connection.none')}
                  {data.integration && <span className="ml-2 text-xs font-normal text-ink-500">{enumLabel('environment', data.integration.environment)}</span>}
                </p>
                <p className="mt-0.5 text-ink-500">{t('pp.connection.hint')}</p>
                <Link href="/partner/integration" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
                  {t('pp.connection.link')} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </Section>

          <Section title={t('pp.recent.title')}>
            {!data.recent.length ? (
              <p className="text-sm text-ink-500">—</p>
            ) : (
              <ol className="space-y-3">
                {data.recent.map((e) => (
                  <li key={e.id} className="text-sm">
                    <p className="text-ink-900">{eventText(e)}</p>
                    <p className="text-xs text-ink-500">
                      <Link href={`/partner/shipments/${e.shipmentId}`} className="hover:underline">{e.shipmentNumber}</Link> · {fmtDate(e.occurredAt, locale, true)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </div>
  )
}

'use client'
import { Ship } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { getStageDef, type PartnerPortalShipmentDto } from '@amazon-trade/shared'
import { Badge, EmptyState, PageHeader, PageLoader, StatusBadge, Tabs } from '@/components/ui/primitives'
import { fmtDate, fmtKg, portName } from '@/lib/format'
import { useIntlLocale, useL, useT } from '@/lib/i18n'
import { useGet } from '@/lib/query'

export default function PartnerShipments() {
  const t = useT()
  const tl = useL()
  const locale = useIntlLocale()
  const [tab, setTab] = useState<'open' | 'all'>('open')
  const { data, isLoading } = useGet<PartnerPortalShipmentDto[]>('/partner-portal/shipments', { refetchInterval: 30_000 })
  if (isLoading || !data) return <PageLoader />
  const open = data.filter((s) => s.status === 'IN_PROGRESS' || s.status === 'DISPUTE')
  const list = tab === 'open' ? open : data

  return (
    <div className="space-y-6">
      <PageHeader title={t('nav.shipments')} subtitle={t('pp.shipments.subtitle')} />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'open', label: t('pp.shipments.open'), count: open.length },
          { value: 'all', label: t('pp.shipments.all'), count: data.length },
        ]}
      />
      {!list.length ? (
        <EmptyState icon={<Ship className="h-6 w-6" />} title={t('shipments.empty')} description={t('pp.shipments.emptyHint')} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-ink-100 bg-ink-50/60 text-left text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th className="px-4 py-3 font-medium">{t('shipments.number')}</th>
                <th className="px-4 py-3 font-medium">{t('orders.product')}</th>
                <th className="px-4 py-3 font-medium">{t('orders.route')}</th>
                <th className="px-4 py-3 font-medium">{t('portal.stage')}</th>
                <th className="px-4 py-3 font-medium">{t('pp.shipments.yourTasks')}</th>
                <th className="px-4 py-3 font-medium">{t('common.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {list.map((s) => {
                const done = s.tasks.filter((x) => x.status === 'DONE').length
                return (
                  <tr key={s.id} className="hover:bg-ink-50/60">
                    <td className="px-4 py-3">
                      <Link href={`/partner/shipments/${s.id}`} className="font-medium text-ink-900 hover:text-brand-700">{s.number}</Link>
                      <p className="text-xs text-ink-500">{fmtDate(s.createdAt, locale)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-ink-900">{s.productName}</p>
                      <p className="text-xs text-ink-500">{fmtKg(s.quantityKg, locale)} · {s.incoterm}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-700">{portName(s.originPort)} → {portName(s.destinationPort)}</td>
                    <td className="px-4 py-3 text-ink-700">{tl(getStageDef(s.stage).title)}</td>
                    <td className="px-4 py-3">
                      {s.openTasks > 0 ? <Badge tone="amber">{t('pp.shipments.openN', { n: s.openTasks })}</Badge> : <span className="text-xs text-ink-500">{done}/{s.tasks.length}</span>}
                    </td>
                    <td className="px-4 py-3"><StatusBadge group="shipment" value={s.status} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

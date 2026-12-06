'use client'
import { LayoutDashboard, PlugZap, Ship } from 'lucide-react'
import type { ReactNode } from 'react'
import { SidebarShell, type NavItem } from '@/components/layout/SidebarShell'
import { useT } from '@/lib/i18n'
import { useGuard } from '@/lib/session'

const NAV: NavItem[] = [
  { href: '/partner', label: 'nav.overview', icon: LayoutDashboard, exact: true },
  { href: '/partner/shipments', label: 'nav.shipments', icon: Ship },
  { href: '/partner/integration', label: 'pp.nav.integration', icon: PlugZap },
]

/** Portal do parceiro (despachante, transportadoras, câmbio, seguradora) — com login. */
export default function PartnerLayout({ children }: { children: ReactNode }) {
  const t = useT()
  const { user } = useGuard('PARTNER')
  return (
    <SidebarShell user={user} area="partner" nav={NAV} tag={t('pp.tag')}>
      {children}
    </SidebarShell>
  )
}

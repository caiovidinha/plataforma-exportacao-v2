'use client'
import { useQueryClient } from '@tanstack/react-query'
import { Anchor, Building2, FileCheck2, Landmark, ShieldCheck, ShoppingBag, Truck } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import toast from 'react-hot-toast'
import type { SessionUser } from '@amazon-trade/shared'
import { Spinner } from '@/components/ui/primitives'
import { api, errorMessage } from '@/lib/api'
import { useEnumLabel, useT } from '@/lib/i18n'
import { useGet } from '@/lib/query'
import { homeFor } from '@/lib/session'

type Actor = 'IMPORTER' | 'EXPORTER' | 'DESPACHANTE' | 'TRANSPORTE_MARITIMO' | 'TRANSPORTE_TERRESTRE' | 'CAMBIO' | 'SEGURO'

const COMPANIES: { actor: Actor; icon: typeof Building2; name: string }[] = [
  { actor: 'EXPORTER', icon: Building2, name: 'Castanhas do Xingu' },
  { actor: 'IMPORTER', icon: ShoppingBag, name: 'Nordic Nuts GmbH' },
]
const PARTNERS: { actor: Actor; icon: typeof Building2; name: string }[] = [
  { actor: 'DESPACHANTE', icon: FileCheck2, name: 'Guajará Despachos' },
  { actor: 'TRANSPORTE_MARITIMO', icon: Anchor, name: 'Atlântico Sul Navegação' },
  { actor: 'TRANSPORTE_TERRESTRE', icon: Truck, name: 'Via Norte Transportes' },
  { actor: 'CAMBIO', icon: Landmark, name: 'Ponte Câmbio' },
  { actor: 'SEGURO', icon: ShieldCheck, name: 'Rio Mar Seguros' },
]

/** Só no ambiente de demonstração (DEMO_MODE): entra com um clique em qualquer perfil, sem senha. */
export function DemoQuickAccess() {
  const t = useT()
  const enumLabel = useEnumLabel()
  const router = useRouter()
  const qc = useQueryClient()
  const { data } = useGet<{ enabled: boolean }>('/demo/status', { staleTime: 60_000 })
  const [busy, setBusy] = useState<Actor | null>(null)
  if (!data?.enabled) return null

  const enter = async (actor: Actor) => {
    setBusy(actor)
    try {
      await api('/demo/session', { method: 'POST', body: { actor } })
      qc.clear()
      const me = await api<SessionUser>('/auth/me')
      qc.setQueryData(['/auth/me'], me)
      router.replace(homeFor(me))
    } catch (e) {
      toast.error(errorMessage(e))
      setBusy(null)
    }
  }
  const label = (actor: Actor) => (actor === 'EXPORTER' ? t('companyType.EXPORTER') : actor === 'IMPORTER' ? t('companyType.IMPORTER') : enumLabel('partner', actor))
  const Item = ({ actor, icon: Icon, name }: (typeof COMPANIES)[number]) => (
    <button
      type="button"
      disabled={!!busy}
      onClick={() => enter(actor)}
      data-demo-actor={actor}
      className="flex items-center gap-3 rounded-lg border border-ink-200 bg-white px-3 py-2 text-left transition-colors hover:border-brand-300 hover:bg-brand-50 disabled:opacity-60"
    >
      <span className="rounded-md bg-brand-50 p-1.5 text-brand-700">{busy === actor ? <Spinner className="h-4 w-4" /> : <Icon className="h-4 w-4" />}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink-900">{label(actor)}</span>
        <span className="block truncate text-xs text-ink-500">{name}</span>
      </span>
    </button>
  )

  return (
    <div className="mt-8 rounded-xl border border-dashed border-brand-300 bg-brand-50/40 p-4" data-demo="quick-access">
      <p className="text-sm font-semibold text-ink-900">{t('demoAccess.title')}</p>
      <p className="mt-0.5 text-xs text-ink-500">{t('demoAccess.hint')}</p>
      <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-400">{t('demoAccess.companies')}</p>
      <div className="grid gap-2 sm:grid-cols-2">{COMPANIES.map((c) => <Item key={c.actor} {...c} />)}</div>
      <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-400">{t('demoAccess.partners')}</p>
      <div className="grid gap-2 sm:grid-cols-2">{PARTNERS.map((c) => <Item key={c.actor} {...c} />)}</div>
    </div>
  )
}

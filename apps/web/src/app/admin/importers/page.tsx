'use client'
import { Mail, UserPlus } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { COUNTRIES, type ImporterLeadListDto } from '@amazon-trade/shared'
import { LeadsPanel } from '@/components/admin/LeadsPanel'
import { Field, Input, Select } from '@/components/ui/form'
import { Modal } from '@/components/ui/overlay'
import { Badge, Button, EmptyState, PageHeader, PageLoader, StatusBadge, Tabs } from '@/components/ui/primitives'
import { api, ApiError } from '@/lib/api'
import { fmtDate } from '@/lib/format'
import { useIntlLocale, useL, useLocale, useT } from '@/lib/i18n'
import { useGet, useSend } from '@/lib/query'

interface Row {
  id: string
  legalName: string
  country: string
  taxId: string | null
  onboardingStatus: string
  preRegisteredAt: string | null
  contact: { name: string; email: string; phone: string | null }
  activated: boolean
}

/**
 * Importadores: (1) pré-cadastros recebidos pelo formulário público e (2) convidados — empresa criada pela equipe,
 * cujo contato recebe o e-mail para ativar o acesso e completar o cadastro.
 */
export default function ImportersPage() {
  const t = useT()
  const tl = useL()
  const locale = useIntlLocale()
  const uiLocale = useLocale()
  const { data, isLoading } = useGet<Row[]>('/admin/importers/pre-registered', { staleTime: 0 })
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'leads' | 'invited'>('leads')
  const { data: leads } = useGet<ImporterLeadListDto>('/admin/importer-leads', { query: { status: '', search: '' }, staleTime: 0 })
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({ companyName: '', country: 'DE', taxId: '', contactName: '', email: '', phone: '', locale: uiLocale as string })

  const create = useSend(
    () => api<{ emailSent: boolean }>('/admin/importers/pre-register', { method: 'POST', body: { ...form, taxId: form.taxId || undefined, phone: form.phone || undefined } }),
    {
      invalidate: ['/admin/importers', '/admin/companies'],
      silent: true,
      onSuccess: (r) => {
        if (r.emailSent) toast.success(t('admin.importers.created'))
        else toast.error(t('admin.leads.invitedNoEmail'), { duration: 8000 })
        setTab('invited')
        setOpen(false)
        setError(null)
        setForm({ ...form, companyName: '', taxId: '', contactName: '', email: '', phone: '' })
      },
    },
  )
  const resend = useSend((id: string) => api(`/admin/importers/${id}/resend-invite`, { method: 'POST' }), { onSuccess: () => toast.success(t('admin.importers.resent')) })
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })

  return (
    <div>
      <PageHeader title={t('admin.leads.title')} subtitle={t('admin.importers.subtitle')} actions={<Button onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" /> {t('admin.importers.new')}</Button>} />
      <div className="mb-5">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: 'leads', label: t('admin.leads.tab'), count: leads?.counts.NEW || undefined },
            { value: 'invited', label: t('admin.leads.tabInvited'), count: data?.length || undefined },
          ]}
        />
      </div>
      {tab === 'leads' ? (
        <LeadsPanel />
      ) : isLoading ? (
        <PageLoader />
      ) : !data?.length ? (
        <EmptyState icon={<UserPlus className="h-8 w-8" />} title={t('admin.importers.empty')} />
      ) : (
        <div className="table-wrap">
          <table className="table-base">
            <thead><tr><th>{t('admin.company')}</th><th>{t('admin.importers.contactName')}</th><th>{t('common.status')}</th><th className="hidden md:table-cell">{t('admin.createdAt')}</th><th /></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id}>
                  <td><p className="font-medium">{c.legalName}</p><p className="text-xs text-ink-500">{tl(COUNTRIES.find((x) => x.code === c.country)?.name) || c.country}{c.taxId && ` · ${c.taxId}`}</p></td>
                  <td><p>{c.contact.name}</p><p className="text-xs text-ink-500">{c.contact.email}</p></td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={c.activated ? 'green' : 'amber'}>{c.activated ? t('admin.importers.active') : t('admin.importers.pending')}</Badge>
                      <StatusBadge group="onboarding" value={c.onboardingStatus} />
                    </div>
                  </td>
                  <td className="hidden text-ink-500 md:table-cell">{fmtDate(c.preRegisteredAt, locale)}</td>
                  <td className="text-right">{!c.activated && <Button size="sm" variant="ghost" loading={resend.isPending && resend.variables === c.id} onClick={() => resend.mutate(c.id)}><Mail className="h-3.5 w-3.5" /> {t('admin.importers.resend')}</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title={t('admin.importers.new')}
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button loading={create.isPending} disabled={form.companyName.length < 2 || form.contactName.length < 3 || !form.email} onClick={() => { setError(null); create.mutate(undefined, { onError: (e) => setError(e instanceof ApiError ? e.message : e.message) }) }}>{t('admin.importers.new')}</Button></>}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.importers.company')} className="sm:col-span-2"><Input value={form.companyName} onChange={set('companyName')} /></Field>
          <Field label={t('auth.register.country')}><Select value={form.country} onChange={set('country')} options={COUNTRIES.filter((c) => c.code !== 'BR').map((c) => ({ value: c.code, label: tl(c.name) }))} /></Field>
          <Field label={t('admin.importers.taxId')}><Input value={form.taxId} onChange={set('taxId')} /></Field>
          <Field label={t('admin.importers.contactName')}><Input value={form.contactName} onChange={set('contactName')} /></Field>
          <Field label={t('auth.email')}><Input type="email" value={form.email} onChange={set('email')} /></Field>
          <Field label={t('auth.register.phone')}><Input type="tel" value={form.phone} onChange={set('phone')} /></Field>
          <Field label={t('admin.importers.language')}><Select value={form.locale} onChange={set('locale')} options={[{ value: 'pt', label: 'Português' }, { value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]} /></Field>
          {error && <p className="error-text sm:col-span-2">{error}</p>}
        </div>
      </Modal>
    </div>
  )
}

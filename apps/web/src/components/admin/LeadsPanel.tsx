'use client'
import { Copy, Download, Inbox, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { COUNTRIES, LEAD_STATUSES, portByCode, type ImporterLeadDto, type ImporterLeadListDto, type LeadStatus } from '@amazon-trade/shared'
import { Field, Input, Textarea } from '@/components/ui/form'
import { ConfirmDialog, Modal } from '@/components/ui/overlay'
import { Alert, Badge, Button, Dl, EmptyState, PageLoader, type Tone } from '@/components/ui/primitives'
import { api, openFile } from '@/lib/api'
import { cn } from '@/lib/cn'
import { fmtDate } from '@/lib/format'
import { useEnumLabel, useIntlLocale, useL, useT } from '@/lib/i18n'
import { useGet, useSend } from '@/lib/query'

const TONE: Record<LeadStatus, Tone> = { NEW: 'amber', CONTACTED: 'blue', INVITED: 'green', DISCARDED: 'gray' }
const INVALIDATE = ['/admin/importer-leads', '/admin/importers', '/admin/companies']

/** Pré-cadastros recebidos pelo formulário público: triagem, anotações, convite e exportação. */
export function LeadsPanel() {
  const t = useT()
  const tl = useL()
  const enumLabel = useEnumLabel()
  const locale = useIntlLocale()
  const [status, setStatus] = useState<LeadStatus | ''>('')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const { data, isLoading } = useGet<ImporterLeadListDto>('/admin/importer-leads', { query: { status, search: search.trim() }, staleTime: 0, refetchInterval: 60_000 })
  const selected = data?.items.find((l) => l.id === openId) ?? null
  const country = (code: string) => tl(COUNTRIES.find((c) => c.code === code)?.name) || code
  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/pre-cadastro`)
    toast.success(t('admin.leads.linkCopied'))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(['', ...LEAD_STATUSES] as const).map((s) => (
          <button
            key={s || 'all'}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(s)}
            className={cn('border px-3 py-1.5 text-xs font-medium', status === s ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink-300 bg-white text-ink-700 hover:border-ink-400')}
          >
            {s ? enumLabel('leadStatus', s) : t('admin.leads.all')} ({s ? (data?.counts[s] ?? 0) : total})
          </button>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Input className="w-56" placeholder={t('admin.leads.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <Button size="sm" variant="secondary" onClick={copyLink}><Copy className="h-3.5 w-3.5" /> {t('admin.leads.copyLink')}</Button>
          <Button size="sm" variant="secondary" disabled={!total} onClick={() => openFile('/admin/importer-leads/export.csv', 'pre-cadastros.csv')}><Download className="h-3.5 w-3.5" /> CSV</Button>
        </div>
      </div>

      {isLoading && !data ? (
        <PageLoader />
      ) : !data?.items.length ? (
        <EmptyState icon={<Inbox className="h-8 w-8" />} title={t('admin.leads.empty')} description={t('admin.leads.emptyHint')} />
      ) : (
        <div className="table-wrap">
          <table className="table-base">
            <thead><tr><th>{t('admin.company')}</th><th>{t('admin.importers.contactName')}</th><th className="hidden lg:table-cell">{t('prelead.products')}</th><th>{t('common.status')}</th><th className="hidden md:table-cell">{t('admin.createdAt')}</th><th /></tr></thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id} className="cursor-pointer hover:bg-ink-50" onClick={() => setOpenId(l.id)}>
                  <td><p className="font-medium">{l.companyName}</p><p className="text-xs text-ink-500">{country(l.country)}{l.taxId && ` · ${l.taxId}`}</p></td>
                  <td><p>{l.contactName}</p><p className="text-xs text-ink-500">{l.email}</p></td>
                  <td className="hidden text-xs text-ink-600 lg:table-cell">{l.products.map((p) => enumLabel('leadProduct', p)).join(', ')}{l.annualVolume && <p className="text-ink-400">{enumLabel('leadVolume', l.annualVolume)}</p>}</td>
                  <td><div className="flex flex-wrap gap-1"><Badge tone={TONE[l.status]}>{enumLabel('leadStatus', l.status)}</Badge>{l.hasAccount && l.status !== 'INVITED' && <Badge tone="red">{t('admin.leads.hasAccount')}</Badge>}</div></td>
                  <td className="hidden text-ink-500 md:table-cell">{fmtDate(l.createdAt, locale, true)}</td>
                  <td className="text-right"><Button size="sm" variant="ghost" onClick={() => setOpenId(l.id)}>{t('common.view')}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && <LeadModal key={selected.id} lead={selected} countryName={country(selected.country)} onClose={() => setOpenId(null)} />}
    </div>
  )
}

function LeadModal({ lead, countryName, onClose }: { lead: ImporterLeadDto; countryName: string; onClose: () => void }) {
  const t = useT()
  const enumLabel = useEnumLabel()
  const locale = useIntlLocale()
  const [notes, setNotes] = useState(lead.staffNotes ?? '')
  const [confirm, setConfirm] = useState(false)
  useEffect(() => setNotes(lead.staffNotes ?? ''), [lead.staffNotes])

  const update = useSend((body: { status?: LeadStatus; staffNotes?: string }) => api(`/admin/importer-leads/${lead.id}`, { method: 'PATCH', body }), { invalidate: INVALIDATE, onSuccess: () => toast.success(t('admin.leads.saved')) })
  const invite = useSend(() => api<{ emailSent: boolean }>(`/admin/importer-leads/${lead.id}/invite`, { method: 'POST' }), {
    invalidate: INVALIDATE,
    onSuccess: (r) => {
      setConfirm(false)
      if (r.emailSent) toast.success(t('admin.leads.invited'))
      else toast.error(t('admin.leads.invitedNoEmail'), { duration: 8000 })
    },
  })
  const port = lead.destinationPort ? (portByCode(lead.destinationPort)?.name ?? lead.destinationPort) : null
  const open = lead.status !== 'INVITED'

  return (
    <>
      <Modal
        open={!confirm}
        onClose={onClose}
        size="lg"
        title={lead.companyName}
        footer={
          <div className="flex w-full flex-wrap justify-end gap-2">
            {open && lead.status !== 'DISCARDED' && <Button variant="ghost" loading={update.isPending} onClick={() => update.mutate({ status: 'DISCARDED', staffNotes: notes })}>{t('admin.leads.discard')}</Button>}
            {open && lead.status !== 'CONTACTED' && <Button variant="secondary" loading={update.isPending} onClick={() => update.mutate({ status: 'CONTACTED', staffNotes: notes })}>{t('admin.leads.markContacted')}</Button>}
            <Button variant="secondary" disabled={notes === (lead.staffNotes ?? '')} onClick={() => update.mutate({ staffNotes: notes })}>{t('common.save')}</Button>
            {open && <Button disabled={lead.hasAccount} onClick={() => setConfirm(true)}><Send className="h-3.5 w-3.5" /> {t('admin.leads.invite')}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5"><Badge tone={TONE[lead.status]}>{enumLabel('leadStatus', lead.status)}</Badge></div>
          {open && lead.hasAccount && <Alert tone="warn">{t('admin.leads.hasAccountHint')}</Alert>}
          <Dl
            items={[
              { label: t('auth.register.country'), value: countryName },
              { label: t('admin.importers.taxId'), value: lead.taxId },
              { label: t('prelead.website'), value: lead.website },
              { label: t('admin.importers.contactName'), value: [lead.contactName, lead.contactRole].filter(Boolean).join(' · ') },
              { label: t('auth.email'), value: <a className="text-brand-700 hover:underline" href={`mailto:${lead.email}`}>{lead.email}</a> },
              { label: t('prelead.phone'), value: lead.phone },
              { label: t('prelead.products'), value: lead.products.map((p) => enumLabel('leadProduct', p)).join(', ') },
              { label: t('prelead.volume'), value: lead.annualVolume ? enumLabel('leadVolume', lead.annualVolume) : null },
              { label: t('prelead.port'), value: port },
              { label: 'Incoterm', value: lead.incoterm },
              { label: t('admin.createdAt'), value: fmtDate(lead.createdAt, locale, true) },
              { label: t('admin.leads.consent'), value: fmtDate(lead.consentAt, locale, true) },
            ]}
          />
          {lead.message && <div><p className="text-xs font-medium uppercase tracking-wide text-ink-500">{t('prelead.message')}</p><p className="mt-1 whitespace-pre-wrap text-sm text-ink-900">{lead.message}</p></div>}
          <Field label={t('admin.leads.notes')}><Textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
      </Modal>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} loading={invite.isPending} title={t('admin.leads.invite')} description={t('admin.leads.inviteConfirm', { email: lead.email })} confirmLabel={t('admin.leads.invite')} onConfirm={() => invite.mutate()} />
    </>
  )
}

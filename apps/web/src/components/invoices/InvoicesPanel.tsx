'use client'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { CURRENCIES, INVOICE_KINDS, invoiceInputSchema, type InvoiceDto, type InvoiceKind } from '@amazon-trade/shared'
import { Field, Input, NumberInput, Select, Textarea } from '@/components/ui/form'
import { ConfirmDialog, Modal } from '@/components/ui/overlay'
import { Alert, Badge, Button, Section } from '@/components/ui/primitives'
import { api, ApiError, openFile } from '@/lib/api'
import { fmtDate, fmtMoney } from '@/lib/format'
import { useEnumLabel, useIntlLocale, useT } from '@/lib/i18n'
import { useGet, useSend } from '@/lib/query'

const EMPTY = { kind: 'NF_E' as InvoiceKind, number: '', series: '', accessKey: '', issueDate: new Date().toISOString().slice(0, 10), amount: undefined as number | undefined, currency: 'BRL' as (typeof CURRENCIES)[number], notes: '' }

/** Cadastro de notas fiscais (NF-e com chave validada) e faturas do embarque. */
export function InvoicesPanel({ shipmentId, canEdit }: { shipmentId: string; canEdit: boolean }) {
  const t = useT()
  const enumLabel = useEnumLabel()
  const locale = useIntlLocale()
  const { data } = useGet<InvoiceDto[]>(`/shipments/${shipmentId}/invoices`)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<InvoiceDto | null>(null)
  const inv = [`/shipments/${shipmentId}`, '/dashboard']

  const save = useSend(
    async () => {
      const parsed = invoiceInputSchema.safeParse({ ...form, series: form.series || undefined, accessKey: form.kind === 'NF_E' ? form.accessKey.replace(/\D/g, '') : undefined, notes: form.notes || undefined })
      if (!parsed.success) throw new Error(parsed.error.issues.some((i) => i.message === 'invalid_nfe_key') ? t('invoices.err.invalid_nfe_key') : t('invoices.err.generic'))
      try {
        return await api(`/shipments/${shipmentId}/invoices`, { method: 'POST', body: parsed.data })
      } catch (e) {
        throw e instanceof ApiError ? new Error(e.message) : e
      }
    },
    { invalidate: inv, silent: true, onSuccess: () => { toast.success(t('invoices.saved')); setOpen(false); setForm(EMPTY); setError(null) } },
  )
  const cancel = useSend((id: string) => api(`/shipments/${shipmentId}/invoices/${id}`, { method: 'DELETE' }), { invalidate: inv, onSuccess: () => setRemoving(null) })

  const { data: fiscal } = useGet<{ willIssue: 'PROVISIONAL' | 'SEFAZ' | 'UNAVAILABLE'; sefazAvailable: boolean }>('/fiscal/status', { enabled: canEdit })
  const [issueOpen, setIssueOpen] = useState(false)
  const [cfop, setCfop] = useState<'7101' | '7102'>('7101')
  const [issueError, setIssueError] = useState<string | null>(null)
  const issue = useSend(() => api(`/shipments/${shipmentId}/invoices/issue`, { method: 'POST', body: { cfop } }), {
    invalidate: [...inv, `/shipments/${shipmentId}/documents`],
    silent: true,
    onSuccess: () => { toast.success(t('invoices.issued')); setIssueOpen(false); setIssueError(null) },
  })
  const transmit = useSend((id: string) => api(`/shipments/${shipmentId}/invoices/${id}/transmit`, { method: 'POST' }), { invalidate: [...inv, `/shipments/${shipmentId}/documents`], onSuccess: () => toast.success(t('invoices.transmitted')) })
  const hasPlatformNfe = !!data?.some((i) => i.origin === 'PLATFORM' && i.status === 'ACTIVE' && i.fiscalStatus !== 'REJECTED')

  return (
    <Section
      title={t('invoices.title')}
      description={<span data-demo-hide>{t('invoices.subtitle')}</span>}
      actions={canEdit && (
        <div className="flex gap-2">
          {!hasPlatformNfe && <Button size="sm" onClick={() => { setIssueError(null); setIssueOpen(true) }}>{t('invoices.issue')}</Button>}
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> {t('invoices.add')}</Button>
        </div>
      )}
    >
      {!data?.length ? (
        <p className="text-sm text-ink-500">{t('invoices.empty')}</p>
      ) : (
        <ul className="divide-y divide-ink-100">
          {data.map((i) => (
            <li key={i.id} className={`flex flex-wrap items-center gap-3 py-3 ${i.status === 'CANCELLED' ? 'opacity-50' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink-900">
                  {enumLabel('invoiceKind', i.kind)} {i.number}{i.series ? `/${i.series}` : ''} {i.status === 'CANCELLED' && <Badge tone="red">{t('invoices.cancelled')}</Badge>}
                </p>
                <p className="text-xs text-ink-500">{fmtDate(i.issueDate, locale)}{i.notes && ` · ${i.notes}`}</p>
                {i.fiscalStatus && (
                  <p className="mt-1 flex flex-wrap items-center gap-1.5" data-demo-hide>
                    <Badge tone={i.fiscalStatus === 'AUTHORIZED' ? 'green' : i.fiscalStatus === 'REJECTED' ? 'red' : 'amber'}>{t(`invoices.fiscal.${i.fiscalStatus}` as never)}</Badge>
                    {i.protocol && <span className="text-[11px] text-ink-500">{t('invoices.protocol')}: {i.protocol}</span>}
                  </p>
                )}
                {i.fiscalStatus && i.fiscalStatus !== 'AUTHORIZED' && <p className="mt-0.5 text-[11px] text-ink-500" data-demo-hide>{i.fiscalStatus === 'PROVISIONAL' ? t('invoices.fiscal.provisionalHint') : i.fiscalMessage}</p>}
                {i.accessKey && <p className="mt-0.5 break-all font-mono text-[11px] text-ink-400">{i.accessKey}</p>}
              </div>
              <span className="text-sm font-medium tabular-nums text-ink-900">{fmtMoney(i.amount, i.currency, locale)}</span>
              {i.documentId && <Button size="sm" variant="ghost" onClick={() => openFile(`/shipments/${shipmentId}/documents/${i.documentId}/download`, `nfe-${i.number}.pdf`)}>{t('invoices.pdf')}</Button>}
              {canEdit && i.status === 'ACTIVE' && i.origin === 'PLATFORM' && i.fiscalStatus === 'PROVISIONAL' && fiscal?.sefazAvailable && (
                <Button size="sm" variant="secondary" loading={transmit.isPending && transmit.variables === i.id} onClick={() => transmit.mutate(i.id)}>{t('invoices.transmit')}</Button>
              )}
              {canEdit && i.status === 'ACTIVE' && i.fiscalStatus !== 'AUTHORIZED' && (
                <button type="button" className="rounded p-1.5 text-red-500 hover:bg-red-50" aria-label={t('invoices.cancel')} onClick={() => setRemoving(i)}><Trash2 className="h-4 w-4" /></button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal open={open} onClose={() => setOpen(false)} size="lg" title={t('invoices.add')} footer={<><Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button loading={save.isPending} onClick={() => { setError(null); save.mutate(undefined, { onError: (e) => setError(e.message) }) }}>{t('common.save')}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('invoices.kind')}><Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as InvoiceKind })} options={INVOICE_KINDS.map((k) => ({ value: k, label: enumLabel('invoiceKind', k) }))} /></Field>
          <Field label={t('invoices.number')}><Input value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} /></Field>
          <Field label={t('invoices.series')}><Input value={form.series} onChange={(e) => setForm({ ...form, series: e.target.value })} /></Field>
          {form.kind === 'NF_E' && (
            <Field label={t('invoices.accessKey')} className="sm:col-span-3"><Input inputMode="numeric" className="font-mono text-xs" value={form.accessKey} onChange={(e) => setForm({ ...form, accessKey: e.target.value })} placeholder="0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000" /></Field>
          )}
          <Field label={t('invoices.issueDate')}><Input type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} /></Field>
          <Field label={t('invoices.amount')}><NumberInput step="0.01" min={0} value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} /></Field>
          <Field label={t('invoices.currency')}><Select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as typeof form.currency })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} /></Field>
          <Field label={t('invoices.notes')} className="sm:col-span-3"><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          {error && <div className="sm:col-span-3"><Alert tone="error">{error}</Alert></div>}
        </div>
      </Modal>
      <Modal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        title={t('invoices.issue.title')}
        footer={<><Button variant="secondary" onClick={() => setIssueOpen(false)}>{t('common.cancel')}</Button><Button loading={issue.isPending} disabled={fiscal?.willIssue === 'UNAVAILABLE'} onClick={() => { setIssueError(null); issue.mutate(undefined, { onError: (e) => setIssueError(e.message) }) }}>{t('invoices.issue')}</Button></>}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-600">{t('invoices.issue.help')}</p>
          <Field label={t('invoices.cfop')}><Select value={cfop} onChange={(e) => setCfop(e.target.value as '7101' | '7102')} options={(['7101', '7102'] as const).map((c) => ({ value: c, label: t(`invoices.cfop.${c}` as never) }))} /></Field>
          <Alert className={fiscal?.willIssue === 'UNAVAILABLE' ? undefined : 'demo-hide'} tone={fiscal?.willIssue === 'UNAVAILABLE' ? 'error' : fiscal?.willIssue === 'SEFAZ' ? 'info' : 'warn'}>
            {fiscal?.willIssue === 'UNAVAILABLE' ? t('invoices.issue.unavailable') : fiscal?.willIssue === 'SEFAZ' ? t('invoices.issue.sefazNotice') : t('invoices.issue.provisionalNotice')}
          </Alert>
          {issueError && <Alert tone="error">{issueError}</Alert>}
        </div>
      </Modal>
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} danger loading={cancel.isPending} title={t('invoices.cancel.title')} description={removing ? `${removing.number}` : undefined} confirmLabel={t('invoices.cancel')} onConfirm={() => removing && cancel.mutate(removing.id)} />
    </Section>
  )
}

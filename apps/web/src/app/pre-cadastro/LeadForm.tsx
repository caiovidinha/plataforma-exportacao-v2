'use client'
import { CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { COUNTRIES, importerLeadSchema, INCOTERMS, LEAD_PRODUCTS, LEAD_VOLUMES, PORTS } from '@amazon-trade/shared'
import { Checkbox, ChipSelect, Field, Input, Select, Textarea } from '@/components/ui/form'
import { Alert, Button, Section } from '@/components/ui/primitives'
import { api, ApiError } from '@/lib/api'
import { useEnumLabel, useL, useLocale, useT } from '@/lib/i18n'

const EMPTY = { companyName: '', country: '', taxId: '', website: '', contactName: '', contactRole: '', email: '', phone: '', products: [] as string[], annualVolume: '', destinationPort: '', incoterm: '', message: '', consent: false, fax: '' }

export function LeadForm() {
  const t = useT()
  const tl = useL()
  const locale = useLocale()
  const enumLabel = useEnumLabel()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const err = (k: string) => errors[k]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFailure(null)
    const parsed = importerLeadSchema.safeParse({
      ...form,
      locale,
      annualVolume: form.annualVolume || undefined,
      incoterm: form.incoterm || undefined,
    })
    if (!parsed.success) {
      const out: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0])
        out[key] ??= key === 'email' ? t('auth.err.email') : key === 'consent' ? t('prelead.consentRequired') : key === 'products' ? t('prelead.productsRequired') : t('field.required')
      }
      setErrors(out)
      document.querySelector('[data-invalid="true"]')?.scrollIntoView({ block: 'center' })
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await api('/public/importer-leads', { method: 'POST', body: parsed.data })
      setSent(true)
      window.scrollTo({ top: 0 })
    } catch (e2) {
      setFailure(e2 instanceof ApiError && e2.status === 429 ? t('prelead.tooMany') : t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <div className="card-pad py-12 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-brand-600" />
        <h2 className="mt-4 text-lg font-semibold text-ink-900">{t('prelead.done.title')}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-600">{t('prelead.done.text')}</p>
        <Link href="/" className="btn-primary mt-6">{t('prelead.done.back')}</Link>
      </div>
    )
  }

  const field = (k: string) => ({ error: err(k), 'data-invalid': !!err(k) })
  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <Section title={t('prelead.section.company')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('prelead.company')} required className="sm:col-span-2" {...field('companyName')}><Input autoComplete="organization" invalid={!!err('companyName')} value={form.companyName} onChange={set('companyName')} /></Field>
          <Field label={t('auth.register.country')} required {...field('country')}><Select placeholder="—" invalid={!!err('country')} value={form.country} onChange={set('country')} options={COUNTRIES.filter((c) => c.code !== 'BR').map((c) => ({ value: c.code, label: tl(c.name) }))} /></Field>
          <Field label={t('admin.importers.taxId')}><Input value={form.taxId} onChange={set('taxId')} /></Field>
          <Field label={t('prelead.website')} className="sm:col-span-2"><Input inputMode="url" placeholder="www.example.com" value={form.website} onChange={set('website')} /></Field>
        </div>
      </Section>

      <Section title={t('prelead.section.contact')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('auth.register.name')} required {...field('contactName')}><Input autoComplete="name" invalid={!!err('contactName')} value={form.contactName} onChange={set('contactName')} /></Field>
          <Field label={t('prelead.role')}><Input autoComplete="organization-title" value={form.contactRole} onChange={set('contactRole')} /></Field>
          <Field label={t('auth.email')} required {...field('email')}><Input type="email" autoComplete="email" invalid={!!err('email')} value={form.email} onChange={set('email')} /></Field>
          <Field label={t('prelead.phone')}><Input type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} /></Field>
        </div>
      </Section>

      <Section title={t('prelead.section.interest')}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('prelead.products')} required className="sm:col-span-3" {...field('products')}>
            <ChipSelect options={LEAD_PRODUCTS.map((p) => ({ value: p, label: enumLabel('leadProduct', p) }))} value={form.products} onChange={(products) => setForm((f) => ({ ...f, products }))} />
          </Field>
          <Field label={t('prelead.volume')}><Select placeholder="—" value={form.annualVolume} onChange={set('annualVolume')} options={LEAD_VOLUMES.map((v) => ({ value: v, label: enumLabel('leadVolume', v) }))} /></Field>
          <Field label={t('prelead.port')}><Select placeholder="—" value={form.destinationPort} onChange={set('destinationPort')} options={PORTS.filter((p) => p.country !== 'BR').map((p) => ({ value: p.code, label: p.name }))} /></Field>
          <Field label="Incoterm"><Select placeholder="—" value={form.incoterm} onChange={set('incoterm')} options={INCOTERMS.map((i) => ({ value: i, label: i }))} /></Field>
          <Field label={t('prelead.message')} className="sm:col-span-3"><Textarea rows={4} maxLength={1500} value={form.message} onChange={set('message')} /></Field>
        </div>
      </Section>

      {/* campo-isca: fora da tela e ignorado por leitores de tela */}
      <input type="text" name="fax" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" value={form.fax} onChange={set('fax')} />

      <div data-invalid={!!err('consent')}>
        <Checkbox checked={form.consent} onChange={(consent) => setForm((f) => ({ ...f, consent }))} label={t('prelead.consent')} />
        {err('consent') && <p className="error-text">{err('consent')}</p>}
      </div>
      {failure && <Alert tone="error">{failure}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-500">
          {t('prelead.hasAccount')} <Link href="/login" className="font-semibold text-brand-700 hover:underline">{t('landing.login')}</Link>
        </p>
        <Button type="submit" size="lg" loading={busy}>{t('prelead.submit')}</Button>
      </div>
    </form>
  )
}

'use client'
import { CheckCircle2, Circle, Download, Lock, Upload } from 'lucide-react'
import Link from 'next/link'
import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { CURRENCIES, getDocumentType, getStageDef, MAIN_FLOW, sectionsFor, SHIPMENT_DOCUMENT_TYPES, type PartnerPortalShipmentDetailDto, type ShipmentTaskDto } from '@amazon-trade/shared'
import { PartnerTaskActions } from '@/components/partner/PartnerTaskActions'
import { StageStepper, Tracking } from '@/components/shipments/ShipmentDetail'
import { Field, Input, Select } from '@/components/ui/form'
import { Alert, Badge, Button, PageHeader, PageLoader, Section, StatusBadge } from '@/components/ui/primitives'
import { api, openFile } from '@/lib/api'
import { cn } from '@/lib/cn'
import { fmtBytes, fmtDate, fmtKg, portName } from '@/lib/format'
import { useEnumLabel, useIntlLocale, useL, useT, type MessageKey } from '@/lib/i18n'
import { useGet, useSend } from '@/lib/query'
import { useEventText } from '@/lib/serverText'
import { useSession } from '@/lib/session'

const INVALIDATE = ['/partner-portal']

function TaskList({ shipment }: { shipment: PartnerPortalShipmentDetailDto }) {
  const t = useT()
  const tl = useL()
  const open = shipment.status === 'IN_PROGRESS' || shipment.status === 'DISPUTE'
  const order = new Map(MAIN_FLOW.map((s, i) => [s, i] as const))
  const byStage = new Map<string, ShipmentTaskDto[]>()
  for (const task of shipment.tasks) byStage.set(task.stage, [...(byStage.get(task.stage) ?? []), task])
  const stages = [...byStage.keys()].sort((a, b) => (order.get(a as never) ?? 99) - (order.get(b as never) ?? 99))
  return (
    <Section title={t('portal.tasks')} description={t('pp.tasks.hint')}>
      <div className="space-y-5">
        {stages.map((stage) => {
          const current = stage === shipment.stage && open
          return (
            <div key={stage}>
              <p className={cn('mb-1 text-xs font-semibold uppercase tracking-wide', current ? 'text-brand-700' : 'text-ink-400')}>
                {tl(getStageDef(stage as never).title)} {current && <Badge tone="brand" className="ml-1 normal-case">{t('pp.tasks.current')}</Badge>}
              </p>
              <ul className="divide-y divide-ink-100 rounded-xl border border-ink-100">
                {byStage.get(stage)!.map((task) => {
                  const def = getStageDef(task.stage).tasks.find((x) => x.key === task.key)
                  return (
                    <li key={task.id} className="space-y-2 px-3 py-3" data-demo-task={task.key}>
                      <div className="flex items-start gap-3">
                        {task.status === 'DONE' ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" /> : current ? <Circle className="mt-0.5 h-4 w-4 text-brand-500" /> : <Lock className="mt-0.5 h-4 w-4 text-ink-300" />}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-ink-900">{def ? tl(def.title) : task.title}</p>
                          {task.note && <p className="mt-0.5 text-xs text-ink-500">{task.note}</p>}
                          {task.completedAt && <p className="mt-0.5 text-xs text-ink-400">{t('pp.tasks.doneAt', { date: fmtDate(task.completedAt) })}</p>}
                        </div>
                        <StatusBadge group="task" value={task.status} />
                      </div>
                      {current && <div className="pl-7"><PartnerTaskActions shipmentId={shipment.id} task={task} /></div>}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
        {!stages.length && <p className="text-sm text-ink-500">{t('pp.tasks.none')}</p>}
      </div>
    </Section>
  )
}

function Documents({ shipment }: { shipment: PartnerPortalShipmentDetailDto }) {
  const t = useT()
  const enumLabel = useEnumLabel()
  const locale = useIntlLocale()
  const partner = useSession().data?.partner
  const fileRef = useRef<HTMLInputElement>(null)
  const [type, setType] = useState<string>(partner?.type === 'SEGURO' ? 'INSURANCE_POLICY' : partner?.type === 'TRANSPORTE_MARITIMO' ? 'BILL_OF_LADING' : partner?.type === 'CAMBIO' ? 'FX_CONTRACT' : partner?.type === 'DESPACHANTE' ? 'DU_E' : 'OTHER')
  const upload = useSend(
    (file: File) => {
      const form = new FormData()
      form.set('type', type)
      form.set('file', file)
      return api(`/partner-portal/shipments/${shipment.id}/documents`, { method: 'POST', form })
    },
    { invalidate: INVALIDATE, onSuccess: () => toast.success(t('documents.uploaded')) },
  )
  return (
    <Section title={t('shipment.documents')} description={t('pp.docs.hint')}>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Field label={t('portal.docType')} className="min-w-[14rem] flex-1">
          <Select value={type} onChange={(e) => setType(e.target.value)} options={SHIPMENT_DOCUMENT_TYPES.map((d) => ({ value: d, label: enumLabel('shipDoc', d) }))} />
        </Field>
        <input ref={fileRef} type="file" hidden accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => { if (e.target.files?.[0]) upload.mutate(e.target.files[0]); e.target.value = '' }} />
        <Button variant="secondary" loading={upload.isPending} onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> {t('documents.upload')}</Button>
      </div>
      {!shipment.documents.length ? (
        <p className="text-sm text-ink-500">{t('shipment.documents.empty')}</p>
      ) : (
        <ul className="divide-y divide-ink-100">
          {shipment.documents.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink-900">{enumLabel('shipDoc', d.type)} {d.partnerType === partner?.type && d.source === 'PARTNER' && <Badge tone="blue" className="ml-1">{t('pp.docs.yours')}</Badge>}</p>
                <p className="truncate text-xs text-ink-500">{d.fileName} · {fmtBytes(d.sizeBytes)} · {fmtDate(d.createdAt, locale)} · {d.partnerType ? enumLabel('partner', d.partnerType) : enumLabel('source', d.source)}</p>
              </div>
              <button className="rounded p-1.5 text-ink-500 hover:bg-ink-100" aria-label={t('common.download')} onClick={() => openFile(`/partner-portal/shipments/${shipment.id}/documents/${d.id}/download`, d.fileName)}>
                <Download className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

const TRACK_STATUSES = ['BOOKING_CONFIRMED', 'GATE_IN', 'LOADED', 'SAILING', 'TRANSSHIPMENT', 'ARRIVED', 'DISCHARGED', 'DELIVERED'] as const

function TrackingForm({ shipment }: { shipment: PartnerPortalShipmentDetailDto }) {
  const t = useT()
  const enumLabel = useEnumLabel()
  const tr = shipment.tracking
  const [v, setV] = useState({ status: tr.status ?? '', vesselName: tr.vesselName ?? '', voyage: tr.voyage ?? '', containers: tr.containerNumbers?.join(', ') ?? '', blNumber: tr.blNumber ?? '', etd: tr.etd ?? '', eta: tr.eta ?? '' })
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }))
  const save = useSend(
    () =>
      api(`/partner-portal/shipments/${shipment.id}/tracking`, {
        method: 'POST',
        body: {
          status: v.status || undefined,
          vesselName: v.vesselName || undefined,
          voyage: v.voyage || undefined,
          containerNumbers: v.containers ? v.containers.split(/[,\s]+/).filter(Boolean) : undefined,
          blNumber: v.blNumber || undefined,
          etd: v.etd || undefined,
          eta: v.eta || undefined,
        },
      }),
    { invalidate: INVALIDATE, onSuccess: () => toast.success(t('pp.tracking.saved')) },
  )
  return (
    <Section title={t('pp.tracking.title')} description={t('pp.tracking.hint')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('shipment.tracking.status')} className="sm:col-span-2">
          <Select value={v.status} onChange={set('status')} placeholder="—" options={TRACK_STATUSES.map((s) => ({ value: s, label: enumLabel('trackStatus', s) }))} />
        </Field>
        <Field label={t('pp.tracking.vessel')}><Input value={v.vesselName} onChange={set('vesselName')} placeholder="MV RIO TAPAJÓS" /></Field>
        <Field label={t('pp.tracking.voyage')}><Input value={v.voyage} onChange={set('voyage')} placeholder="041N" /></Field>
        <Field label={t('shipment.tracking.containers')} className="sm:col-span-2"><Input value={v.containers} onChange={set('containers')} placeholder="ASNU1234567" /></Field>
        <Field label={t('shipment.tracking.bl')}><Input value={v.blNumber} onChange={set('blNumber')} /></Field>
        <div />
        <Field label="ETD"><Input type="date" value={v.etd} onChange={set('etd')} /></Field>
        <Field label="ETA"><Input type="date" value={v.eta} onChange={set('eta')} /></Field>
      </div>
      <div className="mt-4 flex justify-end"><Button loading={save.isPending} onClick={() => save.mutate()}>{t('pp.tracking.save')}</Button></div>
    </Section>
  )
}

function QuoteForm({ shipment }: { shipment: PartnerPortalShipmentDetailDto }) {
  const t = useT()
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<string>('USD')
  const [validUntil, setValidUntil] = useState('')
  const send = useSend(
    () => api(`/partner-portal/shipments/${shipment.id}/actions`, { method: 'POST', body: { action: 'SEND_QUOTE', quote: { amount: Number(amount), currency, validUntil: validUntil || undefined }, taskKey: shipment.tasks.find((x) => x.stage === shipment.stage)?.key } }),
    { invalidate: INVALIDATE, onSuccess: () => { toast.success(t('pp.quote.sent')); setAmount('') } },
  )
  return (
    <Section title={t('pp.quote.title')} description={t('pp.quote.hint')}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('pp.quote.amount')}><Input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label={t('pp.quote.currency')}><Select value={currency} onChange={(e) => setCurrency(e.target.value)} options={CURRENCIES.map((c) => ({ value: c, label: c }))} /></Field>
        <Field label={t('pp.quote.validUntil')}><Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></Field>
      </div>
      <div className="mt-4 flex justify-end"><Button variant="secondary" loading={send.isPending} disabled={!(Number(amount) > 0)} onClick={() => send.mutate()}>{t('pp.quote.send')}</Button></div>
    </Section>
  )
}

const LABELS: Record<string, MessageKey> = { shipment: 'pp.req.shipment', exporter: 'pp.req.exporter', importer: 'pp.req.importer' }

type Lx = { pt: string; en: string; es?: string }
const OP_LABELS: Record<string, Lx> = {
  number: { pt: 'Embarque', en: 'Shipment', es: 'Embarque' },
  orderNumber: { pt: 'Pedido', en: 'Order', es: 'Pedido' },
  incoterm: { pt: 'Incoterm', en: 'Incoterm' },
  quantityKg: { pt: 'Quantidade (kg)', en: 'Quantity (kg)', es: 'Cantidad (kg)' },
  invoiceValueUsd: { pt: 'Valor da fatura (USD)', en: 'Invoice value (USD)', es: 'Valor de la factura (USD)' },
  containers: { pt: 'Contêineres', en: 'Containers', es: 'Contenedores' },
  containerType: { pt: 'Tipo de contêiner', en: 'Container type', es: 'Tipo de contenedor' },
  originPort: { pt: 'Porto de origem', en: 'Port of loading', es: 'Puerto de origen' },
  destinationPort: { pt: 'Porto de destino', en: 'Port of discharge', es: 'Puerto de destino' },
  requestedShipDate: { pt: 'Embarque pedido para', en: 'Requested ship date', es: 'Embarque pedido para' },
  product: { pt: 'Produto', en: 'Product', es: 'Producto' },
  name: { pt: 'Razão social', en: 'Legal name', es: 'Razón social' },
  country: { pt: 'País', en: 'Country', es: 'País' },
}

/** Rótulos dos campos do cadastro (seção → campo) para exibir os dados repassados em linguagem de gente. */
function useFieldLabels() {
  const tl = useL()
  const map = new Map<string, string>()
  for (const type of ['EXPORTER', 'IMPORTER'] as const) {
    for (const sec of sectionsFor(type)) {
      map.set(`${type}:${sec.key}`, tl(sec.title))
      for (const fd of sec.fields) map.set(`${type}:${sec.key}.${fd.key}`, tl(fd.label))
    }
  }
  return map
}

function fmtValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (Array.isArray(v)) return v.map(fmtValue).join(' · ')
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    if ('code' in o && 'name' in o) return `${o.name} (${o.code})`
    return Object.values(o).filter((x) => x !== undefined && x !== null && x !== '').map(fmtValue).join(' · ')
  }
  if (typeof v === 'boolean') return v ? '✓' : '✗'
  if (v === 'YES') return '✓'
  if (v === 'NO') return '✗'
  return String(v)
}

/** O que a plataforma repassa a este parceiro (minimização de dados pelo registro de requisitos). */
function RequestData({ shipment }: { shipment: PartnerPortalShipmentDetailDto }) {
  const t = useT()
  const tl = useL()
  const labels = useFieldLabels()
  const p = shipment.request.payload
  const docLabel = (key: string) => {
    const def = getDocumentType('EXPORTER', key) ?? getDocumentType('IMPORTER', key)
    return def ? tl(def.label) : key
  }
  const rows = (group: 'shipment' | 'exporter' | 'importer') => {
    const data = (p[group] ?? {}) as Record<string, unknown>
    if (group === 'shipment') return Object.entries(data).map(([k, v]) => ({ label: OP_LABELS[k] ? tl(OP_LABELS[k] as never) : k, value: fmtValue(k === 'product' ? (v as { name?: string; ncm?: string }) : v) }))
    const type = group === 'exporter' ? 'EXPORTER' : 'IMPORTER'
    const out: { label: string; value: string }[] = []
    for (const [k, v] of Object.entries(data)) {
      if (k === 'name' || k === 'country') { out.push({ label: tl(OP_LABELS[k] as never), value: fmtValue(v) }); continue }
      const section = labels.get(`${type}:${k}`) ?? k
      const items = Array.isArray(v) ? v : [v]
      items.forEach((item, i) => {
        if (!item || typeof item !== 'object') return
        for (const [fk, fv] of Object.entries(item as Record<string, unknown>)) {
          out.push({ label: `${section}${items.length > 1 ? ` ${i + 1}` : ''} · ${labels.get(`${type}:${k}.${fk}`) ?? fk}`, value: fmtValue(fv) })
        }
      })
    }
    return out
  }
  return (
    <Section title={t('pp.req.title')} description={t('pp.req.hint')}>
      <div className="space-y-4">
        {(['shipment', 'exporter', 'importer'] as const).filter((g) => p[g] && typeof p[g] === 'object').map((g) => (
          <div key={g}>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-400">{t(LABELS[g]!)}</p>
            <dl className="divide-y divide-ink-100 rounded-lg border border-ink-100 text-sm">
              {rows(g).map((r, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-1.5">
                  <dt className="text-ink-500">{r.label}</dt>
                  <dd className="break-words text-ink-900">{r.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        {!!shipment.request.documents.length && (
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-400">{t('pp.req.documents')}</p>
            <ul className="flex flex-wrap gap-1.5">{shipment.request.documents.map((d) => <li key={d.type + d.fileName}><Badge>{docLabel(d.type)}</Badge></li>)}</ul>
          </div>
        )}
        <p className="text-xs text-ink-400">{t('pp.req.privacy')}</p>
      </div>
    </Section>
  )
}

function Timeline({ shipment }: { shipment: PartnerPortalShipmentDetailDto }) {
  const t = useT()
  const locale = useIntlLocale()
  const enumLabel = useEnumLabel()
  const eventText = useEventText()
  return (
    <Section title={t('shipment.timeline')}>
      {!shipment.events.length ? (
        <p className="text-sm text-ink-500">—</p>
      ) : (
        <ol className="relative space-y-4 border-l border-ink-200 pl-5">
          {shipment.events.map((e) => (
            <li key={e.id} className="relative">
              <span className={cn('absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white', e.source === 'PARTNER' ? 'bg-sky-500' : e.source === 'SYSTEM' ? 'bg-amber-500' : 'bg-brand-600')} />
              <p className="text-sm text-ink-900">{eventText(e)}</p>
              <p className="mt-0.5 text-xs text-ink-500">{fmtDate(e.occurredAt, locale, true)} · {e.partnerType ? enumLabel('partner', e.partnerType) : enumLabel('source', e.source)}</p>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}

export default function PartnerShipmentPage({ params }: { params: { id: string } }) {
  const t = useT()
  const locale = useIntlLocale()
  const partner = useSession().data?.partner
  const { data: s, isLoading, isError } = useGet<PartnerPortalShipmentDetailDto>(`/partner-portal/shipments/${params.id}`, { refetchInterval: 20_000 })
  if (isLoading) return <PageLoader />
  if (isError || !s) return <Alert tone="error">{t('common.notFound')}</Alert>
  const carrier = partner?.type === 'TRANSPORTE_MARITIMO' || partner?.type === 'TRANSPORTE_TERRESTRE'
  const open = s.status === 'IN_PROGRESS' || s.status === 'DISPUTE'
  const asShipment = { ...s, trackingCode: null, orderId: '', orderNumber: '', exporter: { id: '', name: s.exporterName }, importer: { id: '', name: s.importerName }, completedAt: null }

  return (
    <div className="space-y-6">
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{s.number} <StatusBadge group="shipment" value={s.status} /></span>}
        subtitle={`${s.productName} · ${fmtKg(s.quantityKg, locale)} · ${portName(s.originPort)} → ${portName(s.destinationPort)} · ${s.incoterm} · ${s.exporterName} → ${s.importerName}`}
        actions={<Link href="/partner/shipments" className="btn-ghost">← {t('common.back')}</Link>}
      />
      <StageStepper shipment={asShipment} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <TaskList shipment={s} />
          {carrier && open && <TrackingForm shipment={s} />}
          <Documents shipment={s} />
          {open && <QuoteForm shipment={s} />}
        </div>
        <div className="space-y-6">
          <Tracking shipment={asShipment} />
          <RequestData shipment={s} />
          <Timeline shipment={s} />
        </div>
      </div>
    </div>
  )
}

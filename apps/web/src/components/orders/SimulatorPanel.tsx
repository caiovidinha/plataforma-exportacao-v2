'use client'
import { Calculator } from 'lucide-react'
import { useState } from 'react'
import { CONTAINER_TYPES, CURRENCIES, PORTS, type ContainerType, type Currency, type Incoterm, type PageResult, type ProductDto, type SimulationResult } from '@amazon-trade/shared'
import { Field, NumberInput, Select } from '@/components/ui/form'
import { Alert, Button, EmptyState, PageHeader, PageLoader, Section } from '@/components/ui/primitives'
import { api, errorMessage } from '@/lib/api'
import { fmtKg } from '@/lib/format'
import { useIntlLocale, useT } from '@/lib/i18n'
import { useGet, useSend } from '@/lib/query'
import { SimulationBreakdown } from './SimulationBreakdown'

const DEST_PORTS = PORTS.filter((p) => p.country !== 'BR')

/** Painel de simulação COMPLETA (exportador e operação): inclui a estimativa de tributação, que o importador nunca vê. */
export function SimulatorPanel({ source }: { source: 'mine' | 'catalog' }) {
  const t = useT()
  const locale = useIntlLocale()
  const mine = useGet<ProductDto[]>(source === 'mine' ? '/products/mine' : null)
  const catalog = useGet<PageResult<ProductDto>>(source === 'catalog' ? '/catalog' : null, { query: { pageSize: 50 } })
  const products = source === 'mine' ? mine.data : catalog.data?.items
  const [productId, setProductId] = useState('')
  const [qty, setQty] = useState<number | undefined>()
  const [port, setPort] = useState('NLRTM')
  const [incoterm, setIncoterm] = useState<Incoterm>('CIF')
  const [currency, setCurrency] = useState<Currency>('USD')
  const [container, setContainer] = useState<ContainerType>('40HC')
  const [result, setResult] = useState<{ productName: string; result: SimulationResult } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const product = products?.find((p) => p.id === (productId || products[0]?.id))
  const run = useSend(
    () => api<{ productName: string; result: SimulationResult }>('/simulations/preview', { method: 'POST', body: { productId: product!.id, quantityKg: qty ?? product!.minOrderKg, destinationPort: port, incoterm, currency, containerType: container } }),
    { silent: true, onSuccess: (r) => { setResult(r); setError(null) } },
  )

  if (!products) return <PageLoader />
  return (
    <div>
      <PageHeader title={t('simulator.title')} subtitle={t('simulator.subtitle')} />
      {!products.length ? (
        <EmptyState title={t('simulator.empty')} />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
          <Section title={<span className="flex items-center gap-2"><Calculator className="h-4 w-4 text-brand-600" /> {t('sim.title')}</span>}>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('simulator.product')} className="col-span-2">
                <Select value={product?.id ?? ''} onChange={(e) => { setProductId(e.target.value); setQty(undefined); setResult(null) }} options={products.map((p) => ({ value: p.id, label: p.name }))} />
              </Field>
              <Field label={t('sim.quantity')} className="col-span-2" help={product ? `${fmtKg(product.minOrderKg, locale)} – ${fmtKg(product.availableKg, locale)}` : undefined}>
                <NumberInput value={qty ?? product?.minOrderKg} onChange={(v) => { setQty(v); setResult(null) }} step={100} />
              </Field>
              <Field label={t('sim.destination')} className="col-span-2">
                <Select value={port} onChange={(e) => { setPort(e.target.value); setResult(null) }} options={DEST_PORTS.map((x) => ({ value: x.code, label: x.name }))} />
              </Field>
              <Field label="Incoterm"><Select value={incoterm} onChange={(e) => { setIncoterm(e.target.value as Incoterm); setResult(null) }} options={(product?.incoterms ?? ['FOB', 'CFR', 'CIF']).map((i) => ({ value: i, label: i }))} /></Field>
              <Field label={t('sim.currency')}><Select value={currency} onChange={(e) => { setCurrency(e.target.value as Currency); setResult(null) }} options={CURRENCIES.map((c) => ({ value: c, label: c }))} /></Field>
              <Field label={t('sim.container')} className="col-span-2"><Select value={container} onChange={(e) => { setContainer(e.target.value as ContainerType); setResult(null) }} options={CONTAINER_TYPES.map((c) => ({ value: c, label: c }))} /></Field>
            </div>
            {error && <Alert tone="error" className="mt-3">{error}</Alert>}
            <Button className="mt-4 w-full" size="lg" loading={run.isPending} disabled={!product} onClick={() => run.mutate(undefined, { onError: (e) => { setResult(null); setError(errorMessage(e)) } })}>{result ? t('sim.recalculate') : t('sim.run')}</Button>
          </Section>
          <div>
            {result ? (
              <Section title={result.productName}>
                <SimulationBreakdown result={result.result} />
              </Section>
            ) : (
              <EmptyState icon={<Calculator className="h-8 w-8" />} title={t('simulator.hint')} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

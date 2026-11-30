import { STAGE_DEFS, type ShipmentDto, type ShipmentStage } from '@amazon-trade/shared'
import type { MessageKey } from '@/lib/i18n-core'
import type { CaptionKey } from './texts'

/** O que o roteiro pode fazer na tela (implementado pelo DemoProvider). */
export interface DemoCtl {
  t: (key: MessageKey) => string
  task: (key: string) => string
  chapter: (i: number) => void
  say: (key: CaptionKey, el?: Element | null, holdMs?: number) => Promise<void>
  show: (key: CaptionKey, el?: Element | null) => void
  spot: (el: Element | null) => void
  wait: (ms: number) => Promise<void>
  find: <T extends Element>(fn: () => T | null | undefined, timeoutMs?: number) => Promise<T>
  goto: (path: string) => Promise<void>
  click: (el: Element) => Promise<void>
  /** Leva o cursor até o elemento e simula o clique, sem acioná-lo. */
  point: (el: Element) => Promise<void>
  type: (el: HTMLInputElement | HTMLTextAreaElement, text: string) => Promise<void>
  choose: (el: HTMLSelectElement, value: string) => Promise<void>
  scrollTo: (el: Element) => Promise<void>
  actor: (who: 'IMPORTER' | 'EXPORTER' | 'BROKER', name: string, company: string) => Promise<void>
  api: <T>(path: string, body?: unknown) => Promise<T>
  get: <T>(path: string) => Promise<T>
  refresh: () => Promise<void>
  /** Mostra um PDF da API (ex.: contrato) sobre a tela, até closePreview(). */
  preview: (path: string) => Promise<void>
  closePreview: () => void
}

export interface DemoWorld {
  product: { id: string; name: string; minOrderKg: number }
  exporter: { name: string; person: string }
  importer: { name: string; person: string }
}

// ------------------------------------------------------------------ busca de elementos na tela
const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
const visible = (el: Element) => (el as HTMLElement).getClientRects().length > 0

/** Elemento visível mais interno (último na ordem do documento) que casa com o seletor e contém o texto. */
export function byText<T extends Element = HTMLElement>(selector: string, text: string, root: ParentNode = document): T | null {
  const want = norm(text)
  return ([...root.querySelectorAll<T>(selector)].filter((el) => visible(el) && norm(el.textContent).includes(want)).at(-1) as T | undefined) ?? null
}
/** Controle (input/select/textarea) do campo cujo rótulo começa com o texto. */
export function field<T extends Element = HTMLInputElement>(label: string, root: ParentNode = document): T | null {
  const want = norm(label)
  const l = [...root.querySelectorAll('label')].find((x) => visible(x) && norm(x.textContent).startsWith(want))
  return (l?.parentElement?.querySelector('input, select, textarea') as T | null) ?? null
}
/** Seção (card) pelo título. */
export function section(title: string): HTMLElement | null {
  const h = [...document.querySelectorAll('section h2')].find((x) => norm(x.textContent) === norm(title))
  return (h?.closest('section') as HTMLElement | null) ?? null
}
/** Bloco de tarefas de uma etapa na tela do embarque. */
const stageBlock = (stage: ShipmentStage) => document.querySelector<HTMLElement>(`[data-demo-stage="${stage}"]`)
const dialog = () => [...document.querySelectorAll('[role="dialog"]')].at(-1) ?? null

// ------------------------------------------------------------------ roteiro
export async function runScenario(d: DemoCtl, world: DemoWorld) {
  const { t } = d
  let shipmentId = ''
  let stage: ShipmentStage = 'NEGOCIO'
  const taskRow = (key: string) => document.querySelector(`[data-demo-task="${stage}:${key}"]`)

  /** Parceiros concluem tarefas (como fariam pela API ou pelo portal) e a tela do embarque acompanha. */
  async function partnerSteps(opts: { until?: (s: ShipmentDto) => boolean; keys?: string[]; pace?: number }) {
    const queue = opts.keys ? [...opts.keys] : null
    for (let i = 0; i < 14; i++) {
      const key = queue ? queue.shift() : undefined
      if (queue && !key) break
      const r = await d.api<{ taskKey: string | null; shipment: ShipmentDto }>(`/demo/shipments/${shipmentId}/partner-step`, key ? { taskKey: key } : {})
      await d.refresh()
      if (r.taskKey) {
        const row = await d.find(() => taskRow(r.taskKey!), 4000).catch(() => null)
        if (row) {
          await d.scrollTo(row)
          d.spot(row)
        }
        await d.wait(opts.pace ?? 1100)
      }
      stage = r.shipment.stage
      if (!r.taskKey || opts.until?.(r.shipment)) return r.shipment
    }
    return null
  }

  // ---------------------------------------------------------------- 0. abertura
  await d.goto('/')
  await d.say('intro', null, 7500)

  // ---------------------------------------------------------------- 1. catálogo (importador)
  d.chapter(0)
  await d.actor('IMPORTER', world.importer.person, world.importer.name)
  await d.goto('/store')
  const card = await d.find(() => document.querySelector(`a[href="/store/products/${world.product.id}"]`))
  await d.say('catalog', card)
  await d.click(card)

  await d.find(() => byText('h1', world.product.name))
  const tabs = await d.find(() => byText('section', t('store.tab.specs')))
  await d.scrollTo(tabs)
  await d.say('product', tabs)

  // ---------------------------------------------------------------- 2. simulação
  d.chapter(1)
  const qty = await d.find(() => field<HTMLInputElement>(t('sim.quantity')))
  const simCard = qty.closest('.card')
  await d.scrollTo(simCard ?? qty)
  d.show('simulate', simCard)
  await d.wait(1200)
  qty.select()
  await d.type(qty, '20000')
  await d.choose(await d.find(() => field<HTMLSelectElement>(t('sim.destination'))), 'DEHAM')
  await d.choose(await d.find(() => field<HTMLSelectElement>('Incoterm')), 'CIF')
  await d.wait(1500)
  await d.click(await d.find(() => byText('button', t('sim.run'))))
  const breakdown = await d.find(() => byText('button', t('sim.placeOrder'))?.closest('.card'), 20000)
  await d.scrollTo(breakdown)
  await d.say('breakdown', breakdown, 8000)

  // ---------------------------------------------------------------- 3. pedido
  d.chapter(2)
  const place = await d.find(() => byText('button', t('sim.placeOrder')))
  d.show('order', place)
  await d.wait(3500)
  await d.click(place)
  await d.find(() => (/^\/store\/orders\/[0-9a-f-]{36}$/.test(location.pathname) ? document.body : null), 20000)
  const orderId = location.pathname.split('/').pop()!
  const waiting = await d.find(() => byText('div.rounded-lg.border', t('orders.awaitingExporter')))
  window.scrollTo({ top: 0 })
  await d.scrollTo(waiting)
  await d.say('awaiting', waiting)

  // ---------------------------------------------------------------- 4. confirmação (exportador)
  d.chapter(3)
  await d.actor('EXPORTER', world.exporter.person, world.exporter.name)
  await d.goto(`/exporter/orders/${orderId}`)
  const details = await d.find(() => section(t('orders.details')))
  await d.say('exporterOrder', details)
  // o destaque acompanha a ação: botão "Aceitar pedido" → janela de confirmação → status "Confirmado"
  const acceptBtn = await d.find(() => byText('button', t('orders.accept')))
  await d.scrollTo(acceptBtn)
  d.show('accept', acceptBtn)
  await d.wait(2200)
  await d.click(acceptBtn)
  const acceptDlg = await d.find(() => dialog())
  const confirm = await d.find(() => byText('button', t('orders.accept'), acceptDlg))
  d.spot(acceptDlg)
  await d.wait(2000)
  await d.click(confirm)
  for (let i = 0; i < 40 && !shipmentId; i++) {
    shipmentId = (await d.get<{ shipmentId: string | null }>(`/orders/${orderId}`)).shipmentId ?? ''
    if (!shipmentId) await d.wait(500)
  }
  if (!shipmentId) throw new Error('shipment_not_created')
  await d.refresh()
  await d.find(() => (dialog() ? null : document.body), 10000)
  const title = await d.find(() => document.querySelector('h1')?.parentElement)
  await d.say('accept', title, 3500)
  const contract = await d.find(() => {
    const sec = section(t('orders.contract'))
    return sec && !byText('li', t('orders.contract.pending'), sec) ? sec : null
  }, 15000)
  await d.scrollTo(contract)
  await d.say('contract', contract)
  const pdfButton = await d.find(() => byText('button', t('orders.contract.download')))
  await d.point(pdfButton)
  d.spot(null)
  await d.preview(`/orders/${orderId}/contract`)
  await d.say('contractPdf', null, 9000)
  d.closePreview()
  await d.goto(`/exporter/shipments/${shipmentId}`)
  const stepper = await d.find(() => document.querySelector('ol.grid'))
  await d.scrollTo(stepper)
  await d.say('stages', stepper)

  // ---------------------------------------------------------------- 5. parceiros na etapa Negócio
  d.chapter(4)
  const negocio = await d.find(() => stageBlock('NEGOCIO'))
  await d.scrollTo(negocio)
  d.show('partners', negocio)
  await d.wait(4500)
  await partnerSteps({ until: (s) => s.stage !== 'NEGOCIO', pace: 1300 })
  const tracking = await d.find(() => section(t('shipment.tracking')))
  await d.scrollTo(tracking)
  await d.say('booking', tracking)

  // ---------------------------------------------------------------- 6. nota fiscal (exportador)
  d.chapter(5)
  const invoices = await d.find(() => section(t('invoices.title')))
  await d.scrollTo(invoices)
  d.show('invoice', invoices)
  await d.wait(2500)
  await d.click(await d.find(() => byText('button', t('invoices.issue'), invoices)))
  const dlg = await d.find(() => dialog())
  const help = await d.find(() => byText('p', t('invoices.issue.help'), dlg))
  await d.say('issueForm', help.parentElement ?? dlg)
  await d.choose(await d.find(() => field<HTMLSelectElement>(t('invoices.cfop'), dlg)), '7101')
  await d.click(await d.find(() => byText('button', t('invoices.issue'), dlg)))
  await d.find(() => (dialog() ? null : document.body), 20000)
  await d.refresh()
  const issued = await d.find(() => section(t('invoices.title'))?.querySelector('ul li'), 10000)
  await d.scrollTo(issued)
  await d.say('issued', issued)
  stage = 'MERCADORIA_PRONTA'
  const invoiceRow = await d.find(() => taskRow('INVOICE_ISSUED'), 6000)
  await d.scrollTo(invoiceRow)
  const markDone = byText('button', t('shipment.markDone'), invoiceRow)
  if (markDone) {
    await d.click(markDone)
    await d.find(() => (byText('button', t('shipment.markDone'), invoiceRow) ? null : invoiceRow), 15000).catch(() => null)
  }
  await d.say('invoiceDone', taskRow('INVOICE_ISSUED') ?? invoiceRow, 5000)

  const pronta = await d.find(() => stageBlock('MERCADORIA_PRONTA'))
  await d.scrollTo(pronta)
  d.show('pickup', pronta)
  await d.wait(2500)
  await partnerSteps({ keys: ['CARGO_PICKED_UP', 'CARGO_DELIVERED_TO_PORT', 'EXPORT_DOCS_PREPARED'], pace: 1700 })

  // ---------------------------------------------------------------- 7. portal do parceiro (despachante)
  d.chapter(6)
  const link = await d.api<{ path: string; partner: string; taskKey: string | null }>(`/demo/shipments/${shipmentId}/portal-link`, { partnerType: 'DESPACHANTE' })
  await d.actor('BROKER', link.partner, link.partner)
  await d.goto(link.path)
  const portalTasks = await d.find(() => section(t('portal.tasks')), 20000)
  await d.scrollTo(portalTasks)
  await d.say('portal', portalTasks)
  const row = await d.find(() => document.querySelector(`[data-demo-task="${link.taskKey ?? 'PRE_SEAL_INSPECTION'}"]`))
  await d.click(await d.find(() => byText('button', t('portal.markDone'), row)))
  await d.find(() => (byText('button', t('portal.markDone'), row) ? null : row), 15000)
  await d.say('portalDone', row, 5500)

  // ---------------------------------------------------------------- 8. porto e embarque (exportador)
  d.chapter(7)
  await d.actor('EXPORTER', world.exporter.person, world.exporter.name)
  await d.goto(`/exporter/shipments/${shipmentId}`)
  stage = 'MERCADORIA_PORTO'
  const porto = await d.find(() => stageBlock('MERCADORIA_PORTO'))
  await d.scrollTo(porto)
  d.show('port', porto)
  await d.wait(3000)
  await partnerSteps({ until: (s) => s.stage !== 'MERCADORIA_PORTO', pace: 1200 })
  const docs = await d.find(() => section(t('shipment.documents')))
  await d.scrollTo(docs)
  await d.say('docs', docs)
  stage = 'MERCADORIA_LIBERADA'
  const liberada = await d.find(() => stageBlock('MERCADORIA_LIBERADA'))
  await d.scrollTo(liberada)
  d.show('loaded', liberada)
  await d.wait(2000)
  await partnerSteps({ until: (s) => s.stage !== 'MERCADORIA_LIBERADA', pace: 1100 })
  const vessel = await d.find(() => section(t('shipment.tracking')))
  await d.scrollTo(vessel)
  await d.say('loaded', vessel, 4500)

  // ---------------------------------------------------------------- 9. importador acompanha
  d.chapter(8)
  await d.actor('IMPORTER', world.importer.person, world.importer.name)
  await d.goto(`/store/shipments/${shipmentId}`)
  const impStepper = await d.find(() => document.querySelector('ol.grid'))
  await d.scrollTo(impStepper)
  await d.say('follow', impStepper.parentElement ?? impStepper)

  // ---------------------------------------------------------------- 10. pagamento e rastreio
  d.chapter(9)
  stage = 'PAGAMENTO'
  await partnerSteps({ until: (s) => s.status === 'COMPLETED', pace: 900 })
  await d.refresh()
  const done = await d.find(() => document.querySelector('ol.grid'))
  await d.scrollTo(done)
  await d.say('payment', done.parentElement ?? done)
  const code = await d.find(() => document.querySelector('[data-demo="tracking-code"]'))
  await d.scrollTo(code)
  await d.say('code', code)
}

export const taskTitleFor = (key: string) => STAGE_DEFS.flatMap((s) => s.tasks).find((x) => x.key === key)?.title

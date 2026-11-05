import PDFDocument from 'pdfkit'

/**
 * Contrato de compra e venda internacional entre EXPORTADOR, IMPORTADOR e TRADE (Amazon Trade), em PDF bilíngue (pt/en).
 * Os termos comerciais vêm do contrato congelado no pedido; o aceite eletrônico (data, usuário, IP) vem da trilha de auditoria.
 *
 * ATENÇÃO: o texto das cláusulas é um MODELO e precisa de revisão jurídica antes do uso comercial
 * (principalmente foro, condições de pagamento e responsabilidades). Edite as constantes `CLAUSES` abaixo.
 */
export interface ContractParty {
  legalName: string
  taxId?: string | null
  country: string
}

export interface ContractAcceptance {
  at?: string | null
  by?: string | null
  ip?: string | null
}

export interface ContractData {
  contractNumber: string
  orderNumber: string
  shipmentNumber?: string | null
  issuedAt: string
  status: 'DRAFT' | 'SIGNED'
  termsHash: string
  exporter: ContractParty
  importer: ContractParty
  trade: { legalName: string; taxId?: string; address?: string }
  product: { name: string; ncm?: string; packaging?: string; harvestYear?: number }
  quantityKg: number
  unitPriceUsdPerKg?: number
  incoterm: string
  originPort: string
  destinationPort: string
  requestedShipDate?: string | null
  currency: string
  invoiceValueUsd: number
  totalLandedUsd: number
  lines: { label: string; amountUsd: number; includedInInvoice: boolean; source: string }[]
  acceptance: { importer: ContractAcceptance; exporter: ContractAcceptance }
}

const GREEN = '#1b6145'
const GRAY = '#5b6670'
const MARGIN = 56

const usd = (n: number) => `USD ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const kg = (n: number) => `${n.toLocaleString('en-US')} kg`
const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : '—')
const stamp = (iso?: string | null) => (iso ? iso.replace('T', ' ').slice(0, 19) + ' UTC' : '—')

interface Clause {
  title: [string, string]
  body: (d: ContractData) => [string, string][]
}

const party = (p: ContractParty) => `${p.legalName}${p.taxId ? ` (${p.taxId})` : ''} — ${p.country}`

const CLAUSES: Clause[] = [
  {
    title: ['1. Objeto', '1. Subject matter'],
    body: (d) => [
      [
        `O EXPORTADOR vende e o IMPORTADOR compra ${kg(d.quantityKg)} de ${d.product.name}${d.product.ncm ? ` (NCM ${d.product.ncm})` : ''}${d.product.packaging ? `, embalagem: ${d.product.packaging}` : ''}${d.product.harvestYear ? `, safra ${d.product.harvestYear}` : ''}, conforme a ficha técnica publicada na plataforma Amazon Trade no momento do pedido.`,
        `The SELLER sells and the BUYER purchases ${kg(d.quantityKg)} of ${d.product.name}${d.product.ncm ? ` (NCM ${d.product.ncm})` : ''}${d.product.packaging ? `, packaging: ${d.product.packaging}` : ''}${d.product.harvestYear ? `, crop ${d.product.harvestYear}` : ''}, according to the technical sheet published on the Amazon Trade platform when the order was placed.`,
      ],
    ],
  },
  {
    title: ['2. Preço e condição de venda', '2. Price and delivery term'],
    body: (d) => [
      [
        `Condição de venda: ${d.incoterm} (Incoterms 2020)${d.unitPriceUsdPerKg ? `, preço base FOB de ${usd(d.unitPriceUsdPerKg)}/kg` : ''}. Valor da fatura do EXPORTADOR: ${usd(d.invoiceValueUsd)}. Custo total estimado até o porto de destino, incluindo serviços de terceiros: ${usd(d.totalLandedUsd)} (moeda de referência da simulação: ${d.currency}).`,
        `Delivery term: ${d.incoterm} (Incoterms 2020)${d.unitPriceUsdPerKg ? `, base FOB price of ${usd(d.unitPriceUsdPerKg)}/kg` : ''}. SELLER invoice value: ${usd(d.invoiceValueUsd)}. Estimated total cost to the destination port, including third-party services: ${usd(d.totalLandedUsd)} (simulation reference currency: ${d.currency}).`,
      ],
      [
        'Os valores de serviços de terceiros (frete, seguro, câmbio, despacho) são estimativas baseadas nas tarifas vigentes na data do pedido e serão confirmados no fechamento de cada serviço.',
        'Third-party service amounts (freight, insurance, FX, customs) are estimates based on the tariffs in force on the order date and will be confirmed when each service is closed.',
      ],
    ],
  },
  {
    title: ['3. Embarque', '3. Shipment'],
    body: (d) => [
      [
        `Porto de origem: ${d.originPort}. Porto de destino: ${d.destinationPort}.${d.requestedShipDate ? ` Data pretendida de embarque: ${day(d.requestedShipDate)}.` : ''}${d.shipmentNumber ? ` Embarque nº ${d.shipmentNumber}.` : ''} O acompanhamento de cada etapa, tarefa e documento é feito na plataforma.`,
        `Port of loading: ${d.originPort}. Port of discharge: ${d.destinationPort}.${d.requestedShipDate ? ` Requested shipping date: ${day(d.requestedShipDate)}.` : ''}${d.shipmentNumber ? ` Shipment no. ${d.shipmentNumber}.` : ''} Each stage, task and document is tracked on the platform.`,
      ],
    ],
  },
  {
    title: ['4. Pagamento', '4. Payment'],
    body: () => [
      [
        'O pagamento do IMPORTADOR ao EXPORTADOR ocorre por operação de câmbio contratada com instituição autorizada, conforme a condição de venda acima. A TRADE não recebe, custodia nem movimenta recursos relativos à mercadoria. Prazo e forma de pagamento: conforme acordado no fechamento da operação de câmbio [a definir pelo jurídico].',
        'The BUYER pays the SELLER through a foreign exchange operation contracted with an authorized institution, according to the delivery term above. TRADE does not receive, hold or move funds related to the goods. Payment term and method: as agreed when the FX operation is closed [to be defined by legal].',
      ],
    ],
  },
  {
    title: ['5. Papel da TRADE', '5. Role of TRADE'],
    body: (d) => [
      [
        `A TRADE (${d.trade.legalName}) opera a plataforma, coordena os serviços logísticos e financeiros com parceiros (despachante aduaneiro, transporte marítimo e terrestre, câmbio e seguro), mantém a rastreabilidade e os documentos da operação e cobra a taxa de serviço indicada na simulação, quando houver. A TRADE não é parte na transferência de propriedade da mercadoria.`,
        `TRADE (${d.trade.legalName}) operates the platform, coordinates logistics and financial services with partners (customs broker, ocean and land transport, FX and insurance), keeps the operation traceable and its documents, and charges the service fee shown in the simulation, if any. TRADE is not a party to the transfer of title to the goods.`,
      ],
    ],
  },
  {
    title: ['6. Documentos, não pagamento e recusa', '6. Documents, non-payment and rejection'],
    body: () => [
      [
        'Os documentos da operação (fatura, packing list, certificados, BL, apólice, contrato de câmbio etc.) ficam disponíveis às partes na plataforma. Em caso de não pagamento ou de recusa da mercadoria no destino, aplicam-se os fluxos de exceção da plataforma, o acionamento do seguro contratado e a análise jurídica, sem prejuízo dos direitos das partes.',
        'Operation documents (invoice, packing list, certificates, BL, policy, FX contract, etc.) are available to the parties on the platform. In case of non-payment or rejection of the goods at destination, the platform exception flows, claims under the contracted insurance and legal review apply, without prejudice to the parties\' rights.',
      ],
    ],
  },
  {
    title: ['7. Dados pessoais e confidencialidade', '7. Personal data and confidentiality'],
    body: () => [
      [
        'As partes tratam dados pessoais conforme a LGPD e a legislação aplicável. A TRADE compartilha com cada parceiro apenas os dados necessários à sua etapa e mantém registro do que foi compartilhado. Os termos comerciais são confidenciais.',
        'The parties process personal data in accordance with applicable law (including Brazil\'s LGPD). TRADE shares with each partner only the data needed for its step and keeps a record of what was shared. Commercial terms are confidential.',
      ],
    ],
  },
  {
    title: ['8. Lei aplicável e foro', '8. Governing law and venue'],
    body: () => [
      [
        'Lei aplicável e foro: [a definir pelo jurídico — por exemplo, leis da República Federativa do Brasil e foro/arbitragem escolhidos pelas partes].',
        'Governing law and venue: [to be defined by legal — e.g. laws of the Federative Republic of Brazil and the courts/arbitration chosen by the parties].',
      ],
    ],
  },
]

export function renderContractPdf(d: ContractData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: MARGIN, bufferPages: true, info: { Title: `Contrato ${d.contractNumber}`, Author: 'Amazon Trade', Subject: `Pedido ${d.orderNumber}` } })
    const chunks: Buffer[] = []
    doc.on('data', (c: Buffer) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    const width = doc.page.width - MARGIN * 2

    const ensure = (h: number) => {
      if (doc.y + h > doc.page.height - MARGIN - 28) doc.addPage()
    }
    const heading = (pt: string, en: string) => {
      ensure(60)
      doc.moveDown(0.8)
      doc.font('Helvetica-Bold').fontSize(11).fillColor(GREEN).text(pt, { continued: true }).fillColor(GRAY).font('Helvetica').fontSize(9).text(`   /   ${en}`)
      doc.moveDown(0.25)
    }
    const para = (pt: string, en: string) => {
      ensure(70)
      doc.font('Helvetica').fontSize(9.5).fillColor('#14181d').text(pt, { width, align: 'justify' })
      doc.moveDown(0.15)
      doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(GRAY).text(en, { width, align: 'justify' })
      doc.moveDown(0.5)
    }

    // ---- cabeçalho
    doc.rect(0, 0, doc.page.width, 78).fill(GREEN)
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(18).text('AMAZON TRADE', MARGIN, 24)
    doc.font('Helvetica').fontSize(9).text('Contrato de compra e venda internacional  /  International sale and purchase agreement', MARGIN, 48)
    doc.fillColor('#14181d').moveDown(3)
    doc.y = 96
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#14181d').text(`Contrato nº ${d.contractNumber}`, MARGIN, 96)
    doc.font('Helvetica').fontSize(9).fillColor(GRAY).text(`Pedido ${d.orderNumber}${d.shipmentNumber ? ` · Embarque ${d.shipmentNumber}` : ''} · Emitido em ${day(d.issuedAt)} · ${d.status === 'SIGNED' ? 'ASSINADO ELETRONICAMENTE / ELECTRONICALLY SIGNED' : 'MINUTA — AGUARDANDO ACEITE / DRAFT — AWAITING ACCEPTANCE'}`)
    doc.moveDown(0.8)

    // ---- partes
    heading('Partes', 'Parties')
    for (const [role, p] of [
      ['EXPORTADOR / SELLER', party(d.exporter)],
      ['IMPORTADOR / BUYER', party(d.importer)],
      ['TRADE (plataforma / platform)', `${d.trade.legalName}${d.trade.taxId ? ` (${d.trade.taxId})` : ''}${d.trade.address ? ` — ${d.trade.address}` : ''}`],
    ] as const) {
      ensure(30)
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#14181d').text(role, { continued: true }).font('Helvetica').text(`: ${p}`)
    }

    // ---- cláusulas
    for (const c of CLAUSES) {
      heading(c.title[0], c.title[1])
      for (const [pt, en] of c.body(d)) para(pt, en)
      if (c.title[0].startsWith('2.')) {
        // composição do custo
        ensure(30 + d.lines.length * 16)
        const x0 = MARGIN
        let y = doc.y
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(GRAY)
        doc.text('Item / Item', x0, y, { width: width * 0.55 })
        doc.text('Fatura / Invoice', x0 + width * 0.55, y, { width: width * 0.15 })
        doc.text('Valor / Amount', x0 + width * 0.7, y, { width: width * 0.3, align: 'right' })
        y += 14
        doc.moveTo(x0, y - 3).lineTo(x0 + width, y - 3).strokeColor('#d0d5da').lineWidth(0.5).stroke()
        for (const l of d.lines) {
          doc.font('Helvetica').fontSize(8.5).fillColor('#14181d')
          doc.text(l.label, x0, y, { width: width * 0.55 })
          doc.text(l.includedInInvoice ? 'sim / yes' : 'não / no', x0 + width * 0.55, y, { width: width * 0.15 })
          doc.text(usd(l.amountUsd), x0 + width * 0.7, y, { width: width * 0.3, align: 'right' })
          y += 14
        }
        doc.y = y + 4
        doc.x = MARGIN
      }
    }

    // ---- aceite eletrônico
    heading('9. Aceite eletrônico', '9. Electronic acceptance')
    para(
      'As partes aceitam este contrato por meio da plataforma. A data, o usuário e o endereço IP de cada aceite são registrados abaixo. A integridade dos termos comerciais é garantida pelo hash SHA-256 indicado.',
      'The parties accept this agreement through the platform. The date, user and IP address of each acceptance are recorded below. The integrity of the commercial terms is ensured by the SHA-256 hash shown.',
    )
    ensure(110)
    const rows: [string, string][] = [
      ['IMPORTADOR / BUYER', `${d.importer.legalName}\n${d.acceptance.importer.at ? `Aceito em ${stamp(d.acceptance.importer.at)}\nUsuário: ${d.acceptance.importer.by ?? '—'} · IP: ${d.acceptance.importer.ip ?? '—'}` : 'Aguardando aceite / Awaiting acceptance'}`],
      ['EXPORTADOR / SELLER', `${d.exporter.legalName}\n${d.acceptance.exporter.at ? `Aceito em ${stamp(d.acceptance.exporter.at)}\nUsuário: ${d.acceptance.exporter.by ?? '—'} · IP: ${d.acceptance.exporter.ip ?? '—'}` : 'Aguardando aceite / Awaiting acceptance'}`],
      ['TRADE', `${d.trade.legalName}\n${d.status === 'SIGNED' ? `Emissão e registro pela plataforma em ${stamp(d.issuedAt)}` : 'Emitida ao assinar as partes / Issued once both parties sign'}`],
    ]
    const colW = width / 3
    const top = doc.y + 4
    rows.forEach(([role, text], i) => {
      const x = MARGIN + i * colW
      doc.rect(x, top, colW - 6, 92).strokeColor('#d0d5da').lineWidth(0.6).stroke()
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(GREEN).text(role, x + 6, top + 6, { width: colW - 18 })
      doc.font('Helvetica').fontSize(8).fillColor('#14181d').text(text, x + 6, top + 22, { width: colW - 18 })
    })
    doc.y = top + 102
    doc.x = MARGIN
    doc.font('Courier').fontSize(7.5).fillColor(GRAY).text(`SHA-256 dos termos / terms hash: ${d.termsHash}`, MARGIN, doc.y, { width })

    // ---- rodapé em todas as páginas
    const range = doc.bufferedPageRange()
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i)
      const bottom = doc.page.margins.bottom
      doc.page.margins.bottom = 0 // escrever no rodapé não pode abrir página nova
      doc.font('Helvetica').fontSize(7.5).fillColor(GRAY)
      doc.text(`Contrato ${d.contractNumber} · Modelo sujeito a revisão jurídica antes do uso comercial · Página ${i + 1}/${range.count}`, MARGIN, doc.page.height - MARGIN + 8, { width, align: 'center', lineBreak: false })
      doc.page.margins.bottom = bottom
    }
    doc.end()
  })
}

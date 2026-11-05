import PDFDocument from 'pdfkit'
import type { FiscalDocumentData, FiscalParty, FiscalStatus } from './types'

const GREEN = '#1b6145'
const GRAY = '#5b6670'
const MARGIN = 40

const money = (n: number, cur: string) => `${cur} ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const partyLines = (p: FiscalParty) => {
  const a = p.address
  const l1 = [a.street, a.number, a.complement].filter(Boolean).join(', ')
  const l2 = [a.district, a.city, a.state, a.zip].filter(Boolean).join(' · ')
  return [p.legalName, p.taxId ? `Doc.: ${p.taxId}${p.stateRegistration ? `   IE: ${p.stateRegistration}` : ''}` : null, l1 || null, l2 || null, a.country].filter(Boolean) as string[]
}

/** DANFE de exportação. Provisória: marca d'água "SEM VALOR FISCAL" e sem chave de acesso. */
export function renderDanfePdf(input: { data: FiscalDocumentData; status: FiscalStatus; number: string; series: string | null; accessKey?: string | null; protocol?: string | null }): Promise<Buffer> {
  const { data: d, status } = input
  const provisional = status !== 'AUTHORIZED'
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: MARGIN, info: { Title: `${provisional ? 'NF-e provisória' : 'DANFE'} ${input.number}`, Author: 'Amazon Trade', Subject: `Pedido ${d.orderNumber}` } })
    const chunks: Buffer[] = []
    doc.on('data', (c: Buffer) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    const W = doc.page.width - MARGIN * 2

    const box = (title: string, lines: string[], x: number, y: number, w: number, h: number) => {
      doc.rect(x, y, w, h).lineWidth(0.6).strokeColor('#c9d1d8').stroke()
      doc.font('Helvetica-Bold').fontSize(7).fillColor(GRAY).text(title.toUpperCase(), x + 6, y + 5, { width: w - 12 })
      doc.font('Helvetica').fontSize(9).fillColor('#14181d').text(lines.join('\n'), x + 6, y + 16, { width: w - 12, lineGap: 1 })
    }

    // cabeçalho
    doc.rect(0, 0, doc.page.width, 64).fill(provisional ? '#8a5a00' : GREEN)
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(16).text(provisional ? 'NF-e PROVISÓRIA — SEM VALOR FISCAL' : 'DANFE — Documento Auxiliar da NF-e', MARGIN, 18)
    doc.font('Helvetica').fontSize(9).text(`Exportação · Nº ${input.number}${input.series ? ` · Série ${input.series}` : ''} · Emissão ${d.issueDate} · Pedido ${d.orderNumber} · Embarque ${d.shipmentNumber}`, MARGIN, 42)

    let y = 78
    if (provisional) {
      doc.rect(MARGIN, y, W, 34).fill('#fff4dc')
      doc.fillColor('#6b4500').font('Helvetica').fontSize(8.5).text('Este documento é um espelho interno gerado pela plataforma enquanto a conexão com a SEFAZ não está ativa. Não foi autorizado, não possui chave de acesso nem protocolo e não substitui a NF-e. A nota fiscal válida deve ser transmitida e autorizada pela SEFAZ.', MARGIN + 8, y + 6, { width: W - 16 })
      y += 44
    }

    box('Chave de acesso', [input.accessKey ? input.accessKey.replace(/(\d{4})/g, '$1 ').trim() : 'Não autorizada — aguardando transmissão à SEFAZ', input.protocol ? `Protocolo de autorização: ${input.protocol}` : ''].filter(Boolean), MARGIN, y, W, 44)
    y += 52
    box('Natureza da operação', [`${d.natureOfOperation}`, `CFOP ${d.cfop} · Destino: exterior (idDest=3)`], MARGIN, y, W, 44)
    y += 52
    const half = (W - 8) / 2
    const eLines = partyLines(d.emitter)
    const rLines = partyLines(d.recipient)
    const h = Math.max(eLines.length, rLines.length) * 12 + 24
    box('Emitente (exportador)', eLines, MARGIN, y, half, h)
    box('Destinatário (importador, exterior)', rLines, MARGIN + half + 8, y, half, h)
    y += h + 8

    // itens
    doc.font('Helvetica-Bold').fontSize(7).fillColor(GRAY).text('DADOS DOS PRODUTOS', MARGIN, y)
    y += 12
    const cols = [
      { t: 'Descrição', w: 210 },
      { t: 'NCM', w: 60 },
      { t: 'CFOP', w: 40 },
      { t: 'Un.', w: 28 },
      { t: 'Qtd.', w: 55 },
      { t: 'Vl. unit.', w: 60 },
      { t: 'Vl. total', w: W - 453 },
    ]
    let x = MARGIN
    doc.rect(MARGIN, y, W, 16).fill('#eef2f0')
    doc.fillColor('#14181d').font('Helvetica-Bold').fontSize(8)
    for (const c of cols) {
      doc.text(c.t, x + 4, y + 4, { width: c.w - 8, lineBreak: false })
      x += c.w
    }
    y += 16
    doc.font('Helvetica').fontSize(8.5)
    for (const it of d.items) {
      x = MARGIN
      const cells = [it.description, it.ncm, it.cfop, it.unit, it.quantity.toLocaleString('en-US'), it.unitPrice.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 }), it.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })]
      cols.forEach((c, i) => {
        doc.text(cells[i]!, x + 4, y + 4, { width: c.w - 8, lineBreak: i === 0 })
        x += c.w
      })
      y += 20
      doc.moveTo(MARGIN, y).lineTo(MARGIN + W, y).lineWidth(0.4).strokeColor('#dfe5e9').stroke()
    }
    y += 10

    box('Valor total da nota', [money(d.totalValue, d.currency), 'Valores em moeda estrangeira; a conversão para reais (câmbio do dia) é feita na transmissão à SEFAZ.'], MARGIN, y, W, 44)
    y += 52
    box('Informações complementares', [`Condição de venda: ${d.incoterm} · Porto de origem: ${d.originPort} · Porto de destino: ${d.destinationPort}`, d.notes ?? '', 'Operação de exportação — não incidência de ICMS/IPI/PIS/COFINS conforme legislação aplicável (a confirmar pela contabilidade do emitente).'].filter(Boolean), MARGIN, y, W, 70)

    if (provisional) {
      doc.save()
      doc.rotate(-35, { origin: [doc.page.width / 2, doc.page.height / 2] })
      doc.fillColor('#b0701a').fillOpacity(0.13).font('Helvetica-Bold').fontSize(64).text('SEM VALOR FISCAL', 0, doc.page.height / 2 - 30, { width: doc.page.width, align: 'center', lineBreak: false })
      doc.restore()
    }
    doc.end()
  })
}

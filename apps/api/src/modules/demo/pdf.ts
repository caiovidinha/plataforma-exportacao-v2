import PDFDocument from 'pdfkit'

const GREEN = '#1b6145'
const GRAY = '#5b6573'
const INK = '#14181d'
const MARGIN = 50

export interface DemoDocData {
  title: string
  subtitle: string
  issuer: string
  reference: string
  issuedAt: Date
  shipmentNumber: string
  rows: [string, string][]
  note?: string
}

const day = (d: Date) => d.toISOString().slice(0, 10).split('-').reverse().join('/')

/** PDF de uma página para os documentos que os parceiros de demonstração "enviam" durante o tour. */
export function renderDemoDocument(d: DemoDocData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: MARGIN, info: { Title: d.title, Author: d.issuer, Subject: d.shipmentNumber } })
    const chunks: Buffer[] = []
    doc.on('data', (c: Buffer) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    const width = doc.page.width - MARGIN * 2

    doc.rect(0, 0, doc.page.width, 78).fill(GREEN)
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(15).text(d.issuer.toUpperCase(), MARGIN, 24, { width })
    doc.font('Helvetica').fontSize(9).text(`Ref. ${d.reference}  ·  ${day(d.issuedAt)}`, MARGIN, 46, { width })

    doc.fillColor(INK).font('Helvetica-Bold').fontSize(17).text(d.title, MARGIN, 108, { width })
    doc.fillColor(GRAY).font('Helvetica').fontSize(10).text(d.subtitle, { width })
    doc.moveDown(1.2)

    const labelW = 170
    for (const [label, value] of d.rows) {
      const y = doc.y
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(GRAY).text(label, MARGIN, y, { width: labelW })
      doc.font('Helvetica').fontSize(10).fillColor(INK).text(value, MARGIN + labelW, y, { width: width - labelW })
      doc.moveDown(0.55)
      doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + width, doc.y).lineWidth(0.4).strokeColor('#e3e6ea').stroke()
      doc.moveDown(0.55)
    }
    if (d.note) {
      doc.moveDown(0.8)
      doc.font('Helvetica-Oblique').fontSize(9).fillColor(GRAY).text(d.note, MARGIN, doc.y, { width })
    }
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(GRAY)
      .text(`Embarque ${d.shipmentNumber} · Documento de exemplo do ambiente de demonstração Amazon Trade`, MARGIN, doc.page.height - 60, { width, align: 'center' })
    doc.end()
  })
}

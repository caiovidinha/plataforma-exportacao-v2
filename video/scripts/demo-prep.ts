/**
 * Ajusta o banco TEMPORÁRIO da gravação (roda depois do seed, antes de subir a API):
 * parceiros fictícios em modo manual (no lugar dos simulados), tarifas sem o selo de amostra e produtos no idioma.
 */
import { eq, like } from 'drizzle-orm'
import { createContext } from '../../apps/api/src/bootstrap'
import { partnerIntegrations, partners, products, tariffs, users } from '../../apps/api/src/db/schema'

const lang = process.env.VIDEO_LANG === 'en' ? 'en' : 'pt'

const PARTNERS = [
  { type: 'DESPACHANTE', key: 'guajara-despachos', pt: 'Guajará Despachos Aduaneiros', en: 'Guajará Customs Brokers' },
  { type: 'TRANSPORTE_MARITIMO', key: 'atlantico-sul', pt: 'Atlântico Sul Navegação', en: 'South Atlantic Lines' },
  { type: 'TRANSPORTE_TERRESTRE', key: 'via-norte', pt: 'Via Norte Transportes', en: 'Via Norte Logistics' },
  { type: 'CAMBIO', key: 'ponte-cambio', pt: 'Ponte Câmbio', en: 'Ponte FX' },
  { type: 'SEGURO', key: 'rio-mar-seguros', pt: 'Rio Mar Seguros', en: 'Rio Mar Insurance' },
] as const

const PRODUCTS_EN: [string, string, string][] = [
  ['Crua', 'Raw Brazil Nuts', 'Shelled raw Brazil nuts from Pará. Low moisture and aflatoxin control for every lot.'],
  ['Orgânica', 'Certified Organic Brazil Nuts', 'Wild-harvested, organic certified and traceable by community.'],
  ['Premium', 'Premium Brazil Nuts Grade 1', 'Larger size, electronic sorting and vacuum packaging for retail.'],
]

const ctx = await createContext()
try {
  const sandbox = await ctx.db.select({ id: partners.id }).from(partners).where(like(partners.key, 'sandbox-%'))
  for (const p of sandbox) {
    await ctx.db.delete(partnerIntegrations).where(eq(partnerIntegrations.partnerId, p.id))
    await ctx.db.delete(partners).where(eq(partners.id, p.id))
  }
  for (const p of PARTNERS) {
    const [row] = await ctx.db.insert(partners).values({ type: p.type, key: p.key, name: p[lang], contactEmail: `ops@${p.key}.example`, active: true }).returning()
    await ctx.db.insert(partnerIntegrations).values({ partnerId: row!.id, mode: 'MANUAL', environment: 'PRODUCTION', enabled: true, config: { adapter: 'manual' } })
  }
  const all = await ctx.db.select().from(tariffs)
  for (const t of all) await ctx.db.update(tariffs).set({ isSample: false, label: null }).where(eq(tariffs.id, t.id))
  if (lang === 'en') {
    await ctx.db.update(users).set({ fullName: 'Operations' }).where(eq(users.email, 'ops@amazontrade.local'))
    const rows = await ctx.db.select().from(products)
    for (const [needle, name, description] of PRODUCTS_EN) {
      const row = rows.find((r) => r.name.includes(needle))
      if (row) await ctx.db.update(products).set({ name, description, category: 'Brazil nuts', packaging: '25 kg bags in big bags' }).where(eq(products.id, row.id))
    }
  }
  console.log(`[demo-prep] ${PARTNERS.length} parceiros, ${all.length} tarifas (${lang})`)
} finally {
  await ctx.close()
}

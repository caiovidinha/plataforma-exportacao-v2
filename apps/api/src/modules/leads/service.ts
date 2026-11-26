import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
import { LEAD_STATUSES, type ImporterLeadDto, type ImporterLeadInput, type ImporterLeadListDto, type ImporterLeadUpdate, type LeadStatus } from '@amazon-trade/shared'
import type { AppContext } from '../../context'
import { importerLeads, users } from '../../db/schema'
import { audit } from '../../lib/audit'
import { conflict, notFound } from '../../lib/errors'
import { trySend } from '../../lib/mail'
import { msg } from '../../lib/messages'
import { notifyStaff } from '../../lib/notify'
import type { AuthContext } from '../../plugins/auth'
import { preRegisterImporter } from '../companies/preregistration'

type Row = typeof importerLeads.$inferSelect

const toDto = (r: Row, hasAccount: boolean): ImporterLeadDto => ({
  id: r.id,
  companyName: r.companyName,
  country: r.country,
  taxId: r.taxId,
  website: r.website,
  contactName: r.contactName,
  contactRole: r.contactRole,
  email: r.email,
  phone: r.phone,
  locale: r.locale,
  products: r.products,
  annualVolume: r.annualVolume,
  destinationPort: r.destinationPort,
  incoterm: r.incoterm,
  message: r.message,
  status: r.status,
  staffNotes: r.staffNotes,
  companyId: r.companyId,
  hasAccount,
  consentAt: r.consentAt.toISOString(),
  createdAt: r.createdAt.toISOString(),
})

async function withAccountFlag(ctx: AppContext, rows: Row[]) {
  if (!rows.length) return []
  const found = await ctx.db.select({ email: users.email }).from(users).where(inArray(users.email, rows.map((r) => r.email)))
  const emails = new Set(found.map((u) => u.email))
  return rows.map((r) => toDto(r, emails.has(r.email)))
}

/**
 * Envio público. A resposta é sempre a mesma (não revela se o e-mail já existe) e um reenvio do mesmo e-mail
 * ainda não atendido atualiza o registro em vez de duplicar.
 */
export async function submitLead(ctx: AppContext, input: ImporterLeadInput, ip?: string) {
  if (input.fax) return // robô: descarta em silêncio
  const { consent: _consent, fax: _fax, ...data } = input
  const values = {
    ...data,
    taxId: data.taxId ?? null,
    website: data.website ?? null,
    contactRole: data.contactRole ?? null,
    phone: data.phone ?? null,
    annualVolume: data.annualVolume ?? null,
    destinationPort: data.destinationPort ?? null,
    incoterm: data.incoterm ?? null,
    message: data.message ?? null,
    consentAt: ctx.now(),
    consentIp: ip ?? null,
    updatedAt: ctx.now(),
  }
  const [open] = await ctx.db
    .select({ id: importerLeads.id })
    .from(importerLeads)
    .where(and(eq(importerLeads.email, input.email), inArray(importerLeads.status, ['NEW', 'CONTACTED'])))
    .limit(1)
  if (open) {
    await ctx.db.update(importerLeads).set(values).where(eq(importerLeads.id, open.id))
    return
  }
  const [row] = await ctx.db.insert(importerLeads).values(values).returning()
  await audit(ctx.db, { action: 'lead.submitted', entityType: 'importer_lead', entityId: row!.id, ip })
  // o texto não repete nada digitado no formulário (evita uso do envio como spam)
  await trySend(ctx.mailer, { to: input.email, subject: msg(input.locale, 'email.lead.subject'), text: msg(input.locale, 'email.lead.body') })
  await notifyStaff(ctx, ['OPERATIONS', 'COMPLIANCE', 'PLATFORM_ADMIN'], {
    kind: 'lead',
    titleKey: 'notif.lead.new',
    bodyKey: 'notif.lead.new.body',
    vars: { company: input.companyName, country: input.country },
    link: '/admin/importers',
    email: true,
  })
}

export async function listLeads(ctx: AppContext, q: { status?: LeadStatus; search?: string }): Promise<ImporterLeadListDto> {
  const term = q.search ? `%${q.search.replace(/[%_\\]/g, '\\$&')}%` : undefined
  const rows = await ctx.db
    .select()
    .from(importerLeads)
    .where(
      and(
        q.status ? eq(importerLeads.status, q.status) : undefined,
        term ? or(ilike(importerLeads.companyName, term), ilike(importerLeads.contactName, term), ilike(importerLeads.email, term)) : undefined,
      ),
    )
    .orderBy(desc(importerLeads.createdAt))
    .limit(500)
  const grouped = await ctx.db.select({ status: importerLeads.status, n: sql<number>`count(*)::int` }).from(importerLeads).groupBy(importerLeads.status)
  const counts = Object.fromEntries(LEAD_STATUSES.map((s) => [s, grouped.find((g) => g.status === s)?.n ?? 0])) as Record<LeadStatus, number>
  return { items: await withAccountFlag(ctx, rows), counts }
}

async function getRow(ctx: AppContext, id: string) {
  const [r] = await ctx.db.select().from(importerLeads).where(eq(importerLeads.id, id)).limit(1)
  if (!r) throw notFound('lead_not_found')
  return r
}

export async function updateLead(ctx: AppContext, auth: AuthContext, id: string, input: ImporterLeadUpdate) {
  const current = await getRow(ctx, id)
  if (input.status && current.status === 'INVITED') throw conflict('lead_already_invited', 'Este pré-cadastro já virou convite')
  const [r] = await ctx.db
    .update(importerLeads)
    .set({ ...input, handledBy: auth.user.id, handledAt: ctx.now(), updatedAt: ctx.now() })
    .where(eq(importerLeads.id, id))
    .returning()
  await audit(ctx.db, { actorUserId: auth.user.id, action: 'lead.updated', entityType: 'importer_lead', entityId: id, meta: { status: input.status } })
  return (await withAccountFlag(ctx, [r!]))[0]!
}

/** Transforma o pré-cadastro em empresa + usuário e envia o convite de ativação. */
export async function inviteLead(ctx: AppContext, auth: AuthContext, id: string) {
  const lead = await getRow(ctx, id)
  if (lead.status === 'INVITED') throw conflict('lead_already_invited', 'Este pré-cadastro já virou convite')
  const created = await preRegisterImporter(ctx, auth, {
    companyName: lead.companyName,
    country: lead.country,
    taxId: lead.taxId ?? undefined,
    contactName: lead.contactName,
    email: lead.email,
    phone: lead.phone ?? undefined,
    locale: lead.locale,
  })
  const [r] = await ctx.db
    .update(importerLeads)
    .set({ status: 'INVITED', companyId: created.id, handledBy: auth.user.id, handledAt: ctx.now(), updatedAt: ctx.now() })
    .where(eq(importerLeads.id, id))
    .returning()
  await audit(ctx.db, { actorUserId: auth.user.id, companyId: created.id, action: 'lead.invited', entityType: 'importer_lead', entityId: id })
  return { lead: (await withAccountFlag(ctx, [r!]))[0]!, emailSent: created.emailSent }
}

/** CSV para planilha. Valores iniciados por = + - @ são neutralizados (injeção de fórmula). */
export async function leadsCsv(ctx: AppContext) {
  const { items } = await listLeads(ctx, {})
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return `"${s.replace(/"/g, '""')}"`
  }
  const head = ['created_at', 'status', 'company', 'country', 'tax_id', 'website', 'contact', 'role', 'email', 'phone', 'products', 'annual_volume', 'destination_port', 'incoterm', 'message', 'language']
  const lines = items.map((l) =>
    [l.createdAt, l.status, l.companyName, l.country, l.taxId, l.website, l.contactName, l.contactRole, l.email, l.phone, l.products.join(' '), l.annualVolume, l.destinationPort, l.incoterm, l.message, l.locale].map(cell).join(','),
  )
  return `﻿${head.join(',')}\n${lines.join('\n')}\n`
}

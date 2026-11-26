import { and, desc, eq, isNotNull } from 'drizzle-orm'
import { COUNTRY_CODES } from '@amazon-trade/shared'
import { z } from 'zod'
import type { AppContext } from '../../context'
import { companies, companyMembers, companySections, users } from '../../db/schema'
import { audit } from '../../lib/audit'
import { hashPassword, randomToken } from '../../lib/crypto'
import { AppError, conflict, isUniqueViolation, notFound } from '../../lib/errors'
import { trySend } from '../../lib/mail'
import { msg } from '../../lib/messages'
import type { AuthContext } from '../../plugins/auth'
import { createEmailToken } from '../auth/service'

export const preRegisterImporterSchema = z.object({
  companyName: z.string().trim().min(2).max(200),
  country: z.string().refine((c) => COUNTRY_CODES.includes(c) && c !== 'BR', 'invalid_country'),
  taxId: z.string().trim().max(40).optional(),
  contactName: z.string().trim().min(3).max(160),
  email: z.email().toLowerCase(),
  phone: z.string().trim().max(30).optional(),
  locale: z.enum(['pt', 'en', 'es']).default('en'),
})
export type PreRegisterImporterInput = z.infer<typeof preRegisterImporterSchema>

async function sendInvite(ctx: AppContext, user: { id: string; email: string; fullName: string; locale: 'pt' | 'en' | 'es' }, company: string) {
  const token = await createEmailToken(ctx, user.id, 'INVITE', 14 * 24 * 3600)
  const origin = ctx.config.WEB_ORIGIN.split(',')[0]!.trim()
  return trySend(ctx.mailer, {
    to: user.email,
    subject: msg(user.locale, 'email.preregister.subject'),
    text: msg(user.locale, 'email.preregister.body', { name: user.fullName, company, link: `${origin}/reset-password?token=${token}` }),
  })
}

const toRow = (c: typeof companies.$inferSelect, u: typeof users.$inferSelect) => ({
  id: c.id,
  legalName: c.legalName,
  country: c.country,
  taxId: c.taxId,
  onboardingStatus: c.onboardingStatus,
  preRegisteredAt: c.preRegisteredAt?.toISOString() ?? null,
  contact: { name: u.fullName, email: u.email, phone: u.phone },
  /** O dono já definiu a senha e entrou ao menos uma vez. */
  activated: !!u.lastLoginAt,
})

/** A equipe cadastra o importador antes dele: empresa em rascunho + dono convidado por e-mail (ele define a senha e completa o KYC). */
export async function preRegisterImporter(ctx: AppContext, auth: AuthContext, input: PreRegisterImporterInput) {
  const existing = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1)
  if (existing.length) throw conflict('email_in_use', 'Já existe usuário com este e-mail')
  let created
  try {
    created = await ctx.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email: input.email, fullName: input.contactName, phone: input.phone, locale: input.locale, passwordHash: await hashPassword(randomToken(24)) })
        .returning()
      const [company] = await tx
        .insert(companies)
        .values({ type: 'IMPORTER', legalName: input.companyName, country: input.country, taxId: input.taxId || null, preRegisteredBy: auth.user.id, preRegisteredAt: ctx.now() })
        .returning()
      await tx.insert(companyMembers).values({ companyId: company!.id, userId: user!.id, role: 'OWNER' })
      await tx.insert(companySections).values({ companyId: company!.id, sectionKey: 'company', data: { legalName: input.companyName, country: input.country, ...(input.taxId ? { taxId: input.taxId } : {}) }, updatedBy: auth.user.id })
      await audit(tx, { actorUserId: auth.user.id, companyId: company!.id, action: 'importer.pre_registered', entityType: 'company', entityId: company!.id, meta: { email: input.email } })
      return { user: user!, company: company! }
    })
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('tax_id_in_use', 'Já existe uma empresa com este documento')
    throw e
  }
  const emailSent = await sendInvite(ctx, created.user, created.company.legalName)
  return { ...toRow(created.company, created.user), emailSent }
}

export async function listPreRegistered(ctx: AppContext) {
  const rows = await ctx.db
    .select({ c: companies, u: users })
    .from(companies)
    .innerJoin(companyMembers, and(eq(companyMembers.companyId, companies.id), eq(companyMembers.role, 'OWNER')))
    .innerJoin(users, eq(users.id, companyMembers.userId))
    .where(isNotNull(companies.preRegisteredAt))
    .orderBy(desc(companies.preRegisteredAt))
    .limit(200)
  return rows.map((r) => toRow(r.c, r.u))
}

export async function resendPreRegistrationInvite(ctx: AppContext, auth: AuthContext, companyId: string) {
  const [r] = await ctx.db
    .select({ c: companies, u: users })
    .from(companies)
    .innerJoin(companyMembers, and(eq(companyMembers.companyId, companies.id), eq(companyMembers.role, 'OWNER')))
    .innerJoin(users, eq(users.id, companyMembers.userId))
    .where(and(eq(companies.id, companyId), isNotNull(companies.preRegisteredAt)))
    .limit(1)
  if (!r) throw notFound('company_not_found')
  if (r.u.lastLoginAt) throw conflict('already_activated', 'O contato já ativou o acesso')
  if (!(await sendInvite(ctx, r.u, r.c.legalName))) throw new AppError(502, 'email_send_failed', 'Não foi possível enviar o e-mail agora. Tente novamente em alguns minutos.')
  await audit(ctx.db, { actorUserId: auth.user.id, companyId, action: 'importer.pre_registration_resent', entityType: 'company', entityId: companyId })
}

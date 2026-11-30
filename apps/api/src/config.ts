import { z } from 'zod'

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1')

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().default(4000),
  API_HOST: z.string().default('0.0.0.0'),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  /** URL pública da API (links de portal-lite, downloads assinados). */
  PUBLIC_API_URL: z.string().default('http://localhost:3000/api'),
  DB_DRIVER: z.enum(['pg', 'pglite']).default('pglite'),
  DATABASE_URL: z.string().optional(),
  PGLITE_DATA_DIR: z.string().default('./.data/pglite'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter ao menos 32 caracteres'),
  SECRETS_MASTER_KEY: z.string().refine((v) => Buffer.from(v, 'base64').length === 32, 'SECRETS_MASTER_KEY deve ser 32 bytes em base64'),
  /** `db` guarda os arquivos no próprio Postgres (hospedagens sem disco persistente). */
  STORAGE_DRIVER: z.enum(['local', 'db']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./storage'),
  MAIL_DRIVER: z.enum(['console', 'smtp', 'brevo', 'memory']).default('console'),
  BREVO_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default('Amazon Trade <no-reply@amazontrade.local>'),
  SMTP_URL: z.string().optional(),
  /** Identificação da TRADE (parte do contrato). Preencha em produção. */
  TRADE_LEGAL_NAME: z.string().default('Amazon Trade (razão social a definir)'),
  TRADE_TAX_ID: z.string().default(''),
  TRADE_ADDRESS: z.string().default(''),
  /**
   * Emissão de NF-e: PROVISIONAL (sem valor fiscal), SEFAZ (exige conexão configurada) ou AUTO
   * (SEFAZ se configurada; senão provisória).
   */
  FISCAL_MODE: z.enum(['AUTO', 'PROVISIONAL', 'SEFAZ']).default('AUTO'),
  FISCAL_ENVIRONMENT: z.enum(['HOMOLOGACAO', 'PRODUCAO']).default('HOMOLOGACAO'),
  /** Certificado digital A1 (.pfx) do emitente e senha — necessários para assinar o XML na SEFAZ. */
  FISCAL_CERT_PATH: z.string().optional(),
  FISCAL_CERT_PASSWORD: z.string().optional(),
  PRICING_DEFAULT_MODE: z.enum(['TABLE', 'PARTNER_API']).default('TABLE'),
  INTEGRATION_WORKER_ENABLED: bool.default(true),
  /** Libera o parceiro SANDBOX (simulado) mesmo com NODE_ENV=production — só para ambientes de demonstração/teste. */
  ALLOW_SANDBOX: bool.default(false),
  /**
   * Modo demonstração (só staging): botão "Ver demonstração" no site, sessões de demo para as contas
   * exportador@demo.local / importador@demo.local e parceiros de demonstração. NUNCA ligar em produção.
   */
  DEMO_MODE: bool.default(false),
  INTEGRATION_WORKER_INTERVAL_MS: z.coerce.number().int().min(100).default(3000),
  COOKIE_SECURE: bool.optional(),
  ACCESS_TOKEN_TTL_SEC: z.coerce.number().int().default(15 * 60),
  REFRESH_TOKEN_TTL_SEC: z.coerce.number().int().default(30 * 24 * 3600),
  LOG_LEVEL: z.string().default('info'),
})

export type Config = Omit<z.infer<typeof envSchema>, 'COOKIE_SECURE'> & { COOKIE_SECURE: boolean }

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  // hospedagens (Render etc.) informam a porta em PORT
  const parsed = envSchema.safeParse({ ...env, API_PORT: env.API_PORT ?? env.PORT })
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n  ')
    throw new Error(`Configuração inválida:\n  ${msg}`)
  }
  const cfg = parsed.data
  if (cfg.DB_DRIVER === 'pg' && !cfg.DATABASE_URL) throw new Error('DATABASE_URL é obrigatório com DB_DRIVER=pg')
  return { ...cfg, COOKIE_SECURE: cfg.COOKIE_SECURE ?? cfg.NODE_ENV === 'production' }
}

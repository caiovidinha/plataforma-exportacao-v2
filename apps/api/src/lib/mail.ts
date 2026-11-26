import nodemailer from 'nodemailer'
import type { Config } from '../config'

export interface MailMessage {
  to: string
  subject: string
  text: string
  html?: string
  attachments?: { filename: string; content: Buffer; contentType?: string }[]
}

export interface Mailer {
  send(message: MailMessage): Promise<void>
}

class ConsoleMailer implements Mailer {
  async send(m: MailMessage) {
    console.log(`\n[mail] to=${m.to} subject="${m.subject}"\n${m.text}\n`)
  }
}

/**
 * Envio "melhor esforço": uma falha do provedor de e-mail nunca desfaz um cadastro/convite já gravado.
 * Devolve `false` para a tela avisar que o e-mail não saiu (há botão de reenvio).
 */
export async function trySend(mailer: Mailer, message: MailMessage): Promise<boolean> {
  try {
    await mailer.send(message)
    return true
  } catch (err) {
    console.error(`[mail] falha ao enviar "${message.subject}": ${(err as Error).message}`)
    return false
  }
}

/** Guarda as mensagens (testes). */
export class MemoryMailer implements Mailer {
  sent: MailMessage[] = []
  async send(m: MailMessage) {
    this.sent.push(m)
  }
  last(to?: string) {
    return [...this.sent].reverse().find((m) => !to || m.to === to)
  }
}

class SmtpMailer implements Mailer {
  private transport
  constructor(url: string, private from: string) {
    this.transport = nodemailer.createTransport({ url, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 })
  }
  async send(m: MailMessage) {
    await this.transport.sendMail({ from: this.from, ...m })
  }
}

/** API HTTP do Brevo — para hospedagens que bloqueiam as portas SMTP. */
export class BrevoMailer implements Mailer {
  constructor(private apiKey: string, private from: string) {}
  async send(m: MailMessage) {
    const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(this.from)
    const sender = match ? { name: match[1] || undefined, email: match[2]! } : { email: this.from.trim() }
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': this.apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender,
        to: [{ email: m.to }],
        subject: m.subject,
        textContent: m.text,
        htmlContent: m.html,
        attachment: m.attachments?.map((a) => ({ name: a.filename, content: a.content.toString('base64') })),
      }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) throw new Error(`brevo_${res.status}: ${(await res.text()).slice(0, 200)}`)
  }
}

export function createMailer(cfg: Pick<Config, 'MAIL_DRIVER' | 'SMTP_URL' | 'MAIL_FROM' | 'BREVO_API_KEY'>): Mailer {
  if (cfg.MAIL_DRIVER === 'brevo') {
    if (!cfg.BREVO_API_KEY) throw new Error('BREVO_API_KEY é obrigatória com MAIL_DRIVER=brevo')
    return new BrevoMailer(cfg.BREVO_API_KEY, cfg.MAIL_FROM)
  }
  if (cfg.MAIL_DRIVER === 'smtp') {
    if (!cfg.SMTP_URL) throw new Error('SMTP_URL é obrigatório com MAIL_DRIVER=smtp')
    return new SmtpMailer(cfg.SMTP_URL, cfg.MAIL_FROM)
  }
  if (cfg.MAIL_DRIVER === 'memory') return new MemoryMailer()
  return new ConsoleMailer()
}

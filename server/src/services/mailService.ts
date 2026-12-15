import '../config/environment.js'
import nodemailer from 'nodemailer'
import logger from '../utils/logger.js'

export interface MailProvider { sendReset(to: string, url: string): Promise<void> }

export class SmtpMailProvider implements MailProvider {
  private transport?: ReturnType<typeof nodemailer.createTransport>
  close() {
    this.transport?.close()
    this.transport = undefined
  }
  async sendReset(to: string, url: string) {
    const env = process.env
    const secure = env.SMTP_SECURE === 'true'
    if (!env.SMTP_FROM?.trim()) throw new Error('SMTP_FROM required')
    this.transport ??= nodemailer.createTransport({
      pool: true, maxConnections: 5, connectionTimeout: 10_000, greetingTimeout: 10_000,
      socketTimeout: 15_000, tls: { minVersion: 'TLSv1.2' },
      host: env.SMTP_HOST, port: Number(env.SMTP_PORT || (secure ? 465 : 587)), secure,
      requireTLS: !secure, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined
    })
    await this.transport.sendMail({ from: env.SMTP_FROM, to, subject: 'Stellar Nexus 密码重置',
      text: '请在 15 分钟内打开链接重置密码。如非本人操作，请忽略本邮件。\n' + url })
  }
}
export class DevConsoleMailProvider implements MailProvider {
  async sendReset(_to: string, url: string) {
    if (process.env.NODE_ENV !== 'production') logger.info('开发环境密码重置链接 ' + url)
  }
}
export const mailService: MailProvider = process.env.SMTP_HOST ? new SmtpMailProvider() : new DevConsoleMailProvider()

export function closeMailTransport() {
  if (mailService instanceof SmtpMailProvider) mailService.close()
}

import nodemailer from 'nodemailer'
import logger from '../utils/logger.js'

export interface MailProvider { sendReset(to: string, url: string): Promise<void> }

export class SmtpMailProvider implements MailProvider {
  async sendReset(to: string, url: string) {
    const env = process.env
    const secure = env.SMTP_SECURE === 'true'
    const smtp = nodemailer.createTransport({
      host: env.SMTP_HOST, port: Number(env.SMTP_PORT || (secure ? 465 : 587)), secure,
      requireTLS: !secure, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined
    })
    await smtp.sendMail({ from: env.SMTP_FROM, to, subject: 'Stellar Nexus 密码重置',
      text: '请在 15 分钟内打开链接重置密码。如非本人操作，请忽略本邮件。\n' + url })
  }
}
export class DevConsoleMailProvider implements MailProvider {
  async sendReset(_to: string, url: string) {
    if (process.env.NODE_ENV === 'production') logger.warn('未配置 SMTP，无法发送重置邮件')
    else logger.info('开发环境密码重置链接 ' + url)
  }
}
export const mailService: MailProvider = process.env.SMTP_HOST ? new SmtpMailProvider() : new DevConsoleMailProvider()

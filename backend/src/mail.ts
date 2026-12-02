import { createTransport } from 'nodemailer';
import type { Config } from './config.ts';

export interface Mailer {
  enabled: boolean;
  /** Resolves true only when the mail server accepted the message. */
  send: (to: string, subject: string, text: string, replyTo?: string) => Promise<boolean>;
}

export function createMailer({ smtp }: Config, log: (e: unknown) => void): Mailer {
  if (!smtp.host) return { enabled: false, send: async () => false };
  const transport = createTransport({
    host: smtp.host, port: smtp.port, secure: smtp.port === 465, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    ...(smtp.user ? { auth: { user: smtp.user, pass: smtp.pass } } : {}),
  });
  return {
    enabled: true,
    async send(to, subject, text, replyTo) {
      if (!to) return false;
      try {
        await transport.sendMail({ from: smtp.from, to, subject: subject.replace(/[\r\n]+/g, ' '), text, ...(replyTo ? { replyTo } : {}) });
        return true;
      } catch (e) { log(e); return false; }
    },
  };
}

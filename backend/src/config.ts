import { resolve } from 'node:path';

export interface Config {
  port: number; host: string; siteUrl: string; production: boolean; dataDir: string; webDir: string; trustProxy: number;
  smtp: { host: string; port: number; user: string; pass: string; from: string };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const num = (v: string | undefined, d: number) => { const n = Number(v); return v && Number.isFinite(n) ? n : d; };
  return {
    port: num(env.PORT, 4000),
    host: env.HOST || '127.0.0.1',
    siteUrl: (env.SITE_URL || 'http://localhost:4000').replace(/\/+$/, ''),
    production: env.NODE_ENV === 'production',
    dataDir: resolve(env.DATA_DIR || './data'),
    webDir: resolve(env.WEB_DIR || '../frontend/dist'),
    trustProxy: num(env.TRUST_PROXY, 0),
    smtp: { host: env.SMTP_HOST || '', port: num(env.SMTP_PORT, 587), user: env.SMTP_USER || '', pass: env.SMTP_PASS || '', from: env.MAIL_FROM || 'FFIL Website <no-reply@localhost>' },
  };
}

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import compress from '@fastify/compress';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { authService, type Auth } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { HttpError } from './errors.ts';
import { createMailer, type Mailer } from './mail.ts';
import { adminRoutes } from './routes/admin.ts';
import { careerRoutes } from './routes/careers.ts';
import { upgradeContent } from './seed/index.ts';
import { authRoutes } from './routes/auth.ts';
import { mediaRoutes } from './routes/media.ts';
import { publicRoutes } from './routes/public.ts';
import { webRoutes } from './web.ts';

export interface App { app: FastifyInstance; db: Db; config: Config; auth: Auth; mailer: Mailer }

export async function buildApp(config: Config, db: Db, opts: { logger?: boolean; mailer?: Mailer; rateLimit?: boolean; extend?: (app: FastifyInstance) => void } = {}) {
  const app = Fastify({ logger: opts.logger ?? false, trustProxy: config.trustProxy ? (_addr, hop) => hop < config.trustProxy : false, bodyLimit: 2 * 1024 * 1024, routerOptions: { maxParamLength: 120 } });
  mkdirSync(join(config.dataDir, 'uploads'), { recursive: true });
  const auth = authService(db, config);
  const mailer = opts.mailer ?? createMailer(config, e => app.log.error(e));

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'], mediaSrc: ["'self'", 'https:'], connectSrc: ["'self'"], frameSrc: ['https://maps.google.com', 'https://www.google.com'],
        objectSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], upgradeInsecureRequests: config.production ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: config.production ? { maxAge: 15_552_000 } : false,
  });
  await app.register(compress, { global: true });
  await app.register(cookie);
  await app.register(multipart);
  await app.register(rateLimit, { global: opts.rateLimit !== false, max: 600, timeWindow: '1 minute', allowList: opts.rateLimit === false ? () => true : undefined, errorResponseBuilder: (_req, ctx) => new HttpError(429, `Too many requests. Please try again in ${ctx.after}.`) });

  app.decorateRequest('user', null);
  app.addHook('onRequest', async req => {
    // Other websites must not be able to submit forms with a signed-in person's cookie.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin;
      if (origin && origin !== new URL(config.siteUrl).origin && URL.parse(origin)?.host !== req.headers.host) throw new HttpError(403, 'Request blocked');
    }
    if (req.url.startsWith('/api/')) auth.load(req);
  });
  app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, req, reply) => {
    if (err instanceof ZodError) {
      const i = err.issues[0];
      return reply.code(400).send({ error: i.message.startsWith('Invalid') || i.message.startsWith('Too') ? `Please check: ${i.path.join(' ') || 'form'}` : i.message });
    }
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: err.message });
    if (err.code === 'FST_REQ_FILE_TOO_LARGE' || err.statusCode === 413) return reply.code(413).send({ error: 'This file is too large' });
    const code = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (code === 500) req.log.error(err);
    return reply.code(code).send({ error: code === 500 ? 'Something went wrong. Please try again.' : 'Bad request' });
  });

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'Not found' }));

  const ctx: App = { app, db, config, auth, mailer };
  app.get('/api/health', async () => ({ ok: true }));
  upgradeContent(db);
  publicRoutes(ctx);
  careerRoutes(ctx);
  authRoutes(ctx);
  adminRoutes(ctx);
  mediaRoutes(ctx);
  opts.extend?.(app);
  webRoutes(ctx);
  await app.ready();
  return ctx;
}

import { z } from 'zod';
import type { App } from '../app.ts';
import { checkPassword, type User } from '../auth.ts';
import { HttpError } from '../errors.ts';

const loginBody = z.object({ email: z.string().max(150), password: z.string().max(200), remember: z.boolean().default(false) });

export function authRoutes({ app, db, auth, mailer }: App) {
  const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: '15 minutes' } } });
  /** Failed sign-ins per email, so one account cannot be attacked from many addresses. */
  const fails = new Map<string, { n: number; until: number }>();

  app.post('/api/auth/login', limit(20), async (req, reply) => {
    const { email, password, remember } = loginBody.parse(req.body);
    const key = email.trim().toLowerCase();
    const f = fails.get(key);
    if (f && f.until > Date.now() && f.n >= 8) throw new HttpError(429, 'Too many attempts. Please wait 15 minutes.');
    const user = db.get<User>("SELECT * FROM users WHERE email = ? AND status = 'Active'", key);
    if (!(await checkPassword(password, user?.password ?? null)) || !user) {
      if (fails.size > 5000) fails.clear();
      fails.set(key, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 15 * 60_000 });
      throw new HttpError(401, 'Incorrect email or password.');
    }
    fails.delete(key);
    auth.start(reply, user.id, remember);
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => { auth.end(req, reply); return { ok: true }; });

  app.post('/api/auth/forgot', limit(5), async req => {
    const { email } = z.object({ email: z.string().max(150) }).parse(req.body);
    const user = db.get<User>('SELECT * FROM users WHERE email = ?', email.trim());
    // Same answer either way, so this cannot be used to look up staff.
    if (user && mailer.enabled) void mailer.send(user.email, 'Set your FFIL admin password', `Hello ${user.name},\n\nUse this link within 2 hours to set a new password:\n${auth.passwordLink(user.id, 2)}\n\nIf you did not ask for this, ignore this email.`);
    return { ok: true };
  });

  app.post('/api/auth/set-password', limit(20), async (req, reply) => {
    const { token, password } = z.object({ token: z.string().max(100), password: z.string() }).parse(req.body);
    auth.start(reply, await auth.setPassword(token, password), false);
    return { ok: true };
  });
}

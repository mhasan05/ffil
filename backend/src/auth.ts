import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { HttpError } from './errors.ts';
import { ROLES } from './types.ts';
import { newToken, sha } from './util.ts';

export type Area = 'orders' | 'dealers' | 'catalogue' | 'content' | 'enquiries' | 'careers' | 'system';
type Role = (typeof ROLES)[number];
/** The single source of truth for who may do what. */
export const AREAS: Record<Role, Area[]> = {
  'Super Admin': ['orders', 'dealers', 'catalogue', 'content', 'enquiries', 'careers', 'system'],
  'Sales Manager': ['orders', 'dealers', 'catalogue', 'enquiries'],
  'Content Editor': ['catalogue', 'content', 'enquiries'],
  'Quality Officer': ['catalogue'],
  // Sees applicants' personal details and CVs, so only this role and Super Admin.
  'HR Manager': ['careers'],
};

export interface User { id: string; name: string; email: string; role: Role; password: string | null; status: string; last_seen: number | null }
declare module 'fastify' { interface FastifyRequest { user: User | null } }

const N = 2 ** 15;
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, fail) =>
  scrypt(password.normalize('NFKC'), salt, 64, { N, r: 8, p: 1, maxmem: 128 * N * 8 * 2 }, (e, key) => (e ? fail(e) : ok(key))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt)).toString('hex')}`;
}
export async function checkPassword(password: string, stored: string | null) {
  // Hash even when there is no account, so response time does not reveal which emails exist.
  const [salt, key] = (stored ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
  const ok = timingSafeEqual(await derive(password, Buffer.from(salt, 'hex')), Buffer.from(key, 'hex'));
  return ok && stored !== null;
}
export function assertPassword(p: string) {
  if (p.length < 10) throw new HttpError(400, 'Use at least 10 characters');
  if (p.length > 200) throw new HttpError(400, 'Password is too long');
}

const COOKIE = 'ffil_session';
const HOUR = 3_600_000;

export function authService(db: Db, config: Config) {
  const userBySession = (token: string) => db.get<User>(
    'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?', sha(token), Date.now()) ?? null;
  return {
    load(req: FastifyRequest) {
      const token = req.cookies[COOKIE];
      const user = token ? userBySession(token) : null;
      if (user && Date.now() - (user.last_seen ?? 0) > 60_000) db.run('UPDATE users SET last_seen = ? WHERE id = ?', Date.now(), user.id);
      req.user = user;
    },
    start(reply: FastifyReply, userId: string, remember: boolean) {
      const token = newToken();
      const life = remember ? 30 * 24 * HOUR : 12 * HOUR;
      db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
      db.run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', sha(token), userId, Date.now() + life);
      reply.setCookie(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.production, ...(remember ? { maxAge: life / 1000 } : {}) });
    },
    end(req: FastifyRequest, reply: FastifyReply) {
      const token = req.cookies[COOKIE];
      if (token) db.run('DELETE FROM sessions WHERE token = ?', sha(token));
      reply.clearCookie(COOKIE, { path: '/' });
    },
    /** One-time link for a new or forgotten password. */
    passwordLink(userId: string, hours: number) {
      const token = newToken();
      db.run('DELETE FROM password_tokens WHERE user_id = ? OR expires_at < ?', userId, Date.now());
      db.run('INSERT INTO password_tokens (token, user_id, expires_at) VALUES (?, ?, ?)', sha(token), userId, Date.now() + hours * HOUR);
      return `${config.siteUrl}/admin/set-password?token=${token}`;
    },
    async setPassword(token: string, password: string) {
      assertPassword(password);
      const hash = await hashPassword(password);
      return db.tx(() => {
        const row = db.get<{ user_id: string }>('SELECT user_id FROM password_tokens WHERE token = ? AND expires_at > ?', sha(token), Date.now());
        if (!row) throw new HttpError(400, 'This link has expired or was already used. Ask for a new one.');
        db.run('DELETE FROM password_tokens WHERE user_id = ?', row.user_id);
        db.run('DELETE FROM sessions WHERE user_id = ?', row.user_id);
        db.run("UPDATE users SET password = ?, status = 'Active' WHERE id = ?", hash, row.user_id);
        return row.user_id;
      });
    },
  };
}
export type Auth = ReturnType<typeof authService>;

export const can = (user: User | null, ...areas: Area[]) => !!user && areas.some(a => AREAS[user.role]?.includes(a));
/** Route guard: signed in, and allowed in at least one of these areas. */
export const guard = (...areas: Area[]) => async (req: FastifyRequest) => {
  if (!req.user) throw new HttpError(401, 'Please sign in again');
  if (areas.length && !can(req.user, ...areas)) throw new HttpError(403, 'Your role does not allow this');
};

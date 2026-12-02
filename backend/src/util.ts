import { createHash, randomBytes, randomInt } from 'node:crypto';

/** Today in Bangladesh, as YYYY-MM-DD, wherever the server runs. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());

export const uid = (prefix: string) => prefix + randomBytes(6).toString('hex');
export const newToken = () => randomBytes(32).toString('base64url');
export const sha = (t: string) => createHash('sha256').update(t).digest('hex');
export const sixDigits = () => String(randomInt(1_000_000)).padStart(6, '0');
export const digits = (t: string) => t.replace(/\D/g, '');
export const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function uniqueId(wanted: string, taken: Iterable<string>) {
  const used = new Set(taken);
  const base = wanted || 'item';
  let id = base;
  for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
  return id;
}

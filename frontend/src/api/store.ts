/**
 * The data the screens draw. Visitors get the public data; signed-in staff also get what their role allows.
 * Screens read with useDb() and write only through src/api/index.ts.
 */
import { useSyncExternalStore } from 'react';
import { ApiError, http } from './http';
import type { Db } from './types';

let db: Db;
const listeners = new Set<() => void>();
export const getDb = () => db;
const set = (next: Db) => { db = next; listeners.forEach(l => l()); };

const EMPTY = { orders: [], enquiries: [], dealers: [], users: [], media: [], applications: [], me: null, mailEnabled: false };
const NO_ALERTS = { newOrder: false, newEnquiry: false, dealerApp: false, lowStock: false, jobApp: false, lowStockAt: 0, email: '' };
type Site = Pick<Db, 'siteUrl' | 'categories' | 'products' | 'news' | 'pages' | 'menu' | 'jobs'> & { settings: Omit<Db['settings'], 'notify'> };
const fromSite = (s: Site): Db => ({ ...EMPTY, ...s, settings: { ...s.settings, notify: NO_ALERTS } });

/** Remembers that staff use this browser, so visitors never trigger a staff request. Holds no secret. */
const HINT = 'ffil-staff';
const hint = {
  get: () => { try { return !!localStorage.getItem(HINT); } catch { return false; } },
  set: (on: boolean) => { try { if (on) localStorage.setItem(HINT, '1'); else localStorage.removeItem(HINT); } catch { /* storage blocked */ } },
};

export async function loadSite() { set(fromSite(await http<Site>('GET', '/api/site'))); }
export async function loadAdmin() { set(await http<Db>('GET', '/api/admin/bootstrap')); hint.set(true); }
/** Session ended: forget everything private. */
export async function dropAdmin() {
  hint.set(false);
  set({ ...db, ...EMPTY });
  await loadSite();
}

/** Called once before the first paint. */
export async function boot() {
  const el = document.getElementById('ffil-data');
  if (el?.textContent) set(fromSite(JSON.parse(el.textContent)));
  else await loadSite();
  if (hint.get()) {
    try { await loadAdmin(); } catch (e) { if (e instanceof ApiError && e.status === 401) hint.set(false); }
  }
}

/** Change the local copy. */
export function apply(fn: (d: Db) => void) {
  const next = structuredClone(db);
  fn(next);
  set(next);
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useDb = () => useSyncExternalStore(subscribe, getDb);

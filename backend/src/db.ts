import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { HttpError } from './errors.ts';
import type { Application, Article, Category, Dealer, Enquiry, Job, Media, Order, OrderItem, Page, Product, Settings } from './types.ts';

/** Append new steps; never edit one that has shipped. Each runs once. */
const MIGRATIONS = [
  `CREATE TABLE users (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, role TEXT NOT NULL,
     password TEXT, status TEXT NOT NULL, last_seen INTEGER, created_at INTEGER NOT NULL);
   CREATE TABLE sessions (
     token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
   CREATE TABLE password_tokens (
     token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
   CREATE TABLE docs (
     kind TEXT NOT NULL, id TEXT NOT NULL, sort INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id));
   CREATE INDEX docs_order ON docs (kind, sort);
   CREATE TABLE kv (key TEXT PRIMARY KEY, data TEXT NOT NULL);
   CREATE TABLE orders (
     no TEXT PRIMARY KEY, request_id TEXT UNIQUE, name TEXT NOT NULL, phone TEXT NOT NULL, business TEXT NOT NULL,
     district TEXT NOT NULL, address TEXT NOT NULL, type TEXT NOT NULL, sub INTEGER NOT NULL, fee INTEGER NOT NULL,
     total INTEGER NOT NULL, pay TEXT NOT NULL, status TEXT NOT NULL, date TEXT NOT NULL, note TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE INDEX orders_created ON orders (created_at DESC);
   CREATE TABLE order_items (
     order_no TEXT NOT NULL REFERENCES orders(no) ON DELETE CASCADE, pos INTEGER NOT NULL, product_id TEXT NOT NULL,
     name TEXT NOT NULL, pack TEXT NOT NULL, qty INTEGER NOT NULL, price INTEGER NOT NULL, PRIMARY KEY (order_no, pos));
   CREATE TABLE order_log (
     id INTEGER PRIMARY KEY, order_no TEXT NOT NULL REFERENCES orders(no) ON DELETE CASCADE, text TEXT NOT NULL, date TEXT NOT NULL);
   CREATE INDEX order_log_no ON order_log (order_no);`,
];

interface Kinds { product: Product; category: Category; news: Article; page: Page; dealer: Dealer; enquiry: Enquiry; media: Media; job: Job; application: Application }
type Kind = keyof Kinds;
type Row = Record<string, SQLInputValue>;

export type Db = ReturnType<typeof openDb>;

export function openDb(dataDir: string) {
  if (dataDir !== ':memory:') mkdirSync(dataDir, { recursive: true });
  const sql = new DatabaseSync(dataDir === ':memory:' ? ':memory:' : join(dataDir, 'ffil.db'));
  sql.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

  const version = (sql.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  for (let i = version; i < MIGRATIONS.length; i++) {
    sql.exec(`BEGIN; ${MIGRATIONS[i]}; PRAGMA user_version = ${i + 1}; COMMIT;`);
  }

  const get = <T = Row>(q: string, ...p: SQLInputValue[]) => sql.prepare(q).get(...p) as T | undefined;
  const all = <T = Row>(q: string, ...p: SQLInputValue[]) => sql.prepare(q).all(...p) as T[];
  const run = (q: string, ...p: SQLInputValue[]) => sql.prepare(q).run(...p);

  let depth = 0;
  /** All-or-nothing. Handlers are synchronous inside, so requests cannot interleave. */
  function tx<T>(fn: () => T): T {
    if (depth) return fn();
    sql.exec('BEGIN IMMEDIATE');
    depth++;
    try { const out = fn(); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } finally { depth--; }
  }

  /** Small content collections (products, pages, …) stored as JSON documents. */
  const docs = {
    list: <K extends Kind>(kind: K): Kinds[K][] => all<{ data: string }>('SELECT data FROM docs WHERE kind = ? ORDER BY sort', kind).map(r => JSON.parse(r.data)),
    find: <K extends Kind>(kind: K, id: string): Kinds[K] | undefined => {
      const r = get<{ data: string }>('SELECT data FROM docs WHERE kind = ? AND id = ?', kind, id);
      return r && JSON.parse(r.data);
    },
    need<K extends Kind>(kind: K, id: string): Kinds[K] {
      const x = docs.find(kind, id);
      if (!x) throw new HttpError(404, 'This item no longer exists');
      return x;
    },
    /** New items go first by default, or last / right after another item. */
    insert<K extends Kind>(kind: K, doc: Kinds[K], where: 'first' | 'last' | { after: string } = 'first') {
      tx(() => {
        let sort: number;
        if (typeof where === 'object') {
          const at = get<{ sort: number }>('SELECT sort FROM docs WHERE kind = ? AND id = ?', kind, where.after)!.sort;
          run('UPDATE docs SET sort = sort + 1 WHERE kind = ? AND sort > ?', kind, at);
          sort = at + 1;
        } else {
          const edge = get<{ lo: number | null; hi: number | null }>('SELECT MIN(sort) lo, MAX(sort) hi FROM docs WHERE kind = ?', kind)!;
          sort = where === 'first' ? (edge.lo ?? 1) - 1 : (edge.hi ?? -1) + 1;
        }
        run('INSERT INTO docs (kind, id, sort, data) VALUES (?, ?, ?, ?)', kind, doc.id, sort, JSON.stringify(doc));
      });
      return doc;
    },
    save<K extends Kind>(kind: K, doc: Kinds[K]) {
      if (!run('UPDATE docs SET data = ? WHERE kind = ? AND id = ?', JSON.stringify(doc), kind, doc.id).changes) throw new HttpError(404, 'This item no longer exists');
      return doc;
    },
    remove: (kind: Kind, id: string) => { run('DELETE FROM docs WHERE kind = ? AND id = ?', kind, id); },
    replaceAll<K extends Kind>(kind: K, list: Kinds[K][]) {
      tx(() => {
        run('DELETE FROM docs WHERE kind = ?', kind);
        list.forEach((d, i) => run('INSERT INTO docs (kind, id, sort, data) VALUES (?, ?, ?, ?)', kind, d.id, i, JSON.stringify(d)));
      });
    },
    ids: (kind: Kind) => all<{ id: string }>('SELECT id FROM docs WHERE kind = ?', kind).map(r => r.id),
  };

  const kv = {
    get: <T>(key: string): T | undefined => { const r = get<{ data: string }>('SELECT data FROM kv WHERE key = ?', key); return r && JSON.parse(r.data); },
    set: (key: string, v: unknown) => { run('INSERT INTO kv (key, data) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data', key, JSON.stringify(v)); },
  };
  const settings = () => kv.get<Settings>('settings')!;

  const COLS = 'no, name, phone, business, district, address, type, sub, fee, total, pay, status, date, note';
  const orders = {
    list(): Order[] {
      const items = Map.groupBy(all<OrderItem & { order_no: string }>('SELECT order_no, product_id id, name, pack, qty, price FROM order_items ORDER BY order_no, pos'), x => x.order_no);
      const log = Map.groupBy(all<{ order_no: string; s: string; t: string }>('SELECT order_no, text s, date t FROM order_log ORDER BY id DESC'), x => x.order_no);
      return all<Order>(`SELECT ${COLS} FROM orders ORDER BY created_at DESC, rowid`).map(o => ({
        ...o,
        items: (items.get(o.no) ?? []).map(({ order_no: _, ...x }) => x),
        log: (log.get(o.no) ?? []).map(({ order_no: _, ...x }) => x),
      }));
    },
    find(no: string): Order | undefined {
      const o = get<Order>(`SELECT ${COLS} FROM orders WHERE no = ?`, no);
      if (!o) return;
      return {
        ...o,
        items: all<OrderItem>('SELECT product_id id, name, pack, qty, price FROM order_items WHERE order_no = ? ORDER BY pos', no).map(x => ({ ...x })),
        log: all<{ s: string; t: string }>('SELECT text s, date t FROM order_log WHERE order_no = ? ORDER BY id DESC', no).map(x => ({ ...x })),
      };
    },
    byRequest: (id: string) => get<{ no: string }>('SELECT no FROM orders WHERE request_id = ?', id)?.no,
    insert(o: Order, requestId: string | null, createdAt = Date.now()) {
      tx(() => {
        run(`INSERT INTO orders (${COLS}, request_id, created_at) VALUES (${Array(16).fill('?').join(', ')})`,
          o.no, o.name, o.phone, o.business ?? '', o.district, o.address, o.type, o.sub, o.fee, o.total, o.pay, o.status, o.date, o.note, requestId, createdAt);
        o.items.forEach((x, i) => run('INSERT INTO order_items (order_no, pos, product_id, name, pack, qty, price) VALUES (?, ?, ?, ?, ?, ?, ?)', o.no, i, x.id, x.name, x.pack, x.qty, x.price));
        [...o.log].reverse().forEach(l => run('INSERT INTO order_log (order_no, text, date) VALUES (?, ?, ?)', o.no, l.s, l.t));
      });
    },
    setStatus(no: string, status: string, text: string, date: string) {
      tx(() => {
        run('UPDATE orders SET status = ? WHERE no = ?', status, no);
        run('INSERT INTO order_log (order_no, text, date) VALUES (?, ?, ?)', no, text, date);
      });
    },
  };

  return { sql, get, all, run, tx, docs, kv, settings, orders, close: () => sql.close() };
}

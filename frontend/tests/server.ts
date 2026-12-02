/** The real backend with an in-memory database, plus two test-only routes to reset and edit the data. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildApp } from '../../backend/src/app.ts';
import { hashPassword } from '../../backend/src/auth.ts';
import { loadConfig } from '../../backend/src/config.ts';
import { openDb } from '../../backend/src/db.ts';
import { addDemoData, seedIfEmpty } from '../../backend/src/seed/index.ts';

const port = 4183;
const config = { ...loadConfig({ SITE_URL: `http://localhost:${port}` }), port, dataDir: mkdtempSync(join(tmpdir(), 'ffil-e2e-')), webDir: resolve('dist') };
const db = openDb(':memory:');
const hash = await hashPassword('test-password');
const USERS = [['Super Admin', 'admin@ffil.test'], ['Content Editor', 'editor@ffil.test'], ['Quality Officer', 'quality@ffil.test']];

function reset() {
  for (const t of ['sessions', 'password_tokens', 'users', 'docs', 'kv', 'order_items', 'order_log', 'orders']) db.run(`DELETE FROM ${t}`);
  seedIfEmpty(db);
  addDemoData(db);
  USERS.forEach(([role, email], i) => db.run("INSERT INTO users (id, name, email, role, password, status, created_at) VALUES (?, ?, ?, ?, ?, 'Active', ?)", 'U' + i, role, email, role, hash, i));
}
reset();
const { app } = await buildApp(config, db, { rateLimit: false, extend: a => {
  a.post('/__test/reset', async () => { reset(); return { ok: true }; });
  a.post<{ Body: { products?: never[]; pages?: never[]; menu?: string[]; settings?: object } }>('/__test/data', { bodyLimit: 1e7 }, async req => {
    const b = req.body;
    if (b.products) db.docs.replaceAll('product', b.products);
    if (b.pages) db.docs.replaceAll('page', b.pages);
    if (b.menu) db.kv.set('menu', b.menu);
    if (b.settings) db.kv.set('settings', b.settings);
    return { ok: true };
  });
} });
await app.listen({ port, host: 'localhost' });

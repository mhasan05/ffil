import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { authService, type User } from './auth.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db.ts';
import { addDemoData, seedIfEmpty } from './seed/index.ts';
import { uid } from './util.ts';

const [command, ...args] = process.argv.slice(2);
const config = loadConfig();
const db = openDb(config.dataDir);

if (command === 'create-admin') {
  const [email, name] = args;
  if (!email?.includes('@') || !name) { console.error('Usage: npm run create-admin -- you@example.com "Your Name"'); process.exit(1); }
  seedIfEmpty(db);
  let user = db.get<User>('SELECT * FROM users WHERE email = ?', email);
  if (user) db.run("UPDATE users SET role = 'Super Admin' WHERE id = ?", user.id);
  else {
    const id = uid('U');
    db.run("INSERT INTO users (id, name, email, role, status, created_at) VALUES (?, ?, ?, 'Super Admin', 'Invited', ?)", id, name, email, Date.now());
    user = db.get<User>('SELECT * FROM users WHERE id = ?', id)!;
  }
  console.log(`Open this link within 72 hours to set the password for ${email}:\n\n${authService(db, config).passwordLink(user.id, 72)}\n`);
} else if (command === 'demo-data') {
  if (config.production) { console.error('Refusing to add sample orders while NODE_ENV is production.'); process.exit(1); }
  seedIfEmpty(db);
  addDemoData(db);
  console.log('Added sample orders, enquiries and dealers.');
} else if (command === 'backup') {
  const dir = resolve(args[0] ?? join(config.dataDir, 'backups', new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')));
  if (existsSync(join(dir, 'ffil.db'))) { console.error(`${dir} already holds a backup.`); process.exit(1); }
  mkdirSync(dir, { recursive: true });
  db.run('VACUUM INTO ?', join(dir, 'ffil.db')); // safe while the server is running
  for (const folder of ['uploads', 'cv']) { // public uploads, private CVs
    const from = join(config.dataDir, folder);
    if (existsSync(from)) cpSync(from, join(dir, folder), { recursive: true });
  }
  console.log('Backup written to ' + dir);
} else if (command === 'has-users') {
  process.exitCode = db.get('SELECT 1 FROM users') ? 0 : 3; // used by the deploy script
} else {
  console.error('Commands: create-admin, demo-data, backup, has-users');
  process.exitCode = 1;
}
db.close();

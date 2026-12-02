import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db.ts';
import { seedIfEmpty } from './seed/index.ts';

const config = loadConfig();
const db = openDb(config.dataDir);
const { app } = await buildApp(config, db, { logger: true });
if (seedIfEmpty(db)) app.log.info('Empty database: added the starting website content.');
if (!db.get('SELECT 1 FROM users')) app.log.warn('No staff accounts yet. Run: npm run create-admin -- you@example.com "Your Name"');
if (config.production && !config.siteUrl.startsWith('https://')) app.log.warn('NODE_ENV is production but SITE_URL is not https: sign-in cookies will not work over plain http.');

const stop = async () => { await app.close(); db.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
await app.listen({ port: config.port, host: config.host });

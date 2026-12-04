import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { buildApp, type App } from '../src/app.ts';
import { hashPassword } from '../src/auth.ts';
import { loadConfig } from '../src/config.ts';
import { openDb, type Db } from '../src/db.ts';
import { seedIfEmpty } from '../src/seed/index.ts';
import type { Job } from '../src/types.ts';

const dir = mkdtempSync(join(tmpdir(), 'ffil-careers-'));
const web = join(dir, 'web');
mkdirSync(join(web, 'assets'), { recursive: true });
writeFileSync(join(web, 'index.html'), '<html><head><title>x</title></head><body></body></html>');
const hash = await hashPassword('correct-horse');
let db: Db;
let ctx: App;
let mails: { to: string; subject: string }[];

const job = (extra: Partial<Job> = {}) => ({
  title: 'Sales Officer', department: 'Sales', location: 'Bogura', type: 'Full-time', vacancies: 2, experience: '2+ years', salary: 'Negotiable',
  deadline: '', summary: 'Grow our dealer network.', description: '## Duties\n\n- Visit dealers', status: 'Published', ...extra,
});
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(100)]);

beforeEach(async () => {
  db = openDb(':memory:');
  seedIfEmpty(db);
  mails = [];
  const mailer = { enabled: true, send: async (to: string, subject: string) => { mails.push({ to, subject }); return true; } };
  ctx = await buildApp({ ...loadConfig({ SITE_URL: 'https://ffil.test' }), dataDir: dir, webDir: web }, db, { mailer, rateLimit: false });
});
after(() => rmSync(dir, { recursive: true, force: true }));

async function staff(role: string) {
  const email = role.replace(' ', '.').toLowerCase() + '@ffil.test';
  if (!db.get('SELECT 1 FROM users WHERE email = ?', email)) db.run("INSERT INTO users (id, name, email, role, password, status, created_at) VALUES (?, ?, ?, ?, ?, 'Active', 1)", 'U' + email, role, email, role, hash);
  const r = await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'correct-horse' } });
  const cookie = `ffil_session=${r.cookies[0].value}`;
  return (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, payload, headers: { cookie } });
}
function apply(jobId: string, fields: Record<string, string> = {}, file: { name: string; data: Buffer } | null = { name: 'cv.pdf', data: PDF }) {
  const all = { name: 'Rahim Uddin', phone: '01712345678', email: 'rahim@example.com', location: 'Dhaka', experience: '3 years', salary: '', coverLetter: 'Hello', consent: 'true', ...fields };
  const b = 'BOUNDARY';
  const parts: Buffer[] = Object.entries(all).map(([k, v]) => Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  if (file) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="cv"; filename="${file.name}"\r\nContent-Type: application/pdf\r\n\r\n`), file.data, Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  return ctx.app.inject({ method: 'POST', url: `/api/careers/${jobId}/apply`, payload: Buffer.concat(parts), headers: { 'content-type': `multipart/form-data; boundary=${b}` } });
}
const cvFiles = () => { try { return readdirSync(join(dir, 'cv')); } catch { return []; } };

test('existing databases get the careers page and footer link once', () => {
  db.docs.remove('page', 'careers');
  db.kv.set('upgrades', []);
  const s = db.settings();
  s.content.footerLinks2 = s.content.footerLinks2.filter(l => l.to !== '/careers');
  db.kv.set('settings', s);
  return buildApp({ ...loadConfig({}), dataDir: dir, webDir: web }, db, { rateLimit: false }).then(() => {
    assert.ok(db.docs.find('page', 'careers'));
    assert.equal(db.settings().content.footerLinks2.filter(l => l.to === '/careers').length, 1);
    db.docs.remove('page', 'careers');
    return buildApp({ ...loadConfig({}), dataDir: dir, webDir: web }, db, { rateLimit: false }).then(() => assert.ok(!db.docs.find('page', 'careers'), 'a page the admin deleted stays deleted'));
  });
});

test('only open positions are public', async () => {
  const hr = await staff('HR Manager');
  const open = (await hr('POST', '/api/admin/jobs', job())).json();
  await hr('POST', '/api/admin/jobs', job({ title: 'Draft', status: 'Draft' }));
  await hr('POST', '/api/admin/jobs', job({ title: 'Closed', status: 'Closed' }));
  await hr('POST', '/api/admin/jobs', job({ title: 'Expired', deadline: '2020-01-01' }));
  const site = (await ctx.app.inject('/api/site')).json();
  assert.deepEqual(site.jobs.map((j: Job) => j.id), [open.id]);
  assert.equal(site.applications, undefined);
  assert.equal((await ctx.app.inject(`/careers/${open.id}`)).statusCode, 200);
  assert.equal((await ctx.app.inject('/careers/expired')).statusCode, 404);
  assert.match((await ctx.app.inject('/sitemap.xml')).body, new RegExp(`/careers/${open.id}<`));
});

test('applying stores the CV privately and alerts HR', async () => {
  const hr = await staff('HR Manager');
  const j = (await hr('POST', '/api/admin/jobs', job())).json();
  const r = await apply(j.id);
  assert.equal(r.statusCode, 201, r.body);
  const [a] = (await hr('GET', '/api/admin/bootstrap')).json().applications;
  assert.equal(a.jobTitle, 'Sales Officer');
  assert.match(a.cvFile, /^[a-f0-9]{24}\.pdf$/);
  assert.deepEqual(mails.map(m => m.to), ['fosterfeed26.bd@gmail.com', 'rahim@example.com']);
  assert.equal((await ctx.app.inject(`/uploads/${a.cvFile}`)).statusCode, 404, 'CVs are not in the public uploads');
  assert.equal((await ctx.app.inject(`/api/admin/applications/${a.id}/cv`)).statusCode, 401);
  const editor = await staff('Content Editor');
  assert.equal((await editor('GET', `/api/admin/applications/${a.id}/cv`)).statusCode, 403);
  assert.deepEqual((await editor('GET', '/api/admin/bootstrap')).json().applications, []);
  const cv = await hr('GET', `/api/admin/applications/${a.id}/cv`);
  assert.equal(cv.statusCode, 200);
  assert.match(String(cv.headers['content-disposition']), /^attachment/);
  assert.ok(cv.rawPayload.equals(PDF));
  await hr('DELETE', `/api/admin/applications/${a.id}`);
  assert.deepEqual(cvFiles(), [], 'deleting an application deletes its CV');
});

test('bad applications are refused and leave no file behind', async () => {
  const hr = await staff('HR Manager');
  const j = (await hr('POST', '/api/admin/jobs', job())).json();
  const no = async (r: Promise<{ statusCode: number; body: string }>, code: number, text: RegExp) => { const x = await r; assert.equal(x.statusCode, code, x.body); assert.match(x.body, text); };
  await no(apply(j.id, {}, null), 400, /attach your CV/);
  await no(apply(j.id, {}, { name: 'cv.pdf', data: Buffer.from('<html><script>alert(1)</script>') }), 400, /PDF or Word/);
  await no(apply(j.id, {}, { name: 'cv.pdf', data: Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(6 * 1024 * 1024)]) }), 413, /too large/);
  await no(apply(j.id, { consent: 'false' }), 400, /agree/);
  await no(apply(j.id, { email: 'nope' }), 400, /valid email/);
  await no(apply(j.id, { website: 'spam' }), 400, /Could not/);
  await no(apply('nope'), 409, /no longer open/);
  assert.deepEqual(cvFiles(), []);
  assert.equal((await apply(j.id)).statusCode, 201);
  await no(apply(j.id, { email: 'other@example.com' }), 409, /already applied/);
  await hr('PUT', `/api/admin/jobs/${j.id}`, job({ status: 'Closed' }));
  await no(apply(j.id, { phone: '01899999999', email: 'late@example.com' }), 409, /no longer open/);
  assert.equal(cvFiles().length, 1);
});

test('Word CVs are accepted; a zip that is not Word is not', async () => {
  const hr = await staff('Super Admin');
  const j = (await hr('POST', '/api/admin/jobs', job())).json();
  const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....[Content_Types].xml....word/document.xml'), Buffer.alloc(50)]);
  assert.equal((await apply(j.id, {}, { name: 'cv.docx', data: docx })).statusCode, 201);
  const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('evil.exe'), Buffer.alloc(50)]);
  assert.equal((await apply(j.id, { phone: '01811111111', email: 'b@example.com' }, { name: 'cv.docx', data: zip })).statusCode, 400);
});

test('only careers roles manage positions and applications', async () => {
  for (const role of ['Sales Manager', 'Content Editor', 'Quality Officer']) {
    const call = await staff(role);
    for (const [m, url] of [['POST', '/api/admin/jobs'], ['PUT', '/api/admin/jobs/x'], ['DELETE', '/api/admin/jobs/x'], ['PATCH', '/api/admin/applications/x'], ['DELETE', '/api/admin/applications/x'], ['GET', '/api/admin/applications/x/cv']] as const) {
      assert.equal((await call(m, url, {})).statusCode, 403, `${role} ${m} ${url}`);
    }
  }
  const hr = await staff('HR Manager');
  assert.equal((await hr('GET', '/api/admin/bootstrap')).json().orders.length, 0);
  assert.equal((await hr('PUT', '/api/admin/settings', db.settings())).statusCode, 403);
  const j = (await hr('POST', '/api/admin/jobs', job())).json();
  await apply(j.id);
  const [a] = (await hr('GET', '/api/admin/bootstrap')).json().applications;
  const r = await hr('PATCH', `/api/admin/applications/${a.id}`, { status: 'Shortlisted', notes: 'Call Sunday' });
  assert.deepEqual([r.json().status, r.json().notes], ['Shortlisted', 'Call Sunday']);
  assert.equal((await hr('PATCH', `/api/admin/applications/${a.id}`, { status: 'Married' })).statusCode, 400);
});

test('bag artwork: old databases are updated, admin edits are kept, new bags arrive as drafts', async () => {
  // Make the database look like it did before the bags existed.
  db.docs.save('product', { ...db.docs.need('product', 'broiler-starter'), code: 'FF-BS 101', stage: 'Day 1 – 10', image: undefined });
  db.docs.save('product', { ...db.docs.need('product', 'layer-grower'), code: 'MY-OWN', name: 'Edited by admin', image: undefined });
  for (const id of ['layer-starter', 'layer-2-mash', 'sonali-starter']) db.docs.remove('product', id);
  db.kv.set('upgrades', ['careers-page']);
  await buildApp({ ...loadConfig({}), dataDir: dir, webDir: web }, db, { rateLimit: false });
  const p = (id: string) => db.docs.need('product', id);
  assert.deepEqual([p('broiler-starter').code, p('broiler-starter').stage, p('broiler-starter').image], ['101C', 'Day 1 – 13', '/assets/products/101c.webp']);
  assert.deepEqual([p('broiler-starter').packs.length, p('broiler-starter').packs[0].price > 0], [2, true], 'prices are kept');
  assert.deepEqual([p('layer-grower').code, p('layer-grower').name, p('layer-grower').image], ['MY-OWN', 'Edited by admin', '/assets/products/202c.webp']);
  assert.deepEqual(['layer-starter', 'layer-2-mash', 'sonali-starter'].map(id => p(id).status), ['Draft', 'Draft', 'Draft']);
  const order = db.docs.list('product').map(x => x.id);
  assert.equal(order.indexOf('layer-starter'), order.indexOf('broiler-finisher') + 1);
  assert.equal(db.docs.list('media').filter(m => m.url.startsWith('/assets/products/')).length, 8);
  const site = (await ctx.app.inject('/api/site')).json();
  assert.ok(!site.products.some((x: { id: string }) => x.id === 'layer-starter'), 'drafts are not public');
});

test('a draft may wait for its price; publishing needs one', async () => {
  const call = await staff('Quality Officer');
  const { id: _, ...draft } = db.docs.need('product', 'layer-starter');
  assert.equal((await call('PUT', '/api/admin/products/layer-starter', draft)).statusCode, 200);
  assert.match((await call('PATCH', '/api/admin/products/layer-starter', { status: 'Published' })).body, /Set a price/);
  assert.equal((await call('PUT', '/api/admin/products/layer-starter', { ...draft, status: 'Published' })).statusCode, 400);
  const priced = { ...draft, packs: [{ size: '50 kg', price: 3300 }] };
  assert.equal((await call('PUT', '/api/admin/products/layer-starter', priced)).statusCode, 200);
  assert.equal((await call('PATCH', '/api/admin/products/layer-starter', { status: 'Published' })).statusCode, 200);
});

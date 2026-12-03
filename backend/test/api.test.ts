import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { buildApp, type App } from '../src/app.ts';
import { hashPassword, type User } from '../src/auth.ts';
import { loadConfig } from '../src/config.ts';
import { openDb, type Db } from '../src/db.ts';
import { seedIfEmpty } from '../src/seed/index.ts';

const dir = mkdtempSync(join(tmpdir(), 'ffil-'));
const web = join(dir, 'web');
mkdirSync(join(web, 'assets'), { recursive: true });
writeFileSync(join(web, 'index.html'), '<html><head><title>x</title><meta name="description" content="y" /></head><body><div id="root"></div></body></html>');
const hash = await hashPassword('correct-horse');
let db: Db;
let ctx: App;
let mails: { to: string; subject: string; text: string }[];

async function start(opts: { rateLimit?: boolean; mail?: boolean } = {}) {
  db = openDb(':memory:');
  seedIfEmpty(db);
  mails = [];
  const config = { ...loadConfig({ SITE_URL: 'https://ffil.test' }), dataDir: dir, webDir: web };
  const mailer = { enabled: opts.mail ?? true, send: async (to: string, subject: string, text: string) => { if (opts.mail === false) return false; mails.push({ to, subject, text }); return true; } };
  ctx = await buildApp(config, db, { mailer, rateLimit: opts.rateLimit ?? false });
}
beforeEach(() => start());
after(() => rmSync(dir, { recursive: true, force: true }));

const addUser = (role: string, email = role.toLowerCase().replace(' ', '.') + '@ffil.test') =>
  db.run("INSERT INTO users (id, name, email, role, password, status, created_at) VALUES (?, ?, ?, ?, ?, 'Active', 1)", 'U-' + email, role, email, role, hash);
async function login(role: string) {
  const email = role.toLowerCase().replace(' ', '.') + '@ffil.test';
  if (!db.get('SELECT 1 FROM users WHERE email = ?', email)) addUser(role);
  const r = await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'correct-horse' } });
  assert.equal(r.statusCode, 200, r.body);
  const cookie = r.cookies[0].name + '=' + r.cookies[0].value;
  return (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, payload, headers: { cookie } });
}
const order = (extra: object = {}) => ({
  requestId: 'req-' + Math.random().toString(36).slice(2) + 'xx', name: 'Rahim', phone: '01712345678', business: '', district: 'Dhaka', address: 'Road 5, Mirpur', type: 'Farmer', pay: 'Cash on Delivery', note: '',
  items: [{ id: 'broiler-starter', pack: '25 kg', qty: 2 }], ...extra,
});
const post = (url: string, payload: object) => ctx.app.inject({ method: 'POST', url, payload });

test('public data holds no private or unpublished content', async () => {
  db.docs.save('product', { ...db.docs.need('product', 'calf-starter'), status: 'Draft' });
  db.docs.save('category', { ...db.docs.need('category', 'fish'), status: 'Hidden' });
  db.docs.save('news', { ...db.docs.need('news', 'lab-upgrade'), status: 'Draft' });
  db.docs.save('page', { ...db.docs.need('page', 'about'), status: 'Draft' });
  const d = (await ctx.app.inject('/api/site')).json();
  assert.equal(d.products.length, 13 - 1 - 4);
  assert.ok(d.products.every((p: { stock: number }) => p.stock === 0));
  assert.deepEqual(d.categories.map((c: { id: string }) => c.id), ['poultry', 'cattle']);
  assert.ok(!d.news.some((n: { id: string }) => n.id === 'lab-upgrade'));
  assert.ok(!d.pages.some((p: { id: string }) => p.id === 'about'));
  assert.equal(d.settings.notify, undefined);
  for (const k of ['orders', 'users', 'enquiries', 'dealers', 'media']) assert.equal(d[k], undefined);
});

test('orders: the server sets prices, fee and total', async () => {
  const r = await post('/api/orders', { ...order(), total: 1, items: [{ id: 'broiler-starter', pack: '25 kg', qty: 2, price: 1 }] });
  assert.equal(r.statusCode, 201, r.body);
  const price = db.docs.need('product', 'broiler-starter').packs[0].price;
  assert.equal(r.json().sub, price * 2);
  assert.equal(r.json().fee, 600);
  assert.equal(r.json().total, price * 2 + 600);
  assert.match(r.json().no, /^FF-\d{8}$/);
  assert.equal(mails[0].to, 'fosterfeed26.bd@gmail.com');
  const big = await post('/api/orders', order({ items: [{ id: 'broiler-starter', pack: '50 kg', qty: 50 }] }));
  assert.equal(big.json().fee, 0);
});

test('orders: the same checkout sent twice is one order', async () => {
  const o = order();
  const a = await post('/api/orders', o);
  const b = await post('/api/orders', o);
  assert.equal(b.statusCode, 200);
  assert.equal(a.json().no, b.json().no);
  assert.equal(db.orders.list().length, 1);
  assert.equal(mails.length, 1);
});

test('orders: bad requests are refused', async () => {
  const bad = async (extra: object, code = 400) => assert.equal((await post('/api/orders', order(extra))).statusCode, code, JSON.stringify(extra));
  await bad({ items: [] });
  await bad({ items: [{ id: 'broiler-starter', pack: '25 kg', qty: -1 }] });
  await bad({ items: [{ id: 'broiler-starter', pack: '25 kg', qty: 1.5 }] });
  await bad({ items: [{ id: 'nope', pack: '25 kg', qty: 1 }] }, 409);
  await bad({ items: [{ id: 'broiler-starter', pack: '9 kg', qty: 1 }] }, 409);
  await bad({ items: [1, 2].map(() => ({ id: 'broiler-starter', pack: '25 kg', qty: 600 })) });
  await bad({ phone: '123' });
  await bad({ district: 'Atlantis' });
  await bad({ pay: 'Free' });
  await bad({ website: 'http://spam' });
  const s = db.settings();
  db.kv.set('settings', { ...s, order: { ...s.order, cod: false } });
  await bad({});
  db.kv.set('settings', { ...s, order: { ...s.order, enabled: false } });
  await bad({}, 409);
  assert.equal(db.orders.list().length, 0);
});

test('enquiries are stored and alert the right person', async () => {
  const e = { type: 'Dealership', name: 'Anwar', phone: '01711238900', email: 'a@b.com', subject: 'Dealer', message: 'Hello there friend' };
  assert.equal((await post('/api/enquiries', e)).statusCode, 201);
  assert.match(mails[0].subject, /^Dealer application/);
  assert.equal((await post('/api/enquiries', { ...e, email: 'bad' })).statusCode, 400);
  assert.equal((await post('/api/enquiries', { ...e, type: 'Hack' })).statusCode, 400);
  assert.equal(db.docs.list('enquiry').length, 1);
});

test('signing in, staying in, and signing out', async () => {
  assert.equal((await ctx.app.inject('/api/admin/bootstrap')).statusCode, 401);
  addUser('Super Admin');
  const bad = await post('/api/auth/login', { email: 'super.admin@ffil.test', password: 'wrong-password' });
  assert.equal(bad.statusCode, 401);
  const nobody = await post('/api/auth/login', { email: 'nobody@ffil.test', password: 'wrong-password' });
  assert.equal(nobody.body, bad.body);
  const call = await login('Super Admin');
  const boot = await call('GET', '/api/admin/bootstrap');
  assert.equal(boot.statusCode, 200);
  assert.ok(!boot.body.includes(hash));
  const r = await post('/api/auth/login', { email: 'super.admin@ffil.test', password: 'correct-horse' });
  assert.ok(r.cookies[0].httpOnly && r.cookies[0].sameSite === 'Lax');
  assert.ok(!db.get('SELECT 1 FROM sessions WHERE token = ?', r.cookies[0].value), 'raw token must not be stored');
  await call('POST', '/api/auth/logout');
  assert.equal((await call('GET', '/api/admin/bootstrap')).statusCode, 401);
  db.run('UPDATE sessions SET expires_at = 1');
  assert.equal((await ctx.app.inject({ url: '/api/admin/bootstrap', headers: { cookie: `ffil_session=${r.cookies[0].value}` } })).statusCode, 401);
});

test('an account locks after repeated failures', async () => {
  addUser('Super Admin');
  for (let i = 0; i < 8; i++) await post('/api/auth/login', { email: 'super.admin@ffil.test', password: 'wrong-password' });
  assert.equal((await post('/api/auth/login', { email: 'SUPER.admin@ffil.test', password: 'correct-horse' })).statusCode, 429);
});

test('roles are enforced on every staff route', async () => {
  const routes: [string, 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', string][] = [
    ['orders', 'PATCH', '/api/admin/orders/x'], ['dealers', 'PATCH', '/api/admin/dealers/x'], ['dealers', 'POST', '/api/admin/enquiries/x/dealer'],
    ['catalogue', 'POST', '/api/admin/products'], ['catalogue', 'PUT', '/api/admin/products/x'], ['catalogue', 'PATCH', '/api/admin/products/x'], ['catalogue', 'DELETE', '/api/admin/products/x'],
    ['catalogue', 'PATCH', '/api/admin/categories/x'], ['catalogue', 'DELETE', '/api/admin/categories/x'],
    ['content', 'POST', '/api/admin/news'], ['content', 'PUT', '/api/admin/news/x'], ['content', 'DELETE', '/api/admin/news/x'],
    ['content', 'POST', '/api/admin/pages'], ['content', 'PATCH', '/api/admin/pages/x'], ['content', 'DELETE', '/api/admin/pages/x'], ['content', 'POST', '/api/admin/pages/x/duplicate'], ['content', 'PUT', '/api/admin/menu'],
    ['enquiries', 'PATCH', '/api/admin/enquiries/x'], ['enquiries', 'POST', '/api/admin/enquiries/x/reply'], ['enquiries', 'DELETE', '/api/admin/enquiries/x'],
    ['system', 'POST', '/api/admin/users'], ['system', 'PATCH', '/api/admin/users/x'], ['system', 'DELETE', '/api/admin/users/x'], ['system', 'POST', '/api/admin/users/x/invite'], ['system', 'PUT', '/api/admin/settings'], ['system', 'POST', '/api/admin/import'],
  ];
  const { AREAS } = await import('../src/auth.ts');
  for (const [m, url] of routes.map(r => [r[1], r[2]] as const)) assert.equal((await ctx.app.inject({ method: m, url, payload: {} })).statusCode, 401, `${m} ${url} signed out`);
  for (const role of Object.keys(AREAS) as (keyof typeof AREAS)[]) {
    const call = await login(role);
    for (const [area, m, url] of routes) {
      const code = (await call(m, url, {})).statusCode;
      assert.equal(code === 403, !AREAS[role].includes(area as never), `${role} ${m} ${url} -> ${code}`);
      assert.ok(code < 500, `${role} ${m} ${url} -> ${code}`);
    }
  }
  const q = (await (await login('Quality Officer'))('GET', '/api/admin/bootstrap')).json();
  assert.deepEqual([q.orders, q.dealers, q.enquiries, q.users], [[], [], [], []]);
});

test('requests from other websites are blocked', async () => {
  const r = await ctx.app.inject({ method: 'POST', url: '/api/orders', payload: order(), headers: { origin: 'https://evil.test', host: 'ffil.test' } });
  assert.equal(r.statusCode, 403);
  const own = await ctx.app.inject({ method: 'POST', url: '/api/orders', payload: order(), headers: { origin: 'https://ffil.test', host: 'ffil.test' } });
  assert.equal(own.statusCode, 201);
});

test('forms are rate limited', async () => {
  await start({ rateLimit: true });
  let last = 0;
  for (let i = 0; i < 16; i++) last = (await post('/api/enquiries', {})).statusCode;
  assert.equal(last, 429);
});

test('order status changes are logged with the person', async () => {
  const no = (await post('/api/orders', order())).json().no;
  const call = await login('Sales Manager');
  const r = await call('PATCH', `/api/admin/orders/${no}`, { status: 'Confirmed' });
  assert.equal(r.json().status, 'Confirmed');
  assert.match(r.json().log[0].s, /Confirmed by Sales Manager/);
  assert.equal((await call('PATCH', `/api/admin/orders/${no}`, { status: 'Eaten' })).statusCode, 400);
});

test('products: create, edit, low-stock alert, category rules', async () => {
  const call = await login('Quality Officer');
  const { id: _, ...base } = db.docs.need('product', 'broiler-starter');
  const a = await call('POST', '/api/admin/products', { ...base, name: 'Duck Feed' });
  const b = await call('POST', '/api/admin/products', { ...base, name: 'Duck Feed' });
  assert.deepEqual([a.json().id, b.json().id], ['duck-feed', 'duck-feed-2']);
  assert.equal((await call('POST', '/api/admin/products', { ...base, packs: [] })).statusCode, 400);
  assert.equal((await call('POST', '/api/admin/products', { ...base, cat: 'nope' })).statusCode, 400);
  await call('PUT', '/api/admin/products/duck-feed', { ...base, name: 'Duck Feed', stock: 10 });
  await call('PUT', '/api/admin/products/duck-feed', { ...base, name: 'Duck Feed', stock: 9 });
  assert.equal(mails.filter(m => /Low stock/.test(m.subject)).length, 1);
  assert.equal((await call('DELETE', '/api/admin/categories/fish')).statusCode, 409);
  assert.equal((await call('PUT', '/api/admin/products/gone', base)).statusCode, 404);
});

test('pages: two people editing cannot overwrite each other', async () => {
  const call = await login('Content Editor');
  const p = db.docs.need('page', 'about');
  const one = await call('PATCH', '/api/admin/pages/about', { rev: p.rev, title: 'First' });
  assert.equal(one.statusCode, 200);
  assert.equal((await call('PATCH', '/api/admin/pages/about', { rev: p.rev, title: 'Second' })).statusCode, 409);
  assert.equal(db.docs.need('page', 'about').title, 'First');
});

test('pages: create, duplicate, protect system pages, clean the menu', async () => {
  const call = await login('Content Editor');
  const made = (await call('POST', '/api/admin/pages', { title: 'Dealer Programme', slug: '/Dealer Programme', sections: [] })).json();
  assert.equal(made.slug, '/dealer-programme');
  for (const slug of ['/about', '/admin', '/', '/api']) assert.equal((await call('POST', '/api/admin/pages', { title: 'x', slug, sections: [] })).statusCode, 409, slug);
  const copy = (await call('POST', '/api/admin/pages/home/duplicate')).json();
  assert.deepEqual([copy.slug, copy.system, copy.status], ['/home-copy', false, 'Draft']);
  const order = db.docs.list('page').map(p => p.id);
  assert.equal(order.indexOf('home-copy'), order.indexOf('home') + 1);
  assert.equal((await call('DELETE', '/api/admin/pages/home')).statusCode, 400);
  assert.equal((await call('PATCH', '/api/admin/pages/about', { rev: 0, slug: '/x' })).statusCode, 400);
  await call('DELETE', '/api/admin/pages/facilities');
  assert.ok(!db.kv.get<string[]>('menu')!.includes('facilities'));
});

test('replies are emailed, and say so honestly when they are not', async () => {
  await post('/api/enquiries', { type: 'Other', name: 'A', phone: '01711238900', email: 'a@b.com', subject: 'Hi', message: 'Hello there friend' });
  await post('/api/enquiries', { type: 'Other', name: 'B', phone: '01711238900', email: '', subject: 'Hi', message: 'Hello there friend' });
  const [noMail, withMail] = db.docs.list('enquiry');
  const call = await login('Content Editor');
  assert.equal((await call('POST', `/api/admin/enquiries/${withMail.id}/reply`, { text: 'Thanks' })).json().replies[0].sent, true);
  assert.equal((await call('POST', `/api/admin/enquiries/${noMail.id}/reply`, { text: 'Thanks' })).json().replies[0].sent, false);
  assert.equal(mails.at(-1)!.to, 'a@b.com');
});

test('inviting staff and setting a password', async () => {
  await start({ mail: false });
  const call = await login('Super Admin');
  const r = (await call('POST', '/api/admin/users', { name: 'Nadia', email: 'nadia@ffil.test', role: 'Content Editor' })).json();
  assert.equal(r.sent, false);
  const token = new URL(r.link).searchParams.get('token')!;
  assert.equal((await post('/api/auth/set-password', { token, password: 'short' })).statusCode, 400);
  assert.equal((await post('/api/auth/set-password', { token, password: 'a-long-password' })).statusCode, 200);
  assert.equal((await post('/api/auth/set-password', { token, password: 'a-long-password' })).statusCode, 400, 'link works once');
  assert.equal((await post('/api/auth/login', { email: 'nadia@ffil.test', password: 'a-long-password' })).statusCode, 200);
  assert.equal((await call('POST', '/api/admin/users', { name: 'N', email: 'NADIA@ffil.test', role: 'Content Editor' })).statusCode, 409);
});

test('forgotten password tells strangers nothing and signs out old sessions', async () => {
  const call = await login('Content Editor');
  const a = await post('/api/auth/forgot', { email: 'content.editor@ffil.test' });
  const b = await post('/api/auth/forgot', { email: 'nobody@ffil.test' });
  assert.equal(a.body, b.body);
  assert.equal(mails.length, 1);
  const token = /token=(\S+)/.exec(mails[0].text)![1];
  assert.equal((await post('/api/auth/set-password', { token, password: 'a-new-password' })).statusCode, 200);
  assert.equal((await call('GET', '/api/admin/bootstrap')).statusCode, 401);
});

test('the last Super Admin cannot be lost', async () => {
  const call = await login('Super Admin');
  const me = db.get<User>("SELECT * FROM users WHERE role = 'Super Admin'")!;
  assert.equal((await call('DELETE', `/api/admin/users/${me.id}`)).statusCode, 400);
  assert.equal((await call('PATCH', `/api/admin/users/${me.id}`, { role: 'Sales Manager' })).statusCode, 400);
  addUser('Sales Manager');
  const s = db.get<User>("SELECT * FROM users WHERE role = 'Sales Manager'")!;
  const sales = await login('Sales Manager');
  assert.equal((await call('DELETE', `/api/admin/users/${s.id}`)).statusCode, 200);
  assert.equal((await sales('GET', '/api/admin/bootstrap')).statusCode, 401, 'removed staff are signed out at once');
});

async function upload(role: string, name: string, body: Buffer) {
  addUser(role);
  const l = await post('/api/auth/login', { email: role.toLowerCase().replace(' ', '.') + '@ffil.test', password: 'correct-horse' });
  const b = 'XX';
  const payload = Buffer.concat([Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: image/png\r\n\r\n`), body, Buffer.from(`\r\n--${b}--\r\n`)]);
  return ctx.app.inject({ method: 'POST', url: '/api/admin/media', payload, headers: { cookie: 'ffil_session=' + l.cookies[0].value, 'content-type': `multipart/form-data; boundary=${b}` } });
}
test('uploads: real images only, safe names, served with a sandbox', async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50)]);
  const r = await upload('Content Editor', '../../evil.html', png);
  assert.equal(r.statusCode, 201, r.body);
  assert.match(r.json().url, /^\/uploads\/[a-f0-9]{24}\.png$/);
  const got = await ctx.app.inject(r.json().url);
  assert.equal(got.statusCode, 200);
  assert.equal(got.headers['content-type'], 'image/png');
  assert.match(String(got.headers['content-security-policy']), /sandbox/);
  const call = await login('Content Editor');
  await call('DELETE', `/api/admin/media/${r.json().id}`);
  assert.equal(readdirSync(join(dir, 'uploads')).length, 0);
});
test('uploads: scripts disguised as images are refused', async () => {
  for (const body of ['<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>', '<html><script>1</script>', 'MZ\x90']) {
    db.run('DELETE FROM users');
    assert.equal((await upload('Content Editor', 'a.png', Buffer.from(body))).statusCode, 400);
  }
  assert.equal((await ctx.app.inject('/uploads/../ffil.db')).statusCode, 404);
  assert.equal((await ctx.app.inject('/uploads/%2e%2e/ffil.db')).statusCode, 404);
});

test('website: live titles, 404s, sitemap, and content cannot break out of the data tag', async () => {
  db.docs.save('product', { ...db.docs.need('product', 'broiler-starter'), name: 'Starter "A" </script><script>alert(1)</script>' });
  const r = await ctx.app.inject('/products/broiler-starter');
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.includes('&lt;/script&gt;'));
  assert.ok(!r.body.includes('<script>alert'));
  const data = /<script id="ffil-data" type="application\/json">(.*?)<\/script>/s.exec(r.body)![1];
  assert.ok(JSON.parse(data).products[0].name.includes('</script>'));
  assert.match(r.body, /<link rel="canonical" href="https:\/\/ffil.test\/products\/broiler-starter"/);
  assert.equal((await ctx.app.inject('/nope')).statusCode, 404);
  assert.equal((await ctx.app.inject('/products/nope')).statusCode, 404);
  assert.equal((await ctx.app.inject('/wp-login.php')).statusCode, 404);
  assert.equal((await ctx.app.inject('/api/nope')).json().error, 'Not found');
  assert.match((await ctx.app.inject('/admin/orders')).body, /noindex/);
  const before = (await ctx.app.inject('/sitemap.xml')).body;
  db.docs.save('news', { ...db.docs.need('news', 'lab-upgrade'), status: 'Draft' });
  assert.ok(before.includes('/news/lab-upgrade') && !(await ctx.app.inject('/sitemap.xml')).body.includes('/news/lab-upgrade'));
  assert.equal((await ctx.app.inject('/%E0%A4%A')).statusCode, 400);
  const csp = String(r.headers['content-security-policy']);
  assert.match(csp, /script-src 'self'(;|$)/);
});

test('content restore replaces content, keeps orders, and refuses broken files', async () => {
  await post('/api/orders', order());
  const call = await login('Super Admin');
  const b = (await call('GET', '/api/admin/bootstrap')).json();
  b.products[0].name = 'Restored';
  assert.equal((await call('POST', '/api/admin/import', b)).statusCode, 200);
  assert.equal(db.docs.need('product', 'broiler-starter').name, 'Restored');
  assert.equal(db.orders.list().length, 1);
  assert.equal((await call('POST', '/api/admin/import', { ...b, pages: [] })).statusCode, 400);
  assert.equal(db.docs.list('page').length, 13);
});

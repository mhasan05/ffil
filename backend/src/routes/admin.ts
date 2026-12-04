/** Staff routes. Every one names the area a role needs. */
import { z } from 'zod';
import type { App } from '../app.ts';
import { AREAS, guard, type User } from '../auth.ts';
import { HttpError } from '../errors.ts';
import { ORDER_STATUSES, ROLES, articleFields, articleSchema, categoryFields, categorySchema, newPage, pagePatch, pageSchema, productFields, productSchema, settingsSchema, type Page, type Product } from '../types.ts';
import { digits, slugify, today, uid, uniqueId } from '../util.ts';

type P = { Params: { id: string } };
const RESERVED = ['/admin', '/api', '/uploads', '/assets', '/404', '/order', '/products', '/news', '/careers'];

export function adminRoutes({ app, db, auth, config, mailer }: App) {
  const { docs } = db;

  const lastSeen = (t: number | null) => {
    if (!t) return '—';
    const min = Math.floor((Date.now() - t) / 60_000);
    return min < 3 ? 'Online now' : min < 60 ? `${min} minutes ago` : min < 1440 ? `${Math.floor(min / 60)} hours ago` : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(t);
  };
  const users = () => db.all<User>('SELECT * FROM users ORDER BY created_at').map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, last: lastSeen(u.last_seen) }));

  /** Everything this person's role may see, loaded once and refreshed by the admin screens. */
  app.get('/api/admin/bootstrap', { preHandler: guard() }, async (req, reply) => {
    const me = req.user!;
    const areas = AREAS[me.role];
    reply.header('cache-control', 'no-store');
    return {
      siteUrl: config.siteUrl, mailEnabled: mailer.enabled,
      me: { id: me.id, name: me.name, email: me.email, role: me.role, areas },
      products: docs.list('product'), categories: docs.list('category'), news: docs.list('news'), pages: docs.list('page'), media: docs.list('media'),
      menu: db.kv.get('menu') ?? [], settings: db.settings(),
      orders: areas.includes('orders') ? db.orders.list() : [],
      dealers: areas.includes('dealers') ? docs.list('dealer') : [],
      enquiries: areas.includes('enquiries') ? docs.list('enquiry') : [],
      users: areas.includes('system') ? users() : [],
      jobs: areas.includes('careers') ? docs.list('job') : [],
      applications: areas.includes('careers') ? docs.list('application') : [],
    };
  });

  /* ---------- orders & dealers ---------- */
  app.patch<{ Params: { no: string } }>('/api/admin/orders/:no', { preHandler: guard('orders') }, async req => {
    const { status } = z.object({ status: z.enum(ORDER_STATUSES) }).parse(req.body);
    const o = db.orders.find(req.params.no);
    if (!o) throw new HttpError(404, 'This order no longer exists');
    if (o.status !== status) db.orders.setStatus(o.no, status, `Status changed to ${status} by ${req.user!.name}`, today());
    return db.orders.find(o.no);
  });
  app.patch<P>('/api/admin/dealers/:id', { preHandler: guard('dealers') }, async req => {
    const { status } = z.object({ status: z.enum(['Pending', 'Approved', 'Rejected']) }).parse(req.body);
    return docs.save('dealer', { ...docs.need('dealer', req.params.id), status });
  });

  /* ---------- products & categories ---------- */
  const checkCategory = (id: string) => { if (!docs.find('category', id)) throw new HttpError(400, 'Choose a category'); };
  /** A draft may wait for its prices; a published product may not. */
  const checkPrices = (p: Pick<Product, 'status' | 'packs'>) => { if (p.status === 'Published' && p.packs.some(k => k.price < 1)) throw new HttpError(400, 'Set a price for every pack before publishing'); };
  function lowStockAlert(before: Product | undefined, after: Product) {
    const { notify } = db.settings();
    if (notify.lowStock && after.stock < notify.lowStockAt && (before?.stock ?? Infinity) >= notify.lowStockAt) {
      void mailer.send(notify.email, `Low stock: ${after.name}`, `${after.name} has ${after.stock} bags left.\n\n${config.siteUrl}/admin/products/${after.id}`);
    }
  }
  app.post('/api/admin/products', { preHandler: guard('catalogue') }, async (req, reply) => {
    const p = productFields.parse(req.body);
    checkCategory(p.cat);
    checkPrices(p);
    reply.code(201);
    return docs.insert('product', { ...p, id: uniqueId(slugify(p.name), docs.ids('product')) });
  });
  app.put<P>('/api/admin/products/:id', { preHandler: guard('catalogue') }, async req => {
    const p = productFields.parse(req.body);
    checkCategory(p.cat);
    checkPrices(p);
    const before = docs.need('product', req.params.id);
    const after = docs.save('product', { ...p, id: before.id });
    lowStockAlert(before, after);
    return after;
  });
  app.patch<P>('/api/admin/products/:id', { preHandler: guard('catalogue') }, async req => {
    const patch = productFields.pick({ status: true, featured: true, stock: true }).partial().parse(req.body);
    const before = docs.need('product', req.params.id);
    checkPrices({ ...before, ...patch });
    const after = docs.save('product', { ...before, ...patch });
    lowStockAlert(before, after);
    return after;
  });
  app.delete<P>('/api/admin/products/:id', { preHandler: guard('catalogue') }, async req => { docs.remove('product', req.params.id); return { ok: true }; });

  app.post('/api/admin/categories', { preHandler: guard('catalogue') }, async (_req, reply) => {
    reply.code(201);
    return docs.insert('category', { id: uid('cat-'), name: 'New Category', short: '', desc: '', color: '#27277F', img: '', status: 'Hidden' }, 'last');
  });
  app.patch<P>('/api/admin/categories/:id', { preHandler: guard('catalogue') }, async req =>
    docs.save('category', { ...docs.need('category', req.params.id), ...categoryFields.partial().parse(req.body) }));
  app.delete<P>('/api/admin/categories/:id', { preHandler: guard('catalogue') }, async req => {
    if (docs.list('product').some(p => p.cat === req.params.id)) throw new HttpError(409, 'Move or delete its products first');
    docs.remove('category', req.params.id);
    return { ok: true };
  });

  /* ---------- news ---------- */
  app.post('/api/admin/news', { preHandler: guard('content') }, async (req, reply) => {
    const a = articleFields.parse(req.body);
    reply.code(201);
    return docs.insert('news', { ...a, id: uniqueId(slugify(a.title).slice(0, 60), docs.ids('news')) });
  });
  app.put<P>('/api/admin/news/:id', { preHandler: guard('content') }, async req => docs.save('news', { ...articleFields.parse(req.body), id: req.params.id }));
  app.delete<P>('/api/admin/news/:id', { preHandler: guard('content') }, async req => { docs.remove('news', req.params.id); return { ok: true }; });

  /* ---------- enquiries ---------- */
  app.patch<P>('/api/admin/enquiries/:id', { preHandler: guard('enquiries') }, async req => {
    const { status } = z.object({ status: z.enum(['New', 'Replied', 'Closed']) }).parse(req.body);
    return docs.save('enquiry', { ...docs.need('enquiry', req.params.id), status });
  });
  app.post<P>('/api/admin/enquiries/:id/reply', { preHandler: guard('enquiries') }, async req => {
    const { text } = z.object({ text: z.string().trim().min(1, 'Write a reply first').max(5000) }).parse(req.body);
    const e = docs.need('enquiry', req.params.id);
    const { company } = db.settings();
    const sent = e.email ? await mailer.send(e.email, 'Re: ' + e.subject, `${text}\n\n${company.name}\n${company.phone}`, company.email) : false;
    const now = docs.need('enquiry', e.id); // may have changed while the email was being sent
    return docs.save('enquiry', { ...now, status: 'Replied', replies: [...(now.replies ?? []), { t: text, d: today(), sent }] });
  });
  app.delete<P>('/api/admin/enquiries/:id', { preHandler: guard('enquiries') }, async req => { docs.remove('enquiry', req.params.id); return { ok: true }; });
  app.post<P>('/api/admin/enquiries/:id/dealer', { preHandler: guard('dealers') }, async (req, reply) => {
    const e = docs.need('enquiry', req.params.id);
    if (docs.list('dealer').some(d => d.status === 'Pending' && digits(d.phone) === digits(e.phone))) throw new HttpError(409, 'This applicant is already in dealer applications');
    reply.code(201);
    return docs.insert('dealer', { id: uid('D'), biz: e.name, name: e.name, district: '—', phone: e.phone, volume: '—', status: 'Pending', date: today() });
  });

  /* ---------- pages & menu ---------- */
  const checkSlug = (slug: string, id?: string) => {
    if (slug === '/' || RESERVED.includes(slug) || docs.list('page').some(p => p.id !== id && p.slug === slug)) throw new HttpError(409, 'That URL is already used');
  };
  app.post('/api/admin/pages', { preHandler: guard('content') }, async (req, reply) => {
    const p = newPage.parse(req.body);
    const slug = '/' + slugify(p.slug);
    checkSlug(slug);
    reply.code(201);
    return docs.insert('page', { id: uniqueId(slug.slice(1), docs.ids('page')), title: p.title, slug, status: 'Draft', updated: today(), seoTitle: `${p.title} | ${db.settings().company.name.replace(/\.$/, '')}.`, seoDesc: '', builtIn: false, system: false, sections: p.sections, rev: 0 }, 'last');
  });
  app.patch<P>('/api/admin/pages/:id', { preHandler: guard('content') }, async req => {
    const { rev, ...patch } = pagePatch.parse(req.body);
    const p = docs.need('page', req.params.id);
    if (rev !== p.rev) throw new HttpError(409, 'Someone else changed this page. The latest version has been loaded; please make your change again.');
    if (patch.slug !== undefined && patch.slug !== p.slug) {
      if (p.builtIn) throw new HttpError(400, 'The URL of this page is fixed');
      checkSlug(patch.slug, p.id);
    }
    if (p.system && patch.status === 'Draft') throw new HttpError(400, 'This page cannot be unpublished');
    return docs.save('page', { ...p, ...patch, rev: p.rev + 1, updated: today() });
  });
  app.post<P>('/api/admin/pages/:id/duplicate', { preHandler: guard('content') }, async (req, reply) => {
    const src = docs.need('page', req.params.id);
    const all = docs.list('page');
    const { note: _, ...rest } = src;
    const copy: Page = {
      ...rest, id: uniqueId(src.id + '-copy', all.map(p => p.id)), slug: uniqueId((src.slug === '/' ? '/home' : src.slug) + '-copy', all.map(p => p.slug)),
      title: src.title + ' (copy)', status: 'Draft', builtIn: false, system: false, rev: 0, updated: today(),
    };
    reply.code(201);
    return docs.insert('page', copy, { after: src.id });
  });
  app.delete<P>('/api/admin/pages/:id', { preHandler: guard('content') }, async req => {
    const p = docs.need('page', req.params.id);
    if (p.system) throw new HttpError(400, 'This page cannot be deleted');
    db.tx(() => {
      docs.remove('page', p.id);
      db.kv.set('menu', (db.kv.get<string[]>('menu') ?? []).filter(x => x !== p.id));
    });
    return { ok: true };
  });
  app.put('/api/admin/menu', { preHandler: guard('content') }, async req => {
    const { menu } = z.object({ menu: z.array(z.string().max(80)).max(30) }).parse(req.body);
    const known = new Set(docs.ids('page'));
    const clean = [...new Set(menu)].filter(x => known.has(x));
    db.kv.set('menu', clean);
    return { menu: clean };
  });

  /* ---------- users ---------- */
  const roleSchema = z.enum(ROLES);
  const needUser = (id: string) => { const u = db.get<User>('SELECT * FROM users WHERE id = ?', id); if (!u) throw new HttpError(404, 'This user no longer exists'); return u; };
  const invite = async (u: { id: string; name: string; email: string }) => {
    const link = auth.passwordLink(u.id, 72);
    const sent = await mailer.send(u.email, 'You are invited to the FFIL admin', `Hello ${u.name},\n\nUse this link within 3 days to set your password:\n${link}`);
    return { sent, link: sent ? undefined : link }; // no email server: the admin passes the link on
  };
  const keepOneAdmin = (u: User) => {
    const others = db.get<{ n: number }>("SELECT COUNT(*) n FROM users WHERE role = 'Super Admin' AND status = 'Active' AND id <> ?", u.id)!.n;
    if (u.role === 'Super Admin' && !others) throw new HttpError(409, 'There must be at least one active Super Admin');
  };
  app.post('/api/admin/users', { preHandler: guard('system') }, async (req, reply) => {
    const b = z.object({ name: z.string().trim().min(1).max(120), email: z.email().max(150), role: roleSchema }).parse(req.body);
    if (db.get('SELECT 1 FROM users WHERE email = ?', b.email)) throw new HttpError(409, 'That email already has an account');
    const u = { id: uid('U'), ...b };
    db.run("INSERT INTO users (id, name, email, role, status, created_at) VALUES (?, ?, ?, ?, 'Invited', ?)", u.id, u.name, u.email, u.role, Date.now());
    reply.code(201);
    return { user: users().find(x => x.id === u.id), ...(await invite(u)) };
  });
  app.post<P>('/api/admin/users/:id/invite', { preHandler: guard('system') }, async req => invite(needUser(req.params.id)));
  app.patch<P>('/api/admin/users/:id', { preHandler: guard('system') }, async req => {
    const { role } = z.object({ role: roleSchema }).parse(req.body);
    const u = needUser(req.params.id);
    if (u.id === req.user!.id) throw new HttpError(400, 'You cannot change your own role');
    if (role !== 'Super Admin') keepOneAdmin(u);
    db.run('UPDATE users SET role = ? WHERE id = ?', role, u.id);
    return users().find(x => x.id === u.id);
  });
  app.delete<P>('/api/admin/users/:id', { preHandler: guard('system') }, async req => {
    const u = needUser(req.params.id);
    if (u.id === req.user!.id) throw new HttpError(400, 'You cannot remove yourself');
    keepOneAdmin(u);
    db.run('DELETE FROM users WHERE id = ?', u.id);
    return { ok: true };
  });

  /* ---------- settings & content restore ---------- */
  app.put('/api/admin/settings', { preHandler: guard('system') }, async req => {
    const s = settingsSchema.parse(req.body);
    db.kv.set('settings', s);
    return s;
  });
  /** Replace website content from a backup file. Orders, enquiries, dealers and users are not touched. */
  app.post('/api/admin/import', { preHandler: guard('system'), bodyLimit: 30 * 1024 * 1024 }, async req => {
    const c = z.object({ products: z.array(productSchema).max(2000), categories: z.array(categorySchema).min(1).max(200), news: z.array(articleSchema).max(5000), pages: z.array(pageSchema).max(500), menu: z.array(z.string()).max(30), settings: settingsSchema }).parse(req.body);
    const ids = new Set(c.categories.map(x => x.id));
    if (c.products.some(p => !ids.has(p.cat))) throw new HttpError(400, 'A product in this file has no category');
    c.products.forEach(checkPrices);
    for (const id of ['home', 'products', 'news', 'order', 'not-found']) if (!c.pages.some(p => p.id === id)) throw new HttpError(400, `The "${id}" page is missing from this file`);
    if (new Set(c.pages.map(p => p.slug)).size !== c.pages.length) throw new HttpError(400, 'Two pages in this file use the same URL');
    db.tx(() => {
      const revs = new Map(docs.list('page').map(p => [p.id, p.rev]));
      docs.replaceAll('category', c.categories);
      docs.replaceAll('product', c.products);
      docs.replaceAll('news', c.news);
      docs.replaceAll('page', c.pages.map(p => ({ ...p, rev: (revs.get(p.id) ?? 0) + 1 })));
      db.kv.set('menu', c.menu);
      db.kv.set('settings', c.settings);
    });
    return { ok: true };
  });

}

/** What visitors can use without signing in. */
import type { App } from '../app.ts';
import { HttpError } from '../errors.ts';
import { newEnquiry, newOrder, type Enquiry, type Order } from '../types.ts';
import { sixDigits, today, uid } from '../util.ts';
import type { Db } from '../db.ts';
import { openJobs } from './careers.ts';

/** Everything the public website shows, and nothing else: no drafts, stock levels, staff, customers or alert addresses. */
export function siteData(db: Db, siteUrl: string) {
  const { notify: _, ...settings } = db.settings();
  const categories = db.docs.list('category').filter(c => c.status === 'Active');
  const active = new Set(categories.map(c => c.id));
  return {
    siteUrl,
    categories,
    products: db.docs.list('product').filter(p => p.status === 'Published' && active.has(p.cat)).map(p => ({ ...p, stock: 0 })),
    news: db.docs.list('news').filter(n => n.status === 'Published'),
    jobs: openJobs(db),
    pages: db.docs.list('page').filter(p => p.status === 'Published').map(p => ({ ...p, sections: p.sections.filter(s => s.enabled) })),
    menu: db.kv.get<string[]>('menu') ?? [],
    settings,
  };
}

export function publicRoutes({ app, db, config, mailer }: App) {
  app.get('/api/site', async (_req, reply) => { reply.header('cache-control', 'no-cache'); return siteData(db, config.siteUrl); });

  const formLimit = { config: { rateLimit: { max: 15, timeWindow: '10 minutes' } } };

  app.post('/api/orders', formLimit, async (req, reply) => {
    const o = newOrder.parse(req.body);
    if (o.website) throw new HttpError(400, 'Could not place the order'); // hidden field that only bots fill
    const order = db.tx(() => {
      const before = db.orders.byRequest(o.requestId);
      if (before) return { order: db.orders.find(before)!, fresh: false }; // same checkout sent twice
      const { order: rules, content } = db.settings();
      if (!rules.enabled) throw new HttpError(409, 'Online ordering is closed right now. Please call us to order.');
      const pays = [rules.cod && 'Cash on Delivery', rules.bkash && 'bKash / Nagad', rules.bank && 'Bank Transfer'];
      if (!pays.includes(o.pay)) throw new HttpError(400, 'That payment method is not available');
      if (!content.districts.includes(o.district)) throw new HttpError(400, 'Please select a district');
      const active = new Set(db.docs.list('category').filter(c => c.status === 'Active').map(c => c.id));
      const lines = new Map<string, Order['items'][number]>();
      for (const l of o.items) {
        const p = db.docs.find('product', l.id);
        const pack = p?.packs.find(k => k.size === l.pack);
        if (!p || !pack || p.status !== 'Published' || !active.has(p.cat)) throw new HttpError(409, 'A product in your order is no longer available. Please remove it and try again.');
        const key = l.id + '|' + l.pack;
        const qty = (lines.get(key)?.qty ?? 0) + l.qty;
        if (qty > 999) throw new HttpError(400, 'Please call us for more than 999 bags');
        lines.set(key, { id: p.id, name: p.name, pack: pack.size, qty, price: pack.price }); // price always from the catalogue
      }
      const items = [...lines.values()];
      const sub = items.reduce((a, x) => a + x.qty * x.price, 0);
      const fee = sub >= rules.free ? 0 : rules.fee;
      const date = today();
      let no: string;
      do no = rules.prefix + date.slice(2, 4) + sixDigits(); while (db.orders.find(no));
      const { requestId, website: _, ...who } = o;
      const made: Order = { ...who, no, items, sub, fee, total: sub + fee, status: 'Pending', date, log: [{ s: 'Order placed', t: date }] };
      db.orders.insert(made, requestId);
      return { order: made, fresh: true };
    });
    const { notify } = db.settings();
    if (order.fresh && notify.newOrder) {
      const x = order.order;
      void mailer.send(notify.email, `New order ${x.no}`, `${x.name} (${x.type})\n${x.phone}\n${x.address}, ${x.district}\n\n${x.items.map(i => `${i.qty} × ${i.name} (${i.pack})`).join('\n')}\n\nTotal: ${x.total} BDT\nPayment: ${x.pay}\nNote: ${x.note || '-'}\n\n${config.siteUrl}/admin/orders/${x.no}`);
    }
    reply.code(order.fresh ? 201 : 200);
    return order.order;
  });

  app.post('/api/enquiries', formLimit, async (req, reply) => {
    const { website, ...e } = newEnquiry.parse(req.body);
    if (website) throw new HttpError(400, 'Could not send the message');
    const { content, notify } = db.settings();
    if (!content.inquiryTypes.includes(e.type) && e.type !== 'Product Information') throw new HttpError(400, 'Choose an inquiry type');
    const made: Enquiry = { ...e, id: uid('E'), status: 'New', date: today() };
    db.docs.insert('enquiry', made);
    const dealer = /dealer/i.test(e.type);
    if (dealer ? notify.dealerApp : notify.newEnquiry) {
      void mailer.send(notify.email, `${dealer ? 'Dealer application' : 'Enquiry'}: ${e.subject}`, `${e.name}\n${e.phone}\n${e.email || '-'}\n${e.type}\n\n${e.message}\n\n${config.siteUrl}/admin/enquiries?id=${made.id}`, e.email || undefined);
    }
    reply.code(201);
    return { ok: true };
  });
}

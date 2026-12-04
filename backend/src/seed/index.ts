import { readFileSync } from 'node:fs';
import type { Db } from '../db.ts';
import type { Article, Category, Dealer, Enquiry, Media, Order, Page, Product, Settings } from '../types.ts';
import { today } from '../util.ts';

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8'));

export interface Content { products: Product[]; categories: Category[]; news: Article[]; pages: Page[]; menu: string[]; settings: Settings & { notify: { sms?: boolean } }; media: Media[] }
export const startingContent = () => read<Content>('content');

/** Fill an empty database with the website's starting content. Never touches an existing one. */
export function seedIfEmpty(db: Db) {
  if (db.kv.get('settings')) return false;
  const c = startingContent();
  delete c.settings.notify.sms;
  db.tx(() => {
    db.docs.replaceAll('category', c.categories);
    db.docs.replaceAll('product', c.products);
    db.docs.replaceAll('news', c.news);
    db.docs.replaceAll('page', c.pages.map(p => ({ ...p, rev: 0 })));
    db.docs.replaceAll('media', c.media);
    db.kv.set('menu', c.menu);
    db.kv.set('settings', c.settings);
  });
  return true;
}

/** Sample orders, enquiries and dealers for trying the admin. Not for a live site. */
export function addDemoData(db: Db) {
  const d = read<{ orders: Order[]; enquiries: Enquiry[]; dealers: Dealer[] }>('demo');
  db.tx(() => {
    d.orders.forEach((o, i) => { if (!db.orders.find(o.no)) db.orders.insert(o, null, Date.parse(o.date) - i); });
    const add = <T extends { id: string }>(kind: 'enquiry' | 'dealer', list: T[]) => list.forEach(x => { if (!db.docs.find(kind, x.id)) db.docs.insert(kind, x as never, 'last'); });
    add('enquiry', d.enquiries);
    add('dealer', d.dealers);
  });
}

/** One-time additions for databases made by an earlier version. Each step runs once and is recorded. */
export function upgradeContent(db: Db) {
  if (!db.kv.get('settings')) return;
  const done = new Set(db.kv.get<string[]>('upgrades') ?? []);
  const step = (name: string, fn: () => void) => { if (!done.has(name)) db.tx(() => { fn(); done.add(name); db.kv.set('upgrades', [...done]); }); };
  // Real bag artwork and details. A product is updated only if it still has its original placeholder code,
  // so anything already edited in the admin is left alone apart from getting a picture.
  step('bag-products', () => {
    const bags = read<{ product: Partial<Product> & { id: string; code: string; image: string; name: string }; replaces: string | null; after?: string }[]>('bag-products');
    for (const { product: p, replaces, after } of bags) {
      const now = db.docs.find('product', p.id);
      if (now) {
        if (replaces && now.code === replaces) db.docs.save('product', { ...now, ...p });
        else if (!now.image) db.docs.save('product', { ...now, image: p.image });
      } else if (!replaces && db.docs.find('category', 'poultry')) {
        db.docs.insert('product', p as Product, after && db.docs.find('product', after) ? { after } : 'last');
      }
      if (!db.docs.list('media').some(m => m.url === p.image)) db.docs.insert('media', { id: 'bag-' + p.code.toLowerCase(), name: `${p.code} ${p.name} bag.webp`, url: p.image, size: '' });
    }
  });
  step('careers-page', () => {
    if (!db.docs.find('page', 'careers') && !db.docs.list('page').some(p => p.slug === '/careers')) {
      db.docs.insert('page', { ...read<Page>('careers-page'), updated: today(), rev: 0 }, { after: db.docs.find('page', 'contact') ? 'contact' : db.docs.list('page').at(-1)!.id });
    }
    const s = db.settings();
    if (!s.content.footerLinks2.some(l => l.to === '/careers')) s.content.footerLinks2.splice(Math.max(0, s.content.footerLinks2.length - 1), 0, { label: 'Careers', to: '/careers' });
    db.kv.set('settings', { ...s, notify: { ...s.notify, jobApp: s.notify.jobApp ?? true } });
  });
}

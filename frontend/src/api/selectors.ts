import { useDb } from './store';
import type { Category, Db, Page, Section, SectionType } from './types';

export const activeCategories = (db: Db) => db.categories.filter(c => c.status === 'Active');
export const visibleProducts = (db: Db) => {
  const on = new Set(activeCategories(db).map(c => c.id));
  return db.products.filter(p => p.status === 'Published' && on.has(p.cat));
};
export const publishedNews = (db: Db) => db.news.filter(n => n.status === 'Published').sort((a, b) => b.date.localeCompare(a.date));
export const categoryOf = (db: Db, id: string): Category =>
  db.categories.find(c => c.id === id) ?? { id, name: '—', short: '', desc: '', color: '#65736B', img: '', status: 'Hidden' };
export const tint = (color: string) => `color-mix(in srgb, ${color} 8%, #fff)`;
export const priceFrom = (packs: { price: number }[]) => Math.min(...packs.map(p => p.price));

/** The admin-managed page, plus a lookup for its first visible section of a type. */
export function usePage(id: string): { page?: Page; section: (t: SectionType) => Section | undefined } {
  const page = useDb().pages.find(p => p.id === id);
  return { page, section: t => page?.sections.find(s => s.type === t && s.enabled) };
}

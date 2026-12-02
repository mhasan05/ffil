/** Everything on the public site must come from the admin data. */
import { expect, seed, setData, test } from './helpers';

const NOT_TEXT = /^(bg|style|side|layout|imageStyle|source|limit|perPage|seconds|image\d?|media|url|small|poster|img|file|address|.*Link)$/;

test('every text field of every section reaches the live page', async ({ page }) => {
  test.setTimeout(120_000);
  const db = seed();
  const expected: Record<string, string[]> = {};
  let n = 0;
  for (const p of db.pages) {
    if (p.id === 'order') continue;
    expected[p.slug] = [];
    for (const s of p.sections) for (const [k, v] of Object.entries(s.fields)) {
      const mark = (text: string) => { const m = `zq${++n}z`; expected[p.slug].push(m); return `${text} ${m}`; };
      if (typeof v === 'string') { if (!NOT_TEXT.test(k) && v) s.fields[k] = mark(v); }
      else v.forEach((r, i) => Object.entries(r).forEach(([rk, rv]) => { if (!NOT_TEXT.test(rk) && rv && !(s.type === 'faq' && rk === 'a' && i > 0)) r[rk] = mark(rv); }));
    }
  }
  expect(n).toBeGreaterThan(250);
  await setData(page, db);
  for (const [slug, marks] of Object.entries(expected)) {
    await page.goto(slug === '/404' ? '/does-not-exist' : slug);
    await expect(page.locator('h1')).toBeVisible();
    const text = ((await page.locator('main').textContent()) ?? '').toLowerCase();
    expect(marks.filter(m => !text.includes(m)), slug).toEqual([]);
  }
});

test('hidden sections disappear and order follows the admin', async ({ page }) => {
  const db = seed();
  const about = db.pages.find(p => p.id === 'about')!;
  about.sections.reverse();
  about.sections.find(s => s.type === 'timeline')!.enabled = false;
  await setData(page, db);
  await page.goto('/about');
  await expect(page.locator('main > section').first()).toHaveClass(/cta/);
  await expect(page.locator('main > section').last()).toHaveClass(/page-hero/);
  await expect(page.locator('.timeline')).toHaveCount(0);
});

test('site content, menu and product details come from settings', async ({ page }) => {
  const db = seed();
  const c = db.settings.content;
  Object.assign(c, { brand1: 'BrandOne', headerButton: 'HeadBtn', footerText: 'FootText', footerTitle1: 'ColOne', perks: ['PerkOne'], productNote: 'NoteOne', productCtaTitle: 'ProdCta', categoryCtaTitle: 'CatCta', newsAuthor: 'AuthorOne', inquiryTypes: ['TypeOne'], districts: ['DistrictOne'] });
  c.footerLinks1 = [{ label: 'LinkOne', to: '/terms' }];
  c.legalLinks = [{ label: 'LegalOne', to: '/terms' }];
  db.products[0].shelfLife = 'ShelfOne';
  db.menu = ['contact'];
  db.pages.find(p => p.id === 'contact')!.title = 'MenuOne';
  await setData(page, db);
  const has = async (path: string, ...words: string[]) => { await page.goto(path); for (const w of words) await expect(page.locator('body'), `${path} ${w}`).toContainText(w); };
  await has('/', 'BrandOne', 'HeadBtn', 'FootText', 'ColOne', 'LinkOne', 'LegalOne', 'MenuOne');
  await has('/products/broiler-starter', 'PerkOne', 'NoteOne', 'ProdCta');
  await page.getByRole('tab', { name: 'Specifications' }).click();
  await expect(page.locator('.rows')).toContainText('ShelfOne');
  await has('/products/category/fish', 'CatCta');
  await has('/news/lab-upgrade', 'AuthorOne');
  await has('/contact', 'TypeOne');
});

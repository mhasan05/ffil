import { expect, signIn, test } from './helpers';

const PATHS = [
  '/', '/about', '/products', '/products/category/poultry', '/products/broiler-starter', '/quality-assurance', '/facilities', '/farmer-support',
  '/news', '/news/dealer-meet-2026', '/careers', '/careers/sales-officer', '/contact', '/order', '/privacy-policy', '/terms', '/does-not-exist',
  ...['', '/orders', '/orders/FF-2648210', '/customers', '/dealers', '/products', '/products/broiler-starter', '/categories', '/pages', '/pages/home', '/pages/quality',
    '/news', '/news/lab-upgrade', '/media', '/enquiries', '/careers', '/careers/applications', '/careers/new', '/users', '/settings', '/settings?tab=content', '/settings?tab=order', '/settings?tab=notify', '/settings?tab=data'].map(x => '/admin' + x),
];

for (const width of [320, 375, 768, 1024, 1280, 1440]) {
  test(`no sideways scroll, no errors, one h1 at ${width}px`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height: 800 });
    await signIn(page);
    await page.request.post('/api/admin/jobs', { data: { title: 'Sales Officer', department: 'Sales', location: 'Bogura', type: 'Full-time', vacancies: 2, experience: '2+ years', salary: 'Negotiable', deadline: '', summary: 'Grow our dealer network.', description: ['## Duties', '- Visit dealers'].join('\n\n'), status: 'Published' } });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const path of PATHS) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1:visible'), path).toHaveCount(1);
      if (path.startsWith('/admin/pages/')) for (const b of await page.locator('.secn-head .name').all()) await b.click();
      const bad = await page.evaluate(() => {
        const W = document.documentElement.clientWidth;
        const inScroller = (el: Element) => { for (let e = el.parentElement; e; e = e.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(e).overflowX) && !e.matches('.site')) return true; return false; };
        const out = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > W + 1 || b.left < -1) && !inScroller(e) && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.side'); });
        return (document.documentElement.scrollWidth > W ? ['page scrolls'] : []).concat(out.slice(0, 3).map(e => `${e.tagName}.${e.className}`));
      });
      expect(bad, path).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

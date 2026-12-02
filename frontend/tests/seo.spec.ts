import { expect, test } from './helpers';

test('robots, sitemap and share previews without JavaScript', async ({ request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: http://');
  const map = await (await request.get('/sitemap.xml')).text();
  for (const p of ['/about', '/products/broiler-starter', '/news/lab-upgrade', '/products/category/fish']) expect(map).toContain(p + '</loc>');
  expect(map).not.toContain('/admin');
  const html = await (await request.get('/products/broiler-starter')).text();
  expect(html).toContain('property="og:title" content="Broiler Starter');
});

test('canonical and noindex are set in the browser', async ({ page }) => {
  await page.goto('/about');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'http://localhost:4183/about');
  await page.goto('/does-not-exist');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
});

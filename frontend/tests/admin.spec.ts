import { expect, signIn, test } from './helpers';

test('login guard', async ({ page }) => {
  await page.goto('/admin/orders');
  await page.waitForURL('**/admin/login');
  await page.locator('[type=email]').fill('admin@ffil.test');
  await page.locator('[type=password]').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Incorrect email or password')).toBeVisible();
  await page.locator('[type=password]').fill('test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Monthly revenue')).toBeVisible();
});

test.describe('signed in', () => {
  test.beforeEach(({ page }) => signIn(page));

  test('edit a fixed page section, hide it, and see it live', async ({ page }) => {
    await page.goto('/admin/pages/about');
    const card = page.locator('.secn', { hasText: 'Timeline' });
    await card.locator('.name').click();
    await card.getByLabel('Title', { exact: true }).first().fill('Changed milestone');
    await page.locator('h1').click();
    await page.goto('/about');
    await expect(page.locator('.timeline')).toContainText('Changed milestone');
    await page.goto('/admin/pages/about');
    await page.locator('.secn', { hasText: 'Timeline' }).getByText('Visible').click();
    await page.goto('/about');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('.timeline')).toHaveCount(0);
  });

  test('pick a gallery image from the library', async ({ page }) => {
    await page.goto('/admin/pages/facilities');
    const card = page.locator('.secn', { hasText: 'Image gallery' });
    await card.locator('.name').click();
    await card.getByText('Choose from library').first().click();
    await page.locator('.modal .media-grid button', { hasText: 'cattle.jpg' }).click();
    await page.goto('/facilities');
    await expect(page.locator('.gallery img').first()).toHaveAttribute('src', /11357090/);
  });

  test('edit a guide PDF link', async ({ page }) => {
    await page.goto('/admin/pages/farmer-support');
    const card = page.locator('.secn', { hasText: 'Guides & downloads' });
    await card.locator('.name').click();
    await card.getByLabel(/^PDF link/).first().fill('https://example.com/guide.pdf');
    await page.locator('h1').click();
    await page.goto('/farmer-support');
    await expect(page.getByText('Download ↓').locator('xpath=ancestor::a')).toHaveAttribute('href', 'https://example.com/guide.pdf');
  });

  test('site content settings', async ({ page }) => {
    await page.goto('/admin/settings?tab=content');
    await page.getByLabel('Brand line 1').fill('New Brand');
    await page.getByLabel('Label', { exact: true }).first().fill('Start');
    await page.getByLabel('Delivery districts').fill('Dhaka\n\nBogura\n');
    await page.getByText(/^Save settings/).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    await page.goto('/');
    await expect(page.locator('.brand')).toContainText('New Brand');
    await expect(page.locator('.footer')).toContainText('Start');
  });

  test('new page with every section type renders', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('/admin/pages');
    await page.getByText('+ New page').click();
    await page.getByLabel('Page title').fill('Kitchen Sink');
    await page.locator('.choice', { hasText: 'Blank' }).click();
    await page.getByText('Create page', { exact: true }).click();
    await page.waitForURL('**/pages/kitchen-sink');
    await page.getByText('+ Add section').click();
    const count = await page.locator('.modal .choice').count();
    expect(count).toBeGreaterThan(25);
    for (let i = 0; i < count; i++) {
      if (i) await page.getByText('+ Add section').click();
      await page.locator('.modal .choice').nth(i).click();
      await expect(page.locator('.secn')).toHaveCount(i + 1);
    }
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await page.goto('/kitchen-sink');
    await expect(page.locator('main > *').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('product, article, media and settings', async ({ page }) => {
    await page.goto('/admin/products/new');
    await page.getByText('Save product').click();
    expect(await page.locator('.field-err').count()).toBe(2); // name and code; a draft may wait for its price
    await page.getByRole('textbox', { name: /^Product name/ }).fill('Duck Feed');
    await page.getByRole('textbox', { name: /^Product code/ }).fill('FF-D1');
    await page.getByLabel('Price in taka').fill('2500');
    await page.locator('.rail select').selectOption('Published');
    await page.getByText('Save product').click();
    await page.waitForURL('**/admin/products');
    await page.goto('/products/duck-feed');
    await expect(page.locator('.price').first()).toContainText('৳2,500');
    await page.goto('/admin/products?q=duck');
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.locator('.modal .btn-red').click();
    await expect(page.getByText('No products match')).toBeVisible();

    await page.goto('/admin/news/new');
    await page.getByLabel('Article title').fill('Hello News');
    await page.getByLabel('Article body').fill('## Head\n\n<b>x</b> **bold**\n\n- a\n- b');
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await page.waitForURL('**/admin/news');
    await page.goto('/news/hello-news');
    await expect(page.locator('.prose li')).toHaveCount(2);
    await expect(page.locator('.prose')).toContainText('<b>x</b>');

    await page.goto('/admin/media');
    await page.setInputFiles('.file-btn input', 'public/assets/ffil-logo.png');
    await expect(page.getByText('ffil-logo.png uploaded')).toBeVisible();
    await page.goto('/admin/settings?tab=order');
    await page.getByLabel('Accept orders on website').uncheck();
    await page.getByText(/^Save settings/).click();
    await page.goto('/products/broiler-starter');
    await expect(page.getByText('Call to order')).toBeVisible();
  });
});

test('invite staff, set a password, and see only what the role allows', async ({ page, browser }) => {
  await signIn(page);
  await page.goto('/admin/users');
  await page.getByText('+ Invite user').click();
  await page.getByLabel('Full name').fill('Nadia Karim');
  await page.locator('.modal').getByLabel('Email').fill('nadia@ffil.test');
  await page.locator('.modal').getByLabel('Role').selectOption('Content Editor');
  await page.getByText('Send invitation').click();
  const link = await page.getByRole('textbox', { name: 'Password link' }).inputValue();
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await other.getByLabel('New password').fill('a-long-password');
  await other.getByLabel('Repeat password').fill('a-long-password');
  await other.getByText('Save and sign in').click();
  await expect(other.locator('.side')).toContainText('Nadia Karim');
  await expect(other.locator('.side nav')).toContainText('Pages');
  await expect(other.locator('.side nav')).not.toContainText('Orders');
  await other.goto('/admin/orders');
  await expect(other.getByText('Your role does not include this area')).toBeVisible();
  await other.getByText('Sign out').click();
  await expect(other.getByLabel('Password', { exact: true })).toBeVisible();
});

test('being signed out on the server sends you to the sign-in page', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/orders/FF-2648210');
  await page.context().clearCookies();
  await page.getByText('Confirm order').click();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
});

test('two people editing one page: the second is told, not overwritten', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/pages/terms');
  await expect(page.locator('.secn').first()).toBeVisible();
  const boot = await (await page.request.get('/api/admin/bootstrap')).json();
  const terms = boot.pages.find((p: { id: string }) => p.id === 'terms');
  await page.request.patch('/api/admin/pages/terms', { data: { rev: terms.rev, title: 'Changed elsewhere' } });
  await page.getByLabel('Meta title').fill('Mine');
  await page.locator('h1').click();
  await expect(page.getByText('Someone else changed this page')).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true }).first()).toHaveValue('Changed elsewhere');
});

test('quick edits in a row are all kept on a slow connection', async ({ page }) => {
  await signIn(page);
  await page.route('**/api/admin/pages/**', async r => { await new Promise(ok => setTimeout(ok, 600)); await r.continue(); });
  await page.goto('/admin/pages/home');
  await page.locator('.secn', { hasText: 'Statistics' }).locator('.name').click();
  const values = page.getByLabel('Value', { exact: true });
  for (let i = 0; i < 4; i++) await values.nth(i).fill('v' + i);
  await page.locator('h1').click();
  await page.waitForTimeout(3500);
  await page.goto('/');
  for (let i = 0; i < 4; i++) await expect(page.locator('.stats')).toContainText('v' + i);
});

test('upload a video for the slider', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/media');
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(200)]);
  await page.setInputFiles('.file-btn input', { name: 'farm.mp4', mimeType: 'video/mp4', buffer: mp4 });
  await expect(page.getByText('farm.mp4 uploaded')).toBeVisible();
  await page.goto('/admin/pages/home');
  await page.locator('.secn-head .name').first().click();
  await page.getByText('Choose from library').first().click();
  await page.locator('.modal .media-grid button', { hasText: 'farm.mp4' }).click();
  await page.waitForTimeout(500);
  await page.goto('/');
  await expect(page.locator('.hs-media.on source').last()).toHaveAttribute('src', /^\/uploads\/.*\.mp4$/);
});

test('edits made before the server existed can be copied over', async ({ page }) => {
  await signIn(page);
  const boot = await (await page.request.get('/api/admin/bootstrap')).json();
  const { products, categories, news, pages, menu, settings } = boot;
  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  products[0] = { ...products[0], name: 'Browser Edit', image: pixel };
  const old = { v: 2, products, categories, news, menu, pages: pages.map(({ rev: _, ...p }: { rev: number }) => p), settings: { ...settings, notify: { ...settings.notify, sms: true } } };
  await page.addInitScript(json => localStorage.setItem('ffil-db-v2', json), JSON.stringify(old));
  await page.goto('/admin/settings?tab=data');
  await page.getByText('Copy to server').click();
  await page.locator('.modal .btn-red').click();
  await expect(page.getByText('Content restored')).toBeVisible();
  await page.goto('/products/broiler-starter');
  await expect(page.locator('h1')).toHaveText('Browser Edit');
  await expect(page.locator('.shot-main img')).toHaveAttribute('src', /^\/uploads\/.*\.png$/);
});

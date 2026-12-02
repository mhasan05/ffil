import { expect, signIn, test } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('menu, catalogue search and pages', async ({ page }) => {
  await page.goto('/');
  await page.click('.burger');
  await page.locator('.drawer').getByText('Fish Feed').click();
  await page.waitForURL('**/category/fish');
  await expect(page.locator('.drawer.open')).toHaveCount(0);
  await page.goto('/products');
  await page.locator('.search input').pressSequentially('layer', { delay: 5 });
  await expect(page.locator('a.card')).toHaveCount(2);
  await page.fill('.search input', 'zzz');
  await page.getByText('Clear search').click();
  await page.locator('.pager button', { hasText: /^2$/ }).click();
  await expect(page.locator('a.card')).toHaveCount(4);
});

test('order two products', async ({ page }) => {
  await page.goto('/products/broiler-starter');
  await expect(page.getByText('Add to Order')).toHaveCount(0);
  await page.getByRole('button', { name: 'Order Now' }).click();
  await page.getByText('+ Add more products').click();
  await page.locator('a.card').nth(1).click();
  await page.getByRole('button', { name: 'Order Now' }).click();
  await expect(page.locator('.line')).toHaveCount(2);
  await page.getByText('Continue to Delivery').click();
  await page.getByText('Continue to Payment').click();
  await expect(page.locator('.field-err')).toHaveCount(4);
  await page.getByPlaceholder('Your full name').fill('Test Buyer');
  await page.getByPlaceholder('01XXX-XXXXXX').fill('01712345678');
  await page.locator('select').selectOption('Dhaka');
  await page.locator('textarea').fill('Road 5, Mirpur');
  await page.getByText('Continue to Payment').click();
  await page.getByText(/^Place Order/).click();
  await expect(page.getByText('Please accept the terms')).toBeVisible();
  await page.locator('.agree input').check();
  await page.getByText(/^Place Order/).click();
  await expect(page.getByText('Order placed successfully')).toBeVisible();
  const no = await page.locator('.receipt-top strong').innerText();
  await signIn(page);
  await page.goto('/admin/orders/' + no);
  await page.getByText('Confirm order').click();
  await expect(page.locator('.badge', { hasText: 'Confirmed' })).toBeVisible();
});

test('contact form', async ({ page }) => {
  await page.goto('/contact?type=dealership');
  await expect(page.locator('form select')).toHaveValue('Dealership');
  await page.getByText('Send Message').click();
  await expect(page.locator('.field-err')).toHaveCount(4);
  await page.getByPlaceholder('Your full name').fill('New Dealer');
  await page.getByPlaceholder('01XXX-XXXXXX').fill('01799999999');
  await page.getByPlaceholder('What is your enquiry about?').fill('Dealer Q');
  await page.locator('textarea').fill('I would like to be a dealer');
  await page.getByText('Send Message').click();
  await expect(page.getByText('Message sent')).toBeVisible();
});

test.describe('slider', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });
  test('advances, pauses and swipes', async ({ page }) => {
    await page.goto('/');
    const title = page.locator('.hs-copy.on .hs-title');
    await expect(title).toHaveText(/^Building/);
    await expect(title).toHaveText(/^Floating/, { timeout: 12_000 });
    await page.getByLabel('Pause slides').click();
    await page.waitForTimeout(9000);
    await expect(title).toHaveText(/^Floating/);
    await page.getByLabel('Next slide').click();
    await expect(title).toHaveText(/^Balanced/);
  });
});

test('a dropped connection during checkout makes one order, not two', async ({ page }) => {
  await page.goto('/products/broiler-starter');
  await page.getByRole('button', { name: 'Order Now' }).click();
  await page.getByText('Continue to Delivery').click();
  await page.getByPlaceholder('Your full name').fill('Retry Buyer');
  await page.getByPlaceholder('01XXX-XXXXXX').fill('01712345678');
  await page.locator('select').selectOption('Dhaka');
  await page.locator('textarea').fill('Road 5, Mirpur');
  await page.getByText('Continue to Payment').click();
  await page.locator('.agree input').check();
  // The server receives the order but its answer is lost.
  await page.route('**/api/orders', async r => { await r.fetch(); await r.abort(); }, { times: 1 });
  await page.getByText(/^Place Order/).click();
  await expect(page.getByText('No connection to the server')).toBeVisible();
  await page.getByText(/^Place Order/).click();
  await expect(page.getByText('Order placed successfully')).toBeVisible();
  await signIn(page);
  const boot = await (await page.request.get('/api/admin/bootstrap')).json();
  expect(boot.orders.filter((o: { name: string }) => o.name === 'Retry Buyer')).toHaveLength(1);
});

test('a crash shows the recovery screen, not a blank page', async ({ page }) => {
  await page.route('**/api/admin/bootstrap', r => r.fulfill({ json: { me: {} } }));
  await page.addInitScript(() => localStorage.setItem('ffil-staff', '1'));
  await page.goto('/');
  await expect(page.getByText('Something went wrong')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload page' })).toBeVisible();
});

test('no staff data or sample customers reach visitors', async ({ page }) => {
  const bodies: Promise<string>[] = [];
  page.on('response', r => { if (/json|javascript|html/.test(r.headers()['content-type'] ?? '')) bodies.push(r.text().catch(() => '')); });
  await page.goto('/');
  await page.goto('/admin/login');
  const all = (await Promise.all(bodies)).join('');
  expect(all.length).toBeGreaterThan(100_000);
  for (const secret of ['Rahim Uddin', '01711-238900', 'admin@ffil.test', 'lowStockAt":50']) expect(all.includes(secret), secret).toBe(false);
});

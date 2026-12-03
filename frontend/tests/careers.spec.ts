import { expect, signIn, test } from './helpers';

const job = { title: 'Sales Officer', department: 'Sales', location: 'Bogura', type: 'Full-time', vacancies: 2, experience: '2+ years', salary: 'Negotiable', deadline: '', summary: 'Grow our dealer network in the north.', description: '## Responsibilities\n\n- Visit dealers\n- Report weekly', status: 'Published' };
const PDF = { name: 'Rahim CV.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(300)]) };

test('post a position, apply with a CV on the website, review it in the admin', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/careers/new');
  await page.getByLabel('Job title *').fill(job.title);
  await page.getByLabel('Department').fill(job.department);
  await page.getByLabel('Short summary (shown in the list)').fill(job.summary);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Position published')).toBeVisible();
  await page.context().clearCookies();

  const visitor = await page.context().browser()!.newPage({ viewport: { width: 390, height: 844 } });
  await visitor.goto('/');
  await visitor.locator('.footer').getByText('Careers').click();
  await visitor.getByRole('link', { name: /Sales Officer/ }).click();
  await expect(visitor.locator('h1')).toHaveText('Sales Officer');
  await visitor.getByRole('button', { name: 'Submit Application' }).click();
  await expect(visitor.locator('.field-err')).toHaveCount(5);
  await visitor.getByLabel('Full Name *').fill('Rahim Uddin');
  await visitor.getByLabel('Phone Number *').fill('01712345678');
  await visitor.getByLabel('Email Address *').fill('rahim@example.com');
  await visitor.getByLabel('Current Location').fill('Rajshahi');
  await visitor.locator('.cv-drop input').setInputFiles(PDF);
  await expect(visitor.locator('.cv-drop')).toContainText('Rahim CV.pdf');
  await visitor.locator('.agree input').check();
  await visitor.getByRole('button', { name: 'Submit Application' }).click();
  await expect(visitor.getByText('Application sent')).toBeVisible();

  await visitor.goto(visitor.url());
  await visitor.locator('.cv-drop input').setInputFiles(PDF);
  await visitor.getByLabel('Full Name *').fill('Rahim Again');
  await visitor.getByLabel('Phone Number *').fill('01712345678');
  await visitor.getByLabel('Email Address *').fill('rahim@example.com');
  await visitor.locator('.agree input').check();
  await visitor.getByRole('button', { name: 'Submit Application' }).click();
  await expect(visitor.getByText('already applied')).toBeVisible();

  await signIn(page);
  await page.goto('/admin');
  await expect(page.locator('.side nav')).toContainText('Careers');
  await page.goto('/admin/careers/applications');
  await expect(page.locator('.read h2')).toHaveText('Rahim Uddin');
  await expect(page.locator('.read')).toContainText('Rajshahi');
  const download = page.waitForEvent('download');
  await page.getByText('Download CV').click();
  expect((await download).suggestedFilename()).toBe('Rahim CV.pdf');
  await page.getByLabel('Status').selectOption('Shortlisted');
  await expect(page.getByText('Marked Shortlisted')).toBeVisible();
  await page.getByLabel('Private notes').fill('Call on Sunday');
  await page.locator('h1').click();
  await expect(page.getByText('Notes saved')).toBeVisible();
});

test('closed, draft and expired positions are not on the website', async ({ page }) => {
  await signIn(page);
  for (const extra of [{ title: 'Closed one', status: 'Closed' }, { title: 'Draft one', status: 'Draft' }, { title: 'Old one', deadline: '2020-01-01' }]) {
    await page.request.post('/api/admin/jobs', { data: { ...job, ...extra } });
  }
  await page.context().clearCookies();
  await page.goto('/careers');
  await expect(page.getByText('There are no open positions right now')).toBeVisible();
  await page.goto('/careers/old-one');
  await expect(page.getByText('Page not found').or(page.locator('.nf-code'))).toBeVisible();
});

test('staff without careers access cannot see applications', async ({ page }) => {
  await signIn(page, 'editor@ffil.test');
  await page.goto('/admin');
  await expect(page.locator('.side nav')).not.toContainText('Careers');
  await page.goto('/admin/careers/applications');
  await expect(page.getByText('Your role does not include this area')).toBeVisible();
});

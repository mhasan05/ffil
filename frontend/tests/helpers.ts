import { test as base, expect, type Page } from '@playwright/test';
import content from '../../backend/src/seed/content.json' with { type: 'json' };
import type { Page as SitePage, Product, Settings } from '../src/api/types';

export { expect };
/** Every test starts from the same data. Tests run one at a time because they share the server. */
export const test = base.extend<{ fresh: void }>({
  fresh: [async ({ request }, use) => { await request.post('/__test/reset'); await use(); }, { auto: true }],
});
export const seed = () => structuredClone(content) as unknown as { products: Product[]; pages: SitePage[]; menu: string[]; settings: Settings };
export const setData = async (page: Page, data: Partial<ReturnType<typeof seed>>) => {
  if (data.pages) data.pages = data.pages.map(p => ({ ...p, rev: 0 }));
  await page.request.post('/__test/data', { data });
};
export async function signIn(page: Page, email = 'admin@ffil.test') {
  await page.request.post('/api/auth/login', { data: { email, password: 'test-password' } });
  await page.addInitScript(() => localStorage.setItem('ffil-staff', '1'));
}

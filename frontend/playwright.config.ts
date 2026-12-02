import { defineConfig } from '@playwright/test';

const url = 'http://localhost:4183';

/** Uses the Chrome already installed on this computer, against the real backend (see tests/server.ts). */
export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  workers: 1,
  use: { baseURL: url, channel: 'chrome', contextOptions: { reducedMotion: 'reduce' } },
  webServer: { command: 'npm run build && node tests/server.ts', url: url + '/api/health', timeout: 120_000, reuseExistingServer: false },
});

import { defineConfig, devices } from '@playwright/test';
// Batch 106: the box-shape audit runs against the dev server (unminified, real source lines).
const exe = process.env.PW_CHROME;
export default defineConfig({
  testDir: '.',
  testMatch: /boxaudit\.spec\.ts/,
  timeout: 1_500_000,
  workers: 1,
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:5174/', viewport: { width: 1280, height: 720 }, launchOptions: exe ? { executablePath: exe } : {} },
  webServer: { command: 'npx vite --port 5174 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5174/', reuseExistingServer: true, timeout: 60_000 },
});

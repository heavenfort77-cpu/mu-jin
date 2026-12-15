import { defineConfig, devices } from '@playwright/test';

// Correctness (e2e) runs on Linux; fps (perf) only on a real-GPU macOS runner (rule 25).
// Local fallback when CI cannot run: PW_CHROME=/usr/bin/google-chrome uses an installed Chrome.
const local = process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4173/' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:4173/', reuseExistingServer: false, timeout: 60_000 },
  projects: [
    { name: 'e2e', testIgnore: /perf(-drift|-trace)?\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, launchOptions: { ...local } } },
    {
      name: 'perf',
      testMatch: /perf(-drift|-trace)?\.spec\.ts/,
      // Batch 31: 2 blank controls + 3 rounds of 4 scenes, 26 s of game time each.
      // Batch 64: 1200 s (was 900): a seventh scene (prism); run 107 took 12.5 min for six.
      timeout: 1_200_000,
      use: {
        ...devices['Desktop Chrome'],
        // Full Chromium in new headless mode: the default headless shell has no GPU and
        // falls back to SwiftShader (CI run 6). Metal ANGLE uses the runner's real GPU.
        ...(process.env.PW_CHROME ? {} : { channel: 'chromium' }),
        viewport: { width: 1600, height: 900 },
        // Perf ladder 3 (2026-12-15; ladder 2, CI run 168): on the macOS runner headless Chrome
        // drew a fixed canvas scene at 17-19 fps and a headed window drew the same scene at
        // 60.0 fps, own work under 9 ms in both. The gate runs headed there.
        headless: process.platform !== 'darwin',
        launchOptions: { ...local, args: ['--disable-backgrounding-occluded-windows', '--use-angle=metal', '--enable-gpu', '--enable-precise-memory-info', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required'] },
      },
    },
  ],
});

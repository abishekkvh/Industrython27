import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4173', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    { name: 'responsive', testMatch: 'responsive.spec.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'desktop', testMatch: 'workspace.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
    { name: 'tablet', testMatch: 'workspace.spec.ts', use: { ...devices['iPad Mini'], defaultBrowserType: 'chromium' } },
    { name: 'mobile', testMatch: 'workspace.spec.ts', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    cwd: process.env.REVIEW_BASELINE_ROOT || process.cwd(),
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'fixture-public-key', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
  },
});

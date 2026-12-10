import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', testIgnore: /furniture\.spec/, use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', testIgnore: /furniture\.spec/, use: { ...devices['Pixel 7'] } },
    // Furniture is behind VITE_FURNITURE_FEATURE_ENABLED, so it runs against a second dev server with the flag on.
    { name: 'furniture', testMatch: /furniture\.spec/, use: { ...devices['Desktop Chrome'], baseURL: process.env.E2E_FURNITURE_BASE_URL ?? 'http://localhost:5175' } },
    { name: 'furniture-mobile', testMatch: /furniture\.spec/, use: { ...devices['Pixel 7'], baseURL: process.env.E2E_FURNITURE_BASE_URL ?? 'http://localhost:5175' } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [5174, 5175].map((port) => ({
        // Runs against the local Supabase stack, independent of any .env.local pointing at a hosted project.
        command: `scripts/local-env.sh sh -c 'VITE_FURNITURE_FEATURE_ENABLED=${port === 5175} VITE_SUPABASE_URL=$SUPABASE_URL VITE_SUPABASE_ANON_KEY=$SUPABASE_ANON_KEY npx vite --port ${port} --strictPort --bypass-lock'`,
        url: `http://localhost:${port}`,
        reuseExistingServer: true,
        timeout: 60_000,
      })),
})

import { defineConfig, devices } from '@playwright/test';
import { API_LOG } from './test/e2e/api-log';

export default defineConfig({
  testDir: 'test/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'on-first-retry' },
  projects: [
    { name: 'phone', testMatch: 'app.spec.ts', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', testMatch: 'app.spec.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'accessibility-phone', testMatch: 'accessibility.spec.ts', use: { ...devices['Pixel 7'] } },
    {
      name: 'accessibility-desktop',
      testMatch: 'accessibility.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'account',
      testMatch: ['account.spec.ts', 'admin.spec.ts'],
      use: { ...devices['Desktop Chrome'] },
    },
    { name: 'course', testMatch: 'course.spec.ts' },
    { name: 'lessons', testMatch: 'lessons.spec.ts', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
    },
    {
      // Without a key for emails, the API writes them to its log. A test reads the code from there.
      command: `npm run api 2>&1 | tee ${API_LOG}`,
      url: 'http://localhost:5104/api/course',
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});

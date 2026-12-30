import { defineConfig, devices } from '@playwright/test';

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
      command: 'npm run api',
      url: 'http://localhost:5104/api/course',
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});

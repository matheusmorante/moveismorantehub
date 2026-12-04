import { defineConfig } from '@playwright/test';

process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

// Read-only UI check against the existing development stack; no fixture writes.
export default defineConfig({
  testDir: './site-elements-readonly',
  testMatch: 'site-elements.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 150_000,
  reporter: [['line']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});

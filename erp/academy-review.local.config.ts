import {defineConfig} from '@playwright/test'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
export default defineConfig({
  testDir: '.', testMatch: 'academy-review.local.spec.ts', workers: 1, retries: 0, timeout: 140000,
  expect: {timeout: 18000}, outputDir:join(tmpdir(),'morantehub-academia-revisao-extra'),
  use: {baseURL:'http://127.0.0.1:5173', browserName:'chromium', headless:true},
  webServer: {command:'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort',
    url:'http://127.0.0.1:5173/academy-review.local.html',timeout:65000,reuseExistingServer:true}
})

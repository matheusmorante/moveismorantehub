import {defineConfig} from '@playwright/test'
export default defineConfig({testDir:'.',testMatch:'rod-study.local.spec.ts',workers:1, retries:0, timeout:205000,outputDir:'C:/Users/Rosilene/.codex/visualizations/2026/12/23/01a2a3af-ee47-7990-9a0c-9761556e09d5/refino/run',
 use:{baseURL:'http://127.0.0.1:5173',browserName:'chromium',headless:true,viewport:{width:1000,height:1100},launchOptions:{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']}},
 webServer:{command:'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort',url:'http://127.0.0.1:5173/rod-study.local.html',timeout:70000,reuseExistingServer:true}})

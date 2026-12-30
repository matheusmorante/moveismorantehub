import {defineConfig} from '@playwright/test'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
export default defineConfig({testDir:'.',testMatch:'finish-photo.local.spec.ts',workers:1,retries:0,timeout:250000,
  outputDir:join(tmpdir(),'morantehub-finish-'+process.env.VIEW),expect:{timeout:20000},
  use:{baseURL:'http://127.0.0.1:5173',browserName:'chromium',headless:true,viewport:{width:768,height:1024},
    launchOptions:{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']}},
  webServer:{command:'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort',url:'http://127.0.0.1:5173/finish-photo.local.html',timeout:65000,reuseExistingServer:true}})

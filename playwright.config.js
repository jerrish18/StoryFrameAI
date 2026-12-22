import {defineConfig} from '@playwright/test'
export default defineConfig({
  testDir:'tests', testMatch:'*.spec.js', workers:1, timeout:180000,
  expect:{timeout:30000}, reporter:'list',
  use:{baseURL:'http://127.0.0.1:3201',screenshot:'only-on-failure', serviceWorkers:'block'},
  projects:['chromium','firefox','webkit'].map(browserName=>({
    name:browserName,use:{browserName, launchOptions:browserName==='chromium' && process.env.CHROMIUM_PATH ?
      {executablePath:process.env.CHROMIUM_PATH}:{}}
  })),
  webServer:{command:'DISABLE_HMR=true VITE_USE_EMULATORS=true PORT=3201 STORYFRAME_DATA_DIR=$(mktemp -d) node server.ts',
    url:'http://127.0.0.1:3201/api/health', reuseExistingServer:process.env.REUSE_SERVER==='1',timeout:120000}
})

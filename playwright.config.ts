import { defineConfig } from '@playwright/test'

const common = {
  browserName: 'chromium' as const,
  hasTouch: true,
  isMobile: true,
  locale: 'id-ID',
  timezoneId: 'Asia/Jakarta',
  launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'hp-390', use: { ...common, viewport: { width: 390, height: 844 } } },
    { name: 'hp-360', use: { ...common, viewport: { width: 360, height: 800 } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
})

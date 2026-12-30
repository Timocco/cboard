// What RESTORE-Skills adds to CBoard: signing in as a customer, and keeping people's boards. See tests/restore/README.md
import { defineConfig, devices } from '@playwright/test';

const slow = Number(process.env.SLOW) || 0;
const isLocal = !process.env.CBOARD_URL;
const size = { width: 1280, height: 800 };

export default defineConfig({
  testDir: './tests/restore',
  outputDir: './test-results/restore',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Elsewhere, both users would sign in and out in several checks at once
  workers: isLocal ? 4 : 1,
  timeout: slow ? 180000 : 60000,
  expect: { timeout: 15000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report-restore' }]
  ],
  use: {
    ...devices['Desktop Chrome'],
    viewport: size,
    serviceWorkers: 'block',
    actionTimeout: 15000,
    launchOptions: { slowMo: slow },
    trace: isLocal ? 'retain-on-failure' : 'off',
    video: {
      mode: isLocal || slow ? 'on' : 'off',
      size,
      show: {
        actions: { duration: slow || 300, cursor: 'pointer' },
        test: { level: 'step', position: 'bottom', fontSize: 22 }
      }
    }
  },
  // Uses what already runs on this port, such as the real API and Keycloak
  webServer: isLocal
    ? {
        command: 'node tests/restore/stand-ins.mjs',
        url: 'http://localhost:3001',
        reuseExistingServer: !process.env.CI
      }
    : undefined
});

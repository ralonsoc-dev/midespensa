import { defineConfig, devices } from '@playwright/test';

const ci = !!process.env['CI'];
// Para probar una web ya publicada, como staging.
const remoteUrl = process.env['E2E_BASE_URL'];

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  workers: 2,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: remoteUrl ?? 'http://localhost:4300', trace: 'on-first-retry', locale: 'es-ES' },
  webServer: remoteUrl
    ? undefined
    : {
        command: 'npm run serve:dist',
        url: 'http://localhost:4300',
        reuseExistingServer: !ci,
      },
  // En local se usa Edge, ya incluido en Windows, para no descargar navegadores.
  projects: ci
    ? [
        { name: 'chromium', use: devices['Desktop Chrome'] },
        { name: 'firefox', use: devices['Desktop Firefox'] },
        { name: 'webkit', use: devices['Desktop Safari'] },
        { name: 'movil', use: devices['iPhone 15'] },
      ]
    : [
        { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
        { name: 'movil', use: { ...devices['Pixel 7'], channel: 'msedge' } },
      ],
});

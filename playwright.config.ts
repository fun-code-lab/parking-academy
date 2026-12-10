import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    {
      name: 'chromium',
      testIgnore: /first-person\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // WebGL on machines without a GPU (CI, containers) goes through SwiftShader.
      name: 'first-person',
      testMatch: /first-person\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: [
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
  ],
  webServer: {
    // --bypass-lock: Vite's per-project command lock would refuse to start when any
    // other preview of this project runs on another port; --strictPort still
    // guarantees this server owns 4173.
    command:
      'npm run build && npm run preview -- --port 4173 --strictPort --bypass-lock',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});

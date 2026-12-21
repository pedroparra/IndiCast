import { defineConfig, devices } from '@playwright/test';

const CI = Boolean(process.env.CI);

// E2E contra la previsualización de producción, con iTunes simulado (add-podcast-views, D9).
// `pnpm e2e` compila antes; aquí solo se sirven los builds.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure' },
  // Un móvil Android con Chrome (perfil Pixel 7: 412 × 839, táctil). Los E2E que necesitan otro ancho lo fijan ellos mismos.
  projects: [{ name: 'android', use: { ...devices['Pixel 7'] } }],
  webServer: [
    {
      command: 'pnpm --filter @indicast/shell preview',
      url: 'http://localhost:3000',
      reuseExistingServer: !CI,
    },
    {
      command: 'pnpm --filter @indicast/mf-catalog preview',
      url: 'http://localhost:3001/remoteEntry.js',
      reuseExistingServer: !CI,
    },
    {
      command: 'pnpm --filter @indicast/mf-podcast preview',
      url: 'http://localhost:3002/remoteEntry.js',
      reuseExistingServer: !CI,
    },
    {
      command: 'pnpm --filter @indicast/mf-insights preview',
      url: 'http://localhost:3004/remoteEntry.js',
      reuseExistingServer: !CI,
    },
    {
      // Segunda copia del catálogo para «Cambiar la URL de un remote…».
      command: 'pnpm --filter @indicast/mf-catalog exec rsbuild preview --port 3003',
      url: 'http://localhost:3003/remoteEntry.js',
      reuseExistingServer: !CI,
    },
    {
      command: 'pnpm --filter @indicast/ui preview',
      url: 'http://localhost:3009',
      reuseExistingServer: !CI,
    },
  ],
});

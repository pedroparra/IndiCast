import { expect, test, type Page } from '@playwright/test';
import { mockItunes } from './fixtures/itunes';

interface Diagnostics {
  records: () => { source: string; url: string; mfe: string }[];
}

/** Lo que el cliente de datos publica en `globalThis.__INDICAST_DATA__` (add-data-layer, D8). */
const unattributed = (page: Page) =>
  page.evaluate(() =>
    (Reflect.get(window, '__INDICAST_DATA__') as Diagnostics)
      .records()
      .filter((r) => r.source === 'unattributed')
      .map((r) => `${r.mfe} ${r.url}`),
  );

test.beforeEach(async ({ page }) => {
  await mockItunes(page);
});

test('Una petición hecha fuera de la capa de datos se señala', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Top 100 de podcasts de música' })).toBeVisible();

  const url = await page.evaluate(async () => {
    const target = new URL('/remotes.config.js?fuera-de-la-capa', location.href).href;
    // eslint-disable-next-line no-restricted-properties -- el test simula justo una petición que se salta la capa de datos
    await window.fetch(target);
    return target;
  });

  // Solo esa: ni los scripts de los remotes ni la configuración cargada con <script> cuentan.
  await expect.poll(() => unattributed(page)).toEqual([`sin atribuir ${url}`]);
});

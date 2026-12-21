import { expect, test } from '@playwright/test';
import { mockItunes } from './fixtures/itunes';

test.beforeEach(async ({ page }) => {
  await mockItunes(page);
});

test('El primer render no espera al design system', async ({ page }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  // Retiene el chunk de los componentes hasta que el test lo suelte.
  await page.route('**/static/js/async/lazy-ui.*.js', async (route) => {
    await held;
    await route.continue();
  });

  // Sin esperar a `load`: el chunk retenido lo bloquearía.
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  // Cabecera y contenido pintados, y los componentes aún sin registrar.
  await expect(page.getByRole('banner').getByRole('link', { name: 'IndiCast: inicio' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Top 100 de podcasts de música' })).toBeVisible();
  // Un solo h1 por página: lo pone la vista, no el shell (add-design-system, D10).
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(await page.evaluate(() => customElements.get('ic-network-status'))).toBeUndefined();

  release();

  // Al llegar su código, se activan sobre lo ya pintado.
  await expect(page.locator('ic-network-status')).toHaveText('En línea');
  expect(await page.evaluate(() => customElements.get('ic-network-status') !== undefined)).toBe(true);
});

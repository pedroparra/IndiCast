import { expect, test, type Page } from '@playwright/test';
import { mockItunes, top } from './fixtures/itunes';

/** La red simulada de esta pestaña (add-network-simulation). */

function podcast(index: number) {
  const found = top[index];
  if (!found) throw new Error('Sin datos de prueba');
  return found;
}
const [first, second, third] = [podcast(0), podcast(1), podcast(2)];

const status = (page: Page) => page.locator('ic-network-status');
const nav = (page: Page, name: 'Catálogo' | 'Rendimiento') =>
  page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name }).click();
const option = (page: Page, name: RegExp) =>
  page.getByRole('group', { name: 'Red de esta pestaña' }).getByRole('radio', { name });
const openPodcast = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(name) }).click();
const podcastTitle = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/** Abre el catálogo y un podcast: deja cargados los dos remotes y guardados sus datos. */
async function warmUp(page: Page) {
  await page.goto('/');
  await openPodcast(page, first.name);
  await expect(podcastTitle(page, first.name)).toBeVisible();
  await nav(page, 'Catálogo');
  await expect(page.getByRole('heading', { level: 1, name: 'Top 100 de podcasts de música' })).toBeVisible();
}

test('Con la red simulada lenta, los datos tardan 3 s más y se ven los esqueletos', async ({ page }) => {
  await mockItunes(page);
  await warmUp(page);
  await nav(page, 'Rendimiento');
  await option(page, /^Lenta/).check();
  await expect(status(page)).toHaveText('Red lenta (simulada)');

  await nav(page, 'Catálogo');
  await openPodcast(page, second.name);
  const started = Date.now();
  const skeleton = page.locator('main .ic-skeleton').first();
  await expect(skeleton).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(skeleton).toBeVisible();
  await expect(podcastTitle(page, second.name)).toBeVisible({ timeout: 8000 });
  expect(Date.now() - started).toBeGreaterThanOrEqual(3000);
});

test('Con la red simulada sin conexión, la app sirve lo guardado y lo dice', async ({ page }) => {
  const log = await mockItunes(page);
  await warmUp(page);
  await nav(page, 'Rendimiento');
  await option(page, /^Sin conexión$/).check();
  await expect(status(page)).toHaveText('Sin conexión (simulada)');
  const sent = log.data.length;

  await nav(page, 'Catálogo');
  await expect(page.getByRole('link', { name: new RegExp(third.name) })).toBeVisible();
  await expect(status(page)).toHaveText('Sin conexión (simulada)');

  await openPodcast(page, second.name);
  const main = page.getByRole('main');
  await expect(main.getByText('Sin conexión. Se volverá a intentar al recuperarla.')).toBeVisible();
  await expect(main.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  expect(log.data.length).toBe(sent);
});

test('La red simulada sigue al recargar la pestaña', async ({ page }) => {
  await mockItunes(page);
  await page.goto('/rendimiento');
  await option(page, /^Sin conexión$/).check();
  await page.reload();

  await expect(option(page, /^Sin conexión$/)).toBeChecked();
  await expect(status(page)).toHaveText('Sin conexión (simulada)');
  await expect(status(page)).toHaveAttribute('offline', '');

  // El catálogo no se había cargado: su remote no llega.
  await nav(page, 'Catálogo');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('No se ha podido cargar «Catálogo».');
  await expect(alert.getByRole('button', { name: 'Reintentar' })).toBeVisible();

  // De vuelta a «Normal», todo sale sin espera.
  await nav(page, 'Rendimiento');
  await option(page, /^Normal$/).check();
  await expect(status(page)).toHaveText('En línea');
  await nav(page, 'Catálogo');
  const started = Date.now();
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByRole('link', { name: new RegExp(third.name) })).toBeVisible();
  expect(Date.now() - started).toBeLessThan(3000);
  expect(await page.evaluate(() => sessionStorage.getItem('indicast:red'))).toBeNull();
});

test('El control de red simulada se usa con el teclado', async ({ page }) => {
  await mockItunes(page);
  await page.goto('/rendimiento');
  const group = page.getByRole('group', { name: 'Red de esta pestaña' });
  await expect(group.getByRole('radio')).toHaveCount(3);

  // Con el tabulador se llega a la opción elegida del grupo.
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await option(page, /^Normal$/).evaluate((radio) => radio === document.activeElement)) break;
  }
  await expect(option(page, /^Normal$/)).toBeFocused();

  for (const row of await group.locator('label.ic-row').all()) {
    expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  await page.keyboard.press('ArrowDown');
  await expect(option(page, /^Lenta/)).toBeChecked();
  await expect(status(page)).toHaveText('Red lenta (simulada)');
  await page.keyboard.press('ArrowDown');
  await expect(option(page, /^Sin conexión$/)).toBeChecked();
  await expect(status(page)).toHaveText('Sin conexión (simulada)');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(option(page, /^Normal$/)).toBeChecked();
  await expect(status(page)).toHaveText('En línea');
});

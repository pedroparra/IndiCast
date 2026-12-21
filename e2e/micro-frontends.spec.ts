import { expect, test, type Page } from '@playwright/test';
import { mockItunes } from './fixtures/itunes';

const REACT_MARKER = '__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE';
const isRemoteEntry = (url: URL) => url.pathname.endsWith('/remoteEntry.js');

const shellHeader = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'IndiCast: inicio' });
const remoteHeading = (page: Page) => page.getByRole('heading', { name: 'Top 100 de podcasts de música' });

test.beforeEach(async ({ page }) => {
  await mockItunes(page);
});

test('El shell monta un remote disponible', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('main').getByRole('heading', { name: 'Top 100 de podcasts de música' }),
  ).toBeVisible();
  await expect(shellHeader(page)).toBeVisible();
});

test('Cambiar la URL de un remote no requiere recompilar el shell', async ({ page }) => {
  // Mismo build del shell; solo cambia el archivo de configuración de despliegue.
  await page.route('**/remotes.config.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "window.__INDICAST_REMOTES__ = { mf_catalog: 'http://localhost:3003/remoteEntry.js' };",
    }),
  );
  const oldUrl: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith('http://localhost:3001/')) oldUrl.push(r.url());
  });
  const fromNewUrl = page.waitForRequest('http://localhost:3003/remoteEntry.js');

  await page.goto('/');

  await fromNewUrl;
  await expect(remoteHeading(page)).toBeVisible();
  expect(oldUrl).toEqual([]);
});

test('Shell y remote comparten la misma instancia de la librería de UI', async ({ page }) => {
  const errors: string[] = [];
  const remoteBodies: Promise<string>[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', (r) => {
    if (r.url().startsWith('http://localhost:3001/')) remoteBodies.push(r.text());
  });

  await page.goto('/');

  // El contexto del shell llega al remote: lee los datos con el cliente del shell…
  await expect(page.getByRole('link', { name: /Song Exploder/ })).toBeVisible();
  // …y sus hooks funcionan: con dos copias de React fallarían.
  await page.getByRole('searchbox', { name: 'Buscar podcast' }).fill('song');
  await expect(page.getByRole('main').getByRole('status')).toHaveText('1 resultado');

  const bodies = await Promise.all(remoteBodies);
  expect(bodies.length).toBeGreaterThan(0);
  expect(bodies.some((b) => b.includes(REACT_MARKER))).toBe(false);
  expect(errors).toEqual([]);
});

test('Un remote que no responde muestra un aviso', async ({ page }) => {
  await page.route(isRemoteEntry, (route) => route.abort());

  await page.goto('/');

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('No se ha podido cargar «Catálogo»');
  await expect(alert.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  await expect(shellHeader(page)).toBeVisible();
});

test('Reintentar vuelve a cargar el remote sin recargar la página', async ({ page }) => {
  let available = false;
  await page.route(isRemoteEntry, (route) => (available ? route.continue() : route.abort()));

  await page.goto('/');
  await expect(page.getByRole('alert')).toBeVisible();

  // Una marca en window desaparecería si la página se recargase.
  await page.evaluate(() => Reflect.set(window, '__sinRecargar', true));
  available = true;
  await page.getByRole('button', { name: 'Reintentar' }).click();

  await expect(remoteHeading(page)).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, '__sinRecargar') === true)).toBe(true);
});

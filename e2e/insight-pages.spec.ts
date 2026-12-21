import { expect, test } from '@playwright/test';
import { mockItunes } from './fixtures/itunes';

/** E2E de la página de rendimiento (add-insight-pages), con el build de producción. */

test.beforeEach(async ({ page }) => {
  await mockItunes(page);
});

const nav = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Secciones' });
const details = (page: import('@playwright/test').Page) =>
  page.locator('summary', { hasText: 'Detalle técnico' });

test('Si el remote de la página de rendimiento no carga, el catálogo sigue funcionando', async ({ page }) => {
  await page.route('http://localhost:3004/remoteEntry.js', (route) => route.fulfill({ status: 500 }));

  await page.goto('/rendimiento');
  await expect(page.getByRole('alert')).toContainText('No se ha podido cargar «Rendimiento»');

  await nav(page).getByRole('link', { name: 'Catálogo' }).click();
  await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(100);
  await expect(nav(page).getByRole('link', { name: 'Catálogo' })).toHaveAttribute('aria-current', 'page');
});

test('en un navegador de verdad, la página de rendimiento cuenta el JavaScript de cada remote', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(100);
  await nav(page).getByRole('link', { name: 'Rendimiento' }).click();
  await details(page).click();

  const table = page.getByRole('table', { name: 'JavaScript descargado en esta sesión' });
  // Los remotes envían Timing-Allow-Origin: el navegador da su tamaño aunque sean de otro origen.
  for (const piece of ['shell', 'mf-catalog', 'mf-insights']) {
    const row = table
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: piece, exact: true }) });
    await expect(row.getByRole('cell').nth(1)).toHaveText(/KB$/);
  }
  await expect(page.getByText(/no da el tamaño/)).toHaveCount(0);
  // Las peticiones del catálogo aparecen atribuidas a su MFE.
  await expect(
    page
      .getByRole('table', { name: 'Peticiones por MFE y por origen' })
      .getByRole('rowheader', { name: 'mf-catalog' }),
  ).toBeVisible();
  // La medición de Web Vitals llega en su chunk diferido y da al menos el LCP de la carga: en
  // palabras en el resumen y con su nombre y su valor en el detalle.
  const speed = page.locator('section.ic-insight', {
    has: page.getByRole('heading', { level: 2, name: '¿Va rápida?' }),
  });
  await expect(speed.locator('.ic-answer__value')).toHaveText(/ s$/);
  await expect(speed.locator('.ic-answer .ic-rating')).toHaveText(/^Valoración: (bueno|mejorable|malo)$/);
  const lcp = page
    .getByRole('table', { name: 'Web Vitals de esta carga' })
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'LCP · carga del contenido principal' }) });
  await expect(lcp.getByRole('cell').first()).toHaveText(/ms$/);
  await expect(lcp.getByRole('cell').nth(1)).toHaveText(/^(bueno|mejorable|malo)$/);
});

test('El detalle técnico de la página de rendimiento está plegado y se abre con el teclado', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(100);
  await nav(page).getByRole('link', { name: 'Rendimiento' }).click();
  await expect(page.getByRole('heading', { level: 2, name: '¿Va rápida?' })).toBeVisible();

  const table = page.getByRole('table', { name: 'Peticiones por MFE y por origen' });
  await expect(table).toBeHidden();
  // Desde el título de la vista, con el tabulador hasta «Detalle técnico».
  for (let i = 0; i < 30; i++) {
    if (await details(page).evaluate((summary) => summary === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(details(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(table).toBeVisible();

  // La página se repinta cada 2 s: el detalle sigue abierto.
  await page.waitForTimeout(2500);
  await expect(table).toBeVisible();
});

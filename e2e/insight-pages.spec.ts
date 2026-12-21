import { expect, test } from '@playwright/test';
import { mockItunes } from './fixtures/itunes';

/** E2E de la página de rendimiento (add-insight-pages), con el build de producción. */

test.beforeEach(async ({ page }) => {
  await mockItunes(page);
});

const nav = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Secciones' });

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
  // La medición de Web Vitals llega en su chunk diferido y da al menos el LCP de la carga, con la
  // valoración en su propia línea (innerText: lo que se ve y lo que recibe el lector).
  await expect(
    page.getByText('LCP · carga del contenido principal').locator('xpath=following-sibling::dd'),
  ).toHaveText(/ms\n(bueno|mejorable|malo)$/, { useInnerText: true });
});

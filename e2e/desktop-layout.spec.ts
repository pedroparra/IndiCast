import { expect, test, type Locator, type Page } from '@playwright/test';
import { episodes, mockItunes, top } from './fixtures/itunes';

/**
 * E2E del diseño en pantallas anchas (add-desktop-layout), con el build de producción y un
 * perfil de escritorio: ratón, sin táctil y a 1 px por píxel. Solo un navegador que calcula el
 * layout puede comprobar estas disposiciones.
 */
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

const [podcast] = top;
const [episode] = episodes;
if (!podcast || !episode) throw new Error('Sin datos de prueba');

/** 72rem con la fuente de 16 px. */
const PAGE = 1152;

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error('Sin caja');
  return found;
}

const podcasts = (page: Page) => page.getByRole('list', { name: 'Podcasts' }).getByRole('listitem');

async function openCatalog(page: Page) {
  await page.goto('/');
  await expect(podcasts(page)).toHaveCount(100);
}

async function openPerformance(page: Page) {
  await openCatalog(page);
  await page
    .getByRole('navigation', { name: 'Secciones' })
    .getByRole('link', { name: 'Rendimiento' })
    .click();
  // Con el detalle técnico desplegado: sus tablas también cuentan para el ancho y la alineación.
  await page.locator('summary', { hasText: 'Detalle técnico' }).click();
  await expect(page.getByRole('table', { name: 'JavaScript descargado en esta sesión' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await mockItunes(page);
});

test('En una pantalla ancha, el contenido se centra y la cabecera se alinea con él', async ({ page }) => {
  await openCatalog(page);
  const main = await box(page.locator('main'));
  expect(main.width).toBeLessThanOrEqual(PAGE);
  expect(Math.abs(main.x - (1280 - main.width) / 2)).toBeLessThanOrEqual(1);

  // La marca y el primer enlace de la navegación empiezan dentro de la columna, cerca de su borde.
  for (const start of [
    await box(page.getByRole('link', { name: 'IndiCast: inicio' })),
    await box(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link').first()),
  ]) {
    expect(start.x).toBeGreaterThanOrEqual(main.x);
    expect(start.x).toBeLessThan(main.x + 24);
  }

  // El catálogo y el detalle empiezan en el mismo borde.
  const catalog = await box(page.locator('main .ic-panel').first());
  await page.goto(`/podcast/${podcast.id}`);
  await expect(page.getByRole('table')).toBeVisible();
  const sidebar = await box(page.locator('.ic-podcast > :first-child'));
  expect(Math.abs(sidebar.x - catalog.x)).toBeLessThanOrEqual(1);
});

test('En una pantalla ancha, el catálogo reparte los podcasts en columnas sin cambiar su orden', async ({
  page,
}) => {
  await openCatalog(page);
  const [first, second, third, fourth] = await Promise.all(
    [0, 1, 2, 3].map((i) => box(podcasts(page).nth(i))),
  );
  if (!first || !second || !third || !fourth) throw new Error('Faltan filas');
  expect(second.y).toBe(first.y);
  expect(third.y).toBe(first.y);
  expect(second.x).toBeGreaterThan(first.x);
  expect(third.x).toBeGreaterThan(second.x);
  expect(fourth.x).toBe(first.x);
  expect(fourth.y).toBeGreaterThan(first.y);

  // El tabulador sigue el mismo orden: del primero al segundo de la fila.
  await podcasts(page).nth(0).getByRole('link').focus();
  await page.keyboard.press('Tab');
  await expect(podcasts(page).nth(1).getByRole('link')).toBeFocused();

  await page.setViewportSize({ width: 360, height: 740 });
  const [narrowFirst, narrowSecond] = await Promise.all([0, 1].map((i) => box(podcasts(page).nth(i))));
  if (!narrowFirst || !narrowSecond) throw new Error('Faltan filas');
  expect(narrowSecond.x).toBe(narrowFirst.x);
  expect(narrowSecond.y).toBeGreaterThan(narrowFirst.y);
});

test('En una pantalla ancha, la página de rendimiento coloca sus bloques en dos columnas', async ({
  page,
}) => {
  await openPerformance(page);
  const block = (name: string) =>
    page.locator('section.ic-insight', { has: page.getByRole('heading', { level: 2, name, exact: true }) });
  // Las cuatro respuestas, de dos en dos y en el orden en que se leen.
  const speed = await box(block('¿Va rápida?'));
  const weight = await box(block('¿Cuánto pesa?'));
  const internet = await box(block('¿Cuánto usa internet?'));
  const prediction = await box(block('¿Acierta la predicción?'));
  expect(weight.y).toBe(speed.y);
  expect(weight.x).toBeGreaterThan(speed.x + speed.width - 1);
  expect(internet.x).toBe(speed.x);
  expect(internet.y).toBeGreaterThanOrEqual(speed.y + speed.height);
  expect(prediction.y).toBe(internet.y);
  expect(prediction.x).toBe(weight.x);
  // El detalle técnico, a todo el ancho.
  const details = await box(block('Las cifras exactas'));
  expect(details.width).toBeGreaterThanOrEqual(speed.width * 2);

  await page.setViewportSize({ width: 360, height: 740 });
  const narrowSpeed = await box(block('¿Va rápida?'));
  const narrowWeight = await box(block('¿Cuánto pesa?'));
  expect(narrowWeight.x).toBe(narrowSpeed.x);
  expect(narrowWeight.y).toBeGreaterThanOrEqual(narrowSpeed.y + narrowSpeed.height);
});

test('Las cifras de las tablas de rendimiento quedan bajo su cabecera', async ({ page }) => {
  await openPerformance(page);
  for (const name of ['JavaScript descargado en esta sesión', 'Presupuestos que hace cumplir CI']) {
    // Borde derecho del texto de la cabecera y de la primera cifra de cada columna numérica.
    const edges = await page.getByRole('table', { name }).evaluate((table: HTMLTableElement) => {
      const right = (cell: Element) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        return range.getBoundingClientRect().right;
      };
      const head = [...(table.tHead?.rows[0]?.cells ?? [])];
      const row = table.tBodies[0]?.rows[0];
      return head.slice(1).map((cell, i) => [right(cell), row ? right(row.cells[i + 1] ?? cell) : 0]);
    });
    expect(edges.length, name).toBeGreaterThan(0);
    for (const [headRight = 0, cellRight = 0] of edges)
      expect(Math.abs(headRight - cellRight), name).toBeLessThanOrEqual(1);
  }
});

test('Ninguna vista hace scroll horizontal entre 320 y 1920 px', async ({ page }) => {
  const views: [string, (page: Page) => Promise<void>][] = [
    ['catálogo', openCatalog],
    [
      'podcast',
      async (p) => {
        await p.goto(`/podcast/${podcast.id}`);
        await expect(p.getByRole('table')).toBeVisible();
      },
    ],
    [
      'episodio',
      async (p) => {
        await p.goto(`/podcast/${podcast.id}/episode/${episode.id}`);
        await expect(p.getByRole('main').getByRole('button', { name: 'Reproducir' })).toBeVisible();
      },
    ],
    ['rendimiento', openPerformance],
  ];
  for (const width of [320, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [name, open] of views) {
      await open(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${name} a ${String(width)} px`).toBeLessThanOrEqual(0);
    }
  }
});

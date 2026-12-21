import { expect, test, type Page } from '@playwright/test';
import { mockItunes, top, type ItunesLog } from './fixtures/itunes';

/** E2E de la predicción de búsquedas (add-search-prediction): con el build de producción. */

interface Diagnostics {
  records: () => { source: string; url: string; mfe: string; prefetch?: true }[];
  prefetch: () => { requests: number; hits: number; savedMs: number; bytes: number; unusedBytes: number };
}

const [, songExploder, disgraceland] = top;
if (!songExploder || !disgraceland) throw new Error('Sin datos de prueba');

const catalogTitle = (page: Page) =>
  page.getByRole('heading', { level: 1, name: 'Top 100 de podcasts de música' });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Buscar podcast' });
const mainList = (page: Page) => page.getByRole('list', { name: 'Podcasts' });
const frequentList = (page: Page) => page.getByRole('list', { name: 'Consultados a menudo' });
/** Peticiones de prefetch que salieron a la red, según el registro de la capa de datos. */
const prefetchedFromNetwork = (page: Page) =>
  page.evaluate(
    () =>
      (Reflect.get(window, '__INDICAST_DATA__') as Diagnostics)
        .records()
        .filter((r) => r.prefetch && r.source === 'network').length,
  );
const prefetchHits = (page: Page) =>
  page.evaluate(() => (Reflect.get(window, '__INDICAST_DATA__') as Diagnostics).prefetch().hits);
const flag = (page: Page, name: string) => page.evaluate((key) => Reflect.get(window, key) === true, name);
const lookups = (log: ItunesLog, id: string) => log.data.filter((url) => url.includes(`id=${id}`));

/** Abre un podcast desde el catálogo, como lo haría una persona, y vuelve atrás. */
async function openAndReturn(page: Page, podcast: { id: string; name: string }) {
  await mainList(page)
    .getByRole('link', { name: new RegExp(podcast.name) })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: podcast.name })).toBeVisible();
  await page.goBack();
  await expect(catalogTitle(page)).toBeVisible();
}

/** Desde ahora, anota si la lista principal llega a verse sin las sugerencias. */
const watchListWithoutSuggestions = (page: Page) =>
  page.evaluate(() => {
    new MutationObserver(() => {
      const list = document.querySelector('ol[aria-label="Podcasts"]');
      const suggestions = document.querySelector('ol[aria-labelledby="catalog-frequent"]');
      if (list && !suggestions) Reflect.set(window, '__listaSinSugerencias', true);
    }).observe(document.body, { subtree: true, childList: true });
  });

let itunes: ItunesLog;

test.beforeEach(async ({ page }) => {
  itunes = await mockItunes(page);
});

test('Una predicción acertada abre el detalle sin esperar a la red', async ({ page }) => {
  await page.goto('/');
  await expect(mainList(page)).toBeVisible();

  // El texto entero de una vez y un único resultado.
  await search(page).fill(disgraceland.name);
  await expect(mainList(page).getByRole('link')).toHaveCount(1);
  await expect.poll(() => prefetchedFromNetwork(page)).toBe(1);
  expect(lookups(itunes, disgraceland.id)).toHaveLength(1);

  // A partir de aquí, el lookup ya no responde: lo que se vea sale de lo preparado.
  await page.route('https://itunes.apple.com/lookup**', () => undefined);
  await page.evaluate(() => {
    new MutationObserver(() => {
      const loading =
        document.querySelector('[role="progressbar"]') !== null ||
        (document.querySelector('main')?.textContent ?? '').includes('Cargando');
      if (loading) Reflect.set(window, '__vioCarga', true);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });

  await mainList(page)
    .getByRole('link', { name: new RegExp(disgraceland.name) })
    .click();

  await expect(page.getByRole('heading', { level: 1, name: disgraceland.name })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  expect(await flag(page, '__vioCarga')).toBe(false);
  expect(lookups(itunes, disgraceland.id)).toHaveLength(1);
  expect(await prefetchHits(page)).toBe(1);
});

test('Con el buscador vacío se muestran los podcasts consultados a menudo', async ({ page }) => {
  await page.goto('/');
  await expect(mainList(page)).toBeVisible();
  await openAndReturn(page, songExploder);
  await openAndReturn(page, songExploder);
  await mainList(page)
    .getByRole('link', { name: new RegExp(disgraceland.name) })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: disgraceland.name })).toBeVisible();

  await watchListWithoutSuggestions(page);
  await page.goBack();

  await expect(frequentList(page)).toBeVisible();
  // En el mismo render que la lista: nunca la empuja hacia abajo.
  expect(await flag(page, '__listaSinSugerencias')).toBe(false);
  await expect(frequentList(page).getByRole('link')).toHaveCount(1);
  await expect(frequentList(page).getByRole('link')).toContainText(songExploder.name);

  await search(page).fill('Song');
  await expect(frequentList(page)).toHaveCount(0);
});

test('Borrar el historial quita las sugerencias y deja el foco en el buscador', async ({ page }) => {
  await page.goto('/');
  await expect(mainList(page)).toBeVisible();
  await openAndReturn(page, songExploder);
  await openAndReturn(page, songExploder);
  await expect(frequentList(page)).toBeVisible();

  await page.getByRole('button', { name: 'Borrar historial' }).click();

  await expect(frequentList(page)).toHaveCount(0);
  await expect(search(page)).toBeFocused();
  await expect(page.getByRole('main').getByText('Historial borrado')).toBeAttached();
  expect(await page.evaluate(() => localStorage.getItem('indicast:predict:v1'))).toBeNull();
  await page.reload();
  await expect(mainList(page)).toBeVisible();
  await expect(frequentList(page)).toHaveCount(0);
});

test('al volver de un podcast que pasa a ser frecuente, el foco y la fila siguen donde estaban', async ({
  page,
}) => {
  const middle = top[40];
  if (!middle) throw new Error('Sin datos de prueba');
  await page.goto('/');
  await expect(mainList(page)).toBeVisible();
  const row = mainList(page).getByRole('link', { name: new RegExp(`\\b${middle.name}\\b`) });

  // La segunda vez, al volver aparece «Consultados a menudo» encima, con una copia del enlace.
  for (const visit of [1, 2]) {
    await row.scrollIntoViewIfNeeded();
    const before = await row.boundingBox();
    await row.click();
    await expect(page.getByRole('heading', { level: 1, name: middle.name })).toBeVisible();
    await page.goBack();
    await expect(catalogTitle(page)).toBeVisible();

    await expect(row, `visita ${String(visit)}`).toBeFocused();
    const after = await row.boundingBox();
    // ±1 px: el navegador compensa el desplazamiento con un scroll entero sobre un layout con
    // fracciones, y en Linux redondea distinto (419 frente a 420 en CI). El fallo que se vigila
    // es un salto del alto de la sección nueva, más de 100 px.
    expect(Math.abs((after?.y ?? NaN) - (before?.y ?? NaN)), `visita ${String(visit)}`).toBeLessThanOrEqual(
      1,
    );
  }
  await expect(frequentList(page).getByRole('link')).toHaveCount(1);
});

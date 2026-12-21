import { expect, test, type Page } from '@playwright/test';
import { mockItunes } from './fixtures/itunes';

/** Retiene lo que case con `url` hasta que se llame a la función devuelta. */
async function hold(page: Page, url: string) {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(url, async (route) => {
    await held;
    await route.fallback();
  });
  return release;
}

const holdCatalogRemote = (page: Page) => hold(page, 'http://localhost:3001/remoteEntry.js');
const holdTop = (page: Page) => hold(page, 'https://itunes.apple.com/**/rss/toppodcasts/**');

test('Mientras se descarga el remote del catálogo se ve su esqueleto', async ({ page }) => {
  await mockItunes(page);
  await holdCatalogRemote(page);
  await page.goto('/', { waitUntil: 'commit' });

  const area = page.getByRole('region', { name: 'Catálogo' });
  await expect(area.getByRole('heading', { level: 1, name: 'Top 100 de podcasts de música' })).toBeVisible();
  await expect(area.getByRole('status')).toHaveText('Cargando podcasts…');
  const skeleton = area.locator('.ic-skeleton');
  await expect(skeleton).toHaveAttribute('aria-hidden', 'true');
  await expect(skeleton).toHaveAttribute('inert', '');
  await expect(skeleton.locator('.ic-row')).toHaveCount(12);
  // El hueco del buscador tiene su forma, pero no es un campo: nada que enfocar ni que teclear.
  await expect(area.locator('[inert] ic-search .ic-field')).toBeVisible();
  await expect(area.locator('input, a, button')).toHaveCount(0);
  // Los huesos del shell no brillan: el brillo lo pone el catálogo al llegar (WCAG 2.2.2).
  expect(await skeleton.evaluate((list) => list.getAnimations({ subtree: true }).length)).toBe(0);

  // El tabulador no entra en el armazón y «/» no lleva a ningún sitio.
  await page.keyboard.press('/');
  await expect(page.locator('body')).toBeFocused();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const inMain = await page.evaluate(() => document.activeElement?.closest('main') !== null);
    expect(inMain, `Tab ${String(i + 1)}`).toBe(false);
  }
});

test('Al llegar el remote del catálogo, su esqueleto no cambia de sitio', async ({ page }) => {
  for (const viewport of [
    { width: 360, height: 740 },
    { width: 1280, height: 800 },
  ]) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.setViewportSize(viewport);
    await mockItunes(page);
    const releaseRemote = await holdCatalogRemote(page);
    await holdTop(page);
    await page.goto('/', { waitUntil: 'commit' });

    const title = page.getByRole('heading', { level: 1 });
    const firstRow = page.locator('.ic-skeleton .ic-row').first();
    await expect(title).toHaveText('Top 100 de podcasts de música');
    const before = { title: await title.boundingBox(), row: await firstRow.boundingBox() };

    releaseRemote();
    // El catálogo ya está pintado: su buscador de verdad y su propio esqueleto, esperando los datos.
    await expect(page.getByRole('searchbox', { name: 'Buscar podcast' })).toBeVisible();
    const after = { title: await title.boundingBox(), row: await firstRow.boundingBox() };

    for (const part of ['title', 'row'] as const) {
      const [a, b] = [before[part], after[part]];
      expect(a, `${part} a ${String(viewport.width)} px`).not.toBeNull();
      expect(b?.y, `${part} a ${String(viewport.width)} px`).toBeCloseTo(a?.y ?? NaN, 0);
      expect(b?.x, `${part} a ${String(viewport.width)} px`).toBeCloseTo(a?.x ?? NaN, 0);
      expect(b?.width, `${part} a ${String(viewport.width)} px`).toBeCloseTo(a?.width ?? NaN, 0);
    }
  }
});

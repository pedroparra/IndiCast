import { expect, test, type Page } from '@playwright/test';
import { episodes, isTop, mockItunes, outsider, top, type ItunesLog } from './fixtures/itunes';

/** E2E de las vistas del enunciado (add-podcast-views): navegación, catálogo y detalle. */

interface Diagnostics {
  records: () => { source: string; url: string; mfe: string }[];
}

const songExploder = top[1] ?? top[0];
if (!songExploder) throw new Error('Sin datos de prueba');
const podcastUrl = `/podcast/${songExploder.id}`;
const [withMarkup, plainText] = episodes;
if (!withMarkup || !plainText) throw new Error('Sin episodios de prueba');
/** A media lista: hay que hacer scroll para llegar a él. */
const fortieth = top[39];
if (!fortieth) throw new Error('Sin datos de prueba');

const catalogTitle = (page: Page) =>
  page.getByRole('heading', { level: 1, name: 'Top 100 de podcasts de música' });
const podcastTitle = (page: Page) => page.getByRole('heading', { level: 1, name: songExploder.name });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Buscar podcast' });
const remoteRequests = (page: Page, port: number) => {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith(`http://localhost:${String(port)}/`)) urls.push(r.url());
  });
  return urls;
};
/** Una marca en window desaparece si la página se recarga. */
const markPage = (page: Page) => page.evaluate(() => Reflect.set(window, '__sinRecargar', true));
const notReloaded = (page: Page) => page.evaluate(() => Reflect.get(window, '__sinRecargar') === true);
const dataRecords = (page: Page) =>
  page.evaluate(() => (Reflect.get(window, '__INDICAST_DATA__') as Diagnostics).records());

let itunes: ItunesLog;

test.beforeEach(async ({ page }) => {
  itunes = await mockItunes(page);
});

test.describe('navegación', () => {
  test('Un enlace interno cambia de vista sin recargar la página', async ({ page }) => {
    await page.goto('/');
    await markPage(page);

    await page.getByRole('link', { name: new RegExp(songExploder.name) }).click();

    await expect(podcastTitle(page)).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(podcastUrl);
    expect(await notReloaded(page)).toBe(true);
  });

  test('Atrás y adelante del navegador cambian de vista', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: new RegExp(songExploder.name) }).click();
    await expect(podcastTitle(page)).toBeVisible();
    await markPage(page);

    await page.goBack();
    await expect(catalogTitle(page)).toBeVisible();
    await page.goForward();
    await expect(podcastTitle(page)).toBeVisible();
    expect(await notReloaded(page)).toBe(true);
  });

  test('Abrir directamente la URL de un episodio muestra su detalle', async ({ page }) => {
    await page.goto(`${podcastUrl}/episode/${withMarkup.id}`);

    await expect(page.getByRole('heading', { level: 1, name: withMarkup.title })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Podcast', exact: true })).toContainText(
      songExploder.author,
    );
  });

  test('Navegar entre dos vistas del mismo remote no lo descarga de nuevo', async ({ page }) => {
    const podcastRemote = remoteRequests(page, 3002);
    await page.goto(podcastUrl);
    await expect(podcastTitle(page)).toBeVisible();
    const before = podcastRemote.length;
    expect(before).toBeGreaterThan(0);

    await page.getByRole('link', { name: withMarkup.title }).click();

    await expect(page.getByRole('heading', { level: 1, name: withMarkup.title })).toBeVisible();
    expect(podcastRemote).toHaveLength(before);
  });

  test('Una ruta desconocida muestra una página no encontrada', async ({ page }) => {
    const remotes = [...remoteRequests(page, 3001), ...remoteRequests(page, 3002)];
    await page.goto('/no/existe');

    await expect(page.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeVisible();
    await page.getByRole('link', { name: 'Ir al inicio' }).click();
    await expect(catalogTitle(page)).toBeVisible();
    expect(remotes).toEqual([]);
  });

  test('con el teclado, el foco acaba en el título de la vista nueva', async ({ page }) => {
    await page.goto('/');
    const link = page.getByRole('link', { name: new RegExp(songExploder.name) });
    await link.focus();
    await page.keyboard.press('Enter');

    await expect(podcastTitle(page)).toBeFocused();
    await expect(page).toHaveTitle(`${songExploder.name} · IndiCast`);
  });

  test('Volver atrás devuelve el foco al enlace que se abrió', async ({ page }) => {
    await page.goto('/');
    const link = page.getByRole('list', { name: 'Podcasts' }).getByRole('listitem').nth(39).getByRole('link');
    await link.focus();
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(400);

    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: fortieth.name })).toBeFocused();
    // La vista nueva empieza arriba.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.goBack();

    await expect(link).toBeFocused();
    const after = await page.evaluate(() => window.scrollY);
    expect(Math.abs(after - before)).toBeLessThan(4);
    // Volver no deja ver el aviso de carga del remote.
    await expect(page.getByText('Cargando Catálogo…')).toHaveCount(0);
  });
});

test.describe('catálogo', () => {
  test('Volver de un detalle conserva el filtro', async ({ page }) => {
    await page.goto('/');
    await search(page).fill('exploder');
    await expect(page.getByRole('main').getByRole('status')).toHaveText('1 resultado');

    await page.getByRole('link', { name: new RegExp(songExploder.name) }).click();
    await expect(podcastTitle(page)).toBeVisible();
    await page.goBack();

    await expect(search(page)).toHaveValue('exploder');
    await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(1);
  });

  test('Desde un podcast se vuelve al catálogo con su filtro', async ({ page }) => {
    await page.goto('/');
    await search(page).fill('exploder');
    await expect(page.getByRole('main').getByRole('status')).toHaveText('1 resultado');
    const opened = page.getByRole('list', { name: 'Podcasts' }).getByRole('link');
    await opened.focus();
    await page.keyboard.press('Enter');
    await expect(podcastTitle(page)).toBeFocused();
    const entries = await page.evaluate(() => window.history.length);

    // El enlace va justo antes del título: se llega a él con Mayús+Tab.
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('link', { name: 'Volver al catálogo' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(search(page)).toHaveValue('exploder');
    await expect(page).toHaveURL(/\?q=exploder$/);
    await expect(opened).toHaveCount(1);
    await expect(opened).toBeFocused();
    // Se ha vuelto por el historial: no hay una entrada nueva.
    expect(await page.evaluate(() => window.history.length)).toBe(entries);
  });

  test('Una ráfaga de teclas terminada en Intro filtra la lista', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(100);
    await search(page).focus();

    // Una ráfaga de teclas (menos de 35 ms entre una y otra) terminada en Enter.
    await page.keyboard.type('Disgraceland', { delay: 5 });
    await page.keyboard.press('Enter');

    await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(1);
    await expect(page.getByRole('main').getByRole('status')).toHaveText('1 resultado');
  });

  test('Las portadas lejos de la pantalla no se descargan al abrir la vista', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(100);
    await page.waitForLoadState('networkidle');

    expect(itunes.covers.length).toBeGreaterThan(0);
    expect(itunes.covers.length).toBeLessThan(50);
  });

  test('Cada portada se pide al tamaño en que se muestra', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(100);
    await page.waitForLoadState('networkidle');
    const rendered = await page
      .locator('.ic-list ic-cover img')
      .first()
      .evaluate((img) => img.getBoundingClientRect().width);

    expect(rendered).toBe(44);
    expect(itunes.covers.every((url) => url.endsWith('/88x88bb.webp'))).toBe(true);

    await page.goto(podcastUrl);
    await expect(podcastTitle(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(itunes.covers.at(-1)).toMatch(/\/144x144bb\.webp$/);
  });
});

test.describe('detalle', () => {
  test('el detalle de un podcast lista sus episodios y abre uno', async ({ page }) => {
    await page.goto(podcastUrl);

    await expect(
      page.getByRole('heading', { level: 2, name: `Episodios (${String(episodes.length)})` }),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Podcast', exact: true })).toContainText(
      `Resumen de ${songExploder.name}.`,
    );
    await page.getByRole('link', { name: plainText.title }).click();
    await expect(page.getByRole('heading', { level: 1, name: plainText.title })).toBeVisible();
  });

  test('un podcast fuera del top se abre sin descripción', async ({ page }) => {
    await page.goto(`/podcast/${outsider.id}`);
    await expect(page.getByRole('heading', { level: 1, name: outsider.name })).toBeVisible();
    await expect(page.locator('.ic-podcast__summary')).toHaveCount(0);
  });

  test('El reproductor no descarga audio hasta que se pulsa reproducir', async ({ page }) => {
    await page.goto(`${podcastUrl}/episode/${plainText.id}`);
    const play = page.getByRole('main').getByRole('button', { name: 'Reproducir' });
    await expect(play).toBeVisible();
    expect((await play.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    // Sin reproductor nativo debajo del título: el reproductor es la barra del shell.
    await expect(page.locator('main audio')).toHaveCount(0);
    await page.waitForLoadState('networkidle');

    expect(itunes.audio).toEqual([]);
  });

  test('en un navegador de verdad, un audio bloqueado muestra el aviso y el enlace', async ({ page }) => {
    // El mismo error que da un bloqueador de anuncios. La última ruta registrada manda.
    await page.route('https://audio.example/**', (route) => route.abort('blockedbyclient'));
    await page.goto(`${podcastUrl}/episode/${plainText.id}`);
    const play = page.getByRole('main').getByRole('button', { name: 'Reproducir' });
    await expect(play).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    await play.click();

    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText('No se ha podido cargar el audio.');
    await expect(alert.getByRole('link', { name: 'Abrir el audio en otra pestaña' })).toHaveAttribute(
      'href',
      (await page.evaluate(() => document.querySelector('audio')?.getAttribute('src'))) ?? '',
    );
  });

  test('la descripción saneada llega con formato y sin código', async ({ page }) => {
    const errors: string[] = [];
    const purify: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (r.url().includes('/lazy-purify.')) purify.push(r.url());
    });
    await page.goto(`${podcastUrl}/episode/${withMarkup.id}`);

    const prose = page.locator('.ic-prose');
    await expect(prose.locator('strong')).toHaveText('párrafo');
    await expect(prose.locator('li')).toHaveCount(2);
    // El nombre avisa de que se abre fuera de la app.
    await expect(prose.getByRole('link', { name: 'Web (se abre en otra pestaña)' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(await prose.getByText('trampa').getAttribute('href')).toBeNull();
    expect(await prose.locator('script, img, [style], [onerror]').count()).toBe(0);
    expect(await page.evaluate(() => Reflect.has(window, '__xss'))).toBe(false);
    expect(errors).toEqual([]);
    // Con Sanitizer API nativa (Chromium la tiene), DOMPurify no se descarga (D7).
    const native = await page.evaluate(() => 'setHTML' in Element.prototype);
    expect(purify).toHaveLength(native ? 0 : 1);
  });

  test('Volver de un episodio conserva el orden de la tabla', async ({ page }) => {
    await page.goto(podcastUrl);
    await page.waitForFunction(() => customElements.get('ic-sortable-table') !== undefined);
    const duration = page.getByRole('columnheader', { name: 'Duración' });
    await duration.getByRole('button').click();
    await duration.getByRole('button').click();
    await expect(duration).toHaveAttribute('aria-sort', 'descending');
    await expect(page).toHaveURL(/\?sort=duration-desc$/);

    const first = page.getByRole('table').getByRole('link').first();
    const name = await first.textContent();
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: name ?? '' })).toBeFocused();
    await page.goBack();

    // La tabla vuelve ordenada, con el foco en el episodio abierto y a la vista.
    await expect(duration).toHaveAttribute('aria-sort', 'descending');
    const back = page.getByRole('table').getByRole('link').first();
    await expect(back).toHaveText(name ?? '');
    await expect(back).toBeFocused();
    await expect(back).toBeInViewport();
  });

  test('Desde un episodio se vuelve al podcast con la tabla como estaba', async ({ page }) => {
    await page.goto(podcastUrl);
    await page.waitForFunction(() => customElements.get('ic-sortable-table') !== undefined);
    const duration = page.getByRole('columnheader', { name: 'Duración' });
    await duration.getByRole('button').click();
    await expect(duration).toHaveAttribute('aria-sort', 'ascending');

    const first = page.getByRole('table').getByRole('link').first();
    const name = (await first.textContent()) ?? '';
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();

    const back = page.getByRole('link', { name: 'Volver al podcast' });
    await back.focus();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(new RegExp(`${podcastUrl}\\?sort=duration-asc$`));
    await expect(duration).toHaveAttribute('aria-sort', 'ascending');
    const opened = page.getByRole('table').getByRole('link').first();
    await expect(opened).toHaveText(name);
    await expect(opened).toBeFocused();
    await expect(page.getByText(/^Cargando/)).toHaveCount(0);
  });

  test('el enlace de la barra lateral del episodio también vuelve al podcast como estaba', async ({
    page,
  }) => {
    await page.goto(`${podcastUrl}?sort=duration-desc`);
    const opened = page.getByRole('table').getByRole('link').first();
    const name = (await opened.textContent()) ?? '';
    await opened.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();

    // Desde el título, Mayús+Tab llega primero a la barra lateral.
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('region', { name: 'Podcast' }).getByRole('link')).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(new RegExp(`${podcastUrl}\\?sort=duration-desc$`));
    await expect(opened).toBeFocused();
  });

  test('si se entra por la URL del episodio, «Volver al podcast» lleva al podcast y Atrás al episodio', async ({
    page,
  }) => {
    await page.goto(`${podcastUrl}/episode/${withMarkup.id}`);
    await markPage(page);

    await page.getByRole('link', { name: 'Volver al podcast' }).click();

    await expect(podcastTitle(page)).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`${podcastUrl}$`));
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: withMarkup.title })).toBeVisible();
    expect(await notReloaded(page)).toBe(true);
  });

  test('Los títulos de los episodios se leen completos en una pantalla estrecha', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(podcastUrl);
    const links = page.getByRole('table').getByRole('link');
    await expect(links).toHaveCount(episodes.length);

    const cut = await links.evaluateAll((all) =>
      all.filter((a) => a.scrollWidth > a.clientWidth).map((a) => a.textContent),
    );
    expect(cut).toEqual([]);
    // El título largo ocupa varias líneas, y la tabla no obliga a hacer scroll horizontal.
    const long = await links.filter({ hasText: 'Cómo se grabó' }).boundingBox();
    expect(long?.height).toBeGreaterThan(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('una descripción en texto plano mantiene cada línea en la suya', async ({ page }) => {
    await page.goto(`${podcastUrl}/episode/${plainText.id}`);
    const prose = page.locator('.ic-prose');
    await expect(prose).toHaveText('Línea uno\nLínea dos');
    // Dos líneas de texto ocupan más alto que una.
    const height = await prose.evaluate((el) => el.getBoundingClientRect().height);
    const line = await prose.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(height).toBeGreaterThanOrEqual(line * 2 - 1);
  });
});

test.describe('datos compartidos', () => {
  test('Abrir un episodio desde su podcast no genera peticiones', async ({ page }) => {
    await page.goto(podcastUrl);
    await expect(page.getByRole('region', { name: 'Podcast', exact: true })).toContainText(
      `Resumen de ${songExploder.name}.`,
    );
    await page.waitForLoadState('networkidle');
    const before = itunes.data.length;

    await page.getByRole('link', { name: withMarkup.title }).click();
    await expect(page.getByRole('heading', { level: 1, name: withMarkup.title })).toBeVisible();

    expect(itunes.data).toHaveLength(before);
  });

  test('El catálogo y el detalle comparten la petición del top 100', async ({ page }) => {
    await page.goto(podcastUrl);
    await expect(page.getByRole('region', { name: 'Podcast', exact: true })).toContainText(
      `Resumen de ${songExploder.name}.`,
    );

    await page.getByRole('banner').getByRole('link', { name: 'IndiCast: inicio' }).click();
    await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(100);

    // Dos remotes, cada uno con su copia de la consulta: una sola petición, del primero.
    expect(itunes.data.filter(isTop)).toHaveLength(1);
    const network = (await dataRecords(page)).filter((r) => r.source === 'network' && isTop(r.url));
    expect(network.map((r) => r.mfe)).toEqual(['mf-podcast']);
  });
});

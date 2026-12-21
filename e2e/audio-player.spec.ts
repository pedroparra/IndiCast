import { expect, test, type Page } from '@playwright/test';
import { episodes, mockItunes, top } from './fixtures/itunes';

/**
 * E2E del reproductor que sigue sonando al cambiar de vista (add-persistent-player), con el
 * build de producción y audio de verdad: un WAV silencioso de dos minutos.
 */

function silence(seconds: number, rate = 8000) {
  const samples = seconds * rate;
  const wav = Buffer.alloc(44 + samples);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples, 40);
  wav.fill(128, 44);
  return wav;
}
const AUDIO = silence(120);

const podcast = top[0];
const [first, second] = episodes;
if (!podcast || !first || !second) throw new Error('Sin datos de prueba');
const episodeUrl = (id: string) => `/podcast/${podcast.id}/episode/${id}`;

const bar = (page: Page) => page.getByRole('region', { name: 'Reproductor' });
const nav = (page: Page) => page.getByRole('navigation', { name: 'Secciones' });

const main = (page: Page) => page.getByRole('main');

/** Lo que hace el audio del shell: el único `<audio>` de la página. */
const audioState = (page: Page) =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll('audio')];
    const audio = all[0];
    return {
      count: all.length,
      src: audio?.getAttribute('src') ?? null,
      inMain: audio ? Boolean(audio.closest('main')) : false,
      paused: audio?.paused ?? true,
      time: audio?.currentTime ?? 0,
      pauses: Reflect.get(window, '__pauses') as number,
    };
  });

test.beforeEach(async ({ page }) => {
  await mockItunes(page);
  // Con rangos, como un servidor de audio de verdad: sin ellos, el navegador no puede saltar.
  await page.route('https://audio.example/**', (route) => {
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '');
    const headers = { 'accept-ranges': 'bytes' };
    if (!range) return route.fulfill({ body: AUDIO, contentType: 'audio/wav', headers });
    const start = Number(range[1]);
    const end = range[2] ? Number(range[2]) : AUDIO.length - 1;
    return route.fulfill({
      status: 206,
      body: AUDIO.subarray(start, end + 1),
      contentType: 'audio/wav',
      headers: {
        ...headers,
        'content-range': `bytes ${String(start)}-${String(end)}/${String(AUDIO.length)}`,
      },
    });
  });
  await page.addInitScript(() => {
    // Cada pausa de un audio cuenta: «sin cortes» es que no haya ninguna.
    Reflect.set(window, '__pauses', 0);
    window.addEventListener(
      'pause',
      () => {
        Reflect.set(window, '__pauses', (Reflect.get(window, '__pauses') as number) + 1);
      },
      true,
    );
  });
});

/** Abre un episodio y lo reproduce con su botón; espera a que suene y a que llegue la barra. */
async function playEpisode(page: Page, id: string, { waitForBar = true } = {}) {
  await page.goto(episodeUrl(id));
  const play = main(page).getByRole('button', { name: 'Reproducir' });
  await expect(play).toBeVisible();
  const barCode = waitForBar ? page.waitForResponse((r) => r.url().includes('lazy-player')) : null;
  await play.click();
  await barCode;
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(0.3);
}

test('Al salir del episodio, el audio sigue y la barra lo controla', async ({ page }) => {
  await playEpisode(page, first.id);
  // La barra aparece al pulsar reproducir, también en la página del episodio.
  await expect(bar(page).getByRole('link', { name: first.title })).toBeVisible();

  await nav(page).getByRole('link', { name: 'Catálogo' }).click();
  await expect(page.getByRole('list', { name: 'Podcasts' })).toBeVisible();
  await expect(bar(page).getByRole('link', { name: first.title })).toBeVisible();
  await expect(bar(page)).toContainText(podcast.name);
  // La portada, también en el móvil: se ve de un vistazo qué suena.
  await expect(bar(page).locator('img')).toBeVisible();
  expect(
    await bar(page)
      .locator('img')
      .evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);

  const before = await audioState(page);
  expect(before).toMatchObject({ count: 1, inMain: false, paused: false, pauses: 0 });
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(before.time + 0.5);
  expect((await audioState(page)).pauses).toBe(0);
});

test('Al volver al episodio que suena, su botón lo pausa', async ({ page }) => {
  await playEpisode(page, first.id);
  await nav(page).getByRole('link', { name: 'Catálogo' }).click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(1);
  const away = await audioState(page);

  await bar(page).getByRole('link', { name: first.title }).click();
  await expect(page.getByRole('heading', { level: 1, name: first.title })).toBeVisible();
  await expect(bar(page)).toBeVisible();
  const back = await audioState(page);
  expect(back).toMatchObject({ paused: false, pauses: 0 });
  expect(back.time).toBeGreaterThanOrEqual(away.time);

  await main(page).getByRole('button', { name: 'Pausar' }).click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  await expect(main(page).getByRole('button', { name: 'Reproducir' })).toBeVisible();
  await expect(bar(page).getByRole('button', { name: 'Reproducir' })).toBeVisible();
});

test('Reproducir otro episodio para el anterior', async ({ page }) => {
  await playEpisode(page, first.id);
  await page.getByRole('link', { name: 'Volver al podcast' }).click();
  await expect(bar(page)).toBeVisible();
  await page.getByRole('link', { name: second.title }).click();
  await expect(page.getByRole('heading', { level: 1, name: second.title })).toBeVisible();
  // En la página del segundo, su botón espera sin descargar nada; el primero sigue en la barra.
  await expect(bar(page).getByRole('link', { name: first.title })).toBeVisible();
  expect((await audioState(page)).src).toContain(`${first.id}.mp3`);

  await main(page).getByRole('button', { name: 'Reproducir' }).click();
  await expect(bar(page).getByRole('link', { name: second.title })).toBeVisible();
  const now = await audioState(page);
  expect(now).toMatchObject({ count: 1, inMain: false });
  expect(now.src).toContain(`${second.id}.mp3`);
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);
  await expect(main(page).getByRole('button', { name: 'Pausar' })).toBeVisible();
});

test('Si la barra del reproductor no se descarga, el audio se para al salir del episodio', async ({
  page,
}) => {
  await page.route('**/lazy-player*', (route) => route.abort());
  const failed = page.waitForEvent('requestfailed', (request) => request.url().includes('lazy-player'));
  await playEpisode(page, first.id, { waitForBar: false });
  // La descarga falla enseguida: se espera a que haya fallado.
  await failed;
  await expect(bar(page)).toHaveCount(0);

  await nav(page).getByRole('link', { name: 'Catálogo' }).click();
  await expect(page.getByRole('list', { name: 'Podcasts' })).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  expect(await audioState(page)).toMatchObject({ paused: true });
  await page.getByRole('searchbox', { name: 'Buscar podcast' }).fill(top[3]?.name ?? '');
  await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(1);
});

test('La barra del reproductor se usa con el teclado y no tapa el contenido', async ({ page }) => {
  await playEpisode(page, first.id);
  await page.getByRole('link', { name: 'Volver al podcast' }).click();
  await expect(bar(page)).toBeVisible();
  const height = (await bar(page).boundingBox())?.height ?? Infinity;
  const viewport = page.viewportSize()?.height ?? 0;
  expect(height).toBeLessThan(viewport * 0.12);

  // Con el tabulador, desde la vista hasta la barra.
  let inBar = false;
  for (let i = 0; i < 80 && !inBar; i++) {
    await page.keyboard.press('Tab');
    inBar = await page.evaluate(() => Boolean(document.activeElement?.closest('.ic-player')));
  }
  expect(inBar).toBe(true);
  for (const button of await bar(page).getByRole('button').all()) {
    // «Avanzar» no cabe en el móvil: está en los controles del sistema.
    if (!(await button.isVisible())) continue;
    const box = await button.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }

  const pause = bar(page).getByRole('button', { name: 'Pausar' });
  await pause.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  const resume = bar(page).getByRole('button', { name: 'Reproducir' });
  await expect(resume).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);

  // Al final de la vista, lo último queda por encima de la barra.
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  const last = page.locator('main tbody tr').last();
  const lastBox = await last.boundingBox();
  const barBox = await bar(page).boundingBox();
  if (!lastBox || !barBox) throw new Error('Sin medidas');
  expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(barBox.y);

  // En una pantalla baja (el móvil en horizontal), deja de estar fija: va al final de la página.
  await page.setViewportSize({ width: 740, height: 360 });
  await expect(bar(page)).toHaveCSS('position', 'relative');
});

test('Mientras el audio carga, la barra lo dice', async ({ page }) => {
  // Una red lenta: el audio tarda en llegar. La última ruta registrada manda.
  await page.route('https://audio.example/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.fallback();
  });
  await page.goto(episodeUrl(first.id));
  await main(page).getByRole('button', { name: 'Reproducir' }).click();

  const status = bar(page).getByRole('status');
  await expect(status).toHaveText('Cargando el audio…');
  await expect(bar(page)).toContainText('Cargando el audio…');
  // Ya dice «Pausar»: pulsarlo para la carga.
  await expect(main(page).getByRole('button', { name: 'Pausar' })).toBeVisible();

  await expect(status).toHaveText('', { timeout: 10_000 });
  await expect(bar(page)).toContainText(podcast.name);
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(0.3);
});

test('Saltar a otro punto del episodio desde la barra', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await playEpisode(page, first.id);
  await bar(page).getByRole('button', { name: 'Pausar' }).click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  const start = Math.floor((await audioState(page)).time);

  const seek = bar(page).getByRole('slider', { name: 'Punto del episodio' });
  await expect(seek).toBeVisible();
  await seek.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(async () => Math.floor((await audioState(page)).time)).toBe(start + 10);
  await expect(seek).toHaveAttribute(
    'aria-valuetext',
    new RegExp(`^${String(start + 10)} segundos de 2 minutos$`),
  );
  await expect(bar(page)).toContainText(`0:${String(start + 10).padStart(2, '0')}`);

  // En una pantalla estrecha no cabe, ni avanzar: retroceder sigue ahí, también con teclado.
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(seek).toBeHidden();
  await expect(bar(page).getByRole('button', { name: 'Avanzar 30 segundos' })).toBeHidden();
  await expect(bar(page).getByRole('button', { name: 'Retroceder 15 segundos' })).toBeVisible();
  await expect(bar(page).locator('img')).toBeVisible();
});

test('Cerrar la barra para el audio', async ({ page }) => {
  await playEpisode(page, first.id);
  await nav(page).getByRole('link', { name: 'Catálogo' }).click();
  await expect(bar(page)).toBeVisible();

  await bar(page).getByRole('button', { name: 'Cerrar el reproductor' }).click();
  await expect(bar(page)).toHaveCount(0);
  expect(await audioState(page)).toMatchObject({ paused: true, src: null });
  const focused = await page.evaluate(() => document.activeElement?.tagName ?? null);
  expect(focused).not.toBe('BODY');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('El sistema muestra el episodio que suena y responde a sus controles', async ({ page }) => {
  // Lo que haría el sistema (pantalla de bloqueo, auriculares): llamar a las acciones registradas.
  await page.addInitScript(() => {
    const session = navigator.mediaSession;
    const handlers = new Map<string, MediaSessionActionHandler | null>();
    const original = session.setActionHandler.bind(session);
    session.setActionHandler = (action, handler) => {
      handlers.set(action, handler);
      original(action, handler);
    };
    Reflect.set(window, '__system', (action: MediaSessionAction) => {
      handlers.get(action)?.({ action });
    });
  });
  await playEpisode(page, first.id);
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(1);

  const metadata = await page.evaluate(() => {
    const now = navigator.mediaSession.metadata;
    return now && { title: now.title, artist: now.artist, artwork: now.artwork.map((image) => image.src) };
  });
  expect(metadata?.title).toBe(first.title);
  expect(metadata?.artist).toBe(podcast.name);
  expect(metadata?.artwork).toHaveLength(1);

  await page.evaluate(() => {
    (Reflect.get(window, '__system') as (action: string) => void)('pause');
  });
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  await page.evaluate(() => {
    const audio = document.querySelector('audio');
    if (audio) audio.currentTime = 40;
  });
  await page.evaluate(() => {
    (Reflect.get(window, '__system') as (action: string) => void)('seekbackward');
  });
  await expect.poll(async () => (await audioState(page)).time).toBeCloseTo(25, 0);
});

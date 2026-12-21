import { expect, test, type Page } from '@playwright/test';
import { mockItunes, top } from './fixtures/itunes';

/**
 * E2E de la monitorización de errores (add-error-monitoring), con el build de producción.
 * Playwright sirve otro `monitoring.config.js` con un DSN de `sentry.invalid` e intercepta los
 * envíos: el dominio no existe, así que nada sale de la máquina aunque fallara la intercepción.
 */

interface SentEvent {
  level?: string;
  message?: string;
  tags?: Record<string, string>;
  exception?: { values?: { value?: string }[] };
}

const [podcast] = top;
if (!podcast) throw new Error('Sin datos de prueba');

/** Activa la monitorización con un DSN falso y devuelve los eventos que se envían. */
async function monitoring(page: Page) {
  const events: SentEvent[] = [];
  const chunks: string[] = [];
  await page.route('**/monitoring.config.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "window.__INDICAST_MONITORING__ = { dsn: 'https://e2e@sentry.invalid/1', environment: 'e2e' };",
    }),
  );
  await page.route('https://sentry.invalid/**', async (route) => {
    // Un envelope: una cabecera y, por cada elemento, su cabecera y su contenido.
    const lines = (route.request().postData() ?? '').split('\n');
    lines.forEach((line, i) => {
      if (line.includes('"type":"event"')) events.push(JSON.parse(lines[i + 1] ?? '{}') as SentEvent);
    });
    await route.fulfill({ status: 200, body: '{}' });
  });
  page.on('request', (request) => {
    if (request.url().includes('lazy-monitoring')) chunks.push(request.url());
  });
  return { events, chunks };
}

test.beforeEach(async ({ page }) => {
  await mockItunes(page);
});

test('Un remote que falla se envía con su nombre', async ({ page }) => {
  const { events } = await monitoring(page);
  await page.route('http://localhost:3002/remoteEntry.js', (route) => route.fulfill({ status: 500 }));

  await page.goto(`/podcast/${podcast.id}`);

  // Para la persona, lo de siempre: el aviso en el área del remote.
  await expect(page.getByRole('alert')).toContainText('No se ha podido cargar');
  // Para el equipo, un evento con el nombre del remote.
  await expect.poll(() => events.map((e) => e.tags?.mfe)).toContain('mf-podcast');
  expect(events.find((e) => e.tags?.mfe === 'mf-podcast')).toMatchObject({ level: 'error' });
});

test('Un chunk diferido que no llega se envía como aviso', async ({ page }) => {
  const { events } = await monitoring(page);
  await page.route('**/static/js/async/lazy-ui.*.js', (route) => route.abort());

  await page.goto('/');

  // La app sigue sin los componentes: el HTML que mejoran ya funciona.
  await expect(page.getByRole('list', { name: 'Podcasts' }).getByRole('link')).toHaveCount(100);
  await expect.poll(() => events.length).toBeGreaterThan(0);
  expect(events[0]).toMatchObject({ level: 'warning', tags: { mfe: 'shell' } });
  expect(events[0]?.message).toContain('lazy-ui');
});

test('Sin errores no se descarga el código de monitorización', async ({ page }) => {
  const { events, chunks } = await monitoring(page);

  await page.goto('/');
  await page
    .getByRole('list', { name: 'Podcasts' })
    .getByRole('link', { name: new RegExp(podcast.name) })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: podcast.name })).toBeVisible();
  await page.getByRole('table').getByRole('link').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole('list', { name: 'Podcasts' })).toBeVisible();

  expect(chunks).toEqual([]);
  expect(events).toEqual([]);
});

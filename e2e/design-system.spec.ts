import { expect, test, type Page } from '@playwright/test';
import { mockItunes } from './fixtures/itunes';

// Página de demostración del design system: HTML puro, sin framework (design.md, D8).
const DEMO = 'http://localhost:3009/';
const SHELL = '/';
const REACT_MARKERS = [
  '__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE',
  '__REACT_DEVTOOLS_GLOBAL_HOOK__',
];
const INTERACTIVE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
// Contorno de foco: tinta sobre fondo claro, amarillo sobre la cabecera oscura.
const INK = 'rgb(11, 13, 16)';
const ACCENT = 'rgb(255, 210, 31)';

const componentsReady = (page: Page) =>
  page.waitForFunction(() => customElements.get('ic-sortable-table') !== undefined);

test('Los componentes funcionan en una página sin framework', async ({ page }) => {
  const scripts: Promise<string>[] = [];
  page.on('response', (r) => {
    if (r.request().resourceType() === 'script') scripts.push(r.text());
  });
  await page.goto(DEMO);
  await componentsReady(page);

  // Ningún framework de UI entre los scripts de la página.
  const bodies = await Promise.all(scripts);
  expect(bodies.length).toBeGreaterThan(0);
  for (const marker of REACT_MARKERS) expect(bodies.some((b) => b.includes(marker))).toBe(false);

  // «/» lleva al buscador.
  const search = page.getByRole('searchbox', { name: 'Buscar podcast' });
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await expect(search).toHaveAttribute('aria-keyshortcuts', '/');

  // Una ráfaga de teclas terminada en Enter se registra como código y lo deja en el campo.
  // Antes, la pausa de una persona entre pulsar «/» y lanzar la ráfaga: sin ella, la ráfaga
  // empezaría fuera.
  await page.waitForTimeout(100);
  // Playwright entrega cada tecla con una llamada al navegador: con varios workers a la vez hay
  // pausas de más de 35 ms (medido: el evento llega tarde, no lo retrasa la página), y la ráfaga
  // se partía. El umbral por defecto lo prueban los unitarios con reloj falso (10 ms frente a
  // 150 ms); aquí se amplía para probar la ráfaga en un navegador de verdad sin depender de eso.
  await page.locator('ic-search').evaluate((element) => {
    element.setAttribute('scan-max-interval', '100');
  });
  await page.keyboard.type('8412345678905', { delay: 5 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#rafagas li')).toHaveText(['8412345678905']);
  await expect(search).toHaveValue('8412345678905');

  // La tabla se ordena al pulsar una cabecera, sin que la flecha dibujada entre en el nombre.
  const titles = page.locator('tbody tr td:first-child');
  const duration = page.getByRole('button', { name: 'Duración' });
  await duration.click();
  await expect(page.getByRole('columnheader', { name: 'Duración' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await expect(duration).toHaveAccessibleName('Duración');
  await expect(titles).toHaveText([
    'Hans Zimmer – Dune',
    'Billie Eilish – Birds of a Feather',
    'Aphex Twin – Xtal',
  ]);
  await expect(page.getByRole('status').filter({ hasText: 'Ordenado por' })).toHaveText(
    'Ordenado por Duración, ascendente, 3 filas',
  );
});

test('Los controles miden al menos 44 px', async ({ page }) => {
  const smallTargets = () =>
    page.locator(INTERACTIVE).evaluateAll((elements) =>
      elements
        .filter((el) => el.checkVisibility())
        .map((el) => {
          const { width, height } = el.getBoundingClientRect();
          return { el: el.outerHTML.slice(0, 80), width: Math.round(width), height: Math.round(height) };
        })
        .filter(({ width, height }) => width < 44 || height < 44),
    );

  await page.goto(DEMO);
  await componentsReady(page);
  expect(await smallTargets()).toEqual([]);

  await mockItunes(page);
  await page.goto(SHELL);
  await expect(page.getByRole('link', { name: /Song Exploder/ })).toBeVisible();
  expect(await smallTargets()).toEqual([]);

  // El detalle, con su enlace para volver y la tabla de episodios.
  await page.getByRole('link', { name: /Song Exploder/ }).click();
  await expect(page.getByRole('link', { name: 'Volver al catálogo' })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  expect(await smallTargets()).toEqual([]);
});

test('El foco del teclado siempre es visible', async ({ page }) => {
  // Pantalla baja: la página hace scroll bajo la cabecera fija.
  await page.setViewportSize({ width: 412, height: 420 });
  await page.goto(DEMO);
  await componentsReady(page);
  const count = await page.locator(INTERACTIVE).count();
  expect(count).toBeGreaterThan(5);

  const problems: string[] = [];
  const inspect = async () => {
    const result = await page.evaluate(
      ({ ink, accent }) => {
        const el = document.activeElement;
        if (!(el instanceof HTMLElement) || el === document.body) return null;
        // Los campos dibujan el foco en su contenedor (.ic-field:focus-within).
        const ring = el.closest('.ic-field') ?? el;
        const style = getComputedStyle(ring);
        const color = el.closest('.ic-header') ? accent : ink;
        const outline =
          style.outlineStyle === 'solid' &&
          Number.parseFloat(style.outlineWidth) >= 3 &&
          style.outlineColor === color;
        const rect = el.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        const covered = !(hit && (el === hit || el.contains(hit)));
        return { el: el.outerHTML.slice(0, 60), outline, covered };
      },
      { ink: INK, accent: ACCENT },
    );
    if (!result) return;
    if (!result.outline) problems.push(`sin contorno de foco: ${result.el}`);
    if (result.covered) problems.push(`tapado: ${result.el}`);
  };

  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab');
    await inspect();
  }
  // Y hacia atrás desde el final, que es cuando la cabecera fija puede tapar el foco.
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, document.body.scrollHeight);
  });
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Shift+Tab');
    await inspect();
  }

  expect(problems).toEqual([]);
});

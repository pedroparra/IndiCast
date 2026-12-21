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

test.describe('iconos y movimiento', () => {
  /** Retiene el top 100 hasta que se llame a la función devuelta: así se ve el esqueleto. */
  async function holdTop(page: Page) {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('https://itunes.apple.com/**/rss/toppodcasts/**', async (route) => {
      await held;
      await route.fallback();
    });
    return release;
  }
  const pseudo = (page: Page, selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => {
        const before = getComputedStyle(el, '::before');
        return { mask: before.maskImage, fill: before.backgroundColor, color: getComputedStyle(el).color };
      });

  test('Los iconos no hacen peticiones y siguen el color del texto', async ({ page }) => {
    const icons: string[] = [];
    page.on('request', (r) => {
      if (/\.svg(\?|$)/.test(r.url())) icons.push(r.url());
    });
    await mockItunes(page);
    await page.goto(SHELL);
    await expect(page.getByRole('searchbox', { name: 'Buscar podcast' })).toBeVisible();

    const lupa = await pseudo(page, '.ic-field');
    expect(lupa.mask).toMatch(/^url\("data:image\/svg\+xml,/);
    expect(lupa.fill).toBe(lupa.color);
    expect(icons).toEqual([]);
  });

  test('Los iconos no cambian el nombre accesible', async ({ page }) => {
    await mockItunes(page);
    await page.route('https://itunes.apple.com/lookup**', (route) => route.fulfill({ status: 500 }));
    await page.goto('/podcast/1000001/episode/9100000');

    const back = page.getByRole('link', { name: 'Volver al podcast' });
    const retry = page.getByRole('button', { name: 'Reintentar' });
    await expect(retry).toBeVisible({ timeout: 15_000 });
    await expect(back).toHaveAccessibleName('Volver al podcast');
    await expect(retry).toHaveAccessibleName('Reintentar');
    // Y los dos llevan icono.
    expect((await pseudo(page, '.ic-back')).mask).toMatch(/^url\("data:/);
    expect((await pseudo(page, '[data-icon="retry"]')).mask).toMatch(/^url\("data:/);
  });

  test('Con colores forzados los iconos se ven', async ({ page }) => {
    await mockItunes(page);
    await page.route('https://itunes.apple.com/lookup**', (route) => route.fulfill({ status: 500 }));
    /** Luminancia relativa de un color `rgb()`, para el contraste de WCAG. */
    const contrast = (a: string, b: string) => {
      const lum = (color: string) => {
        const [r = 0, g = 0, b = 0] = (color.match(/\d+(\.\d+)?/g) ?? []).map(Number).map((c) => {
          const s = c / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
    };
    for (const colorScheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ forcedColors: 'active', colorScheme });
      await page.goto('/podcast/1000001');
      await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible({ timeout: 15_000 });
      await page.context().setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event('offline')));
      await expect(page.locator('ic-network-status[offline]')).toBeAttached();
      for (const selector of ['.ic-back', '[data-icon="retry"]', 'ic-network-status[offline]']) {
        const { fill, canvas } = await page
          .locator(selector)
          .first()
          .evaluate((el) => {
            // El fondo sobre el que se ve: el del primer antepasado que lo tenga.
            let node: Element | null = el;
            let canvas = 'rgba(0, 0, 0, 0)';
            while (node && /rgba\(0, 0, 0, 0\)|transparent/.test(canvas)) {
              canvas = getComputedStyle(node).backgroundColor;
              node = node.parentElement;
            }
            return { fill: getComputedStyle(el, '::before').backgroundColor, canvas };
          });
        expect(contrast(fill, canvas), `${selector} en esquema ${colorScheme}`).toBeGreaterThanOrEqual(3);
      }
      await page.context().setOffline(false);
    }
  });

  test('Las vistas aparecen con un fundido breve', async ({ page }) => {
    await mockItunes(page);
    await page.goto(SHELL);
    const list = page.getByRole('list', { name: 'Podcasts' });
    await expect(list).toBeVisible();

    const { name, duration } = await list.evaluate((el) => {
      const style = getComputedStyle(el);
      return { name: style.animationName, duration: Number.parseFloat(style.animationDuration) };
    });
    expect(name).not.toBe('none');
    expect(duration).toBeGreaterThan(0);
    expect(duration).toBeLessThanOrEqual(0.2);
  });

  test('El brillo de los esqueletos se para solo', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await mockItunes(page);
    await holdTop(page);
    await page.goto(SHELL);
    const shape = page.locator('.ic-skeleton .ic-row__title').first();
    await expect(shape).toBeAttached();
    const { image, count, duration } = await shape.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        image: style.backgroundImage,
        count: Number(style.animationIterationCount),
        duration: Number.parseFloat(style.animationDuration),
      };
    });
    expect(image).toContain('gradient');
    expect(Number.isFinite(count)).toBe(true);
    expect(count * duration).toBeLessThan(5);
  });

  test('Con movimiento reducido no hay fundido ni brillo', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockItunes(page);
    const release = await holdTop(page);
    await page.goto(SHELL);

    const shape = page.locator('.ic-skeleton .ic-row__title').first();
    await expect(shape).toBeAttached();
    const still = await shape.evaluate((el) => {
      const style = getComputedStyle(el);
      return { image: style.backgroundImage, tone: style.backgroundColor };
    });
    expect(still.image).toBe('none');
    expect(still.tone).not.toBe('rgba(0, 0, 0, 0)');

    release();
    const list = page.getByRole('list', { name: 'Podcasts' });
    await expect(list).toBeVisible();
    // Ni siquiera una animación acortada: con movimiento reducido el fundido no existe.
    expect(await list.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
});

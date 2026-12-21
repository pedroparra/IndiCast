import { expect, test } from '@playwright/test';
import { mockItunes } from './fixtures/itunes';

/**
 * Playwright lanza Chromium con `--disable-ipc-flooding-protection`, que quita el límite de
 * unas 200 llamadas a la History API cada 10 s. Fuera de Playwright, Chrome sí lo tiene: aquí se
 * vuelve a activar (add-podcast-views, D5).
 */
test.use({ launchOptions: { ignoreDefaultArgs: ['--disable-ipc-flooding-protection'] } });

test('Muchas ráfagas de teclas seguidas no bloquean el buscador', async ({ page }) => {
  await mockItunes(page);
  const throttled: string[] = [];
  page.on('console', (message) => {
    if (/throttling navigation/i.test(message.text())) throttled.push(message.text());
  });
  await page.goto('/');
  const list = page.getByRole('list', { name: 'Podcasts' });
  await expect(list.getByRole('link')).toHaveCount(100);
  const input = page.getByRole('searchbox', { name: 'Buscar podcast' });
  await input.focus();

  // Veinte códigos de 13 dígitos, cada uno en una ráfaga: 300 pulsaciones en pocos segundos.
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type(String(8_400_000_000_000 + i), { delay: 5 });
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Disgraceland', { delay: 5 });

  await expect(input).toHaveValue('Disgraceland');
  await expect(list.getByRole('link')).toHaveCount(1);
  await expect(page).toHaveURL(/\?q=Disgraceland$/);
  expect(throttled).toEqual([]);
});

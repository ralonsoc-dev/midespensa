import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ROUTES = ['inicio', 'menu', 'compra', 'despensa', 'recetas', 'gastos', 'ajustes'];

for (const colorScheme of ['light', 'dark'] as const) {
  test(`todas las pantallas son accesibles y no dan errores (${colorScheme})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });

    for (const route of ROUTES) {
      await page.goto(`/${route}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `desbordamiento horizontal en ${route}`).toBe(0);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations, route).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test('se navega a todos los destinos', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/inicio$/);

  await page.getByRole('link', { name: 'Despensa', exact: true }).click();
  await expect(page).toHaveTitle('Despensa · MiDespensa');
  await expect(page.getByRole('link', { name: 'Despensa', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );

  if (isMobile) await page.getByRole('button', { name: 'Más opciones' }).click();
  await page.getByRole('link', { name: 'Gastos' }).click();
  await expect(page).toHaveURL(/\/gastos$/);
  if (isMobile) await expect(page.getByRole('link', { name: 'Gastos' })).toBeHidden();
});

test('el tema elegido se conserva al recargar', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/ajustes');
  await page.getByText('Oscuro', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('el enlace para saltar al contenido mueve el foco', async ({ page }) => {
  await page.goto('/recetas');
  await page.getByRole('link', { name: 'Saltar al contenido' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await expect(page).toHaveURL(/\/recetas$/);
});

test('la aplicación abre sin conexión tras la primera visita', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Playwright solo admite service workers en Chromium.');
  await page.goto('/inicio');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Angular precarga tras unos 5 s sin peticiones. Se consulta solo la caché para no reiniciar esa espera.
  const manifest = await (await page.request.get('/ngsw.json')).json();
  const urls: string[] = manifest.assetGroups[0].urls;
  expect(urls).toContain('/index.html');
  await expect
    .poll(
      () =>
        page.evaluate(async (all) => {
          const cached = await Promise.all(all.map((url) => caches.match(url)));
          return cached.filter(Boolean).length;
        }, urls),
      { timeout: 20_000 },
    )
    .toBe(urls.length);
  await context.setOffline(true);
  await page.goto('/despensa');
  await expect(page.getByRole('heading', { level: 1, name: 'Despensa' })).toBeVisible();
});

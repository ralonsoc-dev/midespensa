import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible } from './support/quality';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`las páginas públicas son accesibles y no dan errores (${colorScheme})`, async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const route of ['acceso', 'recuperar', 'confirmar', 'invitacion']) {
      await page.goto(`/${route}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
    expect(errors).toEqual([]);
  });
}

test('sin sesión, cualquier pantalla lleva al acceso', async ({ page }) => {
  for (const route of [
    '',
    'registro',
    'compra',
    'ajustes/hogar',
    'bienvenida',
    'nueva-contrasena',
  ]) {
    await page.goto(`/${route}`);
    await expect(page).toHaveURL(/\/acceso$/);
  }
});

test('el acceso explica qué falta antes de enviar nada', async ({ page }) => {
  await page.goto('/acceso');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Escribe tu correo.')).toBeVisible();
  await expect(page.getByText('Escribe tu contraseña.')).toBeVisible();
});

test('la aplicación abre sin conexión tras la primera visita', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Playwright solo admite service workers en Chromium.');
  await page.goto('/acceso');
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
  await page.goto('/recuperar');
  await expect(page.getByRole('heading', { level: 1, name: 'Recuperar el acceso' })).toBeVisible();
});

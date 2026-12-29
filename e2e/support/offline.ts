import { Page, expect } from '@playwright/test';

/** Espera a que el service worker haya guardado toda la aplicación. */
export async function appCached(page: Page): Promise<void> {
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
}

import { randomUUID } from 'node:crypto';
import { Page, expect, test } from '@playwright/test';
import { appCached } from './support/offline';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { expectAccessible } from './support/quality';

async function openList(page: Page): Promise<{ listId: string }> {
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const listId = randomUUID();
  const line = { household_id: householdId, shopping_list_id: listId };
  await api.from('shopping_lists').insert({ id: listId, household_id: householdId, name: 'Súper' });
  const { error } = await api.from('shopping_list_items').insert([
    { ...line, description: 'Pan', needed_quantity: 2, unit_code: 'unit' },
    { ...line, description: 'Pilas' },
  ]);
  expect(error).toBeNull();
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto(`/compra/${listId}`);
  await expect(page.getByRole('checkbox', { name: 'Pan' })).toBeVisible();
  return { listId };
}

const copy = (page: Page) =>
  page.evaluate(() => localStorage.getItem('midespensa.offline-list') ?? '');

test('RF-607: sin conexión se abre la última lista, solo para leer', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Playwright solo admite service workers en Chromium.');
  test.slow();
  const { listId } = await openList(page);
  await page.getByRole('checkbox', { name: 'Pilas' }).check();
  await expect.poll(() => copy(page)).toContain('"checked":true');
  await appCached(page);

  await context.setOffline(true);
  await expect(page.getByText('Sin conexión: no se guardarán los cambios.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Pan' })).toBeVisible();

  // Al abrir la aplicación de nuevo.
  await page.goto('/');
  await expect(page).toHaveURL(/\/sin-conexion$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Súper' })).toBeVisible();
  await expect(page.getByRole('status').first()).toContainText(
    /Sin conexión\.\s+Copia del .*no cambiarla/,
  );
  await expect(page.getByRole('listitem').filter({ hasText: 'Pan' })).toContainText('2 ud.');
  await expect(page.getByRole('listitem').filter({ hasText: 'Pilas' })).toContainText(
    'En el carro',
  );
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Volver a conectar' }).click();
  await expect(page.getByText('Todavía no hay conexión.')).toBeVisible();

  await context.setOffline(false);
  await page.getByRole('button', { name: 'Volver a conectar' }).click();
  await expect(page).toHaveURL(new RegExp(`/compra/${listId}$`));
  await expect(page.getByRole('checkbox', { name: 'Pilas' })).toBeChecked();
});

test.describe('sin service worker', () => {
  // El service worker envía las peticiones por su cuenta y la prueba no podría cortarlas.
  test.use({ serviceWorkers: 'block' });

  test('RF-607: con mala cobertura y la sesión caducada también se abre, y se borra al salir', async ({
    page,
  }) => {
    test.slow();
    await openList(page);
    await expect.poll(() => copy(page)).toContain('Pilas');

    // Hay red, pero el servidor no responde y la sesión no se puede renovar.
    const backend = /:54321\//;
    await page.route(backend, () => undefined);
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token')) ?? '';
      const session = JSON.parse(localStorage.getItem(key) ?? '{}');
      localStorage.setItem(key, JSON.stringify({ ...session, expires_at: 1 }));
    });
    await page.goto('/inicio');
    await expect(page).toHaveURL(/\/sin-conexion$/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Súper' })).toBeVisible();

    // Al volver la cobertura la sesión sigue abierta.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.getByRole('button', { name: 'Volver a conectar' }).click();
    await expect(page.getByRole('checkbox', { name: 'Pan' })).toBeVisible();

    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/acceso$/);
    expect(await copy(page)).toBe('');
    await page.goto('/sin-conexion');
    await expect(
      page.getByText('No hay ninguna lista guardada en este dispositivo.'),
    ).toBeVisible();
  });
});

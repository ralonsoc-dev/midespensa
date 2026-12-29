import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

/** Fecha AAAA-MM-DD en la zona horaria del hogar. */
function day(offset: number): string {
  return new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', {
    timeZone: 'Europe/Madrid',
  });
}

async function pantry() {
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data } = await api
    .from('products')
    .select('id')
    .eq('household_id', householdId)
    .eq('name', 'Pechuga de pollo')
    .single();
  if (!data) throw new Error('Falta el producto');
  return { ana, api, productId: data.id };
}

test('RF-403 a RF-406: añadir, gastar, ajustar, tirar y ver el historial', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const { ana, api, productId } = await pantry();
  await api.from('products').update({ min_stock: 400 }).eq('id', productId);
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/despensa');
  await page.getByRole('radio', { name: 'Stock bajo' }).check();
  await page.getByRole('link', { name: 'Pechuga de pollo' }).click();
  await expect(page.getByText('No queda nada')).toBeVisible();

  const dialog = page.getByRole('dialog');
  const available = page.getByTestId('available');
  const add = async (quantity: string, unit: string, expiresOn: string) => {
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(dialog.getByLabel('Cantidad')).toBeFocused();
    await dialog.getByLabel('Cantidad').fill(quantity);
    await dialog.getByLabel('Unidad').selectOption(unit);
    await dialog.getByLabel('Caducidad').fill(expiresOn);
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toBeHidden();
  };

  // Propone la ubicación y la caducidad del producto, y no guarda sin cantidad.
  await page.getByRole('button', { name: 'Añadir', exact: true }).click();
  await expect(dialog.getByLabel('Ubicación')).toHaveValue(/.+/);
  await expect(dialog.getByLabel('Caducidad')).toHaveValue(day(3));
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByText('Escribe una cantidad.')).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await add('0.5', 'kg', day(10));
  await expect(available).toHaveText('500 g');
  await add('200', 'g', day(1));
  await expect(available).toHaveText('700 g');
  await add('300', 'g', day(-1));
  await expect(page.getByText('Caducado: 300 g')).toBeVisible();
  await expect(available).toHaveText('700 g');
  await expectAccessible(page);

  // RN-04: gasta antes lo que caduca mañana. RN-05: lo caducado se queda.
  const lots = page.getByRole('main').getByRole('listitem');
  await page.getByRole('button', { name: 'Gastar' }).click();
  await dialog.getByLabel('Cantidad').fill('701');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByText('No hay tanta cantidad disponible.')).toBeVisible();
  await dialog.getByLabel('Cantidad').fill('250');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(available).toHaveText('450 g');
  await expect(lots).toHaveCount(2);

  await lots.nth(0).getByRole('button', { name: 'Tirar' }).click();
  await expect(dialog.getByLabel('Cantidad')).toHaveValue('300');
  await expect(dialog.getByLabel('Motivo')).toHaveValue('expired');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(lots).toHaveCount(1);

  await lots.nth(0).getByRole('button', { name: 'Ajustar' }).click();
  await dialog.getByLabel('Cantidad real que queda').fill('350');
  await dialog.getByLabel('Motivo').fill('Recuento');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(available).toHaveText('350 g');
  await expect(page.getByText('Stock bajo')).toBeVisible();

  await lots.nth(0).getByRole('button', { name: 'Cambiar' }).click();
  await dialog.getByLabel('Ubicación').selectOption('Congelador');
  await dialog.getByLabel('Caducidad').fill('');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(lots.nth(0)).toContainText('Congelador · Sin caducidad');

  // El historial explica todos los cambios y se puede filtrar.
  await page.getByRole('link', { name: 'Historial' }).click();
  await expect(page.getByLabel('Producto')).toHaveValue(productId);
  await expect(lots).toHaveCount(7);
  await expect(lots.first()).toContainText('Ajuste · Recuento');
  await expect(lots.first()).toContainText('-100 g');
  await expect(lots.first()).toContainText('Ana');
  await expectAccessible(page);
  await page.getByLabel('Tipo').selectOption('Desperdicio');
  await expect(lots).toHaveCount(1);
  await expect(lots.first()).toContainText('Ha caducado');
  await page.getByLabel('Hasta').fill(day(-2));
  await expect(page.getByText('No hay movimientos')).toBeVisible();

  // Con existencias no se puede archivar.
  await page.goto(`/despensa/productos/${productId}/editar`);
  expect(errors.filter((e) => !e.includes('400'))).toEqual([]);
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page.getByText('Todavía quedan existencias.')).toBeVisible();
});

test.describe('sin service worker', () => {
  // El service worker envía las peticiones por su cuenta y la prueba no podría cortarlas.
  test.use({ serviceWorkers: 'block' });

  test('RN-23: si se pierde la respuesta, reintentar no duplica la entrada', async ({ page }) => {
    const { ana, productId } = await pantry();
    await signIn(page, ana);
    await expect(page).toHaveURL(/\/inicio$/);
    await page.goto(`/despensa/productos/${productId}`);
    let calls = 0;
    await page.route('**/rpc/add_stock', async (route) => {
      calls += 1;
      // La primera vez el servidor guarda, pero la respuesta no llega.
      if (calls === 1) {
        await route.fetch();
        await route.abort();
      } else await route.continue();
    });
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await dialog.getByLabel('Cantidad').fill('500');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog.getByText('No hay conexión con el servidor.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('available')).toHaveText('500 g');
    expect(calls).toBe(2);
  });
});

test('RN-03 y RN-23: las operaciones simultáneas no gastan de más ni se repiten', async () => {
  const { api, productId } = await pantry();
  const available = async () => {
    const { data } = await api
      .from('inventory_lots')
      .select('quantity')
      .eq('product_id', productId);
    return (data ?? []).reduce((sum, lot) => sum + lot.quantity, 0);
  };
  const consume = (key: string) =>
    api.rpc('consume_stock', {
      p_key: key,
      p_product_id: productId,
      p_quantity: 100,
      p_unit_code: 'g',
    });

  // La misma clave ocho veces a la vez: una sola entrada y la misma respuesta.
  const key = randomUUID();
  const entries = await Promise.all(
    Array.from({ length: 8 }, () =>
      api.rpc('add_stock', {
        p_key: key,
        p_product_id: productId,
        p_quantity: 550,
        p_unit_code: 'g',
      }),
    ),
  );
  expect(entries.map((r) => r.error)).toEqual(Array(8).fill(null));
  expect(new Set(entries.map((r) => JSON.stringify(r.data))).size).toBe(1);
  expect(await available()).toBe(550);

  // Doce consumos distintos a la vez: solo caben cinco.
  const results = await Promise.all(Array.from({ length: 12 }, () => consume(randomUUID())));
  expect(results.filter((r) => !r.error)).toHaveLength(5);
  expect(new Set(results.flatMap((r) => (r.error ? [r.error.message] : [])))).toEqual(
    new Set(['insufficient_stock']),
  );
  expect(await available()).toBe(50);
});

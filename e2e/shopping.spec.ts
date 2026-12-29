import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(
    Date.now() + offset * 86_400_000,
  );

async function home() {
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  return { ana, api, householdId };
}

test('RF-602 y RN-19: crear la lista desde el menú, completarla y actualizarla', async ({
  page,
}) => {
  test.slow();
  const errors = collectErrors(page);
  const { ana, api, householdId } = await home();
  const { data } = await api
    .from('products')
    .select('id, name')
    .eq('household_id', householdId)
    .in('name', ['Arroz', 'Cebolla']);
  const product = (name: string) => data?.find((p) => p.name === name)?.id ?? '';
  const recipeId = randomUUID();
  await api.rpc('save_recipe', {
    p_household_id: householdId,
    p_id: recipeId,
    p_data: {
      title: 'Risotto',
      servings: 4,
      ingredients: [
        { product_id: product('Arroz'), quantity: 400, unit_code: 'g' },
        { product_id: product('Cebolla'), quantity: 1, unit_code: 'unit' },
      ],
    },
  });
  const plan = async (offset: number) => {
    const { error } = await api.from('meal_plan_entries').insert({
      household_id: householdId,
      entry_date: day(offset),
      meal_type: 'dinner',
      recipe_id: recipeId,
      servings: 6,
    });
    expect(error).toBeNull();
  };
  await plan(1);
  await api.rpc('add_stock', {
    p_key: randomUUID(),
    p_product_id: product('Arroz'),
    p_quantity: 100,
    p_unit_code: 'g',
  });

  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/compra');
  await page.getByRole('button', { name: 'Crear desde el menú' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Primer día')).toHaveValue(day(0));
  await dialog.getByLabel('Último día').fill(day(-1));
  await dialog.getByRole('button', { name: 'Crear lista' }).click();
  await expect(dialog.getByText('Tiene que ser igual o posterior al primer día.')).toBeVisible();
  await expectAccessible(page);
  await dialog.getByLabel('Último día').fill(day(6));
  await dialog.getByRole('button', { name: 'Crear lista' }).click();

  // 600 g menos los 100 que hay; 1,5 cebollas son 2 (RN-12).
  await expect(page.getByRole('heading', { level: 1, name: /^Compra del/ })).toBeVisible();
  const row = (name: string) => page.getByRole('listitem').filter({ hasText: name });
  await expect(row('Arroz')).toContainText(/0,5 kg|500 g/);
  await expect(row('Arroz')).toContainText('Para: Risotto');
  await expect(row('Cebolla')).toContainText('2 ud.');

  // Un producto del catálogo, con cantidad, y un texto libre.
  const picker = page.getByLabel('Añadir a la lista');
  await picker.fill('leche');
  await page.getByRole('button', { name: 'Leche', exact: true }).click();
  await expect(row('Leche')).toBeVisible();
  await picker.fill('Pilas');
  await page.getByRole('button', { name: 'Añadir «Pilas»' }).click();
  await expect(page.getByRole('heading', { name: 'Sin categoría' })).toBeVisible();
  await page.getByRole('button', { name: 'Cambiar Leche' }).click();
  await dialog.getByLabel('Cantidad (si quieres)').fill('2');
  await dialog.getByLabel('Unidad', { exact: true }).selectOption({ label: 'l' });
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(row('Leche')).toContainText('2 l');
  await picker.fill('pilas');
  await picker
    .locator('..')
    .getByRole('button', { name: /Añadir/ })
    .click();
  await expect(page.getByText('Ya estaba en la lista.')).toBeVisible();

  // Marcar no toca el stock y se conserva al recargar.
  await page.getByRole('checkbox', { name: /Cebolla/ }).check();
  await page.getByRole('checkbox', { name: /Pilas/ }).check();
  await expect(page.getByText('2 de 4 en el carro')).toBeVisible();
  await expectAccessible(page);
  await expect
    .poll(async () => {
      const { data } = await api.from('shopping_list_items').select('id').eq('is_checked', true);
      return data?.length;
    })
    .toBe(2);
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /Cebolla/ })).toBeChecked();

  // Otra comida: se actualiza lo pendiente sin perder lo demás.
  await plan(2);
  await page.getByRole('button', { name: 'Actualizar desde el menú' }).click();
  await expect(dialog.getByLabel('Último día')).toHaveValue(day(6));
  await dialog.getByRole('button', { name: 'Actualizar lista' }).click();
  await expect(page.getByText('Lista actualizada con tu menú.')).toBeVisible();
  await expect(row('Arroz')).toContainText(/1,1 kg|1100 g/);
  await expect(row('Cebolla')).toHaveCount(2);
  await expect(row('Leche')).toContainText('2 l');
  await expect(page.getByRole('checkbox', { name: /Pilas/ })).toBeChecked();
  const { data: lots } = await api.from('inventory_lots').select('quantity');
  expect(lots).toEqual([{ quantity: 100 }]);

  // Archivar la deja en solo lectura; eliminar la borra.
  await page.getByRole('button', { name: 'Opciones', exact: true }).click();
  await dialog.getByRole('button', { name: 'Archivar lista' }).click();
  await expect(page.getByText('Está archivada')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Pilas/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Opciones', exact: true }).click();
  await dialog.getByRole('button', { name: 'Eliminar lista' }).click();
  await dialog.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await expect(page).toHaveURL(/\/compra$/);
  await expect(page.getByText('Compra solo lo que falta')).toBeVisible();
  expect(errors).toEqual([]);
});

test('RF-604: lo que cambia otra persona aparece en menos de 2 segundos', async ({ page }) => {
  test.slow();
  const { ana, api, householdId } = await home();
  const listId = randomUUID();
  await api.from('shopping_lists').insert({ id: listId, household_id: householdId, name: 'Súper' });
  const item = (description: string) => ({
    household_id: householdId,
    shopping_list_id: listId,
    description,
  });
  await api.from('shopping_list_items').insert(item('Pan'));
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  const connected = page.waitForEvent('websocket').then((socket) =>
    socket.waitForEvent('framereceived', {
      predicate: ({ payload }) => `${payload}`.includes('"status":"ok"'),
    }),
  );
  await page.goto(`/compra/${listId}`);
  await expect(page.getByRole('checkbox', { name: 'Pan' })).not.toBeChecked();
  await connected;

  const soon = { timeout: 2000 };
  await api.from('shopping_list_items').insert(item('Huevos'));
  await expect(page.getByRole('checkbox', { name: 'Huevos' })).toBeVisible(soon);
  await api.from('shopping_list_items').update({ is_checked: true }).eq('description', 'Pan');
  await expect(page.getByRole('checkbox', { name: 'Pan' })).toBeChecked(soon);
  await api.from('shopping_list_items').delete().eq('description', 'Huevos');
  await expect(page.getByRole('checkbox', { name: 'Huevos' })).toHaveCount(0, soon);
});

test.describe('sin service worker', () => {
  // El service worker envía las peticiones por su cuenta y la prueba no podría cortarlas.
  test.use({ serviceWorkers: 'block' });

  test('RF-604: sin conexión se conserva lo que se veía y al volver se actualiza', async ({
    page,
  }) => {
    const { ana, api, householdId } = await home();
    const listId = randomUUID();
    await api
      .from('shopping_lists')
      .insert({ id: listId, household_id: householdId, name: 'Súper' });
    const add = async (description: string) => {
      const { error } = await api
        .from('shopping_list_items')
        .insert({ household_id: householdId, shopping_list_id: listId, description });
      expect(error).toBeNull();
    };
    await add('Pan');
    await signIn(page, ana);
    await expect(page).toHaveURL(/\/inicio$/);
    await page.goto(`/compra/${listId}`);
    const bread = page.getByRole('checkbox', { name: 'Pan' });
    await expect(bread).toBeVisible();

    // Una marca que no se guarda se deshace.
    await page.route('**/rest/v1/**', (route) => route.abort());
    await bread.click();
    await expect(page.getByText(/No hay conexión con el servidor/)).toBeVisible();
    await expect(bread).not.toBeChecked();
    await add('Café');
    await expect(bread).toBeVisible();

    await page.unroute('**/rest/v1/**');
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByRole('checkbox', { name: 'Café' })).toBeVisible();
  });
});

test('los avisos de un hogar no llegan a quien no pertenece a él', async () => {
  const { api, householdId } = await home();
  const intruder = await apiAs(await createPerson('Carla'));
  const status = await new Promise<string>((resolve) => {
    intruder
      .channel(`household:${householdId}`, { config: { private: true } })
      .subscribe((state) => resolve(state));
  });
  expect(status).toBe('CHANNEL_ERROR');
  const member = await new Promise<string>((resolve) => {
    api
      .channel(`household:${householdId}`, { config: { private: true } })
      .subscribe((state) => resolve(state));
  });
  expect(member).toBe('SUBSCRIBED');
  await Promise.all([intruder.removeAllChannels(), api.removeAllChannels()]);
});

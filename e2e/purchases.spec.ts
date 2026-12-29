import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(
    Date.now() + offset * 86_400_000,
  );

async function listWith(lines: { product?: string; text?: string; checked?: boolean }[]) {
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data: products } = await api
    .from('products')
    .select('id, name')
    .eq('household_id', householdId);
  const listId = randomUUID();
  await api.from('shopping_lists').insert({ id: listId, household_id: householdId, name: 'Súper' });
  const ids: string[] = [];
  for (const { product, text, checked } of lines) {
    const id = randomUUID();
    ids.push(id);
    const { error } = await api.from('shopping_list_items').insert({
      id,
      household_id: householdId,
      shopping_list_id: listId,
      ...(product ? { product_id: products?.find((p) => p.name === product)?.id ?? null } : {}),
      ...(text ? { description: text } : {}),
    });
    expect(error).toBeNull();
    if (checked) await api.from('shopping_list_items').update({ is_checked: true }).eq('id', id);
  }
  return { ana, api, listId, ids };
}

test('RF-605 a RF-702: anotar, confirmar una compra parcial y consultarla', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const { ana, api, listId } = await listWith([
    { product: 'Arroz' },
    { product: 'Leche' },
    { text: 'Pilas' },
    { text: 'Velas' },
  ]);
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto(`/compra/${listId}`);
  const dialog = page.getByRole('dialog');

  // RF-605: se anota mientras se compra.
  await expect(page.getByRole('button', { name: 'Confirmar compra' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cambiar Arroz' }).click();
  await dialog.getByLabel('Cantidad comprada').fill('2');
  await dialog.getByLabel('Unidad comprada').selectOption({ label: 'kg' });
  await dialog.getByLabel('Precio total, en euros').fill('3.5');
  await dialog.getByLabel('Caducidad').fill(day(90));
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Arroz' })).toContainText(
    /2 kg · 3,50\s€/,
  );
  for (const name of [/Arroz/, /Leche/, /Pilas/])
    await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Confirmar compra' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Confirmar compra' })).toBeVisible();

  // Solo lo marcado, con lo anotado. Lo que entra en la despensa pide cantidad.
  const line = (name: string) => page.getByRole('group', { name });
  await expect(line('Velas')).toHaveCount(0);
  await expect(line('Arroz').getByLabel('Cantidad')).toHaveValue('2');
  await expect(line('Arroz').getByLabel('Caducidad')).toHaveValue(day(90));
  await expect(line('Pilas').getByLabel('Cantidad')).toHaveCount(0);
  await page.getByRole('button', { name: 'Guardar compra' }).click();
  await expect(page.getByText('Escribe el total del tique.')).toBeVisible();
  await expect(line('Leche').getByText('Escribe cuánto has comprado.')).toBeVisible();
  await expect(page.getByText('Revisa los campos señalados.')).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel('Supermercado (opcional)').fill('La Plaza');
  await page.getByLabel('Total del tique, en euros').fill('10');
  await line('Leche').getByLabel('Cantidad').fill('1');
  await line('Leche').getByLabel('Unidad').selectOption({ label: 'l' });
  await line('Leche').getByLabel('Ubicación').selectOption({ label: 'Nevera' });
  await line('Pilas').getByLabel('Precio total, en euros').fill('4');
  await expect(page.getByText(/Los precios de abajo suman 7,50\s€/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar compra' }).click();

  // RN-25: el total manda y se ve la diferencia.
  await expect(page.getByText('Compra guardada.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'La Plaza' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(/Sin desglosar\s*2,50\s€/);
  await expect(page.getByRole('main')).toContainText(/Total\s*10,00\s€/);
  await expectAccessible(page);

  // Las existencias han entrado y el historial lleva a la compra.
  const { data: lots } = await api
    .from('inventory_lots')
    .select('quantity, expires_on, unit_cost, products(name), storage_locations(name)');
  expect(lots).toHaveLength(2);
  expect(lots).toContainEqual(
    expect.objectContaining({ quantity: 2000, expires_on: day(90), unit_cost: 0.00175 }),
  );
  expect(lots).toContainEqual(
    expect.objectContaining({ quantity: 1000, storage_locations: { name: 'Nevera' } }),
  );
  await page.goto('/despensa/historial');
  await page.getByRole('link', { name: 'Compra en La Plaza' }).first().click();
  await expect(page).toHaveURL(/\/compra\/compras\/[\w-]+$/);

  // RF-702: se consulta por supermercado y fecha.
  await page.getByRole('link', { name: 'Ver todas las compras' }).click();
  const purchase = page.getByRole('link', { name: /La Plaza/ });
  await expect(purchase).toContainText(/3 productos/);
  await expect(purchase).toContainText(/10,00\s€/);
  await page.getByLabel('Supermercado').selectOption('La Plaza');
  await page.getByLabel('Hasta').fill(day(-1));
  await expect(page.getByText('No hay compras')).toBeVisible();

  // RN-24: lo que no se marcó sigue pendiente.
  await page.goto(`/compra/${listId}`);
  await expect(page.getByRole('checkbox', { name: 'Velas' })).not.toBeChecked();
  await expect(page.getByText('0 de 1 en el carro')).toBeVisible();
  await page.getByText('Ya comprado (3)').click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Pilas' })).toBeVisible();
  await page.getByRole('button', { name: 'Opciones', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Eliminar lista' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cerrar' }).click();

  // Al comprar lo último, la lista se archiva sola.
  await page.getByRole('checkbox', { name: 'Velas' }).check();
  await page.getByRole('button', { name: 'Confirmar compra' }).click();
  await page.getByLabel('Total del tique, en euros').fill('1');
  await page.getByRole('button', { name: 'Guardar compra' }).click();
  await expect(page.getByText('Compra guardada.')).toBeVisible();
  await page.goto(`/compra/${listId}`);
  await expect(page.getByText('Está archivada')).toBeVisible();
  expect(errors).toEqual([]);
});

test('RN-22: si dos personas confirman a la vez, solo entra una compra', async ({ page }) => {
  const { ana, api, listId, ids } = await listWith([{ product: 'Arroz', checked: true }]);
  const buy = () =>
    api.rpc('confirm_purchase', {
      p_key: randomUUID(),
      p_list_id: listId,
      p_store_name: '',
      p_purchased_on: day(0),
      p_total: 1,
      p_items: [{ item_id: ids[0] ?? '', quantity: 1, unit_code: 'kg' }],
    });
  // Ana tiene la pantalla abierta cuando otra persona se adelanta.
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto(`/compra/${listId}/confirmar`);
  await page.getByLabel('Cantidad').fill('1000');
  await page.getByLabel('Total del tique, en euros').fill('1');
  const results = await Promise.all([buy(), buy(), buy()]);
  expect(results.filter((r) => !r.error)).toHaveLength(1);
  await page.getByRole('button', { name: 'Guardar compra' }).click();
  await expect(page.getByText(/Esta lista está archivada/)).toBeVisible();
  const { data: lots } = await api.from('inventory_lots').select('quantity');
  expect(lots).toEqual([{ quantity: 1000 }]);
});

test('recorrido completo: de la receta a la despensa', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data } = await api
    .from('products')
    .select('id')
    .eq('household_id', householdId)
    .eq('name', 'Arroz');
  const productId = data?.[0]?.id ?? '';
  const recipeId = randomUUID();
  const saved = await api.rpc('save_recipe', {
    p_household_id: householdId,
    p_id: recipeId,
    p_data: {
      title: 'Risotto',
      servings: 4,
      ingredients: [{ product_id: productId, quantity: 400, unit_code: 'g' }],
    },
  });
  expect(saved.error).toBeNull();
  const planned = await api.from('meal_plan_entries').insert({
    household_id: householdId,
    entry_date: day(0),
    meal_type: 'dinner',
    recipe_id: recipeId,
    servings: 6,
  });
  expect(planned.error).toBeNull();
  const stock = async () => {
    const { data: lots } = await api.from('inventory_lots').select('quantity');
    return (lots ?? []).reduce((sum, lot) => sum + lot.quantity, 0);
  };
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  const dialog = page.getByRole('dialog');

  // La lista pide lo que falta para seis raciones.
  await page.goto('/compra');
  await page.getByRole('button', { name: 'Crear desde el menú' }).click();
  await dialog.getByRole('button', { name: 'Crear lista' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Arroz' })).toContainText(
    /0,6 kg|600 g/,
  );

  // Se compra un paquete de 1 kg. Marcarlo no cambia las existencias (RN-20).
  await page.getByRole('checkbox', { name: 'Arroz' }).check();
  await page.getByRole('button', { name: 'Confirmar compra' }).click();
  await expect(page.getByLabel('Cantidad')).toHaveValue(/^(0[.,]6|600)$/);
  expect(await stock()).toBe(0);
  await page.getByLabel('Unidad').selectOption({ label: 'kg' });
  await page.getByLabel('Cantidad').fill('1');
  await page.getByLabel('Total del tique, en euros').fill('1.8');
  await page.getByRole('button', { name: 'Guardar compra' }).click();
  await expect(page.getByText('Compra guardada.')).toBeVisible();
  expect(await stock()).toBe(1000);

  // Ya se puede cocinar, y sobra lo que toca.
  await page.goto(`/menu?vista=dia&fecha=${day(0)}`);
  const meal = page.getByRole('button', { name: /Risotto/ });
  await expect(meal).toContainText('Tienes todo');
  await meal.click();
  await dialog.getByRole('button', { name: 'Marcar como preparada' }).click();
  await dialog.getByRole('button', { name: 'Confirmar preparación' }).click();
  await expect(meal).toContainText('Preparada');
  expect(await stock()).toBe(400);
  expect(errors).toEqual([]);
});

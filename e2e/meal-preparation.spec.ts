import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(
    Date.now() + offset * 86_400_000,
  );

async function kitchen() {
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data } = await api
    .from('products')
    .select('id, name')
    .eq('household_id', householdId)
    .in('name', ['Arroz', 'Pechuga de pollo', 'Limón', 'Sal']);
  const product = (name: string) => data?.find((p) => p.name === name)?.id ?? '';
  const recipeId = randomUUID();
  const { error } = await api.rpc('save_recipe', {
    p_household_id: householdId,
    p_id: recipeId,
    p_data: {
      title: 'Arroz con pollo',
      servings: 4,
      ingredients: [
        { product_id: product('Arroz'), quantity: 400, unit_code: 'g' },
        { product_id: product('Pechuga de pollo'), quantity: 600, unit_code: 'g' },
        { product_id: product('Limón'), quantity: 1, unit_code: 'unit', is_optional: true },
        { product_id: product('Sal') },
      ],
    },
  });
  expect(error).toBeNull();
  const add = async (name: string, grams: number, expires?: string) => {
    const { error } = await api.rpc('add_stock', {
      p_key: randomUUID(),
      p_product_id: product(name),
      p_quantity: grams,
      p_unit_code: 'g',
      ...(expires ? { p_expires_on: expires } : {}),
    });
    expect(error).toBeNull();
  };
  const plan = async (offset: number, servings: number) => {
    const id = randomUUID();
    const { error } = await api.from('meal_plan_entries').insert({
      id,
      household_id: householdId,
      entry_date: day(offset),
      meal_type: 'lunch',
      recipe_id: recipeId,
      servings,
    });
    expect(error).toBeNull();
    return id;
  };
  const stock = async (name: string) => {
    const { data } = await api
      .from('inventory_lots')
      .select('quantity')
      .eq('product_id', product(name));
    return (data ?? []).reduce((sum, lot) => sum + lot.quantity, 0);
  };
  return { ana, api, product, add, plan, stock };
}

test('RF-305 a RF-307: saber qué falta, preparar corrigiendo y deshacer', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const { ana, add, plan, stock } = await kitchen();
  await add('Arroz', 500);
  await add('Pechuga de pollo', 300, day(0));
  await plan(0, 2);
  await plan(1, 2);
  await plan(-1, 2);
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);

  // Mañana el pollo habrá caducado, pero el arroz llega para los dos días.
  await page.goto(`/menu?vista=dia&fecha=${day(1)}`);
  const meal = page.getByRole('button', { name: /Arroz con pollo/ });
  await expect(meal).toContainText('Te falta algo');
  await expect(page.getByText('Hay 1 comida de un día pasado sin confirmar.')).toBeVisible();
  await meal.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Te falta: Pechuga de pollo (300 g).')).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Cerrar' }).click();

  // Hoy hay de todo. Se corrige una cantidad y se añade lo opcional, que no hay.
  await page.goto(`/menu?vista=dia&fecha=${day(0)}`);
  await expect(meal).toContainText('Tienes todo');
  await meal.click();
  await dialog.getByRole('button', { name: 'Marcar como preparada' }).click();
  await expect(dialog.getByRole('heading', { name: 'Preparar Arroz con pollo' })).toBeFocused();
  const rice = dialog.getByLabel(/^Arroz \(/);
  const lemon = dialog.getByLabel(/^Limón .*opcional/);
  await expect(dialog.getByLabel(/^Pechuga de pollo \(/)).toHaveValue('300');
  await expect(lemon).toHaveValue('0');
  await expect(dialog.getByLabel(/^Sal/)).toHaveCount(0);
  const confirm = dialog.getByRole('button', { name: 'Confirmar preparación' });
  await lemon.fill('1');
  await expect(dialog.getByText('No tienes suficiente: Limón.')).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expectAccessible(page);
  await dialog.getByLabel('Descontar solo lo que hay').check();
  const kilos = (await rice.inputValue()) === '0.2';
  await rice.fill(kilos ? '0.25' : '250');
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Preparada. Ya se ha descontado de tu despensa.')).toBeVisible();
  await expect(meal).toContainText('Preparada');
  expect(await stock('Arroz')).toBe(250);
  expect(await stock('Pechuga de pollo')).toBe(0);

  // Deshacer lo devuelve todo.
  await meal.click();
  await dialog.getByRole('button', { name: 'Deshacer preparación' }).click();
  await expect(dialog).toBeHidden();
  await expect(meal).toContainText('Tienes todo');
  expect(await stock('Arroz')).toBe(500);
  expect(await stock('Pechuga de pollo')).toBe(300);

  // La comida olvidada de ayer se encuentra desde el aviso.
  await page.getByRole('link', { name: 'Ver la última' }).click();
  await expect(page).toHaveURL(new RegExp(day(-1)));
  await expect(meal).toContainText('Sin confirmar');
  await meal.click();
  await dialog.getByRole('button', { name: 'Marcar como preparada' }).click();
  await confirm.click();
  await expect(meal).toContainText('Preparada');
  await expect(page.getByText(/sin confirmar\./)).toHaveCount(0);
  expect(await stock('Arroz')).toBe(300);

  // El historial explica cada movimiento.
  await page.goto('/despensa/historial');
  await expect(page.getByText('Deshecho: Arroz con pollo').first()).toBeVisible();
  await expect(page.getByText('Consumo · Arroz con pollo').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('RN-02: dos personas a la vez solo descuentan una', async () => {
  const { api, product, add, plan, stock } = await kitchen();
  await add('Arroz', 500);
  const id = await plan(0, 1);
  const results = await Promise.all(
    [1, 2, 3].map(() =>
      api.rpc('prepare_meal', {
        p_key: randomUUID(),
        p_entry_id: id,
        p_items: [{ product_id: product('Arroz'), quantity: 100, unit_code: 'g' }],
      }),
    ),
  );
  expect(results.filter((r) => !r.error)).toHaveLength(1);
  expect(results.filter((r) => r.error?.message === 'meal_locked')).toHaveLength(2);
  expect(await stock('Arroz')).toBe(400);
});

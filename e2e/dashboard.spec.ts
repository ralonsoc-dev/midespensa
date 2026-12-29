import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(
    Date.now() + offset * 86_400_000,
  );

test('RF-201 a RF-203: el panel guía al empezar y después resume el día', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data: products } = await api
    .from('products')
    .select('id, name')
    .eq('household_id', householdId);
  const idOf = (name: string) => products?.find((p) => p.name === name)?.id ?? '';

  // RF-203: un hogar vacío ve por dónde empezar, no ceros.
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  const steps = page.getByRole('region', { name: 'Primeros pasos' });
  await expect(steps.getByRole('listitem')).toHaveCount(4);
  await expect(page.getByRole('region', { name: 'Gasto del mes' })).toHaveCount(0);
  await expectAccessible(page);
  await steps.getByRole('link', { name: /Guarda una receta/ }).click();
  await expect(page).toHaveURL(/\/recetas\/nueva$/);
  await page.goto('/inicio');
  await expect(steps).toBeVisible();

  const ok = async (request: PromiseLike<{ error: unknown }>) =>
    expect((await request).error).toBeNull();
  const recipe = async (title: string, names: string[]) => {
    const id = randomUUID();
    await ok(
      api.rpc('save_recipe', {
        p_household_id: householdId,
        p_id: id,
        p_data: {
          title,
          servings: 2,
          ingredients: names.map((name) => ({
            product_id: idOf(name),
            quantity: 200,
            unit_code: 'g',
          })),
        },
      }),
    );
    return id;
  };
  const add = (name: string, expires: string) =>
    ok(
      api.rpc('add_stock', {
        p_key: randomUUID(),
        p_product_id: idOf(name),
        p_quantity: 1000,
        p_unit_code: 'g',
        p_expires_on: expires,
      }),
    );
  await ok(api.from('products').update({ min_stock: 500 }).eq('id', idOf('Harina de trigo')));
  await recipe('A medias', ['Arroz', 'Harina de trigo']);
  await recipe('Arroz blanco', ['Arroz']);
  const chicken = await recipe('Pollo asado', ['Pechuga de pollo']);
  await ok(
    api
      .from('budgets')
      .insert({ household_id: householdId, month: `${day(0).slice(0, 7)}-01`, amount: 100 }),
  );
  await ok(
    api.rpc('register_purchase', {
      p_key: randomUUID(),
      p_household_id: householdId,
      p_store_name: '',
      p_purchased_on: day(0),
      p_total: 30,
      p_items: [],
    }),
  );
  await add('Arroz', day(300));

  // El último cambio llega solo a la pantalla abierta.
  await expect(page.getByRole('region', { name: 'Despensa', exact: true })).toBeVisible();
  await add('Pechuga de pollo', day(1));
  const expiry = page.getByRole('region', { name: 'Caduca pronto' });
  await expect(expiry.getByRole('link', { name: /Pechuga de pollo\s*mañana/ })).toBeVisible();

  // RF-202: primero lo que se puede cocinar y, entre ello, lo que antes caduca.
  const suggestions = page.getByRole('region', { name: 'Qué puedes cocinar' });
  await expect(suggestions.getByRole('listitem')).toHaveText([
    /Pollo asado.*Aprovecha Pechuga de pollo, que caduca el.*Puedes cocinarla/,
    /Arroz blanco.*Puedes cocinarla/,
    /A medias.*Te faltan 1 o 2/,
  ]);

  const today = page.getByRole('region', { name: 'Comidas de hoy' });
  await expect(today).toContainText('No hay nada planificado para hoy.');
  const meal = { household_id: householdId, entry_date: day(0), servings: 2 };
  await ok(api.from('meal_plan_entries').insert({ ...meal, meal_type: 'dinner', title: 'Sobras' }));
  await ok(
    api.from('meal_plan_entries').insert({ ...meal, meal_type: 'lunch', recipe_id: chicken }),
  );
  await expect(today.getByRole('listitem')).toHaveText([/Comida.*Pollo asado/, /Cena.*Sobras/]);

  const listId = randomUUID();
  await ok(
    api.from('shopping_lists').insert({ id: listId, household_id: householdId, name: 'Súper' }),
  );
  await ok(
    api.from('shopping_list_items').insert({
      household_id: householdId,
      shopping_list_id: listId,
      description: 'Pilas',
    }),
  );
  const shopping = page.getByRole('region', { name: 'Compra pendiente' });
  await expect(shopping.getByRole('link', { name: /Súper.*falta 1 cosa/ })).toBeVisible();

  const spending = page.getByRole('region', { name: 'Gasto del mes' });
  await expect(spending).toContainText(/30,00\s€/);
  await expect(spending).toContainText(/Te quedan 70,00\s€ de un presupuesto de 100,00\s€/);
  await expectAccessible(page);

  // Cada dato lleva a su sitio, con el filtro puesto.
  await page.getByRole('link', { name: /Con stock bajo\s*1/ }).click();
  await expect(page).toHaveURL(/\/despensa\?mostrar=bajo$/);
  await expect(page.getByRole('radio', { name: /Stock bajo/ })).toBeChecked();
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
  await page.goBack();
  await spending.getByRole('link', { name: 'Ver los gastos' }).click();
  await expect(page).toHaveURL(/\/gastos$/);
  expect(errors).toEqual([]);
});

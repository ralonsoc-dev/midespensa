import { randomUUID } from 'node:crypto';
import { Page, expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

// Semana del lunes 4 al domingo 10 de enero de 2027.
const WEEK = '/menu?vista=semana&fecha=2027-01-04';

async function kitchen() {
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data: milk } = await api
    .from('products')
    .select('id')
    .eq('household_id', householdId)
    .eq('name', 'Leche')
    .single();
  const recipeId = randomUUID();
  const { error } = await api.rpc('save_recipe', {
    p_household_id: householdId,
    p_id: recipeId,
    p_data: {
      title: 'Arroz con leche',
      servings: 4,
      ingredients: [{ product_id: milk?.id ?? '', quantity: 1, unit_code: 'l' }],
    },
  });
  expect(error).toBeNull();
  const meal = async (date: string, type: string, title: string) => {
    const { error } = await api.from('meal_plan_entries').insert({
      household_id: householdId,
      entry_date: date,
      meal_type: type,
      title,
      servings: 2,
    });
    expect(error).toBeNull();
  };
  return { ana, api, householdId, recipeId, meal };
}

const slot = (page: Page, date: string, type: string) =>
  page.locator(`[data-slot="${date} ${type}"]`);

async function enter(page: Page, person: Parameters<typeof signIn>[1]) {
  await signIn(page, person);
  await expect(page).toHaveURL(/\/inicio$/);
}

test('RF-301 a RF-303: planificar, avisar de alergias, mover, cancelar y quitar', async ({
  page,
  isMobile,
}) => {
  test.slow();
  const errors = collectErrors(page);
  const { ana, api, householdId, recipeId } = await kitchen();
  await api
    .from('user_food_preferences')
    .insert({ household_id: householdId, kind: 'intolerance', allergen_code: 'milk' });
  await enter(page, ana);

  await page.goto('/menu');
  await expect(
    page.getByRole('link', { name: isMobile ? 'Día' : 'Semana', exact: true }),
  ).toHaveAttribute('aria-current', 'true');
  await page.goto(WEEK);

  // Con una receta: se avisa de la intolerancia declarada (RF-106).
  await page.getByRole('button', { name: 'Añadir a Cena, lunes, 4 de enero' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByText('Escribe qué vais a comer.')).toBeVisible();
  await dialog.getByLabel('Qué vais a comer').fill('arroz');
  await dialog.getByRole('button', { name: 'Arroz con leche' }).click();
  await expect(dialog.getByText('Es una receta de tu recetario.')).toBeVisible();
  await expect(dialog.getByText('Ana ha declarado alergia o intolerancia a: Leche.')).toBeVisible();
  await dialog.getByLabel('Comensales').fill('3');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();

  // Y otra cosa, con texto libre, en la misma franja.
  await page.getByRole('button', { name: 'Añadir a Cena, lunes, 4 de enero' }).click();
  await dialog.getByLabel('Qué vais a comer').fill('Pan con tomate');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
  const dinner = slot(page, '2027-01-04', 'dinner').getByRole('listitem');
  await expect(dinner).toHaveCount(2);
  await expect(dinner.nth(0)).toContainText('3 comensales');
  await expect(dinner.nth(1)).toContainText('1 comensal');
  await expectAccessible(page);

  // Mover desde el diálogo, que también sirve con teclado.
  await dinner.nth(1).getByRole('button').press('Enter');
  await dialog.getByLabel('Día').fill('2027-01-06');
  await dialog.getByLabel('Franja').selectOption('Comida');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(slot(page, '2027-01-06', 'lunch')).toContainText('Pan con tomate');
  await expect(dinner).toHaveCount(1);

  // Arrastrar solo tiene sentido con ratón.
  if (!isMobile) {
    await slot(page, '2027-01-06', 'lunch')
      .getByRole('button', { name: /Pan/ })
      .dragTo(slot(page, '2027-01-07', 'breakfast'));
    await expect(slot(page, '2027-01-07', 'breakfast')).toContainText('Pan con tomate');
    await expect(slot(page, '2027-01-06', 'lunch')).not.toContainText('Pan con tomate');
  }

  // Cancelar conserva la comida; quitar la borra.
  const bread = page.getByRole('button', { name: /Pan con tomate/ });
  await bread.click();
  await dialog.getByRole('button', { name: 'Cancelar comida' }).click();
  await expect(bread).toContainText('Cancelada');
  await bread.click();
  await dialog.getByRole('button', { name: 'Volver a planificar' }).click();
  await expect(bread).toContainText('1 comensal');
  await bread.click();
  await dialog.getByRole('button', { name: 'Quitar del menú' }).click();
  await expect(bread).toHaveCount(0);

  // RN-01: nada de esto toca el stock.
  const { count } = await api
    .from('inventory_movements')
    .select('*', { count: 'exact', head: true });
  expect(count).toBe(0);
  expect(errors).toEqual([]);

  // RF-501: una receta que está en el menú se archiva y el menú la sigue mostrando.
  await page.goto(`/recetas/${recipeId}`);
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page).toHaveURL(/\/recetas$/);
  await expect(page.getByRole('link', { name: /Arroz con leche/ })).toHaveCount(0);
  await page.goto(WEEK);
  await dinner.nth(0).getByRole('button').click();
  await dialog.getByRole('link', { name: 'Ver la receta' }).click();
  await expect(page.getByText('Archivada', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Recuperar' }).click();
  await expect(page.getByRole('button', { name: 'Eliminar' })).toBeVisible();
});

test('RF-304: copiar un día y una semana sin tocar lo preparado', async ({ page }) => {
  test.slow();
  const { ana, meal } = await kitchen();
  await meal('2027-01-04', 'lunch', 'Lentejas');
  await meal('2027-01-10', 'dinner', 'Pizza');
  await meal('2027-01-11', 'lunch', 'Vieja');
  await enter(page, ana);

  await page.goto(WEEK);
  await page.getByRole('button', { name: 'Copiar semana' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Cualquier día de la semana de destino').fill('2027-01-08');
  await dialog.getByRole('button', { name: 'Copiar' }).click();
  await expect(dialog.getByText('Elige una fecha distinta de la que copias.')).toBeVisible();
  await dialog.getByLabel('Cualquier día de la semana de destino').fill('2027-01-13');
  await expect(dialog.getByText('Semana del lunes, 11 de enero')).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Copiar' }).click();
  await expect(page).toHaveURL(/fecha=2027-01-11/);
  await expect(slot(page, '2027-01-11', 'lunch')).toContainText('Vieja');
  await expect(slot(page, '2027-01-11', 'lunch')).toContainText('Lentejas');
  await expect(slot(page, '2027-01-17', 'dinner')).toContainText('Pizza');

  // Un día, reemplazando.
  await page.goto('/menu?vista=dia&fecha=2027-01-10');
  await page.getByRole('button', { name: 'Copiar día' }).click();
  await expect(dialog.getByLabel('Día de destino')).toHaveValue('2027-01-11');
  await dialog
    .getByLabel('Si el destino ya tiene comidas')
    .selectOption('Reemplazar las planificadas');
  await dialog.getByRole('button', { name: 'Copiar' }).click();
  await expect(page).toHaveURL(/fecha=2027-01-11/);
  await expect(slot(page, '2027-01-11', 'dinner')).toContainText('Pizza');
  await expect(slot(page, '2027-01-11', 'lunch').getByRole('listitem')).toHaveCount(0);

  // Un día vacío no se copia ni borra nada.
  await page.goto('/menu?vista=dia&fecha=2027-03-01');
  await page.getByRole('button', { name: 'Copiar día' }).click();
  await dialog.getByRole('button', { name: 'Copiar' }).click();
  await expect(dialog.getByText('No hay comidas que copiar.')).toBeVisible();
});

test('RF-301: navegar por días, semanas y meses', async ({ page, isMobile }) => {
  const { ana, meal } = await kitchen();
  await meal('2027-01-31', 'lunch', 'Cocido');
  await enter(page, ana);
  await page.goto('/menu?vista=mes&fecha=2027-01-31');
  const period = page.getByRole('heading', { level: 2 });
  await expect(period).toHaveText('enero de 2027');
  const sunday = page.getByRole('link', { name: /domingo, 31 de enero/ });
  await expect(sunday).toContainText(isMobile ? '1' : 'Cocido');
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Siguiente' }).click();
  await expect(period).toHaveText('febrero de 2027');
  await page.getByRole('link', { name: 'Anterior' }).click();
  await expect(period).toHaveText('enero de 2027');
  await page.goBack();
  await expect(period).toHaveText('febrero de 2027');
  await page.goBack();
  await sunday.click();
  await expect(period).toHaveText('domingo, 31 de enero');
  await expect(slot(page, '2027-01-31', 'lunch')).toContainText('Cocido');
  // Una fecha inventada vuelve a hoy en lugar de fallar.
  await page.goto('/menu?vista=dia&fecha=2027-02-30');
  await expect(page.getByRole('button', { name: /Añadir a Cena/ })).toBeVisible();
});

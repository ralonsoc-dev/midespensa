import { Page, expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

async function enter(page: Page) {
  const person = await createPerson('Ana');
  await createHousehold(person, 'Casa');
  await signIn(page, person);
  await expect(page).toHaveURL(/\/inicio$/);
  return person;
}

test('RF-401: crear, buscar, editar y archivar un producto', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const ana = await enter(page);
  await page.goto('/despensa');
  const search = page.getByRole('searchbox', { name: 'Buscar un producto' });
  await search.fill('platano');
  await expect(page.getByRole('link', { name: 'Plátano' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Arroz' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Nuevo producto' }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Escribe un nombre.')).toBeVisible();
  await page.getByLabel('Nombre').fill('Quinoa');
  await page.getByLabel('Categoría').selectOption('Despensa');
  await page.getByLabel('Se mide en').selectOption('Kilogramos (kg)');
  await page.getByLabel('Mínimo (kg)').fill('1.5');
  await page.getByLabel('Peso de un mililitro (g)').fill('0');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Tiene que ser mayor que cero.')).toBeVisible();
  await page.getByLabel('Peso de un mililitro (g)').fill('0.75');
  await page.getByLabel('Sésamo').check();
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect(page).toHaveURL(/\/despensa$/);
  await search.fill('quinoa');
  await expect(page.getByRole('link', { name: 'Quinoa' })).toContainText('Stock bajo');
  const { data } = await (
    await apiAs(ana)
  )
    .from('products')
    .select('base_unit_code, min_stock, density_g_per_ml, allergens')
    .eq('name', 'Quinoa');
  expect(data).toEqual([
    { base_unit_code: 'g', min_stock: 1500, density_g_per_ml: 0.75, allergens: ['sesame'] },
  ]);

  // El nombre no se puede repetir.
  await page.getByRole('link', { name: 'Quinoa' }).click();
  await page.getByRole('link', { name: 'Editar producto' }).click();
  await expect(page.getByLabel('Mínimo (kg)')).toHaveValue('1.5');
  await expect(page.getByLabel('Sésamo')).toBeChecked();
  await expectAccessible(page);
  expect(errors).toEqual([]);
  await page.getByLabel('Nombre').fill('arroz');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Ya hay uno igual.')).toBeVisible();

  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page).toHaveURL(/\/despensa$/);
  await search.fill('quinoa');
  await expect(page.getByRole('heading', { name: 'No hay productos' })).toBeVisible();
  await page.getByRole('radio', { name: 'Archivados' }).check();
  await page.getByRole('link', { name: 'Quinoa' }).click();
  await page.getByRole('link', { name: 'Editar producto' }).click();
  await page.getByRole('button', { name: 'Recuperar' }).click();
  await search.fill('quinoa');
  await expect(page.getByRole('link', { name: 'Quinoa' })).toBeVisible();
});

test('RF-402: ordenar, renombrar, añadir y archivar categorías', async ({ page }) => {
  await enter(page);
  await page.goto('/ajustes/categorias');
  const list = page.locator('app-place-list').filter({ hasText: 'Nueva categoría' });
  const rows = list.getByRole('listitem');
  await expect(rows.first()).toContainText('Frutas y verduras');

  // Con el teclado, pulsando rápido: el foco acompaña a la fila.
  const meat = rows.filter({ hasText: 'Carnes' });
  await meat.getByRole('button', { name: 'Bajar' }).focus();
  await page.keyboard.press('Enter');
  await expect(rows.nth(2)).toContainText('Carnes');
  await expect(meat.getByRole('button', { name: 'Bajar' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rows.nth(3)).toContainText('Carnes');

  await rows.first().getByRole('button', { name: 'Renombrar' }).click();
  await expect(list.getByLabel('Nombre')).toBeFocused();
  await list.getByLabel('Nombre').fill('Frutería');
  await page.keyboard.press('Enter');
  await expect(rows.first()).toContainText('Frutería');

  await list.getByLabel('Nueva categoría').fill('Mascotas');
  await list.getByRole('button', { name: 'Añadir' }).click();
  await expect(rows.last()).toContainText('Mascotas');
  await rows.last().getByRole('button', { name: 'Archivar' }).click();
  await expect(list.getByRole('heading', { name: 'Archivadas' })).toBeVisible();
  await expect(rows.last().getByRole('button', { name: 'Recuperar' })).toBeVisible();

  await page.reload();
  await expect(rows.first()).toContainText('Frutería');
  await expect(rows.nth(3)).toContainText('Carnes');
  await expect(list.getByRole('heading', { name: 'Archivadas' })).toBeVisible();

  const shelves = page.locator('app-place-list').filter({ hasText: 'Nueva ubicación' });
  await shelves.getByLabel('Nueva ubicación').fill('nevera');
  await shelves.getByRole('button', { name: 'Añadir' }).click();
  await expect(page.getByText('Ya hay uno igual.')).toBeVisible();
});

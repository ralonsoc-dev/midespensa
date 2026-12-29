import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(
    Date.now() + offset * 86_400_000,
  );

test('RF-702 y RF-707: registrar una compra sin lista y corregirla', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const ana = await createPerson('Ana');
  await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/compra/compras');
  await page.getByRole('link', { name: 'Registrar compra' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Registrar compra' })).toBeVisible();

  const main = page.getByRole('main');
  const line = (name: string) => page.getByRole('group', { name });
  const picker = page.getByLabel('Añadir un producto');
  await page.getByLabel('Total del tique, en euros').fill('10');
  await picker.fill('arroz');
  await page.getByRole('button', { name: 'Arroz', exact: true }).click();
  await picker.fill('Pilas');
  await page.getByRole('button', { name: 'Añadir «Pilas»' }).click();
  await picker.fill('cebolla');
  await page.getByRole('button', { name: 'Cebolla', exact: true }).click();
  await line('Arroz').getByLabel('Cantidad').fill('2');
  await line('Arroz').getByLabel('Unidad').selectOption({ label: 'kg' });
  await line('Arroz').getByLabel('Precio total, en euros').fill('4');
  await line('Cebolla').getByLabel('Cantidad').fill('7');

  // Al quitar la de en medio, las demás conservan lo escrito.
  await page.getByRole('button', { name: 'Quitar Pilas' }).click();
  await expect(line('Pilas')).toHaveCount(0);
  await expect(line('Arroz').getByLabel('Cantidad')).toHaveValue('2');
  await expect(line('Cebolla').getByLabel('Cantidad')).toHaveValue('7');
  await expect(page.getByText(/Los precios de abajo suman 4,00\s€/)).toBeVisible();
  await line('Cebolla').getByLabel('Cantidad').fill('');
  await page.getByRole('button', { name: 'Guardar compra' }).click();
  await expect(line('Cebolla').getByText('Escribe cuánto has comprado.')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Quitar Cebolla' }).click();
  await page.getByRole('button', { name: 'Guardar compra' }).click();
  await expect(page.getByText('Los productos ya están en tu despensa.')).toBeVisible();
  await expect(main).toContainText(/Sin desglosar\s*6,00\s€/);

  // Corregir: el precio nuevo llega al coste de lo que hay en la despensa.
  await page.getByRole('link', { name: 'Corregir' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Corregir compra' })).toBeVisible();
  await expect(page.getByLabel('Total del tique, en euros')).toHaveValue('10');
  await expect(page.getByLabel('Arroz')).toHaveValue('4');
  await page.getByLabel('Total del tique, en euros').fill('');
  await page.getByLabel('Día de la compra').fill(day(1));
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Escribe el total del tique.')).toBeVisible();
  await expect(page.getByText('Elige hoy o un día anterior.')).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel('Supermercado (opcional)').fill('La Plaza');
  await page.getByLabel('Día de la compra').fill(day(-1));
  await page.getByLabel('Total del tique, en euros').fill('6');
  await page.getByLabel('Arroz').fill('6');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'La Plaza' })).toBeVisible();
  await expect(main).toContainText(/Total\s*6,00\s€/);
  await expect(main).not.toContainText('Sin desglosar');
  const { data: lots } = await api.from('inventory_lots').select('quantity, unit_cost');
  expect(lots).toEqual([{ quantity: 2000, unit_cost: 0.003 }]);
  await page.goto('/gastos/precios');
  await expect(main.getByRole('link', { name: /Arroz/ })).toContainText(/3,00\s€\/kg/);

  // También se puede anotar solo lo gastado.
  await page.goto('/compra/compras/nueva');
  await page.getByLabel('Total del tique, en euros').fill('25');
  await page.getByRole('button', { name: 'Guardar compra' }).click();
  await expect(page.getByText('Compra guardada.', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Ver todas las compras' }).click();
  await expect(main.getByRole('link', { name: /25,00\s€/ })).toContainText('Sin supermercado');
  expect(errors).toEqual([]);
});

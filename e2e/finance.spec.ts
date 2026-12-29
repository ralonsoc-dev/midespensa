import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(Date.now());
const firstOfLastMonth = (() => {
  const date = new Date(`${today.slice(0, 7)}-01`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 10);
})();

test('RF-701, RF-703 y RF-705: fijar un presupuesto y ver el gasto', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data: products } = await api
    .from('products')
    .select('id')
    .eq('household_id', householdId)
    .eq('name', 'Arroz');
  const buy = async (date: string, total: number, price: number) => {
    const line = randomUUID();
    const list = randomUUID();
    await api.from('shopping_lists').insert({ id: list, household_id: householdId, name: 'Súper' });
    await api.from('shopping_list_items').insert({
      id: line,
      household_id: householdId,
      shopping_list_id: list,
      product_id: products?.[0]?.id ?? null,
    });
    const { error } = await api.rpc('confirm_purchase', {
      p_key: randomUUID(),
      p_list_id: list,
      p_store_name: '',
      p_purchased_on: date,
      p_total: total,
      p_items: [{ item_id: line, quantity: 1, unit_code: 'kg', line_total: price }],
    });
    expect(error).toBeNull();
  };
  await buy(today, 20, 15);
  await buy(firstOfLastMonth, 12.5, 12.5);

  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/gastos');
  const main = page.getByRole('main');
  const spent = page.getByRole('region', { name: 'Gastado' });
  await expect(spent).toContainText(/20,00\s€/);
  await expect(spent).toContainText('No hay presupuesto para estas fechas.');
  await expect(spent).toContainText(/7,50\s€ más que el mes anterior.*12,50\s€/);

  // Dos meses iguales también se explican.
  await page.goto('/gastos?vista=mes&fecha=2020-01-01');
  await expect(spent).toContainText(/Lo mismo que el mes anterior \(0,00\s€\)\./);
  await expect(page.getByText('No hay compras en estas fechas.')).toBeVisible();
  await page.goto('/gastos');

  // Lo que las líneas no explican aparece aparte (RN-25).
  const categories = page.getByRole('region', { name: 'Por categoría' });
  await expect(categories.getByRole('row', { name: /Despensa/ })).toContainText(
    /15,00\s€\s*75\s?%/,
  );
  await expect(categories.getByRole('row', { name: /Sin desglosar/ })).toContainText(/5,00\s€/);

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Fijar presupuesto' }).click();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByText('Escribe una cantidad.')).toBeVisible();
  await dialog.getByLabel('Presupuesto al mes, en euros').fill('100');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Presupuesto guardado.')).toBeVisible();
  await expect(spent).toContainText(/Te quedan 80,00\s€ de un presupuesto de 100,00\s€/);
  await page.getByText('Ver en una tabla').click();
  await expect(main.getByRole('table').first().getByRole('row')).toHaveCount(7);
  await expectAccessible(page);

  // El mes siguiente lo hereda y el anterior no lo tiene. La barra lleva a su mes.
  await page.getByRole('link', { name: 'Siguiente' }).click();
  await expect(spent).toContainText(/Te quedan 100,00\s€/);
  await page.getByRole('link', { name: 'Hoy' }).click();
  await page.getByRole('link', { name: /: 12,50\s€/ }).click();
  await expect(page).toHaveURL(new RegExp(firstOfLastMonth));
  await expect(spent).toContainText('No hay presupuesto para estas fechas.');

  // Por semanas, con la parte del presupuesto que toca.
  await page.getByRole('link', { name: 'Hoy' }).click();
  await page.getByRole('link', { name: 'Semana', exact: true }).click();
  await expect(spent).toContainText(/20,00\s€/);
  await expect(spent).toContainText('que tocan a esta semana.');

  // Pasarse se explica con palabras, no solo con color. Quitarlo lo deja como estaba.
  await page.getByRole('link', { name: 'Mes', exact: true }).click();
  await page.getByRole('button', { name: 'Cambiar presupuesto' }).click();
  await dialog.getByLabel('Presupuesto al mes, en euros').fill('15');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(spent).toContainText(/Te has pasado 5,00\s€ del presupuesto de 15,00\s€/);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Cambiar presupuesto' }).click();
  await dialog.getByRole('button', { name: 'Quitar el de este mes' }).click();
  await expect(spent).toContainText('No hay presupuesto para estas fechas.');
  expect(errors).toEqual([]);
});

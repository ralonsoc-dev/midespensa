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

test('RF-704 y RF-706: comparar precios y ver lo que se tira', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data: products } = await api
    .from('products')
    .select('id, name')
    .eq('household_id', householdId)
    .in('name', ['Arroz', 'Cebolla']);
  const idOf = (name: string) => products?.find((p) => p.name === name)?.id ?? '';
  const rice = idOf('Arroz');

  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/gastos/precios');
  await expect(page.getByText('Todavía no hay precios')).toBeVisible();
  await page.goto('/gastos/desperdicio');
  await expect(page.getByText('No hay nada anotado como desperdicio este mes.')).toBeVisible();

  const buy = async (date: string, store: string, quantity: number, price: number) => {
    const line = randomUUID();
    const list = randomUUID();
    await api.from('shopping_lists').insert({ id: list, household_id: householdId, name: store });
    await api.from('shopping_list_items').insert({
      id: line,
      household_id: householdId,
      shopping_list_id: list,
      product_id: rice,
    });
    const { error } = await api.rpc('confirm_purchase', {
      p_key: randomUUID(),
      p_list_id: list,
      p_store_name: store,
      p_purchased_on: date,
      p_total: price,
      p_items: [{ item_id: line, quantity, unit_code: 'g', line_total: price }],
    });
    expect(error).toBeNull();
  };
  await buy(firstOfLastMonth, 'Barato', 1000, 2);
  await buy(today, 'Caro', 500, 1.5);

  // Dos formatos distintos se comparan por kilo.
  await page.goto('/gastos/precios');
  const row = page.getByRole('main').getByRole('link', { name: /Arroz/ });
  await expect(row).toContainText(/3,00\s€\/kg/);
  await expect(row).toContainText(/50\s?% más caro/);
  await expectAccessible(page);
  await page.getByLabel('Buscar producto').fill('zzz');
  await expect(page.getByText('Ningún producto coincide.')).toBeVisible();
  await page.getByLabel('Buscar producto').fill('ARROZ');
  await row.click();
  await expect(page.getByRole('heading', { name: 'Precio de Arroz' })).toBeVisible();
  await expect(page.getByRole('img', { name: /entre 2,00\s€\/kg y 3,00\s€\/kg/ })).toBeVisible();
  const stores = page.getByRole('region', { name: 'Por supermercado' }).getByRole('listitem');
  await expect(stores).toHaveText([/Barato.*2,00\s€\/kg/, /Caro.*3,00\s€\/kg/]);
  const purchases = page.getByRole('region', { name: 'Compras' });
  await expect(purchases.getByRole('row')).toHaveCount(3);
  await expectAccessible(page);
  await purchases.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/compra\/compras\//);

  // Se tira arroz, que tiene coste, y cebolla, que no.
  const waste = async (productId: string, quantity: number, unit: string, reason: string) => {
    const { error } = await api.rpc('consume_stock', {
      p_key: randomUUID(),
      p_product_id: productId,
      p_quantity: quantity,
      p_unit_code: unit,
      p_type: 'waste',
      p_reason: reason,
      p_include_expired: true,
    });
    expect(error).toBeNull();
  };
  const { error } = await api.rpc('add_stock', {
    p_key: randomUUID(),
    p_product_id: idOf('Cebolla'),
    p_quantity: 1000,
    p_unit_code: 'g',
  });
  expect(error).toBeNull();
  await waste(rice, 1500, 'g', 'expired');
  await waste(idOf('Cebolla'), 200, 'g', 'spoiled');

  await page.goto('/gastos/desperdicio');
  await expect(page.getByRole('region', { name: 'Valor de lo tirado' })).toContainText(
    /3,50\s€.*Hay cosas sin valorar/,
  );
  const reasons = page.getByRole('region', { name: 'Por motivo' }).getByRole('listitem');
  await expect(reasons).toHaveText([/Ha caducado\s*3,50\s€/, /Se ha estropeado\s*Sin valorar/]);
  await expect(page.getByRole('region', { name: 'Por categoría' })).toContainText(/3,50\s€/);
  const wasted = page.getByRole('region', { name: 'Qué se ha tirado' });
  await expect(wasted.getByRole('listitem').first()).toContainText(/Arroz.*Ha caducado/);
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Anterior' }).click();
  await expect(page.getByText('No hay nada anotado como desperdicio este mes.')).toBeVisible();

  // Se llega también desde el producto.
  await page.goto(`/despensa/productos/${rice}`);
  await page.getByRole('main').getByRole('link', { name: 'Precios' }).click();
  await expect(page.getByRole('heading', { name: 'Precio de Arroz' })).toBeVisible();
  expect(errors).toEqual([]);
});

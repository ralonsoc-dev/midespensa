import { expect, test } from '@playwright/test';
import { createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

const ROUTES = [
  'inicio',
  'menu',
  'menu?vista=mes',
  'compra',
  'compra/compras',
  'despensa',
  'despensa/productos/nuevo',
  'despensa/historial',
  'recetas',
  'recetas/nueva',
  'compra/compras/nueva',
  'gastos',
  'gastos/precios',
  'gastos/desperdicio',
  'ajustes',
  'ajustes/hogar',
  'ajustes/preferencias',
  'ajustes/categorias',
  'ajustes/cuenta',
  'bienvenida',
];

test.beforeEach(async ({ page }) => {
  const person = await createPerson('Ana');
  await createHousehold(person, 'Casa');
  await signIn(page, person);
  await expect(page).toHaveURL(/\/inicio$/);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`todas las pantallas son accesibles y no dan errores (${colorScheme})`, async ({ page }) => {
    test.slow();
    const errors = collectErrors(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const route of ROUTES) {
      await page.goto(`/${route}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      await expect(page.getByRole('status', { name: 'Cargando' })).toHaveCount(0);
      await expectAccessible(page);
    }
    expect(errors).toEqual([]);
  });
}

test('se navega a todos los destinos', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/inicio$/);

  await page.getByRole('link', { name: 'Despensa', exact: true }).click();
  await expect(page).toHaveTitle('Despensa · MiDespensa');
  await expect(page.getByRole('link', { name: 'Despensa', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );

  if (isMobile) await page.getByRole('button', { name: 'Más opciones' }).click();
  await page.getByRole('link', { name: 'Gastos' }).click();
  await expect(page).toHaveURL(/\/gastos$/);
  if (isMobile) await expect(page.getByRole('link', { name: 'Gastos' })).toBeHidden();
});

test('el tema elegido se conserva al recargar', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/ajustes');
  await page.getByText('Oscuro', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('el enlace para saltar al contenido mueve el foco', async ({ page }) => {
  await page.goto('/recetas');
  await page.getByRole('link', { name: 'Saltar al contenido' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await expect(page).toHaveURL(/\/recetas$/);
});

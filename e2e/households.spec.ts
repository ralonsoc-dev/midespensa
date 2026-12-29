import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';

test('dos personas comparten un hogar y una tercera no ve nada', async ({ page, browser }) => {
  test.slow();
  const [ana, bea, carla] = await Promise.all(['Ana', 'Bea', 'Carla'].map(createPerson));
  if (!ana || !bea || !carla) throw new Error('Faltan personas');
  const householdId = await createHousehold(ana, 'Casa de Ana');

  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/ajustes/hogar');
  await page.getByRole('button', { name: 'Crear enlace' }).click();
  const link = (await page.getByTestId('invite-link').textContent()) ?? '';
  expect(link).toContain('/invitacion#');

  // Bea abre el enlace sin haber entrado: la invitación la espera.
  const beaPage = await (await browser.newContext()).newPage();
  await beaPage.goto(link);
  await expect(beaPage).toHaveURL(/\/invitacion$/);
  await beaPage.getByRole('link', { name: 'Entrar' }).click();
  await signIn(beaPage, bea);
  await expect(beaPage.getByText('Te han invitado a Casa de Ana')).toBeVisible();
  await beaPage.getByRole('button', { name: 'Unirme' }).click();
  await expect(beaPage).toHaveURL(/\/inicio$/);

  // Bea guarda una alergia y Ana la ve. Bea no puede gestionar el hogar.
  await beaPage.goto('/ajustes/preferencias');
  const peanuts = beaPage.getByRole('group', { name: 'Alergias' }).getByLabel('Cacahuetes');
  const saved = beaPage.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().includes('user_food_preferences'),
  );
  await peanuts.focus();
  await beaPage.keyboard.press('Space');
  expect((await saved).ok()).toBe(true);
  await expect(peanuts).toBeFocused();
  await beaPage.reload();
  await expect(
    beaPage.getByRole('group', { name: 'Alergias' }).getByLabel('Cacahuetes'),
  ).toBeChecked();
  await beaPage.goto('/ajustes/hogar');
  await expect(beaPage.getByText('Ana', { exact: false }).first()).toBeVisible();
  await expect(beaPage.getByRole('button', { name: 'Crear enlace' })).toHaveCount(0);
  await expect(beaPage.getByRole('button', { name: 'Expulsar' })).toHaveCount(0);
  await page.goto('/ajustes/preferencias');
  await expect(page.getByText('Alergias: Cacahuetes')).toBeVisible();

  // Carla no puede reutilizar el enlace ni leer nada, tampoco llamando directamente a la API.
  const carlaPage = await (await browser.newContext()).newPage();
  await signIn(carlaPage, carla);
  await carlaPage.goto(link);
  await expect(carlaPage.getByText('Esta invitación ya se ha usado.')).toBeVisible();
  const api = await apiAs(carla);
  for (const table of [
    'households',
    'household_members',
    'household_invitations',
    'user_food_preferences',
    'product_categories',
    'storage_locations',
    'products',
    'inventory_lots',
    'inventory_movements',
    'recipes',
    'recipe_ingredients',
    'recipe_steps',
    'recipe_favorites',
    'meal_plan_entries',
    'shopping_lists',
    'shopping_list_items',
    'purchases',
    'purchase_items',
    'budgets',
    'product_prices',
  ] as const) {
    const columns = table === 'household_invitations' ? 'id' : '*';
    const { data, error } = await api.from(table).select(columns);
    expect(error, table).toBeNull();
    expect(data, table).toEqual([]);
  }
  const { data: profiles } = await api.from('profiles').select('display_name');
  expect(profiles).toEqual([{ display_name: 'Carla' }]);
  const { error: writeError } = await api
    .from('user_food_preferences')
    .insert({ household_id: householdId, kind: 'diet', value: 'intrusa' });
  expect(writeError?.code).toBe('42501');

  // Ana expulsa a Bea, que pierde el acceso.
  await page.goto('/ajustes/hogar');
  await page.getByRole('button', { name: 'Expulsar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Expulsar' }).click();
  await expect(page.getByRole('button', { name: 'Expulsar' })).toHaveCount(0);
  await beaPage.goto('/inicio');
  await expect(beaPage).toHaveURL(/\/bienvenida$/);
});

test('pegar una invitación en vez de crear otro hogar', async ({ page }) => {
  const [ana, bea] = await Promise.all([createPerson('Ana'), createPerson('Bea')]);
  const householdId = await createHousehold(ana, 'Casa');
  const { data } = await (
    await apiAs(ana)
  ).rpc('create_invitation', { p_household_id: householdId });
  const token = data?.[0]?.token ?? '';

  await signIn(page, bea);
  await expect(page).toHaveURL(/\/bienvenida$/);
  const link = page.getByLabel('Enlace de invitación');
  await link.fill('Casa');
  await page.getByRole('button', { name: 'Ver invitación' }).click();
  await expect(page.getByText('Pega el enlace completo')).toBeVisible();

  await link.fill(new URL(`/invitacion#${token}`, page.url()).href);
  await page.getByRole('button', { name: 'Ver invitación' }).click();
  await expect(page.getByText('Te han invitado a Casa')).toBeVisible();
  await page.getByRole('button', { name: 'Unirme' }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/ajustes/hogar');
  await expect(page.getByRole('listitem').filter({ hasText: 'Ana' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Bea' })).toBeVisible();
});

test('cambiar de hogar, no dejarlo sin propietario y eliminarlo', async ({ page, isMobile }) => {
  const ana = await createPerson('Ana');
  await createHousehold(ana, 'Casa');
  const playa = await createHousehold(ana, 'Playa');
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);

  if (isMobile) await page.getByRole('button', { name: 'Más opciones' }).click();
  const switcher = page.getByLabel('Hogar activo').filter({ visible: true });
  await switcher.selectOption('Casa');
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PATCH' && !!r.request().postData()?.includes(playa),
  );
  await switcher.selectOption('Playa');
  await saved;
  await page.goto('/ajustes/hogar');
  await expect(page.getByLabel('Nombre')).toHaveValue('Playa');

  // La recarga que sigue al cambio de rol llega tarde y no borra lo que se está escribiendo.
  const typed = Promise.withResolvers<null>();
  await page.route('**/rest/v1/household_members*', async (route) => {
    await typed.promise;
    await route.continue();
  });
  const reloaded = page.waitForResponse(
    (r) => r.url().includes('/household_members') && r.url().includes('households'),
  );
  await page.getByRole('button', { name: 'Pasar a miembro' }).click();
  await expect(page.getByText('El hogar se quedaría sin propietario.')).toBeVisible();
  await page.getByLabel('Nombre').fill('Apartamento');
  typed.resolve(null);
  await (await reloaded).finished();
  await page.waitForTimeout(300);
  await expect(page.getByLabel('Nombre')).toHaveValue('Apartamento');
  await page.unroute('**/rest/v1/household_members*');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();

  for (const name of ['Apartamento', 'Casa']) {
    await page.goto('/ajustes/hogar');
    await page.getByRole('button', { name: 'Eliminar hogar' }).click();
    const dialog = page.getByRole('dialog');
    const confirm = dialog.getByRole('button', { name: 'Eliminar' });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('textbox').fill(name);
    await confirm.click();
    await expect(page).toHaveURL(name === 'Casa' ? /\/bienvenida$/ : /\/inicio$/);
  }
});

test('eliminar la cuenta', async ({ page }) => {
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  await signIn(page, ana);
  await page.goto('/ajustes/cuenta');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill(ana.email);
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  // La única propietaria no puede desaparecer mientras exista el hogar.
  await expect(dialog.getByText('El hogar se quedaría sin propietario.')).toBeVisible();

  const { error } = await (await apiAs(ana)).from('households').delete().eq('id', householdId);
  expect(error).toBeNull();
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page).toHaveURL(/\/acceso$/);
  await expect(apiAs(ana)).rejects.toThrow();
});

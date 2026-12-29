import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiAs, createHousehold, createPerson, signIn } from './support/people';
import { collectErrors, expectAccessible } from './support/quality';

const PHOTO = 'public/icons/apple-touch-icon.png';

async function kitchen() {
  const ana = await createPerson('Ana');
  const householdId = await createHousehold(ana, 'Casa');
  const api = await apiAs(ana);
  const { data } = await api.from('products').select('id, name').eq('household_id', householdId);
  const productId = (name: string) => {
    const product = data?.find((p) => p.name === name);
    if (!product) throw new Error(`Falta ${name}`);
    return product.id;
  };
  return { ana, api, householdId, productId };
}

test('RF-501 a RF-503: crear una receta con foto sin salir del formulario', async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  const { ana, api, householdId } = await kitchen();
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/recetas');
  await expect(page.getByText('Tu recetario está vacío')).toBeVisible();
  await page.getByRole('link', { name: 'Nueva receta' }).click();

  await page.getByRole('button', { name: 'Guardar receta' }).click();
  await expect(page.getByText('Escribe un título.')).toBeVisible();
  await expect(page.getByText('Revisa los campos marcados.')).toBeVisible();
  await page.getByLabel('Título').fill('Tofu encebollado');
  await page.getByLabel('Raciones').fill('2');
  await page.getByLabel('Preparación (min)').fill('10');
  await page.getByLabel('Cocción (min)').fill('25');
  await page.getByLabel('Etiquetas (opcional)').fill('Cena, vegetariana, cena');

  // Una foto que no lo es se rechaza; una válida se ve al momento.
  const file = page.getByLabel('Foto de la receta');
  await file.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('no') });
  await expect(page.getByText('No se ha podido leer la foto.')).toBeVisible();
  await file.setInputFiles(PHOTO);
  await expect(page.getByRole('img', { name: 'Foto elegida' })).toBeVisible();

  const picker = page.getByLabel('Añadir un ingrediente');
  const rows = page.locator('ul > li').filter({ has: page.getByLabel('Cantidad') });
  await picker.fill('cebo');
  await page.getByRole('button', { name: 'Cebolla', exact: true }).click();
  await rows.nth(0).getByLabel('Cantidad').fill('1');
  await picker.fill('sal');
  await page.getByRole('button', { name: 'Sal', exact: true }).click();

  // Alta rápida de un producto.
  await picker.fill('Tofu');
  await page.getByRole('button', { name: 'Crear «Tofu»' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Nombre')).toHaveValue('Tofu');
  await dialog.getByRole('button', { name: 'Crear producto' }).click();
  await expect(dialog).toBeHidden();
  await expect(rows).toHaveCount(3);

  // RN-10: pide la equivalencia en el momento.
  await rows.nth(2).getByLabel('Cantidad').fill('2');
  await rows.nth(2).getByLabel('Unidad').selectOption('ud.');
  await page.getByRole('button', { name: 'Guardar receta' }).click();
  await expect(page.getByText('Revisa los campos marcados.')).toBeVisible();
  await page.getByRole('button', { name: 'Indicar equivalencia' }).click();
  await dialog.getByLabel('Peso de una unidad (g)').fill('250');
  await dialog.getByRole('button', { name: 'Guardar equivalencia' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Indicar equivalencia' })).toHaveCount(0);

  // Ordenar con el teclado: el foco sigue al ingrediente.
  const tofu = rows.filter({ hasText: 'Tofu' });
  await tofu.getByRole('button', { name: 'Subir' }).focus();
  await page.keyboard.press('Enter');
  await expect(rows.nth(1)).toContainText('Tofu');
  await expect(tofu.getByRole('button', { name: 'Subir' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rows.nth(0)).toContainText('Tofu');
  await expect(tofu.getByRole('button', { name: 'Bajar' })).toBeFocused();
  await expect(tofu.getByLabel('Cantidad')).toHaveValue('2');

  await page.getByRole('button', { name: 'Añadir paso' }).click();
  await page.getByLabel('Qué hay que hacer').fill('Pocha la cebolla');
  await page.getByLabel('Minutos (opcional)').fill('15');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Guardar receta' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Tofu encebollado' })).toBeVisible();
  const photo = page.getByRole('img', { name: 'Foto de la receta' });
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(0);
  const ingredients = page.getByTestId('ingredients').getByRole('listitem');
  await expect(ingredients.nth(0)).toContainText('2 ud.');
  await expect(ingredients.nth(2)).toContainText('al gusto');
  await expect(page.getByText('Cocción: 25 min')).toBeVisible();
  await expect(page.getByText('Pocha la cebolla')).toBeVisible();
  await expectAccessible(page);
  expect(errors).toEqual([]);

  // RF-507: la foto es JPEG, privada y no la ve nadie de fuera.
  const { data } = await api.from('recipes').select('id, photo_path').single();
  const path = data?.photo_path ?? '';
  const { data: blob } = await api.storage.from('recipe-photos').download(path);
  expect(blob?.type).toBe('image/jpeg');
  const carla = await createPerson('Carla');
  const outsider = (await apiAs(carla)).storage.from('recipe-photos');
  expect((await outsider.download(path)).error).not.toBeNull();
  expect((await outsider.createSignedUrl(path, 60)).error).not.toBeNull();
  expect(
    (await outsider.upload(`${householdId}/x/y.jpg`, new Blob(['x'], { type: 'image/jpeg' })))
      .error,
  ).not.toBeNull();
  await outsider.remove([path]);
  expect((await api.storage.from('recipe-photos').download(path)).error).toBeNull();

  // Duplicar copia también la foto, así que borrar la original no la deja sin ella.
  await page.getByRole('link', { name: 'Duplicar' }).click();
  await expect(page.getByLabel('Título')).toHaveValue('Tofu encebollado');
  await page.getByLabel('Título').fill('Tofu de Bea');
  await page.getByRole('button', { name: 'Guardar receta' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tofu de Bea' })).toBeVisible();
  await page.goto(`/recetas/${data?.id}`);
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page).toHaveURL(/\/recetas$/);
  await expect(page.getByRole('link', { name: /Tofu/ })).toHaveCount(1);
  expect((await api.storage.from('recipe-photos').download(path)).error).not.toBeNull();
  await page.getByRole('link', { name: 'Tofu de Bea' }).click();
  await expect(photo).toBeVisible();

  // Editar quita la foto.
  await page.getByRole('link', { name: 'Editar', exact: true }).click();
  await page.getByRole('button', { name: 'Quitar foto' }).click();
  await page.getByRole('button', { name: 'Guardar receta' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tofu de Bea' })).toBeVisible();
  await expect(photo).toHaveCount(0);
});

test('RF-504 a RF-506: raciones, favoritos, filtros y qué puedes cocinar', async ({
  page,
  browser,
}) => {
  test.slow();
  const { ana, api, householdId, productId } = await kitchen();
  const save = async (title: string, minutes: number, tags: string[], ingredients: object[]) => {
    const id = randomUUID();
    const { error } = await api.rpc('save_recipe', {
      p_household_id: householdId,
      p_id: id,
      p_data: {
        title,
        servings: 4,
        cook_minutes: minutes,
        tags,
        ingredients: ingredients as never,
      },
    });
    expect(error).toBeNull();
    return id;
  };
  const uses = (name: string, quantity: number, unit_code: string, is_optional = false) => ({
    product_id: productId(name),
    quantity,
    unit_code,
    is_optional,
  });
  const rice = await save(
    'Arroz con pollo',
    25,
    ['comida'],
    [
      uses('Arroz', 0.4, 'kg'),
      uses('Pechuga de pollo', 500, 'g'),
      uses('Limón', 1, 'unit', true),
      { product_id: productId('Sal') },
      uses('Agua del grifo', 1, 'l'),
    ],
  );
  await save(
    'Paella',
    90,
    ['comida', 'domingo'],
    [uses('Gambas', 300, 'g'), uses('Mejillones', 300, 'g'), uses('Tomate', 2, 'unit')],
  );
  for (const name of ['Arroz', 'Pechuga de pollo']) {
    const { error } = await api.rpc('add_stock', {
      p_key: randomUUID(),
      p_product_id: productId(name),
      p_quantity: 500,
      p_unit_code: 'g',
    });
    expect(error).toBeNull();
  }

  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/recetas');
  await expect(page.getByRole('link', { name: /Arroz con pollo/ })).toContainText(
    'Puedes cocinarla',
  );
  await expect(page.getByRole('link', { name: /Paella/ })).toContainText('Te faltan 3 o más');
  await expectAccessible(page);
  await page.getByLabel('Tiempo').selectOption('Hasta 30 min');
  await expect(page.getByRole('link', { name: /Paella/ })).toHaveCount(0);
  await page.getByLabel('Tiempo').selectOption('Cualquiera');
  await page.getByLabel('Etiqueta').selectOption('domingo');
  await expect(page.getByRole('link', { name: /Arroz con pollo/ })).toHaveCount(0);
  await page.getByLabel('Etiqueta').selectOption('Todas');
  await page.getByLabel('Qué tengo').selectOption('Puedes cocinarla');
  await expect(page.getByRole('link', { name: /Paella/ })).toHaveCount(0);

  // RN-11: 400 g para 4 son 100 g por persona. Para 6 falta de las dos cosas.
  await page.getByRole('link', { name: /Arroz con pollo/ }).click();
  const ingredients = page.getByTestId('ingredients').getByRole('listitem');
  await expect(ingredients.nth(0)).toContainText('0,4 kg');
  await expect(page.getByTestId('availability')).toHaveText('Puedes cocinarla');
  await page.getByRole('button', { name: 'Un comensal más' }).click();
  await page.getByRole('button', { name: 'Un comensal más' }).click();
  await expect(page.getByText('6 comensales')).toBeVisible();
  await expect(ingredients.nth(0)).toContainText('0,6 kg');
  await expect(ingredients.nth(1)).toContainText('750 g');
  await expect(page.getByTestId('availability')).toHaveText('Te faltan 1 o 2');
  await expect(page.getByText('faltan 250 g')).toBeVisible();
  await page.getByRole('button', { name: 'Favorita' }).click();
  await expect(page.getByRole('button', { name: 'Favorita' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('6 comensales')).toBeVisible();
  const { data } = await api.from('recipes').select('servings').eq('id', rice).single();
  expect(data?.servings).toBe(4);

  // Los favoritos son de cada persona.
  const bea = await createPerson('Bea');
  const { data: invitation } = await api.rpc('create_invitation', { p_household_id: householdId });
  await (await apiAs(bea)).rpc('accept_invitation', { p_token: invitation?.[0]?.token ?? '' });
  const beaPage = await (await browser.newContext()).newPage();
  await signIn(beaPage, bea);
  await expect(beaPage).toHaveURL(/\/inicio$/);
  for (const [who, count] of [
    [page, 1],
    [beaPage, 0],
  ] as const) {
    await who.goto('/recetas');
    await expect(who.getByRole('link', { name: /Paella/ })).toBeVisible();
    await who.getByLabel('Solo mis favoritas').check();
    await expect(who.getByRole('link', { name: /Arroz con pollo/ })).toHaveCount(count);
    await expect(who.getByRole('link', { name: /Paella/ })).toHaveCount(0);
  }
});

test('eliminar el hogar borra también sus fotos', async ({ page }) => {
  const { ana, api, householdId } = await kitchen();
  const path = `${householdId}/${randomUUID()}/${randomUUID()}.jpg`;
  const photos = api.storage.from('recipe-photos');
  expect((await photos.upload(path, new Blob(['x'], { type: 'image/jpeg' }))).error).toBeNull();
  const { data: signed } = await photos.createSignedUrl(path, 600);
  const url = signed?.signedUrl ?? '';
  expect((await fetch(url)).ok).toBe(true);
  await signIn(page, ana);
  await expect(page).toHaveURL(/\/inicio$/);
  await page.goto('/ajustes/hogar');
  await page.getByRole('button', { name: 'Eliminar hogar' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Casa');
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page).toHaveURL(/\/bienvenida$/);
  expect((await fetch(url)).ok).toBe(false);
});

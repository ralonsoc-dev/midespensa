import { expect, test } from '@playwright/test';
import { createPerson, emailLink, newPerson, signIn } from './support/people';

test('registro, confirmación por correo y primer hogar', async ({ page }) => {
  const person = newPerson('Ana');
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill(person.name);
  await page.getByLabel('Correo electrónico').fill(person.email);
  await page.getByLabel('Contraseña').fill(person.password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();

  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(person.email);
  await page.getByLabel('Contraseña').fill(person.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Confirma tu correo antes de entrar.')).toBeVisible();

  const link = await emailLink(person.email, 'Confirma tu cuenta de MiDespensa');
  await page.goto(link);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Crea tu hogar' })).toBeVisible();
  await page.getByLabel('Nombre del hogar').fill('Casa');
  await page.getByRole('button', { name: 'Crear hogar' }).click();
  await expect(page).toHaveURL(/\/inicio$/);

  await page.goto('/ajustes');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/acceso$/);

  // El enlace es de un solo uso.
  await page.goto(link);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('El enlace ha caducado o ya se ha usado.')).toBeVisible();
});

test('recuperar la contraseña', async ({ page }) => {
  const person = await createPerson('Ana');
  await page.goto('/recuperar');
  await page.getByLabel('Correo electrónico').fill(person.email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();

  await page.goto(await emailLink(person.email, 'Cambia tu contraseña de MiDespensa'));
  await page.getByRole('button', { name: 'Continuar' }).click();
  const password = newPerson('').password;
  await page.getByLabel('Contraseña nueva').fill(password);
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page).toHaveURL(/\/bienvenida$/);

  await page.evaluate(() => localStorage.clear());
  await signIn(page, { ...person, password });
  await expect(page).toHaveURL(/\/bienvenida$/);
});

test('ni el acceso, ni el registro, ni la recuperación revelan si un correo tiene cuenta', async ({
  page,
}) => {
  const known = await createPerson('Ana');
  for (const email of [known.email, newPerson('').email]) {
    await page.goto('/acceso');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña').fill('no-es-la-correcta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('El correo o la contraseña no son correctos.')).toBeVisible();

    await page.goto('/registro');
    await page.getByLabel('Nombre').fill('Otra');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña').fill('una-contraseña-larga');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();

    await page.goto('/recuperar');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByRole('button', { name: 'Enviar enlace' }).click();
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  }
});

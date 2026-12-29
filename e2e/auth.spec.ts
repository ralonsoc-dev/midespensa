import { expect, test } from '@playwright/test';
import { createPerson, emailLink, newPerson, signIn, signUpError } from './support/people';

test('nadie puede registrarse por su cuenta', async ({ page }) => {
  await page.goto('/registro');
  await expect(page).toHaveURL(/\/acceso$/);
  await expect(page.getByText(/crear una cuenta/i)).toHaveCount(0);

  // Tampoco llamando directamente a la API.
  expect(await signUpError(newPerson('Intrusa'))).toBe('signup_disabled');
});

test('una cuenta creada por la administración entra y crea su primer hogar', async ({ page }) => {
  await signIn(page, await createPerson('Ana'));
  await expect(page.getByRole('heading', { name: 'Crea tu hogar' })).toBeVisible();
  await page.getByLabel('Nombre del hogar').fill('Casa');
  await page.getByRole('button', { name: 'Crear hogar' }).click();
  await expect(page).toHaveURL(/\/inicio$/);

  await page.goto('/ajustes');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/acceso$/);
});

test('recuperar la contraseña', async ({ page }) => {
  const person = await createPerson('Ana');
  await page.goto('/recuperar');
  await page.getByLabel('Correo electrónico').fill(person.email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();

  const link = await emailLink(person.email, 'Cambia tu contraseña de MiDespensa');
  await page.goto(link);
  await page.getByRole('button', { name: 'Continuar' }).click();
  const password = newPerson('').password;
  await page.getByLabel('Contraseña nueva').fill('corta');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText('Usa al menos 10 caracteres.')).toBeVisible();
  await page.getByLabel('Contraseña nueva').fill(password);
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page).toHaveURL(/\/bienvenida$/);

  await page.evaluate(() => localStorage.clear());
  await signIn(page, { ...person, password });
  await expect(page).toHaveURL(/\/bienvenida$/);

  // El enlace es de un solo uso.
  await page.goto(link);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('El enlace ha caducado o ya se ha usado.')).toBeVisible();
});

test('ni el acceso ni la recuperación revelan si un correo tiene cuenta', async ({ page }) => {
  const known = await createPerson('Ana');
  for (const email of [known.email, newPerson('').email]) {
    await page.goto('/acceso');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña').fill('no-es-la-correcta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('El correo o la contraseña no son correctos.')).toBeVisible();

    await page.goto('/recuperar');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByRole('button', { name: 'Enviar enlace' }).click();
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  }
});

import { randomUUID } from 'node:crypto';
import { Page, expect } from '@playwright/test';
import { SupabaseClient, createClient } from '@supabase/supabase-js';
import { Database } from '../../src/app/core/supabase/database.types';

export interface Person {
  name: string;
  email: string;
  password: string;
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}`);
  return value;
}

function client(key: string): SupabaseClient<Database> {
  return createClient<Database>(env('E2E_API_URL'), env(key), { auth: { persistSession: false } });
}

export function newPerson(name: string): Person {
  return { name, email: `e2e-${randomUUID()}@example.com`, password: randomUUID() };
}

/** Crea una cuenta ya confirmada en el Supabase local. */
export async function createPerson(name: string): Promise<Person> {
  const person = newPerson(name);
  const { error } = await client('E2E_SECRET_KEY').auth.admin.createUser({
    email: person.email,
    password: person.password,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error) throw error;
  return person;
}

/** Intenta registrarse como lo haría un desconocido y devuelve el código de error. */
export async function signUpError(person: Person): Promise<string | undefined> {
  const { error } = await client('E2E_PUBLISHABLE_KEY').auth.signUp(person);
  return error?.code;
}

/** Cliente con los mismos permisos que tendría la persona desde el navegador. */
export async function apiAs(person: Person): Promise<SupabaseClient<Database>> {
  const api = client('E2E_PUBLISHABLE_KEY');
  const { error } = await api.auth.signInWithPassword(person);
  if (error) throw error;
  return api;
}

export async function createHousehold(person: Person, name: string): Promise<string> {
  const { data, error } = await (await apiAs(person)).rpc('create_household', { p_name: name });
  if (error) throw error;
  return data;
}

export async function signIn(page: Page, person: Person): Promise<void> {
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(person.email);
  await page.getByLabel('Contraseña').fill(person.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  // Con varios navegadores a la vez, la primera carga puede acercarse a los 5 s habituales.
  await expect(page).not.toHaveURL(/\/acceso$/, { timeout: 15_000 });
}

/** Espera el correo y devuelve la ruta del enlace que contiene. */
export async function emailLink(to: string, subject: string): Promise<string> {
  const mailpit = env('E2E_MAILPIT_URL');
  let id = '';
  await expect
    .poll(async () => {
      const query = encodeURIComponent(`to:${to} subject:"${subject}"`);
      const found = (await (await fetch(`${mailpit}/api/v1/search?query=${query}`)).json()) as {
        messages: { ID: string }[];
      };
      return (id = found.messages[0]?.ID ?? '');
    })
    .not.toBe('');
  const { HTML } = (await (await fetch(`${mailpit}/api/v1/message/${id}`)).json()) as {
    HTML: string;
  };
  const href = /href="([^"]+)"/.exec(HTML)?.[1]?.replaceAll('&amp;', '&');
  if (!href) throw new Error('El correo no contiene ningún enlace');
  const url = new URL(href);
  return url.pathname + url.hash;
}

import AxeBuilder from '@axe-core/playwright';
import { Page, expect } from '@playwright/test';

/** Recoge los errores de JavaScript y de consola, incluidos los de la política de seguridad. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

export async function expectAccessible(page: Page): Promise<void> {
  const where = page.url();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `desbordamiento horizontal en ${where}`).toBe(0);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations, where).toEqual([]);
}

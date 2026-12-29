const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

/** «12,30 €» */
export function formatMoney(amount: number): string {
  return euros.format(amount);
}

/** Suma en céntimos, para que 0,1 + 0,2 sean 0,3. */
export function sumMoney(amounts: readonly (number | null)[]): number {
  return amounts.reduce<number>((sum, n) => sum + Math.round((n ?? 0) * 100), 0) / 100;
}

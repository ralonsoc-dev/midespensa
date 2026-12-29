import { UnitCode } from '@shared/domain/units';
import { sumMoney } from '@shared/domain/money';

export interface Waste {
  /** Primer día del mes. */
  month: string;
  productId: string;
  name: string;
  unit: UnitCode;
  category: string | null;
  reason: string;
  /** En unidad base. */
  quantity: number;
  /** De la parte con coste conocido. */
  value: number;
  /** En unidad base: la parte de la que no se sabe lo que costó. */
  unvalued: number;
}

export function wasteValue(rows: readonly Waste[]): number {
  return sumMoney(rows.map((row) => row.value));
}

/** Suma el valor por categoría o por motivo, de más a menos. */
export function groupWaste<K>(
  rows: readonly Waste[],
  key: (row: Waste) => K,
): { key: K; value: number; unvalued: boolean }[] {
  const groups = new Map<K, Waste[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return [...groups]
    .map(([group, items]) => ({
      key: group,
      value: wasteValue(items),
      unvalued: items.some((item) => item.unvalued > 0),
    }))
    .sort((a, b) => b.value - a.value);
}

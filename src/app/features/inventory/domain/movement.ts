import { UnitCode } from '@shared/domain/units';

export type MovementType = 'entry' | 'consumption' | 'adjustment' | 'waste';

export interface Movement {
  id: string;
  productId: string;
  productName: string;
  unit: UnitCode;
  type: MovementType;
  /** En unidad base; negativo si resta. */
  quantity: number;
  reason: string | null;
  /** La comida que lo gastó, si sigue en el menú. */
  meal: string | null;
  /** La compra por la que entró. */
  purchase: { id: string; store: string | null } | null;
  /** Deshace otro movimiento. */
  reversal: boolean;
  /** null si la persona ya no está en el hogar. */
  author: string | null;
  createdAt: string;
}

export interface MovementFilters {
  productId: string;
  type: string;
  userId: string;
  from: string;
  to: string;
}

export const MOVEMENT_TYPES: readonly { value: MovementType; label: string }[] = [
  { value: 'entry', label: $localize`Entrada` },
  { value: 'consumption', label: $localize`Consumo` },
  { value: 'adjustment', label: $localize`Ajuste` },
  { value: 'waste', label: $localize`Desperdicio` },
];

/** Coinciden con la restricción de la base de datos. */
export const WASTE_REASONS: readonly { value: string; label: string }[] = [
  { value: 'expired', label: $localize`Ha caducado` },
  { value: 'spoiled', label: $localize`Se ha estropeado` },
  { value: 'not_liked', label: $localize`No ha gustado` },
  { value: 'other', label: $localize`Otro motivo` },
];

export function reasonLabel({
  type,
  reason,
  meal,
  purchase,
  reversal,
}: Pick<Movement, 'type' | 'reason' | 'meal' | 'purchase' | 'reversal'>): string {
  if (reversal) {
    return meal ? $localize`Deshecho: ${meal}` : $localize`Preparación deshecha`;
  }
  if (meal) return meal;
  if (purchase) {
    return purchase.store ? $localize`Compra en ${purchase.store}` : $localize`Compra`;
  }
  const known = type === 'waste' ? WASTE_REASONS.find((r) => r.value === reason) : undefined;
  return known?.label ?? reason ?? '';
}

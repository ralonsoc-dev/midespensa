import { Lot, Product } from '@features/inventory';
import { Ingredient, scale } from '@features/recipes';
import { UnitCode, baseUnit, convertQuantity } from '@shared/domain/units';
import { Meal } from './meal';

/** Lo que falta para una comida, en unidad base. Lo calcula la base de datos (RN-14 y RN-15). */
export interface Need {
  mealId: string;
  productId: string;
  needed: number;
  missing: number;
}

export type Coverage = 'covered' | 'partial' | 'uncovered';

export const COVERAGE_LABELS: Record<Coverage, string> = {
  covered: $localize`Tienes todo`,
  partial: $localize`Te falta algo`,
  uncovered: $localize`Te falta todo`,
};

/** RF-305. null si no hay nada que comprobar: texto libre o receta sin cantidades. */
export function coverage(needs: readonly Pick<Need, 'needed' | 'missing'>[]): Coverage | null {
  if (!needs.length) return null;
  if (needs.every((n) => n.missing === 0)) return 'covered';
  return needs.every((n) => n.missing > 0 && n.missing === n.needed) ? 'uncovered' : 'partial';
}

/** RN-16: con receta, de un día pasado y sin confirmar. Su stock no se ha descontado. */
export function isUnconfirmed(
  meal: Pick<Meal, 'status' | 'date' | 'recipeId'>,
  today: string,
): boolean {
  return meal.status === 'planned' && meal.recipeId !== null && meal.date < today;
}

export interface PreparationItem {
  productId: string;
  name: string;
  /** Unidad en la que se muestra el producto. */
  unit: UnitCode;
  /** Exacta (RN-11): solo se redondea al escribirla en el formulario. */
  quantity: number;
  optional: boolean;
  /** Lo que se puede gastar, en `unit`. */
  available: number;
}

/**
 * RF-306: propone qué descontar. Lo opcional aparece a cero por si se ha usado.
 * Lo que va al gusto y lo que no controla existencias no se descuenta.
 */
export function preparationItems(
  ingredients: readonly Ingredient[],
  servings: number,
  diners: number,
  products: readonly Product[],
  lots: readonly Lot[],
  validOn: string,
): PreparationItem[] {
  const items = new Map<string, PreparationItem>();
  for (const { productId, quantity, unit, optional } of ingredients) {
    const product = products.find((p) => p.id === productId);
    if (!product?.tracksInventory || quantity === null || !unit) continue;
    const converted = convertQuantity(quantity, unit, product.displayUnit, product) ?? 0;
    const amount = optional ? 0 : scale(converted, servings, diners);
    const item = items.get(productId);
    items.set(productId, {
      productId,
      name: product.name,
      unit: product.displayUnit,
      quantity: (item?.quantity ?? 0) + amount,
      optional: optional && (item?.optional ?? true),
      available: item?.available ?? available(product, lots, validOn),
    });
  }
  return [...items.values()];
}

/** Lo que no había caducado ese día, en la unidad en la que se muestra. */
function available(product: Product, lots: readonly Lot[], validOn: string): number {
  const base = lots
    .filter((l) => l.productId === product.id && (!l.expiresOn || l.expiresOn >= validOn))
    .reduce((sum, l) => sum + l.quantity, 0);
  return convertQuantity(base, baseUnit(product.displayUnit), product.displayUnit) ?? 0;
}

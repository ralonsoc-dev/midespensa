import { Equivalences, UnitCode, baseUnit, convertQuantity } from '@shared/domain/units';
import { RecipeSummary, scale } from './recipe';

/** Lo que hace falta saber de un producto para comprobar si llega. */
export interface AvailableProduct extends Equivalences {
  id: string;
  displayUnit: UnitCode;
  tracksInventory: boolean;
  stock: { available: number };
}

export interface Missing {
  productId: string;
  /** Lo que falta, en unidad base. */
  quantity: number;
}

/** Menos que la mínima cantidad que se guarda: evita faltas falsas por decimales. */
const TOLERANCE = 0.0005;

/**
 * RF-506: qué productos no llegan para esos comensales. Ignora lo opcional, lo que va al gusto
 * y lo que no controla existencias. Si un producto aparece varias veces, se suma.
 */
export function missingProducts(
  recipe: Pick<RecipeSummary, 'ingredients' | 'servings'>,
  diners: number,
  products: ReadonlyMap<string, AvailableProduct>,
): Missing[] {
  const needs = new Map<string, number>();
  for (const { productId, quantity, unit, optional } of recipe.ingredients) {
    const product = products.get(productId);
    if (optional || quantity === null || !unit || !product?.tracksInventory) continue;
    const base = convertQuantity(quantity, unit, baseUnit(product.displayUnit), product);
    needs.set(
      productId,
      (needs.get(productId) ?? 0) + scale(base ?? Infinity, recipe.servings, diners),
    );
  }
  return [...needs]
    .map(([productId, needed]) => ({
      productId,
      quantity: needed - (products.get(productId)?.stock.available ?? 0),
    }))
    .filter(({ quantity }) => quantity > TOLERANCE);
}

export type Availability = 'ready' | 'few' | 'many';

export const AVAILABILITY_LABELS: Record<Availability, string> = {
  ready: $localize`Puedes cocinarla`,
  few: $localize`Te faltan 1 o 2`,
  many: $localize`Te faltan 3 o más`,
};

/** null si la receta todavía no tiene ingredientes. */
export function classify(
  recipe: Pick<RecipeSummary, 'ingredients'>,
  missing: readonly Missing[],
): Availability | null {
  if (!recipe.ingredients.length) return null;
  if (!missing.length) return 'ready';
  return missing.length <= 2 ? 'few' : 'many';
}

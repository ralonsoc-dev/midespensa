import { UnitCode, missingEquivalences } from '@shared/domain/units';
import { AvailableProduct } from './availability';
import { Recipe, parseTags } from './recipe';

export interface IngredientRow {
  productId: string;
  quantity: number | null;
  unit: string;
  optional: boolean;
  note: string;
}

export interface StepRow {
  instruction: string;
  minutes: number | null;
}

export interface RecipeForm {
  title: string;
  description: string;
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  tags: string;
  ingredients: IngredientRow[];
  steps: StepRow[];
}

type Content = Omit<Recipe, 'id' | 'favorite' | 'archived' | 'photoPath'>;

/** Una fila sin cantidad conserva una unidad por si luego se escribe. */
export function toRecipeForm(
  recipe: Content | null,
  products: ReadonlyMap<string, { displayUnit: UnitCode }>,
): RecipeForm {
  return {
    title: recipe?.title ?? '',
    description: recipe?.description ?? '',
    servings: recipe?.servings ?? 4,
    prepMinutes: recipe?.prepMinutes ?? null,
    cookMinutes: recipe?.cookMinutes ?? null,
    tags: recipe?.tags.join(', ') ?? '',
    ingredients: (recipe?.ingredients ?? []).map((i) => ({
      ...i,
      unit: i.unit ?? products.get(i.productId)?.displayUnit ?? 'g',
    })),
    steps: (recipe?.steps ?? []).map((s) => ({ ...s })),
  };
}

export function fromRecipeForm(form: RecipeForm): Content {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    servings: form.servings ?? 1,
    prepMinutes: form.prepMinutes,
    cookMinutes: form.cookMinutes,
    tags: parseTags(form.tags),
    ingredients: form.ingredients.map((i) => ({
      ...i,
      unit: i.quantity === null ? null : (i.unit as UnitCode),
      note: i.note.trim(),
    })),
    steps: form.steps.map((s) => ({ ...s, instruction: s.instruction.trim() })),
  };
}

/** RN-10: qué equivalencias faltan para usar esa unidad con ese producto. */
export function rowProblem(
  row: Pick<IngredientRow, 'quantity' | 'unit'>,
  product: Pick<AvailableProduct, 'displayUnit' | 'unitWeight' | 'density'> | undefined,
) {
  if (row.quantity === null || !product) return [];
  return missingEquivalences(row.unit as UnitCode, product.displayUnit, product);
}

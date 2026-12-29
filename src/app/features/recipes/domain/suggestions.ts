import { Availability, AvailableProduct, classify, missingProducts } from './availability';
import { RecipeSummary } from './recipe';

export interface SuggestionProduct extends AvailableProduct {
  name: string;
  /** soon: primera fecha próxima a caducar. */
  stock: { available: number; soon: string | null };
}

export interface Suggestion {
  id: string;
  title: string;
  status: Availability;
  /** Lo primero que caduca pronto de lo que lleva la receta. */
  uses: { name: string; date: string } | null;
}

/**
 * RF-202: primero las que se pueden cocinar y después las que menos productos necesitan.
 * A igualdad, las que usan lo que antes caduca.
 */
export function suggestRecipes(
  recipes: readonly RecipeSummary[],
  products: readonly SuggestionProduct[],
  /** Primera caducidad de cada producto, sin contar lo ya caducado. */
  expiries: ReadonlyMap<string, string>,
  limit = 5,
): Suggestion[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return recipes
    .filter((recipe) => !recipe.archived)
    .flatMap((recipe) => {
      const missing = missingProducts(recipe, recipe.servings, byId);
      const status = classify(recipe, missing);
      if (!status) return [];
      const dates = recipe.ingredients.flatMap((i) => expiries.get(i.productId) ?? []);
      const uses = recipe.ingredients
        .flatMap(({ productId }) => {
          const product = byId.get(productId);
          return product?.stock.soon ? [{ name: product.name, date: product.stock.soon }] : [];
        })
        .sort((a, b) => a.date.localeCompare(b.date));
      return [
        {
          suggestion: { id: recipe.id, title: recipe.title, status, uses: uses[0] ?? null },
          missing: missing.length,
          // Sin fechas va al final.
          expiry: dates.sort()[0] ?? '9999',
        },
      ];
    })
    .sort(
      (a, b) =>
        a.missing - b.missing ||
        a.expiry.localeCompare(b.expiry) ||
        a.suggestion.title.localeCompare(b.suggestion.title, 'es'),
    )
    .slice(0, limit)
    .map(({ suggestion }) => suggestion);
}

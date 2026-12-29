import { UnitCode } from '@shared/domain/units';

export interface Ingredient {
  productId: string;
  /** Sin cantidad ni unidad es «al gusto». */
  quantity: number | null;
  unit: UnitCode | null;
  optional: boolean;
  note: string;
}

export interface Step {
  instruction: string;
  minutes: number | null;
}

export interface RecipeSummary {
  id: string;
  title: string;
  photoPath: string | null;
  servings: number;
  prepMinutes: number | null;
  cookMinutes: number | null;
  tags: string[];
  favorite: boolean;
  archived: boolean;
  ingredients: Ingredient[];
}

export interface Recipe extends RecipeSummary {
  description: string;
  steps: Step[];
}

/** null si no se ha indicado ningún tiempo. */
export function totalMinutes(
  recipe: Pick<RecipeSummary, 'prepMinutes' | 'cookMinutes'>,
): number | null {
  const { prepMinutes, cookMinutes } = recipe;
  return prepMinutes === null && cookMinutes === null
    ? null
    : (prepMinutes ?? 0) + (cookMinutes ?? 0);
}

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} h` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ');
}

/** RN-11: sin redondear; el redondeo es solo al mostrar. */
export function scale(quantity: number, servings: number, diners: number): number {
  return (quantity * diners) / servings;
}

/** «Cena, rápida» → ['cena', 'rápida'], sin repetir. */
export function parseTags(text: string): string[] {
  return [
    ...new Set(
      text
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

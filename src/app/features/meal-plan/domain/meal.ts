import { addDays, addMonths, daysBetween, startOfWeek } from '@shared/domain/dates';

export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner';

export const MEAL_TYPES: readonly { value: MealType; label: string }[] = [
  { value: 'breakfast', label: $localize`Desayuno` },
  { value: 'lunch', label: $localize`Comida` },
  { value: 'snack', label: $localize`Merienda` },
  { value: 'dinner', label: $localize`Cena` },
];

export interface Meal {
  id: string;
  date: string;
  type: MealType;
  /** null si es texto libre. */
  recipeId: string | null;
  title: string;
  servings: number;
  status: 'planned' | 'prepared' | 'cancelled';
}

export type MealDetails = Pick<Meal, 'date' | 'type' | 'recipeId' | 'title' | 'servings'>;

/** Una franja de un día: donde se añade o se suelta una comida. */
export type Slot = Pick<Meal, 'date' | 'type'>;

export type PlanView = 'dia' | 'semana' | 'mes';

/** Los días que muestra una vista. El mes completa sus semanas. */
export function visibleDays(view: PlanView, date: string): string[] {
  if (view === 'dia') return [date];
  if (view === 'semana') return daysBetween(startOfWeek(date), addDays(startOfWeek(date), 6));
  const first = `${date.slice(0, 7)}-01`;
  const last = addDays(addMonths(first, 1), -1);
  return daysBetween(startOfWeek(first), addDays(startOfWeek(last), 6));
}

export function shift(view: PlanView, date: string, step: -1 | 1): string {
  if (view === 'mes') return addMonths(date, step);
  return addDays(date, view === 'dia' ? step : 7 * step);
}

/** RF-106: quién tiene declarado como alergia o intolerancia algo que lleva la receta. */
export function allergenWarnings(
  allergens: ReadonlySet<string>,
  preferences: readonly { userId: string; kind: string; allergenCode: string | null }[],
): { userId: string; codes: string[] }[] {
  const byPerson = new Map<string, Set<string>>();
  for (const { userId, kind, allergenCode } of preferences) {
    if (kind !== 'allergy' && kind !== 'intolerance') continue;
    if (!allergenCode || !allergens.has(allergenCode)) continue;
    byPerson.set(userId, (byPerson.get(userId) ?? new Set()).add(allergenCode));
  }
  return [...byPerson].map(([userId, codes]) => ({ userId, codes: [...codes] }));
}

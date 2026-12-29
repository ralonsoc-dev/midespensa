import { addDays, addMonths, daysBetween, startOfWeek } from '@shared/domain/dates';
import { sumMoney } from '@shared/domain/money';

export type SpendingView = 'semana' | 'mes';

export interface Period {
  from: string;
  to: string;
}

export interface DayTotal {
  day: string;
  total: number;
}

export interface Budget {
  /** Primer día del mes desde el que se aplica. */
  month: string;
  amount: number;
}

export interface CategoryTotal {
  /** null: líneas sin categoría. */
  name: string | null;
  total: number;
}

export interface PeriodSpending extends Period {
  total: number;
  budget: number | null;
}

export interface Comparison {
  previous: number;
  /** Lo gastado ahora menos lo de entonces. */
  difference: number;
  /** El periodo no ha terminado: se compara con los mismos días del anterior. */
  partial: boolean;
}

export function monthOf(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function periodOf(view: SpendingView, date: string): Period {
  const from = view === 'mes' ? monthOf(date) : startOfWeek(date);
  return { from, to: addDays(shift(view, from, 1), -1) };
}

export function shift(view: SpendingView, date: string, steps: number): string {
  return view === 'mes' ? addMonths(date, steps) : addDays(date, 7 * steps);
}

/** El periodo de esa fecha y los anteriores, en orden. */
export function recentPeriods(view: SpendingView, date: string, count: number): Period[] {
  const { from } = periodOf(view, date);
  return Array.from({ length: count }, (_, i) => periodOf(view, shift(view, from, i + 1 - count)));
}

export function spentIn(days: readonly DayTotal[], { from, to }: Period): number {
  return sumMoney(days.filter((d) => d.day >= from && d.day <= to).map((d) => d.total));
}

/** RF-701: el del mes o, si no tiene, el último anterior. */
export function budgetFor(budgets: readonly Budget[], month: string): Budget | null {
  return budgets
    .filter((budget) => budget.month <= month)
    .reduce<Budget | null>((last, b) => (last && last.month > b.month ? last : b), null);
}

/** A una semana le toca su parte de cada mes, según los días que tenga de cada uno. */
export function budgetIn(
  budgets: readonly Budget[],
  view: SpendingView,
  { from, to }: Period,
): number | null {
  if (view === 'mes') return budgetFor(budgets, from)?.amount ?? null;
  const shares = daysBetween(from, to).flatMap((day) => {
    const month = monthOf(day);
    const budget = budgetFor(budgets, month);
    const length = daysBetween(month, periodOf('mes', day).to).length;
    return budget ? budget.amount / length : [];
  });
  return shares.length ? Math.round(shares.reduce((a, b) => a + b, 0) * 100) / 100 : null;
}

/** RF-703. Un periodo que aún no ha empezado no se compara. */
export function compare(
  days: readonly DayTotal[],
  view: SpendingView,
  current: Period,
  today: string,
): Comparison | null {
  if (current.from > today) return null;
  const previous = periodOf(view, shift(view, current.from, -1));
  const partial = today < current.to;
  if (partial) {
    const sameDay = addDays(previous.from, daysBetween(current.from, today).length - 1);
    if (sameDay < previous.to) previous.to = sameDay;
  }
  const before = spentIn(days, previous);
  return { previous: before, difference: sumMoney([spentIn(days, current), -before]), partial };
}

/** RN-25: lo que los tiques suman y las líneas no explican. Es negativo si hubo descuentos. */
export function unitemizedIn(total: number, categories: readonly CategoryTotal[]): number {
  return sumMoney([total, -sumMoney(categories.map((c) => c.total))]);
}

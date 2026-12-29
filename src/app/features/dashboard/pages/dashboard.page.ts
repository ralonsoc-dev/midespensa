import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { liveResource } from '@core/household/live-resource';
import { FinanceRepository, budgetFor, monthOf, periodOf, spentIn } from '@features/finance';
import {
  CatalogRepository,
  StockRepository,
  StockedProduct,
  inFilter,
  withStock,
} from '@features/inventory';
import { MEAL_TYPES, MealPlanRepository } from '@features/meal-plan';
import { AVAILABILITY_LABELS, RecipesRepository, suggestRecipes } from '@features/recipes';
import { ShoppingRepository } from '@features/shopping';
import { addDays, formatDay, formatShortDay, todayIn } from '@shared/domain/dates';
import { formatMoney, sumMoney } from '@shared/domain/money';
import { Badge } from '@shared/ui/badge';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { FirstSteps } from '../ui/first-steps';
import { SummaryCard } from '../ui/summary-card';

const MAX_EXPIRING = 5;

/** RF-201 a RF-203: el día de un vistazo. */
@Component({
  selector: 'app-dashboard-page',
  imports: [Badge, ErrorState, FirstSteps, LoadingState, PageHeader, RouterLink, SummaryCard],
  templateUrl: './dashboard.page.html',
})
export class DashboardPage {
  private readonly context = inject(HouseholdContext);
  private readonly meals = inject(MealPlanRepository);
  private readonly catalog = inject(CatalogRepository);
  private readonly stock = inject(StockRepository);
  private readonly recipes = inject(RecipesRepository);
  private readonly shopping = inject(ShoppingRepository);
  private readonly finance = inject(FinanceRepository);

  protected readonly day = formatDay;
  protected readonly shortDay = formatShortDay;
  protected readonly money = formatMoney;
  protected readonly labels = AVAILABILITY_LABELS;
  protected readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );

  protected readonly data = liveResource({
    tables: ['meal_plan_entries', 'inventory_lots', 'shopping_lists', 'shopping_list_items'],
    params: () => this.context.active() ?? undefined,
    loader: async ({ id, timezone, expiryWarningDays }) => {
      const today = todayIn(timezone);
      const [week, products, lots, recipes, lists, days, budgets] = await Promise.all([
        this.meals.list(id, today, addDays(today, 6)),
        this.catalog.products(id),
        this.stock.lots(id),
        this.recipes.list(id),
        this.shopping.lists(id),
        this.finance.byDay(id, periodOf('mes', today)),
        this.finance.budgets(id),
      ]);
      const stocked = withStock(products, lots, today, expiryWarningDays);
      const expiring = stocked
        .filter((p) => inFilter(p, 'soon'))
        .sort((a, b) => (a.stock.soon ?? '').localeCompare(b.stock.soon ?? ''));
      // Vienen ordenados por caducidad: se queda la primera de cada producto.
      const expiries = new Map<string, string>();
      for (const { productId, expiresOn } of lots) {
        if (expiresOn && expiresOn >= today && !expiries.has(productId)) {
          expiries.set(productId, expiresOn);
        }
      }
      const spent = spentIn(days, periodOf('mes', today));
      const budget = budgetFor(budgets, monthOf(today))?.amount ?? null;
      return {
        empty: ![week, lots, recipes, lists, days, budgets].some((rows) => rows.length),
        meals: MEAL_TYPES.flatMap(({ value, label }) =>
          week
            .filter((m) => m.date === today && m.type === value && m.status !== 'cancelled')
            .map((m) => ({
              id: m.id,
              type: label,
              recipeId: m.recipeId,
              title: m.title,
              prepared: m.status === 'prepared',
            })),
        ),
        suggestions: suggestRecipes(recipes, stocked, expiries),
        expiring: expiring.slice(0, MAX_EXPIRING).map((p) => ({
          id: p.id,
          name: p.name,
          when: expiryLabel(p.stock.soon ?? today, today),
        })),
        moreExpiring: Math.max(0, expiring.length - MAX_EXPIRING),
        stock: stockRows(stocked),
        lists: lists
          .filter((list) => !list.archived && list.total)
          .map((list) => ({ id: list.id, name: list.name, pending: list.total - list.checked })),
        spent,
        budget: budgetText(spent, budget),
      };
    },
  }).data;
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
}

function stockRows(products: readonly StockedProduct[]) {
  const count = (filter: 'low' | 'expired') => products.filter((p) => inFilter(p, filter)).length;
  const available = products.filter((p) => !p.archived && p.stock.available > 0).length;
  const expired = count('expired');
  return [
    { filter: 'casa', label: $localize`Productos disponibles`, count: available },
    { filter: 'bajo', label: $localize`Con stock bajo`, count: count('low') },
    ...(expired ? [{ filter: 'caducado', label: $localize`Caducados`, count: expired }] : []),
  ];
}

function expiryLabel(date: string, today: string): string {
  if (date === today) return $localize`hoy`;
  return date === addDays(today, 1) ? $localize`mañana` : formatShortDay(date);
}

function budgetText(spent: number, budget: number | null): string {
  if (budget === null) return $localize`No hay presupuesto para este mes.`;
  const left = sumMoney([budget, -spent]);
  return left < 0
    ? $localize`Te has pasado ${formatMoney(-left)} del presupuesto de ${formatMoney(budget)}.`
    : $localize`Te quedan ${formatMoney(left)} de un presupuesto de ${formatMoney(budget)}.`;
}

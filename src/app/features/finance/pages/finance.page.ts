import {
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import {
  formatDate,
  formatMonth,
  formatMonthName,
  formatShortDay,
  isDate,
  todayIn,
} from '@shared/domain/dates';
import { formatMoney } from '@shared/domain/money';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { Dialog } from '@shared/ui/dialog';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { FinanceRepository } from '../data/finance.repository';
import {
  Period,
  SpendingView,
  budgetFor,
  budgetIn,
  compare,
  monthOf,
  periodOf,
  recentPeriods,
  shift,
  spentIn,
  unitemizedIn,
} from '../domain/spending';
import { BudgetForm } from '../ui/budget-form';
import { FinanceNav } from '../ui/finance-nav';
import { ChartBar, SpendingChart } from '../ui/spending-chart';

const VIEWS: readonly { value: SpendingView; label: string }[] = [
  { value: 'semana', label: $localize`Semana` },
  { value: 'mes', label: $localize`Mes` },
];
/** Periodos en la gráfica: caben en un móvil. */
const RECENT = 6;
const percent = new Intl.NumberFormat('es-ES', { style: 'percent' });

/** RF-701, RF-703 y RF-705: presupuesto, gasto y en qué se va. */
@Component({
  selector: 'app-finance-page',
  imports: [
    Alert,
    BudgetForm,
    Button,
    Card,
    Dialog,
    ErrorState,
    FinanceNav,
    LoadingState,
    LucideChevronLeft,
    LucideChevronRight,
    PageHeader,
    RouterLink,
    SpendingChart,
  ],
  templateUrl: './finance.page.html',
})
export class FinancePage {
  private readonly repository = inject(FinanceRepository);
  private readonly context = inject(HouseholdContext);
  private readonly injector = inject(Injector);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly dialogRef = viewChild.required(Dialog);

  protected readonly views = VIEWS;
  protected readonly money = formatMoney;
  protected readonly setLabel = $localize`Fijar presupuesto`;
  protected readonly changeLabel = $localize`Cambiar presupuesto`;
  protected readonly action = new Action();
  protected readonly saved = signal<string | null>(null);
  protected readonly editing = signal(false);
  protected readonly isOwner = this.context.isOwner;

  protected readonly view = computed<SpendingView>(() =>
    this.params()?.get('vista') === 'semana' ? 'semana' : 'mes',
  );
  protected readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );
  protected readonly date = computed(() => {
    const date = this.params()?.get('fecha') ?? null;
    return isDate(date) ? date : this.today();
  });
  protected readonly period = computed(() => periodOf(this.view(), this.date()));
  protected readonly previous = computed(() => shift(this.view(), this.period().from, -1));
  protected readonly next = computed(() => shift(this.view(), this.period().from, 1));
  /** El presupuesto es siempre de un mes, también al mirar una semana. */
  protected readonly month = computed(() => monthOf(this.date()));

  protected readonly data = resource({
    params: () => {
      const householdId = this.context.active()?.id;
      return householdId ? { householdId, view: this.view(), period: this.period() } : undefined;
    },
    loader: async ({ params: { householdId, view, period } }) => {
      const recent = recentPeriods(view, period.from, RECENT);
      const [days, categories, budgets] = await Promise.all([
        this.repository.byDay(householdId, { from: recent[0]?.from ?? period.from, to: period.to }),
        this.repository.byCategory(householdId, period),
        this.repository.budgets(householdId),
      ]);
      return { recent, days, categories, budgets };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });

  protected readonly budget = computed(() =>
    this.data.hasValue() ? budgetFor(this.data.value().budgets, this.month()) : null,
  );
  protected readonly bars = computed<ChartBar[]>(() => {
    if (!this.data.hasValue()) return [];
    const { recent, days, budgets } = this.data.value();
    const view = this.view();
    return recent.map((period) => ({
      ...period,
      total: spentIn(days, period),
      budget: budgetIn(budgets, view, period),
      short: view === 'mes' ? formatMonthName(period.from) : formatShortDay(period.from),
      label: this.label(period),
    }));
  });
  protected readonly current = computed(() => this.bars().at(-1) ?? null);
  protected readonly over = computed(() => {
    const { total = 0, budget = null } = this.current() ?? {};
    return budget !== null && total > budget;
  });
  protected readonly used = computed(() => {
    const { total = 0, budget = null } = this.current() ?? {};
    return this.over() ? 100 : budget ? (total / budget) * 100 : 0;
  });

  protected readonly budgetText = computed(() => {
    const { total = 0, budget = null } = this.current() ?? {};
    if (budget === null) return $localize`No hay presupuesto para estas fechas.`;
    const amount = formatMoney(budget);
    if (this.over()) {
      const excess = formatMoney(total - budget);
      return this.view() === 'mes'
        ? $localize`Te has pasado ${excess} del presupuesto de ${amount}.`
        : $localize`Te has pasado ${excess} de los ${amount} que tocan a esta semana.`;
    }
    const left = formatMoney(budget - total);
    return this.view() === 'mes'
      ? $localize`Te quedan ${left} de un presupuesto de ${amount}.`
      : $localize`Te quedan ${left} de los ${amount} que tocan a esta semana.`;
  });
  protected readonly comparisonText = computed(() => {
    if (!this.data.hasValue()) return null;
    const result = compare(this.data.value().days, this.view(), this.period(), this.today());
    if (!result) return null;
    const month = this.view() === 'mes';
    const reference = result.partial
      ? month
        ? $localize`el mes anterior a estas alturas`
        : $localize`la semana anterior a estas alturas`
      : month
        ? $localize`el mes anterior`
        : $localize`la semana anterior`;
    const before = formatMoney(result.previous);
    const difference = formatMoney(Math.abs(result.difference));
    if (!result.difference) return $localize`Lo mismo que ${reference} (${before}).`;
    return result.difference > 0
      ? $localize`${difference} más que ${reference} (${before}).`
      : $localize`${difference} menos que ${reference} (${before}).`;
  });

  /** RF-705. Las líneas sin precio y los descuentos quedan en «Sin desglosar» (RN-25). */
  protected readonly categories = computed(() => {
    const total = this.current()?.total ?? 0;
    const known = this.data.hasValue() ? this.data.value().categories : [];
    const rest = unitemizedIn(total, known);
    const rows = known.map((c) => ({ ...c, name: c.name ?? $localize`Sin categoría` }));
    if (rest) rows.push({ name: $localize`Sin desglosar`, total: rest });
    const max = Math.max(...rows.map((row) => row.total));
    return rows.map((row) => ({
      ...row,
      width: row.total > 0 ? (row.total / max) * 100 : 0,
      share: total > 0 && row.total > 0 ? percent.format(row.total / total) : '',
    }));
  });
  protected readonly dialogHeading = computed(
    () => $localize`Presupuesto desde ${formatMonth(this.month())}`,
  );

  protected label({ from, to }: Period): string {
    return this.view() === 'mes' ? formatMonth(from) : `${formatDate(from)} – ${formatDate(to)}`;
  }

  protected open(): void {
    this.saved.set(null);
    this.action.error.set(null);
    this.editing.set(true);
    afterNextRender(() => this.dialogRef().open(), { injector: this.injector });
  }

  protected close(): void {
    this.dialogRef().close();
  }

  protected save(amount: number): Promise<void> {
    return this.finish($localize`Presupuesto guardado.`, (householdId, month) =>
      this.repository.setBudget(householdId, { month, amount }),
    );
  }

  protected remove(): Promise<void> {
    return this.finish($localize`Presupuesto quitado.`, (householdId, month) =>
      this.repository.removeBudget(householdId, month),
    );
  }

  private async finish(
    message: string,
    task: (householdId: string, month: string) => Promise<void>,
  ): Promise<void> {
    const householdId = this.context.active()?.id;
    if (!householdId) return;
    if (!(await this.action.run(() => task(householdId, this.month())))) return;
    this.close();
    this.saved.set(message);
    this.data.reload();
  }
}

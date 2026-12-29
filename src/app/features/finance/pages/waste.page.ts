import { Component, computed, inject, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { WASTE_REASONS } from '@features/inventory';
import { formatMonth, formatMonthName, isDate, todayIn } from '@shared/domain/dates';
import { formatMoney } from '@shared/domain/money';
import { formatQuantity } from '@shared/domain/units';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { FinanceRepository } from '../data/finance.repository';
import { monthOf, periodOf, recentPeriods, shift } from '../domain/spending';
import { Waste, groupWaste, wasteValue } from '../domain/waste';
import { FinanceNav } from '../ui/finance-nav';
import { ChartBar, SpendingChart } from '../ui/spending-chart';

/** Los mismos que en la gráfica de gasto. */
const RECENT = 6;

/** RF-706: lo que se tira, cuánto valía y por qué. */
@Component({
  selector: 'app-waste-page',
  imports: [
    Button,
    Card,
    ErrorState,
    FinanceNav,
    LoadingState,
    LucideChevronLeft,
    LucideChevronRight,
    PageHeader,
    RouterLink,
    SpendingChart,
  ],
  template: `
    <app-page-header heading="Desperdicio" i18n-heading />
    <app-finance-nav />
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-semibold first-letter:uppercase" aria-live="polite">
        {{ label(month()) }}
      </h2>
      <nav class="flex items-center gap-2" aria-label="Fechas" i18n-aria-label>
        <a
          appButton
          variant="secondary"
          aria-label="Anterior"
          i18n-aria-label
          [routerLink]="[]"
          [queryParams]="{ fecha: previous() }"
        >
          <svg lucideChevronLeft class="size-5"></svg>
        </a>
        <a appButton variant="secondary" [routerLink]="[]" [queryParams]="{ fecha: today() }" i18n
          >Hoy</a
        >
        <a
          appButton
          variant="secondary"
          aria-label="Siguiente"
          i18n-aria-label
          [routerLink]="[]"
          [queryParams]="{ fecha: next() }"
        >
          <svg lucideChevronRight class="size-5"></svg>
        </a>
      </nav>
    </div>

    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="data.reload()" />
    } @else if (!data.hasValue()) {
      <app-loading-state />
    } @else {
      <div class="grid items-start gap-6 lg:grid-cols-2">
        <app-card>
          <section aria-labelledby="total-heading">
            <h3 id="total-heading" class="text-text-muted" i18n>Valor de lo tirado</h3>
            <p class="mt-1 text-4xl font-semibold">{{ money(total()) }}</p>
            @if (!rows().length) {
              <p class="mt-3" i18n>No hay nada anotado como desperdicio este mes.</p>
            } @else if (unvalued()) {
              <p class="mt-3 text-text-muted" i18n>
                Hay cosas sin valorar: no se sabe lo que costaron, así que valía algo más.
              </p>
            }
          </section>
        </app-card>
        <app-card>
          <section aria-labelledby="evolution-heading">
            <h3 id="evolution-heading" class="mb-3 font-semibold" i18n>Evolución</h3>
            <app-spending-chart [bars]="bars()" view="mes" [valueLabel]="valueLabel" />
          </section>
        </app-card>
        @if (rows().length) {
          @for (table of tables(); track table.id) {
            <app-card>
              <section [attr.aria-labelledby]="table.id">
                <h3 class="mb-2 font-semibold" [id]="table.id">{{ table.title }}</h3>
                <ul class="divide-y divide-border">
                  @for (group of table.groups; track group.name) {
                    <li class="flex items-baseline justify-between gap-3 py-2">
                      <span class="min-w-0 break-words">{{ group.name }}</span>
                      <span class="shrink-0 tabular-nums">{{ group.value }}</span>
                    </li>
                  }
                </ul>
              </section>
            </app-card>
          }
          <app-card class="lg:col-span-2">
            <section aria-labelledby="products-heading">
              <h3 id="products-heading" class="mb-2 font-semibold" i18n>Qué se ha tirado</h3>
              <ul class="divide-y divide-border">
                @for (row of rows(); track $index) {
                  <li class="flex items-baseline justify-between gap-3 py-2">
                    <span class="min-w-0">
                      <span class="font-medium break-words">{{ row.name }}</span>
                      <span class="block text-sm text-text-muted"
                        >{{ quantity(row) }} · {{ reason(row.reason) }}</span
                      >
                    </span>
                    <span class="shrink-0 text-right tabular-nums">{{
                      value(row.value, row.unvalued > 0)
                    }}</span>
                  </li>
                }
              </ul>
            </section>
          </app-card>
        }
      </div>
    }
  `,
})
export class WastePage {
  private readonly repository = inject(FinanceRepository);
  private readonly context = inject(HouseholdContext);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly money = formatMoney;
  protected readonly valueLabel = $localize`Tirado`;

  protected readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );
  protected readonly month = computed(() => {
    const date = this.params()?.get('fecha') ?? null;
    return monthOf(isDate(date) ? date : this.today());
  });
  protected readonly previous = computed(() => shift('mes', this.month(), -1));
  protected readonly next = computed(() => shift('mes', this.month(), 1));

  protected readonly data = resource({
    params: () => {
      const householdId = this.context.active()?.id;
      return householdId ? { householdId, month: this.month() } : undefined;
    },
    loader: async ({ params: { householdId, month } }) => {
      const recent = recentPeriods('mes', month, RECENT);
      const period = { from: recent[0]?.from ?? month, to: periodOf('mes', month).to };
      return { recent, waste: await this.repository.waste(householdId, period) };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly rows = computed(() =>
    this.data.hasValue() ? this.data.value().waste.filter((w) => w.month === this.month()) : [],
  );
  protected readonly total = computed(() => wasteValue(this.rows()));
  protected readonly unvalued = computed(() => this.rows().some((row) => row.unvalued > 0));
  protected readonly bars = computed<ChartBar[]>(() => {
    if (!this.data.hasValue()) return [];
    const { recent, waste } = this.data.value();
    return recent.map((period) => ({
      ...period,
      total: wasteValue(waste.filter((w) => w.month === period.from)),
      budget: null,
      short: formatMonthName(period.from),
      label: this.label(period.from),
    }));
  });
  protected readonly tables = computed(() => [
    {
      id: 'reasons-heading',
      title: $localize`Por motivo`,
      groups: this.groups((row) => this.reason(row.reason)),
    },
    {
      id: 'categories-heading',
      title: $localize`Por categoría`,
      groups: this.groups((row) => row.category ?? $localize`Sin categoría`),
    },
  ]);

  protected label(month: string): string {
    return formatMonth(month);
  }

  protected quantity(row: Waste): string {
    return formatQuantity(row.quantity, row.unit);
  }

  protected reason(code: string): string {
    return WASTE_REASONS.find((r) => r.value === code)?.label ?? code;
  }

  protected value(value: number, unvalued: boolean): string {
    if (!unvalued) return formatMoney(value);
    return value ? $localize`${formatMoney(value)} y algo sin valorar` : $localize`Sin valorar`;
  }

  private groups(key: (row: Waste) => string): { name: string; value: string }[] {
    return groupWaste(this.rows(), key).map((group) => ({
      name: group.key,
      value: this.value(group.value, group.unvalued),
    }));
  }
}

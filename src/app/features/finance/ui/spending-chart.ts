import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatMoney } from '@shared/domain/money';
import { PeriodSpending, SpendingView } from '../domain/spending';

export interface ChartBar extends PeriodSpending {
  /** Bajo la barra: «dic» o «28 dic». */
  short: string;
  /** Completo: «diciembre de 2026». */
  label: string;
}

/** RF-705: evolución del gasto. La última barra es el periodo elegido; las demás llevan al suyo. */
@Component({
  selector: 'app-spending-chart',
  imports: [RouterLink],
  template: `
    @if (hasBudget()) {
      <ul class="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-text-muted">
        <li class="flex items-center gap-2">
          <span class="size-3 rounded-sm bg-primary"></span>
          {{ valueLabel() }}
        </li>
        <li class="flex items-center gap-2">
          <span class="w-4 border-t-2 border-text"></span>
          <ng-container i18n>Presupuesto</ng-container>
        </li>
      </ul>
    }
    <div class="flex gap-1">
      @for (bar of bars(); track bar.from; let first = $first; let last = $last) {
        <a
          class="group relative flex min-w-0 flex-1 flex-col items-center rounded-lg pt-7 hover:bg-surface-muted"
          [routerLink]="[]"
          [queryParams]="{ vista: view(), fecha: bar.from }"
          [attr.aria-label]="describe(bar)"
          [attr.aria-current]="last ? 'true' : null"
        >
          <span
            class="pointer-events-none absolute top-0 z-10 hidden rounded-lg border border-border bg-surface px-1.5 py-0.5 text-sm whitespace-nowrap shadow-sm group-hover:block group-focus-visible:block"
            [class]="first ? 'left-0' : last ? 'right-0' : ''"
            >{{ money(bar.total) }}</span
          >
          <span class="relative flex h-40 w-full items-end justify-center border-b border-border">
            <span
              class="w-6 max-w-[70%] rounded-t bg-primary"
              [style.height.%]="percent(bar.total)"
            ></span>
            @if (bar.budget !== null) {
              <span
                class="absolute left-1/2 w-9 max-w-full -translate-x-1/2 border-t-2 border-text"
                [style.bottom.%]="percent(bar.budget)"
              ></span>
            }
          </span>
          <span
            class="py-2 text-center text-sm"
            [class]="last ? 'font-semibold' : 'text-text-muted'"
            >{{ bar.short }}</span
          >
        </a>
      }
    </div>
    <details class="mt-3">
      <summary class="flex min-h-11 cursor-pointer items-center text-primary underline" i18n>
        Ver en una tabla
      </summary>
      <table class="w-full text-left">
        <thead class="text-sm text-text-muted">
          <tr>
            <th class="py-2 font-medium" scope="col" i18n>Periodo</th>
            <th class="py-2 text-right font-medium" scope="col">{{ valueLabel() }}</th>
            @if (hasBudget()) {
              <th class="py-2 text-right font-medium" scope="col" i18n>Presupuesto</th>
            }
          </tr>
        </thead>
        <tbody class="divide-y divide-border border-t border-border">
          @for (bar of bars(); track bar.from) {
            <tr>
              <th class="py-2 font-normal" scope="row">{{ bar.label }}</th>
              <td class="py-2 pl-3 text-right tabular-nums">{{ money(bar.total) }}</td>
              @if (hasBudget()) {
                <td class="py-2 pl-3 text-right tabular-nums">
                  {{ bar.budget === null ? '—' : money(bar.budget) }}
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </details>
  `,
})
export class SpendingChart {
  readonly bars = input.required<readonly ChartBar[]>();
  readonly view = input.required<SpendingView>();
  readonly valueLabel = input($localize`Gastado`);

  protected readonly money = formatMoney;
  protected readonly hasBudget = computed(() => this.bars().some((bar) => bar.budget !== null));
  private readonly max = computed(() =>
    Math.max(...this.bars().flatMap((bar) => [bar.total, bar.budget ?? 0])),
  );

  protected percent(value: number): number {
    return this.max() ? (value / this.max()) * 100 : 0;
  }

  protected describe({ label, total }: ChartBar): string {
    return `${label}: ${formatMoney(total)}`;
  }
}

import { Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideTag } from '@lucide/angular';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { formatDate } from '@shared/domain/dates';
import { matches } from '@shared/domain/search';
import { EmptyState } from '@shared/ui/empty-state';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { FinanceRepository } from '../data/finance.repository';
import { formatPrice } from '../domain/price';
import { FinanceNav } from '../ui/finance-nav';

const percent = new Intl.NumberFormat('es-ES', { style: 'percent' });

/** RF-704: el último precio de cada producto. */
@Component({
  selector: 'app-prices-page',
  imports: [EmptyState, ErrorState, FinanceNav, LoadingState, PageHeader, RouterLink],
  template: `
    <app-page-header heading="Precios" i18n-heading />
    <app-finance-nav />
    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="data.reload()" />
    } @else if (!data.hasValue()) {
      <app-loading-state />
    } @else if (!data.value().length) {
      <app-empty-state
        [icon]="icon"
        heading="Todavía no hay precios"
        i18n-heading
        message="Anota lo que cuesta cada producto al confirmar una compra y aquí verás cómo cambia."
        i18n-message
      />
    } @else {
      <label class="mb-4 block max-w-md">
        <span class="mb-1.5 block font-medium" i18n>Buscar producto</span>
        <input
          #search
          type="search"
          class="min-h-11 w-full rounded-xl border border-border bg-surface px-3"
          (input)="query.set(search.value)"
        />
      </label>
      <ul class="divide-y divide-border rounded-2xl border border-border bg-surface">
        @for (product of visible(); track product.id) {
          <li>
            <a
              class="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted"
              [routerLink]="product.id"
            >
              <span class="min-w-0">
                <span class="block font-medium break-words">{{ product.name }}</span>
                <span class="block text-sm text-text-muted">
                  {{ date(product.last.date) }}
                  @if (product.last.store; as store) {
                    · {{ store }}
                  }
                </span>
              </span>
              <span class="shrink-0 text-right">
                <span class="block font-medium">{{ price(product.last.price, product.unit) }}</span>
                @if (product.change; as change) {
                  <span class="block text-sm text-text-muted">{{ describe(change) }}</span>
                }
              </span>
            </a>
          </li>
        } @empty {
          <li class="px-5 py-3 text-text-muted" i18n>Ningún producto coincide.</li>
        }
      </ul>
    }
  `,
})
export class PricesPage {
  private readonly repository = inject(FinanceRepository);
  private readonly context = inject(HouseholdContext);
  protected readonly icon = LucideTag;
  protected readonly date = formatDate;
  protected readonly price = formatPrice;
  protected readonly query = signal('');

  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: ({ params: householdId }) => this.repository.prices(householdId),
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly visible = computed(() =>
    (this.data.hasValue() ? this.data.value() : []).filter((p) => matches(p.name, this.query())),
  );

  protected describe(change: number): string {
    const amount = percent.format(Math.abs(change));
    return change > 0 ? $localize`${amount} más caro` : $localize`${amount} más barato`;
  }
}

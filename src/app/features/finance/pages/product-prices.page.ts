import { Component, computed, inject, resource } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { CatalogRepository } from '@features/inventory';
import { formatDate } from '@shared/domain/dates';
import { UnitCode } from '@shared/domain/units';
import { Card } from '@shared/ui/card';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { FinanceRepository } from '../data/finance.repository';
import { byStore, formatPrice } from '../domain/price';
import { FinanceNav } from '../ui/finance-nav';
import { PriceChart } from '../ui/price-chart';

/** RF-704: evolución del precio de un producto y comparación entre supermercados. */
@Component({
  selector: 'app-product-prices-page',
  imports: [Card, ErrorState, FinanceNav, LoadingState, PageHeader, PriceChart, RouterLink],
  template: `
    <app-page-header [heading]="heading()" />
    <app-finance-nav />
    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="data.reload()" />
    } @else if (!data.hasValue()) {
      <app-loading-state />
    } @else if (!data.value().product) {
      <p class="text-text-muted" i18n>Este producto no existe.</p>
    } @else if (!points().length) {
      <p class="text-text-muted" i18n>
        Aún no hay precios. Anótalos al confirmar una compra: hacen falta la cantidad y lo que ha
        costado.
      </p>
    } @else {
      <div class="grid items-start gap-6 lg:grid-cols-2">
        @if (evolves()) {
          <app-card>
            <section aria-labelledby="evolution-heading">
              <h2 id="evolution-heading" class="mb-3 font-semibold" i18n>Evolución</h2>
              <app-price-chart [points]="points()" [unit]="unit()" />
            </section>
          </app-card>
        }
        @if (stores().length > 1) {
          <app-card>
            <section aria-labelledby="stores-heading">
              <h2 id="stores-heading" class="font-semibold" i18n>Por supermercado</h2>
              <p class="mb-2 text-sm text-text-muted" i18n>
                Último precio en cada uno, del más barato al más caro.
              </p>
              <ul class="divide-y divide-border">
                @for (store of stores(); track store.id) {
                  <li class="flex items-baseline justify-between gap-3 py-2">
                    <span class="min-w-0 break-words"
                      >{{ store.store ?? unknown }}
                      <span class="block text-sm text-text-muted">{{
                        date(store.date)
                      }}</span></span
                    >
                    <span class="shrink-0 font-medium">{{ price(store.price, unit()) }}</span>
                  </li>
                }
              </ul>
            </section>
          </app-card>
        }
        <app-card class="lg:col-span-2">
          <section aria-labelledby="purchases-heading">
            <h2 id="purchases-heading" class="mb-2 font-semibold" i18n>Compras</h2>
            <table class="w-full text-left">
              <thead class="text-sm text-text-muted">
                <tr>
                  <th class="py-2 font-medium" scope="col" i18n>Fecha</th>
                  <th class="py-2 pl-3 font-medium" scope="col" i18n>Supermercado</th>
                  <th class="py-2 pl-3 text-right font-medium" scope="col" i18n>Precio</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border border-t border-border">
                @for (point of points(); track point.id) {
                  <tr>
                    <td class="py-2">
                      <a
                        class="underline underline-offset-4"
                        [routerLink]="['/compra/compras', point.purchaseId]"
                        >{{ date(point.date) }}</a
                      >
                    </td>
                    <td class="py-2 pl-3 break-words">{{ point.store ?? '—' }}</td>
                    <td class="py-2 pl-3 text-right whitespace-nowrap tabular-nums">
                      {{ price(point.price, unit()) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
        </app-card>
      </div>
    }
  `,
})
export class ProductPricesPage {
  private readonly repository = inject(FinanceRepository);
  private readonly catalog = inject(CatalogRepository);
  private readonly context = inject(HouseholdContext);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly unknown = $localize`Sin supermercado`;
  protected readonly date = formatDate;
  protected readonly price = formatPrice;

  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }) => {
      const [product, points] = await Promise.all([
        this.catalog.product(householdId, this.id),
        this.repository.priceHistory(householdId, this.id),
      ]);
      return { product, points };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  private readonly product = computed(() =>
    this.data.hasValue() ? this.data.value().product : null,
  );
  protected readonly heading = computed(() => {
    const name = this.product()?.name;
    return name ? $localize`Precio de ${name}` : $localize`Precios`;
  });
  protected readonly unit = computed<UnitCode>(() => this.product()?.displayUnit ?? 'unit');
  protected readonly points = computed(() =>
    this.data.hasValue() ? this.data.value().points : [],
  );
  protected readonly stores = computed(() => byStore(this.points()));
  protected readonly evolves = computed(() => new Set(this.points().map((p) => p.date)).size > 1);
}

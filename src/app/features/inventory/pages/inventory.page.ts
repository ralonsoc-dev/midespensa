import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideChevronRight, LucideRefrigerator, LucideTriangleAlert } from '@lucide/angular';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { liveResource } from '@core/household/live-resource';
import { formatDate, todayIn } from '@shared/domain/dates';
import { matches } from '@shared/domain/search';
import { formatQuantity } from '@shared/domain/units';
import { Badge } from '@shared/ui/badge';
import { Button } from '@shared/ui/button';
import { EmptyState } from '@shared/ui/empty-state';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { CatalogRepository } from '../data/catalog.repository';
import { StockRepository } from '../data/stock.repository';
import { groupByCategory } from '../domain/product';
import { StockFilter, filterFrom, inFilter, withStock } from '../domain/stock';

@Component({
  selector: 'app-inventory-page',
  imports: [
    Badge,
    Button,
    EmptyState,
    ErrorState,
    LoadingState,
    LucideChevronRight,
    LucideTriangleAlert,
    PageHeader,
    RouterLink,
  ],
  template: `
    <app-page-header heading="Despensa" i18n-heading>
      <div class="flex flex-wrap gap-3">
        <a appButton variant="secondary" routerLink="historial" i18n>Historial</a>
        <a appButton routerLink="productos/nuevo" i18n>Nuevo producto</a>
      </div>
    </app-page-header>

    <input
      #search
      type="search"
      class="mb-4 min-h-11 w-full rounded-xl border border-border bg-surface px-3"
      placeholder="Buscar un producto"
      i18n-placeholder
      aria-label="Buscar un producto"
      i18n-aria-label
      [value]="query()"
      (input)="query.set(search.value)"
    />

    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="catalog.reload()" />
    } @else if (catalog.hasValue()) {
      <fieldset class="mb-6">
        <legend class="sr-only" i18n>Mostrar</legend>
        <div class="flex flex-wrap gap-2">
          @for (option of filters(); track option.value) {
            <label
              class="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 has-checked:border-primary has-checked:bg-primary-soft"
            >
              <input
                type="radio"
                name="filter"
                class="size-4 accent-primary"
                [checked]="filter() === option.value"
                (change)="filter.set(option.value)"
              />
              {{ option.label }}
              @if (option.count) {
                <span class="font-semibold">{{ option.count }}</span>
              }
            </label>
          }
        </div>
      </fieldset>

      <p class="sr-only" role="status" i18n>{{ visible().length }} productos</p>
      @for (group of groups(); track group.id) {
        <section class="mb-6">
          <h2 class="mb-2 font-semibold">{{ group.name }}</h2>
          <ul class="divide-y divide-border rounded-2xl border border-border bg-surface">
            @for (product of group.products; track product.id) {
              <li>
                <a
                  [routerLink]="['productos', product.id]"
                  class="flex min-h-14 items-center gap-3 px-5 py-2 hover:bg-surface-muted"
                >
                  <span class="min-w-0 flex-1">
                    {{ product.name }}
                    <span class="flex flex-wrap gap-2">
                      @if (product.stock.expired) {
                        <app-badge kind="danger">
                          <svg lucideTriangleAlert class="size-4"></svg>
                          <ng-container i18n>Caducado</ng-container>
                        </app-badge>
                      }
                      @if (product.stock.soon; as soon) {
                        <app-badge i18n>Caduca el {{ date(soon) }}</app-badge>
                      }
                      @if (product.low) {
                        <app-badge kind="danger">
                          <svg lucideTriangleAlert class="size-4"></svg>
                          <ng-container i18n>Stock bajo</ng-container>
                        </app-badge>
                      }
                    </span>
                  </span>
                  <span class="shrink-0 text-text-muted">
                    @if (!product.tracksInventory) {
                      <ng-container i18n>Sin control</ng-container>
                    } @else if (!product.archived) {
                      {{ quantity(product.stock.available, product.displayUnit) }}
                    }
                  </span>
                  <svg lucideChevronRight class="size-5 shrink-0 text-text-muted"></svg>
                </a>
              </li>
            }
          </ul>
        </section>
      } @empty {
        <app-empty-state
          [icon]="icon"
          heading="No hay productos"
          i18n-heading
          message="Prueba con otra búsqueda u otro filtro."
          i18n-message
        />
      }
    } @else {
      <app-loading-state />
    }
  `,
})
export class InventoryPage {
  private readonly repository = inject(CatalogRepository);
  private readonly stock = inject(StockRepository);
  private readonly context = inject(HouseholdContext);
  protected readonly icon = LucideRefrigerator;
  protected readonly quantity = formatQuantity;
  protected readonly date = formatDate;
  protected readonly query = signal('');
  protected readonly filter = signal<StockFilter>(
    filterFrom(inject(ActivatedRoute).snapshot.queryParamMap.get('mostrar')),
  );

  protected readonly catalog = liveResource({
    tables: ['inventory_lots'],
    params: () => this.context.active() ?? undefined,
    loader: async (household) => {
      const [products, categories, lots] = await Promise.all([
        this.repository.products(household.id),
        this.repository.places(household.id, 'categories'),
        this.stock.lots(household.id),
      ]);
      const today = todayIn(household.timezone);
      return {
        products: withStock(products, lots, today, household.expiryWarningDays),
        categories,
      };
    },
  }).data;
  protected readonly loadError = computed(() => {
    const error = this.catalog.error();
    return error ? errorMessage(error) : null;
  });
  private readonly products = computed(() =>
    this.catalog.hasValue() ? this.catalog.value().products : [],
  );
  /** Solo se cuentan los avisos: son los que piden hacer algo. */
  protected readonly filters = computed(() => {
    const count = (filter: StockFilter) =>
      this.products().filter((p) => inFilter(p, filter)).length;
    return [
      { value: 'all', label: $localize`Todos`, count: 0 },
      { value: 'home', label: $localize`En casa`, count: 0 },
      { value: 'low', label: $localize`Stock bajo`, count: count('low') },
      { value: 'soon', label: $localize`Caducan pronto`, count: count('soon') },
      { value: 'expired', label: $localize`Caducados`, count: count('expired') },
      { value: 'archived', label: $localize`Archivados`, count: 0 },
    ] satisfies { value: StockFilter; label: string; count: number }[];
  });
  protected readonly visible = computed(() =>
    this.products().filter((p) => inFilter(p, this.filter()) && matches(p.name, this.query())),
  );
  protected readonly groups = computed(() =>
    this.catalog.hasValue()
      ? groupByCategory(this.visible(), this.catalog.value().categories, $localize`Sin categoría`)
      : [],
  );
}

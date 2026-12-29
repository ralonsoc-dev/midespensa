import { Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronRight, LucideRefrigerator } from '@lucide/angular';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { matches } from '@shared/domain/search';
import { formatQuantity } from '@shared/domain/units';
import { Button } from '@shared/ui/button';
import { EmptyState } from '@shared/ui/empty-state';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { CatalogRepository } from '../data/catalog.repository';
import { groupByCategory } from '../domain/product';

@Component({
  selector: 'app-inventory-page',
  imports: [
    Button,
    EmptyState,
    ErrorState,
    LoadingState,
    LucideChevronRight,
    PageHeader,
    RouterLink,
  ],
  template: `
    <app-page-header heading="Despensa" i18n-heading>
      <a appButton routerLink="productos/nuevo" i18n>Nuevo producto</a>
    </app-page-header>

    <div class="mb-6 flex flex-wrap items-center gap-4">
      <input
        #search
        type="search"
        class="min-h-11 min-w-0 flex-1 basis-60 rounded-xl border border-border bg-surface px-3"
        placeholder="Buscar un producto"
        i18n-placeholder
        aria-label="Buscar un producto"
        i18n-aria-label
        [value]="query()"
        (input)="query.set(search.value)"
      />
      <label class="flex min-h-11 items-center gap-2">
        <input
          #box
          type="checkbox"
          class="size-4 accent-primary"
          [checked]="archived()"
          (change)="archived.set(box.checked)"
        />
        <span i18n>Ver archivados</span>
      </label>
    </div>

    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="catalog.reload()" />
    } @else if (catalog.hasValue()) {
      <p class="sr-only" role="status" i18n>{{ visible().length }} productos</p>
      @for (group of groups(); track group.id) {
        <section class="mb-6">
          <h2 class="mb-2 font-semibold">{{ group.name }}</h2>
          <ul class="divide-y divide-border rounded-2xl border border-border bg-surface">
            @for (product of group.products; track product.id) {
              <li>
                <a
                  [routerLink]="['productos', product.id]"
                  class="flex min-h-14 items-center justify-between gap-3 px-5 py-2 hover:bg-surface-muted"
                >
                  <span>
                    {{ product.name }}
                    @if (!product.tracksInventory) {
                      <span class="block text-sm text-text-muted" i18n>Sin control de stock</span>
                    } @else if (product.minStock) {
                      <span class="block text-sm text-text-muted" i18n
                        >Mínimo: {{ quantity(product.minStock, product.displayUnit) }}</span
                      >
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
          message="Prueba con otra búsqueda o crea un producto nuevo."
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
  private readonly context = inject(HouseholdContext);
  protected readonly icon = LucideRefrigerator;
  protected readonly quantity = formatQuantity;
  protected readonly query = signal('');
  protected readonly archived = signal(false);

  protected readonly catalog = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: id }) => {
      const [products, categories] = await Promise.all([
        this.repository.products(id),
        this.repository.places(id, 'categories'),
      ]);
      return { products, categories };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.catalog.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly visible = computed(() =>
    this.catalog.hasValue()
      ? this.catalog
          .value()
          .products.filter((p) => p.archived === this.archived() && matches(p.name, this.query()))
      : [],
  );
  protected readonly groups = computed(() =>
    this.catalog.hasValue()
      ? groupByCategory(this.visible(), this.catalog.value().categories, $localize`Sin categoría`)
      : [],
  );
}

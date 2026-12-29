import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideHistory } from '@lucide/angular';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { formatQuantity } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { EmptyState } from '@shared/ui/empty-state';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { SelectField } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { CatalogRepository } from '../data/catalog.repository';
import { StockRepository } from '../data/stock.repository';
import {
  MOVEMENT_TYPES,
  Movement,
  MovementFilters,
  MovementType,
  reasonLabel,
} from '../domain/movement';

const PAGE_SIZE = 30;
const dateTime = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' });

@Component({
  selector: 'app-history-page',
  imports: [
    Alert,
    Button,
    Card,
    EmptyState,
    ErrorState,
    FormField,
    LoadingState,
    PageHeader,
    RouterLink,
    SelectField,
    TextField,
  ],
  template: `
    <app-page-header heading="Historial" i18n-heading />
    <app-card class="mb-6">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <app-select-field
          [formField]="form.productId"
          label="Producto"
          i18n-label
          [options]="products()"
        />
        <app-select-field [formField]="form.type" label="Tipo" i18n-label [options]="types" />
        <app-select-field
          [formField]="form.userId"
          label="Persona"
          i18n-label
          [options]="people()"
        />
        <app-text-field [formField]="form.from" type="date" label="Desde" i18n-label />
        <app-text-field [formField]="form.to" type="date" label="Hasta" i18n-label />
      </div>
    </app-card>

    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="reload()" />
    } @else if (history.hasValue()) {
      @if (history.value().items.length) {
        <ul class="divide-y divide-border rounded-2xl border border-border bg-surface">
          @for (movement of history.value().items; track movement.id) {
            <li class="flex items-start justify-between gap-3 px-5 py-3">
              <div class="min-w-0">
                <a
                  class="font-medium underline-offset-4 hover:underline"
                  [routerLink]="['/despensa/productos', movement.productId]"
                  >{{ movement.productName }}</a
                >
                <p class="text-sm text-text-muted">
                  {{ typeLabel(movement.type) }}
                  @if (reason(movement); as text) {
                    ·
                    @if (movement.purchase; as purchase) {
                      <a
                        class="underline underline-offset-4"
                        [routerLink]="['/compra/compras', purchase.id]"
                        >{{ text }}</a
                      >
                    } @else {
                      {{ text }}
                    }
                  }
                </p>
                <p class="text-sm text-text-muted">
                  {{ when(movement.createdAt) }} · {{ movement.author ?? gone }}
                </p>
              </div>
              <span class="shrink-0 font-medium">{{ amount(movement) }}</span>
            </li>
          }
        </ul>
        <app-alert class="mt-4" [message]="more.error()" />
        @if (history.value().hasMore) {
          <button
            appButton
            class="mt-4"
            variant="secondary"
            type="button"
            [disabled]="more.busy()"
            (click)="loadMore()"
            i18n
          >
            Ver más
          </button>
        }
      } @else {
        <app-empty-state
          [icon]="icon"
          heading="No hay movimientos"
          i18n-heading
          message="Aquí verás lo que entra, se gasta, se ajusta o se tira."
          i18n-message
        />
      }
    } @else {
      <app-loading-state />
    }
  `,
})
export class HistoryPage {
  private readonly catalog = inject(CatalogRepository);
  private readonly stock = inject(StockRepository);
  private readonly context = inject(HouseholdContext);
  protected readonly icon = LucideHistory;
  protected readonly gone = $localize`Alguien que ya no está en el hogar`;
  protected readonly reason = reasonLabel;
  protected readonly more = new Action();
  protected readonly types = [{ value: '', label: $localize`Todos` }, ...MOVEMENT_TYPES];

  private readonly filters = signal<MovementFilters>({
    productId: inject(ActivatedRoute).snapshot.queryParamMap.get('producto') ?? '',
    type: '',
    userId: '',
    from: '',
    to: '',
  });
  protected readonly form = form(this.filters);

  private readonly options = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: id }) => {
      const [products, people] = await Promise.all([
        this.catalog.products(id),
        this.stock.people(id),
      ]);
      return { products, people };
    },
  });
  protected readonly products = computed(() => [
    { value: '', label: $localize`Todos` },
    ...(this.options.hasValue() ? this.options.value().products : []).map((p) => ({
      value: p.id,
      label: p.name,
    })),
  ]);
  protected readonly people = computed(() => [
    { value: '', label: $localize`Todas` },
    ...(this.options.hasValue() ? this.options.value().people : []).map((p) => ({
      value: p.id,
      label: p.name,
    })),
  ]);

  protected readonly history = resource({
    params: () => {
      const id = this.context.active()?.id;
      return id ? { id, filters: this.filters() } : undefined;
    },
    loader: ({ params }) => this.page(params.id, params.filters),
  });
  protected readonly loadError = computed(() => {
    const error = this.history.error() ?? this.options.error();
    return error ? errorMessage(error) : null;
  });

  protected reload(): void {
    this.options.reload();
    this.history.reload();
  }

  protected async loadMore(): Promise<void> {
    const id = this.context.active()?.id;
    const current = this.history.value();
    if (!id || !current) return;
    await this.more.run(async () => {
      const next = await this.page(id, this.filters(), current.items.at(-1)?.createdAt);
      // Si mientras tanto han cambiado los filtros, esta página ya no corresponde.
      this.history.update((value) =>
        value === current ? { ...next, items: [...current.items, ...next.items] } : value,
      );
    });
  }

  protected typeLabel(type: MovementType): string {
    return MOVEMENT_TYPES.find((t) => t.value === type)?.label ?? '';
  }

  protected when(createdAt: string): string {
    return dateTime.format(new Date(createdAt));
  }

  protected amount({ quantity, unit }: Movement): string {
    return (quantity > 0 ? '+' : '') + formatQuantity(quantity, unit);
  }

  /** Pide uno de más para saber si quedan otros. */
  private async page(id: string, filters: MovementFilters, before?: string) {
    const items = await this.stock.movements(id, filters, PAGE_SIZE + 1, before);
    return { items: items.slice(0, PAGE_SIZE), hasMore: items.length > PAGE_SIZE };
  }
}

import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { LucideReceipt } from '@lucide/angular';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { formatDate } from '@shared/domain/dates';
import { formatMoney } from '@shared/domain/money';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { EmptyState } from '@shared/ui/empty-state';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { SelectField } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { PurchasesRepository } from '../data/purchases.repository';
import { PurchaseFilters } from '../domain/purchase';

const PAGE_SIZE = 30;

/** RF-702: compras por fecha y supermercado. */
@Component({
  selector: 'app-purchases-page',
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
    <app-page-header heading="Compras" i18n-heading>
      <a appButton routerLink="nueva" i18n>Registrar compra</a>
    </app-page-header>
    <app-card class="mb-6">
      <div class="grid gap-4 sm:grid-cols-3">
        <app-select-field
          [formField]="form.store"
          label="Supermercado"
          i18n-label
          [options]="stores()"
        />
        <app-text-field [formField]="form.from" type="date" label="Desde" i18n-label />
        <app-text-field [formField]="form.to" type="date" label="Hasta" i18n-label />
      </div>
    </app-card>

    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="reload()" />
    } @else if (!data.hasValue()) {
      <app-loading-state />
    } @else if (data.value().items.length) {
      <ul class="divide-y divide-border rounded-2xl border border-border bg-surface">
        @for (purchase of data.value().items; track purchase.id) {
          <li>
            <a
              class="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted"
              [routerLink]="purchase.id"
            >
              <span class="min-w-0">
                <span class="block font-medium break-words">{{ purchase.store ?? unknown }}</span>
                <span class="block text-sm text-text-muted"
                  >{{ date(purchase.date) }} ·
                  <ng-container i18n>{purchase.lines, plural,
                    =1 {1 producto}
                    other {{{ purchase.lines }} productos}
                  }</ng-container></span
                >
              </span>
              <span class="shrink-0 font-medium">{{ money(purchase.total) }}</span>
            </a>
          </li>
        }
      </ul>
      <app-alert class="mt-4" [message]="more.error()" />
      @if (data.value().hasMore) {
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
        heading="No hay compras"
        i18n-heading
        message="Aparecerán aquí al confirmar una lista o al registrar una compra."
        i18n-message
      />
    }
  `,
})
export class PurchasesPage {
  private readonly repository = inject(PurchasesRepository);
  private readonly context = inject(HouseholdContext);
  protected readonly icon = LucideReceipt;
  protected readonly unknown = $localize`Sin supermercado`;
  protected readonly date = formatDate;
  protected readonly money = formatMoney;
  protected readonly more = new Action();
  private readonly filters = signal<PurchaseFilters>({ store: '', from: '', to: '' });
  protected readonly form = form(this.filters);

  private readonly names = resource({
    params: () => this.context.active()?.id,
    loader: ({ params: householdId }) => this.repository.stores(householdId),
  });
  protected readonly stores = computed(() => [
    { value: '', label: $localize`Todos` },
    ...(this.names.hasValue() ? this.names.value() : []).map((name) => ({
      value: name,
      label: name,
    })),
  ]);
  protected readonly data = resource({
    params: () => {
      const id = this.context.active()?.id;
      return id ? { id, filters: this.filters() } : undefined;
    },
    loader: ({ params }) => this.page(params.id, params.filters, 0),
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error() ?? this.names.error();
    return error ? errorMessage(error) : null;
  });

  protected reload(): void {
    this.names.reload();
    this.data.reload();
  }

  protected async loadMore(): Promise<void> {
    const id = this.context.active()?.id;
    const current = this.data.value();
    if (!id || !current) return;
    await this.more.run(async () => {
      const next = await this.page(id, this.filters(), current.items.length);
      // Si mientras tanto han cambiado los filtros, esta página ya no corresponde.
      this.data.update((value) =>
        value === current ? { ...next, items: [...current.items, ...next.items] } : value,
      );
    });
  }

  /** Pide una de más para saber si quedan otras. */
  private async page(id: string, filters: PurchaseFilters, offset: number) {
    const items = await this.repository.list(id, filters, offset, PAGE_SIZE + 1);
    return { items: items.slice(0, PAGE_SIZE), hasMore: items.length > PAGE_SIZE };
  }
}

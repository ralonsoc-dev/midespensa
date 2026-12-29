import { Component, computed, inject, resource } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { formatDay } from '@shared/domain/dates';
import { formatMoney } from '@shared/domain/money';
import { formatAmount } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { PurchasesRepository } from '../data/purchases.repository';
import { PurchaseLine, unitemized } from '../domain/purchase';

const SAVED: Record<string, string> = {
  stocked: $localize`Compra guardada. Los productos ya están en tu despensa.`,
  saved: $localize`Compra guardada.`,
  corrected: $localize`Cambios guardados.`,
};

@Component({
  selector: 'app-purchase-page',
  imports: [Alert, Button, ErrorState, LoadingState, PageHeader, RouterLink],
  template: `
    <app-page-header [heading]="heading()">
      @if (purchase()) {
        <a appButton variant="secondary" routerLink="editar" i18n>Corregir</a>
      }
    </app-page-header>
    <app-alert class="mb-4" kind="success" [message]="saved" />
    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="data.reload()" />
    } @else if (!data.hasValue()) {
      <app-loading-state />
    } @else if (purchase(); as purchase) {
      <p class="mb-6 text-text-muted">{{ day(purchase.date) }} · {{ purchase.author ?? gone }}</p>
      <dl class="max-w-2xl divide-y divide-border rounded-2xl border border-border bg-surface">
        @for (line of purchase.lines; track line.id) {
          <div class="flex items-baseline justify-between gap-3 px-5 py-3">
            <dt class="min-w-0 break-words">
              {{ line.name }}
              <span class="text-sm text-text-muted">{{ amount(line) }}</span>
            </dt>
            <dd class="shrink-0">{{ line.price === null ? '—' : money(line.price) }}</dd>
          </div>
        }
        @if (rest(); as rest) {
          <div class="flex items-baseline justify-between gap-3 px-5 py-3 text-text-muted">
            <dt i18n>Sin desglosar</dt>
            <dd class="shrink-0">{{ money(rest) }}</dd>
          </div>
        }
        <div class="flex items-baseline justify-between gap-3 px-5 py-3 font-semibold">
          <dt i18n>Total</dt>
          <dd class="shrink-0">{{ money(purchase.total) }}</dd>
        </div>
      </dl>
    } @else {
      <p class="text-text-muted" i18n>Esta compra no existe.</p>
    }
    <a
      class="mt-6 inline-block text-primary underline underline-offset-4"
      routerLink="/compra/compras"
      i18n
      >Ver todas las compras</a
    >
  `,
})
export class PurchasePage {
  private readonly repository = inject(PurchasesRepository);
  private readonly context = inject(HouseholdContext);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly gone = $localize`Alguien que ya no está en el hogar`;
  protected readonly day = formatDay;
  protected readonly money = formatMoney;
  /** Solo al llegar después de guardar. */
  protected readonly saved =
    SAVED[String(inject(Router).currentNavigation()?.extras.state?.['saved'])] ?? null;

  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }) => ({
      purchase: await this.repository.get(householdId, this.id),
    }),
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly purchase = computed(() =>
    this.data.hasValue() ? this.data.value().purchase : null,
  );
  protected readonly heading = computed(() => this.purchase()?.store ?? $localize`Compra`);
  /** RN-25 */
  protected readonly rest = computed(() => {
    const purchase = this.purchase();
    return purchase ? unitemized(purchase.total, purchase.lines) : 0;
  });

  protected amount({ quantity, unit }: PurchaseLine): string {
    return quantity !== null && unit ? formatAmount(quantity, unit) : '';
  }
}

import { Component, computed, inject, linkedSignal, resource } from '@angular/core';
import { FormField, applyEach, form, submit, validate } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { todayIn } from '@shared/domain/dates';
import { formatMoney, sumMoney } from '@shared/domain/money';
import { formatAmount } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { NumberField } from '@shared/ui/number-field';
import { PageHeader } from '@shared/ui/page-header';
import { TextField } from '@shared/ui/text-field';
import { PurchasesRepository } from '../data/purchases.repository';
import { PurchaseLine } from '../domain/purchase';
import { priceError, purchaseRules } from '../ui/purchase-rules';

/** RF-707: corrige supermercado, fecha, total y precios. */
@Component({
  selector: 'app-edit-purchase-page',
  imports: [
    Alert,
    Button,
    Card,
    ErrorState,
    FormField,
    LoadingState,
    NumberField,
    PageHeader,
    RouterLink,
    TextField,
  ],
  template: `
    <app-page-header heading="Corregir compra" i18n-heading />
    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="data.reload()" />
    } @else if (!data.hasValue()) {
      <app-loading-state />
    } @else if (!data.value().purchase) {
      <p class="text-text-muted" i18n>Esta compra no existe.</p>
    } @else {
      <form class="flex max-w-3xl flex-col gap-6" novalidate (submit)="send($event)">
        <app-card>
          <div class="grid items-start gap-4 sm:grid-cols-3">
            <app-text-field
              [formField]="form.store"
              label="Supermercado (opcional)"
              i18n-label
              [suggestions]="data.value().stores"
            />
            <app-text-field
              [formField]="form.date"
              type="date"
              label="Día de la compra"
              i18n-label
            />
            <app-number-field
              [formField]="form.total"
              label="Total del tique, en euros"
              i18n-label
              [hint]="totalHint()"
            />
          </div>
        </app-card>

        @if (lines().length) {
          <section aria-labelledby="prices-heading">
            <h2 id="prices-heading" class="text-lg font-semibold" i18n>Precios</h2>
            <p class="mt-1 mb-4 text-text-muted" i18n>
              Lo que costó cada línea entera. Las cantidades se corrigen en la despensa, ajustando
              el producto.
            </p>
            <app-card>
              <div class="grid items-start gap-4 sm:grid-cols-2">
                @for (row of form.lines; track row; let index = $index) {
                  @if (lines()[index]; as line) {
                    <app-number-field
                      [formField]="row.price"
                      [label]="line.name"
                      [hint]="amount(line)"
                    />
                  }
                }
              </div>
            </app-card>
          </section>
        }

        <app-alert [message]="action.error()" />
        <div class="flex flex-wrap justify-end gap-3">
          <a appButton variant="secondary" [routerLink]="back" i18n>Cancelar</a>
          <button appButton type="submit" [disabled]="action.busy()" i18n>Guardar cambios</button>
        </div>
      </form>
    }
  `,
})
export class EditPurchasePage {
  private readonly repository = inject(PurchasesRepository);
  private readonly context = inject(HouseholdContext);
  private readonly router = inject(Router);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly back = ['/compra/compras', this.id];
  protected readonly action = new Action();
  private readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );

  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }) => {
      const [purchase, stores] = await Promise.all([
        this.repository.get(householdId, this.id),
        this.repository.stores(householdId),
      ]);
      return { purchase, stores };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  private readonly purchase = computed(() =>
    this.data.hasValue() ? this.data.value().purchase : null,
  );
  protected readonly lines = computed(() => this.purchase()?.lines ?? []);

  protected readonly model = linkedSignal(() => ({
    store: this.purchase()?.store ?? '',
    date: this.purchase()?.date ?? '',
    total: (this.purchase()?.total ?? null) as number | null,
    lines: this.lines().map(({ id, price }) => ({ id, price })),
  }));
  protected readonly form = form(this.model, (path) => {
    purchaseRules(path, this.today);
    applyEach(path.lines, (line) => validate(line.price, ({ value }) => priceError(value())));
  });
  protected readonly totalHint = computed(() => {
    const sum = sumMoney(this.model().lines.map((line) => line.price));
    return sum ? $localize`Los precios de abajo suman ${formatMoney(sum)}.` : '';
  });

  protected amount({ quantity, unit }: PurchaseLine): string {
    return quantity !== null && unit ? formatAmount(quantity, unit) : '';
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    this.action.error.set(null);
    const valid = await submit(this.form, async () => {
      const model = this.model();
      const saved = await this.action.run(() =>
        this.repository.update(this.id, { ...model, total: model.total ?? 0 }),
      );
      if (saved) {
        await this.router.navigate(this.back, { state: { saved: 'corrected' }, replaceUrl: true });
      }
    });
    if (!valid && !this.action.error()) {
      this.action.error.set($localize`Revisa los campos señalados.`);
    }
  }
}

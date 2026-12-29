import { Component, computed, inject, linkedSignal, resource } from '@angular/core';
import { FormField, applyEach, form, maxLength, submit, validate } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { CatalogRepository } from '@features/inventory';
import { isDate, todayIn } from '@shared/domain/dates';
import { formatMoney, sumMoney } from '@shared/domain/money';
import { UNITS } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { NumberField } from '@shared/ui/number-field';
import { PageHeader } from '@shared/ui/page-header';
import { SelectField, SelectOption } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { PurchaseRequest, PurchasesRepository } from '../data/purchases.repository';
import { ShoppingRepository } from '../data/shopping.repository';
import { PurchaseDraft, drafts } from '../domain/purchase';

type Model = Omit<PurchaseRequest, 'total'> & { total: number | null };

/** RF-606: revisa lo marcado y lo convierte en una compra y en existencias. */
@Component({
  selector: 'app-confirm-page',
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
    SelectField,
    TextField,
  ],
  templateUrl: './confirm.page.html',
})
export class ConfirmPage {
  private readonly lists = inject(ShoppingRepository);
  private readonly purchases = inject(PurchasesRepository);
  private readonly catalog = inject(CatalogRepository);
  private readonly context = inject(HouseholdContext);
  private readonly router = inject(Router);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  /** La misma en cada reintento: no se guarda dos veces (RN-23). */
  private readonly key = crypto.randomUUID();

  protected readonly back = ['/compra', this.id];
  protected readonly action = new Action();
  protected readonly estimate = $localize`Es una estimación: comprueba el envase.`;
  protected readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );

  /** No se actualiza en directo para no cambiar lo que se está escribiendo. */
  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }) => {
      const [found, products, places, stores] = await Promise.all([
        this.lists.list(householdId, this.id),
        this.catalog.products(householdId),
        this.catalog.places(householdId, 'locations'),
        this.purchases.stores(householdId),
      ]);
      const items = found && !found.list.archived ? found.items : [];
      const locations: SelectOption[] = [
        { value: '', label: $localize`Sin ubicación` },
        ...places.filter((p) => !p.archived).map((p) => ({ value: p.id, label: p.name })),
      ];
      return { lines: drafts(items, products, places, this.today()), locations, stores };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });

  protected readonly model = linkedSignal<Model>(() => ({
    store: '',
    date: this.today(),
    total: null,
    lines: (this.data.hasValue() ? this.data.value().lines : []).map(
      ({ itemId, quantity, unit, price, locationId, expiresOn }) => ({
        itemId,
        quantity,
        unit,
        price,
        locationId,
        expiresOn,
      }),
    ),
  }));
  protected readonly form = form(this.model, (path) => {
    maxLength(path.store, 80, { message: $localize`Usa como mucho 80 caracteres.` });
    validate(path.date, ({ value }) =>
      isDate(value()) && value() <= this.today()
        ? undefined
        : { kind: 'date', message: $localize`Elige hoy o un día anterior.` },
    );
    validate(path.total, ({ value }) => {
      const total = value();
      if (total === null) {
        return { kind: 'required', message: $localize`Escribe el total del tique.` };
      }
      return priceError(total);
    });
    applyEach(path.lines, (line) => {
      validate(line.quantity, ({ value, valueOf }) => {
        const quantity = value();
        const id = valueOf(line.itemId);
        if (!this.data.value()?.lines.find((l) => l.itemId === id)?.stocked) return undefined;
        if (quantity === null) {
          return { kind: 'required', message: $localize`Escribe cuánto has comprado.` };
        }
        return quantity >= 0.001 && quantity <= 1_000_000
          ? undefined
          : { kind: 'range', message: $localize`Revisa la cantidad.` };
      });
      validate(line.price, ({ value }) => priceError(value() ?? 0));
    });
  });
  protected readonly totalHint = computed(() => {
    const sum = sumMoney(this.model().lines.map((line) => line.price));
    return sum ? $localize`Los precios de abajo suman ${formatMoney(sum)}.` : '';
  });

  protected neededHint({ needed }: PurchaseDraft): string {
    return needed ? $localize`En la lista: ${needed}` : '';
  }

  protected units({ units }: PurchaseDraft): SelectOption[] {
    return units.map((code) => ({ value: code, label: UNITS[code].symbol }));
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    this.action.error.set(null);
    const valid = await submit(this.form, async () => {
      const model = this.model();
      let purchaseId = '';
      const saved = await this.action.run(async () => {
        purchaseId = await this.purchases.confirm(this.key, this.id, {
          ...model,
          total: model.total ?? 0,
        });
      });
      if (saved) {
        await this.router.navigate(['/compra/compras', purchaseId], {
          state: { saved: true },
          replaceUrl: true,
        });
      }
    });
    if (!valid && !this.action.error()) {
      this.action.error.set($localize`Revisa los campos señalados.`);
    }
  }
}

function priceError(price: number) {
  return price >= 0 && price <= 1_000_000
    ? undefined
    : { kind: 'range', message: $localize`Revisa el importe.` };
}

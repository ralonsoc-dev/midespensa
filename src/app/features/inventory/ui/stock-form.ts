import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormField, form, maxLength, submit, validate } from '@angular/forms/signals';
import { addDays } from '@shared/domain/dates';
import { UNITS, convertQuantity, convertibleUnits, baseUnit } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { NumberField } from '@shared/ui/number-field';
import { SelectField, SelectOption } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { WASTE_REASONS } from '../domain/movement';
import { Product } from '../domain/product';
import { Lot, expiryStatus } from '../domain/stock';

export type StockMode = 'add' | 'consume' | 'waste' | 'adjust' | 'details';

export interface StockFormValue {
  quantity: number | null;
  unit: string;
  locationId: string;
  expiresOn: string;
  cost: number | null;
  includeExpired: boolean;
  wasteReason: string;
  note: string;
}

/** Formulario de una operación de existencias. Cada modo muestra solo sus campos. */
@Component({
  selector: 'app-stock-form',
  imports: [Alert, Button, FormField, NumberField, SelectField, TextField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      @if (mode() !== 'details') {
        <div class="grid grid-cols-[1fr_8rem] items-start gap-3">
          <app-number-field [formField]="form.quantity" [label]="quantityLabel()" />
          <app-select-field [formField]="form.unit" label="Unidad" i18n-label [options]="units()" />
        </div>
      }
      @if (mode() === 'add' || mode() === 'details') {
        <app-select-field
          [formField]="form.locationId"
          label="Ubicación"
          i18n-label
          [options]="locations()"
        />
        <app-text-field
          [formField]="form.expiresOn"
          type="date"
          label="Caducidad (opcional)"
          i18n-label
          [hint]="expiryHint()"
        />
      }
      @if (mode() === 'add') {
        <app-number-field
          [formField]="form.cost"
          label="Lo que ha costado en total, en euros (opcional)"
          i18n-label
        />
      }
      @if (mode() === 'consume' && hasExpired()) {
        <label class="flex min-h-11 items-center gap-3">
          <input
            #expired
            type="checkbox"
            class="size-4 accent-primary"
            [checked]="form.includeExpired().value()"
            (change)="form.includeExpired().value.set(expired.checked)"
          />
          <span i18n>Usar también lo caducado</span>
        </label>
      }
      @if (mode() === 'waste') {
        <app-select-field
          [formField]="form.wasteReason"
          label="Motivo"
          i18n-label
          [options]="reasons"
        />
      }
      @if (mode() === 'adjust') {
        <app-text-field [formField]="form.note" label="Motivo (opcional)" i18n-label />
      }
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="cancelled.emit()" i18n>
          Cancelar
        </button>
        <button appButton type="submit" [disabled]="busy()" i18n>Guardar</button>
      </div>
    </form>
  `,
})
export class StockForm {
  readonly mode = input.required<StockMode>();
  readonly product = input.required<Product>();
  readonly lot = input<Lot | null>(null);
  readonly locations = input.required<readonly SelectOption[]>();
  readonly today = input.required<string>();
  readonly warningDays = input.required<number>();
  readonly hasExpired = input(false);
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<StockFormValue>();
  readonly cancelled = output();

  protected readonly reasons = WASTE_REASONS;
  protected readonly units = computed(() =>
    convertibleUnits(this.product().displayUnit, this.product()).map((code) => ({
      value: code,
      label: UNITS[code].symbol,
    })),
  );
  protected readonly quantityLabel = computed(() =>
    this.mode() === 'adjust' ? $localize`Cantidad real que queda` : $localize`Cantidad`,
  );
  protected readonly expiryHint = computed(() =>
    this.mode() === 'add' && this.product().shelfLifeDays !== null
      ? $localize`Es una estimación: comprueba el envase.`
      : '',
  );

  protected readonly model = linkedSignal<StockFormValue>(() => {
    const product = this.product();
    const lot = this.lot();
    const { displayUnit, shelfLifeDays } = product;
    return {
      // Al ajustar o tirar un lote se parte de lo que consta.
      quantity: lot ? convertQuantity(lot.quantity, baseUnit(displayUnit), displayUnit) : null,
      unit: displayUnit,
      locationId: this.initialLocation(lot ? lot.locationId : product.locationId),
      expiresOn: lot
        ? (lot.expiresOn ?? '')
        : shelfLifeDays === null
          ? ''
          : addDays(this.today(), shelfLifeDays),
      cost: null,
      includeExpired: false,
      wasteReason:
        lot && expiryStatus(lot.expiresOn, this.today(), this.warningDays()) === 'expired'
          ? 'expired'
          : 'spoiled',
      note: '',
    };
  });
  protected readonly form = form(this.model, (path) => {
    validate(path.quantity, ({ value }) => {
      const quantity = value();
      if (this.mode() === 'details') return undefined;
      if (quantity === null) {
        return { kind: 'required', message: $localize`Escribe una cantidad.` };
      }
      if (this.mode() === 'adjust' ? quantity < 0 : quantity <= 0) {
        return { kind: 'min', message: $localize`Escribe una cantidad mayor.` };
      }
      return quantity > 1_000_000
        ? { kind: 'max', message: $localize`Es una cantidad demasiado grande.` }
        : undefined;
    });
    validate(path.cost, ({ value }) => {
      const cost = value() ?? 0;
      return cost < 0 || cost > 100_000
        ? { kind: 'range', message: $localize`Revisa el importe.` }
        : undefined;
    });
    maxLength(path.note, 200, { message: $localize`Usa 200 caracteres como máximo.` });
  });

  /** Una ubicación archivada deja de proponerse. */
  private initialLocation(id: string | null): string {
    return this.locations().find((option) => option.value === id)?.value ?? '';
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => this.submitted.emit(this.form().value()));
  }
}

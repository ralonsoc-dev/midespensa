import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormField, form, maxLength, submit, validate } from '@angular/forms/signals';
import { Product } from '@features/inventory';
import { UNITS, UnitCode, convertibleUnits } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { NumberField } from '@shared/ui/number-field';
import { SelectField } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { ActualDetails, ItemDetails, ItemView } from '../domain/shopping-list';

const FREE_UNITS: readonly UnitCode[] = ['unit', 'g', 'kg', 'ml', 'l'];

/** Cambia lo que hace falta, si se añadió a mano, y anota lo que se ha comprado (RF-605). */
@Component({
  selector: 'app-item-form',
  imports: [Alert, Button, FormField, NumberField, SelectField, TextField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      @if (item().auto) {
        <p class="text-text-muted" i18n>
          Sale de tu menú ({{ item().reason }}). Si la quitas, volverá al actualizar la lista
          mientras siga haciendo falta.
        </p>
      } @else {
        @if (!item().productId) {
          <app-text-field [formField]="form.description" label="Qué comprar" i18n-label />
        }
        <div class="grid items-start gap-4 sm:grid-cols-2">
          <app-number-field [formField]="form.quantity" label="Cantidad (si quieres)" i18n-label />
          <app-select-field [formField]="form.unit" label="Unidad" i18n-label [options]="units()" />
        </div>
      }
      <fieldset class="flex flex-col gap-4 rounded-xl border border-border p-4">
        <legend class="px-1 font-medium" i18n>Al comprarlo, si quieres</legend>
        <div class="grid items-start gap-4 sm:grid-cols-2">
          <app-number-field
            [formField]="form.actualQuantity"
            label="Cantidad comprada"
            i18n-label
          />
          <app-select-field
            [formField]="form.actualUnit"
            label="Unidad comprada"
            i18n-label
            [options]="units()"
          />
          <app-number-field [formField]="form.price" label="Precio total, en euros" i18n-label />
          @if (product()?.tracksInventory) {
            <app-text-field [formField]="form.expiresOn" type="date" label="Caducidad" i18n-label />
          }
        </div>
      </fieldset>
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button
          appButton
          variant="danger"
          type="button"
          [disabled]="busy()"
          (click)="removed.emit()"
          i18n
        >
          Quitar de la lista
        </button>
        <button appButton variant="secondary" type="button" (click)="closed.emit()" i18n>
          Cerrar
        </button>
        <button appButton type="submit" [disabled]="busy()" i18n>Guardar</button>
      </div>
    </form>
  `,
})
export class ItemForm {
  readonly item = input.required<ItemView>();
  readonly product = input.required<Product | null>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<ItemDetails & ActualDetails>();
  readonly removed = output();
  readonly closed = output();

  protected readonly units = computed(() => {
    const product = this.product();
    const codes = product ? convertibleUnits(product.displayUnit, product) : FREE_UNITS;
    return codes.map((code) => ({ value: code as string, label: UNITS[code].symbol }));
  });
  private readonly defaultUnit = computed<UnitCode>(() => this.product()?.displayUnit ?? 'unit');
  protected readonly model = linkedSignal(() => ({
    description: this.item().description ?? '',
    quantity: this.item().quantity,
    unit: (this.item().unit ?? this.defaultUnit()) as string,
    actualQuantity: this.item().actualQuantity,
    actualUnit: (this.item().actualUnit ??
      (this.item().auto ? null : this.item().unit) ??
      this.defaultUnit()) as string,
    price: this.item().price,
    expiresOn: this.item().expiresOn ?? '',
  }));
  protected readonly form = form(this.model, (path) => {
    validate(path.description, ({ value }) =>
      this.item().productId || value().trim()
        ? undefined
        : { kind: 'required', message: $localize`Escribe qué hay que comprar.` },
    );
    maxLength(path.description, 120, { message: $localize`Usa como mucho 120 caracteres.` });
    for (const field of [path.quantity, path.actualQuantity]) {
      validate(field, ({ value }) => {
        const quantity = value();
        return quantity === null || (quantity >= 0.001 && quantity <= 1_000_000)
          ? undefined
          : { kind: 'range', message: $localize`Revisa la cantidad.` };
      });
    }
    validate(path.price, ({ value }) => {
      const price = value() ?? 0;
      return price >= 0 && price <= 1_000_000
        ? undefined
        : { kind: 'range', message: $localize`Revisa el importe.` };
    });
  });

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const { description, quantity, unit, actualQuantity, actualUnit, price, expiresOn } =
        this.model();
      const { productId } = this.item();
      this.submitted.emit({
        productId,
        description: productId ? null : description,
        quantity,
        unit: unit as UnitCode,
        actualQuantity,
        actualUnit: actualUnit as UnitCode,
        price,
        expiresOn: expiresOn || null,
      });
    });
  }
}

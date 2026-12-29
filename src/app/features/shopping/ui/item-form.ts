import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormField, form, maxLength, submit, validate } from '@angular/forms/signals';
import { Product } from '@features/inventory';
import { UNITS, UnitCode, convertibleUnits } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { NumberField } from '@shared/ui/number-field';
import { SelectField } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { ItemDetails, ItemView } from '../domain/shopping-list';

const FREE_UNITS: readonly UnitCode[] = ['unit', 'g', 'kg', 'ml', 'l'];

/** Cambia una línea añadida a mano. Lo que sale del menú solo se puede quitar. */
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
        @if (!item().auto) {
          <button appButton type="submit" [disabled]="busy()" i18n>Guardar</button>
        }
      </div>
    </form>
  `,
})
export class ItemForm {
  readonly item = input.required<ItemView>();
  readonly product = input.required<Product | null>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<ItemDetails>();
  readonly removed = output();
  readonly closed = output();

  protected readonly units = computed(() => {
    const product = this.product();
    const codes = product ? convertibleUnits(product.displayUnit, product) : FREE_UNITS;
    return codes.map((code) => ({ value: code as string, label: UNITS[code].symbol }));
  });
  protected readonly model = linkedSignal(() => ({
    description: this.item().description ?? '',
    quantity: this.item().quantity,
    unit: (this.item().unit ?? this.product()?.displayUnit ?? 'unit') as string,
  }));
  protected readonly form = form(this.model, (path) => {
    validate(path.description, ({ value }) =>
      this.item().productId || value().trim()
        ? undefined
        : { kind: 'required', message: $localize`Escribe qué hay que comprar.` },
    );
    maxLength(path.description, 120, { message: $localize`Usa como mucho 120 caracteres.` });
    validate(path.quantity, ({ value }) => {
      const quantity = value();
      return quantity === null || (quantity >= 0.001 && quantity <= 1_000_000)
        ? undefined
        : { kind: 'range', message: $localize`Revisa la cantidad.` };
    });
  });

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    if (this.item().auto) return;
    await submit(this.form, async () => {
      const { description, quantity, unit } = this.model();
      const { productId } = this.item();
      this.submitted.emit({
        productId,
        description: productId ? null : description,
        quantity,
        unit: unit as UnitCode,
      });
    });
  }
}

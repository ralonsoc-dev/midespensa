import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { FormField, applyEach, form, submit, validate } from '@angular/forms/signals';
import { UNITS, UnitCode, formatAmount } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { NumberField } from '@shared/ui/number-field';
import { PreparationItem } from '../domain/preparation';

export interface PrepareValue {
  items: { productId: string; quantity: number; unit: UnitCode }[];
  allowPartial: boolean;
}

interface Row {
  productId: string;
  quantity: number | null;
}

/** RF-306: revisa lo que se va a descontar antes de confirmar la preparación. */
@Component({
  selector: 'app-prepare-form',
  imports: [Alert, Button, FormField, NumberField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      @if (items().length) {
        <p class="text-text-muted" i18n>
          Se descontarán estas cantidades de tu despensa. Corrígelas si has usado otra cosa.
        </p>
        @for (row of form; track row; let index = $index) {
          @if (items()[index]; as item) {
            <app-number-field
              [formField]="row.quantity"
              [label]="label(item)"
              [hint]="available(item)"
            />
          }
        }
      } @else {
        <p class="text-text-muted" i18n>No hay nada que descontar de la despensa.</p>
      }
      @if (short().length) {
        <div class="rounded-xl border border-danger p-3">
          <p class="text-danger" role="status" i18n>
            No tienes suficiente: {{ short().join(', ') }}.
          </p>
          <label class="flex min-h-11 items-center gap-3">
            <input
              #partial
              type="checkbox"
              class="size-4 shrink-0 accent-primary"
              [checked]="allowPartial()"
              (change)="allowPartial.set(partial.checked)"
            />
            <span i18n>Descontar solo lo que hay</span>
          </label>
        </div>
      }
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="closed.emit()" i18n>
          Cerrar
        </button>
        <button
          appButton
          type="submit"
          [disabled]="busy() || (short().length > 0 && !allowPartial())"
          i18n
        >
          Confirmar preparación
        </button>
      </div>
    </form>
  `,
})
export class PrepareForm {
  readonly items = input.required<readonly PreparationItem[]>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<PrepareValue>();
  readonly closed = output();

  protected readonly allowPartial = signal(false);
  /** Si la despensa cambia mientras tanto, se conserva lo que ya se ha escrito. */
  protected readonly model = linkedSignal<readonly PreparationItem[], Row[]>({
    source: this.items,
    computation: (items, previous) =>
      items.map(({ productId, quantity }) => ({
        productId,
        quantity:
          previous?.value.find((row) => row.productId === productId)?.quantity ?? rounded(quantity),
      })),
  });
  protected readonly form = form(this.model, (path) => {
    applyEach(path, (row) => {
      validate(row.quantity, ({ value }) => {
        const quantity = value();
        return quantity === null || (quantity >= 0 && quantity <= 1_000_000)
          ? undefined
          : { kind: 'range', message: $localize`Revisa la cantidad.` };
      });
    });
  });
  protected readonly short = computed(() =>
    this.items()
      .filter((item) => this.quantity(item) - item.available > 0.0005)
      .map((item) => item.name),
  );

  protected label({ name, unit, optional }: PreparationItem): string {
    const { symbol } = UNITS[unit];
    return optional ? $localize`${name} (${symbol}), opcional` : `${name} (${symbol})`;
  }

  protected available({ available, unit }: PreparationItem): string {
    return $localize`Tienes ${formatAmount(available, unit)}`;
  }

  /** Si no se ha tocado, la cantidad exacta y no la redondeada (RN-11). */
  private quantity(item: PreparationItem): number {
    const written = this.model().find((r) => r.productId === item.productId)?.quantity ?? 0;
    return written === rounded(item.quantity) ? item.quantity : written;
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      this.submitted.emit({
        items: this.items()
          .map((item) => ({
            productId: item.productId,
            unit: item.unit,
            quantity: this.quantity(item),
          }))
          .filter((item) => item.quantity > 0),
        allowPartial: this.short().length > 0 && this.allowPartial(),
      });
    });
  }
}

function rounded(quantity: number): number {
  return Math.round(quantity * 1000) / 1000;
}

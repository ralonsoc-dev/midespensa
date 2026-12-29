import { Component, input, linkedSignal, output } from '@angular/core';
import { FormField, form, submit, validate } from '@angular/forms/signals';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { NumberField } from '@shared/ui/number-field';

/** RF-701 */
@Component({
  selector: 'app-budget-form',
  imports: [Alert, Button, FormField, NumberField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      <app-number-field
        [formField]="form.amount"
        label="Presupuesto al mes, en euros"
        i18n-label
        hint="Vale también para los meses siguientes, hasta que lo cambies."
        i18n-hint
      />
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        @if (own()) {
          <button
            appButton
            variant="danger"
            class="mr-auto"
            type="button"
            [disabled]="busy()"
            (click)="removed.emit()"
            i18n
          >
            Quitar el de este mes
          </button>
        }
        <button appButton variant="secondary" type="button" (click)="closed.emit()" i18n>
          Cerrar
        </button>
        <button appButton type="submit" [disabled]="busy()" i18n>Guardar</button>
      </div>
    </form>
  `,
})
export class BudgetForm {
  readonly amount = input.required<number | null>();
  /** El mes tiene uno propio, no heredado. */
  readonly own = input(false);
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<number>();
  readonly removed = output();
  readonly closed = output();

  protected readonly model = linkedSignal(() => ({ amount: this.amount() }));
  protected readonly form = form(this.model, (path) => {
    validate(path.amount, ({ value }) => {
      const amount = value();
      if (amount === null) return { kind: 'required', message: $localize`Escribe una cantidad.` };
      return amount >= 0 && amount <= 1_000_000
        ? undefined
        : { kind: 'range', message: $localize`Revisa la cantidad.` };
    });
  });

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const { amount } = this.model();
      if (amount !== null) this.submitted.emit(amount);
    });
  }
}

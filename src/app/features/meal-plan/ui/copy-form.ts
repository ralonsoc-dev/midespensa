import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormField, form, submit, validate } from '@angular/forms/signals';
import { addDays, formatDay, isDate, startOfWeek } from '@shared/domain/dates';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { SelectField } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';

export interface CopyValue {
  to: string;
  replace: boolean;
}

/** RF-304: elige a dónde se copia un día o una semana y qué pasa con lo que ya hubiera. */
@Component({
  selector: 'app-copy-form',
  imports: [Alert, Button, FormField, SelectField, TextField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      <p class="text-text-muted">{{ source() }}</p>
      <app-text-field
        [formField]="form.date"
        type="date"
        [label]="week() ? weekLabel : dayLabel"
        [hint]="hint()"
      />
      <app-select-field
        [formField]="form.mode"
        label="Si el destino ya tiene comidas"
        i18n-label
        [options]="modes"
      />
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="closed.emit()" i18n>
          Cerrar
        </button>
        <button appButton type="submit" [disabled]="busy()" i18n>Copiar</button>
      </div>
    </form>
  `,
})
export class CopyForm {
  /** El día, o el lunes de la semana, que se copia. */
  readonly from = input.required<string>();
  readonly week = input.required<boolean>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<CopyValue>();
  readonly closed = output();

  protected readonly weekLabel = $localize`Cualquier día de la semana de destino`;
  protected readonly dayLabel = $localize`Día de destino`;
  protected readonly modes = [
    { value: 'add', label: $localize`Conservarlas y añadir la copia` },
    { value: 'replace', label: $localize`Reemplazar las planificadas` },
  ];
  protected readonly model = linkedSignal(() => ({
    date: addDays(this.from(), this.week() ? 7 : 1),
    mode: 'add',
  }));
  protected readonly source = computed(() =>
    this.week()
      ? $localize`Se copiará la semana del ${formatDay(this.from())}.`
      : $localize`Se copiará el ${formatDay(this.from())}.`,
  );
  protected readonly hint = computed(() => {
    const { date } = this.model();
    return this.week() && isDate(date) ? $localize`Semana del ${formatDay(startOfWeek(date))}` : '';
  });
  protected readonly form = form(this.model, (path) => {
    validate(path.date, ({ value }) => {
      if (!isDate(value())) return { kind: 'date', message: $localize`Elige un día.` };
      return this.target(value()) === this.from()
        ? { kind: 'same', message: $localize`Elige una fecha distinta de la que copias.` }
        : undefined;
    });
  });

  private target(date: string): string {
    return this.week() ? startOfWeek(date) : date;
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const { date, mode } = this.model();
      this.submitted.emit({ to: this.target(date), replace: mode === 'replace' });
    });
  }
}

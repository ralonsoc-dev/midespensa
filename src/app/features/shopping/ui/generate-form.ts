import { Component, input, linkedSignal, output } from '@angular/core';
import { FormField, form, submit, validate } from '@angular/forms/signals';
import { isDate } from '@shared/domain/dates';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';
import { GenerateOptions, periodError } from '../domain/shopping-list';

/** RF-602: de qué días del menú sale la lista y qué más se incluye. */
@Component({
  selector: 'app-generate-form',
  imports: [Alert, Button, FormField, TextField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      <p class="text-text-muted" i18n>
        Se calcula lo que falta para las comidas planificadas, descontando lo que hay en casa.
      </p>
      @if (update()) {
        <p class="text-text-muted" i18n>
          Lo que hayas añadido a mano y lo que ya esté marcado se conserva.
        </p>
      }
      <div class="grid items-start gap-4 sm:grid-cols-2">
        <app-text-field [formField]="form.from" type="date" label="Primer día" i18n-label />
        <app-text-field [formField]="form.to" type="date" label="Último día" i18n-label />
      </div>
      <div>
        <label class="flex min-h-11 items-center gap-3">
          <input
            #optional
            type="checkbox"
            class="size-4 shrink-0 accent-primary"
            [checked]="form.includeOptional().value()"
            (change)="form.includeOptional().value.set(optional.checked)"
          />
          <span i18n>Incluir los ingredientes opcionales</span>
        </label>
        <label class="flex min-h-11 items-center gap-3">
          <input
            #minimum
            type="checkbox"
            class="size-4 shrink-0 accent-primary"
            [checked]="form.includeMinStock().value()"
            (change)="form.includeMinStock().value.set(minimum.checked)"
          />
          <span i18n>Reponer también hasta el stock mínimo</span>
        </label>
      </div>
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="closed.emit()" i18n>
          Cerrar
        </button>
        <button appButton type="submit" [disabled]="busy()">
          {{ update() ? updateLabel : createLabel }}
        </button>
      </div>
    </form>
  `,
})
export class GenerateForm {
  readonly initial = input.required<GenerateOptions>();
  readonly today = input.required<string>();
  /** La lista ya existe. */
  readonly update = input(false);
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<GenerateOptions>();
  readonly closed = output();

  protected readonly createLabel = $localize`Crear lista`;
  protected readonly updateLabel = $localize`Actualizar lista`;
  protected readonly model = linkedSignal(() => ({ ...this.initial() }));
  protected readonly form = form(this.model, (path) => {
    validate(path.from, ({ value }) =>
      isDate(value()) ? undefined : { kind: 'date', message: $localize`Elige un día.` },
    );
    validate(path.to, ({ value, valueOf }) => {
      if (!isDate(value())) return { kind: 'date', message: $localize`Elige un día.` };
      const from = valueOf(path.from);
      const message = isDate(from) ? periodError(from, value(), this.today()) : null;
      return message ? { kind: 'period', message } : undefined;
    });
  });

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => this.submitted.emit({ ...this.model() }));
  }
}

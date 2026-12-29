import { Component, input, linkedSignal, output } from '@angular/core';
import { FormField, form, maxLength, required, submit, validate } from '@angular/forms/signals';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';

/** Nombre de una lista, al crearla o al cambiarla. */
@Component({
  selector: 'app-list-form',
  imports: [Alert, Button, FormField, TextField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      <app-text-field [formField]="form.name" label="Nombre" i18n-label />
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="closed.emit()" i18n>
          Cerrar
        </button>
        <button appButton type="submit" [disabled]="busy()" i18n>Guardar</button>
      </div>
    </form>
  `,
})
export class ListForm {
  readonly name = input('');
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<string>();
  readonly closed = output();

  protected readonly model = linkedSignal(() => ({ name: this.name() }));
  protected readonly form = form(this.model, (path) => {
    required(path.name, { message: $localize`Escribe un nombre.` });
    validate(path.name, ({ value }) =>
      value() && !value().trim()
        ? { kind: 'blank', message: $localize`Escribe un nombre.` }
        : undefined,
    );
    maxLength(path.name, 80, { message: $localize`Usa como mucho 80 caracteres.` });
  });

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => this.submitted.emit(this.model().name.trim()));
  }
}

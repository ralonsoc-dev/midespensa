import { Component, computed, input, model, output } from '@angular/core';
import { FormValueControl, ValidationError } from '@angular/forms/signals';

let nextId = 0;

@Component({
  selector: 'app-textarea-field',
  template: `
    <label class="font-medium" [attr.for]="id">{{ label() }}</label>
    <textarea
      #control
      rows="3"
      class="w-full rounded-xl border border-border bg-surface px-3 py-2 aria-invalid:border-danger"
      [id]="id"
      [value]="value()"
      [disabled]="disabled()"
      [attr.aria-invalid]="message() ? true : null"
      [attr.aria-describedby]="message() ? id + '-error' : null"
      (input)="value.set(control.value)"
      (blur)="touch.emit()"
    ></textarea>
    @if (message(); as text) {
      <p class="text-sm text-danger" [id]="id + '-error'">{{ text }}</p>
    }
  `,
  host: { class: 'flex flex-col gap-1.5' },
})
export class TextareaField implements FormValueControl<string> {
  readonly label = input.required<string>();

  // Los enlaza la directiva formField.
  readonly value = model('');
  readonly touched = input(false);
  readonly disabled = input(false);
  readonly errors = input<readonly ValidationError.WithOptionalFieldTree[]>([]);
  readonly touch = output();

  protected readonly id = `textarea-${nextId++}`;
  protected readonly message = computed(() =>
    this.touched() && this.errors().length
      ? (this.errors()[0]?.message ?? $localize`Revisa este campo.`)
      : null,
  );
}

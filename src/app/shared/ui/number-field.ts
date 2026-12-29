import { Component, computed, input, model, output } from '@angular/core';
import { FormValueControl, ValidationError } from '@angular/forms/signals';

let nextId = 0;

@Component({
  selector: 'app-number-field',
  template: `
    <label class="font-medium" [attr.for]="id">{{ label() }}</label>
    <input
      #control
      type="number"
      step="any"
      inputmode="decimal"
      class="min-h-11 w-full rounded-xl border border-border bg-surface px-3 aria-invalid:border-danger"
      [id]="id"
      [value]="value() ?? ''"
      [disabled]="disabled()"
      [attr.aria-invalid]="message() ? true : null"
      [attr.aria-describedby]="message() ? id + '-error' : hint() ? id + '-hint' : null"
      (input)="value.set(control.value === '' ? null : control.valueAsNumber)"
      (blur)="touch.emit()"
    />
    @if (message(); as text) {
      <p class="text-sm text-danger" [id]="id + '-error'">{{ text }}</p>
    } @else if (hint()) {
      <p class="text-sm text-text-muted" [id]="id + '-hint'">{{ hint() }}</p>
    }
  `,
  host: { class: 'flex flex-col gap-1.5' },
})
export class NumberField implements FormValueControl<number | null> {
  readonly label = input.required<string>();
  readonly hint = input('');

  // Los enlaza la directiva formField.
  readonly value = model<number | null>(null);
  readonly touched = input(false);
  readonly disabled = input(false);
  readonly errors = input<readonly ValidationError.WithOptionalFieldTree[]>([]);
  readonly touch = output();

  protected readonly id = `number-${nextId++}`;
  protected readonly message = computed(() =>
    this.touched() && this.errors().length
      ? (this.errors()[0]?.message ?? $localize`Revisa este campo.`)
      : null,
  );
}

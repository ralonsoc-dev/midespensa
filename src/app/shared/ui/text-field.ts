import { Component, computed, input, model, output } from '@angular/core';
import { FormValueControl, ValidationError } from '@angular/forms/signals';

let nextId = 0;

@Component({
  selector: 'app-text-field',
  template: `
    <label class="font-medium" [attr.for]="id">{{ label() }}</label>
    <input
      #control
      class="min-h-11 w-full rounded-xl border border-border bg-surface px-3 aria-invalid:border-danger"
      [id]="id"
      [type]="type()"
      [value]="value()"
      [disabled]="disabled()"
      [attr.autocomplete]="autocomplete()"
      [attr.list]="suggestions().length ? id + '-list' : null"
      [attr.aria-required]="required() || null"
      [attr.aria-invalid]="message() ? true : null"
      [attr.aria-describedby]="message() ? id + '-error' : hint() ? id + '-hint' : null"
      (input)="value.set(control.value)"
      (blur)="touch.emit()"
    />
    @if (suggestions().length) {
      <datalist [id]="id + '-list'">
        @for (suggestion of suggestions(); track suggestion) {
          <option [value]="suggestion"></option>
        }
      </datalist>
    }
    @if (message(); as text) {
      <p class="text-sm text-danger" [id]="id + '-error'">{{ text }}</p>
    } @else if (hint()) {
      <p class="text-sm text-text-muted" [id]="id + '-hint'">{{ hint() }}</p>
    }
  `,
  host: { class: 'flex flex-col gap-1.5' },
})
export class TextField implements FormValueControl<string> {
  readonly label = input.required<string>();
  readonly type = input<'text' | 'email' | 'password' | 'date'>('text');
  readonly autocomplete = input('off');
  readonly hint = input('');
  readonly suggestions = input<readonly string[]>([]);

  // Los enlaza la directiva formField.
  readonly value = model('');
  readonly touched = input(false);
  readonly disabled = input(false);
  readonly required = input(false);
  readonly errors = input<readonly ValidationError.WithOptionalFieldTree[]>([]);
  readonly touch = output();

  protected readonly id = `field-${nextId++}`;
  protected readonly message = computed(() =>
    this.touched() && this.errors().length
      ? (this.errors()[0]?.message ?? $localize`Revisa este campo.`)
      : null,
  );
}

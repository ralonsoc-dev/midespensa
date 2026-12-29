import { Component, input, model, output } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';

export interface SelectOption {
  value: string;
  label: string;
}

let nextId = 0;

@Component({
  selector: 'app-select-field',
  template: `
    <label class="font-medium" [attr.for]="id">{{ label() }}</label>
    <select
      #control
      class="min-h-11 w-full rounded-xl border border-border bg-surface px-3"
      [id]="id"
      [disabled]="disabled()"
      (change)="value.set(control.value)"
      (blur)="touch.emit()"
    >
      @for (option of options(); track option.value) {
        <option [value]="option.value" [selected]="option.value === value()">
          {{ option.label }}
        </option>
      }
    </select>
  `,
  host: { class: 'flex flex-col gap-1.5' },
})
export class SelectField implements FormValueControl<string> {
  readonly label = input.required<string>();
  readonly options = input.required<readonly SelectOption[]>();

  // Los enlaza la directiva formField.
  readonly value = model('');
  readonly disabled = input(false);
  readonly touch = output();

  protected readonly id = `select-${nextId++}`;
}

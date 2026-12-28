import { Component, input, output } from '@angular/core';
import { LucideTriangleAlert } from '@lucide/angular';
import { Button } from './button';

@Component({
  selector: 'app-error-state',
  imports: [Button, LucideTriangleAlert],
  template: `
    <svg lucideTriangleAlert class="size-8 text-danger"></svg>
    <p>{{ message() }}</p>
    <button appButton variant="secondary" type="button" (click)="retry.emit()" i18n>
      Reintentar
    </button>
  `,
  host: {
    role: 'alert',
    class:
      'flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-6 py-10 text-center',
  },
})
export class ErrorState {
  readonly message = input.required<string>();
  readonly retry = output();
}

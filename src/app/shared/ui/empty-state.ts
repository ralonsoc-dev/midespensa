import { Component, input } from '@angular/core';
import { LucideDynamicIcon, LucideIcon } from '@lucide/angular';

@Component({
  selector: 'app-empty-state',
  imports: [LucideDynamicIcon],
  template: `
    <span class="grid size-14 place-items-center rounded-full bg-primary-soft text-primary">
      <svg [lucideIcon]="icon()" class="size-7"></svg>
    </span>
    <h2 class="text-lg font-semibold">{{ heading() }}</h2>
    <p class="max-w-md text-text-muted">{{ message() }}</p>
    <ng-content />
  `,
  host: {
    class:
      'flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-6 py-12 text-center',
  },
})
export class EmptyState {
  readonly icon = input.required<LucideIcon>();
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
}

import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-loading-state',
  template: `
    <span class="sr-only" i18n>Cargando…</span>
    @for (row of items(); track row) {
      <div class="h-16 animate-pulse rounded-2xl bg-surface-muted"></div>
    }
  `,
  host: { role: 'status', class: 'flex flex-col gap-3' },
})
export class LoadingState {
  readonly rows = input(3);
  protected readonly items = computed(() => Array.from({ length: this.rows() }, (_, i) => i));
}

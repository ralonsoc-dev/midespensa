import { Component, input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">{{ heading() }}</h1>
    <ng-content />
  `,
  host: { class: 'mb-6 flex flex-wrap items-center justify-between gap-3' },
})
export class PageHeader {
  readonly heading = input.required<string>();
}

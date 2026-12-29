import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from '@shared/ui/card';

let nextId = 0;

/** Tarjeta del panel, con un enlace a su módulo. */
@Component({
  selector: 'app-summary-card',
  imports: [Card, RouterLink],
  template: `
    <app-card class="h-full">
      <section [attr.aria-labelledby]="id">
        <div class="mb-3 flex items-baseline justify-between gap-3">
          <h2 class="font-semibold" [id]="id">{{ heading() }}</h2>
          <a class="shrink-0 text-primary underline underline-offset-4" [routerLink]="link()">{{
            linkLabel()
          }}</a>
        </div>
        <ng-content />
      </section>
    </app-card>
  `,
})
export class SummaryCard {
  readonly heading = input.required<string>();
  readonly link = input.required<string>();
  readonly linkLabel = input.required<string>();

  protected readonly id = `summary-${nextId++}`;
}

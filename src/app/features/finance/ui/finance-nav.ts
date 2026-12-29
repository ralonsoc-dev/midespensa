import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Apartados de Gastos. */
@Component({
  selector: 'app-finance-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Apartados de gastos" i18n-aria-label>
      <ul class="flex gap-5 border-b border-border">
        @for (item of items; track item.path) {
          <li>
            <a
              class="grid min-h-11 place-items-center border-b-2 border-transparent text-text-muted hover:text-text"
              [routerLink]="item.path"
              routerLinkActive="!border-primary font-semibold !text-text"
              [routerLinkActiveOptions]="{
                paths: item.exact ? 'exact' : 'subset',
                queryParams: 'ignored',
                matrixParams: 'ignored',
                fragment: 'ignored',
              }"
              ariaCurrentWhenActive="page"
              >{{ item.label }}</a
            >
          </li>
        }
      </ul>
    </nav>
  `,
  host: { class: 'mb-6 block' },
})
export class FinanceNav {
  protected readonly items = [
    { path: '/gastos', label: $localize`Gasto`, exact: true },
    { path: '/gastos/precios', label: $localize`Precios`, exact: false },
    { path: '/gastos/desperdicio', label: $localize`Desperdicio`, exact: false },
  ];
}

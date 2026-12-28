import { Component } from '@angular/core';
import { LucideShoppingCart } from '@lucide/angular';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';

@Component({
  selector: 'app-shopping-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Lista de la compra" i18n-heading />
    <app-empty-state
      [icon]="icon"
      heading="Compra solo lo que falta"
      i18n-heading
      message="Aquí compartirás las listas con las personas de tu hogar."
      i18n-message
    >
      <p class="text-sm text-text-muted" i18n>Disponible próximamente.</p>
    </app-empty-state>
  `,
})
export class ShoppingPage {
  protected readonly icon = LucideShoppingCart;
}

import { Component } from '@angular/core';
import { LucideRefrigerator } from '@lucide/angular';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';

@Component({
  selector: 'app-inventory-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Despensa" i18n-heading />
    <app-empty-state
      [icon]="icon"
      heading="Todo lo que hay en casa"
      i18n-heading
      message="Aquí controlarás cantidades, ubicaciones y caducidades."
      i18n-message
    >
      <p class="text-sm text-text-muted" i18n>Disponible próximamente.</p>
    </app-empty-state>
  `,
})
export class InventoryPage {
  protected readonly icon = LucideRefrigerator;
}

import { Component } from '@angular/core';
import { LucideHouse } from '@lucide/angular';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';

@Component({
  selector: 'app-dashboard-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Inicio" i18n-heading />
    <app-empty-state
      [icon]="icon"
      heading="Tu cocina, de un vistazo"
      i18n-heading
      message="Aquí verás las comidas de hoy, lo que está a punto de caducar y la compra pendiente."
      i18n-message
    >
      <p class="text-sm text-text-muted" i18n>Disponible próximamente.</p>
    </app-empty-state>
  `,
})
export class DashboardPage {
  protected readonly icon = LucideHouse;
}

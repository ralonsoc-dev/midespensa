import { Component } from '@angular/core';
import { LucideWallet } from '@lucide/angular';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';

@Component({
  selector: 'app-finance-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Gastos" i18n-heading />
    <app-empty-state
      [icon]="icon"
      heading="Tu gasto en comida"
      i18n-heading
      message="Aquí compararás las compras con el presupuesto del mes."
      i18n-message
    >
      <p class="text-sm text-text-muted" i18n>Disponible próximamente.</p>
    </app-empty-state>
  `,
})
export class FinancePage {
  protected readonly icon = LucideWallet;
}

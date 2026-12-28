import { Component } from '@angular/core';
import { LucideChefHat } from '@lucide/angular';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';

@Component({
  selector: 'app-recipes-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Recetas" i18n-heading />
    <app-empty-state
      [icon]="icon"
      heading="Tu recetario"
      i18n-heading
      message="Aquí guardarás recetas con las cantidades ajustadas a cada comida."
      i18n-message
    >
      <p class="text-sm text-text-muted" i18n>Disponible próximamente.</p>
    </app-empty-state>
  `,
})
export class RecipesPage {
  protected readonly icon = LucideChefHat;
}

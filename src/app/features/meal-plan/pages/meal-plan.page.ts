import { Component } from '@angular/core';
import { LucideCalendarDays } from '@lucide/angular';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';

@Component({
  selector: 'app-meal-plan-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Menú" i18n-heading />
    <app-empty-state
      [icon]="icon"
      heading="Planifica la semana"
      i18n-heading
      message="Aquí organizarás desayunos, comidas, meriendas y cenas."
      i18n-message
    >
      <p class="text-sm text-text-muted" i18n>Disponible próximamente.</p>
    </app-empty-state>
  `,
})
export class MealPlanPage {
  protected readonly icon = LucideCalendarDays;
}

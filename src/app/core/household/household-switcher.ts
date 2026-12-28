import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { HouseholdContext } from './household-context';

/** Solo aparece si la persona pertenece a más de un hogar. */
@Component({
  selector: 'app-household-switcher',
  template: `
    @if (context.households().length > 1) {
      <label class="block">
        <span class="sr-only" i18n>Hogar activo</span>
        <select
          #select
          class="min-h-11 w-full rounded-xl border border-border bg-surface px-3"
          (change)="change(select.value)"
        >
          @for (household of context.households(); track household.id) {
            <option [value]="household.id" [selected]="household.id === context.active()?.id">
              {{ household.name }}
            </option>
          }
        </select>
      </label>
    }
  `,
})
export class HouseholdSwitcher {
  private readonly router = inject(Router);
  protected readonly context = inject(HouseholdContext);

  protected async change(id: string): Promise<void> {
    await this.context.select(id);
    // Evita quedarse en el detalle de algo que pertenece al hogar anterior.
    await this.router.navigateByUrl('/inicio');
  }
}

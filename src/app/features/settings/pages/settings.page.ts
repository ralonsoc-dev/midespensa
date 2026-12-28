import { Component, inject } from '@angular/core';
import { ThemePreference, ThemeService } from '@core/theme/theme.service';
import { Card } from '@shared/ui/card';
import { PageHeader } from '@shared/ui/page-header';

@Component({
  selector: 'app-settings-page',
  imports: [Card, PageHeader],
  template: `
    <app-page-header heading="Ajustes" i18n-heading />
    <app-card>
      <fieldset>
        <legend class="mb-3 font-semibold" i18n>Apariencia</legend>
        <div class="grid gap-2 sm:grid-cols-3">
          @for (option of options; track option.value) {
            <label
              class="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border px-4 has-checked:border-primary has-checked:bg-primary-soft"
            >
              <input
                type="radio"
                name="theme"
                class="size-4 accent-primary"
                [value]="option.value"
                [checked]="theme.preference() === option.value"
                (change)="theme.setPreference(option.value)"
              />
              {{ option.label }}
            </label>
          }
        </div>
      </fieldset>
    </app-card>
  `,
})
export class SettingsPage {
  protected readonly theme = inject(ThemeService);
  protected readonly options: readonly { value: ThemePreference; label: string }[] = [
    { value: 'system', label: $localize`Según el sistema` },
    { value: 'light', label: $localize`Claro` },
    { value: 'dark', label: $localize`Oscuro` },
  ];
}

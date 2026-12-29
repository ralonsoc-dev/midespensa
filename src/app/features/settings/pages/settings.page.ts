import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronRight } from '@lucide/angular';
import { AuthService } from '@core/auth/auth.service';
import { HouseholdContext } from '@core/household/household-context';
import { ThemePreference, ThemeService } from '@core/theme/theme.service';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { PageHeader } from '@shared/ui/page-header';

@Component({
  selector: 'app-settings-page',
  imports: [Button, Card, LucideChevronRight, PageHeader, RouterLink],
  template: `
    <app-page-header heading="Ajustes" i18n-heading />
    <div class="flex flex-col gap-6">
      <nav
        class="overflow-hidden rounded-2xl border border-border bg-surface"
        aria-label="Apartados de ajustes"
        i18n-aria-label
      >
        <ul class="divide-y divide-border">
          @for (link of links; track link.path) {
            <li>
              <a
                [routerLink]="link.path"
                class="flex min-h-14 items-center justify-between gap-3 px-5 hover:bg-surface-muted"
              >
                <span>
                  {{ link.label }}
                  @if (link.path === 'hogar') {
                    <span class="block text-sm text-text-muted">{{ context.active()?.name }}</span>
                  }
                </span>
                <svg lucideChevronRight class="size-5 shrink-0 text-text-muted"></svg>
              </a>
            </li>
          }
        </ul>
      </nav>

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

      <button
        appButton
        class="self-start"
        variant="secondary"
        type="button"
        (click)="auth.signOut()"
        i18n
      >
        Cerrar sesión
      </button>
    </div>
  `,
})
export class SettingsPage {
  protected readonly auth = inject(AuthService);
  protected readonly context = inject(HouseholdContext);
  protected readonly theme = inject(ThemeService);
  protected readonly links = [
    { path: 'hogar', label: $localize`Hogar` },
    { path: 'preferencias', label: $localize`Preferencias alimentarias` },
    { path: 'categorias', label: $localize`Categorías y ubicaciones` },
    { path: 'cuenta', label: $localize`Cuenta` },
  ];
  protected readonly options: readonly { value: ThemePreference; label: string }[] = [
    { value: 'system', label: $localize`Según el sistema` },
    { value: 'light', label: $localize`Claro` },
    { value: 'dark', label: $localize`Oscuro` },
  ];
}

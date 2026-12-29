import { Component, computed, inject, resource } from '@angular/core';
import { AuthService } from '@core/auth/auth.service';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { ALLERGENS } from '@shared/domain/allergens';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { HouseholdsRepository } from '../data/households.repository';
import { Preference, PreferenceKind, preferenceLabel } from '../domain/preferences';

@Component({
  selector: 'app-preferences-page',
  imports: [Alert, Button, Card, ErrorState, LoadingState, PageHeader],
  templateUrl: './preferences.page.html',
})
export class PreferencesPage {
  private readonly repository = inject(HouseholdsRepository);
  private readonly auth = inject(AuthService);
  protected readonly context = inject(HouseholdContext);
  protected readonly action = new Action();
  private queue: Promise<unknown> = Promise.resolve();
  protected readonly allergens = ALLERGENS;
  protected readonly label = preferenceLabel;

  protected readonly allergenGroups: readonly { kind: PreferenceKind; label: string }[] = [
    { kind: 'allergy', label: $localize`Alergias` },
    { kind: 'intolerance', label: $localize`Intolerancias` },
  ];
  protected readonly textGroups: readonly { kind: PreferenceKind; label: string; add: string }[] = [
    { kind: 'diet', label: $localize`Dieta`, add: $localize`Añadir dieta` },
    { kind: 'dislike', label: $localize`Alimentos que no quiero`, add: $localize`Añadir alimento` },
  ];

  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: id }) => {
      const [preferences, members] = await Promise.all([
        this.repository.preferences(id),
        this.repository.members(id),
      ]);
      return { preferences, members };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  private readonly mine = computed(() => {
    const userId = this.auth.user()?.id;
    return this.data.hasValue()
      ? this.data.value().preferences.filter((p) => p.userId === userId)
      : [];
  });
  protected readonly others = computed(() => {
    if (!this.data.hasValue()) return [];
    const { members, preferences } = this.data.value();
    return members
      .filter((m) => m.userId !== this.auth.user()?.id)
      .map((m) => ({
        name: m.name,
        summary: preferences
          .filter((p) => p.userId === m.userId)
          .map((p) => `${this.kindLabel(p.kind)}: ${preferenceLabel(p)}`),
      }))
      .filter((m) => m.summary.length);
  });

  protected ofKind(kind: PreferenceKind): Preference[] {
    return this.mine().filter((p) => p.kind === kind && p.value !== null);
  }

  protected find(kind: PreferenceKind, code: string): Preference | undefined {
    return this.mine().find((p) => p.kind === kind && p.allergenCode === code);
  }

  protected async toggle(kind: PreferenceKind, code: string, box: HTMLInputElement): Promise<void> {
    const wanted = box.checked;
    await this.change(async (householdId) => {
      const existing = this.find(kind, code);
      if (wanted && !existing) {
        await this.repository.addPreference(householdId, kind, { allergenCode: code });
      } else if (!wanted && existing) {
        await this.repository.removePreference(existing.id);
      }
    });
    // Si ha fallado, la casilla vuelve a reflejar lo guardado.
    box.checked = !!this.find(kind, code);
  }

  protected async add(event: Event, kind: PreferenceKind, field: HTMLInputElement): Promise<void> {
    event.preventDefault();
    const value = field.value.trim();
    if (!value) return;
    const done = await this.change((householdId) =>
      this.repository.addPreference(householdId, kind, { value }),
    );
    if (done) field.value = '';
  }

  protected remove(preference: Preference): Promise<boolean> {
    return this.change(() => this.repository.removePreference(preference.id));
  }

  private kindLabel(kind: PreferenceKind): string {
    return [...this.allergenGroups, ...this.textGroups].find((g) => g.kind === kind)?.label ?? '';
  }

  /** Guarda los cambios de uno en uno, sin bloquear las casillas ni perder el foco. */
  private change(task: (householdId: string) => Promise<void>): Promise<boolean> {
    const result = this.queue.then(() =>
      this.action.run(async () => {
        const id = this.context.active()?.id;
        if (!id) return;
        await task(id);
        const preferences = await this.repository.preferences(id);
        this.data.update((data) => data && { ...data, preferences });
      }),
    );
    this.queue = result;
    return result;
  }
}

import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '@core/auth/auth.service';
import { errorMessage } from '@core/errors/app-error';
import { OfflineListStore } from '@core/offline/data/offline-list.store';
import { HouseholdContextRepository, HouseholdSummary } from './data/household-context.repository';

/** Hogares de la persona y cuál está activo. Los demás módulos leen de aquí. */
@Injectable({ providedIn: 'root' })
export class HouseholdContext {
  private readonly auth = inject(AuthService);
  private readonly repository = inject(HouseholdContextRepository);
  private readonly offline = inject(OfflineListStore);
  private readonly activeId = signal<string | null>(null);
  private loading: Promise<void> | null = null;
  private saving: Promise<void> = Promise.resolve();

  readonly households = signal<readonly HouseholdSummary[]>([]);
  readonly displayName = signal('');
  readonly error = signal<string | null>(null);
  readonly active = computed(
    () => this.households().find((h) => h.id === this.activeId()) ?? this.households()[0] ?? null,
  );
  readonly isOwner = computed(() => this.active()?.role === 'owner');

  /** Carga una vez; las llamadas simultáneas comparten la petición. */
  load(): Promise<void> {
    if (!this.auth.user()) return Promise.resolve();
    return (this.loading ??= this.fetch());
  }

  reload(): Promise<void> {
    this.loading = this.fetch();
    return this.loading;
  }

  /** Los cambios se guardan en orden, aunque se elijan varios hogares seguidos. */
  select(householdId: string): Promise<void> {
    const userId = this.auth.user()?.id;
    this.activeId.set(householdId);
    if (userId) {
      this.saving = this.saving
        .then(() => this.repository.setLast(userId, householdId))
        // Si falla, solo afecta a qué hogar se abre la próxima vez.
        .catch(() => undefined);
    }
    return this.saving;
  }

  private async fetch(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) return;
    try {
      await this.saving;
      const data = await this.repository.load(userId);
      this.households.set(data.households);
      // Quien ya no está en un hogar no conserva su lista.
      this.offline.keepIf((list) => data.households.some((h) => h.id === list.householdId));
      this.displayName.set(data.displayName);
      this.activeId.set(data.lastHouseholdId);
      this.error.set(null);
    } catch (error) {
      this.error.set(errorMessage(error));
      this.loading = null;
    }
  }
}

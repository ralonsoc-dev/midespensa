import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { PendingInvitation } from '@core/household/pending-invitation';
import { OfflineListStore } from '@core/offline/data/offline-list.store';
import { AuthRepository, AuthUser } from './data/auth.repository';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly repository = inject(AuthRepository);
  private readonly pendingInvitation = inject(PendingInvitation);
  private readonly offline = inject(OfflineListStore);
  private readonly document = inject(DOCUMENT);

  private readonly current = signal<AuthUser | null>(null, {
    equal: (a, b) => a?.id === b?.id && a?.email === b?.email,
  });
  readonly user = this.current.asReadonly();

  /** Se resuelve cuando ya se sabe si hay una sesión guardada. */
  readonly ready = new Promise<void>((resolve) => {
    this.repository.onChange((user) => {
      const previous = this.current();
      this.current.set(user);
      // Sin conexión no hay usuario, pero la sesión guardada sigue siendo suya.
      const owner = user?.id ?? this.repository.storedUserId();
      this.offline.keepIf((list) => list.userId === owner);
      resolve();
      // Sesión cerrada o cambiada, quizá en otra pestaña: se descarta todo lo que hay en memoria.
      if (previous && previous.id !== user?.id) this.document.location.assign('/');
    });
  });

  async signOut(): Promise<void> {
    this.pendingInvitation.clear();
    this.offline.clear();
    await this.repository.signOut();
  }

  async deleteAccount(): Promise<void> {
    await this.repository.deleteAccount();
    await this.signOut();
  }
}

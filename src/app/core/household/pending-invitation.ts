import { Injectable } from '@angular/core';

const KEY = 'midespensa.invitation';

/**
 * Recuerda una invitación mientras la persona se registra y confirma su correo,
 * algo que suele terminar en otra pestaña.
 */
@Injectable({ providedIn: 'root' })
export class PendingInvitation {
  get(): string | null {
    return localStorage.getItem(KEY);
  }

  set(token: string): void {
    localStorage.setItem(KEY, token);
  }

  clear(): void {
    localStorage.removeItem(KEY);
  }
}

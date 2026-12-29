import { Injectable, inject } from '@angular/core';
import { toAppError, unwrap } from '@core/errors/app-error';
import { STORED_USER_ID, SUPABASE } from '@core/supabase/supabase.client';

export interface AuthUser {
  id: string;
  email: string;
}

@Injectable({ providedIn: 'root' })
export class AuthRepository {
  private readonly supabase = inject(SUPABASE);

  /** Emite la sesión guardada al suscribirse y después cada cambio. */
  onChange(listener: (user: AuthUser | null) => void): void {
    this.supabase.auth.onAuthStateChange((_event, session) =>
      listener(session ? { id: session.user.id, email: session.user.email ?? '' } : null),
    );
  }

  /** De quién es la sesión guardada, aunque haya caducado. */
  readonly storedUserId = inject(STORED_USER_ID);

  async signIn(email: string, password: string): Promise<void> {
    check(await this.supabase.auth.signInWithPassword({ email, password }));
  }

  async requestPasswordReset(email: string): Promise<void> {
    check(await this.supabase.auth.resetPasswordForEmail(email));
  }

  /** Valida el enlace del correo para cambiar la contraseña. */
  async verifyRecovery(tokenHash: string): Promise<void> {
    check(await this.supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' }));
  }

  async updatePassword(password: string): Promise<void> {
    check(await this.supabase.auth.updateUser({ password }));
  }

  /** Cierra la sesión en este dispositivo, también sin conexión. */
  async signOut(): Promise<void> {
    await this.supabase.auth.signOut({ scope: 'local' });
  }

  async deleteAccount(): Promise<void> {
    unwrap(await this.supabase.rpc('delete_account'));
  }
}

function check({ error }: { error: { code?: string | undefined; message: string } | null }): void {
  if (error) throw toAppError(error);
}

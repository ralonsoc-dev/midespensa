import { Injectable, inject } from '@angular/core';
import { toAppError, unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';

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

  async signIn(email: string, password: string): Promise<void> {
    check(await this.supabase.auth.signInWithPassword({ email, password }));
  }

  /** No indica si el correo ya estaba registrado. */
  async signUp(email: string, password: string, displayName: string): Promise<void> {
    const { error } = await this.supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    if (error && error.code !== 'user_already_exists') throw toAppError(error);
  }

  async requestPasswordReset(email: string): Promise<void> {
    check(await this.supabase.auth.resetPasswordForEmail(email));
  }

  async verify(tokenHash: string, type: 'email' | 'recovery'): Promise<void> {
    check(await this.supabase.auth.verifyOtp({ token_hash: tokenHash, type }));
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

import { InjectionToken } from '@angular/core';
import { SupabaseClient, createClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';
import { Database } from './database.types';

/** La clave que usa supabase-js por defecto: cambiarla cerraría las sesiones abiertas. */
function sessionKey(url: string): string {
  return `sb-${new URL(url).hostname.split('.')[0] ?? ''}-auth-token`;
}

/**
 * De quién es la sesión guardada en este dispositivo, sin validarla. Sin conexión no se puede
 * renovar una sesión caducada, pero sigue siendo de la misma persona.
 */
function storedUserId(): string | null {
  if (!environment.supabaseUrl) return null;
  try {
    const session = JSON.parse(
      localStorage.getItem(sessionKey(environment.supabaseUrl)) ?? 'null',
    ) as { user?: { id?: string } } | null;
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export const STORED_USER_ID = new InjectionToken<() => string | null>('Dueño de la sesión', {
  providedIn: 'root',
  factory: () => storedUserId,
});

export const SUPABASE = new InjectionToken<SupabaseClient<Database>>('Supabase', {
  providedIn: 'root',
  factory: () => {
    const { supabaseUrl, supabasePublishableKey } = environment;
    if (!supabaseUrl || !supabasePublishableKey) {
      throw new Error('Falta configurar Supabase. Consulta docs/06-guia-desarrollo.md.');
    }
    return createClient<Database>(supabaseUrl, supabasePublishableKey, {
      // Los enlaces de los correos se validan en /confirmar, tras pulsar un botón.
      auth: { detectSessionInUrl: false, storageKey: sessionKey(supabaseUrl) },
    });
  },
});

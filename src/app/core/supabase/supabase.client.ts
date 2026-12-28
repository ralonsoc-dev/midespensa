import { InjectionToken } from '@angular/core';
import { SupabaseClient, createClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';
import { Database } from './database.types';

export const SUPABASE = new InjectionToken<SupabaseClient<Database>>('Supabase', {
  providedIn: 'root',
  factory: () => {
    const { supabaseUrl, supabasePublishableKey } = environment;
    if (!supabaseUrl || !supabasePublishableKey) {
      throw new Error('Falta configurar Supabase. Consulta docs/06-guia-desarrollo.md.');
    }
    return createClient<Database>(supabaseUrl, supabasePublishableKey, {
      // Los enlaces de los correos se validan en /confirmar, tras pulsar un botón.
      auth: { detectSessionInUrl: false },
    });
  },
});

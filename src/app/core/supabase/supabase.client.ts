import { InjectionToken } from '@angular/core';
import { SupabaseClient, createClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

export const SUPABASE = new InjectionToken<SupabaseClient>('Supabase', {
  providedIn: 'root',
  factory: () => {
    const { supabaseUrl, supabasePublishableKey } = environment;
    if (!supabaseUrl || !supabasePublishableKey) {
      throw new Error('Falta configurar Supabase. Consulta docs/06-guia-desarrollo.md.');
    }
    return createClient(supabaseUrl, supabasePublishableKey);
  },
});

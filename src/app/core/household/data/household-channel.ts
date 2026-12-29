import { Injectable, inject } from '@angular/core';
import { SUPABASE } from '@core/supabase/supabase.client';

/** Tablas que avisan de sus cambios (private.announce_change). */
export type LiveTable =
  'shopping_lists' | 'shopping_list_items' | 'meal_plan_entries' | 'inventory_lots';

@Injectable({ providedIn: 'root' })
export class HouseholdChannel {
  private readonly supabase = inject(SUPABASE);

  /**
   * Escucha los avisos del hogar. `connected` se llama en cada conexión, también al recuperarla.
   * Devuelve cómo dejar de escuchar.
   */
  open(
    householdId: string,
    changed: (table: LiveTable) => void,
    connected: () => void,
  ): () => Promise<unknown> {
    const channel = this.supabase
      .channel(`household:${householdId}`, { config: { private: true } })
      .on('broadcast', { event: 'change' }, (message) => {
        changed((message['payload'] as { table: LiveTable }).table);
      })
      .subscribe((status) => {
        if (String(status) === 'SUBSCRIBED') connected();
      });
    return () => this.supabase.removeChannel(channel);
  }
}

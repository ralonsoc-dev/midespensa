import { DOCUMENT, Injectable, computed, effect, inject } from '@angular/core';
import { HouseholdChannel, LiveTable } from './data/household-channel';
import { HouseholdContext } from './household-context';

type Listener = (table: LiveTable | null) => void;

/** Avisa cuando otra persona, u otra pestaña, cambia algo del hogar activo (RF-604). */
@Injectable({ providedIn: 'root' })
export class HouseholdChanges {
  private readonly channel = inject(HouseholdChannel);
  private readonly context = inject(HouseholdContext);
  private readonly listeners = new Set<Listener>();
  /** Se deja un canal antes de abrir otro. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    const householdId = computed(() => this.context.active()?.id);
    effect((onCleanup) => {
      const id = householdId();
      if (!id) return;
      let close: (() => Promise<unknown>) | undefined;
      let left = false;
      this.queue = this.queue.then(() => {
        if (left) return;
        close = this.channel.open(
          id,
          (table) => this.notify(table),
          () => this.notify(null),
        );
      });
      onCleanup(() => {
        left = true;
        this.queue = this.queue.then(() => close?.()).catch(() => undefined);
      });
    });

    // Con la pantalla apagada o sin conexión se pueden perder avisos.
    const document = inject(DOCUMENT);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.notify(null);
    });
    document.defaultView?.addEventListener('online', () => this.notify(null));
  }

  /** Recibe la tabla que ha cambiado, o null si puede haber cambiado cualquiera. */
  listen(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(table: LiveTable | null): void {
    for (const listener of this.listeners) listener(table);
  }
}

import { DestroyRef, ResourceRef, computed, inject, resource, untracked } from '@angular/core';
import { LiveTable } from './data/household-channel';
import { HouseholdChanges } from './household-changes';

/** Agrupa los avisos de una misma operación. */
const BURST_MS = 100;

export interface LiveResource<T> {
  data: ResourceRef<T | undefined>;
  /** Vuelve a leer sin ocultar lo que se ve; si falla, se queda lo que había. */
  refresh(): Promise<void>;
}

/** Un `resource` que se actualiza solo cuando cambia alguna de esas tablas. */
export function liveResource<T, P>(options: {
  tables: readonly LiveTable[];
  params: () => P | undefined;
  loader: (params: P) => Promise<T>;
}): LiveResource<T> {
  const { tables, loader } = options;
  const params = computed(options.params);
  const data = resource<T, P | undefined>({
    params,
    loader: ({ params }) => loader(params as P),
  });
  let running: Promise<void> | null = null;
  let again = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let destroyed = false;

  async function run(): Promise<void> {
    do {
      again = false;
      const current = untracked(params);
      if (current === undefined) return;
      try {
        const value = await loader(current);
        // Si ha llegado otro aviso mientras tanto, esto ya puede estar anticuado.
        if (!again && !destroyed && untracked(params) === current) data.set(value);
      } catch {
        // Ya lo reintentará el siguiente aviso o la vuelta de la conexión.
      }
    } while (again as boolean);
  }
  function refresh(): Promise<void> {
    if (running) again = true;
    return (running ??= run().finally(() => (running = null)));
  }

  const stop = inject(HouseholdChanges).listen((table) => {
    if (table && !tables.includes(table)) return;
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(), BURST_MS);
  });
  inject(DestroyRef).onDestroy(() => {
    destroyed = true;
    clearTimeout(timer);
    stop();
  });
  return { data, refresh };
}

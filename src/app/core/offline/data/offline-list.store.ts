import { Injectable, inject } from '@angular/core';
import { STORED_USER_ID } from '@core/supabase/supabase.client';
import { Connection } from '../connection';

const KEY = 'midespensa.offline-list';
/** Con mala cobertura las peticiones pueden tardar minutos en fallar. */
const PATIENCE_MS = 5000;

/** Copia de lectura de una lista, tal como se ve en pantalla. */
export interface OfflineList {
  userId: string;
  householdId: string;
  listId: string;
  name: string;
  /** Fecha y hora ISO. */
  savedAt: string;
  groups: {
    name: string;
    items: { name: string; amount: string; reason: string; checked: boolean }[];
  }[];
}

/** RF-607: la última lista abierta en este dispositivo. Solo hay una, y es de quien tiene la sesión. */
@Injectable({ providedIn: 'root' })
export class OfflineListStore {
  private readonly connection = inject(Connection);
  private readonly storedUserId = inject(STORED_USER_ID);

  get(): OfflineList | null {
    const list = read();
    return list && list.userId === this.storedUserId() ? list : null;
  }

  save(list: OfflineList): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // Sin espacio no hay copia, pero la lista funciona igual.
    }
  }

  clear(): void {
    localStorage.removeItem(KEY);
  }

  /** Borra la copia si deja de cumplir la condición. */
  keepIf(condition: (list: OfflineList) => boolean): void {
    const list = read();
    if (!list || !condition(list)) this.clear();
  }

  /** Si hay copia y la espera no lleva a ninguna parte, mejor enseñarla. */
  async insteadOf(loading: Promise<unknown>): Promise<boolean> {
    if (!this.get()) return false;
    if (this.connection.offline()) return true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), PATIENCE_MS);
    });
    try {
      return await Promise.race([loading.then(() => false), late]);
    } finally {
      clearTimeout(timer);
    }
  }
}

function read(): OfflineList | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as OfflineList | null;
  } catch {
    return null;
  }
}
